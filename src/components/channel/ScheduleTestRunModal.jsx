import React, { useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Clock, Zap, AlertCircle } from 'lucide-react';

export default function ScheduleTestRunModal({ isOpen, onClose, channel, onSchedule }) {
  const [timing, setTiming] = useState('10m');
  const [customTime, setCustomTime] = useState('');
  const [action, setAction] = useState('generate_and_publish');
  const [draftCount, setDraftCount] = useState(1);
  const [isScheduling, setIsScheduling] = useState(false);

  const quickOptions = [
    { value: '10m', label: '+10 minutes', minutes: 10 },
    { value: '30m', label: '+30 minutes', minutes: 30 },
    { value: '1h', label: '+1 hour', minutes: 60 },
    { value: '3h', label: '+3 hours', minutes: 180 },
  ];

  const calculateRunAt = () => {
    if (timing === 'custom' && customTime) {
      return new Date(customTime).toISOString();
    }
    
    const option = quickOptions.find(o => o.value === timing);
    if (option) {
      const runAt = new Date();
      runAt.setMinutes(runAt.getMinutes() + option.minutes);
      return runAt.toISOString();
    }
    
    return null;
  };

  const handleSchedule = async () => {
    const runAt = calculateRunAt();
    if (!runAt) {
      return;
    }

    setIsScheduling(true);
    try {
      await onSchedule({
        channelId: channel.id,
        runAt,
        action,
        draftCount,
      });
      onClose();
    } catch (error) {
      console.error('Failed to schedule run:', error);
    } finally {
      setIsScheduling(false);
    }
  };

  const runAt = calculateRunAt();
  const runAtDisplay = runAt ? new Date(runAt).toLocaleString() : '';

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Clock className="w-5 h-5" />
            Schedule Test Run
          </DialogTitle>
          <DialogDescription>
            Test auto-generation for {channel?.display_name}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-6 py-4">
          {/* When */}
          <div>
            <Label className="text-sm font-semibold mb-3 block">When</Label>
            <RadioGroup value={timing} onValueChange={setTiming}>
              <div className="space-y-2">
                {quickOptions.map(opt => (
                  <div key={opt.value} className="flex items-center space-x-2">
                    <RadioGroupItem value={opt.value} id={opt.value} />
                    <Label htmlFor={opt.value} className="font-normal cursor-pointer">
                      {opt.label}
                    </Label>
                  </div>
                ))}
                <div className="flex items-center space-x-2">
                  <RadioGroupItem value="custom" id="custom" />
                  <Label htmlFor="custom" className="font-normal cursor-pointer flex-1">
                    Custom time
                  </Label>
                  {timing === 'custom' && (
                    <Input
                      type="datetime-local"
                      value={customTime}
                      onChange={(e) => setCustomTime(e.target.value)}
                      className="w-48"
                    />
                  )}
                </div>
              </div>
            </RadioGroup>
          </div>

          {/* What */}
          <div>
            <Label className="text-sm font-semibold mb-3 block">Action</Label>
            <RadioGroup value={action} onValueChange={setAction}>
              <div className="space-y-2">
                <div className="flex items-center space-x-2">
                  <RadioGroupItem value="generate_only" id="generate_only" />
                  <Label htmlFor="generate_only" className="font-normal cursor-pointer">
                    Generate draft only
                  </Label>
                </div>
                <div className="flex items-center space-x-2">
                  <RadioGroupItem value="generate_and_publish" id="generate_and_publish" />
                  <Label htmlFor="generate_and_publish" className="font-normal cursor-pointer flex items-center gap-2">
                    Generate + Auto-Publish
                    <Badge variant="outline" className="text-xs">
                      <Zap className="w-3 h-3 mr-1" />
                      Recommended
                    </Badge>
                  </Label>
                </div>
              </div>
            </RadioGroup>
          </div>

          {/* Draft Count */}
          <div>
            <Label className="text-sm font-semibold mb-2 block">Draft Count</Label>
            <div className="flex items-center gap-2">
              <Input
                type="number"
                min="1"
                max="3"
                value={draftCount}
                onChange={(e) => setDraftCount(Math.min(3, Math.max(1, parseInt(e.target.value) || 1)))}
                className="w-20"
              />
              <span className="text-sm text-gray-600">(1-3 for testing)</span>
            </div>
          </div>

          {/* Preview */}
          {runAtDisplay && (
            <div className="p-3 bg-blue-50 border border-blue-200 rounded-lg">
              <p className="text-sm text-blue-900 font-medium">
                Will run at: {runAtDisplay}
              </p>
            </div>
          )}

          {/* Warning */}
          {!channel?.source_provider_ids?.length && (
            <div className="p-3 bg-orange-50 border border-orange-200 rounded-lg flex gap-2">
              <AlertCircle className="w-4 h-4 text-orange-600 flex-shrink-0 mt-0.5" />
              <p className="text-sm text-orange-800">
                No sources configured. Generation will fail until sources are added.
              </p>
            </div>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            onClick={handleSchedule}
            disabled={isScheduling || !runAtDisplay}
            className="bg-[#2BB3BB] hover:bg-[#229A9A]"
          >
            {isScheduling ? 'Scheduling...' : 'Schedule Run'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}