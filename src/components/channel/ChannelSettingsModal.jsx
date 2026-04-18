import React, { useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { base44 } from '@/api/base44Client';
import SourceConfigEditor from './SourceConfigEditor';
import AutoScheduleConfig from './AutoScheduleConfig';
import ComedyModeConfig from './ComedyModeConfig';
import OverlapDebugPanel from './OverlapDebugPanel';

export default function ChannelSettingsModal({ channel, isOpen, onClose, onChannelUpdated }) {
  const [isSaving, setIsSaving] = useState(false);
  const [showDebug, setShowDebug] = useState(false);

  const handleSaveSourceConfig = async (config) => {
    setIsSaving(true);
    try {
      await base44.entities.AiChannel.update(channel.id, config);
      toast.success('Source configuration saved');
      onChannelUpdated?.();
    } catch (error) {
      toast.error('Failed to save: ' + error.message);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Channel Settings: {channel?.display_name}</DialogTitle>
        </DialogHeader>

        <div className="space-y-6 py-6">
          <SourceConfigEditor
            channel={channel}
            onSave={handleSaveSourceConfig}
            isSaving={isSaving}
          />
          
          <ComedyModeConfig
            channel={channel}
            onSave={handleSaveSourceConfig}
            isSaving={isSaving}
          />
          
          <AutoScheduleConfig
            channel={channel}
            onSave={handleSaveSourceConfig}
            isSaving={isSaving}
          />
          
          {showDebug && (
            <OverlapDebugPanel channel={channel} />
          )}
        </div>

        <div className="flex justify-between items-center border-t pt-4">
          <Button 
            variant="ghost" 
            size="sm"
            onClick={() => setShowDebug(!showDebug)}
            className="text-xs text-gray-500"
          >
            {showDebug ? '🔒 Hide' : '🔧 Show'} Overlap Debug
          </Button>
          <Button variant="outline" onClick={onClose}>
            Done
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}