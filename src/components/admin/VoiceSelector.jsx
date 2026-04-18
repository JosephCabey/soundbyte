import React, { useState, useRef, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Slider } from '@/components/ui/slider';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Loader2, Volume2, Play, Pause } from 'lucide-react';
import { base44 } from '@/api/base44Client';
import { useQuery } from '@tanstack/react-query';
import { toast } from 'sonner';

const VOICE_PRESETS = [
  { id: 'neutral_newsroom', name: 'Neutral Newsroom', category: 'news' },
  { id: 'sports_hype', name: 'Sports Hype', category: 'sports' },
  { id: 'calm_analyst', name: 'Calm Analyst', category: 'finance' },
  { id: 'comedic_bright', name: 'Comedic Bright', category: 'comedy' },
  { id: 'tech_crisp', name: 'Tech Crisp', category: 'tech' },
  { id: 'music_warm', name: 'Music Warm Host', category: 'music' }
];

export default function VoiceSelector({ draft, onChange, previewButton }) {
  const voiceId = draft.voice_id || 'JBFqnCBsd6RMkjVDRZzb';
  const speakingRate = draft.speaking_rate || 1.0;
  const pitch = draft.pitch || 0.0;



  return (
    <div className="space-y-4 p-4 border rounded-lg bg-gray-50">
      <div>
        <p className="text-sm font-semibold text-gray-700 mb-4">Voice Settings</p>
      </div>

      <div>
        <label className="text-xs text-gray-600 mb-1 block">Voice Preset</label>
        <Select
          value={voiceId}
          onValueChange={(value) => onChange({ voice_id: value })}
        >
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {VOICE_PRESETS.map((preset) => (
              <SelectItem key={preset.id} value={preset.id}>
                {preset.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div>
        <label className="text-xs text-gray-600 mb-1 block">
          Speaking Rate: {speakingRate.toFixed(1)}x
        </label>
        <Slider
          value={[speakingRate]}
          onValueChange={([value]) => onChange({ speaking_rate: value })}
          min={0.8}
          max={1.2}
          step={0.1}
          className="w-full"
        />
      </div>

      <div>
        <label className="text-xs text-gray-600 mb-1 block">
          Pitch: {pitch.toFixed(1)}
        </label>
        <Slider
          value={[pitch]}
          onValueChange={([value]) => onChange({ pitch: value })}
          min={-2.0}
          max={2.0}
          step={0.5}
          className="w-full"
        />
      </div>

      {/* Preview Button Slot */}
      {previewButton}
    </div>
  );
}