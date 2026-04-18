import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';

// Core interest hashtags that always exist
const CORE_INTERESTS = [
  { tag: '#news', tag_norm: 'news', category: 'news' },
  { tag: '#music', tag_norm: 'music', category: 'music' },
  { tag: '#comedy', tag_norm: 'comedy', category: 'comedy' },
  { tag: '#tech', tag_norm: 'tech', category: 'tech' },
  { tag: '#sports', tag_norm: 'sports', category: 'sports' },
  { tag: '#food', tag_norm: 'food', category: 'food' },
  { tag: '#arts', tag_norm: 'arts', category: 'arts' },
  { tag: '#movies', tag_norm: 'movies', category: 'movies' },
];

// Channel to core tag mapping (handle -> tag)
const CHANNEL_CORE_TAG_MAP = {
  'dailynews': '#news',
  'nflbyte': '#sports',
  'techbrief': '#tech',
  'comedybyte': '#comedy',
  'musicradar': '#music',
};

// Content-based classification helpers
const MUSIC_KEYWORDS = {
  title: ['🎶', '🎵', '🎤', '🎧', 'song', 'beat', 'instrumental', 'mix', 'remix', 'freestyle', 'studio', 'demo', 'track', 'playing around', 'music', 'acoustic'],
  script: ['chorus', 'verse', 'hook', 'producer', 'bpm', 'lyrics', 'melody', 'guitar', 'piano', 'drums']
};

const NEWS_KEYWORDS = ['breaking', 'report', 'announced', 'statement', 'official', 'update', 'developing'];
const COMEDY_KEYWORDS = ['joke', 'funny', 'roast', 'hilarious', 'lmao', '😂', '🤣'];
const TECH_KEYWORDS = ['app', 'ai', 'tech', 'software', 'startup', 'apple', 'google', 'chip'];
const SPORTS_KEYWORDS = ['game', 'team', 'player', 'win', 'loss', 'score', 'touchdown', 'goal'];

function inferCoreCategory(byte) {
  const title = (byte.title || '').toLowerCase();
  const script = (byte.script_text || '').toLowerCase();
  const channelHandle = (byte.channel_handle || '').toLowerCase().replace('@', '');
  
  // Priority A: Explicit channel mapping
  if (channelHandle && CHANNEL_CORE_TAG_MAP[channelHandle]) {
    const tag = CHANNEL_CORE_TAG_MAP[channelHandle];
    return tag.replace('#', '');
  }
  
  // Priority B: Music heuristics
  const hasMusicTitle = MUSIC_KEYWORDS.title.some(kw => title.includes(kw));
  const hasMusicScript = MUSIC_KEYWORDS.script.some(kw => script.includes(kw));
  const isShortAudio = byte.audio_url && (!script || script.length < 100) && title.length < 50;
  
  if (hasMusicTitle || hasMusicScript || isShortAudio) {
    return 'music';
  }
  
  // Priority C: Other categories
  if (NEWS_KEYWORDS.some(kw => title.includes(kw) || script.includes(kw))) {
    return 'news';
  }
  if (COMEDY_KEYWORDS.some(kw => title.includes(kw) || script.includes(kw))) {
    return 'comedy';
  }
  if (TECH_KEYWORDS.some(kw => title.includes(kw) || script.includes(kw))) {
    return 'tech';
  }
  if (SPORTS_KEYWORDS.some(kw => title.includes(kw) || script.includes(kw))) {
    return 'sports';
  }
  
  // Default: use channel or fall back to 'other'
  return 'other';
}

