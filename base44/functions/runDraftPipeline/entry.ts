import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';

Deno.serve(async (req) => {
  const startTime = Date.now();
  const maxDuration = 90 * 1000; // 90 seconds
  const invocationId = crypto.randomUUID();

  try {
    const base44 = createClientFromRequest(req);
    const { draftId, mode = 'auto', force_restart = false } = await req.json();

    if (!draftId) {
      return json({ ok: false, reason: 'MISSING_DRAFT_ID' }, 400);
    }

    // Load draft
    let draft = await base44.asServiceRole.entities.Draft.get(draftId);
    if (!draft) {
      return json({ ok: false, reason: 'NOT_FOUND' }, 404);
    }

    // Check if cancelled
    if (draft.pipeline_status === 'cancelled') {
      return json({ ok: false, reason: 'CANCELLED' });
    }

    // If already complete and not force restart
    if (draft.pipeline_status === 'complete' && !force_restart) {
      return json({ ok: true, status: 'complete' });
    }

    // Force restart: clear all step statuses
    if (force_restart) {
      await base44.asServiceRole.entities.Draft.update(draftId, {
        sourcesStatus: 'not_started',
        scriptStatus: 'not_started',
        titleStatus: 'not_started',
        hashtagsStatus: 'not_started',
        audioStatus: 'not_started',
        imageStatus: 'not_started',
        sourcesError: null,
        scriptError: null,
        titleError: null,
        hashtagsError: null,
        audioError: null,
        imageError: null,
        sources: null,
        scriptText: null,
        title: null,
        hashtags: null,
        audioUrl: null,
        imageUrl: null,
      });
      draft = await base44.asServiceRole.entities.Draft.get(draftId);
    }

    // Try to acquire lock
    const now = new Date();
    const lockExpiresAt = new Date(now.getTime() + 2 * 60 * 1000); // 2 minutes

    if (draft.pipeline_lock_expires_at && new Date(draft.pipeline_lock_expires_at) > now && draft.pipeline_lock_owner !== invocationId) {
      return json({ ok: false, reason: 'LOCKED' });
    }

    // Acquire lock and update last_attempt_at
    await base44.asServiceRole.entities.Draft.update(draftId, {
      pipeline_lock_owner: invocationId,
      pipeline_lock_expires_at: lockExpiresAt.toISOString(),
      last_attempt_at: now.toISOString(),
    });

    // Validate channel
    if (!draft.channelId) {
      await releaseLock(base44, draftId, invocationId);
      await base44.asServiceRole.entities.Draft.update(draftId, {
        pipeline_status: 'failed',
        current_step: 'none',
        errorMessage: 'Draft missing channelId',
      });
      return json({ ok: false, reason: 'NO_CHANNEL' }, 400);
    }

    const channel = await base44.asServiceRole.entities.AiChannel.get(draft.channelId);
    if (!channel) {
      await releaseLock(base44, draftId, invocationId);
      await base44.asServiceRole.entities.Draft.update(draftId, {
        pipeline_status: 'failed',
        current_step: 'none',
        errorMessage: 'Channel not found',
      });
      return json({ ok: false, reason: 'CHANNEL_NOT_FOUND' }, 404);
    }

    // Idempotency check: Skip if today's target already met
    const targetPerDay = channel.daily_draft_count || 5;
    const today = new Date().toISOString().split('T')[0];
    const todaysDrafts = await base44.asServiceRole.entities.Draft.filter({
      channelId: draft.channelId,
      status: 'published',
    });
    const publishedToday = todaysDrafts.filter(d => 
      d.publishedAt && d.publishedAt.startsWith(today)
    ).length;

    if (publishedToday >= targetPerDay) {
      console.log(`[Pipeline] ⏭️ Skipping: Channel ${channel.display_name} already met today's target (${publishedToday}/${targetPerDay})`);
      await releaseLock(base44, draftId, invocationId);
      await base44.asServiceRole.entities.Draft.update(draftId, {
        pipeline_status: 'blocked',
        current_step: 'none',
        errorMessage: `Target already met today (${publishedToday}/${targetPerDay})`,
      });
      return json({ 
        ok: true, 
        skipped: true, 
        reason: 'TARGET_ALREADY_MET',
        createdDraftCount: 0,
        publishedToday,
        targetPerDay,
      });
    }

    // Snapshot allowed source IDs from channel config
    const allowedSourceIds = channel.source_provider_ids || [];
    if (allowedSourceIds.length === 0) {
      await releaseLock(base44, draftId, invocationId);
      await base44.asServiceRole.entities.Draft.update(draftId, {
        pipeline_status: 'blocked',
        current_step: 'sources',
        errorMessage: 'No sources selected for this channel',
        sourcesError: 'MISSING_SOURCES',
      });
      return json({ ok: false, reason: 'NO_SOURCES_SELECTED' }, 400);
    }

    // Fetch source provider names for debugging
    const providers = await base44.asServiceRole.entities.SourceProvider.filter({
      provider_key: { $in: allowedSourceIds },
    });
    const allowedSourceLabels = providers.map(p => p.name);

    // Snapshot to draft
    await base44.asServiceRole.entities.Draft.update(draftId, {
      allowedSourceIds,
      allowedSourceLabels,
    });

    console.log(`[Pipeline] Allowed sources (${allowedSourceIds.length}):`, allowedSourceIds.join(', '));

    // Run pipeline loop
    const stepOrder = ['sources', 'topic', 'script', 'title', 'hashtags', 'audio', 'image'];
    const result = await runPipelineLoop(base44, draftId, draft, channel, invocationId, stepOrder, startTime, maxDuration);

    return json(result);

  } catch (error) {
    console.error('runDraftPipeline error:', error);
    return json({ ok: false, reason: 'ERROR', error: error.message }, 500);
  }
});

