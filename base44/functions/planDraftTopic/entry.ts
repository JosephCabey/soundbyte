import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const { draftId, generationBatchId } = await req.json();

    if (!draftId) {
      return json({ ok: false, error: 'Missing draftId' }, 400);
    }

    // Load draft
    const draft = await base44.asServiceRole.entities.Draft.get(draftId);
    if (!draft) {
      return json({ ok: false, error: 'Draft not found' }, 404);
    }

    // Load channel
    const channel = await base44.asServiceRole.entities.AiChannel.get(draft.channelId);
    if (!channel) {
      return json({ ok: false, error: 'Channel not found' }, 404);
    }

    // Require sources
    if (!draft.sourceArticles || draft.sourceArticles.length === 0) {
      return json({ ok: false, error: 'No sources attached' }, 400);
    }

    console.log(`[Topic Planning] Draft ${draftId}, Channel: ${channel.handle}`);

    // Get channel angle
    const channelAngle = getChannelAngle(channel);

    // Extract candidate topics from sources
    const sourcesContext = draft.sourceArticles
      .map(s => `${s.title}\n${s.snippet || ''}`)
      .join('\n\n');

    // Generate candidate topics
    const candidateTopics = await generateCandidateTopics(base44, sourcesContext, channel, channelAngle);

    console.log(`[Topic Planning] Generated ${candidateTopics.length} candidates`);

    // Filter topics for overlaps
    const filterResult = await filterTopicOverlaps(base44, candidateTopics, draft, channel, generationBatchId, channelAngle);

    if (!filterResult.selected) {
      // Fallback: use first source title as topic
      console.warn('[Topic Planning] No unique topic found, using fallback');
      const fallbackTopic = draft.sourceArticles[0].title;
      const fallbackFingerprint = generateTopicFingerprint(normalizeTopic(fallbackTopic));

      await base44.asServiceRole.entities.Draft.update(draftId, {
        primary_topic: fallbackTopic,
        topic_fingerprint: fallbackFingerprint,
        topic_angle: channelAngle,
        secondary_topics: [],
        rejected_topics: filterResult.rejected,
      });

      return json({
        ok: true,
        topic: fallbackTopic,
        fingerprint: fallbackFingerprint,
        angle: channelAngle,
        fallback: true,
      });
    }

    // Update draft with selected topic
    await base44.asServiceRole.entities.Draft.update(draftId, {
      primary_topic: filterResult.selected.topic,
      topic_text: filterResult.selected.topic_text || filterResult.selected.topic,
      topic_fingerprint: filterResult.selected.fingerprint,
      topic_embedding: filterResult.selected.embedding || [],
      topic_angle: channelAngle,
      secondary_topics: filterResult.selected.secondary || [],
      rejected_topics: filterResult.rejected,
      similarity_score_to_blocker: filterResult.rejected.length > 0 ? 
        Math.max(...filterResult.rejected.map(r => r.similarity_score || 0)) : null,
    });

    console.log(`[Topic Planning] ✅ Selected: ${filterResult.selected.topic} (${filterResult.selected.fingerprint.slice(0, 8)})`);
    if (filterResult.rejected.length > 0) {
      console.log(`[Topic Planning] Rejected ${filterResult.rejected.length} candidates`);
    }

    return json({
      ok: true,
      topic: filterResult.selected.topic,
      fingerprint: filterResult.selected.fingerprint,
      angle: channelAngle,
      rejected_count: filterResult.rejected.length,
      fallback: filterResult.selected.fallback || false,
    });

  } catch (error) {
    console.error('[Topic Planning] Error:', error);
    return json({ ok: false, error: error.message }, 500);
  }
});

function getChannelAngle(channel) {
  const angleMap = {
    news: 'facts',
    tech: 'technology',
    comedy: 'satire',
    sports: 'sports',
    music: 'culture',
  };
  return angleMap[channel.content_style] || 'facts';
}

