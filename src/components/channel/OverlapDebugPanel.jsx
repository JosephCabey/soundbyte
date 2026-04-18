import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';
import { Badge } from '@/components/ui/badge';
import { Loader2, AlertCircle } from 'lucide-react';

export default function OverlapDebugPanel({ channel }) {
  const { data: recentDrafts, isLoading } = useQuery({
    queryKey: ['channelDebugDrafts', channel.id],
    queryFn: async () => {
      const drafts = await base44.entities.Draft.filter({
        channelId: channel.id,
      }, '-created_date', 10);
      
      return drafts.filter(d => d.rejected_topics && d.rejected_topics.length > 0);
    },
  });

  if (isLoading) {
    return (
      <div className="border border-gray-200 rounded-lg p-4 bg-gray-50">
        <div className="flex items-center justify-center py-4">
          <Loader2 className="w-5 h-5 animate-spin text-gray-400" />
        </div>
      </div>
    );
  }

  if (!recentDrafts || recentDrafts.length === 0) {
    return (
      <div className="border border-gray-200 rounded-lg p-4 bg-gray-50">
        <div className="flex items-center gap-2 mb-2">
          <AlertCircle className="w-4 h-4 text-gray-500" />
          <h3 className="font-semibold text-sm text-gray-700">Overlap Debug</h3>
        </div>
        <p className="text-xs text-gray-500">No rejected topics found in recent drafts.</p>
      </div>
    );
  }

  return (
    <div className="border border-orange-200 rounded-lg p-4 bg-orange-50">
      <div className="flex items-center gap-2 mb-3">
        <AlertCircle className="w-4 h-4 text-orange-600" />
        <h3 className="font-semibold text-sm text-gray-900">Overlap Debug (Admin Only)</h3>
      </div>
      
      <div className="space-y-3">
        {recentDrafts.map((draft) => (
          <div key={draft.id} className="bg-white border border-gray-200 rounded p-3">
            <div className="flex items-start justify-between mb-2">
              <div>
                <p className="text-xs font-medium text-gray-900">
                  {draft.title || draft.primary_topic || 'Draft'}
                </p>
                <p className="text-xs text-gray-500 mt-0.5">
                  Selected: {draft.primary_topic || 'None'}
                </p>
              </div>
              <Badge variant="outline" className="text-xs">
                {draft.rejected_topics.length} rejected
              </Badge>
            </div>

            <div className="space-y-2 mt-2">
              {draft.rejected_topics.slice(0, 3).map((rejected, idx) => (
                <div key={idx} className="bg-red-50 border border-red-200 rounded p-2">
                  <div className="flex items-start justify-between">
                    <p className="text-xs font-medium text-red-900">
                      "{rejected.topic}"
                    </p>
                    {rejected.similarity_score && (
                      <Badge className="bg-red-100 text-red-700 border-red-300 text-xs">
                        {(rejected.similarity_score * 100).toFixed(0)}%
                      </Badge>
                    )}
                  </div>
                  
                  <div className="mt-1 space-y-0.5">
                    <p className="text-xs text-red-700">
                      <span className="font-medium">Reason:</span> {rejected.reason}
                    </p>
                    {rejected.blocked_by_type && (
                      <p className="text-xs text-red-600">
                        <span className="font-medium">Type:</span> {rejected.blocked_by_type}
                      </p>
                    )}
                    {rejected.matched_topic && (
                      <p className="text-xs text-red-600">
                        <span className="font-medium">Matched:</span> "{rejected.matched_topic}"
                      </p>
                    )}
                  </div>
                </div>
              ))}
              
              {draft.rejected_topics.length > 3 && (
                <p className="text-xs text-gray-500 italic">
                  + {draft.rejected_topics.length - 3} more rejected
                </p>
              )}
            </div>
          </div>
        ))}
      </div>

      <p className="text-xs text-gray-600 mt-3 pt-3 border-t border-orange-200">
        💡 Shows rejected topics from last 10 drafts with similarity scores and matched topics.
      </p>
    </div>
  );
}