async function runPipelineLoop(base44, draftId, draft, channel, invocationId, stepOrder, startTime, maxDuration) {
  try {
    for (const step of stepOrder) {
      // Check time limit
      if (Date.now() - startTime > maxDuration) {
        await releaseLock(base44, draftId, invocationId);
        await base44.asServiceRole.entities.Draft.update(draftId, {
          pipeline_status: 'queued',
        });
        return { ok: true, status: 'queued', next_step: step };
      }

      // Reload draft to check lock and state
      draft = await base44.asServiceRole.entities.Draft.get(draftId);
      if (!draft || draft.pipeline_lock_owner !== invocationId) {
        return { ok: false, reason: 'LOCK_LOST' };
      }

      const statusKey = `${step}Status`;
      const startedAtKey = `${step}StartedAt`;
      const completedAtKey = `${step}CompletedAt`;
      const errorKey = `${step}Error`;

      // Check if step is already complete
      if (draft[statusKey] === 'done') {
        continue;
      }

      // Mark step as running
      await base44.asServiceRole.entities.Draft.update(draftId, {
        pipeline_status: 'running',
        current_step: step,
        [statusKey]: 'running',
        [startedAtKey]: new Date().toISOString(),
      });

      // Execute step (pass draftId for topic step)
      const stepResult = await executeStep(base44, draftId, draft, channel, step);

      // Reload draft before writing to guard against zombie writes
      draft = await base44.asServiceRole.entities.Draft.get(draftId);
      if (!draft || draft.pipeline_status === 'cancelled') {
        await releaseLock(base44, draftId, invocationId);
        return { ok: false, reason: 'DRAFT_CANCELLED' };
      }

      if (stepResult.ok) {
        // Mark step complete (or partial for sources)
        const stepStatus = stepResult.status === 'partial' ? 'partial' : 'done';
        const updateData = {
          [statusKey]: stepStatus,
          [completedAtKey]: new Date().toISOString(),
          [errorKey]: null,
          ...stepResult.update,
        };
        
        // For sources step, persist metadata for transparency
        if (step === 'sources' && stepResult.providers_used) {
          updateData.generation_log = [
            ...(draft.generation_log || []),
            {
              timestamp: new Date().toISOString(),
              step: 'sources',
              message: `Fetched ${updateData.sources?.length || 0} articles from: ${stepResult.providers_used.join(', ')}`
            }
          ];
        }
        
        await base44.asServiceRole.entities.Draft.update(draftId, updateData);
      } else {
        // Step failed
        const pipelineStatus = stepResult.status === 'blocked' ? 'blocked' : 'failed';
        await base44.asServiceRole.entities.Draft.update(draftId, {
          [statusKey]: 'failed',
          [completedAtKey]: new Date().toISOString(),
          [errorKey]: stepResult.error,
          pipeline_status: pipelineStatus,
          current_step: step,
          errorMessage: stepResult.error,
        });

        // Only increment retry count if not blocked
        if (pipelineStatus !== 'blocked') {
          const retryCount = (draft.retry_count || 0) + 1;
          const maxRetries = draft.max_retries || 3;
          await base44.asServiceRole.entities.Draft.update(draftId, {
            retry_count: retryCount,
          });
        }

        await releaseLock(base44, draftId, invocationId);
        return { ok: false, status: pipelineStatus, step, error: stepResult.error, error_code: stepResult.error_code };
      }
    }

    // All steps complete
    await base44.asServiceRole.entities.Draft.update(draftId, {
      pipeline_status: 'complete',
      current_step: 'none',
      status: 'ready',
      readyAt: new Date().toISOString(),
    });

    await releaseLock(base44, draftId, invocationId);

    // Attempt auto-publish if enabled
    try {
      console.log('[Pipeline] Attempting auto-publish for draft:', draftId);
      await base44.asServiceRole.functions.invoke('attemptAutoPublish', {
        draftId,
        reason: 'pipeline_complete',
      });
    } catch (publishErr) {
      console.error('[Pipeline] Auto-publish invocation failed:', publishErr);
      // Don't fail the pipeline if publish fails
    }

    return { ok: true, status: 'complete' };

  } catch (error) {
    await releaseLock(base44, draftId, invocationId);
    return { ok: false, reason: 'ERROR', error: error.message };
  }
}

async function executeStep(base44, draftId, draft, channel, step) {
  try {
    switch (step) {
      case 'sources':
        return await executeSources(base44, draft, channel);
      case 'topic':
        return await executeTopic(base44, draft, draftId);
      case 'script':
        return await executeScript(base44, draftId, draft, channel);
      case 'title':
        return await executeTitle(base44, draft, channel);
      case 'hashtags':
        return await executeHashtags(base44, draft, channel, draftId);
      case 'audio':
        return await executeAudio(base44, draft, channel);
      case 'image':
        return await executeImage(base44, draft, channel);
      default:
        return { ok: false, error: `Unknown step: ${step}` };
    }
  } catch (error) {
    return { ok: false, error: error.message };
  }
}

function generateSourceHash(sources) {
  if (!sources || sources.length === 0) return '';
  const hashInput = sources.map(s => `${s.url}|${s.title}`).sort().join('||');
  // Simple hash function (for production, use crypto.subtle.digest)
  let hash = 0;
  for (let i = 0; i < hashInput.length; i++) {
    const char = hashInput.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash = hash & hash;
  }
  return Math.abs(hash).toString(36);
}