async function generateCandidateTopics(base44, sourcesContext, channel, angle) {
  const prompt = `Given these news sources, extract 5 distinct topic candidates suitable for a ${angle}-focused ${channel.display_name} audio byte.

Sources:
${sourcesContext}

For each topic:
- Primary topic: short phrase (2-4 words)
- Secondary angles: 1-2 supporting angles

Format as JSON array:
[
  {
    "topic": "Hollywood lobbying",
    "secondary": ["MMA", "vaccines"]
  },
  ...
]

IMPORTANT: Topics must be DISTINCT from each other. No duplicates or near-duplicates.`;

  const result = await base44.asServiceRole.integrations.Core.InvokeLLM({
    prompt,
    add_context_from_internet: false,
    response_json_schema: {
      type: 'object',
      properties: {
        topics: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              topic: { type: 'string' },
              secondary: { type: 'array', items: { type: 'string' } },
            },
          },
        },
      },
    },
  });

  return result.topics || [];
}

async function filterTopicOverlaps(base44, candidates, draft, channel, batchId, angle) {
  const rejected = [];
  
  // Load settings
  const settings = await loadDedupeSettings(base44);
  
  if (!settings.is_active) {
    console.log('[Similarity] Semantic checks disabled');
    // Fall back to fingerprint-only checks
    return await filterTopicOverlapsLegacy(base44, candidates, draft, channel, batchId, angle);
  }

  const now = new Date();
  const cutoffGlobal = new Date(now.getTime() - settings.lookback_hours_global * 60 * 60 * 1000);
  const cutoffChannel = new Date(now.getTime() - settings.lookback_hours_same_channel * 60 * 60 * 1000);

  // Build comparison sets
  const comparisonSets = await buildComparisonSets(base44, channel, batchId, cutoffGlobal, cutoffChannel, settings.max_candidates_to_compare);

  // Embed all candidates
  const embeddedCandidates = await Promise.all(
    candidates.map(async (c) => {
      const normalized = normalizeTopic(c.topic);
      const fingerprint = generateTopicFingerprint(normalized);
      const embedding = await embedTopic(base44, c.topic, fingerprint);
      
      return {
        ...c,
        fingerprint,
        embedding,
      };
    })
  );

  // Filter each candidate
  for (const candidate of embeddedCandidates) {
    // Rule 1: Exact fingerprint match
    const exactMatch = checkExactMatch(candidate, comparisonSets);
    if (exactMatch) {
      rejected.push({
        topic: candidate.topic,
        fingerprint: candidate.fingerprint,
        reason: `Exact match: ${exactMatch.reason}`,
        blocked_by_type: exactMatch.type,
        matched_topic: exactMatch.matched_topic,
        similarity_score: 1.0,
      });
      continue;
    }

    // Rule 2: Semantic similarity
    const similarityBlock = await checkSemanticSimilarity(base44, candidate, comparisonSets, settings);
    if (similarityBlock) {
      rejected.push({
        topic: candidate.topic,
        fingerprint: candidate.fingerprint,
        reason: `Too similar (${(similarityBlock.score * 100).toFixed(1)}%)`,
        blocked_by_type: similarityBlock.type,
        matched_topic: similarityBlock.matched_topic,
        similarity_score: similarityBlock.score,
      });
      continue;
    }

    // Rule 3: Comedy parody check
    if (channel.content_style === 'comedy') {
      const comedyBlock = await checkComedyParodyRule(base44, candidate, comparisonSets, settings);
      if (comedyBlock) {
        rejected.push({
          topic: candidate.topic,
          fingerprint: candidate.fingerprint,
          reason: comedyBlock.reason,
          blocked_by_type: 'comedy_rule',
          matched_topic: comedyBlock.matched_topic,
          similarity_score: comedyBlock.score,
        });
        continue;
      }
    }

    // Candidate is valid
    return {
      selected: {
        topic: candidate.topic,
        topic_text: candidate.topic,
        fingerprint: candidate.fingerprint,
        embedding: candidate.embedding,
        secondary: candidate.secondary || [],
      },
      rejected,
    };
  }

  // No valid topic found - attempt fallback
  console.warn('[Similarity] All candidates rejected, attempting fallback');
  return await attemptFallback(base44, draft, rejected, settings);
}

