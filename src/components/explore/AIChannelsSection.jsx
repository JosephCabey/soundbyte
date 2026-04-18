import React from 'react';
import { Bot, BadgeCheck, AlertCircle, Loader2, Radio } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';
import FollowButton from '../follow/FollowButton';
import { resolvePublicUrl } from '../utils/publicUrls';
import { toast } from 'sonner';

export default function AIChannelsSection() {
  const navigate = useNavigate();
  
  const { data: currentUser } = useQuery({
    queryKey: ['currentUser'],
    queryFn: () => base44.auth.me(),
    retry: false,
  });

  const { data: aiChannels, isLoading } = useQuery({
    queryKey: ['aiChannelsRegistry'],
    queryFn: async () => {
      const channels = await base44.entities.AiChannel.list('-created_date', 10);
      return channels.filter(c => c.is_enabled);
    },
  });

  const handleChannelClick = (channel) => {
    const url = resolvePublicUrl(channel);
    if (!url) {
      toast.error('Channel URL not available');
      return;
    }
    
    // Extract path and query from full URL
    try {
      const urlObj = new URL(url);
      navigate(urlObj.pathname + urlObj.search);
    } catch (e) {
      // If URL parsing fails, try as-is
      navigate(url);
    }
  };

  if (isLoading) {
    return (
      <div className="mb-8">
        <div className="flex items-center gap-2 mb-4">
          <Bot className="w-5 h-5 text-purple-600" />
          <h2 className="text-lg font-semibold text-gray-900">AI Channels</h2>
        </div>
        <div className="flex items-center justify-center py-8">
          <Loader2 className="w-6 h-6 animate-spin text-purple-600" />
        </div>
      </div>
    );
  }

  if (!aiChannels || aiChannels.length === 0) {
    return null;
  }

  return (
    <div className="mb-8">
      <div className="flex items-center gap-2 mb-4">
        <Bot className="w-5 h-5 text-purple-600" />
        <h2 className="text-lg font-semibold text-gray-900">AI Channels</h2>
        <BadgeCheck className="w-4 h-4 text-blue-600" />
      </div>
      
      <p className="text-sm text-gray-500 mb-4">
        Always-on AI publishers keeping your feed fresh
      </p>

      <div className="space-y-2">
        {aiChannels.map((channel) => {
          const publicUrl = resolvePublicUrl(channel);
          const hasValidUrl = !!publicUrl;

          return (
            <div
              key={channel.id}
              className="flex items-center justify-between p-4 bg-gradient-to-r from-gray-50 to-white rounded-xl border border-gray-200 hover:border-purple-200 hover:shadow-sm transition-all"
            >
              <button
                onClick={() => handleChannelClick(channel)}
                disabled={!hasValidUrl}
                className={`flex items-center gap-3 flex-1 text-left ${
                  hasValidUrl ? 'cursor-pointer' : 'cursor-not-allowed opacity-50'
                }`}
              >
                <div className="w-12 h-12 rounded-xl overflow-hidden bg-gradient-to-br from-teal-400 to-teal-600 flex-shrink-0">
                  {channel.avatar_url ? (
                    <img src={channel.avatar_url} alt="" className="w-full h-full object-cover" />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center">
                      <Radio className="w-6 h-6 text-white" />
                    </div>
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <p className="font-semibold text-gray-900 truncate">{channel.display_name}</p>
                    <BadgeCheck className="w-4 h-4 text-blue-600 flex-shrink-0" />
                    {!hasValidUrl && (
                      <AlertCircle className="w-4 h-4 text-red-500 flex-shrink-0" title="URL not configured" />
                    )}
                  </div>
                  <p className="text-sm text-gray-500 truncate">@{channel.handle}</p>
                </div>
              </button>
              {currentUser && (
                <div onClick={(e) => e.stopPropagation()}>
                  <FollowButton 
                    accountId={channel.id} 
                    accountType="channel" 
                    size="sm"
                  />
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}