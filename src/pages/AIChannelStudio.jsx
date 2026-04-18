import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { base44 } from '@/api/base44Client';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Radio, Settings, PlayCircle, FileText, Loader2, Edit2, Check, X, RefreshCw, AlertCircle, Clock } from 'lucide-react';
import { toast } from 'sonner';
import { createPageUrl } from '../utils';
import ChannelSettingsModal from '../components/channel/ChannelSettingsModal';
import ScheduleLogsModal from '../components/channel/ScheduleLogsModal';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { motion } from 'framer-motion';
import ScheduleTimesDisplay from '../components/channel/ScheduleTimesDisplay';

export default function AIChannelStudio() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [settingsChannelId, setSettingsChannelId] = useState(null);
  const [editingTargetChannel, setEditingTargetChannel] = useState(null);
  const [targetValue, setTargetValue] = useState('');
  const [logsChannelId, setLogsChannelId] = useState(null);
  const [currentTime, setCurrentTime] = useState(new Date());
  const [isPublishingAll, setIsPublishingAll] = useState(false);

  // Update current time every minute for reactive scheduling display
  React.useEffect(() => {
    const interval = setInterval(() => {
      setCurrentTime(new Date());
    }, 60000); // Update every 60 seconds

    return () => clearInterval(interval);
  }, []);

  // Client-side nudge: trigger worker every 30s while page is open
  React.useEffect(() => {
    const nudgeWorker = async () => {
      try {
        await base44.functions.invoke('processScheduledRuns', {});
      } catch (err) {
        console.error('Worker nudge failed:', err);
      }
    };

    // Run immediately on mount
    nudgeWorker();

    // Run every 30 seconds
    const interval = setInterval(nudgeWorker, 30000);

    return () => clearInterval(interval);
  }, []);

  const { data: user } = useQuery({
    queryKey: ['currentUser'],
    queryFn: () => base44.auth.me(),
    retry: false,
  });

  const { data: channels = [], isLoading, refetch } = useQuery({
    queryKey: ['aiChannels'],
    queryFn: () => base44.entities.AiChannel.list('-created_date'),
  });

  const { data: allDrafts = [], isLoading: isDraftsLoading } = useQuery({
    queryKey: ['drafts'],
    queryFn: () => base44.entities.Draft.list('-created_date', 1000),
    staleTime: 2000,
    gcTime: 5000,
  });

  const { data: scheduledRuns = [], refetch: refetchRuns } = useQuery({
    queryKey: ['scheduledRuns'],
    queryFn: () => base44.entities.ScheduledRun.list('-created_date', 100),
    refetchInterval: 5000, // Refresh every 5s to show updates
  });

  const { data: scheduleRuns = [] } = useQuery({
    queryKey: ['scheduleRuns'],
    queryFn: () => base44.entities.ScheduleRun.list('-created_date', 100),
    refetchInterval: 5000,
  });

  const { data: scheduleSnapshots = [] } = useQuery({
    queryKey: ['scheduleSnapshots'],
    queryFn: async () => {
      const today = new Date().toISOString().split('T')[0];
      return base44.entities.AiChannelScheduleDay.filter({ date_local: today });
    },
    refetchInterval: 10000,
  });

  const { data: channelSchedules = [] } = useQuery({
    queryKey: ['channelSchedules'],
    queryFn: () => base44.entities.ChannelSchedule.list(),
    refetchInterval: 10000, // Refresh every 10s
  });

  const { data: appSettings } = useQuery({
    queryKey: ['appSettings'],
    queryFn: async () => {
      const settings = await base44.entities.AppSettings.filter({});
      return settings.length > 0 ? settings[0] : null;
    },
    refetchInterval: 10000,
  });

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

  const updateTargetMutation = useMutation({
    mutationFn: async ({ channelId, newTarget }) => {
      if (newTarget < 0 || newTarget > 50) {
        throw new Error('Target must be between 0 and 50');
      }
      await base44.entities.AiChannel.update(channelId, {
        daily_draft_count: newTarget,
      });
      return { channelId, newTarget };
    },
    onSuccess: (data) => {
      toast.success('Daily target updated');
      queryClient.invalidateQueries({ queryKey: ['aiChannels'] });
      setEditingTargetChannel(null);
      setTargetValue('');
    },
    onError: (error) => {
      toast.error(`Failed: ${error.message}`);
    },
  });

  const updateVoiceMutation = useMutation({
    mutationFn: async ({ channelId, voiceId }) => {
      await base44.entities.AiChannel.update(channelId, {
        tts_voice_id: voiceId,
      });
      return { channelId, voiceId };
    },
    onSuccess: () => {
      toast.success('Voice saved');
      queryClient.invalidateQueries({ queryKey: ['aiChannels'] });
    },
    onError: (error) => {
      toast.error(`Failed: ${error.message}`);
      queryClient.invalidateQueries({ queryKey: ['aiChannels'] });
    },
  });

  const scheduleTestRunMutation = useMutation({
    mutationFn: async ({ channelId }) => {
      // Get or create channel schedule
      let schedule = channelSchedules.find(s => s.channelId === channelId);
      
      const testRunTime = new Date(Date.now() + 2 * 60 * 1000); // 2 minutes from now
      
      if (schedule) {
        // Update existing schedule
        await base44.entities.ChannelSchedule.update(schedule.id, {
          nextRunAtUtc: testRunTime.toISOString(),
        });
      } else {
        // Create new schedule
        const channel = channels.find(c => c.id === channelId);
        await base44.entities.ChannelSchedule.create({
          channelId,
          isEnabled: true,
          timezone: channel.timezone || 'America/Chicago',
          windowStartLocal: '09:00',
          windowEndLocal: '17:00',
          targetPerDay: channel.daily_draft_count || 5,
          nextRunAtUtc: testRunTime.toISOString(),
        });
      }
      
      return { testRunTime };
    },
    onSuccess: (data) => {
      const timeStr = data.testRunTime.toLocaleTimeString('en-US', {
        hour: 'numeric',
        minute: '2-digit',
        hour12: true,
      });
      toast.success(`Test scheduled for ${timeStr}`);
      queryClient.invalidateQueries({ queryKey: ['channelSchedules'] });
    },
    onError: (error) => {
      toast.error(`Failed: ${error.message}`);
    },
  });

  const cancelScheduledRunMutation = useMutation({
    mutationFn: async (runId) => {
      const response = await base44.functions.invoke('cancelScheduledRun', { runId });
      return response.data;
    },
    onSuccess: () => {
      toast.success('Scheduled run cancelled');
      queryClient.invalidateQueries({ queryKey: ['scheduledRuns'] });
    },
    onError: (error) => {
      toast.error(`Failed: ${error.message}`);
    },
  });

  const resetScheduleMutation = useMutation({
    mutationFn: async (channelId) => {
      const channel = channels.find(c => c.id === channelId);
      if (!channel) throw new Error('Channel not found');

      // Delete existing snapshot for today
      const today = new Date().toISOString().split('T')[0];
      const snapshots = await base44.entities.AiChannelScheduleDay.filter({
        channel_id: channelId,
        date_local: today,
      });
      
      if (snapshots.length > 0) {
        await base44.entities.AiChannelScheduleDay.delete(snapshots[0].id);
      }

      // Calculate new times from now onwards
      const now = new Date();
      const channelTz = channel.timezone || 'America/Chicago';
      const nowInTz = new Date(now.toLocaleString('en-US', { timeZone: channelTz }));
      
      // Parse window end time
      const windowEnd = channel.autoScheduleWindowEnd || '22:00';
      const [endHour, endMin] = windowEnd.split(':').map(Number);
      const windowEndTime = new Date(nowInTz);
      windowEndTime.setHours(endHour, endMin, 0, 0);

      // Calculate 5 evenly spaced times from now to window end
      const plannedTimes = [];
      const targetCount = channel.daily_draft_count || 5;
      const timeRange = windowEndTime - nowInTz;
      
      for (let i = 0; i < targetCount; i++) {
        const offset = (timeRange / targetCount) * (i + 1);
        const slotTime = new Date(nowInTz.getTime() + offset);
        
        // Convert back to UTC
        const slotTimeStr = slotTime.toLocaleString('en-US', { timeZone: channelTz });
        const slotTimeUTC = new Date(slotTimeStr);
        plannedTimes.push(slotTimeUTC.toISOString());
      }

      // Create new snapshot with fresh times
      await base44.entities.AiChannelScheduleDay.create({
        channel_id: channelId,
        date_local: today,
        timezone: channelTz,
        planned_count: targetCount,
        published_count: 0,
        ready_count: 0,
        status: 'planning',
        planned_times: plannedTimes,
        last_checked_at: new Date().toISOString(),
      });
      
      return true;
    },
    onSuccess: () => {
      toast.success('Schedule reset from current time');
      queryClient.invalidateQueries({ queryKey: ['scheduleSnapshots'] });
    },
    onError: (error) => {
      toast.error(`Failed: ${error.message}`);
    },
  });

  const generateDraftsMutation = useMutation({
    mutationFn: async (channelId) => {
      const response = await base44.functions.invoke('generateTodaysDrafts', {
        channel_id: channelId,
      });
      
      if (!response.data?.ok) {
        throw new Error(response.data?.error || 'Failed to generate drafts');
      }
      
      return response.data;
    },
    onSuccess: (data, channelId) => {
      toast.success(`Generated + Scheduled (${data.scheduled_count})`);
      queryClient.invalidateQueries({ queryKey: ['drafts'] });
      queryClient.invalidateQueries({ queryKey: ['scheduleRuns'] });
      queryClient.invalidateQueries({ queryKey: ['aiChannels'] });
    },
    onError: (error) => {
      if (error.message.includes('Schedule already exists')) {
        toast.error('Already scheduled today. Check "Planned posts" below.');
      } else {
        toast.error(`Failed: ${error.message}`);
      }
    },
  });

  const totalReadyDrafts = allDrafts.filter(d => d.status === 'ready').length;

  const handlePublishAll = async () => {
    if (!totalReadyDrafts) return;
    setIsPublishingAll(true);
    try {
      const response = await base44.functions.invoke('publishAllReadyBytes', {});
      const data = response.data;
      if (data?.ok) {
        toast.success(`Published ${data.publishedCount} of ${data.totalFound} ready bytes!`);
        queryClient.invalidateQueries({ queryKey: ['drafts'] });
        queryClient.invalidateQueries({ queryKey: ['aiChannels'] });
      } else {
        toast.error(`Error: ${data?.error || 'Unknown error'}`);
      }
    } catch (err) {
      toast.error(`Failed: ${err.message}`);
    } finally {
      setIsPublishingAll(false);
    }
  };

  const getDraftsToday = (channelId, channel) => {
    // Get today in channel timezone
    const now = new Date();
    const channelTimezone = channel?.timezone || 'America/Chicago';
    const todayInTz = new Date(now.toLocaleString('en-US', { timeZone: channelTimezone }));
    const dateKeyInTz = todayInTz.toISOString().split('T')[0];
    
    // Count published bytes where publishedAt falls within the day in channel timezone
    const publishedToday = allDrafts.filter(d => {
      if (d.channel_id !== channelId || d.status !== 'published') return false;
      if (!d.publishedAt) return false;
      
      // Check if publishedAt is within today's date in channel timezone
      const publishDate = new Date(d.publishedAt);
      const publishDateInTz = new Date(publishDate.toLocaleString('en-US', { timeZone: channelTimezone }));
      const publishDateKey = publishDateInTz.toISOString().split('T')[0];
      
      return publishDateKey === dateKeyInTz;
    }).length;
    
    return Math.min(publishedToday, 5); // Cap at 5
  };

  const isGenerating = (channelId) => {
    const twoMinutesAgo = new Date(Date.now() - 2 * 60 * 1000).toISOString();
    return allDrafts.some(d => 
      d.channelId === channelId && 
      ['processing', 'queued'].includes(d.status) &&
      d.updated_date > twoMinutesAgo
    );
  };

  const getScheduledRun = (channelId) => {
    return scheduledRuns.find(r => 
      r.channel_id === channelId && 
      ['scheduled', 'running'].includes(r.status)
    );
  };

  const getTodaysSchedule = (channelId) => {
    return scheduleSnapshots.find(s => s.channel_id === channelId);
  };

  const ensureAndGetSnapshot = async (channelId) => {
    try {
      await base44.functions.invoke('ensureDailyScheduleSnapshot', { channel_id: channelId });
      queryClient.invalidateQueries({ queryKey: ['scheduleSnapshots'] });
    } catch (error) {
      console.error('Failed to ensure snapshot:', error);
    }
  };

  const getChannelSchedule = (channelId) => {
    return channelSchedules.find(s => s.channelId === channelId);
  };

  // Clear stuck drafts on mount
  React.useEffect(() => {
    base44.functions.invoke('clearStuckDrafts', {}).catch(console.error);
    // Run legacy cleanup once
    base44.functions.invoke('resetLegacyDrafts', {}).catch(console.error);
  }, []);

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <Loader2 className="w-8 h-8 animate-spin text-[#2BB3BB]" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 p-6">
      <div className="max-w-7xl mx-auto">
        <div className="mb-8 flex items-start justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold text-gray-900 mb-2">AI Channel Studio</h1>
            <p className="text-gray-600">Manage AI-powered content channels and draft generation</p>
          </div>
          <Button
            onClick={handlePublishAll}
            disabled={isPublishingAll || totalReadyDrafts === 0}
            className="bg-[#FF6B35] hover:bg-[#E85A28] text-white flex-shrink-0"
          >
            {isPublishingAll ? (
              <>
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                Publishing...
              </>
            ) : (
              <>
                <PlayCircle className="w-4 h-4 mr-2" />
                Publish All Ready ({totalReadyDrafts})
              </>
            )}
          </Button>
        </div>

        {channels.length === 0 ? (
          <Card>
            <CardContent className="py-12 text-center">
              <Radio className="w-12 h-12 mx-auto mb-4 text-gray-400" />
              <p className="text-gray-600">No AI channels created yet</p>
            </CardContent>
          </Card>
        ) : (
          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {channels.map((channel) => {
              const draftsToday = getDraftsToday(channel.id, channel);
              const targetDaily = channel.daily_draft_count || 5;
              const isGeneratingDrafts = generateDraftsMutation.isPending && generateDraftsMutation.variables === channel.id;
              const hasActiveGeneration = isGenerating(channel.id);
              const targetMet = draftsToday >= targetDaily;
              const isEditingTarget = editingTargetChannel === channel.id;
              const scheduledRun = getScheduledRun(channel.id);
              const todaysSchedule = getTodaysSchedule(channel.id);
              const channelSchedule = getChannelSchedule(channel.id);
              const missing = Math.max(0, targetDaily - draftsToday);

              const handleStartEdit = () => {
                setEditingTargetChannel(channel.id);
                setTargetValue(String(targetDaily));
              };

              const handleSaveTarget = () => {
                const newTarget = parseInt(targetValue, 10);
                if (!isNaN(newTarget)) {
                  updateTargetMutation.mutate({ channelId: channel.id, newTarget });
                }
              };

              const handleCancelEdit = () => {
                setEditingTargetChannel(null);
                setTargetValue('');
              };

              const handleKeyDown = (e) => {
                if (e.key === 'Enter') {
                  handleSaveTarget();
                } else if (e.key === 'Escape') {
                  handleCancelEdit();
                }
              };

              return (
                <Card key={channel.id} className="hover:shadow-lg transition-shadow">
                  <CardHeader>
                    <div className="flex items-start justify-between">
                      <div className="flex items-center gap-3">
                        <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-[#2BB3BB] to-[#FF6B35] flex items-center justify-center">
                          <Radio className="w-6 h-6 text-white" />
                        </div>
                        <div>
                          <CardTitle className="text-lg">{channel.display_name}</CardTitle>
                          <p className="text-sm text-gray-500">@{channel.handle}</p>
                        </div>
                      </div>
                      <div className="flex gap-2">
                        <Badge variant={channel.active ? 'default' : 'secondary'}>
                          {channel.active ? 'Active' : 'Inactive'}
                        </Badge>
                        {channel.content_style === 'comedy' && (
                          <Badge className="bg-orange-100 text-orange-700 border-orange-200">
                            😂 Comedy
                          </Badge>
                        )}
                      </div>
                    </div>
                  </CardHeader>

                  <CardContent className="space-y-4">
                    {/* Stats + Daily Guarantee */}
                    <div className="space-y-3 p-3 bg-gray-50 rounded-lg">
                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <TooltipProvider>
                            <Tooltip>
                              <TooltipTrigger asChild>
                                <p className="text-xs text-gray-500 mb-1 cursor-help">Target Daily</p>
                              </TooltipTrigger>
                              <TooltipContent>
                                <p className="text-xs">How many bytes this channel will publish per day</p>
                              </TooltipContent>
                            </Tooltip>
                          </TooltipProvider>
                          {isEditingTarget ? (
                            <div className="flex items-center gap-1">
                              <input
                                type="number"
                                min="0"
                                max="50"
                                value={targetValue}
                                onChange={(e) => setTargetValue(e.target.value)}
                                onKeyDown={handleKeyDown}
                                onBlur={handleSaveTarget}
                                autoFocus
                                className="w-16 h-8 px-2 text-lg font-semibold text-gray-900 border border-[#2BB3BB] rounded focus:outline-none focus:ring-2 focus:ring-[#2BB3BB]"
                              />
                              <button
                                onClick={handleSaveTarget}
                                className="p-1 hover:bg-green-100 rounded"
                              >
                                <Check className="w-4 h-4 text-green-600" />
                              </button>
                              <button
                                onClick={handleCancelEdit}
                                className="p-1 hover:bg-red-100 rounded"
                              >
                                <X className="w-4 h-4 text-red-600" />
                              </button>
                            </div>
                          ) : (
                            <div className="flex items-center gap-2 group">
                              <motion.p
                                key={targetDaily}
                                initial={{ scale: 1 }}
                                animate={{ scale: [1, 1.1, 1] }}
                                transition={{ duration: 0.3 }}
                                className="text-lg font-semibold text-gray-900"
                              >
                                {targetDaily}
                              </motion.p>
                              <button
                                onClick={handleStartEdit}
                                className="opacity-0 group-hover:opacity-100 transition-opacity p-1 hover:bg-gray-200 rounded"
                              >
                                <Edit2 className="w-3 h-3 text-gray-500" />
                              </button>
                            </div>
                          )}
                        </div>
                        <div>
                          <p className="text-xs text-gray-500 mb-1">Published Today</p>
                          <p className="text-lg font-semibold text-[#2BB3BB]">
                            {isDraftsLoading ? '0' : draftsToday}
                            <span className="text-sm text-gray-400"> / {targetDaily}</span>
                          </p>
                        </div>
                      </div>

                      {/* Daily Guarantee Status */}
                      <div className="flex items-center justify-between pt-2 border-t border-gray-200">
                        <div className="flex items-center gap-2">
                          <Badge className="bg-emerald-100 text-emerald-700 border-emerald-200">
                            ✓ Guarantee ON
                          </Badge>
                          <span className="text-xs text-gray-600 font-medium">{targetDaily}/day</span>
                        </div>
                        {missing > 0 && (
                          <span className="text-xs text-orange-600 font-medium">
                            Behind by {missing} — catching up
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Source Status */}
                    {channel.source_provider_ids?.length > 0 ? (
                      <div className="flex items-center gap-2 p-2 bg-green-50 border border-green-200 rounded-lg">
                        <Badge variant="outline" className="bg-green-50 text-green-700 border-green-200">
                          🟢 {channel.source_provider_ids.length} sources
                        </Badge>
                        <span className="text-xs text-green-700 font-medium">Ready to generate</span>
                      </div>
                    ) : (
                      <div className="flex items-center gap-2 p-2 bg-red-50 border border-red-200 rounded-lg">
                        <span className="text-xs text-red-700 font-semibold">❌ Draft generation is blocked until sources are configured</span>
                      </div>
                    )}

                    {/* Voice Selector */}
                    <div className="space-y-2">
                      <label className="text-xs font-medium text-gray-700">Voice</label>
                      <select
                        value={channel.tts_voice_id || 'en-US-Chirp3-HD-Achird'}
                        onChange={(e) => updateVoiceMutation.mutate({ channelId: channel.id, voiceId: e.target.value })}
                        className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#2BB3BB] focus:border-transparent"
                      >
                        <optgroup label="Female (14)">
                          {ttsVoices.filter(v => v.gender === 'female').map((voice) => (
                            <option key={voice.id} value={voice.voice_id}>
                              {voice.voice_name} (Female)
                            </option>
                          ))}
                        </optgroup>
                        <optgroup label="Male (16)">
                          {ttsVoices.filter(v => v.gender === 'male').map((voice) => (
                            <option key={voice.id} value={voice.voice_id}>
                              {voice.voice_name} (Male)
                            </option>
                          ))}
                        </optgroup>
                      </select>
                      <p className="text-xs text-gray-500">
                        {channel.content_style === 'comedy' ? '😂 Comedy mode enabled' : 'Default: Achird (Male)'}
                      </p>
                    </div>

                    {/* Auto-Schedule v2: All Scheduled Run Times */}
                    <ScheduleTimesDisplay channel={channel} />

                    {/* Global Automation Status */}
                    {(() => {
                      const isAutomationDelayed = appSettings?.last_auto_run_at && 
                        (Date.now() - new Date(appSettings.last_auto_run_at).getTime()) > 30 * 60 * 1000;

                      return (
                        <div className={`space-y-2 p-3 border rounded-lg ${
                          isAutomationDelayed 
                            ? 'bg-yellow-50 border-yellow-200' 
                            : 'bg-blue-50 border-blue-200'
                        }`}>
                          <div className="flex items-center justify-between">
                            <p className="text-xs font-semibold text-gray-900">🤖 Global Automation</p>
                            {isAutomationDelayed && (
                              <Badge className="bg-yellow-100 text-yellow-800 border-yellow-200">
                                ⚠️ Automation Delayed
                              </Badge>
                            )}
                          </div>

                          {appSettings?.next_auto_run_at && (
                            <div className="flex items-center justify-between text-xs">
                              <span className={isAutomationDelayed ? 'text-yellow-900 font-medium' : 'text-blue-900 font-medium'}>
                                Next run:
                              </span>
                              <span className={isAutomationDelayed ? 'text-yellow-700' : 'text-blue-700'}>
                                {new Date(appSettings.next_auto_run_at).toLocaleString('en-US', {
                                  month: 'short',
                                  day: 'numeric',
                                  hour: 'numeric',
                                  minute: '2-digit',
                                  hour12: true,
                                })}
                              </span>
                            </div>
                          )}

                          {appSettings?.last_auto_run_at && (
                            <div className="flex items-center justify-between text-xs">
                              <span className={isAutomationDelayed ? 'text-yellow-900 font-medium' : 'text-blue-900 font-medium'}>
                                Last run:
                              </span>
                              <span className={isAutomationDelayed ? 'text-yellow-700' : 'text-blue-700'}>
                                {new Date(appSettings.last_auto_run_at).toLocaleString('en-US', {
                                  month: 'short',
                                  day: 'numeric',
                                  hour: 'numeric',
                                  minute: '2-digit',
                                  hour12: true,
                                })}
                              </span>
                            </div>
                          )}

                          {(() => {
                            const snapshot = getTodaysSchedule(channel.id);
                            if (snapshot) {
                              return (
                                <>
                                  <div className="flex items-center justify-between text-xs pt-2 border-t border-gray-200">
                                    <span className={isAutomationDelayed ? 'text-yellow-900' : 'text-blue-900'}>
                                      Snapshot:
                                    </span>
                                    <Badge variant="outline" className="text-xs capitalize">
                                      {snapshot.status}
                                    </Badge>
                                  </div>
                                  <div className="flex items-center justify-between text-xs">
                                    <span className={isAutomationDelayed ? 'text-yellow-900' : 'text-blue-900'}>
                                      Published:
                                    </span>
                                    <span className={isAutomationDelayed ? 'text-yellow-700 font-medium' : 'text-blue-700 font-medium'}>
                                      {snapshot.published_count}/{snapshot.planned_count}
                                    </span>
                                  </div>
                                </>
                              );
                            }
                            return null;
                          })()}
                        </div>
                      );
                    })()}

                    {/* Scheduled Run Info */}
                    {scheduledRun && (
                      <div className={`p-2 border rounded-lg text-xs ${
                        scheduledRun.status === 'scheduled' ? 'bg-purple-50 border-purple-200' :
                        scheduledRun.status === 'running' ? 'bg-blue-50 border-blue-200' :
                        scheduledRun.status === 'failed' ? 'bg-red-50 border-red-200' :
                        'bg-green-50 border-green-200'
                      }`}>
                        <div className="flex items-center justify-between">
                          {scheduledRun.status === 'scheduled' && (
                           <>
                             <span className="text-purple-900">
                               Scheduled: {new Date(scheduledRun.runAt).toLocaleTimeString('en-US', {
                                 hour: 'numeric',
                                 minute: '2-digit',
                                 hour12: true
                               })} 
                               <span className="text-purple-600 ml-1">
                                 (in {Math.round((new Date(scheduledRun.runAt) - new Date()) / 60000)}m)
                               </span>
                             </span>
                              <div className="flex items-center gap-2">
                                <button
                                  onClick={() => refetchRuns()}
                                  className="text-purple-600 hover:text-purple-800"
                                >
                                  <RefreshCw className="w-3 h-3" />
                                </button>
                                <button
                                  onClick={() => cancelScheduledRunMutation.mutate(scheduledRun.id)}
                                  disabled={cancelScheduledRunMutation.isPending}
                                  className="text-purple-700 hover:text-purple-900 underline"
                                >
                                  Cancel
                                </button>
                              </div>
                            </>
                          )}
                          {scheduledRun.status === 'running' && (
                            <span className="text-blue-900 flex items-center gap-2">
                              <Loader2 className="w-3 h-3 animate-spin" />
                              Running... ({scheduledRun.resultDraftIds?.length || 0} drafts created)
                            </span>
                          )}
                          {scheduledRun.status === 'completed' && (
                            <span className="text-green-900 flex items-center justify-between w-full">
                              <span>✅ Completed ({scheduledRun.resultDraftIds?.length || 0} drafts)</span>
                              <button
                                onClick={() => navigate(createPageUrl(`Drafts?channelId=${channel.id}`))}
                                className="text-green-700 hover:text-green-900 underline"
                              >
                                View Drafts
                              </button>
                            </span>
                          )}
                          {scheduledRun.status === 'failed' && (
                            <span className="text-red-900 flex items-center gap-2">
                              <AlertCircle className="w-3 h-3" />
                              Failed: {scheduledRun.errorMessage || 'Unknown error'}
                            </span>
                          )}
                        </div>
                      </div>
                    )}

                    {/* Scheduled Times from Snapshot */}
                    {(() => {
                      const snapshot = getTodaysSchedule(channel.id);
                      if (!snapshot) {
                        return (
                          <div className="p-3 bg-purple-50 border border-purple-200 rounded-lg text-center">
                            <p className="text-xs text-purple-600 mb-2">No schedule snapshot yet</p>
                            <button
                              onClick={() => ensureAndGetSnapshot(channel.id)}
                              className="text-xs text-purple-700 hover:text-purple-900 underline"
                            >
                              Create Snapshot
                            </button>
                          </div>
                        );
                      }

                      return (
                        <div className="p-3 bg-purple-50 border border-purple-200 rounded-lg">
                          <div className="flex items-center justify-between mb-2">
                            <p className="text-xs font-semibold text-purple-900">
                              📅 Scheduled times today (5 slots)
                            </p>
                            <div className="flex items-center gap-2">
                              <Badge variant="outline" className="text-xs capitalize">
                                {snapshot.status}
                              </Badge>
                              <button
                                onClick={() => resetScheduleMutation.mutate(channel.id)}
                                disabled={resetScheduleMutation.isPending}
                                className="text-xs text-purple-600 hover:text-purple-900 underline"
                              >
                                {resetScheduleMutation.isPending ? 'Resetting...' : 'Reset'}
                              </button>
                            </div>
                          </div>
                          <div className="space-y-1">
                            {snapshot.planned_times?.slice(0, 5).map((timeStr, idx) => {
                              const utcTime = new Date(timeStr);
                              const channelTz = channel.timezone || 'America/Chicago';
                              const localTime = new Date(utcTime.toLocaleString('en-US', { timeZone: channelTz }));
                              const timeDisplay = localTime.toLocaleTimeString('en-US', {
                                hour: 'numeric',
                                minute: '2-digit',
                                hour12: true
                              });

                              return (
                                <div key={idx} className="flex items-center justify-between text-xs">
                                  <span className="text-purple-800">
                                    {idx + 1}: {timeDisplay}
                                  </span>
                                  <Badge variant="outline" className="text-xs text-purple-600">
                                    Planned
                                  </Badge>
                                </div>
                              );
                            })}
                          </div>
                          <p className="text-xs text-purple-600 mt-2">
                            Published: {snapshot.published_count}/{snapshot.planned_count}
                          </p>
                        </div>
                      );
                    })()}

                    {/* Actions */}
                     <div className="space-y-2 pt-2 border-t">
                       {!channel.source_provider_ids?.length ? (
                         <>
                           <Button
                             onClick={() => setSettingsChannelId(channel.id)}
                             className="w-full bg-orange-600 hover:bg-orange-700"
                           >
                             <Settings className="w-4 h-4 mr-2" />
                             🔧 Configure Sources (Required)
                           </Button>
                           <p className="text-xs text-gray-600 text-center px-2">
                             Sources are required so AI knows which publications to pull stories from (e.g. NYT, Reuters, Bloomberg).
                           </p>
                         </>
                       ) : (
                         <>
                           <Button
                             onClick={() => generateDraftsMutation.mutate(channel.id)}
                             disabled={isGeneratingDrafts || todaysSchedule}
                             className="w-full bg-[#2BB3BB] hover:bg-[#229A9A]"
                           >
                             {isGeneratingDrafts ? (
                               <>
                                 <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                                 Scheduling...
                               </>
                             ) : todaysSchedule ? (
                               <>
                                 <PlayCircle className="w-4 h-4 mr-2" />
                                 Already Scheduled Today
                               </>
                             ) : (
                               <>
                                 <PlayCircle className="w-4 h-4 mr-2" />
                                 Generate Today's Drafts
                               </>
                             )}
                           </Button>

                           <div className="grid grid-cols-2 gap-2">
                             <Button
                               variant="outline"
                               onClick={() => scheduleTestRunMutation.mutate({ channelId: channel.id })}
                               disabled={scheduleTestRunMutation.isPending}
                             >
                               {scheduleTestRunMutation.isPending ? (
                                 <Loader2 className="w-3 h-3 mr-2 animate-spin" />
                               ) : null}
                               Schedule Test
                             </Button>
                             <Button
                               variant="outline"
                               onClick={() => navigate(createPageUrl(`Drafts?channelId=${channel.id}`))}
                             >
                               <FileText className="w-4 h-4 mr-2" />
                               View Drafts
                             </Button>
                           </div>
                           <Button
                             variant="outline"
                             onClick={() => setSettingsChannelId(channel.id)}
                             className="w-full"
                           >
                             <Settings className="w-4 h-4 mr-2" />
                             Configure
                           </Button>
                         </>
                       )}
                     </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}

        {/* Settings Modal */}
        {settingsChannelId && (
          <ChannelSettingsModal
            channel={channels.find(c => c.id === settingsChannelId)}
            isOpen={!!settingsChannelId}
            onClose={() => setSettingsChannelId(null)}
            onChannelUpdated={() => {
              refetch();
              queryClient.invalidateQueries({ queryKey: ['aiChannels'] });
            }}
          />
        )}



        {/* Schedule Logs Modal */}
        {logsChannelId && (
          <ScheduleLogsModal
            isOpen={!!logsChannelId}
            onClose={() => setLogsChannelId(null)}
            channelId={logsChannelId}
            channelName={channels.find(c => c.id === logsChannelId)?.display_name || ''}
            channelSchedule={getChannelSchedule(logsChannelId)}
          />
        )}
      </div>
    </div>
  );
}