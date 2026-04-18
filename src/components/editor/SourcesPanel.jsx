import React from 'react';
import { AlertCircle, Loader2, ExternalLink } from 'lucide-react';
import { Badge } from '@/components/ui/badge';

function getDomain(url) {
  try {
    return new URL(url).hostname.replace('www.', '');
  } catch {
    return url;
  }
}

export default function SourcesPanel({ sources, loading, error, selectedIds, onToggle, onSelectAll, onSelectNone }) {
  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center py-10 gap-3 text-gray-500">
        <Loader2 className="w-6 h-6 animate-spin text-[#2BB3BB]" />
        <p className="text-sm">Fetching sources…</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex items-start gap-3 p-4 bg-red-50 border border-red-200 rounded-lg text-red-700">
        <AlertCircle className="w-5 h-5 flex-shrink-0 mt-0.5" />
        <div>
          <p className="font-medium text-sm">Failed to fetch sources</p>
          <p className="text-xs mt-0.5">{error}</p>
        </div>
      </div>
    );
  }

  if (!sources || sources.length === 0) return null;

  const allSelected = sources.every((_, i) => selectedIds.has(i));

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <p className="text-sm font-semibold text-gray-900">
          Sources <Badge variant="secondary">{sources.length}</Badge>
        </p>
        <div className="flex gap-3 text-xs">
          <button
            onClick={onSelectAll}
            className="text-[#2BB3BB] hover:underline font-medium"
          >
            Select all
          </button>
          <span className="text-gray-300">|</span>
          <button
            onClick={onSelectNone}
            className="text-gray-500 hover:underline"
          >
            None
          </button>
        </div>
      </div>

      <div className="space-y-2">
        {sources.map((source, idx) => (
          <label
            key={idx}
            className={`flex items-start gap-3 p-3 rounded-lg border cursor-pointer transition-colors ${
              selectedIds.has(idx)
                ? 'bg-[#2BB3BB]/5 border-[#2BB3BB]/40'
                : 'bg-gray-50 border-gray-200'
            }`}
          >
            <input
              type="checkbox"
              checked={selectedIds.has(idx)}
              onChange={() => onToggle(idx)}
              className="mt-0.5 accent-[#2BB3BB] flex-shrink-0"
            />
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium text-gray-900 line-clamp-2">{source.title}</p>
              <div className="flex items-center gap-2 mt-1 text-xs text-gray-500">
                <span className="font-medium text-gray-600">{source.publisher || getDomain(source.url)}</span>
                {source.published_at && (
                  <>
                    <span>·</span>
                    <span>{new Date(source.published_at).toLocaleDateString()}</span>
                  </>
                )}
                <a
                  href={source.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={(e) => e.stopPropagation()}
                  className="text-[#2BB3BB] hover:text-[#229A9A] ml-auto flex-shrink-0"
                >
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>
              {source.summary && (
                <p className="text-xs text-gray-500 mt-1 line-clamp-2">{source.summary}</p>
              )}
            </div>
          </label>
        ))}
      </div>
    </div>
  );
}