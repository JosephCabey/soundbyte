import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';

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

    const { sinceDays = 365, limit = 5000 } = await req.json();

    console.log(`🔨 Rebuilding ByteHashtag joins (sinceDays: ${sinceDays}, limit: ${limit})...`);

    // Calculate date cutoff
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - sinceDays);

    // Fetch published bytes
    const allBytes = await base44.asServiceRole.entities.Byte.list('-created_date', limit + 500);
    
    const filteredBytes = allBytes.filter(b => {
      if (b.status !== 'published') return false;
      if (!b.created_date) return false;
      const byteDate = new Date(b.created_date);
      return byteDate >= cutoffDate;
    }).slice(0, limit);

    console.log(`📊 Found ${filteredBytes.length} bytes to process`);

    const results = {
      scanned: filteredBytes.length,
      hashtags_upserted: 0,
      joins_created: 0,
      bytes_fixed: 0,
      errors: [],
    };

    for (const byte of filteredBytes) {
      try {
        const hashtags = byte.hashtags || [];
        
        // Ensure hashtags_norm is computed
        const hashtagsNorm = hashtags.map(tag => 
          tag.toLowerCase().replace('#', '').trim()
        );
        
        // Update byte if hashtags_norm is missing or wrong
        if (!byte.hashtags_norm || 
            JSON.stringify(byte.hashtags_norm) !== JSON.stringify(hashtagsNorm)) {
          await base44.asServiceRole.entities.Byte.update(byte.id, {
            hashtags_norm: hashtagsNorm
          });
          results.bytes_fixed++;
        }

        // Process each tag
        for (let i = 0; i < hashtags.length; i++) {
          const tag = hashtags[i];
          const tagNorm = hashtagsNorm[i];
          
          if (!tag || !tagNorm) continue;

          // Upsert Hashtag entity
          let hashtagEntity = await base44.asServiceRole.entities.Hashtag.filter({ 
            tag_norm: tagNorm 
          });
          
          if (hashtagEntity.length === 0) {
            hashtagEntity = [await base44.asServiceRole.entities.Hashtag.create({
              tag: tag.startsWith('#') ? tag : `#${tag}`,
              tag_norm: tagNorm,
              category: 'other',
              is_core_interest: false,
              byte_count_all: 0,
            })];
            results.hashtags_upserted++;
          }

          // Create ByteHashtag join (skip if exists)
          try {
            await base44.asServiceRole.entities.ByteHashtag.create({
              byte_id: byte.id,
              hashtag_id: hashtagEntity[0].id,
            });
            results.joins_created++;
          } catch (error) {
            // Ignore duplicate key errors
            if (!error.message.includes('duplicate')) {
              console.error(`⚠️ Failed to create ByteHashtag:`, error.message);
            }
          }
        }

      } catch (error) {
        results.errors.push({
          byteId: byte.id,
          error: error.message,
        });
        console.error(`❌ Error processing byte ${byte.id}:`, error);
      }
    }

    // Update byte counts for all hashtags
    console.log('📊 Updating hashtag byte counts...');
    const allHashtags = await base44.asServiceRole.entities.Hashtag.list('-created_date', 10000);
    
    for (const hashtag of allHashtags) {
      const bytesWithTag = await base44.asServiceRole.entities.Byte.filter({
        status: 'published',
        hashtags_norm: hashtag.tag_norm,
      });
      
      const latestByte = bytesWithTag.sort((a, b) => 
        new Date(b.created_date) - new Date(a.created_date)
      )[0];
      
      await base44.asServiceRole.entities.Hashtag.update(hashtag.id, {
        byte_count_all: bytesWithTag.length,
        last_used_at: latestByte?.created_date || null,
      });
    }

    console.log(`✅ Rebuild complete:`, results);

    return Response.json({
      success: true,
      results,
    });

  } catch (error) {
    console.error('❌ rebuildByteHashtagJoins error:', error);
    return Response.json({ 
      success: false, 
      error: error.message 
    }, { status: 500 });
  }
});