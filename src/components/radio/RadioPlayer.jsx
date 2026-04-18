import React, { useState, useEffect } from 'react';
import { Play, Pause, SkipForward, SkipBack, X, Filter } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { ttsPlayer } from '../tts/TTSPlayer';
import { base44 } from '@/api/base44Client';
import { useQuery } from '@tanstack/react-query';
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { Switch } from '@/components/ui/switch';

export default function RadioPlayer({ isActive, onClose }) {
  const [queue, setQueue] = useState([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [filters, setFilters] = useState({
    topics: [],
    aiOnly: true,
    verifiedOnly: false
  });

  const { data: bytes } = useQuery({
    queryKey: ['radioBytes'],
    queryFn: () => base44.entities.Byte.filter({ 
      visibility: 'public',
      type: 'ai_voice'
    }, '-created_date', 100),
    enabled: isActive,
  });

  useEffect(() => {
    if (bytes && bytes.length > 0 && queue.length === 0) {
      const filteredBytes = bytes.filter(b => 
        b.script_text && 
        (!filters.aiOnly || b.is_ai_generated)
      );
      setQueue(filteredBytes);
    }
  }, [bytes, filters]);

  const currentByte = queue[currentIndex];

  const playNext = async () => {
    if (!currentByte?.script_text) return;

    try {
      setIsPlaying(true);
      await ttsPlayer.speak(currentByte.script_text, {
        voiceStyle: currentByte.voice_style || 'newsroom',
        rate: 1.0
      });

      // Auto-advance to next after completion
      if (currentIndex < queue.length - 1) {
        setTimeout(() => {
          setCurrentIndex(prev => prev + 1);
        }, 500);
      } else {
        setIsPlaying(false);
      }
    } catch (error) {
      console.error('Radio playback error:', error);
      setIsPlaying(false);
    }
  };

  useEffect(() => {
    if (isActive && currentByte && !isPlaying) {
      playNext();
    }
  }, [currentIndex, isActive]);

  const handlePlayPause = () => {
    if (isPlaying) {
      ttsPlayer.stop();
      setIsPlaying(false);
    } else {
      playNext();
    }
  };

  const handleNext = () => {
    ttsPlayer.stop();
    if (currentIndex < queue.length - 1) {
      setCurrentIndex(prev => prev + 1);
    }
  };

  const handlePrevious = () => {
    ttsPlayer.stop();
    if (currentIndex > 0) {
      setCurrentIndex(prev => prev - 1);
    }
  };

  const handleClose = () => {
    ttsPlayer.stop();
    setIsPlaying(false);
    onClose();
  };

  if (!isActive || !currentByte) return null;

  const upNext = queue.slice(currentIndex + 1, currentIndex + 4);

  return (
    <div className="fixed bottom-0 left-0 right-0 bg-gradient-to-br from-purple-900 to-indigo-900 text-white shadow-2xl z-50 border-t border-purple-700">
      <div className="max-w-7xl mx-auto p-4">
        {/* Main Controls */}
        <div className="flex items-center gap-4">
          {/* Current Playing */}
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 mb-1">
              <Badge className="bg-purple-600">Radio Mode</Badge>
              <span className="text-xs text-purple-300">
                {currentIndex + 1} / {queue.length}
              </span>
            </div>
            <p className="font-semibold text-sm truncate">{currentByte.title}</p>
            <p className="text-xs text-purple-300 truncate">
              @{currentByte.user_username}
            </p>
          </div>

          {/* Playback Controls */}
          <div className="flex items-center gap-2">
            <Button
              onClick={handlePrevious}
              disabled={currentIndex === 0}
              variant="ghost"
              size="icon"
              className="text-white hover:bg-purple-800"
            >
              <SkipBack className="w-5 h-5" />
            </Button>

            <Button
              onClick={handlePlayPause}
              size="icon"
              className="w-12 h-12 rounded-full bg-white text-purple-900 hover:bg-purple-100"
            >
              {isPlaying ? (
                <Pause className="w-5 h-5" fill="currentColor" />
              ) : (
                <Play className="w-5 h-5 ml-0.5" fill="currentColor" />
              )}
            </Button>

            <Button
              onClick={handleNext}
              disabled={currentIndex >= queue.length - 1}
              variant="ghost"
              size="icon"
              className="text-white hover:bg-purple-800"
            >
              <SkipForward className="w-5 h-5" />
            </Button>
          </div>

          {/* Filters & Close */}
          <div className="flex items-center gap-2">
            <Sheet>
              <SheetTrigger asChild>
                <Button variant="ghost" size="icon" className="text-white">
                  <Filter className="w-5 h-5" />
                </Button>
              </SheetTrigger>
              <SheetContent>
                <SheetHeader>
                  <SheetTitle>Radio Filters</SheetTitle>
                </SheetHeader>
                <div className="space-y-4 mt-6">
                  <div className="flex items-center justify-between">
                    <label className="text-sm font-medium">AI Channels Only</label>
                    <Switch
                      checked={filters.aiOnly}
                      onCheckedChange={(checked) => 
                        setFilters(prev => ({ ...prev, aiOnly: checked }))
                      }
                    />
                  </div>
                  <div className="flex items-center justify-between">
                    <label className="text-sm font-medium">Verified Sources</label>
                    <Switch
                      checked={filters.verifiedOnly}
                      onCheckedChange={(checked) => 
                        setFilters(prev => ({ ...prev, verifiedOnly: checked }))
                      }
                    />
                  </div>
                </div>
              </SheetContent>
            </Sheet>

            <Button
              onClick={handleClose}
              variant="ghost"
              size="icon"
              className="text-white"
            >
              <X className="w-5 h-5" />
            </Button>
          </div>
        </div>

        {/* Up Next Preview */}
        {upNext.length > 0 && (
          <div className="mt-3 pt-3 border-t border-purple-700">
            <p className="text-xs text-purple-300 mb-2">Up Next ({upNext.length})</p>
            <div className="flex gap-2 overflow-x-auto">
              {upNext.map((byte, idx) => (
                <div
                  key={byte.id}
                  className="flex-shrink-0 bg-purple-800 rounded-lg px-3 py-2 min-w-[200px]"
                >
                  <p className="text-xs font-medium truncate">{byte.title}</p>
                  <p className="text-xs text-purple-300">@{byte.user_username}</p>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}