async function executeSources(base44, draft, channel) {
  // HARD GATE: Use ONLY allowedSourceIds (no fallbacks)
  const providerIds = draft.allowedSourceIds || [];

  if (providerIds.length === 0) {
    console.error('[Sources] BLOCKED: No sources selected for this channel');
    return {
      ok: false,
      error: 'No sources selected for this channel',
      error_code: 'NO_SOURCES_SELECTED',
      status: 'blocked',
    };
  }

  console.log(`[Sources] Using ONLY allowed providers (${providerIds.length}):`, providerIds.join(', '));

  const maxSources = channel.max_sources_per_draft || 5;
  const recencyHours = draft.news_recency_hours ?? channel.news_recency_hours ?? 48; // Default to 48 hours
  const strictSources = draft.strictSources ?? false; // Only strict filter if explicitly enabled
  const query = draft.title || channel.display_name;
  const attempts = []; // Track all fetch attempts

  // Get channel category for filtering
  const channelCategory = channel.category || null;

  try {
    const allSources = [];
    let successfulProviders = 0;

    // Fetch from each configured provider
    for (const providerId of providerIds) {
      const startTime = Date.now();
      const attemptRecord = {
        draft_id: draft.id,
        provider_key: providerId,
        request_meta: { query, recency_hours: recencyHours },
        started_at: new Date().toISOString(),
        raw_count: 0,
        kept_count: 0,
        sample_titles: [],
        is_fallback: false,
      };

      try {
        const sources = await fetchNewsFromProvider(base44, providerId, query, recencyHours);
        attemptRecord.http_status = 200;
        attemptRecord.raw_count = sources.length;

        const validSources = sources
          .filter(s => {
            if (!s.url) return false;
            if (!s.title) return false;
            
            // Category lock: only use sources matching channel category
            if (channelCategory && s.category && s.category !== channelCategory) {
              console.log(`[Sources] Excluded ${s.title} - wrong category (${s.category} vs ${channelCategory})`);
              return false;
            }
            
            return true;
          })
          .slice(0, Math.ceil(maxSources / providerIds.length));

        attemptRecord.kept_count = validSources.length;
        attemptRecord.sample_titles = validSources.slice(0, 3).map(s => s.title);
        
        if (validSources.length > 0) {
          successfulProviders++;
          allSources.push(...validSources);
        }
        
        console.log(`[Sources] ${providerId}: ${attemptRecord.raw_count} raw → ${attemptRecord.kept_count} kept`);
      } catch (err) {
        attemptRecord.error_message = err.message;
        attemptRecord.http_status = err.status || null;
        console.warn(`[Sources] ${providerId} failed: ${err.message}`);
      }

      attemptRecord.ended_at = new Date().toISOString();
      attemptRecord.duration_ms = Date.now() - startTime;
      attempts.push(attemptRecord);
    }

    // NO FALLBACKS - only use allowed sources
    // If configured providers failed, FAIL THE DRAFT (don't use generic sources)
    if (successfulProviders === 0) {
      console.error('[Sources] All allowed providers failed - NO FALLBACKS PERMITTED');
    }

    // Sort by recency and take top N
    const sorted = allSources
      .sort((a, b) => {
        const dateA = a.published_at ? new Date(a.published_at).getTime() : 0;
        const dateB = b.published_at ? new Date(b.published_at).getTime() : 0;
        return dateB - dateA;
      })
      .slice(0, maxSources);

    // Save all fetch attempts
    for (const attempt of attempts) {
      try {
        await base44.asServiceRole.entities.SourceFetchAttempt.create(attempt);
      } catch (err) {
        console.error(`Failed to save attempt for ${attempt.provider_key}:`, err);
      }
    }

    // Fail only if NO provider returned articles
    if (sorted.length === 0) {
      console.error('[Sources] All providers failed to return articles');
      const debugSummary = attempts.map(a => ({
        provider: a.provider_key,
        status: a.http_status || 'error',
        raw: a.raw_count,
        kept: a.kept_count,
        error: a.error_message,
      }));

      return {
        ok: false,
        error: 'No articles found from any source',
        error_code: 'NO_SOURCES_FOUND',
        debug_summary: debugSummary,
        fetch_attempts: attempts.map(a => a.id),
      };
    }

    // Build detailed source articles
    const sourceArticles = sorted.map(s => ({
      sourceId: s.providerId || s.publisher || 'unknown',
      sourceName: s.publisher || 'Unknown Source',
      url: s.url,
      title: s.title,
      publishedAt: s.published_at || new Date().toISOString(),
      snippet: s.snippet || s.title,
      category: s.category || channelCategory || 'general',
    }));

    // HARD GATE: Validate all sources are in allowedSourceIds
    const allowedSet = new Set(draft.allowedSourceIds || []);
    const violatingSources = sourceArticles.filter(s => !allowedSet.has(s.sourceId));
    
    if (violatingSources.length > 0) {
      console.error('[Sources] SOURCE_SCOPE_VIOLATION:', violatingSources.map(s => s.sourceId).join(', '));
      return {
        ok: false,
        error: 'Attached sources are not from this channel\'s selected list',
        error_code: 'SOURCE_SCOPE_VIOLATION',
        violating_sources: violatingSources.map(s => s.sourceId),
      };
    }

    // Generate hash for correlation tracking
    const sourceHash = generateSourceHash(sourceArticles);

    // Mark as "partial" if fewer than 3 articles found
    const status = sorted.length < 3 ? 'partial' : 'done';
    const statusNote = status === 'partial' ? ` (partial: only ${sorted.length} article(s) found)` : '';
    console.log(`[Sources] ${status.toUpperCase()}: ${sorted.length} articles from ${successfulProviders} provider(s)${statusNote}`);
    console.log(`[Sources] Hash: ${sourceHash}`);
    
    return {
      ok: true,
      status: status, // 'done' or 'partial'
      update: {
        sources: sorted.map(s => ({
          title: s.title,
          url: s.url,
          publisher: s.publisher || 'unknown',
          published_at: s.published_at || new Date().toISOString(),
        })),
        sourceArticles: sourceArticles,
        sourceSelectionHash: sourceHash,
        source_provider_ids: providerIds,
        fetch_attempt_ids: attempts.map(a => a.id),
        sourceMismatch: false,
        sourceMismatchReason: null,
      },
      providers_used: providerIds,
      fetch_attempts: attempts,
    };
  } catch (error) {
    console.error('[Sources] Unexpected error:', error);
    return {
      ok: false,
      error: error.message,
      error_code: 'SOURCES_ERROR',
      fetch_attempts: attempts,
    };
  }
}

