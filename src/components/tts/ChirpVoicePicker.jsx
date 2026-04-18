import React, { useState, useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Button } from '@/components/ui/button';
import { Volume2, Star, Loader2, AlertCircle } from 'lucide-react';

export default function ChirpVoicePicker({ 
  selectedVoiceId, 
  onVoiceChange, 
  onSetAsDefault,
  channelDefaultVoiceId,
  languageCode = 'en-US',
  showSetAsDefault = true 
}) {
  // Fetch all voices from Google TTS API
  const { data: voicesResponse, isLoading, error, isError } = useQuery({
    queryKey: ['googleVoices'],
    queryFn: async () => {
      const response = await base44.functions.invoke('listGoogleVoices', {});
      return response.data;
    },
    staleTime: 23 * 60 * 60 * 1000, // 23 hours
  });

  const voices = voicesResponse?.voices || [];
  const selectedVoice = voices.find(v => v.id === selectedVoiceId);
  const isChannelDefault = selectedVoiceId === channelDefaultVoiceId;

  if (isLoading) {
    return (
      <div className="space-y-3">
        <div className="flex items-center gap-2">
          <Loader2 className="w-4 h-4 animate-spin text-gray-600" />
          <label className="text-sm font-semibold text-gray-700">
            Loading voices...
          </label>
        </div>
      </div>
    );
  }

  if (isError || (voicesResponse && !voicesResponse.ok)) {
    const errorCode = voicesResponse?.errorCode || 'UNKNOWN_ERROR';
    const errorMsg = voicesResponse?.error || error?.message || 'Failed to load voices';
    const details = voicesResponse?.details;
    
    return (
      <div className="space-y-3">
        <div className="flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-red-600" />
          <label className="text-sm font-semibold text-gray-700">
            Voice
          </label>
        </div>
        <div className="bg-red-50 border border-red-200 rounded-lg p-3 space-y-2">
          <p className="text-xs text-red-700 font-medium">
            [{errorCode}] {errorMsg}
          </p>
          {details && (
            <pre className="text-[10px] text-red-600 overflow-auto max-h-32 bg-white p-2 rounded border border-red-100">
              {JSON.stringify(details, null, 2)}
            </pre>
          )}
        </div>
      </div>
    );
  }

  if (voices.length === 0) {
    return (
      <div className="space-y-3">
        <div className="flex items-center gap-2">
           <Volume2 className="w-4 h-4 text-gray-600" />
           <label className="text-sm font-semibold text-gray-700">
             Voice
           </label>
         </div>
         <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-3">
           <p className="text-xs text-yellow-700">
             No voices available for {languageCode}
           </p>
         </div>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <Volume2 className="w-4 h-4 text-gray-600" />
        <label className="text-sm font-semibold text-gray-700">
          Voice
        </label>
        {isChannelDefault && (
          <span className="text-xs bg-blue-100 text-blue-700 px-2 py-0.5 rounded-full">
            Channel Default
          </span>
        )}
      </div>

      <Select value={selectedVoiceId || ''} onValueChange={onVoiceChange}>
        <SelectTrigger className="w-full">
          <SelectValue placeholder="Select a voice" />
        </SelectTrigger>
        <SelectContent className="max-h-64">
          {voices
            .filter(voice => voice.languageCodes?.includes('en-US'))
            .map((voice) => (
              <SelectItem key={voice.id} value={voice.id}>
                <div className="flex items-center gap-2">
                  <span>{voice.name}</span>
                  <span className="text-xs text-gray-500">({voice.ssmlGender})</span>
                </div>
              </SelectItem>
            ))}
        </SelectContent>
      </Select>

      {selectedVoice && (
        <div className="bg-gray-50 rounded-lg p-3 space-y-2">
          <p className="text-xs font-medium text-gray-700">
            {selectedVoice.name}
          </p>
          <p className="text-xs text-gray-600">
            Gender: {selectedVoice.ssmlGender}
          </p>
          <p className="text-xs text-gray-500">
            Languages: {selectedVoice.languageCodes?.join(', ') || 'N/A'}
          </p>

          {showSetAsDefault && !isChannelDefault && (
            <Button
              onClick={() => onSetAsDefault(selectedVoiceId)}
              variant="outline"
              size="sm"
              className="w-full text-xs gap-1"
            >
              <Star className="w-3 h-3" />
              Set as Channel Default
            </Button>
          )}
        </div>
      )}
    </div>
  );
}