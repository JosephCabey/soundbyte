import React from 'react';
import { AlertCircle, CheckCircle, Loader2, RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { toast } from 'sonner';
import { base44 } from '@/api/base44Client';

export default function AudioGenerationStatus({ byteId, audioStatus, audioError, audioUrl, onRetry }) {
  const isGenerating = audioStatus === 'pending' || audioStatus === 'processing';
  const isFailed = audioStatus === 'failed';
  const isReady = audioStatus === 'ready';

  const handleRetry = async () => {
    try {
      const response = await base44.functions.invoke('generateByteAudio', {
        byte_id: byteId,
        force_regenerate: true,
      });

      if (response.data?.ok) {
        toast.success('🎵 Audio generated!');
        onRetry?.();
      } else {
        toast.error(response.data?.error || 'Generation failed');
      }
    } catch (error) {
      toast.error('Retry failed: ' + error.message);
    }
  };

  if (!audioStatus || audioStatus === 'not_generated' || audioStatus === 'disabled') {
    return null;
  }

  if (isGenerating) {
    return (
      <div className="p-3 bg-blue-50 border border-blue-200 rounded-lg space-y-2">
        <div className="flex items-center gap-2">
          <Loader2 className="w-4 h-4 animate-spin text-blue-600" />
          <span className="text-sm font-medium text-blue-900">Generating audio…</span>
        </div>
        <p className="text-xs text-blue-700">This may take a few moments.</p>
      </div>
    );
  }

  if (isFailed) {
    return (
      <div className="p-3 bg-red-50 border border-red-200 rounded-lg space-y-2">
        <div className="flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-red-600" />
          <span className="text-sm font-medium text-red-900">Audio generation failed</span>
        </div>
        {audioError && (
          <p className="text-xs text-red-700 bg-white rounded p-2 border border-red-100 font-mono">
            {audioError}
          </p>
        )}
        <div className="text-xs text-red-600 space-y-1 mt-2">
          <p className="font-medium">Common causes:</p>
          <ul className="list-disc list-inside space-y-0.5">
            <li>Voice/language mismatch (e.g., en-US voice with fr-FR language)</li>
            <li>Script is empty or too short (&lt;10 characters)</li>
            <li>GOOGLE_TTS_API_KEY not configured</li>
          </ul>
        </div>
        <Button
          onClick={handleRetry}
          variant="outline"
          size="sm"
          className="w-full text-red-600 hover:bg-red-100 mt-2"
        >
          <RotateCcw className="w-3 h-3 mr-1" />
          Retry Generation
        </Button>
      </div>
    );
  }

  if (isReady && audioUrl) {
    return (
      <div className="p-3 bg-green-50 border border-green-200 rounded-lg space-y-2">
        <div className="flex items-center gap-2">
          <CheckCircle className="w-4 h-4 text-green-600" />
          <span className="text-sm font-medium text-green-900">Audio ready</span>
        </div>
        <audio 
          controls 
          src={audioUrl} 
          className="w-full"
          style={{ height: '32px' }}
        />
      </div>
    );
  }

  return null;
}