async function seedCoreInterestHashtags(base44) {
  console.log('🌱 Seeding core interest hashtags...');
  
  for (const interest of CORE_INTERESTS) {
    try {
      const existing = await base44.asServiceRole.entities.Hashtag.filter({ 
        tag_norm: interest.tag_norm 
      });
      
      if (existing.length === 0) {
        await base44.asServiceRole.entities.Hashtag.create({
          ...interest,
          is_core_interest: true,
          byte_count_all: 0,
        });
        console.log(`✅ Created ${interest.tag}`);
      } else {
        await base44.asServiceRole.entities.Hashtag.update(existing[0].id, {
          category: interest.category,
          is_core_interest: true,
        });
        console.log(`✅ Updated ${interest.tag}`);
      }
    } catch (error) {
      console.error(`❌ Failed to seed ${interest.tag}:`, error.message);
    }
  }
}

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();

    // Admin only
    if (user?.role !== 'admin') {
      return Response.json({ 
        success: false, 
        error: 'Forbidden: Admin access required' 
      }, { status: 403 });
    }

    const { 
      limit = 2000, 
      sinceDays = 365, 
      channels = [], 
      dryRun = false 
    } = await req.json();

    // Seed core interest hashtags first
    if (!dryRun) {
      await seedCoreInterestHashtags(base44);
    }

    console.log(`🏷️ Backfilling core tags for bytes (limit: ${limit}, sinceDays: ${sinceDays}, dryRun: ${dryRun})...`);

    // Calculate date cutoff
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - sinceDays);

    // Fetch bytes
    let bytesQuery = {
      status: 'published',
    };

    const allBytes = await base44.asServiceRole.entities.Byte.list('-created_date', limit + 500);
    
    // Filter by date and channel
    let filteredBytes = allBytes.filter(b => {
      if (!b.created_date) return false;
      const byteDate = new Date(b.created_date);
      if (byteDate < cutoffDate) return false;
      
      // Channel filter
      if (channels.length > 0) {
        const handle = (b.channel_handle || '').toLowerCase().replace('@', '');
        return channels.some(ch => ch.toLowerCase().replace('@', '') === handle);
      }
      
      return true;
    }).slice(0, limit);

    console.log(`📊 Found ${filteredBytes.length} bytes to process`);

    if (dryRun) {
      return Response.json({
        success: true,
        dryRun: true,
        total: filteredBytes.length,
        sample: filteredBytes.slice(0, 5).map(b => ({
          id: b.id,
          title: b.title,
          channel: b.channel_handle,
          currentTags: b.hashtags || [],
        })),
      });
    }

    const results = {
      scanned: filteredBytes.length,
      updated: 0,
      skipped_already_had_core: 0,
      skipped_no_channel: 0,
      added_news: 0,
      added_comedy: 0,
      added_tech: 0,
      added_sports: 0,
      added_music: 0,
      errors: [],
    };

    for (const byte of filteredBytes) {
      try {
        // Determine core category using inference
        const category = inferCoreCategory(byte);
        
        if (!category || category === 'other') {
          results.skipped_no_channel++;
          continue;
        }

        const coreTag = `#${category}`;
        const coreTagNorm = category.toLowerCase().trim();
        const currentHashtags = byte.hashtags || [];
        
        // Recompute hashtags_norm from hashtags (ensure consistency)
        const currentHashtagsNorm = currentHashtags.map(tag => 
          tag.toLowerCase().replace('#', '').trim()
        );

        // Skip if already has this core tag (check normalized values)
        if (currentHashtagsNorm.includes(coreTagNorm)) {
          results.skipped_already_had_core++;
          continue;
        }

        // Append core tag
        const newHashtags = [...currentHashtags, coreTag];
        const newHashtagsNorm = [...currentHashtagsNorm, coreTagNorm];

        await base44.asServiceRole.entities.Byte.update(byte.id, {
          hashtags: newHashtags,
          hashtags_norm: newHashtagsNorm,
        });

        // Create ByteHashtag relationship
        const coreHashtag = await base44.asServiceRole.entities.Hashtag.filter({
          tag_norm: coreTagNorm
        });

        if (coreHashtag.length > 0) {
          try {
            await base44.asServiceRole.entities.ByteHashtag.create({
              byte_id: byte.id,
              hashtag_id: coreHashtag[0].id,
            });
          } catch (error) {
            // Ignore duplicate key errors
            if (!error.message.includes('duplicate')) {
              console.error(`⚠️ Failed to create ByteHashtag:`, error.message);
            }
          }
        }

        results.updated++;

        // Count by tag type
        if (coreTag === '#news') results.added_news++;
        else if (coreTag === '#comedy') results.added_comedy++;
        else if (coreTag === '#tech') results.added_tech++;
        else if (coreTag === '#sports') results.added_sports++;
        else if (coreTag === '#music') results.added_music++;

        console.log(`✅ Added ${coreTag} to byte ${byte.id}: "${byte.title}"`);

      } catch (error) {
        results.errors.push({
          byteId: byte.id,
          error: error.message,
        });
        console.error(`❌ Error processing byte ${byte.id}:`, error);
      }
    }

    console.log(`✅ Core tag backfill complete:`, results);

    return Response.json({
      success: true,
      results,
    });

  } catch (error) {
    console.error('❌ backfillCoreTags error:', error);
    return Response.json({ 
      success: false, 
      error: error.message 
    }, { status: 500 });
  }
});