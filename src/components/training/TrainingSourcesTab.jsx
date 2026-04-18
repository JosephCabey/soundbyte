import React, { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { X, Plus } from 'lucide-react';

export default function TrainingSourcesTab({ profileData, setProfileData }) {
  const [newDomain, setNewDomain] = useState('');
  const [newFeed, setNewFeed] = useState('');

  const addDomain = () => {
    if (!newDomain.trim()) return;
    const domains = profileData.sources.allowed_domains || [];
    if (!domains.includes(newDomain)) {
      setProfileData({
        ...profileData,
        sources: {
          ...profileData.sources,
          allowed_domains: [...domains, newDomain],
        },
      });
    }
    setNewDomain('');
  };

  const removeDomain = (domain) => {
    setProfileData({
      ...profileData,
      sources: {
        ...profileData.sources,
        allowed_domains: (profileData.sources.allowed_domains || []).filter(d => d !== domain),
      },
    });
  };

  const addFeed = () => {
    if (!newFeed.trim()) return;
    const feeds = profileData.sources.rss_feeds || [];
    if (!feeds.includes(newFeed)) {
      setProfileData({
        ...profileData,
        sources: {
          ...profileData.sources,
          rss_feeds: [...feeds, newFeed],
        },
      });
    }
    setNewFeed('');
  };

  const removeFeed = (feed) => {
    setProfileData({
      ...profileData,
      sources: {
        ...profileData.sources,
        rss_feeds: (profileData.sources.rss_feeds || []).filter(f => f !== feed),
      },
    });
  };

  return (
    <Tabs defaultValue="domains" className="w-full">
      <TabsList className="grid w-full grid-cols-2 mb-4">
        <TabsTrigger value="domains">News Domains</TabsTrigger>
        <TabsTrigger value="feeds">RSS Feeds</TabsTrigger>
      </TabsList>

      <TabsContent value="domains" className="space-y-4">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Preferred News Sources</CardTitle>
            <p className="text-xs text-gray-600 mt-1">
              Add domains to prioritize for news fetching (e.g., pitchfork.com, rolling-stone.com)
            </p>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex gap-2">
              <Input
                value={newDomain}
                onChange={(e) => setNewDomain(e.target.value)}
                placeholder="e.g., pitchfork.com"
                onKeyPress={(e) => e.key === 'Enter' && addDomain()}
              />
              <Button onClick={addDomain} size="sm" className="bg-blue-600 hover:bg-blue-700">
                <Plus className="w-4 h-4" />
              </Button>
            </div>

            <div className="space-y-2">
              {(profileData.sources.allowed_domains || []).map((domain) => (
                <div
                  key={domain}
                  className="flex items-center justify-between bg-gray-50 p-3 rounded-lg border border-gray-200"
                >
                  <span className="font-mono text-sm text-gray-900">{domain}</span>
                  <button
                    onClick={() => removeDomain(domain)}
                    className="p-1 text-gray-400 hover:text-red-600 transition-colors"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </TabsContent>

      <TabsContent value="feeds" className="space-y-4">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">RSS Feeds</CardTitle>
            <p className="text-xs text-gray-600 mt-1">
              Add RSS feed URLs for automatic content updates
            </p>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex gap-2">
              <Input
                value={newFeed}
                onChange={(e) => setNewFeed(e.target.value)}
                placeholder="https://example.com/feed.xml"
                onKeyPress={(e) => e.key === 'Enter' && addFeed()}
              />
              <Button onClick={addFeed} size="sm" className="bg-blue-600 hover:bg-blue-700">
                <Plus className="w-4 h-4" />
              </Button>
            </div>

            <div className="space-y-2">
              {(profileData.sources.rss_feeds || []).map((feed) => (
                <div
                  key={feed}
                  className="flex items-center justify-between bg-gray-50 p-3 rounded-lg border border-gray-200 break-all"
                >
                  <span className="font-mono text-xs text-gray-900">{feed}</span>
                  <button
                    onClick={() => removeFeed(feed)}
                    className="p-1 text-gray-400 hover:text-red-600 transition-colors flex-shrink-0 ml-2"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </TabsContent>
    </Tabs>
  );
}