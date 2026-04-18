import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    
    // Verify admin
    const user = await base44.auth.me();
    if (!user || user.role !== 'admin') {
      return Response.json({ error: 'Forbidden: Admin access required' }, { status: 403 });
    }

    const now = new Date();
    const fiveMinutesFromNow = new Date(now.getTime() + 5 * 60 * 1000);
    
    console.log('[repairFutureTimestamps] Checking for future-dated drafts');
    console.log('[repairFutureTimestamps] Current UTC:', now.toISOString());
    console.log('[repairFutureTimestamps] Threshold (5 min):', fiveMinutesFromNow.toISOString());
    
    // Also check schedule items to detect if generatedAt was derived from scheduledFor
    const scheduleItems = await base44.asServiceRole.entities.AiScheduleItem.filter({});

    // Fetch all drafts
    const allDrafts = await base44.asServiceRole.entities.AiByteDraft.filter({});
    
    console.log('[repairFutureTimestamps] Total drafts fetched:', allDrafts.length);
    
    let fixedCount = 0;
    let futureCount = 0;
    const issues = [];
    
    for (const draft of allDrafts) {
      const createdDate = new Date(draft.created_date);
      const generatedAt = draft.generatedAt ? new Date(draft.generatedAt) : null;
      
      // Check if created_date or generatedAt is in the future
      const isFuture = createdDate > fiveMinutesFromNow || (generatedAt && generatedAt > fiveMinutesFromNow);
      
      if (isFuture) {
        futureCount++;
        
        issues.push({
          id: draft.id,
          title: draft.title,
          created_date_raw: draft.created_date,
          created_date_parsed: createdDate.toISOString(),
          generatedAt_raw: draft.generatedAt || null,
          generatedAt_parsed: generatedAt ? generatedAt.toISOString() : null,
          minutes_in_future: Math.round(Math.max((createdDate - now) / 60000, generatedAt ? (generatedAt - now) / 60000 : 0))
        });
        
        console.log('[repairFutureTimestamps] Found future draft:', {
          id: draft.id,
          title: draft.title,
          created_date: draft.created_date,
          generatedAt: draft.generatedAt,
          minutes_in_future: Math.round(Math.max((createdDate - now) / 60000, generatedAt ? (generatedAt - now) / 60000 : 0))
        });
        
        // FIX: Set generatedAt to created_date if missing or future
        const repairValue = draft.created_date;
        
        try {
          await base44.asServiceRole.entities.AiByteDraft.update(draft.id, {
            generatedAt: repairValue
          });
          fixedCount++;
          console.log('[repairFutureTimestamps] Fixed draft:', draft.id, 'set generatedAt to', repairValue);
        } catch (error) {
          console.error('[repairFutureTimestamps] Failed to fix draft:', draft.id, error.message);
        }
      } else if (!draft.generatedAt) {
        // Backfill missing generatedAt with created_date
        try {
          await base44.asServiceRole.entities.AiByteDraft.update(draft.id, {
            generatedAt: draft.created_date
          });
          fixedCount++;
          console.log('[repairFutureTimestamps] Backfilled generatedAt for draft:', draft.id);
        } catch (error) {
          console.error('[repairFutureTimestamps] Failed to backfill draft:', draft.id, error.message);
        }
      } else if (draft.schedule_item_id) {
        // Check if generatedAt suspiciously matches scheduledFor
        const schedItem = scheduleItems.find(s => s.id === draft.schedule_item_id);
        if (schedItem) {
          const schedFor = new Date(schedItem.scheduled_for);
          const genAt = new Date(draft.generatedAt);
          const timeDiffMs = Math.abs(schedFor - genAt);
          
          // If they're within 1 second, likely generatedAt was copied from scheduledFor
          if (timeDiffMs < 1000) {
            try {
              await base44.asServiceRole.entities.AiByteDraft.update(draft.id, {
                generatedAt: draft.created_date
              });
              fixedCount++;
              console.log('[repairFutureTimestamps] Fixed scheduled-derived generatedAt:', draft.id);
            } catch (error) {
              console.error('[repairFutureTimestamps] Failed to fix:', draft.id, error.message);
            }
          }
        }
      }
    }
    
    return Response.json({
      ok: true,
      checked: allDrafts.length,
      future_count: futureCount,
      fixed_count: fixedCount,
      issues: issues,
      diagnostics: {
        server_now_utc: now.toISOString(),
        chicago_now: now.toLocaleString('en-US', { timeZone: 'America/Chicago' })
      }
    });

  } catch (error) {
    console.error('[repairFutureTimestamps] Error:', error);
    return Response.json({ error: error.message }, { status: 500 });
  }
});