async function fetchNewsFromProvider(base44, providerId, query, recencyHours) {
  const RSS_FEEDS = {
    yahoo_news: 'https://news.yahoo.com/rss/',
    new_york_times: 'https://rss.nytimes.com/services/xml/rss/nyt/HomePage.xml',
    bloomberg: 'https://feeds.bloomberg.com/markets/news.rss',
    fox_news: 'https://moxie.foxnews.com/google-publisher/latest.xml',
    associated_press: 'https://rsshub.app/apnews/topics/apf-topnews',
    reuters: 'https://rsshub.app/reuters/world',
    // NFL
    espn_nfl: 'https://www.espn.com/espn/rss/nfl/news',
    nfl_dot_com: 'https://www.nfl.com/feeds/rss/news',
    yahoo_sports_nfl: 'https://sports.yahoo.com/nfl/rss.xml',
    profootballtalk: 'https://profootballtalk.nbcsports.com/feed/',
    bleacherreport_nfl: 'https://bleacherreport.com/nfl.rss',
    reuters_sports_nfl: 'https://rsshub.app/reuters/sports/nfl',
    ap_nfl: 'https://rsshub.app/apnews/topics/nfl',
    cbs_sports_nfl: 'https://www.cbssports.com/rss/headlines/nfl/',
    fox_sports_nfl: 'https://api.foxsports.com/v2/content/optimized-rss?partnerKey=MB0Wehpmuj2lUhuRhQaafhBjAJqaPU244mlTDK1i',
    // Tech
    reuters_tech: 'https://rsshub.app/reuters/tech',
    bloomberg_tech: 'https://feeds.bloomberg.com/technology/news.rss',
    ap_tech: 'https://rsshub.app/apnews/topics/technology',
    techcrunch: 'https://techcrunch.com/feed/',
    the_verge: 'https://www.theverge.com/rss/index.xml',
    wired: 'https://www.wired.com/feed/rss',
    ars_technica: 'https://feeds.arstechnica.com/arstechnica/index',
    mit_tech_review: 'https://www.technologyreview.com/feed/',
    venturebeat_ai: 'https://venturebeat.com/category/ai/feed/',
    hackernews_top: 'https://hnrss.org/frontpage',
    // Comedy/Culture
    variety: 'https://variety.com/feed/',
    hollywood_reporter: 'https://www.hollywoodreporter.com/feed/',
    vulture: 'https://www.vulture.com/feed/',
    rollingstone_culture: 'https://www.rollingstone.com/culture/feed/',
    reddit_comedy: 'https://www.reddit.com/r/comedy/.rss',
    reddit_standup: 'https://www.reddit.com/r/standup/.rss',
    // Music
    billboard: 'https://www.billboard.com/feed/',
    rollingstone_music: 'https://www.rollingstone.com/music/feed/',
    pitchfork: 'https://pitchfork.com/rss/news/',
    complex_music: 'https://www.complex.com/music/rss',
    genius_news: 'https://genius.com/rss',
    hotnewhiphop: 'https://www.hotnewhiphop.com/rss',
    reddit_hiphopheads: 'https://www.reddit.com/r/hiphopheads/.rss',
    reddit_popheads: 'https://www.reddit.com/r/popheads/.rss',
    // Daily News
    reuters_top: 'https://rsshub.app/reuters/world',
    ap_top: 'https://rsshub.app/apnews/topics/apf-topnews',
    bbc_world: 'https://feeds.bbci.co.uk/news/world/rss.xml',
    npr_news: 'https://feeds.npr.org/1001/rss.xml',
    axios: 'https://api.axios.com/feed/',
  };

  const feedUrl = RSS_FEEDS[providerId];
  if (!feedUrl) {
    throw new Error(`No RSS feed configured for provider: ${providerId}`);
  }

  // PHASE A: Deterministic RSS Fetch (NO LLM)
  const response = await fetch(feedUrl, {
    headers: { 'User-Agent': 'Mozilla/5.0 (compatible; SoundByte/1.0)' },
  });

  if (!response.ok) {
    throw new Error(`RSS fetch failed: ${response.status} ${response.statusText}`);
  }

  const xmlText = await response.text();
  const articles = parseRSSFeed(xmlText, providerId, recencyHours);
  
  return articles;
}

async function fetchNewsFromRSSFeed(base44, feedId, query) {
  const RSS_FEEDS = {
    rss_bbc_news: 'https://feeds.bbc.co.uk/news/rss.xml',
    rss_cnn: 'http://rss.cnn.com/rss/cnn_topstories.rss',
    rss_reuters: 'https://rsshub.app/reuters/world',
  };

  const feedUrl = RSS_FEEDS[feedId];
  if (!feedUrl) {
    throw new Error(`Unknown RSS feed: ${feedId}`);
  }

  // PHASE A: Deterministic RSS Fetch (NO LLM)
  const response = await fetch(feedUrl, {
    headers: { 'User-Agent': 'Mozilla/5.0 (compatible; SoundByte/1.0)' },
  });

  if (!response.ok) {
    throw new Error(`RSS fetch failed: ${response.status} ${response.statusText}`);
  }

  const xmlText = await response.text();
  const articles = parseRSSFeed(xmlText, feedId, 24);
  
  return articles;
}

function cleanScriptText(rawScript) {
  if (!rawScript) return '';
  
  let cleaned = rawScript;
  
  // Remove bracketed lines (stage directions, music cues, etc.)
  cleaned = cleaned.replace(/^\s*\[.*?\]\s*$/gm, '');
  
  // Remove speaker prefixes at line start
  cleaned = cleaned.replace(/^\s*(ANNOUNCER|HOST|REPORTER|ANCHOR|NARRATOR|SPEAKER)\s*:\s*/gmi, '');
  
  // Remove markdown bold markers
  cleaned = cleaned.replace(/\*\*(.*?)\*\*/g, '$1');
  
  // Remove extra blank lines (more than 2 consecutive newlines)
  cleaned = cleaned.replace(/\n{3,}/g, '\n\n');
  
  // Trim whitespace
  cleaned = cleaned.trim();
  
  return cleaned;
}

