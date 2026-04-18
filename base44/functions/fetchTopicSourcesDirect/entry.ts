import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';

const VALID_RECENCY = ['24h', '7d', '30d'];
const VALID_COUNTS = [3, 5, 8];
const RECENCY_TO_HOURS = { '24h': 24, '7d': 168, '30d': 720 };

function getDomain(url) {
  try { return new URL(url).hostname.replace('www.', ''); } catch { return ''; }
}

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    
    // Check if integrations are enabled
    const checkResponse = await base44.functions.invoke('checkIntegrationsEnabled', {});
    if (!checkResponse.data?.enabled) {
      return Response.json({
        ok: false,
        error: {
          code: 'INTEGRATIONS_DISABLED',
          message: 'Integrations are currently paused by the administrator. Please try again later.'
        }
      }, { status: 503 });
    }

    const body = await req.json();

    console.log('[fetchTopicSourcesDirect] input', body);

    // Validate topic
    const topic = (body.topic || '').trim();
    if (!topic || topic.length < 2) {
      return Response.json({
        ok: false,
        error: { code: 'VALIDATION_ERROR', message: 'Topic is required (min 2 characters)', details: { field: 'topic' } }
      }, { status: 422 });
    }

    // Normalize recency
    const recency = VALID_RECENCY.includes(body.recency) ? body.recency : '7d';

    // Normalize count
    const rawCount = Number(body.count);
    const count = VALID_COUNTS.includes(rawCount) ? rawCount : 5;

    console.log('[fetchTopicSourcesDirect] normalized', { topic, recency, count });

    const recencyHours = RECENCY_TO_HOURS[recency];
    const sinceDate = new Date(Date.now() - recencyHours * 60 * 60 * 1000).toISOString().split('T')[0];

    let result;
    try {
      result = await base44.asServiceRole.integrations.Core.InvokeLLM({
        prompt: `Find the top ${count} recent news articles or credible web sources about: "${topic}"

Requirements:
- Published on or after ${sinceDate}
- Include a short 2-3 sentence snippet summarizing the article
- Return real URLs, not placeholders
- Vary publishers/domains when possible

Return a JSON object with a "sources" array using this exact structure:
{
  "sources": [
    {
      "title": "...",
      "url": "https://...",
      "publisher": "Publisher name",
      "publishedAt": "ISO 8601 date or null",
      "snippet": "2-3 sentence summary"
    }
  ]
}`,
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
                  publishedAt: { type: 'string' },
                  snippet: { type: 'string' },
                },
                required: ['title', 'url'],
              },
            },
          },
          required: ['sources'],
        },
      });
    } catch (providerErr) {
      console.error('[fetchTopicSourcesDirect] provider error', providerErr.message);
      return Response.json({
        ok: false,
        error: { code: 'PROVIDER_ERROR', message: 'Failed to fetch sources from AI provider. Please try again.', details: providerErr.message }
      }, { status: 502 });
    }

    // Normalize response
    let rawSources = [];
    if (Array.isArray(result)) rawSources = result;
    else if (result?.sources && Array.isArray(result.sources)) rawSources = result.sources;

    const sources = rawSources
      .filter(s => s.title && s.url)
      .slice(0, count)
      .map((s, idx) => ({
        title: s.title,
        url: s.url,
        publisher: s.publisher || getDomain(s.url) || 'Unknown',
        publishedAt: s.publishedAt || s.published_at || null,
        snippet: s.snippet || s.summary || null,
        rank: idx + 1,
      }));

    console.log('[fetchTopicSourcesDirect] results_count', sources.length);

    if (sources.length === 0) {
      return Response.json({
        ok: false,
        error: { code: 'PROVIDER_ERROR', message: 'No sources found for this topic. Try a different search term or broader recency.', details: null }
      }, { status: 200 });
    }

    return Response.json({ ok: true, sources });
  } catch (err) {
    console.error('[fetchTopicSourcesDirect] unexpected error', err.message);
    return Response.json({
      ok: false,
      error: { code: 'PROVIDER_ERROR', message: 'Unexpected server error. Please try again.', details: err.message }
    }, { status: 500 });
  }
});