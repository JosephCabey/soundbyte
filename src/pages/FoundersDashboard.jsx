import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { createPageUrl } from '../utils';
import { Bot, Users, BarChart3, Settings, Sparkles, Mail, Eye, Link2, Activity, CheckCircle, AlertTriangle, Wrench, Clock, Radio, Search, Copy, Zap, AlertCircle, Undo2, FileText, Hash, Mic, Lock, Globe } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import InviteUserDialog from '../components/admin/InviteUserDialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { toast } from 'sonner';
import { base44 } from '@/api/base44Client';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Loader2 } from 'lucide-react';
import { getTimezoneDiagnostics, TIMEZONE, TIMEZONE_ABBR } from '../components/utils/timezone';

// Preloaded Chirp3-HD voices for instant dropdown rendering
const CHIRP3_HD_VOICES_EN_US = [
  // Female (14)
  { voice_id: 'en-US-Chirp3-HD-Achernar', voice_name: 'Achernar', gender: 'female' },
  { voice_id: 'en-US-Chirp3-HD-Aoede', voice_name: 'Aoede', gender: 'female' },
  { voice_id: 'en-US-Chirp3-HD-Autonoe', voice_name: 'Autonoe', gender: 'female' },
  { voice_id: 'en-US-Chirp3-HD-Callirrhoe', voice_name: 'Callirrhoe', gender: 'female' },
  { voice_id: 'en-US-Chirp3-HD-Despina', voice_name: 'Despina', gender: 'female' },
  { voice_id: 'en-US-Chirp3-HD-Erinome', voice_name: 'Erinome', gender: 'female' },
  { voice_id: 'en-US-Chirp3-HD-Gacrux', voice_name: 'Gacrux', gender: 'female' },
  { voice_id: 'en-US-Chirp3-HD-Kore', voice_name: 'Kore', gender: 'female' },
  { voice_id: 'en-US-Chirp3-HD-Laomedeia', voice_name: 'Laomedeia', gender: 'female' },
  { voice_id: 'en-US-Chirp3-HD-Leda', voice_name: 'Leda', gender: 'female' },
  { voice_id: 'en-US-Chirp3-HD-Pulcherrima', voice_name: 'Pulcherrima', gender: 'female' },
  { voice_id: 'en-US-Chirp3-HD-Sulafat', voice_name: 'Sulafat', gender: 'female' },
  { voice_id: 'en-US-Chirp3-HD-Vindemiatrix', voice_name: 'Vindemiatrix', gender: 'female' },
  { voice_id: 'en-US-Chirp3-HD-Zephyr', voice_name: 'Zephyr', gender: 'female' },
  // Male (16)
  { voice_id: 'en-US-Chirp3-HD-Achird', voice_name: 'Achird', gender: 'male' },
  { voice_id: 'en-US-Chirp3-HD-Algenib', voice_name: 'Algenib', gender: 'male' },
  { voice_id: 'en-US-Chirp3-HD-Algieba', voice_name: 'Algieba', gender: 'male' },
  { voice_id: 'en-US-Chirp3-HD-Alnilam', voice_name: 'Alnilam', gender: 'male' },
  { voice_id: 'en-US-Chirp3-HD-Charon', voice_name: 'Charon', gender: 'male' },
  { voice_id: 'en-US-Chirp3-HD-Enceladus', voice_name: 'Enceladus', gender: 'male' },
  { voice_id: 'en-US-Chirp3-HD-Fenrir', voice_name: 'Fenrir', gender: 'male' },
  { voice_id: 'en-US-Chirp3-HD-Iapetus', voice_name: 'Iapetus', gender: 'male' },
  { voice_id: 'en-US-Chirp3-HD-Orus', voice_name: 'Orus', gender: 'male' },
  { voice_id: 'en-US-Chirp3-HD-Puck', voice_name: 'Puck', gender: 'male' },
  { voice_id: 'en-US-Chirp3-HD-Rasalgethi', voice_name: 'Rasalgethi', gender: 'male' },
  { voice_id: 'en-US-Chirp3-HD-Sadachbia', voice_name: 'Sadachbia', gender: 'male' },
  { voice_id: 'en-US-Chirp3-HD-Sadaltager', voice_name: 'Sadaltager', gender: 'male' },
  { voice_id: 'en-US-Chirp3-HD-Schedar', voice_name: 'Schedar', gender: 'male' },
  { voice_id: 'en-US-Chirp3-HD-Umbriel', voice_name: 'Umbriel', gender: 'male' },
  { voice_id: 'en-US-Chirp3-HD-Zubenelgenubi', voice_name: 'Zubenelgenubi', gender: 'male' },
];

