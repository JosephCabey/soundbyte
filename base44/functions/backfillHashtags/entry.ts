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

// Channel to category mapping
const CHANNEL_CATEGORY_MAP = {
  'nflbyte': 'sports',
  'techbrief': 'tech',
  'dailynews': 'news',
  'musicradar': 'music',
  'comedybyte': 'comedy',
};

// Keyword to category mapping
const KEYWORD_CATEGORIES = {
  sports: ['nfl', 'nba', 'mlb', 'nhl', 'soccer', 'football', 'basketball', 'baseball', 'superbowl', 'playoffs', 'team', 'game', 'player', 'score'],
  tech: ['ai', 'apple', 'google', 'microsoft', 'startup', 'app', 'chip', 'tesla', 'openai', 'software', 'hardware', 'crypto', 'bitcoin'],
  news: ['politics', 'breaking', 'government', 'election', 'economy', 'world', 'president', 'congress', 'senate', 'policy'],
  music: ['album', 'song', 'rapper', 'hiphop', 'tour', 'label', 'producer', 'artist', 'concert', 'festival', 'track', 'release'],
  comedy: ['joke', 'funny', 'roast', 'standup', 'sketch', 'comedian', 'laugh', 'humor'],
  movies: ['film', 'actor', 'trailer', 'cinema', 'netflix', 'hbo', 'director', 'premiere', 'oscar', 'box office'],
  food: ['recipe', 'restaurant', 'chef', 'cuisine', 'cooking', 'dish', 'menu', 'taste'],
  arts: ['gallery', 'museum', 'painting', 'design', 'fashion', 'sculpture', 'exhibition', 'artist'],
};

