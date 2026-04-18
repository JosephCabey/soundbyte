import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Play, Pause, Heart, MessageCircle, MoreHorizontal, Trash2, BadgeCheck, Edit, Loader2, Radio } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { createPageUrl } from '../../utils';
import { base44 } from '@/api/base44Client';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useAudioPlayer } from '../../Layout';
import AIBadge from './AIBadge';
import VoiceBadge from './VoiceBadge';
import ChannelBadge from './ChannelBadge';
import EditByteDialog from './EditByteDialog';
import AuthPrompt from '../auth/AuthPrompt';
import ExpandedBytePlayer from './ExpandedBytePlayer';
import ReassignChannelModal from './ReassignChannelModal';
import { ttsPlayer } from '../tts/TTSPlayer';
import { toast } from 'sonner';
import ByteTimestamp from './ByteTimestamp';
import { formatChicagoTime } from '../utils/timezone';
import { publicChannelUrl, publicByteUrl } from '../utils/publicUrls';
import { resolveChannelAvatar } from '../channel/resolveChannelAvatar';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

// Helper: navigate to internal PublicHandle route
function toPublicHandle(handle) {
  if (!handle) return null;
  const cleanHandle = handle.replace(/^@/, '');
  return `/PublicHandle?handle=${encodeURIComponent(cleanHandle)}`;
}

