import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';
import { ChevronLeft, Play, Pause, Heart, Send, Loader2, Trash2, Share2, MessageCircle, Smile } from 'lucide-react';
import { createPageUrl } from '../utils';
import { motion } from 'framer-motion';
import { useAudioPlayer } from '../Layout';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { format } from 'date-fns';
import ByteAnalytics from '../components/analytics/ByteAnalytics';
import { toast } from 'sonner';
import ByteTimestamp from '../components/byte/ByteTimestamp';
import EmojiPicker from '../components/ui/EmojiPicker';
import ShareDialog from '../components/byte/ShareDialog';

export default function ByteDetail() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const urlParams = new URLSearchParams(window.location.search);
  const byteId = urlParams.get('id');
  const [commentText, setCommentText] = useState('');
  const { playAudio, isPlaying, currentPlayingId, audioRef } = useAudioPlayer();
  const [localPlaying, setLocalPlaying] = useState(false);
  const [showShareDialog, setShowShareDialog] = useState(false);

  const { data: user } = useQuery({
    queryKey: ['currentUser'],
    queryFn: () => base44.auth.me(),
    retry: false,
  });

  const { data: byte, isLoading, refetch } = useQuery({
    queryKey: ['byte', byteId],
    queryFn: async () => {
      const bytes = await base44.entities.Byte.filter({ id: byteId });
      return bytes[0];
    },
    enabled: !!byteId,
    staleTime: 0,
    refetchOnMount: true,
  });

  useEffect(() => {
    refetch();
  }, [byteId, refetch]);

  const { data: comments } = useQuery({
    queryKey: ['comments', byteId],
    queryFn: () => base44.entities.Comment.filter({ byte_id: byteId }, '-created_date', 100),
    enabled: !!byteId,
  });

  const { data: userLike } = useQuery({
    queryKey: ['like', byteId, user?.email],
    queryFn: () => base44.entities.Like.filter({ byte_id: byteId, user_id: user.email }),
    enabled: !!user?.email && !!byteId,
  });

  const { data: userProfile } = useQuery({
    queryKey: ['userProfile', user?.email],
    queryFn: () => base44.entities.UserProfile.filter({ user_email: user.email }),
    enabled: !!user?.email,
  });

  const profile = userProfile?.[0];
  const hasLiked = userLike && userLike.length > 0;

  const likeMutation = useMutation({
    mutationFn: async () => {
      if (hasLiked) {
        await base44.entities.Like.delete(userLike[0].id);
        await base44.entities.Byte.update(byte.id, { likes_count: Math.max(0, (byte.likes_count || 0) - 1) });
      } else {
        await base44.entities.Like.create({ byte_id: byte.id, user_id: user.email });
        await base44.entities.Byte.update(byte.id, { likes_count: (byte.likes_count || 0) + 1 });
        
        // Create notification for byte owner (non-blocking)
        if (byte.user_id !== user.email && profile) {
          try {
            await base44.entities.Notification.create({
              user_id: byte.user_id,
              type: 'like',
              actor_user_id: user.email,
              actor_display_name: profile.display_name || user.full_name || 'User',
              actor_avatar_url: profile.avatar_url || '',
              byte_id: byte.id,
              byte_title: byte.title || byte.caption_text?.slice(0, 50),
            });
          } catch (err) {
            console.error('Failed to create notification:', err);
          }
        }
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['like', byteId] });
      queryClient.invalidateQueries({ queryKey: ['byte', byteId] });
    },
  });

  const commentMutation = useMutation({
    mutationFn: async () => {
      await base44.entities.Comment.create({
        byte_id: byteId,
        user_id: user.email,
        user_display_name: profile?.display_name || user.full_name || 'User',
        user_avatar_url: profile?.avatar_url || '',
        body: commentText,
      });
      await base44.entities.Byte.update(byteId, { 
        comments_count: (byte.comments_count || 0) + 1 
      });
      
      // Create notification for byte owner (non-blocking)
      if (byte.user_id !== user.email && profile) {
        try {
          await base44.entities.Notification.create({
            user_id: byte.user_id,
            type: 'comment',
            actor_user_id: user.email,
            actor_display_name: profile.display_name || user.full_name || 'User',
            actor_avatar_url: profile.avatar_url || '',
            byte_id: byteId,
            byte_title: byte.title || byte.caption_text?.slice(0, 50),
          });
        } catch (err) {
          console.error('Failed to create notification:', err);
        }
      }
    },
    onSuccess: () => {
      setCommentText('');
      queryClient.invalidateQueries({ queryKey: ['comments', byteId] });
      queryClient.invalidateQueries({ queryKey: ['byte', byteId] });
    },
  });

  const handlePlay = async () => {
    if (!byte) return;
    
    // For AI-voice bytes, prioritize audio_file_url
    let audioUrl;
    if (byte.type === 'ai_voice') {
      audioUrl = byte.audio_file_url || byte.playback_url || byte.audio_url;
    } else {
      audioUrl = byte.playback_url || byte.audio_url || byte.audio_file_url || 
                byte.merged_audio_url || byte.temp_audio_url;
    }
    
    if (audioUrl) {
      playAudio(byte.id, audioUrl);
    } else {
      console.error('No audio URL available for byte:', byte.id, byte);
      toast.error('Audio not available');
    }
  };

  const handleLike = () => {
    if (!user) {
      base44.auth.redirectToLogin();
      return;
    }
    likeMutation.mutate();
  };

  const handleComment = () => {
    if (!user) {
      base44.auth.redirectToLogin();
      return;
    }
    if (!commentText.trim()) return;
    commentMutation.mutate();
  };

  const handleShare = async (platform = 'copy_link') => {
    try {
      await base44.entities.Share.create({ 
        byte_id: byteId, 
        user_id: user?.email || null,
        platform: platform
      });
      await base44.entities.Byte.update(byteId, { 
        shares_count: (byte.shares_count || 0) + 1 
      });
      queryClient.invalidateQueries({ queryKey: ['byte', byteId] });
    } catch (error) {
      console.error('Failed to track share:', error);
    }
  };

  const handleShareClick = () => {
    setShowShareDialog(true);
    handleShare('share_menu_opened');
  };

  // Sync local playing state
  useEffect(() => {
    const audio = audioRef?.current;
    if (!audio) return;

    const updatePlayState = () => {
      setLocalPlaying(currentPlayingId === byteId && !audio.paused);
    };

    audio.addEventListener('play', updatePlayState);
    audio.addEventListener('pause', updatePlayState);
    audio.addEventListener('ended', updatePlayState);

    updatePlayState();

    return () => {
      audio.removeEventListener('play', updatePlayState);
      audio.removeEventListener('pause', updatePlayState);
      audio.removeEventListener('ended', updatePlayState);
    };
  }, [currentPlayingId, byteId, audioRef]);

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="w-8 h-8 animate-spin text-[#2BB3BB]" />
      </div>
    );
  }

  if (!byte) {
    return (
      <div className="flex flex-col items-center justify-center h-64 text-gray-500">
        <p>Byte not found</p>
      </div>
    );
  }

  return (
    <>
      <ShareDialog
        isOpen={showShareDialog}
        onClose={() => setShowShareDialog(false)}
        shareUrl={window.location.href}
        byteTitle={byte?.title || byte?.caption_text}
        onShare={(platform) => handleShare(platform)}
      />
      <div className="pb-32">
        {/* Byte Content */}
      <div className="p-4">
        {/* User Info - Prioritize channel if reassigned */}
        <div className="flex items-center gap-3 mb-4">
          <div className="w-12 h-12 rounded-full bg-gray-200 overflow-hidden">
            {byte.user_avatar_url ? (
              <img src={byte.user_avatar_url} alt="" className="w-full h-full object-cover" />
            ) : (
              <div className="w-full h-full bg-gradient-to-br from-[#2BB3BB] to-[#FF6B35]" />
            )}
          </div>
          <div>
            <p className="font-semibold text-gray-900">
              {(byte.channel_handle || byte.channel_id) ? (byte.channel_name || 'Channel') : (byte.user_display_name || 'User')}
            </p>
            <p className="text-sm text-gray-500">
              @{byte.channel_handle || byte.user_username || 'user'}
            </p>
          </div>
        </div>

        {/* Timestamps */}
        <div className="mb-4">
          <ByteTimestamp byte={byte} variant="full" />
        </div>

        {/* Caption */}
        {byte.caption_text && (
          <p className="text-gray-800 text-lg mb-6 whitespace-pre-wrap">{byte.caption_text}</p>
        )}

        {/* Play Button */}
        <div className="flex flex-col items-center py-8">
          <motion.button
            whileTap={{ scale: 0.95 }}
            onClick={handlePlay}
            className="w-28 h-28 rounded-full bg-gradient-to-br from-[#2BB3BB] to-[#229A9A] flex items-center justify-center shadow-xl"
          >
            {localPlaying ? (
              <Pause className="w-12 h-12 text-white" fill="white" />
            ) : (
              <Play className="w-12 h-12 text-white ml-2" fill="white" />
            )}
          </motion.button>
          
          <p className="text-gray-500 mt-4">{byte.plays_count || 0} plays</p>
          
          {byte.tags && byte.tags.length > 0 && (
            <div className="flex flex-wrap gap-2 mt-4 justify-center">
              {byte.tags.map((tag) => (
                <span
                  key={tag}
                  className="px-3 py-1 bg-gray-100 rounded-full text-sm text-[#2BB3BB] font-medium"
                >
                  #{tag}
                </span>
              ))}
            </div>
          )}
        </div>

        {/* Actions */}
        <div className="flex items-center justify-center gap-8 py-4 border-t border-b border-gray-100">
          <button 
            onClick={handleLike}
            className={`flex items-center gap-2 transition-colors ${
              hasLiked ? 'text-red-500' : 'text-gray-500'
            }`}
          >
            <Heart className={`w-6 h-6 ${hasLiked ? 'fill-current' : ''}`} />
            <span className="font-medium">{byte.likes_count || 0}</span>
          </button>
          <button 
            onClick={() => {
              const commentInput = document.getElementById('comment-input');
              if (commentInput) {
                commentInput.scrollIntoView({ behavior: 'smooth', block: 'center' });
                commentInput.focus();
              }
            }}
            className="flex items-center gap-2 text-gray-500 hover:text-[#2FB6B2] transition-colors"
          >
            <MessageCircle className="w-6 h-6" />
            <span className="font-medium">{byte.comments_count || 0}</span>
          </button>
          <button 
            onClick={handleShareClick}
            className="flex items-center gap-2 text-gray-500 hover:text-[#2FB6B2] transition-colors"
          >
            <Share2 className="w-6 h-6" />
            <span className="font-medium">{byte.shares_count || 0}</span>
          </button>
        </div>

        {/* Analytics - Only shown to owner */}
        {user?.email === byte.user_id && (
          <div className="mt-6 pt-6 border-t border-gray-100">
            <ByteAnalytics byte={byte} variant="detailed" />
          </div>
        )}
      </div>

      {/* Comments Section */}
      <div className="p-4">
        <div className="flex items-center justify-between mb-4">
          <h3 className="font-semibold text-gray-900">
            Comments ({comments?.length || 0})
          </h3>
          {!user && (
            <button
              onClick={() => base44.auth.redirectToLogin()}
              className="text-sm text-[#2FB6B2] hover:underline"
            >
              Log in to comment
            </button>
          )}
        </div>

        <div className="space-y-4">
          {comments?.map((comment) => (
            <div key={comment.id} className="flex gap-3">
              <div className="w-8 h-8 rounded-full bg-gray-200 overflow-hidden flex-shrink-0">
                {comment.user_avatar_url ? (
                  <img src={comment.user_avatar_url} alt="" className="w-full h-full object-cover" />
                ) : (
                  <div className="w-full h-full bg-gradient-to-br from-[#2BB3BB] to-[#FF6B35]" />
                )}
              </div>
              <div className="flex-1">
                <div className="flex items-center gap-2">
                  <span className="font-medium text-gray-900 text-sm">
                    {comment.user_display_name || 'User'}
                  </span>
                  <span className="text-xs text-gray-400">
                    {format(new Date(comment.created_date), 'MMM d')}
                  </span>
                </div>
                <p className="text-gray-700 text-sm mt-1">{comment.body}</p>
              </div>
            </div>
          ))}

          {(!comments || comments.length === 0) && (
            <p className="text-gray-400 text-center py-4">No comments yet</p>
          )}
        </div>
      </div>

      {/* Comment Input */}
      <div className="fixed bottom-20 left-0 right-0 p-4 bg-white border-t border-gray-100 shadow-lg z-40">
        <div className="flex gap-2">
          <EmojiPicker
            onEmojiSelect={(emoji) => setCommentText(prev => prev + emoji)}
            disabled={!user}
          />
          <Input
            id="comment-input"
            placeholder={user ? "Add a comment..." : "Log in to comment"}
            value={commentText}
            onChange={(e) => setCommentText(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && user && handleComment()}
            disabled={!user}
            className="flex-1 rounded-full"
          />
          <Button
            onClick={handleComment}
            disabled={!user || !commentText.trim() || commentMutation.isPending}
            className="rounded-full bg-[#2BB3BB] hover:bg-[#229A9A]"
          >
            {commentMutation.isPending ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Send className="w-4 h-4" />
            )}
          </Button>
        </div>
      </div>
      </div>
    </>
  );
}