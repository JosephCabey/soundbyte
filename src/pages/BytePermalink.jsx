import React from 'react';
import { base44 } from '@/api/base44Client';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { createPageUrl } from '../utils';
import ByteCard from '../components/byte/ByteCard';

export default function BytePermalink() {
  const navigate = useNavigate();
  
  // Parse route: /@{handle}/bytes/{public_id}
  const pathParts = window.location.pathname.split('/');
  const handle = pathParts[1]?.replace('@', '');
  const public_id = pathParts[3];

  // Fetch current user
  const { data: currentUser } = useQuery({
    queryKey: ['currentUser'],
    queryFn: () => base44.auth.me(),
    retry: false,
  });

  // Fetch channel by handle
  const { data: channels, isLoading: channelLoading, error: channelError } = useQuery({
    queryKey: ['channel', handle],
    queryFn: async () => {
      if (!handle) return [];
      return base44.entities.AiChannel.filter({ handle });
    },
    enabled: !!handle,
  });

  const channel = channels?.[0];

  // Fetch byte by public_id
  const { data: bytes, isLoading: byteLoading, error: byteError } = useQuery({
    queryKey: ['byte', public_id, channel?.id],
    queryFn: async () => {
      if (!public_id || !channel?.id) return [];
      
      const results = await base44.entities.Byte.filter({ 
        public_id,
        ai_channel_id: channel.id,
        visibility: 'public',
        status: 'published'
      });
      
      return results;
    },
    enabled: !!public_id && !!channel?.id,
  });

  const byte = bytes?.[0];

  // Loading state
  if (channelLoading || byteLoading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <Loader2 className="w-12 h-12 text-teal-600 animate-spin mx-auto mb-4" />
          <p className="text-gray-600">Loading...</p>
        </div>
      </div>
    );
  }

  // Error states
  if (!channel || !byte || byteError || channelError) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center px-4">
          <div className="text-6xl mb-4">🔒</div>
          <h1 className="text-2xl font-bold text-gray-900 mb-2">Not Available</h1>
          <p className="text-gray-600 mb-6">
            This SoundByte is not available.
          </p>
          <Button onClick={() => navigate(createPageUrl('Home'))}>
            Go Home
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <div className="bg-white border-b border-gray-200 sticky top-0 z-10">
        <div className="max-w-4xl mx-auto px-4 py-4 flex items-center gap-4">
          <button
            onClick={() => navigate(-1)}
            className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
          >
            <ArrowLeft className="w-5 h-5 text-gray-700" />
          </button>
          <h1 className="text-xl font-bold text-gray-900">SoundByte</h1>
        </div>
      </div>

      {/* Channel Header */}
      <div className="max-w-4xl mx-auto px-4 py-6">
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-4 mb-6">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-xl overflow-hidden bg-gradient-to-br from-teal-400 to-teal-600 flex items-center justify-center">
              {channel.avatar_url ? (
                <img src={channel.avatar_url} alt="" className="w-full h-full object-cover" />
              ) : (
                <span className="text-white text-lg font-bold">
                  {channel.display_name?.[0]?.toUpperCase()}
                </span>
              )}
            </div>
            <div>
              <h2 className="text-lg font-bold text-gray-900">{channel.display_name}</h2>
              <p className="text-sm text-gray-600">@{channel.handle}</p>
            </div>
          </div>
        </div>

        {/* Byte Card */}
        <ByteCard 
          byte={byte} 
          currentUser={currentUser}
          isPreview={false}
        />
      </div>
    </div>
  );
}