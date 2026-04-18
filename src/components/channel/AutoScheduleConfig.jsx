import React, { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { Clock, Play, AlertCircle } from 'lucide-react';

export default function AutoScheduleConfig({ channel, onSave, isSaving }) {
  const [enabled, setEnabled] = useState(channel?.autoScheduleEnabled || false);
  const [intervalHours, setIntervalHours] = useState(channel?.autoScheduleIntervalHours || 3);
  const [windowStart, setWindowStart] = useState(channel?.autoScheduleWindowStart || '08:00');
  const [windowEnd, setWindowEnd] = useState(channel?.autoScheduleWindowEnd || '22:00');
  const [hasChanges, setHasChanges] = useState(false);

  const intervalOptions = [
    { value: 1, label: '1 hour' },
    { value: 2, label: '2 hours' },
    { value: 3, label: '3 hours' },
    { value: 4, label: '4 hours' },
    { value: 6, label: '6 hours' },
  ];

  const handleToggleEnabled = (checked) => {
    setEnabled(checked);
    setHasChanges(true);
  };

  const handleIntervalChange = (value) => {
    setIntervalHours(Number(value));
    setHasChanges(true);
  };

  const handleWindowStartChange = (e) => {
    setWindowStart(e.target.value);
    setHasChanges(true);
  };

  const handleWindowEndChange = (e) => {
    setWindowEnd(e.target.value);
    setHasChanges(true);
  };

  const handleSave = async () => {
    await onSave({
      autoScheduleEnabled: enabled,
      autoScheduleIntervalHours: intervalHours,
      autoScheduleWindowStart: windowStart,
      autoScheduleWindowEnd: windowEnd,
    });
    setHasChanges(false);
  };

  const nextRuns = calculateNextRuns(intervalHours, windowStart, windowEnd, channel?.timezone || 'America/Chicago');

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <CardTitle className="flex items-center gap-2">
            <Clock className="w-5 h-5" />
            Auto-Schedule v2
          </CardTitle>
          <Switch
            checked={enabled}
            onCheckedChange={handleToggleEnabled}
          />
        </div>
        <p className="text-sm text-gray-600 mt-2">
          {enabled ? 
            'Automatically generates and publishes bytes throughout the day' : 
            'Manual mode - click "Generate Today\'s Drafts" to create content'
          }
        </p>
      </CardHeader>

      <CardContent className="space-y-6">
        {/* Interval Selection */}
        <div>
          <label className="text-sm font-semibold text-gray-900 block mb-2">
            Run every
          </label>
          <Select value={String(intervalHours)} onValueChange={handleIntervalChange} disabled={!enabled}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {intervalOptions.map(opt => (
                <SelectItem key={opt.value} value={String(opt.value)}>
                  {opt.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {/* Time Window */}
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="text-sm font-semibold text-gray-900 block mb-2">
              Start Time
            </label>
            <Input
              type="time"
              value={windowStart}
              onChange={handleWindowStartChange}
              disabled={!enabled}
            />
          </div>
          <div>
            <label className="text-sm font-semibold text-gray-900 block mb-2">
              End Time
            </label>
            <Input
              type="time"
              value={windowEnd}
              onChange={handleWindowEndChange}
              disabled={!enabled}
            />
          </div>
        </div>

        {/* Preview Next Runs */}
        {enabled && nextRuns.length > 0 && (
          <div className="p-3 bg-blue-50 border border-blue-200 rounded-lg">
            <p className="text-sm font-semibold text-blue-900 mb-2">Expected runs today:</p>
            <div className="flex flex-wrap gap-2">
              {nextRuns.map((time, idx) => (
                <Badge key={idx} variant="outline" className="bg-white text-blue-700">
                  {time}
                </Badge>
              ))}
            </div>
          </div>
        )}

        {/* Warning */}
        {enabled && !channel?.source_provider_ids?.length && (
          <div className="p-3 bg-orange-50 border border-orange-200 rounded-lg flex gap-2">
            <AlertCircle className="w-4 h-4 text-orange-600 flex-shrink-0 mt-0.5" />
            <p className="text-sm text-orange-800">
              Auto-schedule is enabled but no sources are configured. Drafts won't generate until sources are added.
            </p>
          </div>
        )}

        {/* Save Button */}
        <div className="border-t pt-4">
          <Button
            onClick={handleSave}
            disabled={!hasChanges || isSaving}
            className="w-full"
          >
            {isSaving ? 'Saving...' : 'Save Auto-Schedule Settings'}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

function calculateNextRuns(intervalHours, windowStart, windowEnd, timezone) {
  const times = [];
  const [startH, startM] = windowStart.split(':').map(Number);
  const [endH, endM] = windowEnd.split(':').map(Number);
  
  let currentHour = startH;
  const startMinutes = startH * 60 + startM;
  const endMinutes = endH * 60 + endM;
  
  while (currentHour * 60 <= endMinutes) {
    const currentMinutes = currentHour * 60;
    if (currentMinutes >= startMinutes && currentMinutes <= endMinutes) {
      times.push(`${String(currentHour).padStart(2, '0')}:00`);
    }
    currentHour += intervalHours;
  }
  
  return times;
}