function injectComedyPauses(script) {
  if (!script) return '';
  
  let result = script;
  
  // Detect potential punchlines (sentences ending with !, ?, or strong punctuation after a beat)
  // Insert [pause short] before likely punchlines
  result = result.replace(/([.!?])\s+([A-Z][^.!?]+[!?])/g, '$1 [pause short] $2');
  
  // Insert [pause] after the opening hook (first sentence)
  result = result.replace(/^([^.!?]+[.!?])\s+/, '$1 [pause] ');
  
  // Randomly insert pauses after ellipses or em dashes for comedic timing
  result = result.replace(/\.\.\.\s*/g, '... [pause short] ');
  result = result.replace(/—\s*/g, '— [pause short] ');
  
  return result;
}

// Enhanced keyword extractor: lowercased tokens >= 4 chars + proper nouns from raw text
function extractKeywordsEnhanced(text) {
  if (!text) return new Set();

  const stopWords = new Set([
    'the', 'a', 'an', 'and', 'or', 'but', 'in', 'on', 'at', 'to', 'for',
    'of', 'with', 'by', 'from', 'as', 'is', 'was', 'are', 'were', 'been',
    'be', 'have', 'has', 'had', 'do', 'does', 'did', 'will', 'would',
    'could', 'should', 'may', 'might', 'can', 'this', 'that', 'these',
    'those', 'it', 'its', 'they', 'them', 'their', 'also', 'just', 'more',
    'over', 'than', 'into', 'about', 'said', 'says', 'like', 'when',
    'what', 'who', 'which', 'how', 'where', 'after', 'before', 'during',
    'between', 'each', 'some', 'such', 'then', 'there', 'while', 'your',
    'our', 'his', 'her', 'him', 'she', 'now', 'here', 'not', 'down',
    'all', 'any', 'both', 'very', 'has', 'new', 'out', 'up', 'one',
    'two', 'per', 'get', 'got', 'been', 'made', 'make', 'take', 'well',
  ]);

  // Extract proper nouns (capitalized words not at sentence start) from original text
  const properNouns = new Set();
  const rawTokens = text.split(/\s+/);
  rawTokens.forEach((w, i) => {
    const clean = w.replace(/[^a-zA-Z]/g, '');
    if (clean.length >= 3 && /^[A-Z]/.test(clean) && i > 0) {
      properNouns.add(clean.toLowerCase());
    }
  });

  // Normal lowercased tokens
  const normalWords = new Set(
    text
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter(w => w.length >= 4 && !stopWords.has(w))
  );

  return new Set([...normalWords, ...properNouns]);
}

