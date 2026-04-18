import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { base44 } from '@/api/base44Client';
import { Button } from '@/components/ui/button';
import { Loader2, Globe, Sparkles, ExternalLink, ChevronDown } from 'lucide-react';
import { toast } from 'sonner';

const SOURCE_COUNTS = [3, 5, 8];
const RECENCY_OPTIONS = [
  { label: '24 hours', value: '24h' },
  { label: '7 days',   value: '7d' },
  { label: '30 days',  value: '30d' },
];

export default function GenerateFromTopicPanel({
  durationOption,
  onScriptGenerated,
  onCoverArtGenerated,
  onTagsGenerated,
}) {
  const [topic, setTopic] = useState('');
  const [recency, setRecency] = useState('7d');
  const [sourceCount, setSourceCount] = useState(5);
  const [includeCitations, setIncludeCitations] = useState(true);
  const [autoCoverArt, setAutoCoverArt] = useState(true);

  const [sources, setSources] = useState([]);
  const [selectedSourceIds, setSelectedSourceIds] = useState(new Set());
  const [loadingSources, setLoadingSources] = useState(false);
  const [generatingByte, setGeneratingByte] = useState(false);
  const [error, setError] = useState(null);

  // Debug state
  const [lastRequestPayload, setLastRequestPayload] = useState(null);
  const [lastResponse, setLastResponse] = useState(null);
  const [showDebug, setShowDebug] = useState(false);

  const handleFetchSources = async () => {
    const trimmedTopic = topic.trim();
    if (!trimmedTopic) {
      setError({ message: 'Topic is required' });
      return;
    }
    if (trimmedTopic.length < 2) {
      setError({ message: 'Topic must be at least 2 characters' });
      return;
    }

    const payload = {
      topic: trimmedTopic,
      recency: recency,           // already "24h" | "7d" | "30d"
      count: Number(sourceCount), // ensure numeric
    };

    console.log('[GenerateFromTopicPanel] fetch payload', payload);
    setLastRequestPayload(payload);
    setLastResponse(null);
    setLoadingSources(true);
    setError(null);
    setSources([]);
    setSelectedSourceIds(new Set());

    try {
      const response = await base44.functions.invoke('fetchTopicSourcesDirect', payload);
      const data = response.data;
      console.log('[GenerateFromTopicPanel] fetch response', data);
      setLastResponse(data);

      if (data?.ok && data.sources?.length > 0) {
        setSources(data.sources);
        setSelectedSourceIds(new Set(data.sources.map((_, i) => i)));
        toast.success(`Found ${data.sources.length} sources`);
      } else if (data?.ok === false) {
        const msg = data?.error?.message || data?.error || 'No sources found';
        setError({ message: typeof msg === 'string' ? msg : JSON.stringify(msg) });
      } else {
        setError({ message: 'No sources found. Try a different topic or broader recency.' });
      }
    } catch (err) {
      console.error('[GenerateFromTopicPanel] fetch error', err);
      // Try to extract structured error from Axios response
      const serverMsg = err?.response?.data?.error?.message
        || err?.response?.data?.error
        || err?.response?.data?.message
        || err?.message
        || 'Request failed. Please try again.';
      setLastResponse(err?.response?.data ?? { rawError: err.message });
      setError({ message: typeof serverMsg === 'string' ? serverMsg : JSON.stringify(serverMsg) });
    } finally {
      setLoadingSources(false);
    }
  };

  const handleGenerateByte = async () => {
    if (selectedSourceIds.size === 0) {
      toast.error('Select at least one source');
      return;
    }

    setGeneratingByte(true);
    setError(null);

    try {
      const selectedSources = sources.filter((_, idx) => selectedSourceIds.has(idx));
      const wordLimit = durationOption === 15 ? 40 : durationOption === 30 ? 85 : 170;

      const scriptResponse = await base44.functions.invoke('generateByteFromTopic', {
        topic: topic.trim(),
        sources: selectedSources,
        duration: durationOption,
        wordLimit,
        includeCitations,
      });

      const scriptData = scriptResponse.data;
      if (scriptData?.ok) {
        onScriptGenerated(scriptData.script);
        if (scriptData.tags?.length > 0) onTagsGenerated(scriptData.tags);

        if (autoCoverArt) {
          try {
            const artResponse = await base44.functions.invoke('generateTopicCoverArt', {
              topic: topic.trim(),
              script: scriptData.script,
            });
            if (artResponse.data?.ok && artResponse.data?.coverUrl) {
              onCoverArtGenerated(artResponse.data.coverUrl);
            }
          } catch (artErr) {
            console.error('Cover art generation failed:', artErr);
          }
        }

        toast.success('Byte generated! Ready to publish.');
        setTopic('');
        setSources([]);
        setSelectedSourceIds(new Set());
      } else {
        const msg = scriptData?.error?.message || scriptData?.error || 'Failed to generate script';
        setError({ message: typeof msg === 'string' ? msg : JSON.stringify(msg) });
      }
    } catch (err) {
      const serverMsg = err?.response?.data?.error?.message || err?.message || 'Generation failed.';
      setError({ message: serverMsg });
    } finally {
      setGeneratingByte(false);
    }
  };

  const toggleSourceSelection = (idx) => {
    const next = new Set(selectedSourceIds);
    next.has(idx) ? next.delete(idx) : next.add(idx);
    setSelectedSourceIds(next);
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: -20 }}
      animate={{ opacity: 1, y: 0 }}
      className="bg-white border border-gray-200 rounded-xl p-6 space-y-4 mb-6"
    >
      {/* Header */}
      <div>
        <h3 className="text-lg font-semibold text-gray-900">Generate from Topic</h3>
        <p className="text-sm text-gray-500 mt-1">Type a topic, we'll pull sources and draft a Byte for you.</p>
      </div>

      {/* Topic Input */}
      <div>
        <label className="text-sm font-medium text-gray-700 mb-2 block">Topic</label>
        <input
          type="text"
          value={topic}
          onChange={(e) => setTopic(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && handleFetchSources()}
          placeholder="e.g., Apple earnings, NBA trade deadline"
          className="w-full px-3 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#2BB3BB] focus:border-transparent"
        />
      </div>

      {/* Options Grid */}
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

      {/* Toggles */}
      <div className="flex gap-3">
        <label className="flex items-center gap-2 cursor-pointer flex-1">
          <input type="checkbox" checked={includeCitations} onChange={(e) => setIncludeCitations(e.target.checked)} className="w-4 h-4 rounded" />
          <span className="text-sm text-gray-700">Include citations</span>
        </label>
        <label className="flex items-center gap-2 cursor-pointer flex-1">
          <input type="checkbox" checked={autoCoverArt} onChange={(e) => setAutoCoverArt(e.target.checked)} className="w-4 h-4 rounded" />
          <span className="text-sm text-gray-700">Auto cover art</span>
        </label>
      </div>

      {/* Fetch Button */}
      <Button
        onClick={handleFetchSources}
        disabled={loadingSources || !topic.trim()}
        className="w-full bg-[#2BB3BB] hover:bg-[#229A9A] text-white h-10"
      >
        {loadingSources ? (
          <><Loader2 className="w-4 h-4 mr-2 animate-spin" />Fetching Sources…</>
        ) : (
          <><Globe className="w-4 h-4 mr-2" />Fetch Sources</>
        )}
      </Button>

      {/* Error State */}
      {error && (
        <div className="bg-red-50 border border-red-200 rounded-lg p-3 space-y-2">
          <p className="text-sm text-red-700">{error.message}</p>
          {(lastRequestPayload || lastResponse) && (
            <button
              onClick={() => setShowDebug(!showDebug)}
              className="flex items-center gap-1 text-xs text-red-500 hover:text-red-700"
            >
              <ChevronDown className={`w-3 h-3 transition-transform ${showDebug ? 'rotate-180' : ''}`} />
              Debug info
            </button>
          )}
          {showDebug && (
            <div className="text-xs font-mono bg-red-100 rounded p-2 space-y-2 overflow-auto max-h-48">
              {lastRequestPayload && (
                <div>
                  <p className="font-bold text-red-800 mb-1">Request Payload:</p>
                  <pre className="whitespace-pre-wrap">{JSON.stringify(lastRequestPayload, null, 2)}</pre>
                </div>
              )}
              {lastResponse && (
                <div>
                  <p className="font-bold text-red-800 mb-1">Response:</p>
                  <pre className="whitespace-pre-wrap">{JSON.stringify(lastResponse, null, 2)}</pre>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Sources List */}
      {sources.length > 0 && (
        <motion.div
          initial={{ opacity: 0, height: 0 }}
          animate={{ opacity: 1, height: 'auto' }}
          className="bg-gray-50 rounded-lg p-4 space-y-3"
        >
          <div className="flex items-center justify-between mb-2">
            <p className="font-semibold text-sm text-gray-900">Sources ({sources.length})</p>
            <div className="flex gap-2">
              <button onClick={() => setSelectedSourceIds(new Set(sources.map((_, i) => i)))} className="text-xs text-[#2BB3BB] hover:underline">Select All</button>
              <button onClick={() => setSelectedSourceIds(new Set())} className="text-xs text-gray-500 hover:underline">Clear</button>
            </div>
          </div>

          <div className="space-y-2 max-h-48 overflow-y-auto">
            {sources.map((source, idx) => (
              <label key={idx} className="flex items-start gap-3 p-2 hover:bg-white rounded cursor-pointer">
                <input type="checkbox" checked={selectedSourceIds.has(idx)} onChange={() => toggleSourceSelection(idx)} className="w-4 h-4 mt-0.5 rounded" />
                <div className="flex-1 min-w-0">
                  <p className="font-medium text-sm text-gray-900 line-clamp-2">{source.title}</p>
                  <div className="flex items-center gap-2 text-xs text-gray-500 mt-0.5">
                    <span>{source.publisher}</span>
                    {source.publishedAt && <span>• {new Date(source.publishedAt).toLocaleDateString()}</span>}
                  </div>
                  {source.snippet && <p className="text-xs text-gray-600 mt-1 line-clamp-2">{source.snippet}</p>}
                </div>
                {source.url && (
                  <button onClick={(e) => { e.preventDefault(); window.open(source.url, '_blank'); }} className="flex-shrink-0 p-1 hover:bg-gray-200 rounded">
                    <ExternalLink className="w-3 h-3 text-gray-400" />
                  </button>
                )}
              </label>
            ))}
          </div>
        </motion.div>
      )}

      {/* Generate Button */}
      {sources.length > 0 && (
        <Button
          onClick={handleGenerateByte}
          disabled={selectedSourceIds.size === 0 || generatingByte}
          className="w-full bg-[#F97316] hover:bg-[#E85A28] text-white h-10"
        >
          {generatingByte ? (
            <><Loader2 className="w-4 h-4 mr-2 animate-spin" />Generating…</>
          ) : (
            <><Sparkles className="w-4 h-4 mr-2" />Generate Byte</>
          )}
        </Button>
      )}
    </motion.div>
  );
}