import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';

const RECENCY_TO_HOURS = { '24h': 24, '7d': 168, '30d': 720 };

function getDomain(url) {
  try { return new URL(url).hostname.replace('www.', ''); } catch { return ''; }
}

Deno.serve(async (req) => {
  const base44 = createClientFromRequest(req);
  const body = await req.json();
  const { topic, recency = '7d', count = 5, jobId } = body;

  if (!topic?.trim()) {
    return Response.json({ ok: false, error: 'Topic required' }, { status: 400 });
  }
  if (!jobId) {
    return Response.json({ ok: false, error: 'jobId required' }, { status: 400 });
  }

  // Mark job as fetching
  await base44.asServiceRole.entities.TopicByteJob.update(jobId, {
    status: 'fetching_sources',
    error_message: null,
  });

  try {
    const recencyHours = RECENCY_TO_HOURS[recency] || 168;
    const sinceDate = new Date(Date.now() - recencyHours * 60 * 60 * 1000).toISOString().split('T')[0];

    const result = await base44.asServiceRole.integrations.Core.InvokeLLM({
      prompt: `Find the top ${count} recent news articles or credible web sources about: "${topic}"

Requirements:
- Published on or after ${sinceDate}
- Include a short 2-3 sentence snippet summarizing the article
- Return real URLs, not placeholders
- Vary publishers/domains when possible

Return a JSON array (and nothing else) with this exact structure:
[
  {
    "title": "...",
    "url": "https://...",
    "publisher": "Publisher name",
    "published_at": "ISO 8601 date or null",
    "snippet": "2-3 sentence summary"
  }
]`,
      add_context_from_internet: true,
      response_json_schema: {
        type: 'object',
        properties: {
          sources: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                title: { type: 'string' },
                url: { type: 'string' },
                publisher: { type: 'string' },
                published_at: { type: 'string' },
                snippet: { type: 'string' },
              },
              required: ['title', 'url'],
            },
          },
        },
        required: ['sources'],
      },
    });

    // Normalize — the LLM may return an array or wrapped object
    let rawSources = [];
    if (Array.isArray(result)) {
      rawSources = result;
    } else if (result?.sources && Array.isArray(result.sources)) {
      rawSources = result.sources;
    }

    const sources = rawSources
      .filter(s => s.title && s.url)
      .slice(0, count)
      .map((s, idx) => ({
        title: s.title,
        url: s.url,
        publisher: s.publisher || getDomain(s.url) || 'Unknown',
        published_at: s.published_at || null,
        snippet: s.snippet || s.summary || null,
        is_selected: true,
        rank: idx + 1,
      }));

    if (sources.length === 0) {
      await base44.asServiceRole.entities.TopicByteJob.update(jobId, {
        status: 'failed',
        error_message: 'No sources found for this topic',
      });
      return Response.json({ ok: false, error: 'No sources found for this topic' }, { status: 400 });
    }

    // Wipe old TopicSource rows for this job
    const existing = await base44.asServiceRole.entities.TopicSource.filter({ job_id: jobId });
    await Promise.all(existing.map(s => base44.asServiceRole.entities.TopicSource.delete(s.id)));

    // Insert fresh sources
    const created = await Promise.all(
      sources.map(s => base44.asServiceRole.entities.TopicSource.create({ job_id: jobId, ...s }))
    );

    // Mark job ready
    await base44.asServiceRole.entities.TopicByteJob.update(jobId, {
      status: 'sources_ready',
    });

    return Response.json({ ok: true, sources: created });
  } catch (error) {
    console.error('fetchTopicSources error:', error);
    await base44.asServiceRole.entities.TopicByteJob.update(jobId, {
      status: 'failed',
      error_message: error.message,
    });
    return Response.json({ ok: false, error: error.message }, { status: 500 });
  }
});