async function seedCoreInterestHashtags(base44) {
  console.log('🌱 Seeding core interest hashtags...');
  
  for (const interest of CORE_INTERESTS) {
    try {
      // Check if exists
      const existing = await base44.asServiceRole.entities.Hashtag.filter({ 
        tag_norm: interest.tag_norm 
      });
      
      if (existing.length === 0) {
        // Create new
        await base44.asServiceRole.entities.Hashtag.create({
          ...interest,
          is_core_interest: true,
          byte_count_all: 0,
        });
        console.log(`✅ Created ${interest.tag}`);
      } else {
        // Update to ensure it's marked as core interest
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

function categorizeTag(tagNorm, channelHandle, title = '', scriptText = '') {
  // Priority 1: Channel mapping
  const channel = channelHandle?.toLowerCase().replace('@', '');
  if (channel && CHANNEL_CATEGORY_MAP[channel]) {
    return CHANNEL_CATEGORY_MAP[channel];
  }
  
  // Priority 2: Keyword matching
  const text = `${tagNorm} ${title} ${scriptText}`.toLowerCase();
  
  for (const [category, keywords] of Object.entries(KEYWORD_CATEGORIES)) {
    if (keywords.some(keyword => text.includes(keyword))) {
      return category;
    }
  }
  
  // Default
  return 'other';
}

async function recomputeHashtagStats(base44) {
  console.log('🔄 Recomputing hashtag statistics...');
  
  try {
    // Get all ByteHashtag relationships
    const byteHashtags = await base44.asServiceRole.entities.ByteHashtag.list('-created_date', 50000);
    
    // Group by hashtag_id
    const countsByHashtagId = {};
    for (const bh of byteHashtags) {
      countsByHashtagId[bh.hashtag_id] = (countsByHashtagId[bh.hashtag_id] || 0) + 1;
    }
    
    // Update each hashtag
    const hashtags = await base44.asServiceRole.entities.Hashtag.list('-created_date', 10000);
    let updated = 0;
    
    for (const hashtag of hashtags) {
      const count = countsByHashtagId[hashtag.id] || 0;
      
      // Get latest byte for this hashtag
      const bytesWithThisTag = await base44.asServiceRole.entities.Byte.filter({
        hashtags_norm: hashtag.tag_norm,
        status: 'published',
      }, '-created_date', 1);
      
      const lastUsedAt = bytesWithThisTag.length > 0 ? bytesWithThisTag[0].created_date : null;
      
      await base44.asServiceRole.entities.Hashtag.update(hashtag.id, {
        byte_count_all: count,
        last_used_at: lastUsedAt,
      });
      
      updated++;
    }
    
    console.log(`✅ Updated ${updated} hashtag statistics`);
  } catch (error) {
    console.error('❌ Failed to recompute stats:', error);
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

    const { limit = 500, dryRun = false } = await req.json();
    
    // Seed core interest hashtags first
    if (!dryRun) {
      await seedCoreInterestHashtags(base44);
    }

    console.log(`🏷️ Backfilling hashtags for last ${limit} bytes${dryRun ? ' (DRY RUN)' : ''}...`);

    // Fetch bytes without hashtags
    const allBytes = await base44.asServiceRole.entities.Byte.list('-created_date', limit + 100);
    const bytesWithoutHashtags = allBytes
      .filter(b => !b.hashtags || b.hashtags.length === 0)
      .filter(b => b.status === 'published')
      .filter(b => b.script_text && b.script_text.length > 50)
      .slice(0, limit);

    console.log(`📊 Found ${bytesWithoutHashtags.length} bytes without hashtags`);

    if (dryRun) {
      return Response.json({
        success: true,
        dryRun: true,
        total: bytesWithoutHashtags.length,
        sample: bytesWithoutHashtags.slice(0, 5).map(b => ({
          id: b.id,
          title: b.title,
          channel: b.channel_handle,
        })),
      });
    }

    const results = {
      total: bytesWithoutHashtags.length,
      success: 0,
      failed: 0,
      errors: [],
    };

    // Process in batches to avoid timeout
    const BATCH_SIZE = 10;
    for (let i = 0; i < bytesWithoutHashtags.length; i += BATCH_SIZE) {
      const batch = bytesWithoutHashtags.slice(i, i + BATCH_SIZE);
      
      console.log(`Processing batch ${i / BATCH_SIZE + 1} (${batch.length} bytes)...`);
      
      for (const byte of batch) {
        try {
          const response = await base44.asServiceRole.functions.invoke('runHashtagStep', { 
            byteId: byte.id 
          });
          
          if (response.data?.success) {
            results.success++;
            const generatedTags = response.data.hashtags || [];
            console.log(`✅ Generated hashtags for byte ${byte.id}: ${generatedTags.join(', ')}`);
            
            // Categorize and ensure core interest tag
            const category = categorizeTag(
              generatedTags[0] || '',
              byte.channel_handle,
              byte.title,
              byte.script_text?.substring(0, 500)
            );
            
            const coreInterestTag = `#${category}`;
            const coreInterestTagNorm = category;
            
            // Add core interest tag if not already present
            const currentHashtags = byte.hashtags || [];
            const currentHashtagsNorm = byte.hashtags_norm || [];
            
            if (!currentHashtagsNorm.includes(coreInterestTagNorm)) {
              await base44.asServiceRole.entities.Byte.update(byte.id, {
                hashtags: [...currentHashtags, coreInterestTag],
                hashtags_norm: [...currentHashtagsNorm, coreInterestTagNorm],
              });
              
              // Create ByteHashtag relationship
              const coreHashtag = await base44.asServiceRole.entities.Hashtag.filter({
                tag_norm: coreInterestTagNorm
              });
              
              if (coreHashtag.length > 0) {
                try {
                  await base44.asServiceRole.entities.ByteHashtag.create({
                    byte_id: byte.id,
                    hashtag_id: coreHashtag[0].id,
                  });
                  console.log(`✅ Added core interest tag ${coreInterestTag} to byte ${byte.id}`);
                } catch (error) {
                  // Ignore duplicate key errors
                  if (!error.message.includes('duplicate')) {
                    console.error(`⚠️ Failed to create ByteHashtag:`, error.message);
                  }
                }
              }
            }
            
          } else {
            results.failed++;
            results.errors.push({
              byteId: byte.id,
              error: response.data?.error || 'Unknown error',
            });
            console.error(`❌ Failed to generate hashtags for byte ${byte.id}:`, response.data?.error);
          }
          
          // Rate limit: 500ms delay between calls
          await new Promise(r => setTimeout(r, 500));
          
        } catch (error) {
          results.failed++;
          results.errors.push({
            byteId: byte.id,
            error: error.message,
          });
          console.error(`❌ Error processing byte ${byte.id}:`, error);
        }
      }
      
      // Longer delay between batches (2 seconds)
      if (i + BATCH_SIZE < bytesWithoutHashtags.length) {
        console.log('⏸️ Pausing between batches...');
        await new Promise(r => setTimeout(r, 2000));
      }
    }

    console.log(`✅ Backfill complete: ${results.success} success, ${results.failed} failed`);
    
    // Recompute hashtag statistics
    if (!dryRun) {
      await recomputeHashtagStats(base44);
    }

    return Response.json({
      success: true,
      results,
    });

  } catch (error) {
    console.error('❌ backfillHashtags error:', error);
    return Response.json({ 
      success: false, 
      error: error.message 
    }, { status: 500 });
  }
});