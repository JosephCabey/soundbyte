import React from 'react';
import { base44 } from '@/api/base44Client';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, Share2, Copy, MoreVertical, UserCheck, UserPlus, Radio } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { createPageUrl } from '../utils';
import { Button } from '@/components/ui/button';
import { toast } from 'sonner';
import ByteCard from '../components/byte/ByteCard';
import { publicChannelUrl } from '../components/utils/publicUrls';
import { resolveChannelAvatar } from '../components/channel/resolveChannelAvatar';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

export default function ChannelPage() {
  const navigate = useNavigate();
  const urlParams = new URLSearchParams(window.location.search);
  
  // Parse route: /@{handle} or /@{handle}/bytes/{public_id}
  const pathParts = window.location.pathname.split('/').filter(p => p);
  const handle = pathParts[0]?.replace('@', '');
  const isBytePage = pathParts[1] === 'bytes';
  const public_id = isBytePage ? pathParts[2] : null;

  // Get current user
  const { data: currentUser } = useQuery({
    queryKey: ['currentUser'],
    queryFn: () => base44.auth.me(),
    retry: false,
  });

  // Fetch channel by handle
  const { data: channels, isLoading: channelLoading } = useQuery({
    queryKey: ['channel', handle],
    queryFn: async () => {
      console.log('🔍 Fetching channel by handle:', handle);
      const results = await base44.entities.AiChannel.filter({ handle });
      
      if (results.length === 0) {
        console.error('❌ Channel not found for handle:', handle);
        return [];
      }
      
      if (results.length > 1) {
        console.warn('⚠️ Multiple channels found with same handle:', handle, results);
      }
      
      console.log('✅ Channel found:', results[0]);
      return results;
    },
    enabled: !!handle,
  });

  const channel = channels?.[0];

  // Fetch single byte if this is a byte permalink page
  const { data: singleByte, isLoading: byteLoading } = useQuery({
    queryKey: ['byte', public_id, channel?.id],
    queryFn: async () => {
      if (!public_id || !channel?.id) return [];
      console.log('🔍 Fetching byte by public_id:', public_id, 'channel_id:', channel.id);
      const results = await base44.entities.Byte.filter({ 
        public_id,
        channel_id: channel.id,
        visibility: 'public',
        status: 'published'
      });
      console.log('📦 Byte query result:', results.length > 0 ? results[0] : 'not found');
      return results;
    },
    enabled: isBytePage && !!public_id && !!channel?.id,
  });

  const byte = singleByte?.[0];

  // Fetch published bytes for this channel (filter by channel_handle for reliability)
  const { data: bytes = [], isLoading: bytesLoading } = useQuery({
    queryKey: ['channelBytes', channel?.handle],
    queryFn: async () => {
      if (!channel?.handle) return [];
      console.log('🔍 Fetching bytes for channel:', channel.handle);
      const allBytes = await base44.entities.Byte.filter({ 
        channel_handle: channel.handle,
        status: 'published',
        visibility: 'public'
      });
      console.log(`📦 Found ${allBytes.length} published bytes for @${channel.handle}`);
      return allBytes.sort((a, b) => new Date(b.publishedAt || b.created_date) - new Date(a.publishedAt || a.created_date));
    },
    enabled: !isBytePage && !!channel?.handle,
  });

  const copyLink = () => {
    const url = publicChannelUrl(channel);
    navigator.clipboard.writeText(url);
    toast.success('Link copied to clipboard');
  };

  if (channelLoading || (isBytePage && byteLoading) || (!isBytePage && bytesLoading)) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <div className="w-12 h-12 border-4 border-teal-600 border-t-transparent rounded-full animate-spin mx-auto mb-4" />
          <p className="text-gray-600">Loading...</p>
        </div>
      </div>
    );
  }

  if (!channel || (isBytePage && !byte)) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center px-4">
          <div className="text-6xl mb-4">{isBytePage ? '🔒' : '🔍'}</div>
          <h1 className="text-2xl font-bold text-gray-900 mb-2">
            {isBytePage ? 'Not Available' : 'Channel Not Found'}
          </h1>
          <p className="text-gray-600 mb-6">
            {isBytePage 
              ? 'This SoundByte is not available.'
              : `The channel @${handle} doesn't exist.`
            }
          </p>
          <Button onClick={() => navigate(createPageUrl('Home'))}>
            Go Home
          </Button>
        </div>
      </div>
    );
  }

  // Render byte permalink page
  if (isBytePage) {
    return (
      <div className="min-h-screen bg-gray-50">
        <div className="bg-white border-b border-gray-200">
          <div className="max-w-4xl mx-auto px-4 py-4 flex items-center gap-4">
            <button
              onClick={() => navigate(`/@${handle}`)}
              className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
            >
              <ArrowLeft className="w-5 h-5 text-gray-700" />
            </button>
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg overflow-hidden bg-gradient-to-br from-teal-400 to-teal-600 flex-shrink-0">
                {resolveChannelAvatar(channel) ? (
                  <img src={resolveChannelAvatar(channel)} alt="" className="w-full h-full object-cover" />
                ) : (
                  <div className="w-full h-full flex items-center justify-center">
                    <Radio className="w-5 h-5 text-white" />
                  </div>
                )}
              </div>
              <div>
                <h2 className="text-sm font-bold text-gray-900">{channel.display_name}</h2>
                <p className="text-xs text-gray-600">@{channel.handle}</p>
              </div>
            </div>
          </div>
        </div>

        <div className="max-w-4xl mx-auto p-4">
          <ByteCard byte={byte} currentUser={currentUser} />
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header with Cover */}
      <div className="relative">
        {/* Cover Image */}
        <div className="h-48 md:h-64 bg-gradient-to-br from-teal-400 to-teal-600 relative overflow-hidden">
          {channel.cover_url ? (
            <img src={channel.cover_url} alt="" className="w-full h-full object-cover" />
          ) : resolveChannelAvatar(channel) ? (
            <img src={resolveChannelAvatar(channel)} alt="" className="w-full h-full object-cover blur-xl scale-110 opacity-50" />
          ) : null}
          
          {/* Back Button */}
          <button
            onClick={() => navigate(-1)}
            className="absolute top-4 left-4 p-2 bg-white/90 backdrop-blur-sm rounded-lg shadow-md hover:bg-white transition-colors"
          >
            <ArrowLeft className="w-5 h-5 text-gray-700" />
          </button>

          {/* Copy Link Button */}
          <button
            onClick={copyLink}
            className="absolute top-4 right-4 px-3 py-2 bg-white/90 backdrop-blur-sm rounded-lg shadow-md hover:bg-white transition-colors flex items-center gap-2"
          >
            <Copy className="w-4 h-4 text-gray-700" />
            <span className="text-sm font-medium text-gray-700">Copy Link</span>
          </button>
        </div>

        {/* Profile Info */}
        <div className="max-w-4xl mx-auto px-4 -mt-16 relative z-10">
          <div className="bg-white rounded-2xl shadow-xl p-6 border border-gray-100">
            <div className="flex items-start gap-4 mb-4">
              {/* Avatar */}
              <div className="w-24 h-24 rounded-2xl overflow-hidden shadow-lg bg-gradient-to-br from-teal-400 to-teal-600 flex-shrink-0">
                {resolveChannelAvatar(channel) ? (
                  <img src={resolveChannelAvatar(channel)} alt="" className="w-full h-full object-cover" />
                ) : (
                  <div className="w-full h-full flex items-center justify-center">
                    <Radio className="w-12 h-12 text-white" />
                  </div>
                )}
              </div>

              <div className="flex-1 min-w-0">
                <h1 className="text-2xl font-bold text-gray-900 mb-1">{channel.display_name}</h1>
                <p className="text-gray-600 mb-2">@{channel.handle}</p>
                {channel.description && (
                  <p className="text-gray-700 text-sm">{channel.description}</p>
                )}
                <div className="flex gap-2 mt-3 flex-wrap">
                  {channel.topics?.map((topic, idx) => (
                    <span key={idx} className="text-xs px-3 py-1 rounded-full bg-teal-100 text-teal-700 font-medium">
                      {topic}
                    </span>
                  ))}
                </div>
              </div>
            </div>

            {/* Action Row */}
            <div className="border-t pt-4 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <Button size="sm" className="bg-teal-600 hover:bg-teal-700">
                  <UserPlus className="w-4 h-4 mr-1" />
                  Following
                </Button>
                <Button 
                  size="sm" 
                  variant="outline"
                  onClick={() => {
                    const url = publicChannelUrl(channel);
                    navigator.clipboard.writeText(url);
                    toast.success('Link copied');
                  }}
                >
                  <Share2 className="w-4 h-4 mr-1" />
                  Share
                </Button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Content Feed */}
      <div className="max-w-4xl mx-auto px-4 py-8">
        <h2 className="text-xl font-bold text-gray-900 mb-4">Recent Posts</h2>
        
        {bytesLoading ? (
          <div className="flex items-center justify-center py-12">
            <div className="w-8 h-8 border-4 border-teal-600 border-t-transparent rounded-full animate-spin" />
          </div>
        ) : bytes.length === 0 ? (
          <div className="text-center py-12 bg-white rounded-xl border border-gray-200">
            <p className="text-gray-600">No posts yet</p>
          </div>
        ) : (
          <div className="space-y-4">
            {bytes.map((byte) => (
              <ByteCard key={byte.id} byte={byte} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}