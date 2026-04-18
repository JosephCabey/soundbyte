import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Play, Pause, Heart, MessageCircle, MoreHorizontal, SkipBack, SkipForward, Edit, Trash2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { createPageUrl } from '../../utils';
import { base44 } from '@/api/base44Client';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useAudioPlayer } from '../../Layout';
import { ttsPlayer } from '../tts/TTSPlayer';
import EditByteDialog from './EditByteDialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

export default function ExpandedBytePlayer({ byte, isOpen, onClose, currentUser }) {
  const queryClient = useQueryClient();
  const { 
    playAudio, 
    pauseAudio, 
    seekAudio,
    currentPlayingId, 
    isPlayingState,
    currentTime: globalCurrentTime,
    duration: globalDuration,
    audioRef 
  } = useAudioPlayer();
  const [progress, setProgress] = useState(0);
  const [ttsPlaying, setTtsPlaying] = useState(false);
  const [showEditDialog, setShowEditDialog] = useState(false);

  const isAIVoiceByte = byte?.type === 'ai_voice' && byte?.script_text;

  const { data: userLike } = useQuery({
    queryKey: ['like', byte?.id, currentUser?.email],
    queryFn: () => base44.entities.Like.filter({ byte_id: byte.id, user_id: currentUser.email }),
    enabled: !!currentUser?.email && !!byte?.id,
  });

  const { data: relatedBytes } = useQuery({
    queryKey: ['relatedBytes', byte?.id],
    queryFn: async () => {
      if (!byte?.tags || byte.tags.length === 0) return [];
      const allBytes = await base44.entities.Byte.filter({ 
        status: 'published', 
        visibility: 'public' 
      }, '-created_date', 50);
      return allBytes
        .filter(b => !b.deleted_at && b.id !== byte.id)
        .filter(b => b.tags?.some(tag => byte.tags.includes(tag)))
        .slice(0, 5);
    },
    enabled: !!byte?.id,
  });

  const hasLiked = userLike && userLike.length > 0;

  const likeMutation = useMutation({
    mutationFn: async () => {
      if (hasLiked) {
        await base44.entities.Like.delete(userLike[0].id);
        await base44.entities.Byte.update(byte.id, { likes_count: Math.max(0, (byte.likes_count || 0) - 1) });
      } else {
        await base44.entities.Like.create({ byte_id: byte.id, user_id: currentUser.email });
        await base44.entities.Byte.update(byte.id, { likes_count: (byte.likes_count || 0) + 1 });
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['like', byte.id] });
      queryClient.invalidateQueries({ queryKey: ['bytes'] });
    },
  });

  const handleLike = () => {
    if (!currentUser) return;
    likeMutation.mutate();
  };

  const deleteMutation = useMutation({
    mutationFn: (byteId) => base44.entities.Byte.delete(byteId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['bytes'] });
      queryClient.invalidateQueries({ queryKey: ['userBytes'] });
      onClose();
    },
  });

  const handleDelete = () => {
    if (confirm('Delete this byte?')) {
      deleteMutation.mutate(byte.id);
    }
  };

  const handlePlayPause = async () => {
    const audioUrl = byte.audio_url || byte.playback_url || byte.audio_file_url || 
                    byte.merged_audio_url || byte.temp_audio_url;

    if (currentPlayingId === byte.id) {
      if (isPlayingState) {
        pauseAudio();
      } else {
        playAudio(byte.id, audioUrl);
      }
    } else if (audioUrl) {
      playAudio(byte.id, audioUrl);
    }
  };

  const handleSeek = (e) => {
    if (!audioRef?.current || isAIVoiceByte) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const percent = x / rect.width;
    seekAudio(percent * (globalDuration || audioRef.current.duration));
  };

  const formatTime = (seconds) => {
    if (!seconds && seconds !== 0) return '--:--';
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  // Auto-play when modal opens
  useEffect(() => {
    if (isOpen && byte?.id) {
      const audioUrl = byte.audio_url || byte.playback_url || byte.audio_file_url || 
                      byte.merged_audio_url || byte.temp_audio_url;
      if (audioUrl && currentPlayingId !== byte.id) {
        playAudio(byte.id, audioUrl);
      }
    }
  }, [isOpen, byte?.id]);

  // Sync with global state
  useEffect(() => {
    if (currentPlayingId === byte?.id && !isAIVoiceByte) {
      setProgress((globalCurrentTime / (globalDuration || 1)) * 100 || 0);
    }
  }, [globalCurrentTime, globalDuration, currentPlayingId, byte?.id, isAIVoiceByte]);

  if (!byte) return null;

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[150]"
          />

          {/* Player Sheet */}
          <motion.div
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            transition={{ type: 'spring', damping: 30, stiffness: 300 }}
            className="fixed inset-x-0 bottom-0 top-20 bg-gradient-to-b from-gray-50 to-white rounded-t-3xl shadow-2xl z-[151] overflow-hidden"
          >
            <div className="h-full overflow-y-auto pb-safe">
              {/* Header */}
              <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100">
                <button onClick={onClose} className="p-2 -ml-2 hover:bg-gray-100 rounded-full transition-colors">
                  <X className="w-6 h-6 text-gray-700" />
                </button>
                <p className="text-sm font-medium text-gray-500">Now Playing</p>
                {currentUser?.email === byte.user_id ? (
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <button className="p-2 -mr-2 hover:bg-gray-100 rounded-full transition-colors">
                        <MoreHorizontal className="w-6 h-6 text-gray-700" />
                      </button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="z-[200]">
                      <DropdownMenuItem onClick={() => setShowEditDialog(true)}>
                        <Edit className="w-4 h-4 mr-2" />
                        Edit
                      </DropdownMenuItem>
                      <DropdownMenuItem onClick={handleDelete} className="text-red-500">
                        <Trash2 className="w-4 h-4 mr-2" />
                        Delete
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                ) : (
                  <button className="p-2 -mr-2 hover:bg-gray-100 rounded-full transition-colors opacity-0 pointer-events-none">
                    <MoreHorizontal className="w-6 h-6 text-gray-700" />
                  </button>
                )}
              </div>

              <div className="px-6 pt-6 pb-6">
                {/* Artwork Container - Fixed Size */}
                <motion.div
                  initial={{ scale: 0.9, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={{ delay: 0.1 }}
                  className="w-full max-w-[280px] md:max-w-[320px] mx-auto mb-6"
                  style={{ aspectRatio: '1 / 1' }}
                >
                  <div className="w-full h-full rounded-3xl overflow-hidden shadow-2xl bg-gradient-to-br from-gray-100 to-gray-200">
                    {byte.cover_image_url ? (
                      <img 
                        src={byte.cover_image_url} 
                        alt={byte.title || 'Cover art'} 
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center">
                        <motion.div
                          animate={{ opacity: [0.6, 0.8, 0.6] }}
                          transition={{ duration: 2, repeat: Infinity }}
                          className="w-14 h-14 text-gray-400"
                        >
                          🎙️
                        </motion.div>
                      </div>
                    )}
                  </div>
                </motion.div>

                {/* Title & Creator */}
                <div className="mb-5 text-center">
                  <h2 className="text-xl font-bold text-gray-900 mb-1 leading-tight px-4">
                    {byte.title || byte.caption_text?.substring(0, 50) || 'Untitled'}
                  </h2>
                  <Link 
                    to={createPageUrl(`Profile?userId=${byte.user_id}`)}
                    className="text-sm text-gray-600 hover:text-gray-900 transition-colors"
                  >
                    {byte.user_display_name || 'Unknown Creator'}
                  </Link>
                </div>

                {/* Waveform / Progress Bar */}
                <div className="mb-5">
                  <div 
                    className="relative h-10 bg-gradient-to-b from-gray-50 to-gray-100 rounded-lg cursor-pointer mb-3 flex items-center px-2"
                    onClick={handleSeek}
                  >
                    {(isPlayingState || ttsPlaying) ? (
                      <motion.div 
                        className="flex items-center gap-0.5 h-8 w-full"
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                      >
                        {Array(24).fill(0).map((_, i) => (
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
                            className="flex-1 rounded-full bg-gradient-to-t from-[#2FB6B2] to-[#F97316]"
                            style={{ minHeight: '3px' }}
                          />
                        ))}
                      </motion.div>
                    ) : (
                      <motion.div 
                        className="absolute inset-y-0 left-2 right-2 flex items-center"
                        style={{ width: `${progress}%` }}
                      >
                        <div className="h-full w-full bg-gradient-to-r from-[#2FB6B2]/80 to-[#F97316]/80 rounded-lg" />
                      </motion.div>
                    )}
                  </div>
                  <div className="flex items-center justify-between text-sm text-gray-500">
                    <span>{formatTime(globalCurrentTime)}</span>
                    <span>{formatTime(globalDuration || byte.duration_seconds || 0)}</span>
                  </div>
                </div>

                {/* Playback Controls */}
                <div className="flex items-center justify-center gap-8 mb-6">
                  <button className="p-2 hover:bg-gray-100 rounded-full transition-colors opacity-50">
                    <SkipBack className="w-5 h-5 text-gray-700" />
                  </button>

                  <motion.button
                    whileTap={{ scale: 0.95 }}
                    onClick={handlePlayPause}
                    className="w-16 h-16 bg-gradient-to-br from-[#2FB6B2] to-[#229A9A] rounded-full flex items-center justify-center shadow-xl hover:shadow-2xl transition-shadow"
                  >
                    {(isPlayingState || ttsPlaying) ? (
                      <Pause className="w-8 h-8 text-white" fill="white" />
                    ) : (
                      <Play className="w-8 h-8 text-white ml-1" fill="white" />
                    )}
                  </motion.button>

                  <button className="p-2 hover:bg-gray-100 rounded-full transition-colors opacity-50">
                    <SkipForward className="w-5 h-5 text-gray-700" />
                  </button>
                </div>

                {/* Actions */}
                <div className="flex items-center justify-around pt-6 border-t border-gray-100">
                  <button 
                    onClick={handleLike}
                    className={`flex items-center gap-2 transition-colors ${
                      hasLiked ? 'text-red-500' : 'text-gray-500'
                    }`}
                  >
                    <Heart className={`w-6 h-6 ${hasLiked ? 'fill-current' : ''}`} />
                    <span className="text-sm font-medium">{byte.likes_count || 0}</span>
                  </button>

                  <Link 
                    to={createPageUrl(`ByteDetail?id=${byte.id}`)}
                    className="flex items-center gap-2 text-gray-500 hover:text-gray-700 transition-colors"
                  >
                    <MessageCircle className="w-6 h-6" />
                    <span className="text-sm font-medium">{byte.comments_count || 0}</span>
                  </Link>
                </div>

                {/* Caption */}
                {byte.caption_text && (
                  <div className="mt-6 pt-6 border-t border-gray-100">
                    <p className="text-gray-700 leading-relaxed whitespace-pre-wrap">
                      {byte.caption_text}
                    </p>
                  </div>
                )}

                {/* Related Bytes */}
                {relatedBytes && relatedBytes.length > 0 && (
                  <div className="mt-6 pt-6 border-t border-gray-100">
                    <h3 className="text-lg font-semibold text-gray-900 mb-4">Related Bytes</h3>
                    <div className="space-y-3">
                      {relatedBytes.map((relatedByte) => (
                        <div
                          key={relatedByte.id}
                          onClick={() => {
                            onClose();
                            setTimeout(() => {
                              window.dispatchEvent(new CustomEvent('openBytePlayer', { detail: relatedByte }));
                            }, 300);
                          }}
                          className="flex gap-3 p-3 bg-gray-50 rounded-xl hover:bg-gray-100 transition-colors cursor-pointer"
                        >
                          <div className="w-14 h-14 rounded-lg bg-gradient-to-br from-gray-200 to-gray-300 flex-shrink-0 overflow-hidden">
                            {relatedByte.cover_image_url ? (
                              <img src={relatedByte.cover_image_url} alt="" className="w-full h-full object-cover" />
                            ) : (
                              <div className="w-full h-full flex items-center justify-center text-2xl">🎙️</div>
                            )}
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="font-medium text-gray-900 text-sm truncate">
                              {relatedByte.title || relatedByte.caption_text?.substring(0, 40) || 'Untitled'}
                            </p>
                            <p className="text-xs text-gray-500 truncate">{relatedByte.user_display_name}</p>
                            {relatedByte.tags && relatedByte.tags.length > 0 && (
                              <div className="flex gap-1 mt-1">
                                {relatedByte.tags.slice(0, 2).map((tag, i) => (
                                  <span key={i} className="text-xs px-2 py-0.5 bg-gray-200 rounded-full text-gray-600">
                                    #{tag}
                                  </span>
                                ))}
                              </div>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </motion.div>

          {/* Edit Dialog */}
          {showEditDialog && (
            <EditByteDialog
              byte={byte}
              open={showEditDialog}
              onClose={() => setShowEditDialog(false)}
            />
          )}
        </>
      )}
    </AnimatePresence>
  );
}