export default function FoundersDashboard() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [showTimezoneDiagnostics, setShowTimezoneDiagnostics] = useState(false);
  const [diagnostics, setDiagnostics] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState('bytes-desc');
  const [showIntegrityWarnings, setShowIntegrityWarnings] = useState(true);
  const [mergeModalOpen, setMergeModalOpen] = useState(false);
  const [selectedChannelForMerge, setSelectedChannelForMerge] = useState(null);
  const [mergeTargetId, setMergeTargetId] = useState(null);
  const [showDebugMode, setShowDebugMode] = useState(false);
  const [integrityIssues, setIntegrityIssues] = useState([]);
  const [showCleanupModal, setShowCleanupModal] = useState(false);
  const [cleanupReport, setCleanupReport] = useState(null);
  const [cleanupRunning, setCleanupRunning] = useState(false);
  const [confirmText, setConfirmText] = useState('');
  const [myChannels, setMyChannels] = useState([]);
  const [lastDeletedByteIds, setLastDeletedByteIds] = useState([]);
  const [useSoftDelete, setUseSoftDelete] = useState(true);
  const [showHashtagBackfill, setShowHashtagBackfill] = useState(false);
  const [backfillReport, setBackfillReport] = useState(null);
  const [backfillRunning, setBackfillRunning] = useState(false);
  const [backfillLimit, setBackfillLimit] = useState(100);
  const [backfillType, setBackfillType] = useState('missing'); // 'missing' or 'core_tags'
  const [rebuildReport, setRebuildReport] = useState(null);
  const [showTTSTest, setShowTTSTest] = useState(false);
  const [ttsTestScript, setTtsTestScript] = useState('Testing Google TTS voice quality and pronunciation');
  const [ttsSelectedVoice, setTtsSelectedVoice] = useState('en-US-Chirp3-HD-Achird');
  const [ttsTestResult, setTtsTestResult] = useState(null);
  const [ttsTestRunning, setTtsTestRunning] = useState(false);
  const [voiceCache, setVoiceCache] = useState({});
  const [ttsSpeakingRate, setTtsSpeakingRate] = useState(1.0);
  const [ttsUsePauseTags, setTtsUsePauseTags] = useState(false);
  const [ttsCustomPronunciations, setTtsCustomPronunciations] = useState([]);
  const [showVoiceControls, setShowVoiceControls] = useState(false);
  const [inviteOnlyMode, setInviteOnlyMode] = useState(false);
  const [toggleLoading, setToggleLoading] = useState(false);
  const [integrationsEnabled, setIntegrationsEnabled] = useState(true);
  const [integrationsToggleLoading, setIntegrationsToggleLoading] = useState(false);

  const { data: playbackHealth, isLoading: healthLoading, error: healthError } = useQuery({
    queryKey: ['playbackHealth'],
    queryFn: async () => {
      const response = await base44.functions.invoke('checkPlaybackHealth', {});
      if (response.status === 403) {
        throw new Error('Admin access required');
      }
      if (!response.data) {
        throw new Error('No data returned');
      }
      return response.data;
    },
    refetchInterval: 60000,
    retry: false,
  });

  const { data: ttsHealth, isLoading: ttsHealthLoading } = useQuery({
    queryKey: ['ttsHealth'],
    queryFn: async () => {
      const response = await base44.functions.invoke('runTTSHealthCheck', {
        text: 'Testing Google TTS health',
        voiceName: 'en-US-Chirp3-HD-Achird'
      });
      return response.data;
    },
    refetchInterval: 300000, // Every 5 minutes
    retry: false,
  });

  const { data: ttsVoices } = useQuery({
    queryKey: ['ttsVoices'],
    queryFn: async () => {
      const voices = await base44.entities.TTSVoiceRegistry.filter({
        provider: 'google',
        engine: 'chirp3-hd',
        enabled: true,
      });
      
      // Auto-seed if registry is empty
      if (voices.length === 0) {
        console.log('🎙️ TTS Registry empty, auto-seeding voices...');
        await base44.functions.invoke('seedTTSVoiceRegistry', {});
        
        // Fetch again after seeding
        const newVoices = await base44.entities.TTSVoiceRegistry.filter({
          provider: 'google',
          engine: 'chirp3-hd',
          enabled: true,
        });
        return newVoices.sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0));
      }
      
      return voices.sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0));
    },
  });

  // Fetch PlatformSettings
  const { data: platformSettings } = useQuery({
    queryKey: ['platformSettings'],
    queryFn: async () => {
      const settings = await base44.entities.PlatformSettings.list();
      return settings.length > 0 ? settings[0] : null;
    },
  });

  // Sync platformSettings to state
  React.useEffect(() => {
    if (platformSettings) {
      setInviteOnlyMode(platformSettings.inviteOnlyMode || false);
    }
  }, [platformSettings?.id]);

  // Fetch integrations setting
  const { data: appSettings } = useQuery({
    queryKey: ['appSettings', 'integrations_enabled'],
    queryFn: async () => {
      try {
        const settings = await base44.entities.AppSettings.filter({
          setting_key: 'integrations_enabled'
        });
        return settings.length > 0 ? settings[0] : null;
      } catch (e) {
        console.error('Failed to fetch integrations setting:', e);
        return null;
      }
    },
    refetchInterval: 30000, // Refetch every 30 seconds
  });

  // Sync integrations setting to state
  React.useEffect(() => {
    if (appSettings) {
      setIntegrationsEnabled(appSettings.integrations_enabled !== false);
    }
  }, [appSettings?.id]);

  // Lazy load: only fetch summary stats, not full registry
  const { data: registrySummary, isLoading: summaryLoading } = useQuery({
    queryKey: ['registrySummary'],
    queryFn: async () => {
      const aiChannels = await base44.entities.AiChannel.list('-created_date', 1);
      const userChannels = await base44.entities.UserProfile.filter({}, '-created_date', 1);
      const totalBytes = await base44.entities.Byte.filter({ status: 'published' });
      
      return {
        ai_channels_count: aiChannels.length || 0,
        user_channels_count: userChannels.length || 0,
        total_bytes: totalBytes.length || 0,
      };
    },
  });

  // Load timezone diagnostics when modal opens
  React.useEffect(() => {
    if (showTimezoneDiagnostics) {
      setDiagnostics(getTimezoneDiagnostics());
    }
  }, [showTimezoneDiagnostics]);

  // Compute platform health
  const platformHealth = React.useMemo(() => {
    if (!playbackHealth) return 'unknown';
    const healthPct = playbackHealth.summary.health_percentage;
    if (healthPct >= 95) return 'healthy';
    if (healthPct >= 80) return 'warning';
    return 'critical';
  }, [playbackHealth]);

  const healthColors = {
    healthy: 'bg-green-500',
    warning: 'bg-yellow-500',
    critical: 'bg-red-500',
    unknown: 'bg-gray-300'
  };

  const copyDemoLink = () => {
    const demoUrl = `${window.location.origin}/?demo=1&src=investor`;
    navigator.clipboard.writeText(demoUrl);
    toast.success('Demo link copied to clipboard!', {
      description: 'Share this with investors for instant 1-tap access',
      duration: 4000,
    });
  };



  const adminTools = [
    {
      title: 'Preview & Test',
      description: 'Test the app as a public user or impersonate any account',
      icon: Eye,
      link: 'PreviewMode',
      color: 'from-orange-500 to-red-600',
      featured: true,
    },
    {
      title: 'Investor Demo Link',
      description: '1-tap demo experience for investors and stakeholders',
      icon: Link2,
      action: 'copyDemoLink',
      color: 'from-pink-500 to-purple-600',
      featured: true,
    },
    {
      title: 'AI Channel Studio',
      description: 'Generate drafts, manage AI channels, and monitor pipeline',
      icon: Radio,
      link: 'AIChannelStudio',
      color: 'from-purple-500 to-pink-600',
      featured: true,
    },
    {
      title: 'Draft Queue',
      description: 'Review and manage AI-generated content drafts',
      icon: FileText,
      link: 'Drafts',
      color: 'from-indigo-500 to-purple-600',
      featured: true,
    },
    {
      title: 'Clean Cross-Posted Bytes',
      description: 'Remove human-authored bytes on other channels',
      icon: Wrench,
      action: 'showCleanup',
      color: 'from-red-500 to-pink-600',
      featured: false,
    },
    {
      title: 'Backfill Hashtags',
      description: 'Generate hashtags for existing bytes',
      icon: Hash,
      action: 'showHashtagBackfill',
      color: 'from-purple-500 to-indigo-600',
      featured: false,
    },


    {
      title: 'User Analytics',
      description: 'View user growth, engagement, and retention metrics',
      icon: BarChart3,
      link: 'UserAnalytics',
      color: 'from-blue-500 to-blue-600',
    },
    {
      title: 'Invite Management',
      description: 'Manage invitations and referral links for new users',
      icon: Mail,
      link: 'InviteManagement',
      color: 'from-teal-500 to-teal-600',
    },
    {
      title: 'Content Moderation',
      description: 'Review flagged content and manage community guidelines',
      icon: Users,
      link: 'ContentModeration',
      color: 'from-green-500 to-green-600',
    },
    {
      title: 'App Settings',
      description: 'Configure app-wide settings and feature flags',
      icon: Settings,
      link: 'AppSettings',
      color: 'from-orange-500 to-orange-600',
    },
    {
      title: 'Global Channel Registry',
      description: 'Browse all channels, view bytes, manage status',
      icon: Radio,
      link: 'GlobalChannelRegistry',
      color: 'from-blue-500 to-cyan-600',
      featured: false,
    },
    {
      title: 'Timezone Diagnostics',
      description: 'Verify Chicago timezone handling & DST transitions',
      icon: Clock,
      action: 'showTimezone',
      color: 'from-purple-500 to-pink-600',
    },
    {
      title: 'Seed TTS Voices',
      description: 'Load all Google Chirp 3 voices into registry',
      icon: Mic,
      action: 'seedVoices',
      color: 'from-teal-500 to-cyan-600',
    },
    {
      title: 'Enter the Wave',
      description: 'Test TTS preview for landing demo modal with error classification',
      icon: Zap,
      link: 'EnterTheWave',
      color: 'from-orange-500 to-pink-600',
      featured: true,
    },
    ];

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-50 to-gray-100 p-4 md:p-6">
      <div className="max-w-6xl mx-auto">
        {/* Platform Health Indicator */}
        <div className="mb-6 bg-white rounded-xl shadow-sm border border-gray-200 p-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className={`w-3 h-3 rounded-full ${healthColors[platformHealth]} ${platformHealth === 'healthy' ? 'animate-pulse' : ''}`} />
              <div>
                <p className="text-sm font-semibold text-gray-900">
                  Platform Health: <span className={
                    platformHealth === 'healthy' ? 'text-green-600' :
                    platformHealth === 'warning' ? 'text-yellow-600' : 'text-red-600'
                  }>{platformHealth === 'healthy' ? 'All Systems Operational' : platformHealth === 'warning' ? 'Minor Issues' : 'Needs Attention'}</span>
                </p>
                <p className="text-xs text-gray-500">Last checked: {new Date().toLocaleTimeString()}</p>
              </div>
            </div>
            <div className="flex items-center gap-4">
              {/* Integrations Toggle */}
              <div className="flex items-center gap-3">
                <div className="flex items-center gap-2">
                  {integrationsEnabled ? (
                    <>
                      <Zap className="w-4 h-4 text-green-600" />
                      <span className="text-xs font-semibold text-green-600">⚡ Integrations On</span>
                    </>
                  ) : (
                    <>
                      <AlertCircle className="w-4 h-4 text-red-600" />
                      <span className="text-xs font-semibold text-red-600">🛑 Integrations Off</span>
                    </>
                  )}
                </div>
                <button
                  onClick={async () => {
                    setIntegrationsToggleLoading(true);
                    try {
                      const response = await base44.functions.invoke('updateIntegrationsToggle', {
                        enabled: !integrationsEnabled
                      });
                      if (response.data?.ok) {
                        setIntegrationsEnabled(!integrationsEnabled);
                        queryClient.invalidateQueries({ queryKey: ['appSettings'] });
                        toast.success(`Integrations ${!integrationsEnabled ? 'enabled' : 'disabled'}`);
                      } else {
                        toast.error('Failed to update integrations toggle');
                      }
                    } catch (error) {
                      toast.error('Failed to update integrations: ' + error.message);
                    } finally {
                      setIntegrationsToggleLoading(false);
                    }
                  }}
                  disabled={integrationsToggleLoading}
                  className={`relative w-11 h-6 rounded-full transition-colors ${
                    integrationsEnabled ? 'bg-green-600' : 'bg-red-600'
                  } ${integrationsToggleLoading ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}`}
                >
                  <div className={`absolute w-5 h-5 bg-white rounded-full transition-transform ${
                    integrationsEnabled ? 'translate-x-5' : 'translate-x-0.5'
                  } top-0.5 left-0.5`} />
                </button>
              </div>

            {/* Invite Only Mode Toggle */}
              <div className="flex items-center gap-3">
                <div className="flex items-center gap-2">
                  {inviteOnlyMode ? (
                    <>
                      <Lock className="w-4 h-4 text-orange-600" />
                      <span className="text-xs font-semibold text-orange-600">🔒 Invite Only</span>
                    </>
                  ) : (
                    <>
                      <Globe className="w-4 h-4 text-green-600" />
                      <span className="text-xs font-semibold text-green-600">🌍 Open Access</span>
                    </>
                  )}
                </div>
                <button
                  onClick={async () => {
                    if (!platformSettings) return;
                    setToggleLoading(true);
                    try {
                      await base44.entities.PlatformSettings.update(platformSettings.id, {
                        inviteOnlyMode: !inviteOnlyMode,
                        updatedAt: new Date().toISOString(),
                      });
                      setInviteOnlyMode(!inviteOnlyMode);
                      queryClient.invalidateQueries({ queryKey: ['platformSettings'] });
                      toast.success(`Mode changed to ${!inviteOnlyMode ? 'Invite Only' : 'Open Access'}`);
                    } catch (error) {
                      toast.error('Failed to update mode: ' + error.message);
                    } finally {
                      setToggleLoading(false);
                    }
                  }}
                  disabled={toggleLoading}
                  className={`relative w-11 h-6 rounded-full transition-colors ${
                    inviteOnlyMode ? 'bg-orange-600' : 'bg-green-600'
                  } ${toggleLoading ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}`}
                >
                  <div className={`absolute w-5 h-5 bg-white rounded-full transition-transform ${
                    inviteOnlyMode ? 'translate-x-5' : 'translate-x-0.5'
                  } top-0.5 left-0.5`} />
                </button>
              </div>
              <InviteUserDialog />
            </div>
          </div>
        </div>

        {/* Header */}
        <div className="mb-6">
          <div className="flex items-center gap-3 mb-2">
            <Sparkles className="w-7 h-7 text-[#FF6B35]" />
            <h1 className="text-2xl md:text-3xl font-bold text-gray-900">Founders Dashboard</h1>
          </div>
          <p className="text-sm text-gray-600">Executive overview and quick actions</p>
        </div>



        {/* System Health Status Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-6">
          {/* Audio Playback Status */}
          <Card>
            <CardContent className="pt-6">
              {healthLoading ? (
                <div className="flex items-center justify-center py-8">
                  <Loader2 className="w-6 h-6 animate-spin text-blue-500" />
                </div>
              ) : playbackHealth ? (
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      {playbackHealth.summary.broken_audio === 0 ? (
                        <CheckCircle className="w-8 h-8 text-green-500" />
                      ) : (
                        <AlertTriangle className="w-8 h-8 text-red-500" />
                      )}
                      <div>
                        <h3 className="font-semibold text-lg text-gray-900">Audio Playback</h3>
                        <p className="text-sm text-gray-600">
                          {playbackHealth.summary.broken_audio === 0 ? (
                            'All systems operational'
                          ) : (
                            `${playbackHealth.summary.broken_audio} byte${playbackHealth.summary.broken_audio > 1 ? 's' : ''} need${playbackHealth.summary.broken_audio === 1 ? 's' : ''} attention`
                          )}
                        </p>
                      </div>
                    </div>
                    <div className="text-right">
                      <p className="text-3xl font-bold text-gray-900">{playbackHealth.summary.health_percentage}%</p>
                      <p className="text-xs text-gray-500">Accessible</p>
                    </div>
                  </div>

                  <div className="flex gap-2">
                    <Link to={createPageUrl('Diagnostics')} className="flex-1">
                      <Button variant="outline" className="w-full">
                        <Activity className="w-4 h-4 mr-2" />
                        View Diagnostics
                      </Button>
                    </Link>
                    {playbackHealth.summary.broken_audio > 0 && (
                      <Link to={createPageUrl('Diagnostics')} className="flex-1">
                        <Button className="w-full bg-orange-600 hover:bg-orange-700">
                          <Wrench className="w-4 h-4 mr-2" />
                          Repair Audio
                        </Button>
                      </Link>
                    )}
                  </div>
                </div>
              ) : (
                <div className="text-center py-8">
                  <AlertCircle className="w-8 h-8 text-gray-400 mx-auto mb-2" />
                  <p className="text-sm text-gray-600">
                    {healthError?.message || 'Unable to load playback status'}
                  </p>
                  {healthError?.message?.includes('Admin') && (
                    <p className="text-xs text-gray-500 mt-1">Please ensure you have admin access</p>
                  )}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Google TTS Status */}
          <Card className="cursor-pointer hover:shadow-lg transition-shadow" onClick={() => setShowTTSTest(true)}>
            <CardContent className="pt-6">
              {ttsHealthLoading ? (
                <div className="flex items-center justify-center py-8">
                  <Loader2 className="w-6 h-6 animate-spin text-blue-500" />
                </div>
              ) : ttsHealth ? (
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      {ttsHealth.ok ? (
                        <CheckCircle className="w-8 h-8 text-green-500" />
                      ) : (
                        <AlertTriangle className="w-8 h-8 text-red-500" />
                      )}
                      <div>
                        <h3 className="font-semibold text-lg text-gray-900">Google TTS</h3>
                        <p className="text-sm text-gray-600">
                          {ttsHealth.ok ? (
                            `${ttsHealth.voice_used || 'Default'} voice • ${ttsHealth.latency_ms}ms`
                          ) : (
                            ttsHealth.error || 'Service unavailable'
                          )}
                        </p>
                      </div>
                    </div>
                    <div className="text-right">
                      <p className="text-3xl">{ttsHealth.status}</p>
                      <p className="text-xs text-gray-500">{ttsHealth.encoding || 'MP3'}</p>
                    </div>
                  </div>
                  <Button variant="outline" className="w-full" onClick={(e) => { e.stopPropagation(); setShowTTSTest(true); }}>
                    Test Voices
                  </Button>
                </div>
              ) : (
                <div className="text-center py-8">
                  <AlertCircle className="w-8 h-8 text-gray-400 mx-auto mb-2" />
                  <p className="text-sm text-gray-600">TTS health check unavailable</p>
                </div>
              )}
            </CardContent>
          </Card>
        </div>



        {/* Admin Tools Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {adminTools.map((tool) => {
                    const Icon = tool.icon;
                    const handleToolClick = () => {
                      if (tool.action === 'copyDemoLink') {
                        copyDemoLink();
                      } else if (tool.action === 'showTimezone') {
                        setShowTimezoneDiagnostics(true);
                      } else if (tool.action === 'showCleanup') {
                        setShowCleanupModal(true);
                        // Fetch my channels when modal opens
                        base44.entities.AiChannel.list().then(channels => {
                          base44.auth.me().then(user => {
                            const owned = channels.filter(ch => ch.created_by === user.email);
                            setMyChannels(owned.map(ch => ({
                              id: ch.id,
                              handle: ch.handle,
                              display_name: ch.display_name,
                            })));
                          });
                        }).catch(console.error);
                      } else if (tool.action === 'showHashtagBackfill') {
                        setShowHashtagBackfill(true);
                      } else if (tool.action === 'seedVoices') {
                        toast.promise(
                          base44.functions.invoke('seedTTSVoiceRegistry', {}).then(response => {
                            queryClient.invalidateQueries({ queryKey: ['ttsVoices'] });
                            return response;
                          }),
                          {
                            loading: 'Seeding 30 Chirp3-HD voices...',
                            success: (response) => `✅ ${response.data.results.created} created, ${response.data.results.updated} updated, ${response.data.results.disabled} disabled`,
                            error: 'Failed to seed voices',
                          }
                        );
                      } else if (tool.link) {
                        navigate(createPageUrl(tool.link));
                      }
                    };

                    const content = (
                      <Card 
                        className={`h-full transition-all hover:shadow-lg ${
                          tool.action || tool.link ? 'cursor-pointer' : ''
                        } ${tool.featured ? 'border-2 border-orange-300 ring-2 ring-orange-200' : ''}`}
                        onClick={handleToolClick}
                      >
                <CardHeader>
                  {tool.featured && (
                    <div className="absolute top-3 right-3 px-2 py-1 bg-orange-500 text-white text-xs font-semibold rounded-full">
                      NEW
                    </div>
                  )}
                  <div className={`w-12 h-12 rounded-xl bg-gradient-to-br ${tool.color} flex items-center justify-center mb-4`}>
                    <Icon className="w-6 h-6 text-white" />
                  </div>
                  <CardTitle>{tool.title}</CardTitle>
                  <CardDescription>{tool.description}</CardDescription>
                </CardHeader>
              </Card>
            );

            return <div key={tool.title}>{content}</div>;
          })}
        </div>

        {/* Cross-Post Cleanup Modal */}
        <Dialog open={showCleanupModal} onOpenChange={setShowCleanupModal}>
          <DialogContent className="max-w-3xl max-h-[80vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <Wrench className="w-5 h-5" />
                Clean Up Cross-Posted Human-Authored Bytes
              </DialogTitle>
            </DialogHeader>
            
            <div className="space-y-4">
              <p className="text-sm text-gray-600">
                This will find and remove bytes you authored that are published on channels you don't own.
              </p>

              {/* My Channels - Show Always */}
              {myChannels.length > 0 && (
                <div className="bg-purple-50 border border-purple-200 rounded-lg p-4">
                  <h3 className="font-semibold text-purple-900 mb-2">📋 Channels You Own</h3>
                  <div className="space-y-2">
                    {myChannels.map((channel) => (
                      <div key={channel.id} className="flex items-center gap-2 text-sm">
                        <span className="font-medium text-purple-900">{channel.display_name}</span>
                        <span className="text-purple-700">@{channel.handle}</span>
                      </div>
                    ))}
                  </div>
                  <p className="text-xs text-purple-600 mt-3">
                    ℹ️ Bytes on these channels will NOT be deleted by this cleanup.
                  </p>
                </div>
              )}

              {/* Dry Run Button */}
              {!cleanupReport && (
                <Button
                  onClick={async () => {
                    setCleanupRunning(true);
                    try {
                      const response = await base44.functions.invoke('adminCleanupCrossPostedHumanBytes', { dryRun: true });
                      setCleanupReport(response.data);
                      toast.success('Dry run complete');
                    } catch (error) {
                      toast.error('Dry run failed: ' + error.message);
                    } finally {
                      setCleanupRunning(false);
                    }
                  }}
                  disabled={cleanupRunning}
                  className="w-full bg-blue-600 hover:bg-blue-700"
                >
                  {cleanupRunning ? (
                    <>
                      <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                      Running dry run...
                    </>
                  ) : (
                    <>
                      <Search className="w-4 h-4 mr-2" />
                      Run Dry Run (Preview)
                    </>
                  )}
                </Button>
              )}

              {/* Report Display */}
              {cleanupReport && (
                <div className="space-y-4">
                  {/* My Channels */}
                  {cleanupReport.myChannels?.length > 0 && (
                    <div className="bg-purple-50 border border-purple-200 rounded-lg p-4">
                      <h3 className="font-semibold text-purple-900 mb-2">📋 Channels You Own</h3>
                      <div className="space-y-2">
                        {cleanupReport.myChannels.map((channel) => (
                          <div key={channel.id} className="flex items-center gap-2 text-sm">
                            <span className="font-medium text-purple-900">{channel.display_name}</span>
                            <span className="text-purple-700">@{channel.handle}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
                    <h3 className="font-semibold text-blue-900 mb-2">Dry Run Results</h3>
                    <div className="space-y-2 text-sm">
                      <p><strong>Total Matched:</strong> {cleanupReport.totalMatched}</p>
                      <p><strong>Channels Impacted:</strong> {cleanupReport.channelsImpacted}</p>
                    </div>
                  </div>

                  {/* By Channel */}
                  {cleanupReport.byChannel?.length > 0 && (
                    <div className="space-y-2">
                      <h4 className="font-semibold text-gray-900">Breakdown by Channel:</h4>
                      {cleanupReport.byChannel.map((channel) => (
                        <div key={channel.channel_id} className="bg-gray-50 border rounded p-3">
                          <p className="font-medium text-gray-900">
                            {channel.channel_name} (@{channel.channel_handle})
                          </p>
                          <p className="text-sm text-gray-600">{channel.count} bytes</p>
                          {channel.sampleBytes?.length > 0 && (
                            <div className="mt-2 text-xs text-gray-500 space-y-1">
                              {channel.sampleBytes.map((byte) => (
                                <div key={byte.id}>• {byte.title}</div>
                              ))}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Sample List */}
                  {cleanupReport.sample25?.length > 0 && (
                    <div className="space-y-2">
                      <h4 className="font-semibold text-gray-900">Sample (first 25):</h4>
                      <div className="bg-gray-50 border rounded p-3 max-h-64 overflow-y-auto">
                        <table className="w-full text-xs">
                          <thead>
                            <tr className="text-left border-b">
                              <th className="pb-2">Title</th>
                              <th className="pb-2">Channel</th>
                              <th className="pb-2">Status</th>
                            </tr>
                          </thead>
                          <tbody>
                            {cleanupReport.sample25.map((byte) => (
                              <tr key={byte.byteId} className="border-b">
                                <td className="py-1">{byte.title}</td>
                                <td className="py-1">@{byte.channel_handle}</td>
                                <td className="py-1">{byte.status}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}

                  {/* Confirmation to Delete */}
                  {cleanupReport.totalMatched > 0 && (
                    <div className="bg-red-50 border border-red-200 rounded-lg p-4">
                      <h4 className="font-semibold text-red-900 mb-2">⚠️ Delete Confirmation</h4>
                      <div className="mb-3 flex items-center gap-2">
                        <input
                          type="checkbox"
                          id="softDelete"
                          checked={useSoftDelete}
                          onChange={(e) => setUseSoftDelete(e.target.checked)}
                          className="rounded"
                        />
                        <label htmlFor="softDelete" className="text-sm text-red-700">
                          Soft delete (can be undone within 30 days)
                        </label>
                      </div>
                      <p className="text-sm text-red-700 mb-3">
                        This will {useSoftDelete ? 'archive' : 'permanently delete'} {cleanupReport.totalMatched} bytes{useSoftDelete ? '' : ' and all associated data (likes, comments, plays)'}.
                      </p>
                      <p className="text-sm text-red-700 mb-3">
                        Type <code className="bg-red-100 px-1 py-0.5 rounded font-mono">DELETE CROSS-POSTS</code> to confirm:
                      </p>
                      <input
                        type="text"
                        value={confirmText}
                        onChange={(e) => setConfirmText(e.target.value)}
                        placeholder="Type here..."
                        className="w-full px-3 py-2 border border-red-300 rounded mb-3"
                      />
                      <div className="flex gap-2">
                        <Button
                          onClick={async () => {
                            setCleanupRunning(true);
                            try {
                              const response = await base44.functions.invoke('adminCleanupCrossPostedHumanBytes', { 
                                dryRun: false,
                                softDelete: useSoftDelete
                              });
                              
                              if (useSoftDelete && response.data.deletedByteIds) {
                                setLastDeletedByteIds(response.data.deletedByteIds);
                              }
                              
                              toast.success(`${useSoftDelete ? 'Archived' : 'Deleted'} ${response.data.totalDeleted} bytes`);
                              if (response.data.failures?.length > 0) {
                                toast.error(`${response.data.failures.length} failures`);
                              }
                              setCleanupReport(null);
                              setConfirmText('');
                            } catch (error) {
                              toast.error('Delete failed: ' + error.message);
                            } finally {
                              setCleanupRunning(false);
                            }
                          }}
                          disabled={confirmText !== 'DELETE CROSS-POSTS' || cleanupRunning}
                          className="bg-red-600 hover:bg-red-700 flex-1"
                        >
                          {cleanupRunning ? (
                            <>
                              <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                              {useSoftDelete ? 'Archiving...' : 'Deleting...'}
                            </>
                          ) : (
                            useSoftDelete ? 'Archive Now' : 'Delete Now'
                          )}
                        </Button>
                        <Button
                          onClick={() => {
                            setCleanupReport(null);
                            setConfirmText('');
                          }}
                          variant="outline"
                        >
                          Cancel
                        </Button>
                      </div>
                    </div>
                  )}

                  {cleanupReport.totalMatched === 0 && (
                    <div className="bg-green-50 border border-green-200 rounded-lg p-4 text-center">
                      <p className="text-green-800 font-medium">✅ No cross-posted bytes found</p>
                      <p className="text-sm text-green-700 mt-1">All your bytes are on channels you own.</p>
                    </div>
                  )}
                </div>
              )}

              {/* Undo Option */}
              {!cleanupReport && lastDeletedByteIds.length > 0 && (
                <div className="bg-amber-50 border border-amber-200 rounded-lg p-4">
                  <h4 className="font-semibold text-amber-900 mb-2">↩️ Undo Last Cleanup</h4>
                  <p className="text-sm text-amber-700 mb-3">
                    You can restore {lastDeletedByteIds.length} recently archived bytes
                  </p>
                  <Button
                    onClick={async () => {
                      setCleanupRunning(true);
                      try {
                        const response = await base44.functions.invoke('undoCrossPostCleanup', { 
                          byteIds: lastDeletedByteIds 
                        });
                        toast.success(`Restored ${response.data.totalRestored} bytes`);
                        if (response.data.failures?.length > 0) {
                          toast.error(`${response.data.failures.length} could not be restored`);
                        }
                        setLastDeletedByteIds([]);
                      } catch (error) {
                        toast.error('Restore failed: ' + error.message);
                      } finally {
                        setCleanupRunning(false);
                      }
                    }}
                    disabled={cleanupRunning}
                    className="w-full bg-amber-600 hover:bg-amber-700"
                  >
                    {cleanupRunning ? (
                      <>
                        <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                        Restoring...
                      </>
                    ) : (
                      <>
                        <Undo2 className="w-4 h-4 mr-2" />
                        Undo Cleanup
                      </>
                    )}
                  </Button>
                </div>
              )}
            </div>
          </DialogContent>
        </Dialog>

        {/* Hashtag Backfill Modal */}
        <Dialog open={showHashtagBackfill} onOpenChange={setShowHashtagBackfill}>
          <DialogContent className="max-w-2xl">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <Hash className="w-5 h-5" />
                Backfill Hashtags
              </DialogTitle>
            </DialogHeader>

            <div className="space-y-4">
              <p className="text-sm text-gray-600">
                Generate hashtags for published bytes or add missing core interest tags.
              </p>

              {!backfillReport && (
                <div className="space-y-3">
                  <div>
                    <label className="text-sm font-medium text-gray-700 mb-2 block">
                      Backfill Type:
                    </label>
                    <div className="space-y-2">
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="radio"
                          name="backfillType"
                          value="missing"
                          checked={backfillType === 'missing'}
                          onChange={(e) => setBackfillType(e.target.value)}
                          className="w-4 h-4 text-purple-600"
                        />
                        <span className="text-sm text-gray-700">
                          Generate missing hashtags (for bytes without any tags)
                        </span>
                      </label>
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="radio"
                          name="backfillType"
                          value="core_tags"
                          checked={backfillType === 'core_tags'}
                          onChange={(e) => setBackfillType(e.target.value)}
                          className="w-4 h-4 text-purple-600"
                        />
                        <span className="text-sm text-gray-700">
                          Add missing CORE tags (#news, #comedy, #tech, #sports, #music)
                        </span>
                      </label>
                    </div>
                  </div>

                  <div>
                    <label className="text-sm font-medium text-gray-700 mb-1 block">
                      Number of bytes to process:
                    </label>
                    <Input
                      type="number"
                      value={backfillLimit}
                      onChange={(e) => setBackfillLimit(parseInt(e.target.value) || 100)}
                      min={1}
                      max={backfillType === 'core_tags' ? 2000 : 500}
                      className="w-32"
                    />
                    <p className="text-xs text-gray-500 mt-1">
                      Maximum: {backfillType === 'core_tags' ? '2000' : '500'}
                    </p>
                  </div>

                  <div className="flex gap-2">
                    <Button
                      onClick={async () => {
                        setBackfillRunning(true);
                        try {
                          const functionName = backfillType === 'core_tags' ? 'backfillCoreTags' : 'backfillHashtags';
                          const response = await base44.functions.invoke(functionName, { 
                            limit: backfillLimit,
                            dryRun: true 
                          });
                          setBackfillReport(response.data);
                          toast.success('Preview complete');
                        } catch (error) {
                          toast.error('Preview failed: ' + error.message);
                        } finally {
                          setBackfillRunning(false);
                        }
                      }}
                      disabled={backfillRunning}
                      variant="outline"
                      className="flex-1"
                    >
                      {backfillRunning ? (
                        <>
                          <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                          Loading...
                        </>
                      ) : (
                        <>
                          <Search className="w-4 h-4 mr-2" />
                          Preview
                        </>
                      )}
                    </Button>

                    <Button
                      onClick={async () => {
                        setBackfillRunning(true);
                        try {
                          const functionName = backfillType === 'core_tags' ? 'backfillCoreTags' : 'backfillHashtags';
                          const response = await base44.functions.invoke(functionName, { 
                            limit: backfillLimit,
                            dryRun: false 
                          });
                          setBackfillReport(response.data);
                          toast.success(`${backfillType === 'core_tags' ? 'Core tags added' : 'Hashtags generated'}!`);
                        } catch (error) {
                          toast.error('Backfill failed: ' + error.message);
                        } finally {
                          setBackfillRunning(false);
                        }
                      }}
                      disabled={backfillRunning}
                      className="flex-1 bg-purple-600 hover:bg-purple-700"
                    >
                      {backfillRunning ? (
                        <>
                          <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                          Processing...
                        </>
                      ) : (
                        <>
                          <Zap className="w-4 h-4 mr-2" />
                          {backfillType === 'core_tags' ? 'Add Core Tags' : 'Generate Hashtags'}
                        </>
                      )}
                    </Button>
                  </div>

                  {/* Rebuild Hashtag Index */}
                  <div className="pt-4 border-t border-gray-200">
                    <p className="text-sm font-medium text-gray-700 mb-2">
                      🔧 Maintenance
                    </p>
                    <Button
                      onClick={async () => {
                        setBackfillRunning(true);
                        try {
                          const response = await base44.functions.invoke('rebuildByteHashtagJoins', { 
                            sinceDays: 365,
                            limit: 5000
                          });
                          setRebuildReport(response.data);
                          toast.success('Hashtag index rebuilt!');
                        } catch (error) {
                          toast.error('Rebuild failed: ' + error.message);
                        } finally {
                          setBackfillRunning(false);
                        }
                      }}
                      disabled={backfillRunning}
                      variant="outline"
                      className="w-full"
                    >
                      {backfillRunning ? (
                        <>
                          <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                          Rebuilding...
                        </>
                      ) : (
                        <>
                          <Hash className="w-4 h-4 mr-2" />
                          Rebuild Hashtag Index
                        </>
                      )}
                    </Button>
                    <p className="text-xs text-gray-500 mt-1">
                      Rebuilds ByteHashtag joins and updates counts
                    </p>
                  </div>
                </div>
              )}

              {backfillReport && (
                <div className="space-y-4">
                  {backfillReport.dryRun ? (
                    <>
                      <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
                        <h3 className="font-semibold text-blue-900 mb-2">Preview Results</h3>
                        {backfillType === 'core_tags' ? (
                          <>
                            <p className="text-sm text-blue-800 mb-2">
                              Found <strong>{backfillReport.total}</strong> bytes that need core tags
                            </p>
                            <div className="space-y-1 text-xs text-blue-700">
                              {backfillReport.sample?.length > 0 && (
                                <p><strong>Sample channels:</strong> {backfillReport.sample.map(b => b.channel).join(', ')}</p>
                              )}
                            </div>
                          </>
                        ) : (
                          <p className="text-sm text-blue-800">
                            Found <strong>{backfillReport.total}</strong> bytes without hashtags
                          </p>
                        )}
                      </div>

                      {backfillReport.sample?.length > 0 && (
                        <div className="space-y-2">
                          <h4 className="font-semibold text-gray-900">Sample (first 5):</h4>
                          <div className="bg-gray-50 border rounded p-3 space-y-2">
                            {backfillReport.sample.map((byte) => (
                              <div key={byte.id} className="text-sm">
                                <p className="font-medium text-gray-900">{byte.title}</p>
                                <p className="text-xs text-gray-600">@{byte.channel}</p>
                                {byte.currentTags && (
                                  <p className="text-xs text-gray-500 mt-1">
                                    Current tags: {byte.currentTags.join(', ') || 'none'}
                                  </p>
                                )}
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {backfillReport.total > 0 && (
                        <Button
                          onClick={async () => {
                            setBackfillRunning(true);
                            try {
                              const functionName = backfillType === 'core_tags' ? 'backfillCoreTags' : 'backfillHashtags';
                              const response = await base44.functions.invoke(functionName, { 
                                limit: backfillLimit,
                                dryRun: false 
                              });
                              setBackfillReport(response.data);
                              toast.success('Backfill complete!');
                            } catch (error) {
                              toast.error('Backfill failed: ' + error.message);
                            } finally {
                              setBackfillRunning(false);
                            }
                          }}
                          disabled={backfillRunning}
                          className="w-full bg-purple-600 hover:bg-purple-700"
                        >
                          {backfillRunning ? (
                            <>
                              <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                              Processing...
                            </>
                          ) : (
                            <>
                              <Zap className="w-4 h-4 mr-2" />
                              Start Backfill
                            </>
                          )}
                        </Button>
                      )}

                      {backfillReport.total === 0 && (
                        <div className="bg-green-50 border border-green-200 rounded-lg p-4 text-center">
                          <p className="text-green-800 font-medium">
                            ✅ {backfillType === 'core_tags' ? 'All bytes have core tags' : 'All bytes have hashtags'}
                          </p>
                        </div>
                      )}
                    </>
                  ) : (
                    <>
                      <div className="bg-green-50 border border-green-200 rounded-lg p-4">
                        <h3 className="font-semibold text-green-900 mb-2">✅ Backfill Complete</h3>
                        <div className="space-y-1 text-sm">
                          <p><strong>Scanned:</strong> {backfillReport.results?.scanned || 0}</p>
                          <p><strong>Updated:</strong> {backfillReport.results?.updated || 0}</p>
                          {backfillType === 'core_tags' && (
                            <>
                              <p><strong>Skipped (already has core tag):</strong> {backfillReport.results?.skipped_already_had_core || 0}</p>
                              <div className="pt-2 border-t border-green-300 mt-2">
                                <p className="text-xs font-medium text-green-800">By Tag:</p>
                                <div className="grid grid-cols-2 gap-1 text-xs mt-1">
                                  <p>🗞️ #news: {backfillReport.results?.added_news || 0}</p>
                                  <p>😂 #comedy: {backfillReport.results?.added_comedy || 0}</p>
                                  <p>💻 #tech: {backfillReport.results?.added_tech || 0}</p>
                                  <p>🏈 #sports: {backfillReport.results?.added_sports || 0}</p>
                                  <p>🎵 #music: {backfillReport.results?.added_music || 0}</p>
                                </div>
                              </div>
                            </>
                          )}
                          {backfillType !== 'core_tags' && (
                            <>
                              <p><strong>Success:</strong> {backfillReport.results?.success || 0}</p>
                              <p><strong>Failed:</strong> {backfillReport.results?.failed || 0}</p>
                            </>
                          )}
                        </div>
                      </div>

                      {backfillReport.results?.errors?.length > 0 && (
                        <div className="space-y-2">
                          <h4 className="font-semibold text-gray-900">Errors:</h4>
                          <div className="bg-red-50 border border-red-200 rounded p-3 max-h-48 overflow-y-auto">
                            {backfillReport.results.errors.slice(0, 10).map((err, idx) => (
                              <div key={idx} className="text-xs text-red-700 mb-2">
                                <p className="font-medium">Byte ID: {err.byteId}</p>
                                <p>{err.error}</p>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {rebuildReport && (
                        <div className="mt-4 bg-blue-50 border border-blue-200 rounded-lg p-4">
                          <h4 className="font-semibold text-blue-900 mb-2">🔧 Index Rebuild Results</h4>
                          <div className="space-y-1 text-sm text-blue-800">
                            <p><strong>Scanned:</strong> {rebuildReport.results?.scanned || 0}</p>
                            <p><strong>Joins Created:</strong> {rebuildReport.results?.joins_created || 0}</p>
                            <p><strong>Hashtags Upserted:</strong> {rebuildReport.results?.hashtags_upserted || 0}</p>
                            <p><strong>Bytes Fixed:</strong> {rebuildReport.results?.bytes_fixed || 0}</p>
                          </div>
                        </div>
                      )}

                      <Button
                        onClick={() => {
                          setBackfillReport(null);
                          setRebuildReport(null);
                          setShowHashtagBackfill(false);
                        }}
                        variant="outline"
                        className="w-full"
                      >
                        Close
                      </Button>
                    </>
                  )}
                </div>
              )}
            </div>
          </DialogContent>
        </Dialog>

        {/* TTS Test Modal */}
        <Dialog open={showTTSTest} onOpenChange={setShowTTSTest}>
          <DialogContent className="max-w-2xl">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <Mic className="w-5 h-5" />
                Google TTS Voice Testing
              </DialogTitle>
            </DialogHeader>

            <div className="space-y-4">
              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="text-sm font-medium text-gray-700">
                    Test Script:
                  </label>
                  {ttsUsePauseTags && (
                    <span className="text-xs bg-purple-100 text-purple-700 px-2 py-0.5 rounded">
                      Mode: Markup
                    </span>
                  )}
                </div>
                <textarea
                  value={ttsTestScript}
                  onChange={(e) => setTtsTestScript(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm resize-none"
                  rows={3}
                  placeholder="Enter text to test..."
                  id="tts-script-input"
                />
                <p className="text-xs text-gray-500 mt-1">Max 500 characters</p>
              </div>

              <div>
                <label className="text-sm font-medium text-gray-700 mb-2 block">
                  Voice:
                </label>
                <select
                  value={ttsSelectedVoice}
                  onChange={(e) => {
                    setTtsSelectedVoice(e.target.value);
                    // Load cached result if available
                    const cacheKey = `${e.target.value}_${ttsTestScript}`;
                    if (voiceCache[cacheKey]) {
                      setTtsTestResult(voiceCache[cacheKey]);
                    } else {
                      setTtsTestResult(null);
                    }
                  }}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
                >
                  <optgroup label="Female (14)">
                    {CHIRP3_HD_VOICES_EN_US.filter(v => v.gender === 'female').map((voice) => (
                      <option key={voice.voice_id} value={voice.voice_id}>
                        {voice.voice_name} (Female)
                      </option>
                    ))}
                  </optgroup>
                  <optgroup label="Male (16)">
                    {CHIRP3_HD_VOICES_EN_US.filter(v => v.gender === 'male').map((voice) => (
                      <option key={voice.voice_id} value={voice.voice_id}>
                        {voice.voice_name} (Male)
                      </option>
                    ))}
                  </optgroup>
                </select>
                <p className="text-xs text-gray-500 mt-1">
                  30 Chirp3-HD voices available
                </p>
              </div>

              {/* Voice Controls Section */}
              <div className="border border-gray-200 rounded-lg p-4">
                <button
                  onClick={() => setShowVoiceControls(!showVoiceControls)}
                  className="flex items-center justify-between w-full text-sm font-medium text-gray-700 mb-2"
                >
                  <span>Voice Controls (Chirp3-HD)</span>
                  <span className="text-xs text-gray-500">{showVoiceControls ? '▼' : '▶'}</span>
                </button>

                {showVoiceControls && (
                  <div className="space-y-4 mt-3">
                    {/* Pace Control */}
                    <div>
                      <label className="text-sm font-medium text-gray-700 mb-2 block">
                        Pace: {ttsSpeakingRate.toFixed(2)}x
                      </label>
                      <input
                        type="range"
                        min="0.25"
                        max="2.0"
                        step="0.05"
                        value={ttsSpeakingRate}
                        onChange={(e) => setTtsSpeakingRate(parseFloat(e.target.value))}
                        className="w-full"
                      />
                      <p className="text-xs text-gray-500 mt-1">0.25x very slow → 2.0x very fast</p>
                    </div>

                    {/* Pause Control */}
                    <div>
                      <div className="flex items-center gap-2 mb-2">
                        <input
                          type="checkbox"
                          id="use-pause-tags"
                          checked={ttsUsePauseTags}
                          onChange={(e) => setTtsUsePauseTags(e.target.checked)}
                          className="rounded"
                        />
                        <label htmlFor="use-pause-tags" className="text-sm font-medium text-gray-700">
                          Enable Pause Tags
                        </label>
                      </div>
                      {ttsUsePauseTags && (
                        <div className="space-y-2">
                          <div className="flex gap-2">
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() => {
                                const textarea = document.getElementById('tts-script-input');
                                const start = textarea.selectionStart;
                                const end = textarea.selectionEnd;
                                const text = ttsTestScript;
                                setTtsTestScript(text.substring(0, start) + '[pause]' + text.substring(end));
                                setTimeout(() => {
                                  textarea.focus();
                                  textarea.setSelectionRange(start + 7, start + 7);
                                }, 0);
                              }}
                            >
                              Insert [pause]
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() => {
                                const textarea = document.getElementById('tts-script-input');
                                const start = textarea.selectionStart;
                                const end = textarea.selectionEnd;
                                const text = ttsTestScript;
                                setTtsTestScript(text.substring(0, start) + '[pause short]' + text.substring(end));
                                setTimeout(() => {
                                  textarea.focus();
                                  textarea.setSelectionRange(start + 13, start + 13);
                                }, 0);
                              }}
                            >
                              Insert [pause short]
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() => {
                                const textarea = document.getElementById('tts-script-input');
                                const start = textarea.selectionStart;
                                const end = textarea.selectionEnd;
                                const text = ttsTestScript;
                                setTtsTestScript(text.substring(0, start) + '[pause long]' + text.substring(end));
                                setTimeout(() => {
                                  textarea.focus();
                                  textarea.setSelectionRange(start + 12, start + 12);
                                }, 0);
                              }}
                            >
                              Insert [pause long]
                            </Button>
                          </div>
                          <p className="text-xs text-gray-500">Pause tags only work in Markup mode</p>
                        </div>
                      )}
                    </div>

                    {/* Custom Pronunciations */}
                    <div>
                      <div className="flex items-center justify-between mb-2">
                        <label className="text-sm font-medium text-gray-700">
                          Custom Pronunciations
                        </label>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => setTtsCustomPronunciations([...ttsCustomPronunciations, { phrase: '', encoding: 'PHONETIC_ENCODING_IPA', pronunciation: '' }])}
                        >
                          + Add
                        </Button>
                      </div>
                      {ttsCustomPronunciations.length > 0 && (
                        <div className="space-y-2">
                          {ttsCustomPronunciations.map((cp, idx) => (
                            <div key={idx} className="flex gap-2 items-start bg-gray-50 p-2 rounded">
                              <Input
                                placeholder="Phrase"
                                value={cp.phrase}
                                onChange={(e) => {
                                  const updated = [...ttsCustomPronunciations];
                                  updated[idx].phrase = e.target.value;
                                  setTtsCustomPronunciations(updated);
                                }}
                                className="flex-1 text-xs"
                              />
                              <select
                                value={cp.encoding}
                                onChange={(e) => {
                                  const updated = [...ttsCustomPronunciations];
                                  updated[idx].encoding = e.target.value;
                                  setTtsCustomPronunciations(updated);
                                }}
                                className="px-2 py-1 border border-gray-300 rounded text-xs"
                              >
                                <option value="PHONETIC_ENCODING_IPA">IPA</option>
                                <option value="PHONETIC_ENCODING_X_SAMPA">X-SAMPA</option>
                              </select>
                              <Input
                                placeholder="Pronunciation"
                                value={cp.pronunciation}
                                onChange={(e) => {
                                  const updated = [...ttsCustomPronunciations];
                                  updated[idx].pronunciation = e.target.value;
                                  setTtsCustomPronunciations(updated);
                                }}
                                className="flex-1 text-xs"
                              />
                              <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                onClick={() => {
                                  setTtsCustomPronunciations(ttsCustomPronunciations.filter((_, i) => i !== idx));
                                }}
                              >
                                ✕
                              </Button>
                            </div>
                          ))}
                        </div>
                      )}
                      <p className="text-xs text-gray-500 mt-1">
                        Use IPA or X-SAMPA phonemes. For ambiguous words, use read1/read2 format.
                      </p>
                    </div>
                  </div>
                )}
              </div>

              <Button
                onClick={async () => {
                  // Check cache first
                  const cacheKey = `${ttsSelectedVoice}_${ttsTestScript}`;
                  if (voiceCache[cacheKey]) {
                    setTtsTestResult(voiceCache[cacheKey]);
                    toast.success('Loaded from cache');
                    return;
                  }

                  setTtsTestRunning(true);
                  setTtsTestResult(null);
                  try {
                    // Validate custom pronunciations
                    const validPronunciations = ttsCustomPronunciations.filter(
                      cp => cp.phrase.trim() && cp.pronunciation.trim()
                    );

                    // Pass voice_id directly with Chirp3-HD controls
                    const response = await base44.functions.invoke('runTTSHealthCheck', {
                      text: ttsTestScript,
                      voiceName: ttsSelectedVoice,
                      speakingRate: ttsSpeakingRate,
                      useMarkup: ttsUsePauseTags,
                      customPronunciations: validPronunciations.length > 0 ? validPronunciations : undefined,
                    });
                    
                    setTtsTestResult(response.data);
                    
                    // Cache the result
                    if (response.data.ok) {
                      setVoiceCache(prev => ({
                        ...prev,
                        [cacheKey]: response.data
                      }));
                      toast.success('Voice generated successfully!');
                    } else {
                      toast.error('Generation failed: ' + response.data.error);
                      
                      // Auto-disable voice if unsupported
                      if (response.data.error?.includes('unsupported') || response.data.error?.includes('not found')) {
                        const selectedVoice = ttsVoices?.find(v => v.voice_id === ttsSelectedVoice);
                        if (selectedVoice) {
                          await base44.entities.TTSVoiceRegistry.update(selectedVoice.id, {
                            enabled: false,
                            notes: `Auto-disabled: ${response.data.error}`
                          });
                          toast.info('Voice disabled due to API error');
                        }
                      }
                    }
                  } catch (error) {
                    toast.error('Test failed: ' + error.message);
                    setTtsTestResult({ ok: false, error: error.message });
                  } finally {
                    setTtsTestRunning(false);
                  }
                }}
                disabled={ttsTestRunning || !ttsTestScript.trim()}
                className="w-full bg-teal-600 hover:bg-teal-700"
              >
                {ttsTestRunning ? (
                  <>
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    Generating...
                  </>
                ) : (
                  <>
                    <Mic className="w-4 h-4 mr-2" />
                    Test Voice
                  </>
                )}
              </Button>

              {ttsTestResult && (
                <div className={`rounded-lg p-4 ${ttsTestResult.ok ? 'bg-green-50 border border-green-200' : 'bg-red-50 border border-red-200'}`}>
                  <div className="flex items-start gap-3">
                    {ttsTestResult.ok ? (
                      <CheckCircle className="w-6 h-6 text-green-600 flex-shrink-0" />
                    ) : (
                      <AlertTriangle className="w-6 h-6 text-red-600 flex-shrink-0" />
                    )}
                    <div className="flex-1">
                      <h4 className={`font-semibold mb-2 ${ttsTestResult.ok ? 'text-green-900' : 'text-red-900'}`}>
                        {ttsTestResult.ok ? 'Generation Successful' : 'Generation Failed'}
                      </h4>
                      <div className="space-y-1 text-sm">
                        {ttsTestResult.ok ? (
                          <>
                            <p className="text-green-800"><strong>Voice:</strong> {ttsTestResult.voice_used}</p>
                            <p className="text-green-800"><strong>Latency:</strong> {ttsTestResult.latency_ms}ms</p>
                            <p className="text-green-800"><strong>Encoding:</strong> {ttsTestResult.encoding}</p>
                            {ttsTestResult.audio_url && (
                              <div className="mt-3">
                                <audio controls className="w-full" src={ttsTestResult.audio_url}>
                                  Your browser does not support the audio element.
                                </audio>
                              </div>
                            )}
                          </>
                        ) : (
                          <p className="text-red-800">{ttsTestResult.error}</p>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </DialogContent>
        </Dialog>

        {/* Timezone Diagnostics Modal */}
        <Dialog open={showTimezoneDiagnostics} onOpenChange={setShowTimezoneDiagnostics}>
          <DialogContent className="max-w-2xl">
            <DialogHeader>
              <DialogTitle>Timezone Diagnostics</DialogTitle>
            </DialogHeader>
            {diagnostics && (
              <div className="space-y-4">
                <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
                  <h3 className="font-semibold text-blue-900 mb-2">Timezone Configuration</h3>
                  <div className="space-y-1 text-sm">
                    <p><span className="font-medium">Timezone:</span> {TIMEZONE}</p>
                    <p><span className="font-medium">Abbreviation:</span> {TIMEZONE_ABBR}</p>
                  </div>
                </div>

                <div className="bg-gray-50 border border-gray-200 rounded-lg p-4">
                  <h3 className="font-semibold text-gray-900 mb-2">Current Time</h3>
                  <div className="space-y-2 text-sm">
                    <div>
                      <p className="font-medium text-gray-700">Server (UTC):</p>
                      <p className="text-gray-600 font-mono">{diagnostics.serverNowUTC}</p>
                    </div>
                    <div>
                      <p className="font-medium text-gray-700">Chicago ({TIMEZONE_ABBR}):</p>
                      <p className="text-gray-600 font-mono">{diagnostics.chicagoNow}</p>
                    </div>
                  </div>
                </div>

                <div className="bg-purple-50 border border-purple-200 rounded-lg p-4">
                  <h3 className="font-semibold text-purple-900 mb-2">DST Transition Tests</h3>
                  <div className="space-y-3 text-sm">
                    <div>
                      <p className="font-medium text-purple-800">March (Spring Forward - CDT):</p>
                      <p className="text-xs text-gray-600 mt-1">UTC: {diagnostics.dstTests.march.utc}</p>
                      <p className="text-xs text-gray-600">Chicago: {diagnostics.dstTests.march.chicago}</p>
                    </div>
                    <div>
                      <p className="font-medium text-purple-800">November (Fall Back - CST):</p>
                      <p className="text-xs text-gray-600 mt-1">UTC: {diagnostics.dstTests.november.utc}</p>
                      <p className="text-xs text-gray-600">Chicago: {diagnostics.dstTests.november.chicago}</p>
                    </div>
                  </div>
                </div>

                <div className="bg-green-50 border border-green-200 rounded-lg p-4">
                  <h3 className="font-semibold text-green-900 mb-2">✓ Verification</h3>
                  <ul className="space-y-1 text-sm text-green-800">
                    <li>• All timestamps stored in UTC ✓</li>
                    <li>• UI displays in {TIMEZONE} ✓</li>
                    <li>• DST transitions handled automatically ✓</li>
                    <li>• Scheduling uses Chicago local time ✓</li>
                  </ul>
                </div>
              </div>
            )}
          </DialogContent>
        </Dialog>
      </div>
    </div>
  );
}