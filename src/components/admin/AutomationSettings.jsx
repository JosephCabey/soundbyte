import React, { useState, useEffect } from 'react';
import { base44 } from '@/api/base44Client';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';

export default function AutomationSettings({ channelId, onSave = null }) {
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [settings, setSettings] = useState({
    channel_id: channelId,
    auto_generate_enabled: false,
    posts_per_day_mode: 'fixed',
    posts_per_day_fixed: 1,
    posts_per_day_min: 1,
    posts_per_day_max: 3,
    publish_mode: 'draft_only',
    timing_mode: 'auto_spread',
    time_windows: ['morning', 'afternoon', 'evening'],
  });

  // Load existing settings
  useEffect(() => {
    const loadSettings = async () => {
      try {
        setLoading(true);
        const existing = await base44.entities.ChannelAutomationSettings.filter({
          channel_id: channelId,
        });
        if (existing.length > 0) {
          setSettings(existing[0]);
        }
      } catch (error) {
        console.error('Error loading automation settings:', error);
      } finally {
        setLoading(false);
      }
    };

    if (channelId) loadSettings();
  }, [channelId]);

  const saveSettings = async () => {
    try {
      setSaving(true);
      const existing = await base44.entities.ChannelAutomationSettings.filter({
        channel_id: channelId,
      });

      if (existing.length > 0) {
        await base44.entities.ChannelAutomationSettings.update(existing[0].id, settings);
      } else {
        await base44.entities.ChannelAutomationSettings.create(settings);
      }

      toast.success('✅ Automation settings saved');
      if (onSave) onSave(settings);
    } catch (error) {
      toast.error('Error saving settings: ' + error.message);
    } finally {
      setSaving(false);
    }
  };

  const toggleTimeWindow = (window) => {
    setSettings(prev => ({
      ...prev,
      time_windows: prev.time_windows.includes(window)
        ? prev.time_windows.filter(w => w !== window)
        : [...prev.time_windows, window]
    }));
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-8">
        <Loader2 className="w-5 h-5 animate-spin text-gray-500" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Master Toggle */}
      <Card>
        <CardHeader>
          <CardTitle>Auto-Generation</CardTitle>
          <CardDescription>Automatically generate drafts on a schedule</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex items-center gap-3">
            <Checkbox
              checked={settings.auto_generate_enabled}
              onCheckedChange={(checked) =>
                setSettings(prev => ({ ...prev, auto_generate_enabled: checked }))
              }
            />
            <span className="text-sm font-medium">
              {settings.auto_generate_enabled ? 'Enabled' : 'Disabled'}
            </span>
          </div>
        </CardContent>
      </Card>

      {/* Posts Per Day */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Posts Per Day</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div>
            <label className="text-sm font-medium text-gray-700 mb-2 block">Mode</label>
            <Select value={settings.posts_per_day_mode} onValueChange={(value) =>
              setSettings(prev => ({ ...prev, posts_per_day_mode: value }))
            }>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="fixed">Fixed Count</SelectItem>
                <SelectItem value="variable">Variable Range</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {settings.posts_per_day_mode === 'fixed' ? (
            <div>
              <label className="text-sm font-medium text-gray-700 mb-2 block">Count (1-5)</label>
              <Select value={String(settings.posts_per_day_fixed)} onValueChange={(value) =>
                setSettings(prev => ({ ...prev, posts_per_day_fixed: parseInt(value) }))
              }>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {[1, 2, 3, 4, 5].map(n => (
                    <SelectItem key={n} value={String(n)}>{n}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-sm font-medium text-gray-700 mb-2 block">Min (1-5)</label>
                <Select value={String(settings.posts_per_day_min)} onValueChange={(value) =>
                  setSettings(prev => ({ ...prev, posts_per_day_min: parseInt(value) }))
                }>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {[1, 2, 3, 4, 5].map(n => (
                      <SelectItem key={n} value={String(n)}>{n}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <label className="text-sm font-medium text-gray-700 mb-2 block">Max (1-5)</label>
                <Select value={String(settings.posts_per_day_max)} onValueChange={(value) =>
                  setSettings(prev => ({ ...prev, posts_per_day_max: parseInt(value) }))
                }>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {[1, 2, 3, 4, 5].map(n => (
                      <SelectItem key={n} value={String(n)}>{n}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Publish Mode */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Publish Mode</CardTitle>
        </CardHeader>
        <CardContent>
          <Select value={settings.publish_mode} onValueChange={(value) =>
            setSettings(prev => ({ ...prev, publish_mode: value }))
          }>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="draft_only">Draft Only (requires manual approval)</SelectItem>
              <SelectItem value="auto_publish">Auto-Publish (no approval needed)</SelectItem>
            </SelectContent>
          </Select>
        </CardContent>
      </Card>

      {/* Timing Mode */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Timing Mode</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div>
            <label className="text-sm font-medium text-gray-700 mb-2 block">Schedule Type</label>
            <Select value={settings.timing_mode} onValueChange={(value) =>
              setSettings(prev => ({ ...prev, timing_mode: value }))
            }>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="auto_spread">Auto-Spread (even distribution)</SelectItem>
                <SelectItem value="time_windows">Time Windows (specific hours)</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {settings.timing_mode === 'time_windows' && (
            <div>
              <label className="text-sm font-medium text-gray-700 mb-3 block">Select Time Windows</label>
              <div className="space-y-2">
                {['morning', 'afternoon', 'evening'].map(window => (
                  <div key={window} className="flex items-center gap-2">
                    <Checkbox
                      checked={settings.time_windows.includes(window)}
                      onCheckedChange={() => toggleTimeWindow(window)}
                    />
                    <span className="text-sm capitalize">
                      {window}
                      {window === 'morning' && ' (6am-12pm)'}
                      {window === 'afternoon' && ' (12pm-6pm)'}
                      {window === 'evening' && ' (6pm-12am)'}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Save Button */}
      <Button
        onClick={saveSettings}
        disabled={saving}
        className="w-full bg-purple-600 hover:bg-purple-700"
      >
        {saving ? (
          <>
            <Loader2 className="w-4 h-4 mr-2 animate-spin" />
            Saving...
          </>
        ) : (
          'Save Automation Settings'
        )}
      </Button>
    </div>
  );
}