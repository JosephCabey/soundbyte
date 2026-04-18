import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const body = await req.json();
    const { topic, max_sources = 5 } = body;

    if (!topic) {
      return Response.json({ ok: false, error: 'Topic required' }, { status: 400 });
    }

    // Use LLM to fetch news and sources via web search
    const response = await base44.integrations.Core.InvokeLLM({
      prompt: `Find and summarize the top ${max_sources} recent news articles or information sources about: "${topic}"
      
Return as JSON array with this structure:
[
  {
    "title": "Article title",
    "url": "https://...",
    "publisher": "Publisher name",
    "summary": "2-3 sentence summary",
    "content": "Full article text if available"
  }
]

Only return the JSON array, no other text.`,
      add_context_from_internet: true,
      response_json_schema: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            title: { type: 'string' },
            url: { type: 'string' },
            publisher: { type: 'string' },
            summary: { type: 'string' },
            content: { type: 'string' },
          },
        },
      },
    });

    const sources = Array.isArray(response) ? response.slice(0, max_sources) : [];

    if (sources.length === 0) {
      return Response.json({ ok: false, error: 'No sources found' }, { status: 400 });
    }

    return Response.json({
      ok: true,
      sources,
      count: sources.length,
    });
  } catch (error) {
    console.error('Error in fetchSourcesByTopic:', error);
    return Response.json({ ok: false, error: error.message }, { status: 500 });
  }
});