async function loadDedupeSettings(base44) {
  const allSettings = await base44.asServiceRole.entities.TopicDedupeSettings.list();
  
  if (allSettings.length === 0) {
    // Create default settings
    const defaults = {
      lookback_hours_global: 24,
      lookback_hours_same_channel: 72,
      threshold_global_block: 0.86,
      threshold_same_channel_block: 0.80,
      threshold_batch_block: 0.90,
      max_candidates_to_compare: 60,
      is_active: true,
    };
    await base44.asServiceRole.entities.TopicDedupeSettings.create(defaults);
    return defaults;
  }
  
  return allSettings[0];
}

async function buildComparisonSets(base44, channel, batchId, cutoffGlobal, cutoffChannel, maxCompare) {
  // Batch set
  const batchItems = batchId ? await base44.asServiceRole.entities.Draft.filter({
    generation_batch_id: batchId,
    topic_fingerprint: { $ne: null },
  }) : [];

  // Same channel set
  const channelItems = await base44.asServiceRole.entities.Byte.filter({
    channel_id: channel.id,
    publishedAt: { $gte: cutoffChannel.toISOString() },
    topic_fingerprint: { $ne: null },
  }, '-publishedAt', maxCompare);

  // Global set
  const globalBytes = await base44.asServiceRole.entities.Byte.filter({
    publishedAt: { $gte: cutoffGlobal.toISOString() },
    topic_fingerprint: { $ne: null },
  }, '-publishedAt', maxCompare);

  const globalDrafts = await base44.asServiceRole.entities.Draft.filter({
    created_date: { $gte: cutoffGlobal.toISOString() },
    topic_fingerprint: { $ne: null },
  }, '-created_date', maxCompare);

  // Ensure embeddings exist for all comparison items
  await ensureEmbeddings(base44, [...batchItems, ...channelItems, ...globalBytes, ...globalDrafts]);

  return {
    batch: batchItems,
    channel: channelItems,
    global: [...globalBytes, ...globalDrafts],
  };
}

async function ensureEmbeddings(base44, items) {
  for (const item of items) {
    if (!item.topic_embedding && item.topic_text) {
      const embedding = await embedTopic(base44, item.topic_text, item.topic_fingerprint);
      
      // Update item with embedding
      const entityName = item.publishedAt ? 'Byte' : 'Draft';
      await base44.asServiceRole.entities[entityName].update(item.id, {
        topic_embedding: embedding,
      });
      
      item.topic_embedding = embedding;
    }
  }
}

async function embedTopic(base44, text, fingerprint) {
  // Check cache first
  const cached = await base44.asServiceRole.entities.TopicEmbeddingCache.filter({
    fingerprint,
  });

  if (cached.length > 0) {
    return cached[0].embedding_json;
  }

  // Generate embedding using LLM
  const prompt = `Convert this topic into a semantic vector representation. Return ONLY a JSON array of 50 numbers between -1 and 1.

Topic: "${text}"

Generate a dense vector that captures the semantic meaning. Similar topics should have similar vectors.`;

  try {
    const result = await base44.asServiceRole.integrations.Core.InvokeLLM({
      prompt,
      add_context_from_internet: false,
      response_json_schema: {
        type: 'object',
        properties: {
          embedding: {
            type: 'array',
            items: { type: 'number' },
          },
        },
      },
    });

    const embedding = result.embedding || [];

    // Cache it
    await base44.asServiceRole.entities.TopicEmbeddingCache.create({
      fingerprint,
      text,
      embedding_json: embedding,
    });

    return embedding;
  } catch (error) {
    console.error('[Embedding] Failed:', error);
    // Return zero vector as fallback
    return new Array(50).fill(0);
  }
}

