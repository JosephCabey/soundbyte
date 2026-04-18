import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';

Deno.serve(async (req) => {
  const base44 = createClientFromRequest(req);
  const body = await req.json();
  const { jobId } = body;

  if (!jobId) {
    return Response.json({ ok: false, error: 'jobId required' }, { status: 400 });
  }

  const job = await base44.asServiceRole.entities.TopicByteJob.get(jobId);
  if (!job) {
    return Response.json({ ok: false, error: 'Job not found' }, { status: 404 });
  }

  await base44.asServiceRole.entities.TopicByteJob.update(jobId, {
    status: 'generating_art',
    error_message: null,
  });

  try {
    const topic = job.topic || '';
    const scriptExcerpt = (job.generated_script || '').slice(0, 300);
    const tags = (job.generated_tags || []).slice(0, 5).join(', ');

    const imagePrompt = `Create a bold, modern podcast cover image for an audio news segment.

Topic: "${topic}"${tags ? `\nKey themes: ${tags}` : ''}${scriptExcerpt ? `\nContent excerpt: "${scriptExcerpt}..."` : ''}

Style requirements:
- Square format, suitable for podcast/audio app thumbnails
- Bold typography feel, vibrant but professional colors
- Minimal text elements (no actual readable text)
- Eye-catching, high contrast
- Modern editorial / digital media aesthetic
- NO faces, NO people, focus on abstract or thematic imagery`;

    const result = await base44.asServiceRole.integrations.Core.GenerateImage({
      prompt: imagePrompt,
    });

    const coverArtUrl = result?.url;
    if (!coverArtUrl) throw new Error('No image URL returned');

    await base44.asServiceRole.entities.TopicByteJob.update(jobId, {
      status: 'art_ready',
      cover_image_url: coverArtUrl,
      debug_art_prompt: imagePrompt,
    });

    return Response.json({ ok: true, cover_art_url: coverArtUrl });
  } catch (error) {
    console.error('generateTopicCoverArt error:', error);
    await base44.asServiceRole.entities.TopicByteJob.update(jobId, {
      status: 'failed',
      error_message: error.message,
    });
    return Response.json({ ok: false, error: error.message }, { status: 500 });
  }
});