import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';

const SOURCE_PROVIDERS = [
  // NFL
  { provider_key: 'reuters_sports_nfl', name: 'Reuters (NFL)', category: 'NFL', type: 'rss', feed_url: 'https://rsshub.app/reuters/sports/nfl', enabled: true },
  { provider_key: 'ap_nfl', name: 'Associated Press (NFL)', category: 'NFL', type: 'rss', feed_url: 'https://rsshub.app/apnews/topics/nfl', enabled: true },
  { provider_key: 'espn_nfl', name: 'ESPN NFL', category: 'NFL', type: 'rss', feed_url: 'https://www.espn.com/espn/rss/nfl/news', enabled: true },
  { provider_key: 'nfl_dot_com', name: 'NFL.com News', category: 'NFL', type: 'rss', feed_url: 'https://www.nfl.com/feeds/rss/news', enabled: true },
  { provider_key: 'yahoo_sports_nfl', name: 'Yahoo Sports (NFL)', category: 'NFL', type: 'rss', feed_url: 'https://sports.yahoo.com/nfl/rss.xml', enabled: true },
  { provider_key: 'profootballtalk', name: 'ProFootballTalk (NBC)', category: 'NFL', type: 'rss', feed_url: 'https://profootballtalk.nbcsports.com/feed/', enabled: true },
  { provider_key: 'cbs_sports_nfl', name: 'CBS Sports (NFL)', category: 'NFL', type: 'rss', feed_url: 'https://www.cbssports.com/rss/headlines/nfl/', enabled: true },
  { provider_key: 'fox_sports_nfl', name: 'Fox Sports (NFL)', category: 'NFL', type: 'rss', feed_url: 'https://api.foxsports.com/v2/content/optimized-rss?partnerKey=MB0Wehpmuj2lUhuRhQaafhBjAJqaPU244mlTDK1i', enabled: true },
  { provider_key: 'bleacherreport_nfl', name: 'Bleacher Report (NFL)', category: 'NFL', type: 'rss', feed_url: 'https://bleacherreport.com/nfl.rss', enabled: true },

  // TECH
  { provider_key: 'reuters_tech', name: 'Reuters (Tech)', category: 'TECH', type: 'rss', feed_url: 'https://rsshub.app/reuters/tech', enabled: true },
  { provider_key: 'bloomberg_tech', name: 'Bloomberg (Tech)', category: 'TECH', type: 'rss', feed_url: 'https://feeds.bloomberg.com/technology/news.rss', enabled: true },
  { provider_key: 'ap_tech', name: 'Associated Press (Tech)', category: 'TECH', type: 'rss', feed_url: 'https://rsshub.app/apnews/topics/technology', enabled: true },
  { provider_key: 'techcrunch', name: 'TechCrunch', category: 'TECH', type: 'rss', feed_url: 'https://techcrunch.com/feed/', enabled: true },
  { provider_key: 'the_verge', name: 'The Verge', category: 'TECH', type: 'rss', feed_url: 'https://www.theverge.com/rss/index.xml', enabled: true },
  { provider_key: 'wired', name: 'Wired', category: 'TECH', type: 'rss', feed_url: 'https://www.wired.com/feed/rss', enabled: true },
  { provider_key: 'ars_technica', name: 'Ars Technica', category: 'TECH', type: 'rss', feed_url: 'https://feeds.arstechnica.com/arstechnica/index', enabled: true },
  { provider_key: 'mit_tech_review', name: 'MIT Technology Review', category: 'TECH', type: 'rss', feed_url: 'https://www.technologyreview.com/feed/', enabled: true },
  { provider_key: 'venturebeat_ai', name: 'VentureBeat (AI)', category: 'TECH', type: 'rss', feed_url: 'https://venturebeat.com/category/ai/feed/', enabled: true },
  { provider_key: 'hackernews_top', name: 'Hacker News (Top)', category: 'TECH', type: 'rss', feed_url: 'https://hnrss.org/frontpage', enabled: true },

  // COMEDY / CULTURE
  { provider_key: 'variety', name: 'Variety', category: 'COMEDY', type: 'rss', feed_url: 'https://variety.com/feed/', enabled: true },
  { provider_key: 'hollywood_reporter', name: 'Hollywood Reporter', category: 'COMEDY', type: 'rss', feed_url: 'https://www.hollywoodreporter.com/feed/', enabled: true },
  { provider_key: 'vulture', name: 'Vulture (Comedy/Culture)', category: 'COMEDY', type: 'rss', feed_url: 'https://www.vulture.com/feed/', enabled: true },
  { provider_key: 'rollingstone_culture', name: 'Rolling Stone (Culture)', category: 'COMEDY', type: 'rss', feed_url: 'https://www.rollingstone.com/culture/feed/', enabled: true },
  { provider_key: 'reddit_comedy', name: 'Reddit r/comedy', category: 'COMEDY', type: 'rss', feed_url: 'https://www.reddit.com/r/comedy/.rss', enabled: true },
  { provider_key: 'reddit_standup', name: 'Reddit r/standup', category: 'COMEDY', type: 'rss', feed_url: 'https://www.reddit.com/r/standup/.rss', enabled: true },

  // MUSIC
  { provider_key: 'billboard', name: 'Billboard', category: 'MUSIC', type: 'rss', feed_url: 'https://www.billboard.com/feed/', enabled: true },
  { provider_key: 'rollingstone_music', name: 'Rolling Stone (Music)', category: 'MUSIC', type: 'rss', feed_url: 'https://www.rollingstone.com/music/feed/', enabled: true },
  { provider_key: 'pitchfork', name: 'Pitchfork', category: 'MUSIC', type: 'rss', feed_url: 'https://pitchfork.com/rss/news/', enabled: true },
  { provider_key: 'complex_music', name: 'Complex (Music)', category: 'MUSIC', type: 'rss', feed_url: 'https://www.complex.com/music/rss', enabled: true },
  { provider_key: 'genius_news', name: 'Genius News', category: 'MUSIC', type: 'rss', feed_url: 'https://genius.com/rss', enabled: true },
  { provider_key: 'hotnewhiphop', name: 'HotNewHipHop', category: 'MUSIC', type: 'rss', feed_url: 'https://www.hotnewhiphop.com/rss', enabled: true },
  { provider_key: 'reddit_hiphopheads', name: 'Reddit r/hiphopheads', category: 'MUSIC', type: 'rss', feed_url: 'https://www.reddit.com/r/hiphopheads/.rss', enabled: true },
  { provider_key: 'reddit_popheads', name: 'Reddit r/popheads', category: 'MUSIC', type: 'rss', feed_url: 'https://www.reddit.com/r/popheads/.rss', enabled: true },

  // DAILY NEWS
  { provider_key: 'reuters_top', name: 'Reuters (Top News)', category: 'DAILY', type: 'rss', feed_url: 'https://rsshub.app/reuters/world', enabled: true },
  { provider_key: 'ap_top', name: 'Associated Press (Top)', category: 'DAILY', type: 'rss', feed_url: 'https://rsshub.app/apnews/topics/apf-topnews', enabled: true },
  { provider_key: 'bbc_world', name: 'BBC World', category: 'DAILY', type: 'rss', feed_url: 'https://feeds.bbci.co.uk/news/world/rss.xml', enabled: true },
  { provider_key: 'npr_news', name: 'NPR News', category: 'DAILY', type: 'rss', feed_url: 'https://feeds.npr.org/1001/rss.xml', enabled: true },
  { provider_key: 'axios', name: 'Axios', category: 'DAILY', type: 'rss', feed_url: 'https://api.axios.com/feed/', enabled: true },
];

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();

    if (!user || user.role !== 'admin') {
      return Response.json({ error: 'Admin access required' }, { status: 403 });
    }

    // Delete existing providers
    const existing = await base44.asServiceRole.entities.SourceProvider.list();
    for (const provider of existing) {
      await base44.asServiceRole.entities.SourceProvider.delete(provider.id);
    }

    // Insert new providers
    const created = await base44.asServiceRole.entities.SourceProvider.bulkCreate(SOURCE_PROVIDERS);

    return Response.json({
      ok: true,
      message: `Seeded ${created.length} source providers`,
      providers: created,
    });
  } catch (error) {
    console.error('Seed error:', error);
    return Response.json({ error: error.message }, { status: 500 });
  }
});