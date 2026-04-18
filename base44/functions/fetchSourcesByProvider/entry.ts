import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';

// Generic provider that uses LLM + web search to fetch news
async function fetchNewsFromProvider(base44, provider, query, recencyHours) {
  const hoursAgo = new Date(Date.now() - recencyHours * 60 * 60 * 1000).toISOString().split('T')[0];
  
  const prompt = `Find recent news articles about "${query}" from ${provider.replace('_', ' ')}.

Requirements:
- Published in the last ${recencyHours} hours
- Return ONLY articles from ${provider.replace('_', ' ')}
- Include title, URL, and publish date
- At least 3-5 articles

Format as JSON with structure:
[
  {
    "title": "Article Title",
    "url": "https://example.com/article",
    "publisher": "${provider}",
    "published_at": "2026-02-05T14:30:00Z"
  }
]

Return ONLY the JSON array, no other text.`;

  const result = await base44.asServiceRole.integrations.Core.InvokeLLM({
    prompt,
    add_context_from_internet: true,
    response_json_schema: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          title: { type: 'string' },
          url: { type: 'string' },
          publisher: { type: 'string' },
          published_at: { type: 'string' },
        },
        required: ['title', 'url', 'publisher'],
      },
    },
  });

  return Array.isArray(result) ? result : [];
}

export async function fetchSourcesForDraft(base44, draft, channel) {
  if (!channel.source_config?.enabled) {
    return { ok: false, error: 'Sources disabled for this channel' };
  }

  if (!channel.source_config.providers || channel.source_config.providers.length === 0) {
    return { ok: false, error: 'No providers configured for channel' };
  }

  try {
    const maxSources = channel.source_config.max_sources || 5;
    const recencyHours = channel.source_config.recency_hours || 24;
    const query = draft.title || channel.display_name;

    const allSources = [];

    // Fetch from each provider
    for (const provider of channel.source_config.providers) {
      try {
        const sources = await fetchNewsFromProvider(base44, provider, query, recencyHours);
        
        // Validate and filter
        const validSources = sources
          .filter(s => {
            if (channel.source_config.require_urls && !s.url) return false;
            if (!s.title) return false;
            return true;
          })
          .slice(0, Math.ceil(maxSources / channel.source_config.providers.length));

        allSources.push(...validSources);
      } catch (err) {
        console.warn(`Failed to fetch from ${provider}:`, err.message);
        // Continue with other providers
      }
    }

    // Sort by recency and take top N
    const sorted = allSources
      .sort((a, b) => {
        const dateA = a.published_at ? new Date(a.published_at).getTime() : 0;
        const dateB = b.published_at ? new Date(b.published_at).getTime() : 0;
        return dateB - dateA;
      })
      .slice(0, maxSources);

    if (sorted.length === 0) {
      return { ok: false, error: 'No sources found from configured providers' };
    }

    return { ok: true, sources: sorted };
  } catch (error) {
    return { ok: false, error: error.message };
  }
}

// Exported for testing
Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const { draftId } = await req.json();

    const draft = await base44.asServiceRole.entities.Draft.get(draftId);
    if (!draft) return json({ ok: false, error: 'Draft not found' }, 404);

    const channel = await base44.asServiceRole.entities.AiChannel.get(draft.channelId);
    if (!channel) return json({ ok: false, error: 'Channel not found' }, 404);

    const result = await fetchSourcesForDraft(base44, draft, channel);
    return json(result);
  } catch (error) {
    return json({ ok: false, error: error.message }, 500);
  }
});

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}