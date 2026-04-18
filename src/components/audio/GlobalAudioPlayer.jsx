import React, { useState, useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';
import { useAudioPlayer } from '../../Layout';
import { Play, Pause, X, Volume2, VolumeX } from 'lucide-react';
import { Slider } from '@/components/ui/slider';
import { Button } from '@/components/ui/button';
import { motion, AnimatePresence } from 'framer-motion';

export default function GlobalAudioPlayer() {
const { 
  currentPlayingId, 
  isPlayingState, 
  currentAudioUrl,
  currentTime,
  duration,
  pauseAudio, 
  playAudio, 
  stopAudio, 
  seekAudio,
  audioRef, 
  volume, 
  setVolume 
} = useAudioPlayer();
const [showVolume, setShowVolume] = useState(false);

const { data: currentByte } = useQuery({
  queryKey: ['byte', currentPlayingId],
  queryFn: () => base44.entities.Byte.filter({ id: currentPlayingId }).then(res => res[0]),
  enabled: !!currentPlayingId,
});

const formatTime = (seconds) => {
  if (!seconds && seconds !== 0) return '--:--';
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, '0')}`;
};

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.volume = volume;
    }
  }, [volume, audioRef]);

  if (!currentPlayingId || !currentByte) return null;

const handlePlayPause = () => {
  if (isPlayingState) {
    pauseAudio();
  } else {
    playAudio(currentPlayingId, currentAudioUrl);
  }
};

  return (
    <AnimatePresence>
      <motion.div
        initial={{ y: 100 }}
        animate={{ y: 0 }}
        exit={{ y: 100 }}
        className="fixed bottom-16 left-0 right-0 bg-gradient-to-r from-[#2BB3BB] to-[#229A9A] text-white shadow-2xl z-40 safe-area-bottom"
      >
        <div className="px-4 py-3">
          <div className="flex items-center gap-3">
            {/* Play/Pause Button */}
            <Button
              size="icon"
              variant="ghost"
              onClick={handlePlayPause}
              className="h-10 w-10 rounded-full bg-white/20 hover:bg-white/30 flex-shrink-0"
            >
              {isPlayingState ? (
                <Pause className="w-5 h-5 text-white" />
              ) : (
                <Play className="w-5 h-5 text-white" />
              )}
            </Button>

            {/* Track Info */}
            <div className="flex-1 min-w-0">
              <p className="font-semibold text-sm truncate">
                {currentByte.title || 'Playing...'}
              </p>
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs text-white/80 truncate">
                  {currentByte.user_display_name || currentByte.user_username}
                </p>
                <p className="text-xs text-white/70 whitespace-nowrap">
                  {formatTime(currentTime)} / {formatTime(duration || currentByte.duration_seconds || 0)}
                </p>
              </div>
            </div>

            {/* Volume Control */}
            <div className="flex items-center gap-2">
              <Button
                size="icon"
                variant="ghost"
                onClick={() => setShowVolume(!showVolume)}
                className="h-8 w-8 text-white hover:bg-white/20"
              >
                {volume === 0 ? (
                  <VolumeX className="w-4 h-4" />
                ) : (
                  <Volume2 className="w-4 h-4" />
                )}
              </Button>

              {showVolume && (
                <motion.div
                  initial={{ width: 0, opacity: 0 }}
                  animate={{ width: 80, opacity: 1 }}
                  exit={{ width: 0, opacity: 0 }}
                  className="overflow-hidden"
                >
                  <Slider
                    value={[volume * 100]}
                    onValueChange={(val) => setVolume(val[0] / 100)}
                    max={100}
                    step={1}
                    className="w-20"
                  />
                </motion.div>
              )}
            </div>

            {/* Close Button */}
            <Button
              size="icon"
              variant="ghost"
              onClick={stopAudio}
              className="h-8 w-8 text-white hover:bg-white/20 flex-shrink-0"
            >
              <X className="w-4 h-4" />
            </Button>
          </div>
        </div>
      </motion.div>
    </AnimatePresence>
  );
}