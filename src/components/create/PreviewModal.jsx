import React, { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Smartphone, Grid3x3, Play, Pause, Heart, MessageCircle, Image as ImageIcon, ChevronDown, ChevronUp, SkipForward, SkipBack, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';

export default function PreviewModal({ isOpen, onClose, draftByte, currentUser, onPublish, isPublishing, visibility, setVisibility }) {
  const [viewMode, setViewMode] = useState('homepage'); // 'homepage' or 'channel'
  const [isLoading, setIsLoading] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [durationSec, setDurationSec] = useState(0);
  const [currentTimeSec, setCurrentTimeSec] = useState(0);
  const [progressPct, setProgressPct] = useState(0);
  const [isExpanded, setIsExpanded] = useState(false);
  const [waveformBars, setWaveformBars] = useState(Array(32).fill(0.3));
  
  const audioRef = useRef(new Audio());
  const animationFrameRef = useRef(null);

  // Generate random waveform on mount
  useEffect(() => {
    const bars = Array(32).fill(0).map(() => 0.2 + Math.random() * 0.8);
    setWaveformBars(bars);
  }, [draftByte?.id]);

  // Animate waveform when playing
  useEffect(() => {
    if (isPlaying && !isPaused) {
      const animate = () => {
        setWaveformBars(prev => prev.map(val => {
          const variation = (Math.random() - 0.5) * 0.3;
          return Math.max(0.2, Math.min(1, val + variation));
        }));
        animationFrameRef.current = requestAnimationFrame(animate);
      };
      animate();
    } else {
      cancelAnimationFrame(animationFrameRef.current);
    }
    return () => cancelAnimationFrame(animationFrameRef.current);
  }, [isPlaying, isPaused]);

  // Audio event handlers
  useEffect(() => {
    const audio = audioRef.current;
    
    const handleLoadedMetadata = () => {
      setDurationSec(audio.duration);
      setIsLoading(false);
    };

    const handleTimeUpdate = () => {
      setCurrentTimeSec(audio.currentTime);
      setProgressPct((audio.currentTime / audio.duration) * 100);
    };

    const handleEnded = () => {
      setIsPlaying(false);
      setIsPaused(true);
      setCurrentTimeSec(0);
      setProgressPct(0);
    };

    const handleCanPlay = () => {
      setIsLoading(false);
    };

    audio.addEventListener('loadedmetadata', handleLoadedMetadata);
    audio.addEventListener('timeupdate', handleTimeUpdate);
    audio.addEventListener('ended', handleEnded);
    audio.addEventListener('canplay', handleCanPlay);

    return () => {
      audio.removeEventListener('loadedmetadata', handleLoadedMetadata);
      audio.removeEventListener('timeupdate', handleTimeUpdate);
      audio.removeEventListener('ended', handleEnded);
      audio.removeEventListener('canplay', handleCanPlay);
    };
  }, []);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      audioRef.current.pause();
      audioRef.current.src = '';
    };
  }, []);

  if (!isOpen || !draftByte) return null;

  const handlePlay = async () => {
    const audio = audioRef.current;

    if (isPlaying) {
      // Pause
      audio.pause();
      setIsPlaying(false);
      setIsPaused(true);
    } else if (isPaused) {
      // Resume
      setIsLoading(true);
      try {
        await audio.play();
        setIsPlaying(true);
        setIsPaused(false);
        setIsLoading(false);
      } catch (err) {
        setIsLoading(false);
      }
    } else {
      // Start from beginning
      setIsLoading(true);
      audio.src = draftByte.audio_file_url;
      try {
        await audio.play();
        setIsPlaying(true);
        setIsPaused(false);
      } catch (err) {
        setIsLoading(false);
      }
    }
  };

  const handleSeek = (percent) => {
    const audio = audioRef.current;
    if (audio.duration) {
      audio.currentTime = (percent / 100) * audio.duration;
      setProgressPct(percent);
    }
  };

  const handleSkip = (seconds) => {
    const audio = audioRef.current;
    if (audio.duration) {
      audio.currentTime = Math.max(0, Math.min(audio.duration, audio.currentTime + seconds));
    }
  };

  const formatTime = (seconds) => {
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="fixed inset-0 z-[200] flex items-center justify-center bg-black/70 backdrop-blur-sm"
        onClick={onClose}
      >
        <motion.div
          initial={{ scale: 0.9, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          exit={{ scale: 0.9, opacity: 0 }}
          transition={{ type: 'spring', damping: 25, stiffness: 300 }}
          onClick={(e) => e.stopPropagation()}
          className="w-full max-w-md mx-4 bg-white rounded-2xl shadow-2xl overflow-hidden max-h-[90vh] flex flex-col"
        >
          {/* Header */}
          <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100">
            <div>
              <h2 className="text-lg font-semibold text-gray-900">Live Preview</h2>
              <p className="text-xs text-gray-500">How your Byte will appear</p>
            </div>
            <button
              onClick={onClose}
              className="p-2 hover:bg-gray-100 rounded-full transition-colors"
            >
              <X className="w-5 h-5 text-gray-600" />
            </button>
          </div>

          {/* View Mode Toggle */}
          <div className="px-6 py-3 bg-gray-50 border-b border-gray-100" onClick={(e) => e.stopPropagation()}>
            <div className="flex gap-2">
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  setViewMode('homepage');
                }}
                className={`flex-1 flex items-center justify-center gap-2 px-4 py-2 rounded-lg text-xs font-medium transition-all ${
                  viewMode === 'homepage'
                    ? 'bg-[#2FB6B2] text-white shadow-sm'
                    : 'bg-white text-gray-700 hover:bg-gray-100'
                }`}
              >
                <Smartphone className="w-3 h-3" />
                Homepage View
              </button>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  setViewMode('channel');
                }}
                className={`flex-1 flex items-center justify-center gap-2 px-4 py-2 rounded-lg text-xs font-medium transition-all ${
                  viewMode === 'channel'
                    ? 'bg-[#2FB6B2] text-white shadow-sm'
                    : 'bg-white text-gray-700 hover:bg-gray-100'
                }`}
              >
                <Grid3x3 className="w-3 h-3" />
                Channel Feed
              </button>
            </div>
          </div>

          {/* Preview Content */}
          <div className="flex-1 overflow-y-auto bg-gray-50">
            {viewMode === 'homepage' ? (
              /* Homepage View */
              <div className="bg-white">
                {/* Cover Art Hero */}
                <motion.div 
                  animate={{ 
                    scale: isPlaying ? 1.02 : 1,
                    boxShadow: isPlaying 
                      ? '0 20px 40px rgba(47, 182, 178, 0.3)' 
                      : '0 0 0 rgba(0, 0, 0, 0)'
                  }}
                  transition={{ duration: 0.4, ease: 'easeOut' }}
                  className="relative w-full aspect-square bg-gradient-to-br from-gray-100 to-gray-200"
                >
                  {draftByte.cover_image_url ? (
                    <>
                      <img 
                        src={draftByte.cover_image_url} 
                        alt="Cover" 
                        className="w-full h-full object-cover"
                      />
                      {/* Gradient Overlay */}
                      <div className="absolute inset-0 bg-gradient-to-t from-black/40 via-transparent to-transparent" />
                    </>
                  ) : (
                    <div className="absolute inset-0 flex flex-col items-center justify-center text-gray-400">
                      <ImageIcon className="w-16 h-16 mb-2" />
                      <p className="text-sm font-medium">No cover art</p>
                    </div>
                  )}
                  
                  {/* Play/Pause Button Overlay */}
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      handlePlay();
                    }}
                    disabled={isLoading}
                    className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-20 h-20 bg-white/95 backdrop-blur-sm rounded-full flex items-center justify-center shadow-2xl hover:scale-105 transition-transform disabled:opacity-70"
                    aria-label={isPlaying ? 'Pause' : 'Play'}
                  >
                    {isLoading ? (
                      <Loader2 className="w-10 h-10 text-[#2FB6B2] animate-spin" />
                    ) : isPlaying ? (
                      <Pause className="w-10 h-10 text-[#2FB6B2]" fill="#2FB6B2" />
                    ) : (
                      <Play className="w-10 h-10 text-[#2FB6B2] ml-1" fill="#2FB6B2" />
                    )}
                  </button>

                  {/* Waveform Overlay */}
                  <div className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black/60 to-transparent backdrop-blur-sm p-4">
                    {/* Waveform Visualization */}
                    <div className="flex items-center justify-center gap-0.5 h-12 mb-2">
                      {waveformBars.map((height, i) => {
                        const progress = (i / waveformBars.length) * 100;
                        const isActive = progress <= progressPct;
                        return (
                          <motion.div
                            key={i}
                            animate={{ 
                              height: isLoading ? '40%' : `${height * 100}%`,
                              opacity: isLoading ? 0.3 : 1
                            }}
                            transition={{ duration: 0.15 }}
                            className="flex-1 rounded-full transition-colors"
                            style={{
                              background: isActive 
                                ? 'linear-gradient(to top, #2FB6B2, #F97316)'
                                : 'rgba(255, 255, 255, 0.3)',
                              minHeight: '4px'
                            }}
                          />
                        );
                      })}
                    </div>

                    {/* Progress Bar (Interactive) */}
                    <div 
                      className="relative h-1 bg-white/20 rounded-full cursor-pointer mb-2"
                      onClick={(e) => {
                        e.stopPropagation();
                        const rect = e.currentTarget.getBoundingClientRect();
                        const x = e.clientX - rect.left;
                        const percent = (x / rect.width) * 100;
                        handleSeek(Math.max(0, Math.min(100, percent)));
                      }}
                    >
                      <div 
                        className="absolute inset-y-0 left-0 bg-gradient-to-r from-[#2FB6B2] to-[#F97316] rounded-full transition-all"
                        style={{ width: `${progressPct}%` }}
                      />
                    </div>

                    {/* Time Display */}
                    <div className="flex items-center justify-between text-xs text-white/90 font-medium">
                      <span>{formatTime(currentTimeSec)}</span>
                      <span>{formatTime(durationSec)}</span>
                    </div>
                  </div>
                </motion.div>

                {/* Expandable Player Controls */}
                {(isPlaying || isPaused) && !isExpanded && (
                  <motion.button
                    initial={{ opacity: 0, y: -10 }}
                    animate={{ opacity: 1, y: 0 }}
                    onClick={(e) => {
                      e.stopPropagation();
                      setIsExpanded(true);
                    }}
                    className="w-full py-3 bg-gradient-to-r from-[#2FB6B2]/10 to-[#F97316]/10 flex items-center justify-center gap-2 text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors"
                  >
                    <ChevronDown className="w-4 h-4" />
                    Expand Player
                  </motion.button>
                )}

                {/* Content Below */}
                <div className="p-4 space-y-4">
                  {/* Expanded Player Sheet */}
                  <AnimatePresence>
                    {isExpanded && (
                      <motion.div
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        exit={{ opacity: 0, height: 0 }}
                        className="bg-gradient-to-br from-gray-50 to-white rounded-2xl p-6 space-y-6 border border-gray-200 shadow-lg"
                      >
                        {/* Collapse Button */}
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            setIsExpanded(false);
                          }}
                          className="w-full flex items-center justify-center gap-2 text-sm font-medium text-gray-600 hover:text-gray-900"
                        >
                          <ChevronUp className="w-4 h-4" />
                          Collapse Player
                        </button>

                        {/* Large Waveform */}
                        <div className="space-y-3">
                          <div className="flex items-center justify-center gap-1 h-24">
                            {waveformBars.map((height, i) => {
                              const progress = (i / waveformBars.length) * 100;
                              const isActive = progress <= progressPct;
                              return (
                                <motion.div
                                  key={i}
                                  animate={{ height: `${height * 100}%` }}
                                  transition={{ duration: 0.15 }}
                                  className="flex-1 rounded-full cursor-pointer"
                                  style={{
                                    background: isActive 
                                      ? 'linear-gradient(to top, #2FB6B2, #F97316)'
                                      : '#E5E7EB',
                                    minHeight: '6px'
                                  }}
                                  onClick={() => {
                                    const percent = (i / waveformBars.length) * 100;
                                    handleSeek(percent);
                                  }}
                                />
                              );
                            })}
                          </div>

                          {/* Time Display */}
                          <div className="flex items-center justify-between text-sm text-gray-600 font-medium">
                            <span>{formatTime(currentTimeSec)}</span>
                            <span>{formatTime(durationSec)}</span>
                          </div>
                        </div>

                        {/* Playback Controls */}
                        <div className="flex items-center justify-center gap-4">
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              handleSkip(-15);
                            }}
                            className="w-12 h-12 rounded-full flex items-center justify-center hover:bg-gray-200 transition-colors"
                            aria-label="Skip back 15 seconds"
                          >
                            <SkipBack className="w-5 h-5 text-gray-700" />
                          </button>

                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              handlePlay();
                            }}
                            disabled={isLoading}
                            className="w-16 h-16 bg-gradient-to-br from-[#2FB6B2] to-[#229A9A] rounded-full flex items-center justify-center shadow-lg hover:shadow-xl transition-all disabled:opacity-70"
                            aria-label={isPlaying ? 'Pause' : 'Play'}
                          >
                            {isLoading ? (
                              <Loader2 className="w-8 h-8 text-white animate-spin" />
                            ) : isPlaying ? (
                              <Pause className="w-8 h-8 text-white" fill="white" />
                            ) : (
                              <Play className="w-8 h-8 text-white ml-1" fill="white" />
                            )}
                          </button>

                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              handleSkip(15);
                            }}
                            className="w-12 h-12 rounded-full flex items-center justify-center hover:bg-gray-200 transition-colors"
                            aria-label="Skip forward 15 seconds"
                          >
                            <SkipForward className="w-5 h-5 text-gray-700" />
                          </button>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>

                  {/* User Info */}
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-full bg-gray-200 overflow-hidden">
                      {draftByte.user_avatar_url ? (
                        <img src={draftByte.user_avatar_url} alt="" className="w-full h-full object-cover" />
                      ) : (
                        <div className="w-full h-full bg-gradient-to-br from-[#2BB3BB] to-[#FF6B35]" />
                      )}
                    </div>
                    <div>
                      <p className="font-semibold text-gray-900">{draftByte.user_display_name}</p>
                      <p className="text-sm text-gray-500">@{draftByte.user_username}</p>
                    </div>
                  </div>

                  {/* Caption */}
                  {draftByte.caption_text && (
                    <p className="text-gray-800 whitespace-pre-wrap">{draftByte.caption_text}</p>
                  )}

                  {/* Tags */}
                  {draftByte.tags && draftByte.tags.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {draftByte.tags.map((tag, i) => (
                        <span key={i} className="px-3 py-1 bg-gray-100 rounded-full text-sm text-[#2BB3BB] font-medium">
                          #{tag}
                        </span>
                      ))}
                    </div>
                  )}

                  {/* Stats */}
                  <div className="flex items-center justify-around pt-3 border-t border-gray-100">
                    <div className="flex items-center gap-2 text-gray-400">
                      <Heart className="w-5 h-5" />
                      <span className="text-sm">0</span>
                    </div>
                    <div className="flex items-center gap-2 text-gray-400">
                      <MessageCircle className="w-5 h-5" />
                      <span className="text-sm">0</span>
                    </div>
                  </div>

                  {/* Preview Badge */}
                  <div className="pt-3 text-center border-t border-gray-100">
                    <span className="text-xs text-gray-400 italic">✨ Live Preview</span>
                  </div>
                </div>
              </div>
            ) : (
              /* Channel Feed View */
              <div className="bg-white">
                <div className="p-4 border-b border-gray-100">
                  <div className="flex gap-3">
                    {/* Cover Thumbnail */}
                    <motion.div 
                      animate={{ 
                        scale: isPlaying ? 1.05 : 1,
                        boxShadow: isPlaying 
                          ? '0 8px 16px rgba(47, 182, 178, 0.3)' 
                          : '0 0 0 rgba(0, 0, 0, 0)'
                      }}
                      transition={{ duration: 0.4, ease: 'easeOut' }}
                      className="relative w-24 h-24 rounded-lg overflow-hidden bg-gradient-to-br from-gray-100 to-gray-200 flex-shrink-0"
                    >
                      {draftByte.cover_image_url ? (
                        <>
                          <img 
                            src={draftByte.cover_image_url} 
                            alt="Cover" 
                            className="w-full h-full object-cover"
                          />
                          {/* Play Button on Thumbnail */}
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              handlePlay();
                            }}
                            disabled={isLoading}
                            className="absolute inset-0 flex items-center justify-center bg-black/20 hover:bg-black/30 transition-colors"
                            aria-label={isPlaying ? 'Pause' : 'Play'}
                          >
                            {isLoading ? (
                              <Loader2 className="w-8 h-8 text-white animate-spin" />
                            ) : isPlaying ? (
                              <Pause className="w-8 h-8 text-white" fill="white" />
                            ) : (
                              <Play className="w-8 h-8 text-white ml-0.5" fill="white" />
                            )}
                          </button>
                        </>
                      ) : (
                        <div className="flex items-center justify-center">
                          <ImageIcon className="w-8 h-8 text-gray-400" />
                        </div>
                      )}
                    </motion.div>

                    {/* Content */}
                    <div className="flex-1 min-w-0">
                      {/* User */}
                      <div className="flex items-center gap-2 mb-2">
                        <div className="w-6 h-6 rounded-full bg-gray-200 overflow-hidden">
                          {draftByte.user_avatar_url ? (
                            <img src={draftByte.user_avatar_url} alt="" className="w-full h-full object-cover" />
                          ) : (
                            <div className="w-full h-full bg-gradient-to-br from-[#2BB3BB] to-[#FF6B35]" />
                          )}
                        </div>
                        <p className="text-sm font-semibold text-gray-900 truncate">{draftByte.user_display_name}</p>
                      </div>

                      {/* Caption */}
                      {draftByte.caption_text && (
                        <p className="text-sm text-gray-700 line-clamp-2 mb-2">{draftByte.caption_text}</p>
                      )}

                      {/* Tags */}
                      {draftByte.tags && draftByte.tags.length > 0 && (
                        <div className="flex flex-wrap gap-1">
                          {draftByte.tags.slice(0, 2).map((tag, i) => (
                            <span key={i} className="px-2 py-0.5 bg-gray-100 rounded-full text-xs text-[#2BB3BB] font-medium">
                              #{tag}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Compact Waveform Progress */}
                  {(isPlaying || isPaused) && (
                    <motion.div
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      className="mt-3 space-y-2"
                    >
                      <div className="flex items-center gap-1 h-8">
                        {waveformBars.slice(0, 24).map((height, i) => {
                          const progress = (i / 24) * 100;
                          const isActive = progress <= progressPct;
                          return (
                            <motion.div
                              key={i}
                              animate={{ height: `${height * 100}%` }}
                              transition={{ duration: 0.15 }}
                              className="flex-1 rounded-full"
                              style={{
                                background: isActive 
                                  ? 'linear-gradient(to top, #2FB6B2, #F97316)'
                                  : '#E5E7EB',
                                minHeight: '3px'
                              }}
                            />
                          );
                        })}
                      </div>
                      <div className="flex items-center justify-between text-xs text-gray-500">
                        <span>{formatTime(currentTimeSec)}</span>
                        <span>{formatTime(durationSec)}</span>
                      </div>
                    </motion.div>
                  )}

                  {/* Preview Badge */}
                  <div className="pt-3 text-center border-t border-gray-100 mt-3">
                    <span className="text-xs text-gray-400 italic">✨ Live Preview</span>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Footer */}
          <div className="px-6 py-4 bg-gray-50 border-t border-gray-100 space-y-3" onClick={(e) => e.stopPropagation()}>
            {/* Visibility Selector */}
            <div className="flex gap-2">
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  setVisibility('public');
                }}
                className={`flex-1 px-4 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                  visibility === 'public'
                    ? 'bg-[#2FB6B2] text-white'
                    : 'bg-white text-gray-700 border border-gray-200 hover:bg-gray-50'
                }`}
              >
                🌍 Public
              </button>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  setVisibility('private');
                }}
                className={`flex-1 px-4 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                  visibility === 'private'
                    ? 'bg-[#2FB6B2] text-white'
                    : 'bg-white text-gray-700 border border-gray-200 hover:bg-gray-50'
                }`}
              >
                🔒 Private
              </button>
            </div>

            <Button
              onClick={(e) => {
                e.stopPropagation();
                onPublish();
              }}
              disabled={isPublishing || !draftByte?.cover_image_url}
              className="w-full h-12 bg-gradient-to-r from-[#F97316] to-[#E85A28] hover:from-[#E85A28] hover:to-[#D84A20] text-white font-semibold rounded-xl shadow-lg disabled:opacity-40"
            >
              {isPublishing ? 'Publishing...' : 'Publish Now'}
            </Button>
            <p className="text-xs text-center text-gray-500">
              Set visibility and publish when ready.
            </p>
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}