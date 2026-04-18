import React, { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Textarea } from '@/components/ui/textarea';
import { Loader2, Play, Square, Save, Check } from 'lucide-react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';
import { toast } from 'sonner';

export default function AudioControls({ dryRun = false, handle = '', onGenerationStart = () => {}, onGenerationComplete = () => {} }) {
  const [scriptOverride, setScriptOverride] = useState('');
  const [voiceId, setVoiceId] = useState('en-US-Chirp3-HD-Achird');
  const [speakingRate, setSpeakingRate] = useState(1.0);
  const [pitch, setPitch] = useState(0);
  const [volumeGain, setVolumeGain] = useState(1.0);
  const [isGenerating, setIsGenerating] = useState(false);
  const [audioUrl, setAudioUrl] = useState(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [savedConfig, setSavedConfig] = useState(null);
  const audioRef = React.useRef(null);
  const queryClient = useQueryClient();

  // Load config on mount
  React.useEffect(() => {
    const loadConfig = async () => {
      if (!handle) return;
      
      // Try to load handle-specific config first
      const handleConfigs = await base44.entities.WaveAudioConfig.filter({
        scopeType: 'handle',
        handle,
      });
      
      if (handleConfigs.length > 0) {
        const config = handleConfigs[0];
        setScriptOverride('');
        setVoiceId(config.voice);
        setSpeakingRate(config.speakingRate);
        setPitch(config.pitch);
        setVolumeGain(config.volumeGainDb);
        setSavedConfig(config);
        return;
      }
      
      // Fall back to global config
      const globalConfigs = await base44.entities.WaveAudioConfig.filter({
        scopeType: 'global',
      });
      
      if (globalConfigs.length > 0) {
        const config = globalConfigs[0];
        setVoiceId(config.voice);
        setSpeakingRate(config.speakingRate);
        setPitch(config.pitch);
        setVolumeGain(config.volumeGainDb);
        setSavedConfig(config);
      }
    };
    
    loadConfig().catch(console.error);
  }, [handle]);

  // Fetch TTS voices
  const { data: ttsVoices = [] } = useQuery({
    queryKey: ['ttsVoices'],
    queryFn: async () => {
      const voices = await base44.entities.TTSVoiceRegistry.filter({
        provider: 'google',
        engine: 'chirp3-hd',
        language_code: 'en-US',
        enabled: true,
      });
      return voices.sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0));
    },
  });

  const handleGeneratePreview = async () => {
    if (!scriptOverride.trim()) {
      alert('Please enter a script');
      return;
    }

    setIsGenerating(true);
    onGenerationStart();

    try {
      const response = await base44.functions.invoke('generateGoogleTtsAudioUrl', {
        text: scriptOverride,
        voiceId,
        controls: {
          pitch,
          speakingRate,
        },
        encoding: 'MP3',
      });

      const result = response.data;

      if (result?.ok && result?.audioUrl) {
        setAudioUrl(result.audioUrl);
        onGenerationComplete({ ok: true, audioUrl: result.audioUrl });
      } else {
        alert(`Generation failed: ${result?.message || 'Unknown error'}`);
        onGenerationComplete({ ok: false, error: result?.message });
      }
    } catch (error) {
      alert(`Error: ${error.message}`);
      onGenerationComplete({ ok: false, error: error.message });
    } finally {
      setIsGenerating(false);
    }
  };

  const handlePlay = () => {
    if (!audioUrl) return;

    if (isPlaying) {
      audioRef.current?.pause();
      setIsPlaying(false);
    } else {
      audioRef.current?.play();
      setIsPlaying(true);
    }
  };

  const saveConfig = async (scopeType) => {
    setIsSaving(true);
    try {
      const configData = {
        scopeType,
        voice: voiceId,
        speakingRate,
        pitch,
        volumeGainDb: volumeGain,
        updatedAt: new Date().toISOString(),
      };

      if (scopeType === 'handle') {
        configData.handle = handle;
      }

      // Delete existing config of same scope type
      const existing = await base44.entities.WaveAudioConfig.filter({
        scopeType,
        ...(scopeType === 'handle' && { handle }),
      });

      if (existing.length > 0) {
        await base44.entities.WaveAudioConfig.update(existing[0].id, configData);
      } else {
        await base44.entities.WaveAudioConfig.create(configData);
      }

      setSavedConfig(configData);
      toast.success(`Saved ${scopeType === 'handle' ? `for "${handle}"` : 'globally'}`);
      queryClient.invalidateQueries({ queryKey: ['waveAudioConfig'] });
    } catch (error) {
      toast.error(`Failed to save: ${error.message}`);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Card className="p-6 border border-gray-200">
      <h2 className="text-lg font-semibold text-gray-900 mb-6">Audio Controls</h2>

      <div className="space-y-4">
        {/* Script Override */}
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">
            Script Override
          </label>
          <Textarea
            placeholder="Enter the script to be converted to speech..."
            value={scriptOverride}
            onChange={(e) => setScriptOverride(e.target.value)}
            disabled={isGenerating}
            className="h-24"
          />
          <p className="text-xs text-gray-500 mt-1">
            {dryRun && '🔒 Dry Run: Preview only, no publishing'}
          </p>
        </div>

        {/* Voice Dropdown */}
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">
            Voice
          </label>
          <select
            value={voiceId}
            onChange={(e) => setVoiceId(e.target.value)}
            disabled={isGenerating}
            className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#2BB3BB] focus:border-transparent"
          >
            <optgroup label="Female">
              {ttsVoices.filter(v => v.gender === 'female').map((voice) => (
                <option key={voice.id} value={voice.voice_id}>
                  {voice.voice_name} (Female)
                </option>
              ))}
            </optgroup>
            <optgroup label="Male">
              {ttsVoices.filter(v => v.gender === 'male').map((voice) => (
                <option key={voice.id} value={voice.voice_id}>
                  {voice.voice_name} (Male)
                </option>
              ))}
            </optgroup>
          </select>
        </div>

        {/* Speaking Rate Slider */}
        <div>
          <div className="flex items-center justify-between mb-2">
            <label className="block text-sm font-medium text-gray-700">
              Speaking Rate
            </label>
            <span className="text-xs font-medium text-gray-600">{speakingRate.toFixed(2)}x</span>
          </div>
          <input
            type="range"
            min="0.5"
            max="1.5"
            step="0.1"
            value={speakingRate}
            onChange={(e) => setSpeakingRate(parseFloat(e.target.value))}
            disabled={isGenerating}
            className="w-full"
          />
          <p className="text-xs text-gray-500 mt-1">0.5 = half speed, 1.5 = 1.5x speed</p>
        </div>

        {/* Pitch Slider */}
        <div>
          <div className="flex items-center justify-between mb-2">
            <label className="block text-sm font-medium text-gray-700">
              Pitch
            </label>
            <span className="text-xs font-medium text-gray-600">{pitch > 0 ? '+' : ''}{pitch}</span>
          </div>
          <input
            type="range"
            min="-5"
            max="5"
            step="0.5"
            value={pitch}
            onChange={(e) => setPitch(parseFloat(e.target.value))}
            disabled={isGenerating}
            className="w-full"
          />
          <p className="text-xs text-gray-500 mt-1">-5 = lower, 0 = normal, +5 = higher</p>
        </div>

        {/* Volume Gain */}
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">
            Volume Gain
          </label>
          <input
            type="number"
            min="0.1"
            max="2.0"
            step="0.1"
            value={volumeGain}
            onChange={(e) => setVolumeGain(parseFloat(e.target.value))}
            disabled={isGenerating}
            className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#2BB3BB] focus:border-transparent"
          />
          <p className="text-xs text-gray-500 mt-1">0.1 - 2.0 (1.0 = normal)</p>
        </div>

        {/* Generate Button */}
        <Button
          onClick={handleGeneratePreview}
          disabled={isGenerating || !scriptOverride.trim()}
          className="w-full bg-[#2BB3BB] hover:bg-[#229A9A] text-white"
        >
          {isGenerating ? (
            <>
              <Loader2 className="w-4 h-4 mr-2 animate-spin" />
              Generating Preview Audio...
            </>
          ) : (
            'Generate Preview Audio'
          )}
        </Button>

        {/* Save Config Buttons */}
        <div className="border-t pt-4 space-y-2">
          <p className="text-sm font-medium text-gray-700 mb-2">Save as Default:</p>
          <div className="flex gap-2">
            <Button
              onClick={() => saveConfig('global')}
              disabled={isSaving}
              variant="outline"
              className="flex-1"
            >
              {isSaving ? (
                <Loader2 className="w-4 h-4 mr-1 animate-spin" />
              ) : savedConfig?.scopeType === 'global' ? (
                <Check className="w-4 h-4 mr-1" />
              ) : (
                <Save className="w-4 h-4 mr-1" />
              )}
              Save Globally
            </Button>
            {handle && (
              <Button
                onClick={() => saveConfig('handle')}
                disabled={isSaving}
                variant="outline"
                className="flex-1"
              >
                {isSaving ? (
                  <Loader2 className="w-4 h-4 mr-1 animate-spin" />
                ) : savedConfig?.scopeType === 'handle' && savedConfig?.handle === handle ? (
                  <Check className="w-4 h-4 mr-1" />
                ) : (
                  <Save className="w-4 h-4 mr-1" />
                )}
                Save for "{handle}"
              </Button>
            )}
          </div>
          {savedConfig && (
            <p className="text-xs text-gray-500 text-center">
              ✓ Saved {savedConfig.scopeType === 'handle' ? `for "${savedConfig.handle}"` : 'globally'}
            </p>
          )}
        </div>

        {/* Audio Player */}
        {audioUrl && (
          <div className="p-4 bg-gray-50 rounded-lg border border-gray-200">
            <div className="flex items-center justify-between mb-3">
              <p className="text-sm font-medium text-gray-700">Preview</p>
              <button
                onClick={handlePlay}
                className="flex items-center gap-2 px-3 py-1.5 bg-[#2BB3BB] hover:bg-[#229A9A] text-white rounded text-sm transition-colors"
              >
                {isPlaying ? (
                  <>
                    <Square className="w-3 h-3" />
                    Stop
                  </>
                ) : (
                  <>
                    <Play className="w-3 h-3" />
                    Play
                  </>
                )}
              </button>
            </div>
            <audio
              ref={audioRef}
              src={audioUrl}
              onEnded={() => setIsPlaying(false)}
              className="w-full"
              controls
            />
            <p className="text-xs text-gray-500 mt-2">
              Voice: {voiceId} | Rate: {speakingRate}x | Pitch: {pitch > 0 ? '+' : ''}{pitch}
            </p>
          </div>
        )}
      </div>
    </Card>
  );
}