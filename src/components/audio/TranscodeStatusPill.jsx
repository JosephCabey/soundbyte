import React, { useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Loader2, CheckCircle2, AlertCircle, Clock } from 'lucide-react';
import { base44 } from '@/api/base44Client';
import { toast } from 'sonner';

export default function TranscodeStatusPill({ audioAssetId, transcodeStatus, transcodeError, onStatusUpdate }) {
  const [isRetrying, setIsRetrying] = useState(false);

  const handleRetryTranscode = async () => {
    if (!audioAssetId) return;
    
    setIsRetrying(true);
    try {
      const response = await base44.functions.invoke('transcodeAudio', {
        audioAssetId,
        profile: 'mp3_128k_44100',
      });

      if (response.data?.status === 'done') {
        toast.success('✅ Audio transcoding successful');
        onStatusUpdate?.();
      } else {
        toast.error('Transcoding failed: ' + (response.data?.error || 'Unknown error'));
      }
    } catch (error) {
      toast.error('Retry failed: ' + error.message);
    } finally {
      setIsRetrying(false);
    }
  };

  if (!transcodeStatus) return null;

  const statusConfig = {
    pending: {
      icon: Clock,
      label: 'Transcoding Pending',
      color: 'bg-gray-100 text-gray-700 border-gray-300',
      showRetry: false,
    },
    processing: {
      icon: Loader2,
      label: 'Transcoding...',
      color: 'bg-blue-100 text-blue-700 border-blue-300',
      showRetry: false,
      animate: true,
    },
    done: {
      icon: CheckCircle2,
      label: 'Transcoding Complete',
      color: 'bg-green-100 text-green-700 border-green-300',
      showRetry: false,
    },
    error: {
      icon: AlertCircle,
      label: 'Transcoding Failed',
      color: 'bg-red-100 text-red-700 border-red-300',
      showRetry: true,
    },
  };

  const config = statusConfig[transcodeStatus] || statusConfig.pending;
  const Icon = config.icon;

  return (
    <div className="flex items-center gap-2">
      <Badge className={`flex items-center gap-2 px-3 py-1.5 border ${config.color}`}>
        <Icon className={`w-4 h-4 ${config.animate ? 'animate-spin' : ''}`} />
        <span className="text-xs font-medium">{config.label}</span>
      </Badge>

      {config.showRetry && (
        <>
          {transcodeError && (
            <p className="text-xs text-red-600 max-w-xs truncate" title={transcodeError}>
              {transcodeError}
            </p>
          )}
          <Button
            onClick={handleRetryTranscode}
            disabled={isRetrying}
            size="sm"
            className="h-7 text-xs bg-orange-600 hover:bg-orange-700 text-white"
          >
            {isRetrying ? (
              <>
                <Loader2 className="w-3 h-3 mr-1 animate-spin" />
                Retrying...
              </>
            ) : (
              '🔄 Retry'
            )}
          </Button>
        </>
      )}
    </div>
  );
}