function checkExactMatch(candidate, sets) {
  // Check batch
  for (const item of sets.batch) {
    if (item.topic_fingerprint === candidate.fingerprint) {
      return {
        type: 'batch',
        reason: 'Duplicate in batch',
        matched_topic: item.primary_topic || item.topic_text,
      };
    }
  }

  // Check channel
  for (const item of sets.channel) {
    if (item.topic_fingerprint === candidate.fingerprint) {
      return {
        type: 'same_channel',
        reason: 'Duplicate in channel',
        matched_topic: item.primary_topic || item.topic_text,
      };
    }
  }

  // Check global
  for (const item of sets.global) {
    if (item.topic_fingerprint === candidate.fingerprint) {
      return {
        type: 'global',
        reason: 'Duplicate globally',
        matched_topic: item.primary_topic || item.topic_text,
      };
    }
  }

  return null;
}

async function checkSemanticSimilarity(base44, candidate, sets, settings) {
  if (!candidate.embedding || candidate.embedding.length === 0) {
    return null; // Can't check similarity without embedding
  }

  // Check batch (highest threshold)
  for (const item of sets.batch) {
    if (item.topic_embedding && item.topic_embedding.length > 0) {
      const score = cosineSimilarity(candidate.embedding, item.topic_embedding);
      if (score >= settings.threshold_batch_block) {
        return {
          type: 'batch',
          score,
          matched_topic: item.primary_topic || item.topic_text,
        };
      }
    }
  }

  // Check same channel
  for (const item of sets.channel) {
    if (item.topic_embedding && item.topic_embedding.length > 0) {
      const score = cosineSimilarity(candidate.embedding, item.topic_embedding);
      if (score >= settings.threshold_same_channel_block) {
        return {
          type: 'same_channel',
          score,
          matched_topic: item.primary_topic || item.topic_text,
        };
      }
    }
  }

  // Check global
  for (const item of sets.global) {
    if (item.topic_embedding && item.topic_embedding.length > 0) {
      const score = cosineSimilarity(candidate.embedding, item.topic_embedding);
      if (score >= settings.threshold_global_block) {
        return {
          type: 'global',
          score,
          matched_topic: item.primary_topic || item.topic_text,
        };
      }
    }
  }

  return null;
}

async function checkComedyParodyRule(base44, candidate, sets, settings) {
  // Find news topics with high similarity
  const newsItems = sets.global.filter(item => item.topic_angle === 'facts');

  for (const item of newsItems) {
    if (item.topic_embedding && item.topic_embedding.length > 0) {
      const score = cosineSimilarity(candidate.embedding, item.topic_embedding);
      
      // If very similar to news but not explicitly parody
      if (score >= 0.85) {
        const hasParodyFraming = 
          candidate.topic.toLowerCase().includes('because') ||
          candidate.topic.toLowerCase().includes('of course') ||
          candidate.topic.toLowerCase().includes('again') ||
          candidate.topic.toLowerCase().includes('somehow');

        if (!hasParodyFraming) {
          return {
            reason: `Too similar to news (${(score * 100).toFixed(1)}%), needs parody framing`,
            score,
            matched_topic: item.primary_topic || item.topic_text,
          };
        }
      }
    }
  }

  return null;
}

function cosineSimilarity(a, b) {
  if (!a || !b || a.length === 0 || b.length === 0 || a.length !== b.length) {
    return 0;
  }

  let dotProduct = 0;
  let normA = 0;
  let normB = 0;

  for (let i = 0; i < a.length; i++) {
    dotProduct += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }

  const denominator = Math.sqrt(normA) * Math.sqrt(normB);
  if (denominator === 0) return 0;

  return dotProduct / denominator;
}

