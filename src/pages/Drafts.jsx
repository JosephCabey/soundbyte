import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { base44 } from '@/api/base44Client';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { Loader2, PlayCircle, CheckCircle2, XCircle, Clock, AlertCircle, Trash2, ArrowLeft, Play, Image as ImageIcon, Eye, Edit2, Copy, RefreshCw, ExternalLink, Link as LinkIcon } from 'lucide-react';
import { toast } from 'sonner';
import { createPageUrl } from '../utils';

export default function Drafts() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const urlParams = new URLSearchParams(window.location.search);
  const channelFilter = urlParams.get('channelId');
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [showDebugPanel, setShowDebugPanel] = useState(false);
  const [draftWithSourceDebug, setDraftWithSourceDebug] = useState(null);

  const handleToggleSourceDebug = (draftId) => {
    setDraftWithSourceDebug(draftWithSourceDebug?.id === draftId ? null : { id: draftId });
  };

  const { data: allDrafts = [], isLoading } = useQuery({
    queryKey: ['drafts'],
    queryFn: async () => {
      // Fetch drafts from last 7 days
      const sevenDaysAgo = new Date();
      sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
      const allDrafts = await base44.entities.Draft.list('-created_date', 10000);
      return allDrafts.filter(d => new Date(d.created_date) >= sevenDaysAgo);
    },
    refetchInterval: 2000, // Auto-refresh every 2s to see pipeline progress
  });

  const filteredDrafts = channelFilter 
    ? allDrafts.filter(d => d.channelId === channelFilter)
    : allDrafts;

  const { data: channels = [] } = useQuery({
    queryKey: ['aiChannels'],
    queryFn: () => base44.entities.AiChannel.list('-created_date'),
  });

  const { data: debugDrafts = [] } = useQuery({
    queryKey: ['debugDrafts'],
    queryFn: () => base44.entities.Draft.list('-created_date', 20),
    enabled: showDebugPanel,
    refetchInterval: showDebugPanel ? 5000 : false,
  });

  const { data: sourceAttempts = [] } = useQuery({
    queryKey: ['sourceAttempts', draftWithSourceDebug?.id],
    queryFn: () => base44.entities.SourceFetchAttempt.filter({ draft_id: draftWithSourceDebug.id }),
    enabled: !!draftWithSourceDebug,
  });

  const continueMutation = useMutation({
    mutationFn: async (draftId) => {
      const response = await base44.functions.invoke('continueDraftPipeline', { draftId });
      return response.data;
    },
    onSuccess: (data) => {
      toast.success(data.message || 'Pipeline continued');
      queryClient.invalidateQueries({ queryKey: ['aiDrafts'] });
    },
    onError: (error) => {
      toast.error(`Failed: ${error.message}`);
    },
  });

  const deleteAllMutation = useMutation({
    mutationFn: async () => {
      const response = await base44.functions.invoke('deleteAllDrafts', {
        channelId: channelFilter || undefined,
        confirm: true,
      });
      return response.data;
    },
    onSuccess: (data) => {
      toast.success(data.message || `Deleted ${data.deleted} drafts`);
      queryClient.invalidateQueries({ queryKey: ['drafts'] });
      setShowDeleteModal(false);
    },
    onError: (error) => {
      toast.error(`Failed: ${error.message}`);
    },
  });

  const fixChannelLinksMutation = useMutation({
    mutationFn: async () => {
      const response = await base44.functions.invoke('fixMissingChannelLinks', {});
      return response.data;
    },
    onSuccess: (data) => {
      toast.success(data.message);
      queryClient.invalidateQueries({ queryKey: ['drafts', 'debugDrafts'] });
    },
    onError: (error) => {
      toast.error(`Failed: ${error.message}`);
    },
  });

  const fixPublishedLinksMutation = useMutation({
    mutationFn: async () => {
      const response = await base44.functions.invoke('fixPublishedChannelLinks', {});
      return response.data;
    },
    onSuccess: (data) => {
      toast.success(`Fixed ${data.fixed} published bytes, ${data.skipped} already correct`);
      queryClient.invalidateQueries({ queryKey: ['drafts', 'debugDrafts'] });
    },
    onError: (error) => {
      toast.error(`Failed: ${error.message}`);
    },
  });

  const draftsByStatus = {
    all: filteredDrafts,
    processing: filteredDrafts.filter(d => d.status === 'processing' || d.pipeline_status === 'running'),
    review: filteredDrafts.filter(d => d.status === 'review'),
    ready: filteredDrafts.filter(d => d.status === 'ready'),
    scheduled: filteredDrafts.filter(d => d.status === 'scheduled'),
    published: filteredDrafts.filter(d => d.status === 'published'),
    failed: filteredDrafts.filter(d => d.status === 'failed'),
  };

  const getChannel = (channelId) => channels.find(c => c.id === channelId);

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
        <div className="mb-8">
          <Button
            variant="ghost"
            onClick={() => navigate(-1)}
            className="mb-4"
          >
            <ArrowLeft className="w-4 h-4 mr-2" />
            Back
          </Button>
          <div className="flex items-start justify-between">
            <div>
              <h1 className="text-3xl font-bold text-gray-900 mb-2">Draft Queue</h1>
              <p className="text-gray-600">Manage AI-generated content drafts</p>
              {channelFilter && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => navigate(createPageUrl('Drafts'))}
                  className="mt-2"
                >
                  Clear Filter
                </Button>
              )}
            </div>
            <div className="flex gap-2">
              <Button
                variant="outline"
                onClick={() => setShowDebugPanel(!showDebugPanel)}
              >
                {showDebugPanel ? 'Hide' : 'Show'} Debug
              </Button>
              <Button
                variant="secondary"
                onClick={() => fixChannelLinksMutation.mutate()}
                disabled={fixChannelLinksMutation.isPending}
              >
                {fixChannelLinksMutation.isPending ? (
                  <>
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    Fixing...
                  </>
                ) : (
                  'Fix Missing Channel Links'
                )}
              </Button>
              <Button
                variant="secondary"
                onClick={() => fixPublishedLinksMutation.mutate()}
                disabled={fixPublishedLinksMutation.isPending}
              >
                {fixPublishedLinksMutation.isPending ? (
                  <>
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    Repairing...
                  </>
                ) : (
                  'Fix Published Channel Links'
                )}
              </Button>
              <Button
                variant="destructive"
                onClick={() => setShowDeleteModal(true)}
                disabled={filteredDrafts.length === 0}
              >
                <Trash2 className="w-4 h-4 mr-2" />
                Delete All Drafts
              </Button>
            </div>
          </div>
        </div>

        {/* Debug Panel */}
        {showDebugPanel && (
          <Card className="mb-6">
            <CardHeader>
              <div className="flex items-center justify-between">
                <CardTitle>Debug: Last 20 Drafts</CardTitle>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => queryClient.invalidateQueries({ queryKey: ['debugDrafts'] })}
                >
                  Refresh
                </Button>
              </div>
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="border-b">
                    <tr className="text-left">
                      <th className="pb-2 font-medium">Created At</th>
                      <th className="pb-2 font-medium">Channel</th>
                      <th className="pb-2 font-medium">Status</th>
                      <th className="pb-2 font-medium">Title</th>
                      <th className="pb-2 font-medium">ID</th>
                    </tr>
                  </thead>
                  <tbody>
                    {debugDrafts.map((draft) => {
                      const channel = getChannel(draft.channelId);
                      return (
                        <tr key={draft.id} className="border-b hover:bg-gray-50">
                          <td className="py-2 text-xs text-gray-600">
                            {new Date(draft.created_date).toLocaleString()}
                          </td>
                          <td className="py-2 text-gray-900">
                            {channel?.display_name || 'Unknown'}
                          </td>
                          <td className="py-2">
                            <Badge variant={
                              draft.status === 'failed' ? 'destructive' :
                              draft.status === 'ready' ? 'default' :
                              'secondary'
                            }>
                              {draft.status}
                            </Badge>
                          </td>
                          <td className="py-2 text-gray-700">
                            {draft.title || '(no title)'}
                          </td>
                          <td className="py-2 text-xs text-gray-500 font-mono">
                            {draft.id}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        )}

        <Tabs defaultValue="all" className="space-y-6">
          <TabsList>
            <TabsTrigger value="all">
              All ({draftsByStatus.all.length})
            </TabsTrigger>
            <TabsTrigger value="processing">
              Processing ({draftsByStatus.processing.length})
            </TabsTrigger>
            <TabsTrigger value="review">
              Review ({draftsByStatus.review.length})
            </TabsTrigger>
            <TabsTrigger value="ready">
              Ready ({draftsByStatus.ready.length})
            </TabsTrigger>
            <TabsTrigger value="scheduled">
              Scheduled ({draftsByStatus.scheduled.length})
            </TabsTrigger>
            <TabsTrigger value="published">
              Published ({draftsByStatus.published.length})
            </TabsTrigger>
            <TabsTrigger value="failed">
              Failed ({draftsByStatus.failed.length})
            </TabsTrigger>
          </TabsList>

          {Object.entries(draftsByStatus).map(([status, statusDrafts]) => (
            <TabsContent key={status} value={status} className="space-y-4">
              {statusDrafts.length === 0 ? (
                <Card>
                  <CardContent className="py-12 text-center text-gray-500">
                    No {status} drafts
                  </CardContent>
                </Card>
              ) : (
                <div className="grid gap-4">
                  {statusDrafts.map((draft) => (
                    <React.Fragment key={draft.id}>
                      <DraftCard
                        draft={draft}
                        channel={getChannel(draft.channelId)}
                        onContinue={() => continueMutation.mutate(draft.id)}
                        isContinuing={continueMutation.isPending && continueMutation.variables === draft.id}
                        sourceAttempts={draftWithSourceDebug?.id === draft.id ? sourceAttempts : []}
                        onToggleSourceDebug={handleToggleSourceDebug}
                        isDebugOpen={draftWithSourceDebug?.id === draft.id}
                      />
                    </React.Fragment>
                  ))}
                </div>
              )}
            </TabsContent>
          ))}
        </Tabs>

        {/* Delete All Confirmation Modal */}
        <Dialog open={showDeleteModal} onOpenChange={setShowDeleteModal}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Delete All Drafts?</DialogTitle>
              <DialogDescription>
                This will permanently delete all {channelFilter ? 'drafts for this channel' : 'drafts across all channels'}.
                Published content will not be affected.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4 py-4">
              <div className="bg-red-50 border border-red-200 rounded-lg p-4">
                <p className="text-sm text-red-800 font-medium mb-2">
                  {filteredDrafts.filter(d => d.status !== 'published').length} drafts will be deleted
                </p>
                <ul className="text-xs text-red-700 space-y-1">
                  <li>• Processing: {draftsByStatus.processing.length}</li>
                  <li>• Review: {draftsByStatus.review.length}</li>
                  <li>• Ready: {draftsByStatus.ready.length}</li>
                  <li>• Scheduled: {draftsByStatus.scheduled.length}</li>
                  <li>• Failed: {draftsByStatus.failed.length}</li>
                </ul>
              </div>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  onClick={() => setShowDeleteModal(false)}
                  className="flex-1"
                >
                  Cancel
                </Button>
                <Button
                  variant="destructive"
                  onClick={() => deleteAllMutation.mutate()}
                  disabled={deleteAllMutation.isPending}
                  className="flex-1"
                >
                  {deleteAllMutation.isPending ? (
                    <>
                      <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                      Deleting...
                    </>
                  ) : (
                    <>
                      <Trash2 className="w-4 h-4 mr-2" />
                      Delete All
                    </>
                  )}
                </Button>
              </div>
            </div>
          </DialogContent>
        </Dialog>
      </div>
    </div>
  );
}

function DraftCard({ draft, channel, onContinue, isContinuing, sourceAttempts = [], onToggleSourceDebug, isDebugOpen }) {
  const [isPlaying, setIsPlaying] = React.useState(false);
  const [isRunningPipeline, setIsRunningPipeline] = React.useState(false);
  const [showErrorDetails, setShowErrorDetails] = React.useState(false);
  const [showResetModal, setShowResetModal] = React.useState(false);
  const [isResetting, setIsResetting] = React.useState(false);
  const [showScriptModal, setShowScriptModal] = React.useState(false);
  const [isEditingScript, setIsEditingScript] = React.useState(false);
  const [editedScript, setEditedScript] = React.useState('');
  const [isSavingScript, setIsSavingScript] = React.useState(false);
  const [showPreviewModal, setShowPreviewModal] = React.useState(false);
  const [isPublishing, setIsPublishing] = React.useState(false);
  const audioRef = React.useRef(new Audio());
  const queryClient = useQueryClient();

  const toggleAudio = () => {
    if (!draft.audioUrl) return;
    
    if (isPlaying) {
      audioRef.current.pause();
      setIsPlaying(false);
    } else {
      audioRef.current.src = draft.audioUrl;
      audioRef.current.play();
      setIsPlaying(true);
    }
  };

  React.useEffect(() => {
    const audio = audioRef.current;
    const handleEnded = () => setIsPlaying(false);
    audio.addEventListener('ended', handleEnded);
    return () => {
      audio.removeEventListener('ended', handleEnded);
      audio.pause();
    };
  }, []);

  const runPipelineMutation = useMutation({
    mutationFn: async ({ forceRestart = false }) => {
      const response = await base44.functions.invoke('runDraftPipeline', {
        draftId: draft.id,
        mode: 'manual',
        force_restart: forceRestart,
      });
      return response.data;
    },
    onSuccess: async () => {
      toast.success('Pipeline started');
      await new Promise(r => setTimeout(r, 1000));
      queryClient.invalidateQueries({ queryKey: ['drafts', 'debugDrafts'] });
    },
    onError: (error) => {
      toast.error(`Pipeline error: ${error.message}`);
    },
  });

  const resetMutation = useMutation({
    mutationFn: async () => {
      await base44.entities.Draft.update(draft.id, {
        status: 'queued',
        title: null,
        scriptText: null,
        audioUrl: null,
        imageUrl: null,
        sourcesStatus: 'not_started',
        scriptStatus: 'not_started',
        titleStatus: 'not_started',
        audioStatus: 'not_started',
        imageStatus: 'not_started',
        errorMessage: null,
      });
      return true;
    },
    onSuccess: () => {
      toast.success('Draft reset. Ready to run.');
      queryClient.invalidateQueries({ queryKey: ['drafts', 'debugDrafts'] });
      setShowResetModal(false);
    },
    onError: (error) => {
      toast.error(`Reset error: ${error.message}`);
    },
  });

  const handleRunPipeline = async (forceRestart = false) => {
    setIsRunningPipeline(true);
    await runPipelineMutation.mutateAsync({ forceRestart });
    setIsRunningPipeline(false);
  };

  const handleReset = async () => {
    setIsResetting(true);
    await resetMutation.mutateAsync();
    setIsResetting(false);
  };

  const handleOpenScriptModal = (editMode = false) => {
    setIsEditingScript(editMode);
    setEditedScript(draft.scriptText || '');
    setShowScriptModal(true);
  };

  const handleCopyScript = () => {
    navigator.clipboard.writeText(draft.scriptText || '');
    toast.success('Script copied to clipboard');
  };

  const saveScriptMutation = useMutation({
    mutationFn: async (newScript) => {
      const user = await base44.auth.me();
      const updates = {
        scriptText: newScript,
        updated_date: new Date().toISOString(),
        generation_log: [
          ...(draft.generation_log || []),
          {
            timestamp: new Date().toISOString(),
            step: 'script',
            message: `Script manually edited by ${user.full_name || user.email}`,
          },
        ],
      };

      // Mark audio and image as stale if they were already done
      if (draft.audioStatus === 'done') {
        updates.audioStatus = 'stale';
      }
      if (draft.imageStatus === 'done') {
        updates.imageStatus = 'stale';
      }

      await base44.entities.Draft.update(draft.id, updates);
      return updates;
    },
    onSuccess: () => {
      toast.success('Script saved successfully');
      queryClient.invalidateQueries({ queryKey: ['drafts', 'debugDrafts'] });
      setShowScriptModal(false);
      setIsEditingScript(false);
    },
    onError: (error) => {
      toast.error(`Failed to save: ${error.message}`);
    },
  });

  const handleSaveScript = async () => {
    if (!editedScript.trim()) {
      toast.error('Script cannot be empty');
      return;
    }
    setIsSavingScript(true);
    await saveScriptMutation.mutateAsync(editedScript);
    setIsSavingScript(false);
  };

  const fixSourcesMutation = useMutation({
    mutationFn: async () => {
      // Re-run sources step to fetch fresh articles
      const response = await base44.functions.invoke('runDraftPipeline', {
        draftId: draft.id,
        mode: 'manual',
        force_restart: false,
      });
      return response.data;
    },
    onSuccess: () => {
      toast.success('Sources refreshed - review and regenerate script');
      queryClient.invalidateQueries({ queryKey: ['drafts', 'debugDrafts'] });
    },
    onError: (error) => {
      toast.error(`Failed to fix sources: ${error.message}`);
    },
  });

  const publishMutation = useMutation({
    mutationFn: async () => {
      // Pre-validate before calling backend
      if (!draft.audioUrl) {
        throw new Error('Cannot publish: missing audio. Run Pipeline Now first.');
      }
      if (!draft.imageUrl) {
        throw new Error('Cannot publish: missing cover image. Run Pipeline Now first.');
      }
      if (!draft.channelId) {
        throw new Error('Cannot publish: draft has no channel linked.');
      }
      const response = await base44.functions.invoke('publishDraftNow', {
        draft_id: draft.id,
      });
      if (!response.data?.ok) {
        throw new Error(response.data?.error || 'Publish failed');
      }
      return response.data;
    },
    onSuccess: (data) => {
      console.log(`[DraftCard] Publish success`, { data });
      toast.success(`Published ✅ (Byte: ${data.published_byte_id})`);
      
      // Force immediate refetch of all feeds
      queryClient.invalidateQueries({ queryKey: ['drafts'] });
      queryClient.invalidateQueries({ queryKey: ['debugDrafts'] });
      queryClient.invalidateQueries({ queryKey: ['latestBytes'], exact: false });
      queryClient.invalidateQueries({ queryKey: ['bytes'] });
      
      if (data.channel_handle) {
        queryClient.invalidateQueries({ queryKey: ['channelBytes', data.channel_handle] });
        queryClient.invalidateQueries({ queryKey: ['channel', data.channel_handle] });
      }
      
      setShowPreviewModal(false);
    },
    onError: (error) => {
      toast.error(error.message || 'Publish failed');
    },
  });

  const handlePublishNow = async () => {
    setIsPublishing(true);
    await publishMutation.mutateAsync().catch(() => {});
    setIsPublishing(false);
  };

  // Check if draft is stuck (processing > 2 minutes with no updates)
  const isStuck = draft.pipeline_status === 'running' && draft.last_attempt_at && 
    (Date.now() - new Date(draft.last_attempt_at).getTime()) > 2 * 60 * 1000;

  const showResetButton = draft.status === 'failed' || isStuck;

  const steps = [
    { key: 'sources', label: 'Sources', status: draft.sourcesStatus },
    { key: 'script', label: 'Script', status: draft.scriptStatus },
    { key: 'title', label: 'Title', status: draft.titleStatus },
    { key: 'hashtags', label: 'Tags', status: draft.hashtagsStatus },
    { 
      key: 'audio', 
      label: 'Audio', 
      status: draft.audioStatus,
      isStale: draft.audioStatus === 'stale'
    },
    { 
      key: 'image', 
      label: 'Image', 
      status: draft.imageStatus,
      isStale: draft.imageStatus === 'stale'
    },
  ];

  const getStatusIcon = (status, isStale = false) => {
    if (isStale) {
      return <AlertCircle className="w-4 h-4 text-orange-600" />;
    }
    switch (status) {
      case 'done':
        return <CheckCircle2 className="w-4 h-4 text-green-600" />;
      case 'running':
        return <Loader2 className="w-4 h-4 text-blue-600 animate-spin" />;
      case 'failed':
        return <XCircle className="w-4 h-4 text-red-600" />;
      case 'stale':
        return <AlertCircle className="w-4 h-4 text-orange-600" />;
      default:
        return <Clock className="w-4 h-4 text-gray-400" />;
    }
  };

  const getPipelineStatusBadge = (pipelineStatus, draft, channel) => {
    // If blocked, check if it's because of missing sources
    if (pipelineStatus === 'blocked') {
      const hasSources = (draft?.source_provider_ids?.length > 0) || (channel?.source_provider_ids?.length > 0);
      if (hasSources) {
        return <Badge variant="default">🟢 Using channel sources ({channel?.source_provider_ids?.length || 0})</Badge>;
      } else {
        return <Badge variant="destructive">🔴 Configure sources to continue</Badge>;
      }
    }

    switch (pipelineStatus) {
      case 'complete':
        return <Badge variant="default">✓ Complete</Badge>;
      case 'running':
        return <Badge variant="secondary">⏳ Running...</Badge>;
      case 'queued':
        return <Badge variant="secondary">⏸ Queued</Badge>;
      case 'failed':
        return <Badge variant="destructive">✗ Failed</Badge>;
      default:
        return <Badge variant="outline">—</Badge>;
    }
  };

  const formatTime = (timestamp) => {
    if (!timestamp) return 'N/A';
    const date = new Date(timestamp);
    return date.toLocaleString();
  };

  const showResumeButton = false;
  const showForceButton = false;

  return (
    <Card>
      <CardHeader>
        <div className="flex items-start justify-between">
          <div className="flex-1">
            <CardTitle className="text-lg mb-1">
              {draft.title || 'Untitled Draft'}
            </CardTitle>
            <p className="text-sm text-gray-500 mb-2">
              {channel?.display_name || draft.channelHandle || 'Unknown Channel'}
            </p>
            <div className="flex flex-wrap gap-2 mb-2">
              {getPipelineStatusBadge(draft.pipeline_status, draft, channel)}
            </div>
            <div className="flex flex-wrap gap-2">
              {!draft.channelId && (
                <Badge variant="destructive">
                  <AlertCircle className="w-3 h-3 mr-1" />
                  Missing Channel Link
                </Badge>
              )}
              <Badge variant="outline">
                {draft.current_step || 'sources'}
              </Badge>
              <Badge variant={
                draft.status === 'ready' ? 'default' : 
                draft.status === 'failed' ? 'destructive' : 
                'secondary'
              }>
                {draft.status}
              </Badge>
              {isStuck && (
                <Badge variant="destructive">
                  <Clock className="w-3 h-3 mr-1" />
                  Stuck
                </Badge>
              )}
            </div>
          </div>
          <div className="text-right">
            <div className="text-xs text-gray-500 mb-2">
              <p>Created: {formatTime(draft.created_date)}</p>
              {draft.publishedAt && (
                <p className="text-green-600 font-medium">Published: {formatTime(draft.publishedAt)}</p>
              )}
              {!draft.publishedAt && draft.last_heartbeat_at && (
                <p>Last heartbeat: {formatTime(draft.last_heartbeat_at)}</p>
              )}
            </div>
            <div className="space-y-1">
              {draft.status === 'published' ? (
                <>
                  <Button
                    size="sm"
                    onClick={() => {
                      const channelHandle = draft.channelHandle || channel?.handle;
                      if (!channelHandle) {
                        toast.error('Missing channel handle on draft. Please run Fix Published Channel Links.');
                        return;
                      }
                      const normalizedHandle = channelHandle.toLowerCase().trim().replace(/^@/, '');
                      window.open(`/PublicHandle?handle=${normalizedHandle}`, '_blank');
                    }}
                    className="w-full bg-green-600 hover:bg-green-700"
                  >
                    <ExternalLink className="w-3 h-3 mr-1" />
                    View Live
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      const channelHandle = draft.channelHandle || channel?.handle;
                      if (!channelHandle) {
                        toast.error('Missing channel handle on draft.');
                        return;
                      }
                      const normalizedHandle = channelHandle.toLowerCase().trim().replace(/^@/, '');
                      const publicUrl = `/PublicHandle?handle=${normalizedHandle}`;
                      navigator.clipboard.writeText(publicUrl);
                      toast.success('Link copied to clipboard');
                    }}
                    className="w-full text-xs"
                  >
                    <LinkIcon className="w-3 h-3 mr-1" />
                    Copy Link
                  </Button>
                </>
              ) : (
                <>
                  <Button
                    size="sm"
                    onClick={() => setShowPreviewModal(true)}
                    variant="secondary"
                    className="w-full"
                  >
                    <Eye className="w-3 h-3 mr-1" />
                    Preview
                  </Button>
                  <Button
                    size="sm"
                    onClick={() => handleRunPipeline(false)}
                    disabled={isRunningPipeline}
                    className="w-full bg-[#2BB3BB] hover:bg-[#229A9A]"
                  >
                    {isRunningPipeline ? (
                      <>
                        <Loader2 className="w-3 h-3 mr-1 animate-spin" />
                        Running...
                      </>
                    ) : (
                      'Run Pipeline Now'
                    )}
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => handleRunPipeline(true)}
                    disabled={isRunningPipeline}
                    className="w-full text-xs"
                  >
                    Restart Pipeline
                  </Button>
                </>
              )}
            </div>
          </div>
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        {/* Script Preview */}
        {draft.scriptText && (
          <div className="p-3 bg-gray-50 rounded-lg border border-gray-200">
            <div className="flex items-center justify-between mb-2">
              <p className="text-xs font-medium text-gray-700">Script Preview</p>
              <div className="flex gap-1">
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => handleOpenScriptModal(false)}
                  className="h-7 px-2 text-xs"
                >
                  <Eye className="w-3 h-3 mr-1" />
                  View Full Script
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => handleOpenScriptModal(true)}
                  className="h-7 px-2 text-xs"
                >
                  <Edit2 className="w-3 h-3 mr-1" />
                  Edit Script
                </Button>
              </div>
            </div>
            <p className="text-sm text-gray-600 line-clamp-3">{draft.scriptText}</p>
          </div>
        )}

        {/* Media Preview */}
        <div className="flex gap-2">
          {draft.audioUrl && (
            <Button
              variant="outline"
              size="sm"
              onClick={toggleAudio}
              className="flex-1"
            >
              {isPlaying ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  Playing
                </>
              ) : (
                <>
                  <Play className="w-4 h-4 mr-2" />
                  Play Audio
                </>
              )}
            </Button>
          )}
          
          {draft.imageUrl && (
            <div className="relative w-20 h-20 rounded-lg overflow-hidden border border-gray-200">
              <img 
                src={draft.imageUrl} 
                alt="Cover" 
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-black/40 flex items-center justify-center opacity-0 hover:opacity-100 transition-opacity">
                <ImageIcon className="w-6 h-6 text-white" />
              </div>
            </div>
          )}
        </div>

        {/* Hashtags Display */}
        {draft.hashtags && draft.hashtags.length > 0 && (
          <div className="p-3 bg-purple-50 rounded-lg border border-purple-200">
            <div className="flex items-center justify-between mb-2">
              <p className="text-xs font-medium text-purple-700">Hashtags ({draft.hashtags.length})</p>
              {draft.hashtagsStatus === 'done' && (
                <Badge variant="outline" className="text-xs bg-purple-100 text-purple-700">Ready</Badge>
              )}
            </div>
            <div className="flex flex-wrap gap-1">
              {draft.hashtags.map((tag, idx) => (
                <span key={idx} className="text-xs px-2 py-1 rounded bg-purple-100 text-purple-700 font-medium">
                  {tag}
                </span>
              ))}
            </div>
          </div>
        )}

        {/* Progress Steps */}
        <div className="grid grid-cols-6 gap-2">
          {steps.map((step) => (
            <div
              key={step.key}
              className={`p-3 rounded-lg border ${
                draft.current_step === step.key
                  ? 'bg-blue-50 border-blue-200'
                  : step.isStale
                  ? 'bg-orange-50 border-orange-200'
                  : 'bg-gray-50 border-gray-200'
              }`}
            >
              <div className="flex items-center justify-between mb-1">
                <span className="text-xs font-medium text-gray-700">{step.label}</span>
                {getStatusIcon(step.status, step.isStale)}
              </div>
              <p className="text-xs text-gray-500 capitalize">
                {step.isStale ? 'needs regen' : step.status || 'not_started'}
              </p>
            </div>
          ))}
        </div>

        {/* Source Scope Debug Panel */}
        {(draft.allowedSourceIds || draft.sourceArticles) && (
          <div className="p-3 bg-purple-50 border border-purple-200 rounded-lg">
            <p className="text-xs font-semibold text-purple-900 mb-2">🔍 Source Scope Debug</p>
            <div className="space-y-2 text-xs">
              <div className="flex gap-2">
                <span className="text-purple-700 font-medium">Channel:</span>
                <span className="text-purple-900">{draft.channelId?.slice(0, 8)}...</span>
              </div>
              <div className="flex gap-2">
                <span className="text-purple-700 font-medium">Allowed Sources:</span>
                <span className="text-purple-900 font-semibold">{draft.allowedSourceIds?.length || 0}</span>
                {draft.allowedSourceIds && draft.allowedSourceIds.length > 0 && (
                  <span className="text-purple-600 text-xs">
                    ({draft.allowedSourceIds.slice(0, 2).join(', ')}{draft.allowedSourceIds.length > 2 ? '...' : ''})
                  </span>
                )}
              </div>
              <div className="flex gap-2">
                <span className="text-purple-700 font-medium">Attached Sources:</span>
                <span className="text-purple-900 font-semibold">{draft.sourceArticles?.length || 0}</span>
              </div>
              {draft.sourceArticles && draft.allowedSourceIds && (() => {
                const allowedSet = new Set(draft.allowedSourceIds);
                const attachedIds = [...new Set(draft.sourceArticles.map(s => s.sourceId))];
                const diff = attachedIds.filter(id => !allowedSet.has(id));
                return diff.length > 0 ? (
                  <div className="p-2 bg-red-100 border border-red-300 rounded">
                    <p className="text-red-900 font-semibold">⚠️ SCOPE VIOLATION</p>
                    <p className="text-red-800">Wrong sources: {diff.join(', ')}</p>
                  </div>
                ) : (
                  <p className="text-green-700 font-medium">✓ All sources valid</p>
                );
              })()}
            </div>
          </div>
        )}

        {/* Source Articles Preview */}
        {draft.sourceArticles && draft.sourceArticles.length > 0 && (
          <div className="p-3 bg-blue-50 border border-blue-200 rounded-lg">
            <div className="flex items-center justify-between mb-2">
              <p className="text-xs font-medium text-blue-900">
                Attached Sources ({draft.sourceArticles.length})
              </p>
              {draft.sourceSelectionHash && (
                <Badge variant="outline" className="text-xs">
                  Hash: {draft.sourceSelectionHash}
                </Badge>
              )}
            </div>
            <div className="space-y-2 max-h-32 overflow-y-auto">
              {draft.sourceArticles.slice(0, 3).map((article, idx) => (
                <div key={idx} className="text-xs">
                  <p className="font-medium text-blue-900">{article.title}</p>
                  <p className="text-blue-700 truncate">{article.sourceName} • {article.category}</p>
                </div>
              ))}
              {draft.sourceArticles.length > 3 && (
                <p className="text-xs text-blue-600">+ {draft.sourceArticles.length - 3} more</p>
              )}
            </div>
          </div>
        )}

        {/* Publish Debug Info */}
        {draft.status === 'published' && draft.publishedPostId && (
          <div className="p-3 bg-green-50 border border-green-200 rounded-lg">
            <p className="text-xs font-semibold text-green-900 mb-2">✅ Published Byte Debug</p>
            <div className="space-y-1 text-xs">
              <div className="flex gap-2">
                <span className="text-green-700 font-medium">Byte ID:</span>
                <span className="text-green-900 font-mono">{draft.publishedPostId}</span>
              </div>
              <div className="flex gap-2">
                <span className="text-green-700 font-medium">Handle:</span>
                <span className="text-green-900 font-mono">@{draft.channelHandle || channel?.handle || 'unknown'}</span>
              </div>
              <div className="flex gap-2">
                <span className="text-green-700 font-medium">Live URI:</span>
                <span className="text-green-900 font-mono text-xs break-all">
                  {draft.channelHandle || channel?.handle 
                    ? `/PublicHandle?handle=${(draft.channelHandle || channel?.handle).toLowerCase().replace('@', '')}`
                    : '(missing channel handle)'}
                </span>
              </div>
              <div className="flex gap-2">
                <span className="text-green-700 font-medium">Published At:</span>
                <span className="text-green-900">{formatTime(draft.publishedAt)}</span>
              </div>
              {draft.publishedUrl && (
                <div className="flex gap-2">
                  <span className="text-green-700 font-medium">Live URL:</span>
                  <a 
                    href={draft.publishedUrl} 
                    target="_blank" 
                    rel="noopener noreferrer"
                    className="text-green-600 hover:text-green-800 underline truncate flex-1 min-w-0"
                  >
                    {draft.publishedUrl}
                  </a>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Generation Log */}
        {draft.generation_log && draft.generation_log.length > 0 && (
          <div className="p-3 bg-gray-50 border border-gray-200 rounded-lg">
            <p className="text-xs font-medium text-gray-700 mb-2">Generation Log</p>
            <div className="space-y-1 max-h-32 overflow-y-auto">
              {draft.generation_log.map((entry, idx) => (
                <div key={idx} className="text-xs flex gap-2">
                  <span className="text-gray-400 shrink-0">
                    {new Date(entry.timestamp).toLocaleTimeString()}
                  </span>
                  <Badge variant="outline" className="text-xs px-1 py-0 h-4">
                    {entry.step}
                  </Badge>
                  <span className="text-gray-600 break-all">{entry.message}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Source Mismatch Warning */}
        {draft.sourceMismatch && (
          <div className="p-4 bg-red-50 border-2 border-red-300 rounded-lg">
            <div className="flex gap-3 items-start">
              <AlertCircle className="w-5 h-5 text-red-600 flex-shrink-0 mt-0.5" />
              <div className="flex-1">
                <p className="font-semibold text-red-900 mb-1">⚠️ Source Mismatch Detected</p>
                <p className="text-sm text-red-800 mb-2">
                  {draft.sourceMismatchReason || 'Script content does not match attached sources.'}
                </p>
                <p className="text-xs text-red-700 mb-3">
                  The script discusses topics not found in the fetched sources. This may indicate AI hallucination or wrong source selection.
                </p>
                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => fixSourcesMutation.mutate()}
                    disabled={fixSourcesMutation.isPending}
                    className="text-red-700 border-red-300 hover:bg-red-100"
                  >
                    {fixSourcesMutation.isPending ? (
                      <>
                        <Loader2 className="w-3 h-3 mr-1 animate-spin" />
                        Fixing...
                      </>
                    ) : (
                      <>
                        <RefreshCw className="w-3 h-3 mr-1" />
                        Fix Sources
                      </>
                    )}
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => handleRunPipeline(true)}
                    disabled={isRunningPipeline}
                    className="text-red-700 border-red-300 hover:bg-red-100"
                  >
                    Regenerate Script
                  </Button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Blocked Status - Config Required */}
        {draft.pipeline_status === 'blocked' && draft.sourcesError?.includes('MISSING_SOURCES') && (
          <div className="p-4 bg-orange-50 border-2 border-orange-300 rounded-lg">
            <div className="flex gap-3 items-start">
              <AlertCircle className="w-5 h-5 text-orange-600 flex-shrink-0 mt-0.5" />
              <div className="flex-1">
                <p className="font-semibold text-orange-900 mb-1">Generation Blocked</p>
                <p className="text-sm text-orange-800 mb-3">
                  This channel has no configured content sources. Configure sources before draft generation can proceed.
                </p>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => navigate(createPageUrl(`AIChannelStudio`))}
                  className="text-orange-700 border-orange-300 hover:bg-orange-100"
                >
                  Configure Sources
                </Button>
              </div>
            </div>
          </div>
        )}

        {/* Source Fetch Debug Panel */}
        {isDebugOpen && sourceAttempts.length > 0 && (
          <div className="p-3 bg-gray-50 border border-gray-300 rounded-lg">
            <div className="flex items-center justify-between mb-3">
              <p className="text-sm font-semibold text-gray-700">Source Fetch Attempts</p>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  const debugText = sourceAttempts.map(a => 
                    `${a.provider_key} | Status: ${a.http_status || 'error'} | Raw: ${a.raw_count} | Kept: ${a.kept_count}${a.error_message ? ` | Error: ${a.error_message}` : ''}`
                  ).join('\n');
                  navigator.clipboard.writeText(debugText);
                  toast.success('Debug copied to clipboard');
                }}
                className="text-xs"
              >
                Copy Debug
              </Button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="border-b bg-gray-100">
                  <tr>
                    <th className="text-left px-2 py-1 font-medium">Provider</th>
                    <th className="text-left px-2 py-1 font-medium">Status</th>
                    <th className="text-right px-2 py-1 font-medium">Raw</th>
                    <th className="text-right px-2 py-1 font-medium">Kept</th>
                    <th className="text-left px-2 py-1 font-medium">Error</th>
                  </tr>
                </thead>
                <tbody>
                  {sourceAttempts.map((attempt) => (
                    <tr key={attempt.id} className="border-b hover:bg-gray-100">
                      <td className="px-2 py-1 font-mono text-gray-700">
                        {attempt.provider_key}
                        {attempt.is_fallback && <span className="text-xs text-orange-600 ml-1">(fallback)</span>}
                      </td>
                      <td className="px-2 py-1">
                        {attempt.http_status ? (
                          <span className={attempt.http_status === 200 ? 'text-green-700' : 'text-red-700'}>
                            {attempt.http_status}
                          </span>
                        ) : (
                          <span className="text-red-700">error</span>
                        )}
                      </td>
                      <td className="px-2 py-1 text-right">{attempt.raw_count}</td>
                      <td className="px-2 py-1 text-right font-semibold">{attempt.kept_count}</td>
                      <td className="px-2 py-1 text-red-700 text-xs max-w-xs truncate">
                        {attempt.error_message || '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Publish Error Display */}
        {publishMutation.isError && (
          <div className="p-3 bg-red-50 border-2 border-red-300 rounded-lg">
            <div className="flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-red-600 mt-0.5 flex-shrink-0" />
              <div className="flex-1">
                <p className="text-sm font-medium text-red-900">Publish Failed</p>
                <p className="text-xs text-red-700 mt-1 break-words">
                  {publishMutation.error?.message || 'Failed to publish draft'}
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Error Display */}
        {draft.errorMessage && draft.pipeline_status !== 'blocked' && (
          <div className="p-3 bg-red-50 border border-red-200 rounded-lg">
            <button
              onClick={() => setShowErrorDetails(!showErrorDetails)}
              className="w-full text-left flex items-start gap-2 hover:opacity-70 transition-opacity"
            >
              <AlertCircle className="w-4 h-4 text-red-600 mt-0.5 flex-shrink-0" />
              <div className="flex-1">
                <p className="text-sm font-medium text-red-900">Error</p>
                {showErrorDetails && (
                  <p className="text-xs text-red-700 mt-1 break-words">{draft.errorMessage}</p>
                )}
                {!showErrorDetails && (
                  <p className="text-xs text-red-700 line-clamp-1">
                    {draft.errorMessage}
                  </p>
                )}
              </div>
            </button>
          </div>
        )}

        {/* Actions */}
        <div className="flex gap-2 pt-2 border-t flex-wrap">
          {(draft.sourcesStatus === 'failed' || draft.sourcesStatus === 'partial') && (
            <Button
              onClick={() => onToggleSourceDebug(draft.id)}
              variant="outline"
              size="sm"
              className="text-xs"
            >
              {isDebugOpen ? 'Hide Source Debug' : 'Show Source Debug'}
            </Button>
          )}

          {showResumeButton && (
            <Button
              onClick={onContinue}
              disabled={isContinuing}
              className="bg-[#2BB3BB] hover:bg-[#229A9A]"
            >
              {isContinuing ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  Resuming...
                </>
              ) : (
                <>
                  <PlayCircle className="w-4 h-4 mr-2" />
                  Resume
                </>
              )}
            </Button>
          )}

          {showForceButton && (
            <Button
              onClick={onContinue}
              disabled={isContinuing}
              variant="outline"
            >
              {isContinuing ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  Forcing...
                </>
              ) : (
                'Force Continue'
              )}
            </Button>
          )}

          {showResetButton && (
            <Button
              onClick={() => setShowResetModal(true)}
              variant="ghost"
              size="sm"
              disabled={isResetting}
            >
              {isResetting ? (
                <>
                  <Loader2 className="w-3 h-3 mr-1 animate-spin" />
                  Resetting...
                </>
              ) : (
                'Reset to Queued'
              )}
            </Button>
          )}

          {draft.status === 'review' && (
            <>
              <Button variant="outline">Approve</Button>
              <Button variant="outline">Schedule</Button>
            </>
          )}

          {draft.status === 'published' ? (
            <Button variant="outline" disabled className="text-green-600 border-green-300">
              <CheckCircle2 className="w-3 h-3 mr-1" />
              Published
            </Button>
          ) : (draft.status === 'ready' || draft.pipeline_status === 'complete') ? (
            <>
              {(!draft.audioUrl || !draft.imageUrl) ? (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => handleRunPipeline(false)}
                  disabled={isRunningPipeline}
                  className="text-orange-600 border-orange-300 hover:bg-orange-50"
                >
                  <AlertCircle className="w-3 h-3 mr-1" />
                  {!draft.audioUrl ? 'Missing audio' : 'Missing image'} — Run Pipeline
                </Button>
              ) : (
                <Button 
                  onClick={handlePublishNow}
                  disabled={isPublishing || publishMutation.isPending}
                  className="bg-[#F97316] hover:bg-[#E85A28] text-white"
                  size="sm"
                >
                  {isPublishing || publishMutation.isPending ? (
                    <>
                      <Loader2 className="w-3 h-3 mr-1 animate-spin" />
                      Publishing...
                    </>
                  ) : (
                    'Publish Now'
                  )}
                </Button>
              )}
            </>
          ) : null}
        </div>
      </CardContent>

      {/* Reset Modal */}
      <Dialog open={showResetModal} onOpenChange={setShowResetModal}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reset Draft to Queued?</DialogTitle>
            <DialogDescription>
              This will clear generated content and restart this draft. Continue?
            </DialogDescription>
          </DialogHeader>
          <div className="flex gap-2">
            <Button
              variant="outline"
              onClick={() => setShowResetModal(false)}
              className="flex-1"
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={handleReset}
              disabled={isResetting}
              className="flex-1"
            >
              {isResetting ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  Resetting...
                </>
              ) : (
                'Reset Draft'
              )}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Preview Modal */}
      <Dialog open={showPreviewModal} onOpenChange={setShowPreviewModal}>
        <DialogContent className="max-w-4xl max-h-[90vh] flex flex-col">
          <DialogHeader>
            <DialogTitle>
              Preview — {draft.title || 'Untitled Draft'}
            </DialogTitle>
            <div className="flex items-center gap-2 mt-2">
              <Badge variant="outline">{channel?.display_name || draft.channelHandle || 'Unknown Channel'}</Badge>
              <Badge variant={
                draft.status === 'ready' ? 'default' : 
                draft.status === 'failed' ? 'destructive' : 
                'secondary'
              }>
                {draft.status}
              </Badge>
            </div>
          </DialogHeader>

          <div className="flex-1 overflow-y-auto space-y-6 py-4">
            {/* Cover Image */}
            <div className="space-y-2">
              <p className="text-sm font-medium text-gray-700">Cover Image</p>
              {draft.imageUrl ? (
                <div className="relative w-full aspect-video rounded-lg overflow-hidden bg-gray-100">
                  <img 
                    src={draft.imageUrl} 
                    alt={draft.title || 'Cover'} 
                    className="w-full h-full object-cover"
                  />
                </div>
              ) : (
                <div className="relative w-full aspect-video rounded-lg overflow-hidden bg-gray-100 flex items-center justify-center">
                  <div className="text-center text-gray-400">
                    <ImageIcon className="w-12 h-12 mx-auto mb-2" />
                    <p className="text-sm">Image not generated yet</p>
                  </div>
                </div>
              )}
            </div>

            {/* Title */}
            <div className="space-y-2">
              <p className="text-sm font-medium text-gray-700">Title</p>
              <h3 className="text-xl font-bold text-gray-900">
                {draft.title || 'Untitled Draft'}
              </h3>
            </div>

            {/* Script */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <p className="text-sm font-medium text-gray-700">Script</p>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    setShowPreviewModal(false);
                    handleOpenScriptModal(true);
                  }}
                  className="text-xs"
                >
                  <Edit2 className="w-3 h-3 mr-1" />
                  Edit Script
                </Button>
              </div>
              {draft.scriptText ? (
                <div className="p-4 bg-gray-50 border border-gray-200 rounded-lg max-h-64 overflow-y-auto">
                  <pre className="whitespace-pre-wrap text-sm text-gray-800 font-sans leading-relaxed">
                    {draft.scriptText}
                  </pre>
                </div>
              ) : (
                <div className="p-4 bg-gray-50 border border-gray-200 rounded-lg text-center text-gray-400">
                  <p className="text-sm">Script not generated yet</p>
                </div>
              )}
            </div>

            {/* Audio Player */}
            <div className="space-y-2">
              <p className="text-sm font-medium text-gray-700">Audio</p>
              {draft.audioUrl ? (
                <div className="p-3 bg-gray-50 border border-gray-200 rounded-lg">
                  <audio controls className="w-full" src={draft.audioUrl}>
                    Your browser does not support the audio element.
                  </audio>
                </div>
              ) : (
                <div className="p-4 bg-gray-50 border border-gray-200 rounded-lg text-center text-gray-400">
                  <p className="text-sm">Audio not generated yet</p>
                </div>
              )}
            </div>

            {/* Sources */}
            <div className="space-y-2">
              <p className="text-sm font-medium text-gray-700">Sources</p>
              {draft.sourceArticles && draft.sourceArticles.length > 0 ? (
                <div className="space-y-2 max-h-48 overflow-y-auto">
                  {draft.sourceArticles.map((article, idx) => (
                    <div key={idx} className="p-3 bg-blue-50 border border-blue-200 rounded-lg">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex-1 min-w-0">
                          <p className="font-medium text-blue-900 text-sm">{article.title}</p>
                          <p className="text-xs text-blue-700 mt-1">
                            {article.sourceName} • {article.category}
                          </p>
                        </div>
                        {article.url && (
                          <a
                            href={article.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-blue-600 hover:text-blue-800 flex-shrink-0"
                          >
                            <ExternalLink className="w-4 h-4" />
                          </a>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="p-4 bg-gray-50 border border-gray-200 rounded-lg text-center text-gray-400">
                  <p className="text-sm">No sources attached</p>
                </div>
              )}
            </div>
          </div>

          <DialogFooter>
            <div className="flex gap-2 w-full">
              <Button
                variant="outline"
                onClick={() => setShowPreviewModal(false)}
                className="flex-1"
              >
                Close
              </Button>
              {(draft.status === 'ready' || draft.pipeline_status === 'complete') && draft.status !== 'published' && (
                (!draft.audioUrl || !draft.imageUrl) ? (
                  <div className="flex-1 text-center text-sm text-orange-600 font-medium py-2">
                    <AlertCircle className="w-4 h-4 inline mr-1" />
                    {!draft.audioUrl ? 'Cannot publish: missing audio' : 'Cannot publish: missing image'}
                  </div>
                ) : (
                  <Button
                    className="flex-1 bg-[#F97316] hover:bg-[#E85A28] text-white"
                    onClick={handlePublishNow}
                    disabled={isPublishing || publishMutation.isPending}
                  >
                    {isPublishing || publishMutation.isPending ? (
                      <>
                        <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                        Publishing...
                      </>
                    ) : (
                      'Publish Now'
                    )}
                  </Button>
                )
              )}
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Script Modal (View/Edit) */}
      <Dialog open={showScriptModal} onOpenChange={setShowScriptModal}>
        <DialogContent className="max-w-4xl max-h-[90vh] flex flex-col">
          <DialogHeader>
            <DialogTitle>
              {isEditingScript ? 'Edit Script' : 'Full Script'} — {draft.title || 'Untitled Draft'}
            </DialogTitle>
            {isEditingScript && (
              <DialogDescription className="text-orange-600">
                ⚠️ Editing the script may require regenerating audio/image depending on your pipeline rules.
              </DialogDescription>
            )}
          </DialogHeader>

          <div className="flex-1 overflow-hidden">
            {isEditingScript ? (
              <textarea
                value={editedScript}
                onChange={(e) => setEditedScript(e.target.value)}
                className="w-full h-full min-h-[400px] p-4 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#2BB3BB] focus:border-transparent resize-none"
                placeholder="Enter script text..."
              />
            ) : (
              <div className="w-full h-full min-h-[400px] overflow-y-auto p-4 bg-gray-50 border border-gray-200 rounded-lg">
                <pre className="whitespace-pre-wrap text-sm text-gray-800 font-sans leading-relaxed">
                  {draft.scriptText}
                </pre>
              </div>
            )}
          </div>

          {/* Stale Status Badges */}
          {isEditingScript && (draft.audioStatus === 'done' || draft.imageStatus === 'done') && (
            <div className="flex gap-2 flex-wrap">
              {draft.audioStatus === 'done' && (
                <Badge variant="secondary" className="text-xs">
                  ⚠️ Audio will be marked as stale
                </Badge>
              )}
              {draft.imageStatus === 'done' && (
                <Badge variant="secondary" className="text-xs">
                  ⚠️ Image will be marked as stale
                </Badge>
              )}
            </div>
          )}

          <DialogFooter>
            <div className="flex gap-2 w-full">
              {isEditingScript ? (
                <>
                  <Button
                    variant="outline"
                    onClick={() => {
                      setShowScriptModal(false);
                      setIsEditingScript(false);
                    }}
                    className="flex-1"
                  >
                    Cancel
                  </Button>
                  <Button
                    onClick={handleSaveScript}
                    disabled={isSavingScript}
                    className="flex-1 bg-[#2BB3BB] hover:bg-[#229A9A]"
                  >
                    {isSavingScript ? (
                      <>
                        <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                        Saving...
                      </>
                    ) : (
                      'Save Script'
                    )}
                  </Button>
                </>
              ) : (
                <>
                  <Button
                    variant="outline"
                    onClick={handleCopyScript}
                    className="flex-1"
                  >
                    <Copy className="w-4 h-4 mr-2" />
                    Copy
                  </Button>
                  <Button
                    variant="outline"
                    onClick={() => setShowScriptModal(false)}
                    className="flex-1"
                  >
                    Close
                  </Button>
                </>
              )}
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}