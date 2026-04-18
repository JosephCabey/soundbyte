import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';
import { Button } from '@/components/ui/button';
import { Loader2, Globe, FileText, Sparkles, X } from 'lucide-react';
import { toast } from 'sonner';

const SOURCE_COUNTS = [3, 5, 8];
const RECENCY_OPTIONS = [
  { label: '24 hours', value: '24h' },
  { label: '7 days', value: '7d' },
  { label: '30 days', value: '30d' },
];

export default function EditorStudio() {
  const [topic, setTopic] = useState('');
  const [sourceCount, setSourceCount] = useState(5);
  const [recency, setRecency] = useState('7d');
  const [sources, setSources] = useState([]);
  const [sourcesLoading, setSourcesLoading] = useState(false);
  const [sourcesError, setSourcesError] = useState(null);
  const [selectedSourceIds, setSelectedSourceIds] = useState(new Set());

  const { data: user } = useQuery({
    queryKey: ['currentUser'],
    queryFn: () => base44.auth.me(),
    retry: false,
  });

  const handleFetchSources = async () => {
    if (!topic.trim()) {
      toast.error('Enter a topic first');
      return;
    }
    setSourcesLoading(true);
    setSourcesError(null);
    setSources([]);
    setSelectedSourceIds(new Set());

    try {
      const response = await base44.functions.invoke('fetchTopicSources', {
        topic: topic.trim(),
        recency,
        count: sourceCount,
      });

      const data = response.data;
      if (data.ok && data.sources?.length > 0) {
        setSources(data.sources);
        setSelectedSourceIds(new Set(data.sources.map((_, i) => i)));
        toast.success(`Found ${data.sources.length} sources`);
      } else {
        setSourcesError(data.error || 'No sources found');
      }
    } catch (err) {
      setSourcesError(err.message);
      toast.error(err.message);
    } finally {
      setSourcesLoading(false);
    }
  };

  if (!user) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <p className="text-gray-600">Please log in to use Editor Studio</p>
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto p-6 space-y-6">
      <div>
        <h1 className="text-3xl font-bold text-gray-900">Editor Studio</h1>
        <p className="text-sm text-gray-500 mt-1">Generate content from a topic</p>
      </div>

      {/* Generate from Topic Card */}
      <div className="bg-white border border-gray-200 rounded-xl p-6 space-y-4">
        <div className="flex items-center gap-2">
          <Sparkles className="w-5 h-5 text-[#2BB3BB]" />
          <h2 className="text-lg font-semibold text-gray-900">Generate from Topic</h2>
        </div>

        <div className="space-y-4">
          {/* Topic Input */}
          <div>
            <label className="text-sm font-medium text-gray-700 mb-2 block">Topic</label>
            <input
              type="text"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleFetchSources()}
              placeholder="e.g., AI trends, bitcoin ETF, NBA trade rumors"
              className="w-full px-3 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#2BB3BB] focus:border-transparent"
            />
          </div>

          {/* Options */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-sm font-medium text-gray-700 mb-2 block">Sources</label>
              <select
                value={sourceCount}
                onChange={(e) => setSourceCount(Number(e.target.value))}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg"
              >
                {SOURCE_COUNTS.map(n => (
                  <option key={n} value={n}>{n} sources</option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-sm font-medium text-gray-700 mb-2 block">Recency</label>
              <select
                value={recency}
                onChange={(e) => setRecency(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg"
              >
                {RECENCY_OPTIONS.map(opt => (
                  <option key={opt.value} value={opt.value}>{opt.label}</option>
                ))}
              </select>
            </div>
          </div>

          {/* Fetch Button */}
          <Button
            onClick={handleFetchSources}
            disabled={sourcesLoading || !topic.trim()}
            className="w-full bg-[#2BB3BB] hover:bg-[#229A9A] text-white h-11"
          >
            {sourcesLoading ? (
              <><Loader2 className="w-4 h-4 mr-2 animate-spin" />Fetching Sources…</>
            ) : (
              <><Globe className="w-4 h-4 mr-2" />Fetch Sources</>
            )}
          </Button>
        </div>
      </div>

      {/* Error State */}
      {sourcesError && (
        <div className="bg-red-50 border border-red-200 rounded-lg p-4 text-sm text-red-700">
          {sourcesError}
        </div>
      )}

      {/* Sources List */}
      {sources.length > 0 && (
        <div className="bg-white border border-gray-200 rounded-xl p-6 space-y-4">
          <h3 className="font-semibold text-gray-900">Sources ({sources.length})</h3>
          <div className="space-y-2">
            {sources.map((source, idx) => (
              <label key={idx} className="flex items-start gap-3 p-3 border border-gray-200 rounded-lg hover:bg-gray-50 cursor-pointer">
                <input
                  type="checkbox"
                  checked={selectedSourceIds.has(idx)}
                  onChange={() => {
                    const next = new Set(selectedSourceIds);
                    next.has(idx) ? next.delete(idx) : next.add(idx);
                    setSelectedSourceIds(next);
                  }}
                  className="mt-1"
                />
                <div className="flex-1 min-w-0">
                  <p className="font-medium text-gray-900 line-clamp-2">{source.title}</p>
                  <div className="flex items-center gap-2 text-xs text-gray-500 mt-1">
                    <span>{source.publisher}</span>
                    {source.published_at && <span>• {new Date(source.published_at).toLocaleDateString()}</span>}
                  </div>
                  {source.snippet && <p className="text-sm text-gray-600 mt-2 line-clamp-2">{source.snippet}</p>}
                </div>
              </label>
            ))}
          </div>
          <div className="flex gap-2 pt-3 border-t">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setSelectedSourceIds(new Set(sources.map((_, i) => i)))}
              className="flex-1"
            >
              Select All
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setSelectedSourceIds(new Set())}
              className="flex-1"
            >
              Deselect All
            </Button>
          </div>
        </div>
      )}

      {/* Generate Button */}
      {sources.length > 0 && selectedSourceIds.size > 0 && (
        <Button
          className="w-full bg-[#FF6B35] hover:bg-[#E85A28] text-white h-12 text-base font-semibold"
          onClick={() => toast.info('Script generation coming next!')}
        >
          <FileText className="w-5 h-5 mr-2" />
          Generate Byte
        </Button>
      )}
    </div>
  );
}