async function attemptFallback(base44, draft, rejected, settings) {
  console.log('[Fallback] Using first source title as topic');
  
  if (!draft.sourceArticles || draft.sourceArticles.length === 0) {
    return { selected: null, rejected };
  }

  const fallbackTopic = draft.sourceArticles[0].title;
  const normalized = normalizeTopic(fallbackTopic);
  const fingerprint = generateTopicFingerprint(normalized);
  const embedding = await embedTopic(base44, fallbackTopic, fingerprint);

  return {
    selected: {
      topic: fallbackTopic,
      topic_text: fallbackTopic,
      fingerprint,
      embedding,
      secondary: [],
      fallback: true,
    },
    rejected,
  };
}

async function filterTopicOverlapsLegacy(base44, candidates, draft, channel, batchId, angle) {
  // Legacy fingerprint-only logic (kept for backward compatibility)
  const rejected = [];
  const now = new Date();
  const cutoff24h = new Date(now.getTime() - 24 * 60 * 60 * 1000);

  const recentBytes = await base44.asServiceRole.entities.Byte.filter({
    publishedAt: { $gte: cutoff24h.toISOString() },
  });

  const recentDrafts = await base44.asServiceRole.entities.Draft.filter({
    created_date: { $gte: cutoff24h.toISOString() },
    topic_fingerprint: { $ne: null },
  });

  const existingFingerprints = new Set([
    ...recentBytes.map(b => b.topic_fingerprint).filter(Boolean),
    ...recentDrafts.map(d => d.topic_fingerprint).filter(Boolean),
  ]);

  const batchFingerprints = new Set();
  if (batchId) {
    const batchDrafts = await base44.asServiceRole.entities.Draft.filter({
      generation_batch_id: batchId,
      topic_fingerprint: { $ne: null },
    });
    batchDrafts.forEach(d => {
      if (d.topic_fingerprint) batchFingerprints.add(d.topic_fingerprint);
    });
  }

  for (const candidate of candidates) {
    const normalized = normalizeTopic(candidate.topic);
    const fingerprint = generateTopicFingerprint(normalized);

    if (batchFingerprints.has(fingerprint)) {
      rejected.push({
        topic: candidate.topic,
        fingerprint,
        reason: 'Duplicate in current batch',
      });
      continue;
    }

    if (existingFingerprints.has(fingerprint)) {
      rejected.push({
        topic: candidate.topic,
        fingerprint,
        reason: 'Used in last 24h',
      });
      continue;
    }

    return {
      selected: {
        topic: candidate.topic,
        topic_text: candidate.topic,
        fingerprint,
        secondary: candidate.secondary || [],
      },
      rejected,
    };
  }

  return { selected: null, rejected };
}

function normalizeTopic(topic) {
  if (!topic) return '';

  const stopWords = new Set([
    'the', 'a', 'an', 'and', 'or', 'but', 'in', 'on', 'at', 'to', 'for',
    'of', 'with', 'by', 'from', 'as', 'is', 'was', 'are', 'were', 'been',
    'be', 'have', 'has', 'had', 'do', 'does', 'did', 'will', 'would',
    'could', 'should', 'may', 'might', 'can', 'this', 'that', 'these',
    'those', 'it', 'its', 'they', 'them', 'their', 'up', 'down', 'out',
    'over', 'under', 'again', 'further', 'then', 'once', 'here', 'there',
    'when', 'where', 'why', 'how', 'all', 'both', 'each', 'few', 'more',
    'most', 'other', 'some', 'such', 'no', 'nor', 'not', 'only', 'own',
    'same', 'so', 'than', 'too', 'very',
  ]);

  // Lowercase
  let normalized = topic.toLowerCase();

  // Remove punctuation
  normalized = normalized.replace(/[^\w\s]/g, ' ');

  // Split and filter
  const words = normalized
    .split(/\s+/)
    .filter(w => w.length > 2 && !stopWords.has(w));

  // Sort alphabetically for consistency
  return words.sort().join(' ');
}

function generateTopicFingerprint(normalizedTopic) {
  if (!normalizedTopic) return '';

  // Simple hash function
  let hash = 0;
  for (let i = 0; i < normalizedTopic.length; i++) {
    const char = normalizedTopic.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash = hash & hash;
  }

  return Math.abs(hash).toString(36);
}

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}