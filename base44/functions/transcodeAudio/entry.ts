import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';

// Run FFmpeg/ffprobe command
async function runCommand(cmd, args, { timeoutMs = 180000 } = {}) {
  return new Promise((resolve, reject) => {
    const controller = new AbortController();
    const timeout = setTimeout(() => {
      controller.abort();
      reject(new Error(`Command timed out: ${cmd} ${args.join(' ')}`));
    }, timeoutMs);

    const command = new Deno.Command(cmd, {
      args,
      stdout: 'piped',
      stderr: 'piped',
      signal: controller.signal,
    });

    command.output().then((output) => {
      clearTimeout(timeout);
      if (output.success) {
        const stdout = new TextDecoder().decode(output.stdout);
        const stderr = new TextDecoder().decode(output.stderr);
        resolve({ stdout, stderr });
      } else {
        const stderr = new TextDecoder().decode(output.stderr);
        const stdout = new TextDecoder().decode(output.stdout);
        reject(new Error(`Command failed (code ${output.code}): ${stderr || stdout}`));
      }
    }).catch((err) => {
      clearTimeout(timeout);
      reject(err);
    });
  });
}

// Download file to temp location
async function downloadToFile(url, filePath, maxBytes = 50 * 1024 * 1024) {
  const response = await fetch(url);
  
  if (!response.ok) {
    throw new Error(`Download failed: ${response.status} ${response.statusText}`);
  }

  const contentLength = response.headers.get('content-length');
  if (contentLength && Number(contentLength) > maxBytes) {
    throw new Error(`File too large: ${contentLength} bytes (max ${maxBytes})`);
  }

  const buffer = await response.arrayBuffer();
  if (buffer.byteLength > maxBytes) {
    throw new Error(`File exceeded max size (${maxBytes} bytes)`);
  }

  await Deno.writeFile(filePath, new Uint8Array(buffer));
}

// Get file size
async function fileSizeBytes(filePath) {
  const stat = await Deno.stat(filePath);
  return stat.size;
}

