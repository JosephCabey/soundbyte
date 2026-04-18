import React, { useRef, useEffect, useState } from 'react';
import { base44 } from '@/api/base44Client';
import { toast } from 'sonner';
import { Play, Pause, Loader2, RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/button';

/**
 * GeneratedAudioPlayer - Unified audio player for Byte generation
 * Only renders when audioUrl exists
 * Includes retry logic via generateGoogleTtsAudioUrl
 */
export default function GeneratedAudioPlayer({ 
  byte, 
  scriptText,
  voiceId,
  onAudioUrlUpdate 
}) {
  const audioRef = useRef(new Audio());
  const [isPlaying, setIsPlaying] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isRetrying, setIsRetrying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);

  // Only render if audioUrl exists
  if (!byte?.audio_url) {
    return null;
  }

  // Setup audio event listeners
  useEffect(() => {
    const audio = audioRef.current;

    const handleLoadedMetadata = () => {
      setDuration(audio.duration);
      setIsLoading(false);
    };

    const handleTimeUpdate = () => {
      setCurrentTime(audio.currentTime);
    };

    const handleEnded = () => {
      setIsPlaying(false);
      setIsPaused(true);
    };

    const handlePlay = () => {
      setIsPlaying(true);
      setIsPaused(false);
    };

    const handlePause = () => {
      setIsPlaying(false);
    };

    audio.addEventListener('loadedmetadata', handleLoadedMetadata);
    audio.addEventListener('timeupdate', handleTimeUpdate);
    audio.addEventListener('ended', handleEnded);
    audio.addEventListener('play', handlePlay);
    audio.addEventListener('pause', handlePause);

    return () => {
      audio.removeEventListener('loadedmetadata', handleLoadedMetadata);
      audio.removeEventListener('timeupdate', handleTimeUpdate);
      audio.removeEventListener('ended', handleEnded);
      audio.removeEventListener('play', handlePlay);
      audio.removeEventListener('pause', handlePause);
    };
  }, []);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      audioRef.current.pause();
      audioRef.current.src = '';
    };
  }, []);

  // Load audio when audioUrl changes
  useEffect(() => {
    if (byte?.audio_url && audioRef.current.src !== byte.audio_url) {
      audioRef.current.src = byte.audio_url;
      audioRef.current.load();
    }
  }, [byte?.audio_url]);

  const handlePlay = async () => {
    const audio = audioRef.current;

    if (isPlaying) {
      audio.pause();
      setIsPlaying(false);
      setIsPaused(true);
    } else if (isPaused) {
      setIsLoading(true);
      try {
        await audio.play();
      } catch (err) {
        toast.error('Failed to play audio');
        setIsLoading(false);
      }
    } else {
      setIsLoading(true);
      try {
        await audio.play();
      } catch (err) {
        toast.error('Failed to play audio');
        setIsLoading(false);
      }
    }
  };

  const handleRetryTTS = async () => {
    if (!scriptText || !voiceId || !byte?.id) {
      toast.error('Missing script or voice information');
      return;
    }

    setIsRetrying(true);
    try {
      console.log('🎭 Retrying TTS generation', { voiceId, scriptLength: scriptText.length });

      const response = await base44.asServiceRole.functions.invoke('generateGoogleTtsAudioUrl', {
        text: scriptText,
        voiceId,
        controls: {},
        encoding: 'MP3',
      });

      const ttsResult = response?.data;

      // Standardized contract: { ok, audioUrl?, voiceId?, encoding?, latencyMs?, provider?, errorCode?, message? }
      if (!ttsResult?.ok) {
        const errorMsg = ttsResult?.message || 'TTS generation failed';
        toast.error(errorMsg);
        console.error('❌ TTS retry failed:', errorMsg);
        return;
      }

      const newAudioUrl = ttsResult.audioUrl;
      if (!newAudioUrl) {
        const errorMsg = ttsResult.errorCode 
          ? `TTS error: ${ttsResult.errorCode}` 
          : 'TTS succeeded but audio URL was not saved.';
        toast.error(errorMsg);
        console.error('❌ No audioUrl in TTS response:', ttsResult.errorCode, ttsResult.message);
        return;
      }

      // Update Byte with new audio URL
      await base44.entities.Byte.update(byte.id, {
        audio_url: newAudioUrl,
      });

      console.log('✅ TTS retry successful, audio URL:', newAudioUrl);
      toast.success('Audio regenerated successfully');
      
      // Notify parent component
      onAudioUrlUpdate?.(newAudioUrl);
    } catch (error) {
      console.error('❌ Retry TTS error:', error.message);
      toast.error('Failed to retry TTS generation');
    } finally {
      setIsRetrying(false);
    }
  };

  const formatTime = (seconds) => {
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  return (
    <div className="space-y-4 p-4 rounded-lg border border-gray-200 bg-white">
      <div className="space-y-3">
        {/* Play Controls */}
        <div className="flex items-center gap-3">
          <button
            onClick={handlePlay}
            disabled={isLoading}
            className="w-12 h-12 rounded-full bg-gradient-to-br from-[#2FB6B2] to-[#229A9A] flex items-center justify-center text-white shadow-sm hover:shadow-md disabled:opacity-70 transition-all"
          >
            {isLoading ? (
              <Loader2 className="w-5 h-5 animate-spin" />
            ) : isPlaying ? (
              <Pause className="w-5 h-5" fill="white" />
            ) : (
              <Play className="w-5 h-5 ml-0.5" fill="white" />
            )}
          </button>

          {/* Progress Bar */}
          <div className="flex-1 flex items-center gap-2">
            <span className="text-xs text-gray-600 font-medium">
              {formatTime(currentTime)}
            </span>
            <div
              className="flex-1 h-1 bg-gray-200 rounded-full cursor-pointer"
              onClick={(e) => {
                const rect = e.currentTarget.getBoundingClientRect();
                const x = e.clientX - rect.left;
                const newTime = (x / rect.width) * duration;
                audioRef.current.currentTime = newTime;
              }}
            >
              <div
                className="h-full bg-gradient-to-r from-[#2FB6B2] to-[#F97316] rounded-full transition-all"
                style={{ width: duration ? `${(currentTime / duration) * 100}%` : '0%' }}
              />
            </div>
            <span className="text-xs text-gray-600 font-medium">
              {formatTime(duration)}
            </span>
          </div>
        </div>

        {/* Retry Button */}
        <Button
          onClick={handleRetryTTS}
          disabled={isRetrying}
          variant="outline"
          size="sm"
          className="w-full gap-2"
        >
          {isRetrying ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              Regenerating...
            </>
          ) : (
            <>
              <RotateCcw className="w-4 h-4" />
              Retry TTS
            </>
          )}
        </Button>
      </div>
    </div>
  );
}