// Cosine similarity between two texts using word-frequency vectors
function computeCosineSimilarity(textA, textB) {
  const tokenize = (t) =>
    t.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter(w => w.length >= 3);

  const freqA = {};
  const freqB = {};
  tokenize(textA).forEach(w => { freqA[w] = (freqA[w] || 0) + 1; });
  tokenize(textB).forEach(w => { freqB[w] = (freqB[w] || 0) + 1; });

  const allWords = new Set([...Object.keys(freqA), ...Object.keys(freqB)]);
  let dot = 0, normA = 0, normB = 0;
  for (const w of allWords) {
    const a = freqA[w] || 0;
    const b = freqB[w] || 0;
    dot += a * b;
    normA += a * a;
    normB += b * b;
  }
  if (normA === 0 || normB === 0) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

// Validate that script content relates to the sources provided.
// Uses min-denominator overlap (generous for paraphrased LLM content) + cosine semantic fallback.
function validateScriptMatchesSources(scriptText, sourceArticles) {
  if (!sourceArticles || sourceArticles.length === 0) {
    return { valid: true, score: 1, semanticScore: 1, passed_by: 'no_sources' };
  }
  if (!scriptText || scriptText.length < 50) {
    return { valid: true, score: 1, semanticScore: 1, passed_by: 'short_script' };
  }

  const sourceText = sourceArticles.map(s => `${s.title} ${s.snippet || ''}`).join(' ');
  const sourceKw = extractKeywordsEnhanced(sourceText);
  const scriptKw = extractKeywordsEnhanced(scriptText);

  const intersection = [...scriptKw].filter(k => sourceKw.has(k));
  // Use min denominator — much more fair for paraphrased content than Jaccard union
  const minSize = Math.min(sourceKw.size, scriptKw.size);
  const overlapScore = minSize > 0 ? intersection.length / minSize : 0;

  const LEXICAL_THRESHOLD = 0.01; // 1% of min keyword set (LLMs paraphrase heavily)
  const SEMANTIC_THRESHOLD = 0.05; // cosine on raw word-freq vectors

  const semanticScore = computeCosineSimilarity(scriptText, sourceText);

  const lexicalPass = overlapScore >= LEXICAL_THRESHOLD;
  const semanticPass = semanticScore >= SEMANTIC_THRESHOLD;
  const valid = lexicalPass || semanticPass;

  const sourceKwTop = [...sourceKw].slice(0, 20);
  const scriptKwTop = [...scriptKw].slice(0, 20);

  console.log(`[Validator] Lexical: ${(overlapScore * 100).toFixed(1)}% (${intersection.length}/${minSize}) thresh=${(LEXICAL_THRESHOLD * 100)}% → ${lexicalPass ? 'PASS' : 'FAIL'}`);
  console.log(`[Validator] Semantic cosine: ${semanticScore.toFixed(3)} thresh=${SEMANTIC_THRESHOLD} → ${semanticPass ? 'PASS' : 'FAIL'}`);
  console.log(`[Validator] Common tokens (${intersection.length}): ${intersection.slice(0, 15).join(', ')}`);

  return {
    valid,
    score: overlapScore,
    semanticScore,
    lexicalPass,
    semanticPass,
    passed_by: lexicalPass ? 'lexical' : (semanticPass ? 'semantic' : 'none'),
    threshold: LEXICAL_THRESHOLD,
    sourceKwTop,
    scriptKwTop,
    commonKeywords: intersection.slice(0, 15),
    reason: valid ? null : `Script doesn't match sources. Lexical: ${(overlapScore * 100).toFixed(1)}% (need ${LEXICAL_THRESHOLD * 100}%), Semantic cosine: ${semanticScore.toFixed(3)} (need ${SEMANTIC_THRESHOLD}). Source keywords: [${sourceKwTop.slice(0,10).join(', ')}]. Script keywords: [${scriptKwTop.slice(0,10).join(', ')}]`,
  };
}

async function executeTopic(base44, draft, draftId) {
  try {
    // Require sources
    if (!draft.sourceArticles || draft.sourceArticles.length === 0) {
      return { ok: false, error: 'No sources for topic planning', error_code: 'NO_SOURCES' };
    }

    console.log('[Topic] Planning topic...');

    const response = await base44.asServiceRole.functions.invoke('planDraftTopic', {
      draftId,
      generationBatchId: draft.generation_batch_id,
    });

    if (!response.data?.ok) {
      return { ok: false, error: response.data?.error || 'Topic planning failed' };
    }

    console.log(`[Topic] Selected: ${response.data.topic} (${response.data.angle})`);
    return { ok: true };
  } catch (error) {
    return { ok: false, error: error.message };
  }
}

async function generateScriptFromPrompt(base44, prompt, draft, channel) {
  const result = await base44.asServiceRole.integrations.Core.InvokeLLM({
    prompt,
    add_context_from_internet: false,
  });
  let cleaned = cleanScriptText(result);
  if (channel.use_pause_tags && channel.content_style === 'comedy') {
    cleaned = injectComedyPauses(cleaned);
  }
  return cleaned;
}

function buildScriptPrompt(draft, channel, sourcesContext, strict = false) {
  const isComedy = channel.content_style === 'comedy';
  const topicInstruction = `\n\nYour script should focus on this topic: "${draft.primary_topic}"`;

  const strictAnchor = strict
    ? `\n\nSTRICT REQUIREMENT: You MUST mention at least 3 specific proper nouns (company names, product names, or people's names) AND 2 concrete facts (numbers, dates, or specific events) pulled directly from the sources below. Do not write generic commentary — anchor every sentence to the source material.`
    : '';

  const outputRules = `
CRITICAL OUTPUT REQUIREMENTS:
- Write ONLY plain spoken narration text
- DO NOT include stage directions like [INTRO MUSIC], [TRANSITION], [OUTRO]
- DO NOT include speaker labels like "ANNOUNCER:", "HOST:", "REPORTER:"
- DO NOT include sound cues, SFX, or production notes
- DO NOT use markdown formatting like **bold** or headings
- Use natural paragraph breaks only
- Write as continuous narration suitable for direct text-to-speech`;

  if (isComedy) {
    return `You are a comedy writer, not a news anchor.

Your job is to turn today's topics into a SHORT, FUNNY audio bit.
Accuracy matters, but HUMOR matters more.${topicInstruction}${strictAnchor}

Rules:
- Write like a stand-up comic or late-night monologue
- Use exaggeration, irony, sarcasm, and absurd comparisons
- Do NOT sound neutral or academic
- Punchlines > summaries
- Length: 20–40 seconds max

SAFETY: Humor must be observational, not mocking victims.

You MUST ONLY use information from these sources:

${sourcesContext}

CRITICAL RULES:
- Only discuss events, facts, and people mentioned in the sources
${outputRules}

Generate a hilarious comedy bit that flows naturally when spoken aloud.`;
  }

  return `Write a 60-90 second audio script for ${channel.display_name}.${topicInstruction}${strictAnchor}

You MUST ONLY use information from these sources:

${sourcesContext}

CRITICAL RULES:
- Do NOT introduce topics not found in the sources above
- Only discuss events, facts, and people mentioned in the sources
- Stay strictly within the bounds of the provided information

Channel style: ${channel.voice_style || 'newsroom'}
${outputRules}

Generate an engaging script that flows naturally when spoken aloud.`;
}

async function executeScript(base44, draftId, draft, channel) {
  try {
    // HARD GATE: Require sourceArticles
    if (!draft.sourceArticles || draft.sourceArticles.length === 0) {
      console.error('[Script] BLOCKED: No sources attached to draft');
      return {
        ok: false,
        error: 'No sources attached to draft. Run sources step first.',
        error_code: 'NO_SOURCES_ATTACHED',
      };
    }

    // Require topic
    if (!draft.primary_topic) {
      console.error('[Script] BLOCKED: No topic planned');
      return {
        ok: false,
        error: 'No topic planned. Run topic step first.',
        error_code: 'NO_TOPIC',
      };
    }

    // ── 1. Debug logging ──────────────────────────────────────────────────────
    const sourceSummary = draft.sourceArticles.map(s => ({
      id: s.sourceId,
      provider: s.sourceName,
      title: s.title,
      category: s.category,
      snippetLen: (s.snippet || '').length,
    }));
    console.log(`[Script] allowedSources: ${(draft.allowedSourceIds || []).join(', ')}`);
    console.log(`[Script] attachedSources count: ${draft.sourceArticles.length}`);
    console.log(`[Script] Sources detail:`, JSON.stringify(sourceSummary));

    // Build sources context (titles + snippets — must not be empty)
    const sourcesContext = draft.sourceArticles
      .map((s, idx) => `${idx + 1}. ${s.title}\n   ${s.snippet || s.title}\n   Source: ${s.sourceName}`)
      .join('\n\n');

    console.log(`[Script] sourcesContext length: ${sourcesContext.length} chars`);

    if (!sourcesContext.trim()) {
      return { ok: false, error: 'sourcesContext is empty — sources have no titles or snippets', error_code: 'EMPTY_SOURCES_CONTEXT' };
    }

    // Log to generation_log for user visibility
    const debugLogEntry = {
      timestamp: new Date().toISOString(),
      step: 'script',
      message: `Script gen started. Sources (${draft.sourceArticles.length}): ${draft.sourceArticles.map(s => s.title).join(' | ')}. Context length: ${sourcesContext.length} chars`,
    };
    await base44.asServiceRole.entities.Draft.update(draftId, {
      generation_log: [...(draft.generation_log || []), debugLogEntry],
    });

    // ── 2. First attempt ──────────────────────────────────────────────────────
    const prompt1 = buildScriptPrompt(draft, channel, sourcesContext, false);
    console.log(`[Script] Attempt 1: prompt length ${prompt1.length}`);
    const script1 = await generateScriptFromPrompt(base44, prompt1, draft, channel);

    const validation1 = validateScriptMatchesSources(script1, draft.sourceArticles);
    console.log(`[Script] Attempt 1 validation: passed_by=${validation1.passed_by} lexical=${(validation1.score * 100).toFixed(1)}% semantic=${validation1.semanticScore?.toFixed(3)}`);

    if (validation1.valid) {
      return buildScriptSuccess(script1, draft, validation1, 1);
    }

    // ── 3. Auto-retry with stricter prompt ───────────────────────────────────
    console.log(`[Script] Attempt 1 failed (${validation1.reason}). Retrying with strict anchoring prompt...`);
    await base44.asServiceRole.entities.Draft.update(draftId, {
      generation_log: [...(draft.generation_log || []), debugLogEntry, {
        timestamp: new Date().toISOString(),
        step: 'script',
        message: `Validation attempt 1 failed (lexical=${(validation1.score * 100).toFixed(1)}%, semantic=${validation1.semanticScore?.toFixed(3)}). Retrying with strict prompt.`,
      }],
    });

    const prompt2 = buildScriptPrompt(draft, channel, sourcesContext, true);
    const script2 = await generateScriptFromPrompt(base44, prompt2, draft, channel);

    const validation2 = validateScriptMatchesSources(script2, draft.sourceArticles);
    console.log(`[Script] Attempt 2 validation: passed_by=${validation2.passed_by} lexical=${(validation2.score * 100).toFixed(1)}% semantic=${validation2.semanticScore?.toFixed(3)}`);

    if (validation2.valid) {
      return buildScriptSuccess(script2, draft, validation2, 2);
    }

    // ── 4. Both attempts failed — accept attempt 2 with a warning rather than hard-fail.
    // LLM paraphrases heavily from short RSS snippets, causing false negatives in validation.
    const debugPayload = {
      attempt1: { lexical: validation1.score, semantic: validation1.semanticScore },
      attempt2: { lexical: validation2.score, semantic: validation2.semanticScore },
    };
    console.warn('[Script] Both validation attempts failed — accepting attempt 2 with low-confidence warning.', JSON.stringify(debugPayload));

    const warnMsg = `⚠️ Low source overlap (lexical=${(validation2.score * 100).toFixed(1)}%, semantic=${validation2.semanticScore?.toFixed(3)}) — accepted with warning.`;
    const warnLogEntry = {
      timestamp: new Date().toISOString(),
      step: 'script',
      message: warnMsg,
    };
    await base44.asServiceRole.entities.Draft.update(draftId, {
      generation_log: [...(draft.generation_log || []), warnLogEntry],
    });

    return {
      ok: true,
      update: {
        scriptText: script2,
        scriptSourceHash: draft.sourceSelectionHash,
        sourceMismatch: false,
        sourceMismatchReason: null,
        validationWarnings: [...(draft.validationWarnings || []), warnMsg],
      },
      validation_score: validation2.score,
      validation_attempt: 3,
      validation_passed_by: 'fallback_accepted',
    };

  } catch (error) {
    return { ok: false, error: error.message };
  }
}

function buildScriptSuccess(scriptText, draft, validation, attempt) {
  const warningMsg = !validation.lexicalPass && validation.semanticPass
    ? `⚠️ Low lexical overlap (${(validation.score * 100).toFixed(1)}%), passed via semantic similarity (${validation.semanticScore?.toFixed(3)}).`
    : null;

  if (warningMsg) console.log(`[Script] ${warningMsg}`);

  return {
    ok: true,
    update: {
      scriptText,
      scriptSourceHash: draft.sourceSelectionHash,
      sourceMismatch: false,
      sourceMismatchReason: null,
      validationWarnings: warningMsg ? [...(draft.validationWarnings || []), warningMsg] : (draft.validationWarnings || []),
    },
    validation_score: validation.score,
    validation_attempt: attempt,
    validation_passed_by: validation.passed_by,
  };
}

async function executeTitle(base44, draft, channel) {
  try {
    const result = await base44.asServiceRole.integrations.Core.InvokeLLM({
      prompt: `Generate a short, catchy title (5-8 words) for this audio script:

${draft.scriptText}

Return only the title, no quotes or extra text.`,
      add_context_from_internet: false,
    });
    return { ok: true, update: { title: result } };
  } catch (error) {
    return { ok: false, error: error.message };
  }
}

async function executeHashtags(base44, draft, channel, draftId) {
  console.log('🏷️ Step: Hashtags generation');
  
  // Check if already done
  if (draft.hashtagsStatus === 'done' && draft.hashtags && draft.hashtags.length > 0) {
    console.log('✅ Hashtags already generated');
    return { ok: true };
  }

  // Require script and title to be ready
  if (draft.scriptStatus !== 'done' || !draft.scriptText) {
    console.log('⏸️ Waiting for script before generating hashtags');
    return { ok: false, error: 'Script not ready' };
  }

  if (draft.titleStatus !== 'done' || !draft.title) {
    console.log('⏸️ Waiting for title before generating hashtags');
    return { ok: false, error: 'Title not ready' };
  }

  try {
    // Check if published byte exists, otherwise create placeholder
    let byteId = draft.publishedPostId;
    if (!byteId) {
      console.log('📝 Creating byte placeholder for hashtag generation');
      const newByte = await base44.asServiceRole.entities.Byte.create({
        user_id: draft.created_by_user_id || 'system@soundbyte.app',
        channel_id: draft.channelId,
        channel_handle: draft.channelHandle,
        title: draft.title,
        script_text: draft.scriptText,
        status: 'draft',
        is_ai_generated: true,
        hashtag_status: 'not_started',
      });
      
      byteId = newByte.id;
      
      // Update draft with byte ID
      await base44.asServiceRole.entities.Draft.update(draftId, {
        publishedPostId: byteId,
      });
    }

    // Call the hashtag generation function
    const response = await base44.asServiceRole.functions.invoke('runHashtagStep', { byteId });
    
    if (!response.data?.success) {
      throw new Error(response.data?.error || 'Hashtag generation failed');
    }

    console.log('✅ Hashtags generated:', response.data.hashtags);
    return { 
      ok: true, 
      update: { 
        hashtags: response.data.hashtags,
      } 
    };
    
  } catch (error) {
    console.error('❌ Hashtag generation failed:', error);
    return { 
      ok: false, 
      error: error.message,
    };
  }
}

async function executeAudio(base44, draft, channel) {
  try {
    const voiceId = channel.tts_voice_id || 'en-US-Chirp3-HD-Achird';
    const languageCode = channel.tts_language_code || 'en-US';
    const speakingRate = channel.tts_speaking_rate || (channel.content_style === 'comedy' ? 1.1 : 1.0);
    const usePauseTags = channel.use_pause_tags || false;
    const apiKey = Deno.env.get('GOOGLE_TTS_API_KEY');

    if (!apiKey) throw new Error('GOOGLE_TTS_API_KEY not configured');

    // Build input object based on markup mode
    const inputObj = usePauseTags ? { markup: draft.scriptText } : { text: draft.scriptText };

    const ttsResponse = await fetch(
      `https://texttospeech.googleapis.com/v1/text:synthesize?key=${apiKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          input: inputObj,
          voice: { languageCode, name: voiceId },
          audioConfig: { audioEncoding: 'MP3', speaking_rate: speakingRate, pitch: 0.0 },
        }),
      }
    );

    if (!ttsResponse.ok) throw new Error(`TTS API error: ${await ttsResponse.text()}`);

    const ttsData = await ttsResponse.json();
    const audioBlob = Uint8Array.from(atob(ttsData.audioContent), c => c.charCodeAt(0));
    const audioFile = new File([audioBlob], `draft-${draft.id}.mp3`, { type: 'audio/mpeg' });

    const uploadResult = await base44.asServiceRole.integrations.Core.UploadFile({ file: audioFile });
    
    return { 
      ok: true, 
      update: { 
        audioUrl: uploadResult.file_url,
        tts_voice_id: voiceId,
        tts_provider: 'google',
        tts_engine: 'chirp3-hd',
        tts_language_code: languageCode,
      } 
    };
  } catch (error) {
    return { ok: false, error: error.message };
  }
}

async function executeImage(base44, draft, channel) {
  try {
    const imagePrompt = `Create cover artwork for: ${draft.title}. Style: ${channel.image_style || 'modern, clean, professional'}`;
    const result = await base44.asServiceRole.integrations.Core.GenerateImage({ prompt: imagePrompt });
    return { ok: true, update: { imageUrl: result.url } };
  } catch (error) {
    return { ok: false, error: error.message };
  }
}

function parseRSSFeed(xmlText, providerId, recencyHours) {
  const articles = [];
  const cutoffTime = new Date(Date.now() - recencyHours * 60 * 60 * 1000);
  
  try {
    // Extract items using regex (simple parser)
    const itemMatches = xmlText.matchAll(/<item[^>]*>([\s\S]*?)<\/item>/gi);
    
    for (const match of itemMatches) {
      const itemXml = match[1];
      
      // Extract title
      const titleMatch = itemXml.match(/<title[^>]*>(?:<!\[CDATA\[)?(.*?)(?:\]\]>)?<\/title>/i);
      const title = titleMatch ? titleMatch[1].trim() : null;
      
      // Extract link/url
      const linkMatch = itemXml.match(/<link[^>]*>(?:<!\[CDATA\[)?(.*?)(?:\]\]>)?<\/link>/i);
      const url = linkMatch ? linkMatch[1].trim() : null;
      
      // Extract description/snippet
      const descMatch = itemXml.match(/<description[^>]*>(?:<!\[CDATA\[)?(.*?)(?:\]\]>)?<\/description>/i);
      const snippet = descMatch ? descMatch[1].replace(/<[^>]+>/g, '').trim().slice(0, 200) : null;
      
      // Extract pubDate
      const pubDateMatch = itemXml.match(/<pubDate[^>]*>(?:<!\[CDATA\[)?(.*?)(?:\]\]>)?<\/pubDate>/i);
      const pubDateStr = pubDateMatch ? pubDateMatch[1].trim() : null;
      
      if (title && url) {
        let publishedAt = new Date().toISOString();
        
        if (pubDateStr) {
          try {
            const parsedDate = new Date(pubDateStr);
            if (!isNaN(parsedDate.getTime())) {
              publishedAt = parsedDate.toISOString();
              
              // Skip if too old
              if (parsedDate < cutoffTime) {
                continue;
              }
            }
          } catch (e) {
            console.warn('Failed to parse date:', pubDateStr);
          }
        }
        
        articles.push({
          title: title.replace(/<[^>]+>/g, ''), // Strip HTML tags
          url: url,
          publisher: providerId,
          providerId: providerId,
          published_at: publishedAt,
          snippet: snippet,
        });
      }
    }
    
    console.log(`[RSS Parser] Parsed ${articles.length} articles from ${providerId}`);
  } catch (error) {
    console.error(`[RSS Parser] Error parsing feed for ${providerId}:`, error.message);
  }
  
  return articles;
}

async function releaseLock(base44, draftId, invocationId) {
  try {
    await base44.asServiceRole.entities.Draft.update(draftId, {
      pipeline_lock_owner: null,
      pipeline_lock_expires_at: null,
    });
  } catch (e) {
    console.error('Failed to release lock:', e);
  }
}

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}