export default function ByteCard({ byte, currentUser, onDelete, isPreview = false }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { playAudio, currentPlayingId, isPlayingState, currentTime, duration, audioRef } = useAudioPlayer();
  const [playLogged, setPlayLogged] = useState(false);
  const [ttsPlaying, setTtsPlaying] = useState(false);
  const [ttsUnsupported, setTtsUnsupported] = useState(false);
  const [showEditDialog, setShowEditDialog] = useState(false);
  const [showAuthPrompt, setShowAuthPrompt] = useState(false);
  const [authAction, setAuthAction] = useState('continue');
  const [showExpandedPlayer, setShowExpandedPlayer] = useState(false);
  const [preparingAudio, setPreparingAudio] = useState(false);
  const [audioError, setAudioError] = useState(false);
  const [processingTimeout, setProcessingTimeout] = useState(false);
  const [showDebug, setShowDebug] = useState(false);
  const [showReassignModal, setShowReassignModal] = useState(false);
  
  const isAIVoiceByte = byte.type === 'ai_voice' && byte.script_text;
  const isFounder = currentUser?.role === 'founder' || currentUser?.role === 'admin' || currentUser?.isFounder === true;

  // CANONICAL: Always load channel data by handle for consistency
  const channelHandle = byte.channel_handle || byte.ownerHandle;
  const { data: channel } = useQuery({
    queryKey: ['channel', channelHandle],
    queryFn: () => base44.entities.AiChannel.filter({ handle: channelHandle }).then(res => res[0]),
    enabled: !!channelHandle && (byte.ownerType === 'channel' || byte.published_as === 'channel'),
    staleTime: 0,
  });

  // Refetch byte data to ensure we have the latest channel_handle
  useEffect(() => {
    if (byte.id) {
      queryClient.invalidateQueries({ queryKey: ['bytes'] });
    }
  }, [byte.id, queryClient]);

  const { data: userLike } = useQuery({
    queryKey: ['like', byte.id, currentUser?.email],
    queryFn: () => base44.entities.Like.filter({ byte_id: byte.id, user_id: currentUser.email }),
    enabled: !!currentUser?.email,
  });

  const { data: userProfile } = useQuery({
    queryKey: ['userProfile', currentUser?.email],
    queryFn: () => base44.entities.UserProfile.filter({ user_email: currentUser.email }),
    enabled: !!currentUser?.email,
  });

  const profile = userProfile?.[0];
  const hasLiked = userLike && userLike.length > 0;

  const likeMutation = useMutation({
    mutationFn: async () => {
      if (hasLiked) {
        await base44.entities.Like.delete(userLike[0].id);
        await base44.entities.Byte.update(byte.id, { likes_count: Math.max(0, (byte.likes_count || 0) - 1) });
      } else {
        await base44.entities.Like.create({ byte_id: byte.id, user_id: currentUser.email });
        await base44.entities.Byte.update(byte.id, { likes_count: (byte.likes_count || 0) + 1 });
        
        // Create notification for byte owner (non-blocking)
        if (byte.user_id !== currentUser.email && profile) {
          try {
            await base44.entities.Notification.create({
              user_id: byte.user_id,
              type: 'like',
              actor_user_id: currentUser.email,
              actor_display_name: profile.display_name || currentUser.full_name || 'User',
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
      queryClient.invalidateQueries({ queryKey: ['like', byte.id] });
      queryClient.invalidateQueries({ queryKey: ['bytes'] });
    },
  });

  const handleLike = (e) => {
    e.stopPropagation();
    if (isPreview) return; // Disable in preview
    
    // Check for public preview mode (allow demo mode)
    const previewMode = localStorage.getItem('preview_mode');
    const isPublicPreview = previewMode && JSON.parse(previewMode).mode === 'public';
    
    if ((!currentUser || isPublicPreview) && !currentUser?.is_demo) {
      setAuthAction('like');
      setShowAuthPrompt(true);
      return;
    }
    likeMutation.mutate();
  };

  const handleComment = (e) => {
    e.stopPropagation();
    if (isPreview) return; // Disable in preview
    
    // Check for public preview mode (allow demo mode)
    const previewMode = localStorage.getItem('preview_mode');
    const isPublicPreview = previewMode && JSON.parse(previewMode).mode === 'public';
    
    if ((!currentUser || isPublicPreview) && !currentUser?.is_demo) {
      setAuthAction('comment');
      setShowAuthPrompt(true);
      return;
    }
    navigate(createPageUrl(`ByteDetail?id=${byte.id}`));
  };

  const handlePlay = async (e) => {
    e.stopPropagation();
    
    // AI Voice playback - always use stored audio if available (Google TTS)
    if (isAIVoiceByte) {
      const audioUrl = byte.audio_url || byte.playback_url;
      
      // If we have pre-generated audio, play it instead of regenerating
      if (audioUrl) {
        setPreparingAudio(false);
        setAudioError(null);
        playAudio(byte.id, audioUrl);
        
        // Log play (skip in preview)
        if (!playLogged && currentPlayingId !== byte.id && !isPreview) {
          setPlayLogged(true);
          try {
            await base44.entities.Play.create({ 
              byte_id: byte.id, 
              user_id: currentUser?.email || null 
            });
            await base44.entities.Byte.update(byte.id, { 
              plays_count: (byte.plays_count || 0) + 1 
            });
            if (currentUser?.email) {
              await base44.entities.PlaybackHistory.create({
                user_id: currentUser.email,
                byte_id: byte.id,
                played_at: new Date().toISOString(),
              });
            }
            queryClient.invalidateQueries({ queryKey: ['bytes'] });
            queryClient.invalidateQueries({ queryKey: ['playbackHistory'] });
          } catch (err) {
            // Ignore play logging errors
          }
        }
        return;
      }
      
      // Fallback to browser TTS if no audio URL
      if (ttsPlaying) {
        ttsPlayer.stop();
        setTtsPlaying(false);
        return;
      }
      
      if (!ttsPlayer.isSupported) {
        toast.error("Audio playback unavailable");
        return;
      }
      
      try {
        setTtsPlaying(true);
        await ttsPlayer.speak(byte.script_text, {
          voiceStyle: byte.voice_style || 'newsroom',
          rate: 1.0
        });
        setTtsPlaying(false);
      } catch (error) {
        console.error('TTS error:', error);
        setTtsPlaying(false);
        toast.error("Couldn't play audio");
      }
      
      // Log play (skip in preview)
      if (!playLogged && !isPreview) {
        setPlayLogged(true);
        try {
          await base44.entities.Play.create({ 
            byte_id: byte.id, 
            user_id: currentUser?.email || null 
          });
          await base44.entities.Byte.update(byte.id, { 
            plays_count: (byte.plays_count || 0) + 1 
          });
          if (currentUser?.email) {
            await base44.entities.PlaybackHistory.create({
              user_id: currentUser.email,
              byte_id: byte.id,
              played_at: new Date().toISOString(),
            });
          }
          queryClient.invalidateQueries({ queryKey: ['bytes'] });
          queryClient.invalidateQueries({ queryKey: ['playbackHistory'] });
        } catch (err) {
          // Ignore play logging errors
        }
      }
      return;
    }
    
    // Regular audio playback - toggle play/pause if same byte
    if (currentPlayingId === byte.id && isPlayingState) {
      const playbackUrl = byte.playback_url || byte.audio_url || byte.audio_file_url || 
                         byte.merged_audio_url || byte.temp_audio_url;
      if (playbackUrl) {
        playAudio(byte.id, playbackUrl);
      }
      return;
    }

    // Choose first available audio URL - prioritize finalized but fall back to original
    const playbackUrl = byte.playback_url || byte.audio_url || byte.audio_file_url || 
                       byte.merged_audio_url || byte.temp_audio_url;

    if (!playbackUrl) {
      console.error('❌ No audio URL available:', { byte_id: byte.id });
      setAudioError(true);
      return;
    }

    const sourceType = byte.playback_url ? 'playback_url' : 
                     byte.audio_url ? 'audio_url' :
                     byte.audio_file_url ? 'audio_file_url' :
                     byte.merged_audio_url ? 'merged_audio_url' : 'temp_audio_url';

    console.log('🎵 [play] Using audio:', sourceType, playbackUrl);

    // Play immediately - never block on processing state
    setPreparingAudio(false);
    setAudioError(null);
    playAudio(byte.id, playbackUrl);
    
    // Log play (skip in preview)
    if (!playLogged && currentPlayingId !== byte.id && !isPreview) {
      setPlayLogged(true);
      try {
        await base44.entities.Play.create({ 
          byte_id: byte.id, 
          user_id: currentUser?.email || null 
        });
        await base44.entities.Byte.update(byte.id, { 
          plays_count: (byte.plays_count || 0) + 1 
        });
        // Record playback history
        if (currentUser?.email) {
          await base44.entities.PlaybackHistory.create({
            user_id: currentUser.email,
            byte_id: byte.id,
            played_at: new Date().toISOString(),
          });
        }
        queryClient.invalidateQueries({ queryKey: ['bytes'] });
        queryClient.invalidateQueries({ queryKey: ['playbackHistory'] });
      } catch (err) {
        // Ignore play logging errors
      }
    }
  };

  const handleCardClick = () => {
    if (isPreview) return;
    
    // Guard: require valid byte.id
    if (!byte?.id) {
      console.error('❌ ByteCard: Missing byte.id, cannot navigate', { byte });
      toast.error('Missing Byte ID — cannot open');
      return;
    }
    
    // Route to PublicHandle with deep-link to this byte
    const handle = byte.ownerHandle || byte.channel_handle || byte.user_username || byte.handle || channel?.handle;
    if (handle) {
      const url = toPublicHandle(handle);
      if (url) {
        navigate(`${url}&byteId=${byte.id}`);
      } else {
        setShowExpandedPlayer(true);
      }
    } else {
      console.warn('⚠️ ByteCard: No handle found, opening expanded player', { byte });
      setShowExpandedPlayer(true);
    }
  };

  const handleDelete = async (e) => {
    e.stopPropagation();
    if (onDelete) {
      onDelete(byte.id);
    }
  };

  const recoverAudioMutation = useMutation({
    mutationFn: async () => {
      const response = await base44.functions.invoke('recoverAudio', { byteId: byte.id });
      return response.data;
    },
    onSuccess: (data) => {
      if (data.success) {
        queryClient.invalidateQueries({ queryKey: ['bytes'] });
        queryClient.invalidateQueries({ queryKey: ['byte', byte.id] });
        toast.success(data.message || 'Audio recovered successfully!');
      } else {
        toast.error(data.message || 'Unable to recover audio');
      }
    },
    onError: (error) => {
      toast.error('Recovery failed: ' + error.message);
    },
  });

  const handleRecoverAudio = (e) => {
    e.stopPropagation();
    recoverAudioMutation.mutate();
  };

// Component automatically syncs with global isPlayingState via context

  // Timeout safety: if still processing after 60 seconds, hide the label
  useEffect(() => {
    if (byte.audio_status === 'processing' && !byte.playback_url) {
      const timer = setTimeout(() => {
        setProcessingTimeout(true);
      }, 60000);
      return () => clearTimeout(timer);
    } else {
      setProcessingTimeout(false);
    }
  }, [byte.audio_status, byte.playback_url]);

  // Poll for status updates if recently published and still processing
  useEffect(() => {
    if (byte.audio_status === 'processing' && !byte.playback_url && !processingTimeout) {
      const startTime = Date.now();
      const pollInterval = setInterval(async () => {
        const elapsed = Date.now() - startTime;
        if (elapsed > 30000) {
          clearInterval(pollInterval);
          return;
        }
        
        try {
          const updated = await base44.entities.Byte.filter({ id: byte.id });
          if (updated[0] && (updated[0].audio_status !== 'processing' || updated[0].playback_url)) {
            queryClient.invalidateQueries({ queryKey: ['bytes'] });
            queryClient.invalidateQueries({ queryKey: ['byte', byte.id] });
            clearInterval(pollInterval);
          }
        } catch (err) {
          console.error('Polling error:', err);
        }
      }, 2000);

      return () => clearInterval(pollInterval);
    }
  }, [byte.id, byte.audio_status, byte.playback_url, processingTimeout, queryClient]);

  const primaryTag = byte.tags?.[0];

  const formatTime = (seconds) => {
    if (!seconds && seconds !== 0) return '--:--';
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  function bufferToWave(abuffer, len) {
    const numOfChan = abuffer.numberOfChannels;
    const length = len * numOfChan * 2 + 44;
    const buffer = new ArrayBuffer(length);
    const view = new DataView(buffer);
    const channels = [];
    let sample;
    let offset = 0;
    let pos = 0;

    const setUint16 = (data) => { view.setUint16(pos, data, true); pos += 2; };
    const setUint32 = (data) => { view.setUint32(pos, data, true); pos += 4; };

    setUint32(0x46464952);
    setUint32(length - 8);
    setUint32(0x45564157);
    setUint32(0x20746d66);
    setUint32(16);
    setUint16(1);
    setUint16(numOfChan);
    setUint32(abuffer.sampleRate);
    setUint32(abuffer.sampleRate * 2 * numOfChan);
    setUint16(numOfChan * 2);
    setUint16(16);
    setUint32(0x61746164);
    setUint32(length - pos - 4);

    for (let i = 0; i < abuffer.numberOfChannels; i++) {
      channels.push(abuffer.getChannelData(i));
    }

    while (pos < length) {
      for (let i = 0; i < numOfChan; i++) {
        sample = Math.max(-1, Math.min(1, channels[i][offset]));
        sample = (0.5 + sample < 0 ? sample * 32768 : sample * 32767) | 0;
        view.setInt16(pos, sample, true);
        pos += 2;
      }
      offset++;
    }

    return new Blob([buffer], { type: 'audio/wav' });
  }

  return (
    <>
      <AuthPrompt 
        isOpen={showAuthPrompt} 
        onClose={() => setShowAuthPrompt(false)}
        action={authAction}
      />
      <ExpandedBytePlayer
        byte={byte}
        isOpen={showExpandedPlayer}
        onClose={() => setShowExpandedPlayer(false)}
        currentUser={currentUser}
      />
      <motion.div
        key={`${byte.id}-${byte.cover_image_url || 'no-cover'}`}
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="bg-white p-5 cursor-pointer rounded-xl"
        onClick={handleCardClick}
      >
        {/* Header: Display Channel or User as Author */}
        <div className="flex items-center justify-between mb-5">
          {(byte.channel_handle || byte.channel_id || channel) ? (
              // Published as Channel - use denormalized fields or fetched channel
              <Link 
                to={toPublicHandle(byte.channel_handle || channel?.handle)}
                onClick={(e) => e.stopPropagation()}
                className="flex items-center gap-2.5 flex-1 min-w-0"
              >
                <div className="w-9 h-9 rounded-full overflow-hidden bg-gradient-to-br from-teal-400 to-teal-600 flex-shrink-0">
                  {resolveChannelAvatar(channel) || byte.channel_avatar_url ? (
                    <img src={resolveChannelAvatar(channel) || byte.channel_avatar_url} alt="" className="w-full h-full object-cover" />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center">
                      <Radio className="w-4 h-4 text-white" />
                    </div>
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-1.5">
                    <p className="text-sm font-semibold text-gray-700 truncate">{byte.channel_name || channel?.display_name}</p>
                    <BadgeCheck className="w-3.5 h-3.5 text-blue-600 flex-shrink-0" />
                  </div>
                  <p className="text-xs text-gray-500 truncate">@{byte.channel_handle || channel?.handle}</p>
                  <ByteTimestamp byte={byte} variant="compact" />
                </div>
              </Link>
            ) : (
              // Published as User
              <Link 
                to={toPublicHandle(byte.user_username || byte.handle)}
                onClick={(e) => e.stopPropagation()}
                className="flex items-center gap-2.5 flex-1 min-w-0"
              >
                <div className="w-9 h-9 rounded-full bg-gray-200 overflow-hidden flex-shrink-0">
                  {byte.user_avatar_url ? (
                    <img src={byte.user_avatar_url} alt="" className="w-full h-full object-cover" />
                  ) : (
                    <div className="w-full h-full bg-gradient-to-br from-[#2BB3BB] to-[#FF6B35]" />
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-1.5">
                    <p className="text-sm font-semibold text-gray-700 truncate">{byte.user_display_name || 'User'}</p>
                    {byte.is_ai_generated && (
                      <BadgeCheck className="w-3.5 h-3.5 text-blue-600 flex-shrink-0" />
                    )}
                  </div>
                  <p className="text-xs text-gray-500 truncate">@{byte.user_username || 'user'}</p>
                  <ByteTimestamp byte={byte} variant="compact" />
                </div>
              </Link>
            )}

          <DropdownMenu>
            <DropdownMenuTrigger onClick={(e) => e.stopPropagation()}>
              <MoreHorizontal className="w-5 h-5 text-gray-400" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {/* Share button - available for public bytes */}
              {byte.visibility === 'public' ? (
                <DropdownMenuItem
                  onClick={(e) => {
                    e.stopPropagation();
                    const fullUrl = publicByteUrl({
                      channel_handle: channel?.handle,
                      public_id: byte.public_id,
                      id: byte.id
                    });
                    navigator.clipboard.writeText(fullUrl);
                    toast.success('Link copied');
                  }}
                >
                  <svg className="w-4 h-4 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8.684 13.342C8.886 12.938 9 12.482 9 12c0-.482-.114-.938-.316-1.342m0 2.684a3 3 0 110-2.684m0 2.684l6.632 3.316m-6.632-6l6.632-3.316m0 0a3 3 0 105.367-2.684 3 3 0 00-5.367 2.684zm0 9.316a3 3 0 105.368 2.684 3 3 0 00-5.368-2.684z" />
                  </svg>
                  Share
                </DropdownMenuItem>
              ) : byte.visibility === 'private' ? (
                <DropdownMenuItem disabled>
                  <svg className="w-4 h-4 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
                  </svg>
                  Private – no public link
                </DropdownMenuItem>
              ) : null}

              {currentUser?.email === byte.user_id && (
                <>
                  {/* Show Restore Audio if audio is missing but byte has duration/waveform */}
                  {((byte.duration_seconds > 0 || byte.waveform_data) && (!byte.audio_url || byte.audio_url.trim() === '')) && (
                    <DropdownMenuItem 
                      onClick={handleRecoverAudio}
                      disabled={recoverAudioMutation.isPending}
                    >
                      {recoverAudioMutation.isPending ? (
                        <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                      ) : (
                        <svg className="w-4 h-4 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                        </svg>
                      )}
                      Restore original recording
                    </DropdownMenuItem>
                  )}
                  <DropdownMenuItem onClick={(e) => { e.stopPropagation(); setShowEditDialog(true); }}>
                    <Edit className="w-4 h-4 mr-2" />
                    Edit
                  </DropdownMenuItem>
                  <DropdownMenuItem 
                    onClick={(e) => { 
                      e.stopPropagation(); 
                      if (window.location.pathname.includes('Profile')) {
                        window.dispatchEvent(new CustomEvent('pinByte', { detail: byte.id }));
                      }
                    }}
                  >
                    <svg className="w-4 h-4 mr-2" fill="currentColor" viewBox="0 0 20 20">
                      <path d="M10 3a1 1 0 011 1v5h5a1 1 0 110 2h-5v5a1 1 0 11-2 0v-5H4a1 1 0 110-2h5V4a1 1 0 011-1z" transform="rotate(45 10 10)" />
                    </svg>
                    Pin to Profile
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onClick={(e) => {
                      e.stopPropagation();
                      const byteUrl = `${window.location.origin}${createPageUrl(`ByteDetail?id=${byte.id}`)}`;
                      navigator.clipboard.writeText(byteUrl);
                      toast.success('Link copied to clipboard');
                    }}
                  >
                    <svg className="w-4 h-4 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 5H6a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2v-1M8 5a2 2 0 012-2h4.586a1 1 0 01.707.293l4.414 4.414a1 1 0 01.293.707V19a2 2 0 01-2 2h-2M8 5a2 2 0 00-2 2v12a2 2 0 002 2h8a2 2 0 002-2v-1" />
                    </svg>
                    Copy Link
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={handleDelete} className="text-red-500">
                    <Trash2 className="w-4 h-4 mr-2" />
                    Delete
                  </DropdownMenuItem>
                  </>
                  )}
                  {/* Admin: Move to Channel */}
                  {(currentUser?.role === 'admin' || currentUser?.role === 'founder' || currentUser?.role === 'super_admin') && (
                   <>
                     <DropdownMenuItem onClick={(e) => { e.stopPropagation(); setShowReassignModal(true); }}>
                       <svg className="w-4 h-4 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                         <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7h12m0 0l-4-4m4 4l-4 4m0 6H4m0 0l4 4m-4-4l4-4" />
                       </svg>
                       Move to Channel
                     </DropdownMenuItem>
                     <DropdownMenuItem 
                       className="text-xs text-gray-500 font-mono cursor-default hover:bg-transparent"
                       onClick={(e) => e.stopPropagation()}
                     >
                       handle: {byte.handle || 'null'}
                     </DropdownMenuItem>
                     <DropdownMenuItem 
                       className="text-xs text-gray-500 font-mono cursor-default hover:bg-transparent"
                       onClick={(e) => e.stopPropagation()}
                     >
                       ch_handle: {byte.channel_handle || 'null'}
                     </DropdownMenuItem>
                     <DropdownMenuItem 
                       className="text-xs text-gray-500 font-mono cursor-default hover:bg-transparent"
                       onClick={(e) => e.stopPropagation()}
                     >
                       published_as: {byte.published_as || 'null'}
                     </DropdownMenuItem>
                     <DropdownMenuItem 
                       className="text-xs text-gray-500 font-mono cursor-default hover:bg-transparent"
                       onClick={(e) => e.stopPropagation()}
                     >
                       ownerType: {byte.ownerType || 'null'}
                     </DropdownMenuItem>
                     <DropdownMenuItem 
                       className="text-xs text-gray-500 font-mono cursor-default hover:bg-transparent"
                       onClick={(e) => e.stopPropagation()}
                     >
                       ownerHandle: {byte.ownerHandle || 'null'}
                     </DropdownMenuItem>
                   </>
                  )}
                  </DropdownMenuContent>
                  </DropdownMenu>
        </div>



        {/* AI Badges */}
        {byte.is_ai_generated && (
          <div className="flex flex-wrap gap-2 mb-4">
            <AIBadge />
            {isAIVoiceByte && (
              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-blue-50 border border-blue-200 rounded-full text-xs font-medium text-blue-700">
                <span>🎙️</span>
                <span>AI Voice (on-device)</span>
              </div>
            )}
            {!isAIVoiceByte && <VoiceBadge />}
          </div>
        )}

        {/* Audio Player Container - Premium Styling */}
        <motion.div
          whileHover={{ 
            boxShadow: '0 8px 24px rgba(0, 0, 0, 0.08)'
          }}
          transition={{ duration: 0.18, ease: "easeOut" }}
          className="bg-gradient-to-br from-gray-50 to-white rounded-2xl p-4"
          style={{ 
            boxShadow: '0 4px 16px rgba(0, 0, 0, 0.04)',
            transition: 'box-shadow 180ms ease'
          }}
        >
          {/* Horizontal Layout: Artwork + Audio Controls */}
          <div className="flex items-center gap-4">
        {/* Left: Artwork Thumbnail with Glow Ring - Primary Focal Element */}
        <div 
          className="flex-shrink-0 relative"
          onClick={(e) => e.stopPropagation()}
        >


          {/* Glow Ring (visible when playing) */}
          <AnimatePresence>
            {(currentPlayingId === byte.id && isPlayingState) || ttsPlaying ? (
              <motion.div
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ 
                  scale: [1.0, 1.06, 1.0],
                  opacity: [0.3, 0.4, 0.3]
                }}
                exit={{ opacity: 0, scale: 0.9 }}
                transition={{ 
                  duration: 1.6, 
                  repeat: Infinity, 
                  ease: "easeInOut" 
                }}
                className="absolute -inset-1 bg-[#2BB3BB] rounded-2xl blur-md pointer-events-none"
                style={{ zIndex: -1 }}
              />
            ) : null}
          </AnimatePresence>

          {/* Artwork Thumbnail */}
          <motion.div
            whileHover={{ scale: 1.03 }}
            transition={{ duration: 0.18, ease: "easeOut" }}
            className="w-14 h-14 md:w-16 md:h-16 rounded-2xl overflow-hidden bg-gradient-to-br from-[#2BB3BB] to-[#FF6B35] relative"
            style={{ 
              boxShadow: '0 6px 18px rgba(0, 0, 0, 0.10)',
              willChange: 'transform'
            }}
          >
            {byte.cover_image_url ? (
              <img 
                src={byte.cover_image_url} 
                alt="Cover art" 
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center">
                <span className="text-2xl opacity-80">🎙️</span>
              </div>
            )}
          </motion.div>
        </div>

        {/* Right: Audio Controls & Info */}
        <div className="flex-1 min-w-0 flex items-center gap-3">
          {/* Play/Pause Button */}
          <motion.button
            whileTap={{ scale: audioError ? 1 : 0.95 }}
            onClick={(e) => { e.stopPropagation(); if (!audioError) handlePlay(e); }}
            disabled={preparingAudio || audioError}
            className={`flex-shrink-0 w-12 h-12 rounded-full flex items-center justify-center shadow-md transition-all ${
              audioError
                ? 'bg-gray-300 cursor-not-allowed'
                : preparingAudio
                ? 'bg-[#2BB3BB] opacity-70'
                : (currentPlayingId === byte.id && isPlayingState) || ttsPlaying
                ? 'bg-[#2BB3BB]' 
                : 'bg-gradient-to-br from-[#2BB3BB] to-[#229A9A]'
            }`}
          >
            {preparingAudio ? (
              <Loader2 className="w-5 h-5 text-white animate-spin" />
            ) : audioError ? (
              <Play className="w-5 h-5 text-gray-500 ml-0.5" fill="currentColor" />
            ) : currentPlayingId === byte.id && isPlayingState || ttsPlaying ? (
              <Pause className="w-5 h-5 text-white" fill="white" />
            ) : (
              <Play className="w-5 h-5 text-white ml-0.5" fill="white" />
            )}
          </motion.button>

          {/* Waveform / Info */}
          <div className="flex-1 min-w-0">
            {/* Title & Creator */}
            <h3 className="text-sm font-semibold text-gray-900 leading-tight truncate">
              {byte.title || byte.caption_text?.substring(0, 40) || 'Untitled'}
            </h3>
            <p className="text-xs text-gray-600 truncate">
              {byte.published_as === 'channel' ? (byte.channel_name || 'Channel') : (byte.user_display_name || 'Unknown Creator')}
            </p>
            
            {/* Time Display - Show when this byte is playing */}
            {currentPlayingId === byte.id && (
              <div className="text-xs text-gray-500 mt-1 flex items-center gap-1">
                <span>{formatTime(currentTime)}</span>
                <span>/</span>
                <span>{formatTime(duration || byte.duration_seconds || 0)}</span>
              </div>
            )}
            
            {/* Generation Metadata (AI-generated bytes only) */}
            {byte.is_ai_generated && byte.generation_source && byte.generatedAt && (
              <p className="text-[10px] text-gray-500 mt-0.5">
                {byte.generation_source === 'auto-schedule' && 'Auto-Schedule'}
                {byte.generation_source === 'manual' && 'Manual'}
                {byte.generation_source === 'regenerate' && 'Regenerated'}
                {' • '}
                {formatChicagoTime(byte.generatedAt, 'datetime')}
              </p>
            )}

            {/* Hashtags */}
            {byte.hashtags && byte.hashtags.length > 0 && (
              <div className="flex flex-wrap gap-1.5 mt-2">
                {byte.hashtags.slice(0, window.innerWidth > 768 ? 5 : 3).map((tag, idx) => (
                  <button
                    key={idx}
                    onClick={(e) => {
                      e.stopPropagation();
                      const normalized = tag.toLowerCase().replace('#', '');
                      navigate(createPageUrl(`HashtagFeed?tag=${normalized}`));
                    }}
                    className="px-2 py-0.5 bg-purple-50 hover:bg-purple-100 border border-purple-200 rounded-full text-xs font-medium text-purple-700 transition-colors"
                  >
                    {tag}
                  </button>
                ))}
                {byte.hashtags.length > (window.innerWidth > 768 ? 5 : 3) && (
                  <span className="px-2 py-0.5 text-xs text-gray-500">
                    +{byte.hashtags.length - (window.innerWidth > 768 ? 5 : 3)}
                  </span>
                )}
              </div>
            )}

            {/* Only show error if audio is truly unavailable */}
            {audioError && (
              <p className="text-xs text-red-500 mt-1">Audio unavailable</p>
            )}

            {/* Loading Shimmer */}
            {preparingAudio && !audioError && (
              <motion.div 
                className="flex items-center gap-0.5 h-6 mt-1"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
              >
                {Array(12).fill(0).map((_, i) => (
                  <motion.div
                    key={i}
                    animate={{ 
                      opacity: [0.3, 0.6, 0.3],
                      height: ['30%', '50%', '30%'],
                    }}
                    transition={{ 
                      duration: 1.2,
                      repeat: Infinity,
                      delay: i * 0.08,
                    }}
                    className="flex-1 rounded-full bg-gradient-to-t from-gray-300 to-gray-400"
                    style={{ minHeight: '3px' }}
                  />
                ))}
              </motion.div>
            )}

            {/* Active Waveform when playing */}
            {(currentPlayingId === byte.id && isPlayingState || ttsPlaying) && !preparingAudio && !audioError && (
              <motion.div 
                className="flex items-center gap-0.5 h-6 mt-1"
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.95 }}
                transition={{ duration: 0.2 }}
              >
                {Array(12).fill(0).map((_, i) => (
                  <motion.div
                    key={i}
                    animate={{ 
                      height: ['20%', `${40 + Math.random() * 60}%`, '20%'],
                    }}
                    transition={{ 
                      duration: 0.6,
                      repeat: Infinity,
                      delay: i * 0.05,
                    }}
                    className="flex-1 rounded-full bg-gradient-to-t from-[#2BB3BB] to-[#F97316]"
                    style={{ minHeight: '3px' }}
                  />
                ))}
              </motion.div>
            )}
          </div>
        </div>
          </div>
        </motion.div>

        {/* Founder Debug Panel */}
        {isFounder && (
          <div className="px-4 pb-2">
            <button
              onClick={(e) => {
                e.stopPropagation();
                setShowDebug(!showDebug);
              }}
              className="text-xs text-gray-400 hover:text-gray-600 font-mono"
            >
              {showDebug ? '▼' : '▶'} Debug
            </button>
            {showDebug && (
              <div className="mt-2 p-2 bg-gray-50 border border-gray-200 rounded text-xs font-mono space-y-1">
                <div><span className="text-gray-500">status:</span> {byte.status}</div>
                <div><span className="text-gray-500">published_at:</span> {byte.publishedAt || 'null'}</div>
                <div><span className="text-gray-500">public_feed_id:</span> {byte.publishedFeedId || 'null'}</div>
              </div>
            )}
          </div>
        )}
      </motion.div>

      {/* Edit Dialog */}
      {showEditDialog && (
        <EditByteDialog
          byte={byte}
          open={showEditDialog}
          onClose={() => setShowEditDialog(false)}
        />
      )}

      {/* Reassign Channel Modal */}
      {showReassignModal && (
        <ReassignChannelModal
          byte={byte}
          isOpen={showReassignModal}
          onClose={() => setShowReassignModal(false)}
          currentUser={currentUser}
        />
      )}
      </>
      );
      }