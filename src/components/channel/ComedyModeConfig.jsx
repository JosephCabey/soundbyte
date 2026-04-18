import React, { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { Smile } from 'lucide-react';

export default function ComedyModeConfig({ channel, onSave, isSaving }) {
  const [isComedyMode, setIsComedyMode] = useState(channel?.content_style === 'comedy');
  const [usePauseTags, setUsePauseTags] = useState(channel?.use_pause_tags || false);

  const handleSave = async () => {
    await onSave({
      content_style: isComedyMode ? 'comedy' : (channel?.content_style || 'news'),
      use_pause_tags: isComedyMode ? usePauseTags : false,
    });
  };

  const hasChanges = (
    (isComedyMode !== (channel?.content_style === 'comedy')) ||
    (usePauseTags !== (channel?.use_pause_tags || false))
  );

  return (
    <div className="border border-gray-200 rounded-lg p-4">
      <div className="flex items-center gap-2 mb-4">
        <Smile className="w-5 h-5 text-orange-600" />
        <h3 className="font-semibold text-gray-900">Comedy Mode</h3>
      </div>

      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm font-medium text-gray-700">Enable Comedy Style</p>
            <p className="text-xs text-gray-500">Uses comedy-optimized prompts and delivery</p>
          </div>
          <Switch
            checked={isComedyMode}
            onCheckedChange={setIsComedyMode}
          />
        </div>

        {isComedyMode && (
          <div className="flex items-center justify-between pl-4 border-l-2 border-orange-200">
            <div>
              <p className="text-sm font-medium text-gray-700">Auto-Inject Pause Tags</p>
              <p className="text-xs text-gray-500">Adds comedic timing to scripts</p>
            </div>
            <Switch
              checked={usePauseTags}
              onCheckedChange={setUsePauseTags}
            />
          </div>
        )}

        {hasChanges && (
          <Button
            onClick={handleSave}
            disabled={isSaving}
            className="w-full bg-orange-600 hover:bg-orange-700"
          >
            {isSaving ? 'Saving...' : 'Save Comedy Settings'}
          </Button>
        )}
      </div>
    </div>
  );
}