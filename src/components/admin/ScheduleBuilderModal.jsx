import React, { useState, useEffect } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { Badge } from '@/components/ui/badge';
import { X, Plus, Sparkles, Clock, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { base44 } from '@/api/base44Client';

export default function ScheduleBuilderModal({ channel, isOpen, onClose, onSuccess }) {
  const [useAutoCount, setUseAutoCount] = useState(true);
  const [slots, setSlots] = useState([]);
  const [windowStart, setWindowStart] = useState('08:00');
  const [windowEnd, setWindowEnd] = useState('20:00');
  const [allowPastTimes, setAllowPastTimes] = useState(false);
  const [saving, setSaving] = useState(false);

  const TIMEZONE = 'America/Chicago';
  const maxSlots = 12;

  useEffect(() => {
    if (isOpen && channel) {
      // Initialize with default slots
      const defaultCount = channel.posts_per_day || 5;
      generateEvenSlots(defaultCount);
    }
  }, [isOpen, channel]);

  const generateEvenSlots = (count) => {
    const [startH, startM] = windowStart.split(':').map(Number);
    const [endH, endM] = windowEnd.split(':').map(Number);
    
    const startMinutes = startH * 60 + startM;
    const endMinutes = endH * 60 + endM;
    const totalMinutes = endMinutes - startMinutes;
    const interval = totalMinutes / count;

    const newSlots = [];
    for (let i = 0; i < count; i++) {
      const slotMinutes = Math.floor(startMinutes + (interval * i));
      const hours = Math.floor(slotMinutes / 60);
      const minutes = slotMinutes % 60;
      
      newSlots.push({
        id: Date.now() + i,
        time: `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`,
      });
    }
    
    setSlots(newSlots);
  };

  const addSlot = () => {
    if (slots.length >= maxSlots) {
      toast.error(`Maximum ${maxSlots} slots allowed`);
      return;
    }
    
    setSlots([...slots, {
      id: Date.now(),
      time: '12:00',
    }]);
  };

  const removeSlot = (id) => {
    setSlots(slots.filter(s => s.id !== id));
  };

  const updateSlotTime = (id, newTime) => {
    setSlots(slots.map(s => s.id === id ? { ...s, time: newTime } : s));
  };

  const validateSlots = () => {
    const errors = [];
    
    if (slots.length === 0) {
      errors.push('At least one time slot is required');
    }

    // Check duplicates
    const times = slots.map(s => s.time);
    const duplicates = times.filter((time, idx) => times.indexOf(time) !== idx);
    if (duplicates.length > 0) {
      errors.push(`Duplicate times: ${duplicates.join(', ')}`);
    }

    // Check past times
    if (!allowPastTimes) {
      const now = new Date();
      const currentTime = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
      
      const pastTimes = slots.filter(s => s.time < currentTime).map(s => s.time);
      if (pastTimes.length > 0) {
        errors.push(`Past times not allowed: ${pastTimes.join(', ')}`);
      }
    }

    return errors;
  };

  const handleSave = async () => {
    const errors = validateSlots();
    if (errors.length > 0) {
      toast.error(errors[0]);
      return;
    }

    setSaving(true);
    try {
      const response = await base44.functions.invoke('createChannelSchedule', {
        channel_id: channel.id,
        timezone: TIMEZONE,
        slots: slots.map(s => ({
          time: s.time,
        })),
      });

      if (response.data?.ok) {
        toast.success(`✅ Schedule saved: ${slots.length} slots`);
        onSuccess();
        onClose();
      } else {
        throw new Error(response.data?.message || 'Failed to save schedule');
      }
    } catch (error) {
      console.error('Save schedule error:', error);
      toast.error('Failed to save schedule: ' + error.message);
    } finally {
      setSaving(false);
    }
  };

  const formatTime12h = (time24) => {
    const [h, m] = time24.split(':').map(Number);
    const period = h >= 12 ? 'PM' : 'AM';
    const h12 = h === 0 ? 12 : h > 12 ? h - 12 : h;
    return `${h12}:${String(m).padStart(2, '0')} ${period}`;
  };

  if (!channel) return null;

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Today's Schedule — {channel.display_name}</DialogTitle>
          <p className="text-sm text-gray-500">
            Choose when bytes should auto-generate (and publish if enabled).
          </p>
        </DialogHeader>

        <div className="space-y-6">
          {/* Timezone */}
          <div className="bg-blue-50 border border-blue-200 rounded-lg p-3">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-gray-700">Timezone</span>
              <Badge variant="outline">
                {TIMEZONE} (CT)
              </Badge>
            </div>
          </div>

          {/* Use Auto Count */}
          <div className="flex items-center justify-between py-2 px-3 bg-gray-50 rounded-lg">
            <div>
              <span className="text-sm font-medium text-gray-700">Use Auto-Schedule Count</span>
              <p className="text-xs text-gray-500">
                {channel.posts_per_day || 5} slots per day
              </p>
            </div>
            <Switch 
              checked={useAutoCount} 
              onCheckedChange={(checked) => {
                setUseAutoCount(checked);
                if (checked) {
                  generateEvenSlots(channel.posts_per_day || 5);
                }
              }}
            />
          </div>

          {/* Window Helper */}
          <div className="border rounded-lg p-4 space-y-3">
            <h4 className="text-sm font-semibold text-gray-900">Window & Pacing</h4>
            
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs text-gray-600 mb-1 block">Window Start</label>
                <Input
                  type="time"
                  value={windowStart}
                  onChange={(e) => setWindowStart(e.target.value)}
                  className="text-sm"
                />
              </div>
              <div>
                <label className="text-xs text-gray-600 mb-1 block">Window End</label>
                <Input
                  type="time"
                  value={windowEnd}
                  onChange={(e) => setWindowEnd(e.target.value)}
                  className="text-sm"
                />
              </div>
            </div>

            <div className="flex gap-2">
              <Button
                onClick={() => generateEvenSlots(slots.length || (channel.posts_per_day || 5))}
                variant="outline"
                size="sm"
                className="flex-1"
              >
                <Sparkles className="w-4 h-4 mr-1" />
                Suggest Times
              </Button>
              <Button
                onClick={() => setSlots([])}
                variant="outline"
                size="sm"
                className="flex-1"
              >
                Clear All
              </Button>
            </div>
          </div>

          {/* Slots */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-semibold text-gray-900">
                Time Slots ({slots.length}/{maxSlots})
              </h4>
              <Button
                onClick={addSlot}
                disabled={slots.length >= maxSlots || useAutoCount}
                variant="outline"
                size="sm"
              >
                <Plus className="w-4 h-4 mr-1" />
                Add Slot
              </Button>
            </div>

            {slots.length === 0 ? (
              <div className="text-center py-8 bg-gray-50 rounded-lg border-2 border-dashed border-gray-300">
                <Clock className="w-8 h-8 text-gray-400 mx-auto mb-2" />
                <p className="text-sm text-gray-500">No slots added yet</p>
                <Button onClick={addSlot} variant="link" size="sm" className="mt-2">
                  Add your first slot
                </Button>
              </div>
            ) : (
              <div className="space-y-2 max-h-[300px] overflow-y-auto">
                {slots.sort((a, b) => a.time.localeCompare(b.time)).map((slot, idx) => (
                  <div key={slot.id} className="flex items-center gap-3 p-3 bg-white border rounded-lg">
                    <span className="text-xs font-semibold text-gray-500 w-8">
                      #{idx + 1}
                    </span>
                    <Input
                      type="time"
                      value={slot.time}
                      onChange={(e) => updateSlotTime(slot.id, e.target.value)}
                      className="flex-1"
                    />
                    <Badge variant="outline" className="w-24">
                      {formatTime12h(slot.time)}
                    </Badge>
                    <Button
                      onClick={() => removeSlot(slot.id)}
                      disabled={useAutoCount}
                      variant="ghost"
                      size="sm"
                      className="text-red-600 hover:text-red-700 hover:bg-red-50"
                    >
                      <X className="w-4 h-4" />
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Allow Past Times */}
          <div className="flex items-center justify-between py-2 px-3 bg-yellow-50 rounded-lg border border-yellow-200">
            <span className="text-sm font-medium text-gray-700">Allow Past Times</span>
            <Switch 
              checked={allowPastTimes} 
              onCheckedChange={setAllowPastTimes}
            />
          </div>

          {/* Actions */}
          <div className="flex gap-3 pt-4 border-t">
            <Button
              onClick={onClose}
              variant="outline"
              className="flex-1"
              disabled={saving}
            >
              Cancel
            </Button>
            <Button
              onClick={handleSave}
              disabled={saving || slots.length === 0}
              className="flex-1 bg-green-600 hover:bg-green-700"
            >
              {saving ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  Saving Schedule...
                </>
              ) : (
                'Save Today\'s Schedule'
              )}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}