import React, { useState, useRef, useEffect } from 'react';
import { base44 } from '@/api/base44Client';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { createPageUrl } from '../../utils';
import { Play, Pause, Loader2, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { motion, AnimatePresence } from 'framer-motion';
import { toast } from 'sonner';
import ByteCard from '../byte/ByteCard';
import { useAudioPlayer } from '../../Layout';

// CANONICAL: Load channel data by handle for consistent avatars
function ChannelOrUserAttribution({ byte }) {
  const channelHandle = byte.channel_handle || byte.ownerHandle;
  
  const { data: channel } = useQuery({
    queryKey: ['channel', channelHandle],
    queryFn: () => base44.entities.AiChannel.filter({ handle: channelHandle }).then(res => res[0]),
    enabled: !!channelHandle && (byte.ownerType === 'channel' || byte.published_as === 'channel'),
  });

  if (channel) {
    return (
      <p className="text-xs text-gray-600 mt-1">
        {channel.display_name} · @{channel.handle}
      </p>
    );
  }

  return (
    <p className="text-xs text-gray-600 mt-1">
      {byte.user_display_name || 'Unknown'} · @{byte.user_username || 'user'}
    </p>
  );
}

export default function LatestAudioBytes({ currentUser }) {
  const navigate = useNavigate();
  const [filter, setFilter] = useState('latest');
  const { setCurrentQueue } = useAudioPlayer();
  const [currentPlayingId, setCurrentPlayingId] = useState(null);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const audioRef = useRef(new Audio());

  // Fetch published bytes with AI scoring system
  const { data: allBytes = [], isLoading } = useQuery({
    queryKey: ['latestBytes', currentUser?.email],
    queryFn: async () => {
      const bytes = await base44.entities.Byte.filter({
        status: 'published',
        visibility: 'public'
      }, '-publishedAt', 200);
      
      // Filter out deleted bytes
      const filtered = bytes.filter(b => !b.deleted_at);

      // If user has no preferred categories, return trending bytes
      if (!currentUser?.preferredCategories || currentUser.preferredCategories.length === 0) {
        return filtered
          .sort((a, b) => (b.likes_count || 0) - (a.likes_count || 0))
          .slice(0, 20);
      }

      const preferences = currentUser.preferredCategories;

      // Calculate AI relevance score for each byte
      const bytesWithScores = filtered.map(byte => {
        let relevanceScore = 0;

        // 1. Category match (40% weight)
        const categories = byte.hashtags_norm || [];
        const categoryMatch = categories.filter(cat =>
          preferences.some(pref => cat.includes(pref.toLowerCase()))
        ).length;
        const categoryScore = preferences.length > 0 
          ? (categoryMatch / preferences.length) 
          : 0;
        relevanceScore += categoryScore * 0.4;

        // 2. Channel follow (20% weight)
        const channelFollowBonus = followedChannels.includes(byte.channel_id) ? 0.2 : 0;
        relevanceScore += channelFollowBonus;

        // 3. Engagement score (25% weight)
        const engagement = (byte.likes_count || 0) + (byte.comments_count || 0) + (byte.plays_count || 0);
        const maxEngagement = 1000; // normalize by expected max
        const engagementScore = Math.min(1, engagement / maxEngagement);
        relevanceScore += engagementScore * 0.25;

        // 4. Recency score (15% weight)
        const publishedTime = new Date(byte.publishedAt || byte.created_date).getTime();
        const now = Date.now();
        const maxAgeMs = 7 * 24 * 60 * 60 * 1000; // 7 days
        const ageMs = Math.max(0, now - publishedTime);
        const recencyScore = Math.max(0, 1 - (ageMs / maxAgeMs));
        relevanceScore += recencyScore * 0.15;

        // 5. Penalize skipped bytes (-10% penalty)
        const isSkipped = skippedBytesRef.current.has(byte.id);
        if (isSkipped) {
          relevanceScore *= 0.9;
        }

        return { 
          ...byte, 
          relevanceScore: Math.max(0, Math.min(1, relevanceScore)),
          categoryMatch 
        };
      });

      // Sort by AI relevance score descending
      return bytesWithScores
        .sort((a, b) => b.relevanceScore - a.relevanceScore)
        .slice(0, 20);
    },
    staleTime: 0,
    refetchOnWindowFocus: true,
    refetchInterval: 8000,
    refetchOnReconnect: true,
  });

  // Fetch followed channels for "For You" filter
  const { data: followedChannels = [] } = useQuery({
    queryKey: ['followedChannels', currentUser?.email],
    queryFn: async () => {
      if (!currentUser?.email) return [];
      const follows = await base44.entities.AccountFollow.filter({
        follower_user_id: currentUser.email
      });
      return follows.map(f => f.following_channel_id);
    },
    enabled: !!currentUser?.email,
  });

  // Track skipped bytes in memory (session-based)
  const skippedBytesRef = React.useRef(new Set());

  // Filter bytes based on selected filter
  const filteredBytes = React.useMemo(() => {
    if (filter === 'for_you' && currentUser?.email) {
      return allBytes.filter(b => followedChannels.includes(b.channel_id));
    }
    if (filter === 'trending') {
      return [...allBytes].sort((a, b) => (b.likes_count || 0) - (a.likes_count || 0));
    }
    return allBytes; // latest
  }, [filter, allBytes, currentUser, followedChannels]);

  // Update current queue when filtered bytes change
  useEffect(() => {
    setCurrentQueue(filteredBytes);
  }, [filteredBytes, setCurrentQueue]);

  const handlePlayClick = (e, byte) => {
    e.stopPropagation();
    
    if (!byte.audio_url) {
      console.log('No audio URL for byte:', byte.id);
      return;
    }

    if (currentPlayingId === byte.id) {
      if (audioRef.current.paused) {
        audioRef.current.play();
      } else {
        audioRef.current.pause();
      }
    } else {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      audioRef.current.src = byte.audio_url;
      audioRef.current.load();
      setCurrentPlayingId(byte.id);
      audioRef.current.play();
    }
  };

  const handleCardClick = (byte) => {
    const channelHandle = byte.channel_handle || byte.ownerHandle || byte.handle;
    
    if (!channelHandle) {
      toast.error('Missing channel handle');
      return;
    }
    
    navigate(`/PublicHandle?handle=${channelHandle}&byteId=${byte.id}`);
  };

  const markByteSkipped = (byteId) => {
    skippedBytesRef.current.add(byteId);
  };

  const handleSeek = (e, byte) => {
    e.stopPropagation();
    const rect = e.currentTarget.getBoundingClientRect();
    const percent = (e.clientX - rect.left) / rect.width;
    const newTime = percent * duration;
    audioRef.current.currentTime = newTime;
    setCurrentTime(newTime);
  };

  // Setup audio event listeners
  useEffect(() => {
    const audio = audioRef.current;

    const handleTimeUpdate = () => setCurrentTime(audio.currentTime);
    const handleLoadedMetadata = () => setDuration(audio.duration);
    const handleEnded = () => setCurrentPlayingId(null);
    const handlePause = () => {
      if (currentPlayingId && audio.currentTime === audio.duration) {
        setCurrentPlayingId(null);
      }
    };

    audio.addEventListener('timeupdate', handleTimeUpdate);
    audio.addEventListener('loadedmetadata', handleLoadedMetadata);
    audio.addEventListener('ended', handleEnded);
    audio.addEventListener('pause', handlePause);

    return () => {
      audio.removeEventListener('timeupdate', handleTimeUpdate);
      audio.removeEventListener('loadedmetadata', handleLoadedMetadata);
      audio.removeEventListener('ended', handleEnded);
      audio.removeEventListener('pause', handlePause);
    };
  }, [currentPlayingId]);

  const formatTime = (seconds) => {
    if (!seconds || !isFinite(seconds)) return '0:00';
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  const formatPublishDate = (date) => {
    if (!date) return 'Recently';
    const now = new Date();
    const published = new Date(date);
    const diffMs = now - published;
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMs / 3600000);
    const diffDays = Math.floor(diffMs / 86400000);

    if (diffMins < 60) return `${diffMins}m ago`;
    if (diffHours < 24) return `${diffHours}h ago`;
    if (diffDays < 7) return `${diffDays}d ago`;
    return published.toLocaleDateString();
  };

  return (
    <div className="mb-8">
      {/* Header */}
      <div className="flex items-baseline gap-2 mb-4">
        <h2 className="text-lg font-semibold text-gray-900">Latest Audio Bytes</h2>
        <p className="text-sm text-gray-600">Fresh audio from the community</p>
      </div>

      {/* Filters */}
      <div className="flex gap-2 mb-4 overflow-x-auto pb-2">
        {[
          { id: 'latest', label: 'Latest' },
          { id: 'trending', label: 'Trending' },
          ...(currentUser ? [{ id: 'for_you', label: 'For You' }] : [])
        ].map(f => (
          <button
            key={f.id}
            onClick={() => setFilter(f.id)}
            className={`px-4 py-2 rounded-full text-sm font-medium whitespace-nowrap transition-colors ${
              filter === f.id
                ? 'bg-[#2BB3BB] text-white'
                : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {/* Bytes Feed */}
      {isLoading ? (
        <div className="flex items-center justify-center py-12">
          <Loader2 className="w-6 h-6 animate-spin text-[#2BB3BB]" />
        </div>
      ) : filteredBytes.length === 0 ? (
        <Card className="p-8 text-center">
          <p className="text-gray-600 mb-4">No audio bytes yet</p>
          <Button
            onClick={() => navigate(createPageUrl('Explore'))}
            className="bg-[#2BB3BB] hover:bg-[#249999]"
          >
            Explore AI Channels
            <ChevronRight className="w-4 h-4 ml-2" />
          </Button>
        </Card>
      ) : (
        <div className="space-y-3">
          <AnimatePresence>
            {filteredBytes.map((byte) => (
              <ByteCard 
                key={byte.id} 
                byte={byte} 
                currentUser={currentUser}
                onSkip={() => markByteSkipped(byte.id)}
              />
            ))}
          </AnimatePresence>
        </div>
      )}
    </div>
  );
}