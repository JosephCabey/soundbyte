import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';

// Canonical list of exactly 30 Google Chirp3-HD voices from official documentation
const CHIRP3_HD_VOICES = [
  // Female (14)
  { voice_id: 'en-US-Chirp3-HD-Achernar', voice_name: 'Achernar', gender: 'female', sort_order: 1 },
  { voice_id: 'en-US-Chirp3-HD-Aoede', voice_name: 'Aoede', gender: 'female', sort_order: 2 },
  { voice_id: 'en-US-Chirp3-HD-Autonoe', voice_name: 'Autonoe', gender: 'female', sort_order: 3 },
  { voice_id: 'en-US-Chirp3-HD-Callirrhoe', voice_name: 'Callirrhoe', gender: 'female', sort_order: 4 },
  { voice_id: 'en-US-Chirp3-HD-Despina', voice_name: 'Despina', gender: 'female', sort_order: 5 },
  { voice_id: 'en-US-Chirp3-HD-Erinome', voice_name: 'Erinome', gender: 'female', sort_order: 6 },
  { voice_id: 'en-US-Chirp3-HD-Gacrux', voice_name: 'Gacrux', gender: 'female', sort_order: 7 },
  { voice_id: 'en-US-Chirp3-HD-Kore', voice_name: 'Kore', gender: 'female', sort_order: 8 },
  { voice_id: 'en-US-Chirp3-HD-Laomedeia', voice_name: 'Laomedeia', gender: 'female', sort_order: 9 },
  { voice_id: 'en-US-Chirp3-HD-Leda', voice_name: 'Leda', gender: 'female', sort_order: 10 },
  { voice_id: 'en-US-Chirp3-HD-Pulcherrima', voice_name: 'Pulcherrima', gender: 'female', sort_order: 11 },
  { voice_id: 'en-US-Chirp3-HD-Sulafat', voice_name: 'Sulafat', gender: 'female', sort_order: 12 },
  { voice_id: 'en-US-Chirp3-HD-Vindemiatrix', voice_name: 'Vindemiatrix', gender: 'female', sort_order: 13 },
  { voice_id: 'en-US-Chirp3-HD-Zephyr', voice_name: 'Zephyr', gender: 'female', sort_order: 14 },
  
  // Male (16)
  { voice_id: 'en-US-Chirp3-HD-Achird', voice_name: 'Achird', gender: 'male', sort_order: 15 },
  { voice_id: 'en-US-Chirp3-HD-Algenib', voice_name: 'Algenib', gender: 'male', sort_order: 16 },
  { voice_id: 'en-US-Chirp3-HD-Algieba', voice_name: 'Algieba', gender: 'male', sort_order: 17 },
  { voice_id: 'en-US-Chirp3-HD-Alnilam', voice_name: 'Alnilam', gender: 'male', sort_order: 18 },
  { voice_id: 'en-US-Chirp3-HD-Charon', voice_name: 'Charon', gender: 'male', sort_order: 19 },
  { voice_id: 'en-US-Chirp3-HD-Enceladus', voice_name: 'Enceladus', gender: 'male', sort_order: 20 },
  { voice_id: 'en-US-Chirp3-HD-Fenrir', voice_name: 'Fenrir', gender: 'male', sort_order: 21 },
  { voice_id: 'en-US-Chirp3-HD-Iapetus', voice_name: 'Iapetus', gender: 'male', sort_order: 22 },
  { voice_id: 'en-US-Chirp3-HD-Orus', voice_name: 'Orus', gender: 'male', sort_order: 23 },
  { voice_id: 'en-US-Chirp3-HD-Puck', voice_name: 'Puck', gender: 'male', sort_order: 24 },
  { voice_id: 'en-US-Chirp3-HD-Rasalgethi', voice_name: 'Rasalgethi', gender: 'male', sort_order: 25 },
  { voice_id: 'en-US-Chirp3-HD-Sadachbia', voice_name: 'Sadachbia', gender: 'male', sort_order: 26 },
  { voice_id: 'en-US-Chirp3-HD-Sadaltager', voice_name: 'Sadaltager', gender: 'male', sort_order: 27 },
  { voice_id: 'en-US-Chirp3-HD-Schedar', voice_name: 'Schedar', gender: 'male', sort_order: 28 },
  { voice_id: 'en-US-Chirp3-HD-Umbriel', voice_name: 'Umbriel', gender: 'male', sort_order: 29 },
  { voice_id: 'en-US-Chirp3-HD-Zubenelgenubi', voice_name: 'Zubenelgenubi', gender: 'male', sort_order: 30 },
];

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();

    if (user?.role !== 'admin') {
      return Response.json({ 
        success: false, 
        error: 'Admin access required' 
      }, { status: 403 });
    }

    console.log('🎙️ Seeding Chirp3-HD Voice Registry (30 voices)...');

    const results = {
      created: 0,
      updated: 0,
      disabled: 0,
      errors: [],
    };

    const canonicalVoiceIds = CHIRP3_HD_VOICES.map(v => v.voice_id);

    // Upsert canonical voices
    for (const voiceData of CHIRP3_HD_VOICES) {
      try {
        const existing = await base44.asServiceRole.entities.TTSVoiceRegistry.filter({
          provider: 'google',
          engine: 'chirp3-hd',
          voice_id: voiceData.voice_id,
        });

        if (existing.length > 0) {
          await base44.asServiceRole.entities.TTSVoiceRegistry.update(existing[0].id, {
            voice_name: voiceData.voice_name,
            gender: voiceData.gender,
            sort_order: voiceData.sort_order,
            enabled: true,
            language_code: 'en-US',
          });
          results.updated++;
        } else {
          await base44.asServiceRole.entities.TTSVoiceRegistry.create({
            provider: 'google',
            engine: 'chirp3-hd',
            voice_id: voiceData.voice_id,
            voice_name: voiceData.voice_name,
            gender: voiceData.gender,
            language_code: 'en-US',
            enabled: true,
            sort_order: voiceData.sort_order,
          });
          results.created++;
        }
      } catch (error) {
        results.errors.push({
          voice_id: voiceData.voice_id,
          error: error.message,
        });
        console.error(`❌ Failed to seed ${voiceData.voice_id}:`, error);
      }
    }

    // Disable any extra voices not in canonical list
    const allGoogleChirp3 = await base44.asServiceRole.entities.TTSVoiceRegistry.filter({
      provider: 'google',
      engine: 'chirp3-hd',
      language_code: 'en-US',
    });

    for (const voice of allGoogleChirp3) {
      if (!canonicalVoiceIds.includes(voice.voice_id) && voice.enabled) {
        try {
          await base44.asServiceRole.entities.TTSVoiceRegistry.update(voice.id, {
            enabled: false,
            notes: 'Auto-disabled: not in canonical Chirp3-HD list',
          });
          results.disabled++;
        } catch (error) {
          console.error(`❌ Failed to disable ${voice.voice_id}:`, error);
        }
      }
    }

    console.log('✅ Seeding complete:', results);

    return Response.json({
      success: true,
      results,
    });

  } catch (error) {
    console.error('❌ seedTTSVoiceRegistry error:', error);
    return Response.json({ 
      success: false, 
      error: error.message 
    }, { status: 500 });
  }
});