Deno.serve(async (req) => {
  const tmpDir = await Deno.makeTempDir({ prefix: 'sb-audio-' });

  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();

    if (!user) {
      return Response.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { audioAssetId, sourceUrl, profile = 'mp3_128k_44100' } = await req.json();

    if (!audioAssetId && !sourceUrl) {
      return Response.json(
        { error: 'audioAssetId or sourceUrl required' },
        { status: 400 }
      );
    }

    const id = audioAssetId || crypto.randomUUID();
    const inputPath = `${tmpDir}/${id}-in`;
    const outputPath = `${tmpDir}/${id}.mp3`;

    let asset = null;

    // 1) Load or create AudioAsset
    if (audioAssetId) {
      const existing = await base44.asServiceRole.entities.AudioAsset.filter({
        id: audioAssetId,
      });
      if (existing.length === 0) {
        throw new Error('AudioAsset not found');
      }
      asset = existing[0];
    } else {
      asset = await base44.asServiceRole.entities.AudioAsset.create({
        source_url: sourceUrl,
        transcode_status: 'pending',
        transcode_profile: profile,
      });
    }

    const src = sourceUrl || asset.source_url;
    if (!src) {
      throw new Error('Missing source_url');
    }

    console.log('🎵 [transcode] Starting audio transcoding', {
      assetId: asset.id,
      profile,
      source: src,
    });

    // 2) Mark as processing
    await base44.asServiceRole.entities.AudioAsset.update(asset.id, {
      transcode_status: 'processing',
      transcode_error: null,
    });

    // 3) Download source audio
    console.log('📥 [download] Downloading source audio...');
    await downloadToFile(src, inputPath);

    const sourceBytes = await fileSizeBytes(inputPath);
    console.log('📥 [download] Downloaded', sourceBytes, 'bytes');

    // 4) Build FFmpeg args based on profile
    const ffmpegArgsBase = ['-y', '-i', inputPath, '-vn'];

    let ffmpegArgs;
    if (profile === 'mp3_voice_96k_mono_loudnorm') {
      ffmpegArgs = [
        ...ffmpegArgsBase,
        '-ar', '44100',
        '-ac', '1',
        '-b:a', '96k',
        '-af', 'loudnorm',
        '-f', 'mp3',
        outputPath,
      ];
    } else {
      // default mp3_128k_44100
      ffmpegArgs = [
        ...ffmpegArgsBase,
        '-ar', '44100',
        '-ac', '2',
        '-b:a', '128k',
        '-f', 'mp3',
        outputPath,
      ];
    }

    // 5) Run FFmpeg
    console.log('⚙️ [ffmpeg] Running FFmpeg...');
    await runCommand('ffmpeg', ffmpegArgs, { timeoutMs: 180000 });
    console.log('⚙️ [ffmpeg] FFmpeg conversion complete');

    // 6) Extract duration using ffprobe
    let durationSeconds = null;
    try {
      console.log('📊 [ffprobe] Extracting duration...');
      const probeResult = await runCommand('ffprobe', [
        '-v', 'error',
        '-show_entries', 'format=duration',
        '-of', 'default=noprint_wrappers=1:nokey=1',
        outputPath,
      ]);
      durationSeconds = Math.round(Number(probeResult.stdout.trim()) * 1000) / 1000;
      console.log('📊 [ffprobe] Duration:', durationSeconds, 'seconds');
    } catch (err) {
      console.warn('⚠️ [ffprobe] Could not extract duration:', err.message);
      // Continue without duration if ffprobe fails
    }

    // 7) Get output file size
    const outputBytes = await fileSizeBytes(outputPath);
    console.log('📊 [output] Transcoded file size:', outputBytes, 'bytes');

    // 8) Upload to storage
    console.log('☁️ [upload] Uploading transcoded audio...');
    const fileBuffer = await Deno.readFile(outputPath);
    const { data: uploadedFile } = await base44.asServiceRole.integrations.Core.UploadFile({
      file: fileBuffer,
    });

    const transcodedUrl = uploadedFile.file_url;
    console.log('☁️ [upload] Uploaded to:', transcodedUrl);

    // 9) Update AudioAsset with transcoded metadata
    await base44.asServiceRole.entities.AudioAsset.update(asset.id, {
      source_bytes: sourceBytes,
      transcoded_url: transcodedUrl,
      transcoded_mime: 'audio/mpeg',
      transcoded_bytes: outputBytes,
      duration_seconds: durationSeconds,
      bitrate_kbps: profile.includes('96k') ? 96 : 128,
      sample_rate_hz: 44100,
      channels: profile.includes('mono') ? 1 : 2,
      transcode_status: 'done',
      transcoded_at: new Date().toISOString(),
      transcode_profile: profile,
      transcode_error: null,
    });

    console.log('✅ [complete] Audio transcoding complete', {
      assetId: asset.id,
      durationSeconds,
      outputBytes,
    });

    return Response.json({
      audioAssetId: asset.id,
      transcodedUrl,
      durationSeconds,
      status: 'done',
      sourceBytes,
      transcodedBytes: outputBytes,
    });

  } catch (error) {
    console.error('❌ [error] Transcoding failed:', error.message);

    // Try to update asset with error status
    try {
      const { audioAssetId } = await req.json().catch(() => ({}));
      if (audioAssetId) {
        await base44.asServiceRole.entities.AudioAsset.update(audioAssetId, {
          transcode_status: 'error',
          transcode_error: error.message,
        }).catch(() => {});
      }
    } catch {}

    return Response.json(
      { error: error.message, status: 'error' },
      { status: 500 }
    );

  } finally {
    // Cleanup temp directory
    try {
      await Deno.remove(tmpDir, { recursive: true });
      console.log('🧹 [cleanup] Temp directory cleaned');
    } catch (err) {
      console.warn('⚠️ [cleanup] Could not remove temp dir:', err.message);
    }
  }
});