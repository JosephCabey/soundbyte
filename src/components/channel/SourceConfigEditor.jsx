import React, { useState, useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { AlertCircle, Search, Sparkles } from 'lucide-react';

const PRESET_SOURCES = {
  NFL: ['reuters_sports_nfl', 'ap_nfl', 'espn_nfl', 'nfl_dot_com', 'yahoo_sports_nfl', 'profootballtalk', 'cbs_sports_nfl', 'fox_sports_nfl'],
  TECH: ['reuters_tech', 'bloomberg_tech', 'techcrunch', 'the_verge', 'wired', 'ars_technica', 'mit_tech_review', 'hackernews_top'],
  COMEDY: ['variety', 'hollywood_reporter', 'vulture', 'rollingstone_culture', 'reddit_comedy', 'reddit_standup'],
  MUSIC: ['billboard', 'rollingstone_music', 'pitchfork', 'complex_music', 'genius_news', 'hotnewhiphop', 'reddit_hiphopheads'],
  DAILY: ['reuters_top', 'ap_top', 'bbc_world', 'npr_news', 'axios'],
};

export default function SourceConfigEditor({ channel, onSave, isSaving }) {
  const [providerKeys, setProviderKeys] = useState(channel?.source_provider_ids || []);
  const [maxSources, setMaxSources] = useState(channel?.max_sources_per_draft || 5);
  const [recencyHours, setRecencyHours] = useState(channel?.news_recency_hours || 24);
  const [hasChanges, setHasChanges] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('ALL');

  const { data: allProviders = [] } = useQuery({
    queryKey: ['sourceProviders'],
    queryFn: () => base44.entities.SourceProvider.filter({ enabled: true }),
  });

  const categories = ['ALL', 'NFL', 'TECH', 'COMEDY', 'MUSIC', 'DAILY'];

  const filteredProviders = allProviders.filter(p => {
    const matchesCategory = selectedCategory === 'ALL' || p.category === selectedCategory;
    const matchesSearch = !searchTerm || 
      p.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      p.provider_key.toLowerCase().includes(searchTerm.toLowerCase());
    return matchesCategory && matchesSearch;
  });

  // Validation errors
  const errors = {
    providers: providerKeys.length === 0 ? 'At least 1 provider required' : null,
    maxSources: maxSources < 1 || maxSources > 20 ? 'Must be between 1 and 20' : null,
    recencyHours: recencyHours < 1 || recencyHours > 168 ? 'Must be between 1 and 168 hours' : null,
  };

  const isValid = !errors.providers && !errors.maxSources && !errors.recencyHours;

  const handleToggleProvider = (providerKey) => {
    const updated = providerKeys.includes(providerKey)
      ? providerKeys.filter(p => p !== providerKey)
      : [...providerKeys, providerKey];
    setProviderKeys(updated);
    setHasChanges(true);
  };

  const handleUsePreset = (category) => {
    const presetKeys = PRESET_SOURCES[category] || [];
    setProviderKeys(presetKeys);
    setHasChanges(true);
  };

  const handleMaxSourcesChange = (value) => {
    setMaxSources(Number(value) || 0);
    setHasChanges(true);
  };

  const handleRecencyChange = (value) => {
    setRecencyHours(Number(value) || 0);
    setHasChanges(true);
  };

  const handleSave = async () => {
    if (isValid) {
      await onSave({
        source_provider_ids: providerKeys,
        max_sources_per_draft: maxSources,
        news_recency_hours: recencyHours,
      });
      setHasChanges(false);
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          📰 News Sources Configuration
          {isValid && (
            <Badge variant="default" className="ml-auto">
              ✓ {providerKeys.length} selected
            </Badge>
          )}
        </CardTitle>
        <p className="text-sm text-gray-600 mt-2">
          Sources are used for factual grounding only. URLs will not appear in audio.
        </p>
      </CardHeader>

      <CardContent className="space-y-6">
        {/* Recommended Presets */}
        <div>
          <label className="text-sm font-semibold text-gray-900 block mb-3">
            <Sparkles className="w-4 h-4 inline mr-1" />
            Quick Start: Use Recommended Sources
          </label>
          <div className="flex flex-wrap gap-2">
            {Object.keys(PRESET_SOURCES).map(category => (
              <Button
                key={category}
                variant="outline"
                size="sm"
                onClick={() => handleUsePreset(category)}
                className="text-xs"
              >
                {category} ({PRESET_SOURCES[category].length})
              </Button>
            ))}
          </div>
        </div>

        {/* Search and Filter */}
        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
              <Input
                placeholder="Search sources..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-9"
              />
            </div>
          </div>
          
          <div className="flex gap-2 flex-wrap">
            {categories.map(cat => (
              <Badge
                key={cat}
                variant={selectedCategory === cat ? 'default' : 'outline'}
                className="cursor-pointer"
                onClick={() => setSelectedCategory(cat)}
              >
                {cat}
              </Badge>
            ))}
          </div>
        </div>

        {/* Provider Selection */}
        <div>
          <label className="text-sm font-semibold text-gray-900 block mb-3">
            Available Sources ({filteredProviders.length})
          </label>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2 mb-3 max-h-96 overflow-y-auto">
            {filteredProviders.map(provider => (
              <div 
                key={provider.provider_key} 
                className="flex items-center gap-3 p-2 rounded-lg border hover:bg-gray-50 transition-colors"
              >
                <Checkbox
                  checked={providerKeys.includes(provider.provider_key)}
                  onCheckedChange={() => handleToggleProvider(provider.provider_key)}
                  id={provider.provider_key}
                />
                <label 
                  htmlFor={provider.provider_key}
                  className="text-sm text-gray-700 cursor-pointer flex-1"
                >
                  {provider.name}
                </label>
                <Badge variant="outline" className="text-xs">
                  {provider.type || 'rss'}
                </Badge>
              </div>
            ))}
          </div>
          {errors.providers && (
            <div className="mt-2 p-3 bg-red-50 border border-red-200 rounded-lg flex gap-2 text-sm text-red-800">
              <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
              <p>{errors.providers}</p>
            </div>
          )}
        </div>

        {/* Max Sources */}
        <div>
          <label className="text-sm font-semibold text-gray-900 block mb-2">
            Maximum Sources per Draft
          </label>
          <div className="flex items-center gap-3 mb-2">
            <Input
              type="number"
              min="1"
              max="20"
              value={maxSources}
              onChange={(e) => handleMaxSourcesChange(e.target.value)}
              className={`w-24 ${errors.maxSources ? 'border-red-500' : ''}`}
            />
            <span className="text-sm text-gray-600">
              (1-20)
            </span>
          </div>
          {errors.maxSources && (
            <div className="flex items-center gap-2 text-red-600 text-sm">
              <AlertCircle className="w-4 h-4" />
              {errors.maxSources}
            </div>
          )}
        </div>

        {/* Recency */}
        <div>
          <label className="text-sm font-semibold text-gray-900 block mb-2">
            News Recency
          </label>
          <div className="flex items-center gap-3 mb-2">
            <Input
              type="number"
              min="1"
              max="168"
              value={recencyHours}
              onChange={(e) => handleRecencyChange(e.target.value)}
              className={`w-24 ${errors.recencyHours ? 'border-red-500' : ''}`}
            />
            <span className="text-sm text-gray-600">hours old</span>
          </div>
          {errors.recencyHours && (
            <div className="flex items-center gap-2 text-red-600 text-sm mb-2">
              <AlertCircle className="w-4 h-4" />
              {errors.recencyHours}
            </div>
          )}
          <p className="text-xs text-gray-500">
            Only fetch news published in the last X hours (1-168)
          </p>
        </div>

        {/* Save Button */}
        <div className="border-t pt-4">
          <Button
            onClick={handleSave}
            disabled={!hasChanges || !isValid || isSaving}
            className="w-full"
          >
            {isSaving ? 'Saving...' : 'Save Configuration'}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}