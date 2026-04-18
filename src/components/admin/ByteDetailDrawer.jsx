import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';
import { X, Copy, Play, Pause, CheckCircle, ChevronDown, ChevronUp, Edit, RefreshCw, Loader2, Volume2, Maximize2, Minimize2, Send } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/textarea';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { Slider } from '@/components/ui/slider';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { motion, AnimatePresence } from 'framer-motion';

export default function ByteDetailDrawer({ byte, channel, onClose, onSuccess }) {
  const queryClient = useQueryClient();
  const isPublishedByte = !!byte.is_ai_generated || !!byte.caption_text;
  const [expandedSections, setExpandedSections] = useState(new Set(['script', 'audio']));
  const [editMode, setEditMode] = useState(false);
  const [editedScript, setEditedScript] = useState(byte.script_text || byte.caption_text || '');
  const [editedTitle, setEditedTitle] = useState(byte.title || '');
  const [voiceOverride, setVoiceOverride] = useState(!!byte.voice_id);
  const [selectedVoiceId, setSelectedVoiceId] = useState(byte.voice_id || channel?.default_voice_id || 'neutral_newsroom');
  const [targetDuration, setTargetDuration] = useState(byte.target_seconds || channel?.default_target_seconds || 45);
  const [playing, setPlaying] = useState(false);
  const [previewingVoice, setPreviewingVoice] = useState(false);
  const [adjustingScript, setAdjustingScript] = useState(false);
  const [audioRef] = useState(new Audio());

  const { data: promptSnapshots } = useQuery({
    queryKey: ['promptSnapshots', byte.id],
    queryFn: () => base44.entities.AiPromptSnapshot.filter({ byte_id: byte.id }, '-created_date'),
    enabled: !!byte.id,
  });

  const latestSnapshot = promptSnapshots?.[0];

  const updateScriptMutation = useMutation({
    mutationFn: async () => {
      const wordCount = editedScript.split(/\s+/).length;
      const estimatedSeconds = Math.round(wordCount / 2.5);
      
      if (isPublishedByte) {
        await base44.entities.Byte.update(byte.id, {
          caption_text: editedScript,
          title: editedTitle,
        });
      } else {
        await base44.entities.AiByteDraft.update(byte.id, {
          script_text: editedScript,
          title: editedTitle,
          word_count: wordCount,
          estimated_seconds: estimatedSeconds,
          target_seconds: targetDuration,
          voice_id: selectedVoiceId,
        });
      }
    },
    onSuccess: () => {
      setEditMode(false);
      queryClient.invalidateQueries({ queryKey: ['channelDrafts'] });
      queryClient.invalidateQueries({ queryKey: ['channelBytes'] });
      queryClient.invalidateQueries({ queryKey: ['aiDrafts'] });
      queryClient.invalidateQueries({ queryKey: ['bytes'] });
      if (onSuccess) onSuccess();
    },
  });

  const toggleSection = (section) => {
    setExpandedSections(prev => {
      const next = new Set(prev);
      if (next.has(section)) {
        next.delete(section);
      } else {
        next.add(section);
      }
      return next;
    });
  };

  const copyToClipboard = (text) => {
    navigator.clipboard.writeText(text);
    alert('Copied to clipboard!');
  };

  const voicePresets = [
    { id: 'neutral_newsroom', name: 'Neutral Newsroom', category: 'news' },
    { id: 'sports_announcer', name: 'Sports Announcer', category: 'sports' },
    { id: 'finance_analyst', name: 'Finance Analyst', category: 'finance' },
    { id: 'tech_explainer', name: 'Tech Explainer', category: 'tech' },
    { id: 'casual_host', name: 'Casual Host', category: 'entertainment' },
    { id: 'comedy_voice', name: 'Comedy Voice', category: 'comedy' },
  ];

  const wordCount = editedScript.split(/\s+/).length;
  const estimatedSeconds = Math.round(wordCount / 2.5);
  const durationDiff = targetDuration - estimatedSeconds;
  const needsAdjustment = Math.abs(durationDiff) > 5;

  const playPreview = () => {
    const audioUrl = byte.tts_preview_url || byte.audio_file_url;
    if (playing) {
      audioRef.pause();
      setPlaying(false);
    } else if (audioUrl) {
      audioRef.src = audioUrl;
      audioRef.play();
      setPlaying(true);
      audioRef.onended = () => setPlaying(false);
    }
  };

  const previewVoiceMutation = useMutation({
    mutationFn: async () => {
      const response = await base44.functions.invoke('generateVoicePreview', {
        script_text: editedScript,
        voice_id: selectedVoiceId,
        target_seconds: targetDuration,
      });
      return response.data;
    },
    onSuccess: (data) => {
      if (!data.success) {
        alert(`❌ Preview failed: ${data.error || 'Unknown error'}`);
        return;
      }
      if (data.audio_url) {
        audioRef.src = data.audio_url;
        audioRef.play().catch(err => {
          console.error('Audio playback error:', err);
          alert('❌ Could not play preview audio');
        });
        setPlaying(true);
        audioRef.onended = () => setPlaying(false);
      }
    },
    onError: (error) => {
      alert(`❌ Preview failed: ${error.message || 'Try again'}`);
    },
  });

  const adjustScriptMutation = useMutation({
    mutationFn: async (direction) => {
      const prompt = direction === 'expand'
        ? `Expand this script to approximately ${targetDuration} seconds of audio. Add supporting details, context, or examples while keeping the core message and tone. Current script:\n\n${editedScript}`
        : `Condense this script to approximately ${targetDuration} seconds of audio. Keep the core message, punchline, and tone intact. Remove supporting details but never cut the main point. Current script:\n\n${editedScript}`;

      const response = await base44.asServiceRole.integrations.Core.InvokeLLM({
        prompt: prompt,
        response_json_schema: {
          type: "object",
          properties: {
            script: { type: "string" }
          },
          required: ["script"]
        }
      });
      return response.script;
    },
    onSuccess: (newScript) => {
      setEditedScript(newScript);
    },
  });

  const publishMutation = useMutation({
    mutationFn: async () => {
      const response = await base44.functions.invoke('publishAiByte', { draft_id: byte.id });
      return response.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['channelDrafts'] });
      queryClient.invalidateQueries({ queryKey: ['channelBytes'] });
      queryClient.invalidateQueries({ queryKey: ['bytes'] });
      sessionStorage.setItem('newBytePublished', 'true');
      if (onSuccess) onSuccess();
      onClose();
      // Navigate to home after a brief delay to allow data refresh
      setTimeout(() => {
        window.location.href = '/Home';
      }, 100);
    },
  });

  const PromptBlock = ({ title, content, expandKey }) => {
    const isExpanded = expandedSections.has(expandKey);
    return (
      <div className="border border-gray-200 rounded-lg overflow-hidden">
        <button
          onClick={() => toggleSection(expandKey)}
          className="w-full flex items-center justify-between p-3 bg-gray-50 hover:bg-gray-100 transition-colors"
        >
          <span className="font-semibold text-sm text-gray-700">{title}</span>
          {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </button>
        {isExpanded && (
          <div className="p-4 bg-gray-900 relative">
            <Button
              size="sm"
              variant="ghost"
              onClick={() => copyToClipboard(content)}
              className="absolute top-2 right-2 text-gray-400 hover:text-white"
            >
              <Copy className="w-3 h-3" />
            </Button>
            <pre className="text-xs text-gray-100 font-mono whitespace-pre-wrap pr-12">
              {content || 'No prompt available'}
            </pre>
          </div>
        )}
      </div>
    );
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 bg-black/50 z-50 flex items-center justify-end"
      onClick={onClose}
    >
      <motion.div
        initial={{ x: '100%' }}
        animate={{ x: 0 }}
        exit={{ x: '100%' }}
        transition={{ type: 'spring', damping: 25, stiffness: 200 }}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl h-full bg-white shadow-2xl overflow-y-auto"
      >
        {/* Header */}
        <div className="sticky top-0 bg-white border-b border-gray-200 p-4 z-10">
          <div className="flex items-start justify-between mb-3">
            <div className="flex-1">
              <div className="flex items-center gap-2 mb-2">
                <Badge variant="outline">{channel?.display_name}</Badge>
                <Badge className={
                  byte.status === 'needs_review' ? 'bg-yellow-100 text-yellow-800' :
                  byte.status === 'approved' ? 'bg-green-100 text-green-800' :
                  byte.status === 'published' || byte.visibility === 'public' ? 'bg-blue-100 text-blue-800' :
                  'bg-gray-100 text-gray-800'
                }>
                  {byte.status || (isPublishedByte ? 'published' : 'draft')}
                </Badge>
              </div>
              <h2 className="text-xl font-bold text-gray-900">{byte.title || (byte.caption_text || byte.script_text || '').substring(0, 50) + '...'}</h2>
            </div>
            <Button variant="ghost" size="icon" onClick={onClose}>
              <X className="w-5 h-5" />
            </Button>
          </div>
          {!isPublishedByte && byte.status === 'approved' && !byte.published_byte_id && (
            <Button
              onClick={() => {
                if (confirm('Publish this byte to the feed?')) {
                  publishMutation.mutate();
                }
              }}
              disabled={publishMutation.isPending}
              className="w-full bg-green-600 hover:bg-green-700"
            >
              {publishMutation.isPending ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  Publishing...
                </>
              ) : (
                <>
                  <Send className="w-4 h-4 mr-2" />
                  Publish to Feed
                </>
              )}
            </Button>
          )}
          {!isPublishedByte && byte.published_byte_id && (
            <Button disabled className="w-full bg-blue-600">
              <CheckCircle className="w-4 h-4 mr-2" />
              Published
            </Button>
          )}
        </div>

        {/* Content */}
        <div className="p-6 space-y-6">
          {/* Metadata */}
          <div className="grid grid-cols-2 gap-4">
            <div>
              <p className="text-xs text-gray-500">Created</p>
              <p className="text-sm font-medium">{new Date(byte.created_date).toLocaleString()}</p>
            </div>
            <div>
              <p className="text-xs text-gray-500">Duration</p>
              <p className="text-sm font-medium">
                {(byte.estimated_seconds || byte.duration_seconds) ? 
                  `${Math.floor((byte.estimated_seconds || byte.duration_seconds) / 60)}:${((byte.estimated_seconds || byte.duration_seconds) % 60).toString().padStart(2, '0')}` 
                  : 'N/A'}
              </p>
            </div>
            <div>
              <p className="text-xs text-gray-500">Voice</p>
              <p className="text-sm font-medium">
                {byte.voice_id || byte.voice_style || channel?.default_voice_id || 'neutral_newsroom'}
                {!byte.voice_id && !byte.voice_style && (
                  <Badge variant="outline" className="ml-2 text-xs">channel default</Badge>
                )}
              </p>
            </div>
            <div>
              <p className="text-xs text-gray-500">Word Count</p>
              <p className="text-sm font-medium">{byte.word_count || (byte.script_text || byte.caption_text || '').split(/\s+/).length || 0}</p>
            </div>
            {isPublishedByte && (
              <div>
                <p className="text-xs text-gray-500">Plays</p>
                <p className="text-sm font-medium">{byte.plays_count || 0}</p>
              </div>
            )}
          </div>

          {/* Audio Controls Section */}
          {!isPublishedByte && (
            <div className="border border-gray-200 rounded-lg overflow-hidden">
              <button
                onClick={() => toggleSection('audio')}
                className="w-full flex items-center justify-between p-3 bg-gradient-to-r from-purple-50 to-blue-50 hover:from-purple-100 hover:to-blue-100 transition-colors"
              >
                <div className="flex items-center gap-2">
                  <Volume2 className="w-4 h-4 text-purple-600" />
                  <span className="font-semibold text-sm text-gray-700">Audio Controls</span>
                </div>
                {expandedSections.has('audio') ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
              </button>
              {expandedSections.has('audio') && (
                <div className="p-4 space-y-4 bg-white">
                  {/* Voice Selector */}
                  <div>
                    <label className="text-xs font-semibold text-gray-700 mb-2 block">Voice</label>
                    <Select value={selectedVoiceId} onValueChange={setSelectedVoiceId}>
                      <SelectTrigger>
                        <SelectValue placeholder="Select voice" />
                      </SelectTrigger>
                      <SelectContent>
                        {voicePresets.map(voice => (
                          <SelectItem key={voice.id} value={voice.id}>
                            {voice.name} ({voice.category})
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  {/* Duration Controls */}
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-semibold text-gray-700">Target Duration</label>
                      <span className="text-sm font-mono text-gray-900">
                        {Math.floor(targetDuration / 60)}:{(targetDuration % 60).toString().padStart(2, '0')}
                      </span>
                    </div>
                    <Slider
                      value={[targetDuration]}
                      onValueChange={(val) => setTargetDuration(val[0])}
                      min={15}
                      max={180}
                      step={5}
                      className="w-full"
                    />
                    <div className="grid grid-cols-3 gap-2 text-xs text-gray-500">
                      <div>
                        <p className="font-medium text-gray-700">Target</p>
                        <p>{targetDuration}s</p>
                      </div>
                      <div>
                        <p className="font-medium text-gray-700">Estimated</p>
                        <p>{estimatedSeconds}s</p>
                      </div>
                      <div>
                        <p className="font-medium text-gray-700">Difference</p>
                        <p className={Math.abs(durationDiff) > 5 ? 'text-orange-600 font-semibold' : 'text-green-600'}>
                          {durationDiff > 0 ? '+' : ''}{durationDiff}s
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Script Adjustment */}
                  {needsAdjustment && (
                    <div className="bg-orange-50 border border-orange-200 rounded-lg p-3">
                      <p className="text-xs text-orange-800 mb-2">
                        ⚠️ Script length doesn't match target duration
                      </p>
                      <div className="flex gap-2">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => adjustScriptMutation.mutate('expand')}
                          disabled={adjustScriptMutation.isPending || durationDiff < 0}
                          className="flex-1"
                        >
                          <Maximize2 className="w-3 h-3 mr-2" />
                          Expand
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => adjustScriptMutation.mutate('condense')}
                          disabled={adjustScriptMutation.isPending || durationDiff > 0}
                          className="flex-1"
                        >
                          <Minimize2 className="w-3 h-3 mr-2" />
                          Condense
                        </Button>
                      </div>
                    </div>
                  )}

                  {/* Voice Preview */}
                  <Button
                    onClick={() => previewVoiceMutation.mutate()}
                    disabled={previewVoiceMutation.isPending || !editedScript}
                    className="w-full bg-purple-600 hover:bg-purple-700 disabled:opacity-50"
                    title={!editedScript ? 'Script text required' : 'Generate temporary preview audio'}
                  >
                    {previewVoiceMutation.isPending ? (
                      <>
                        <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                        Generating Preview...
                      </>
                    ) : (
                      <>
                        <Play className="w-4 h-4 mr-2" />
                        Preview Voice
                      </>
                    )}
                  </Button>
                  <p className="text-xs text-gray-500 text-center mt-2">
                    Preview is temporary and won't affect published audio
                  </p>
                </div>
              )}
            </div>
          )}

          {/* Script Section */}
          <div className="border border-gray-200 rounded-lg overflow-hidden">
            <div className="flex items-center justify-between p-3 bg-gray-50">
              <span className="font-semibold text-sm text-gray-700">Script / Output Text</span>
              <div className="flex gap-2">
                {byte.tts_preview_url && (
                  <Button size="sm" variant="outline" onClick={playPreview}>
                    {playing ? <Pause className="w-3 h-3 mr-2" /> : <Play className="w-3 h-3 mr-2" />}
                    {playing ? 'Pause' : 'Preview'}
                  </Button>
                )}
                <Button size="sm" variant="outline" onClick={() => setEditMode(!editMode)}>
                  <Edit className="w-3 h-3 mr-2" />
                  {editMode ? 'Cancel' : 'Edit'}
                </Button>
              </div>
            </div>
            <div className="p-4">
              {editMode ? (
                <div className="space-y-4">
                  {/* Title Editor */}
                  <div>
                    <label className="text-xs font-semibold text-gray-700 mb-1 block">Title</label>
                    <Input
                      value={editedTitle}
                      onChange={(e) => setEditedTitle(e.target.value)}
                      placeholder="Byte title"
                      className="text-sm"
                    />
                  </div>

                  {/* Script Editor */}
                  <div>
                    <label className="text-xs font-semibold text-gray-700 mb-1 block">TTS Script</label>
                    <Textarea
                      value={editedScript}
                      onChange={(e) => setEditedScript(e.target.value)}
                      className="min-h-48 font-mono text-sm"
                      placeholder="The exact text that will be spoken..."
                    />
                    <div className="flex items-center gap-4 mt-2 text-xs text-gray-500">
                      <span>{wordCount} words</span>
                      <span>~{Math.floor(estimatedSeconds / 60)}:{(estimatedSeconds % 60).toString().padStart(2, '0')} duration</span>
                    </div>
                  </div>

                  {/* Voice Override */}
                  {!isPublishedByte && (
                    <div className="border border-gray-200 rounded-lg p-3 space-y-3">
                      <div className="flex items-center justify-between">
                        <div>
                          <label className="text-xs font-semibold text-gray-700 block">Voice Override</label>
                          <p className="text-xs text-gray-500 mt-0.5">
                            {voiceOverride ? 'Using custom voice' : `Using channel default (${channel?.default_voice_id || 'neutral_newsroom'})`}
                          </p>
                        </div>
                        <Switch
                          checked={voiceOverride}
                          onCheckedChange={setVoiceOverride}
                        />
                      </div>
                      
                      {voiceOverride && (
                        <Select value={selectedVoiceId} onValueChange={setSelectedVoiceId}>
                          <SelectTrigger>
                            <SelectValue placeholder="Select voice" />
                          </SelectTrigger>
                          <SelectContent>
                            {voicePresets.map(voice => (
                              <SelectItem key={voice.id} value={voice.id}>
                                {voice.name} ({voice.category})
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      )}
                    </div>
                  )}

                  <div className="flex gap-2">
                    <Button
                      onClick={() => updateScriptMutation.mutate()}
                      disabled={updateScriptMutation.isLoading}
                      className="flex-1 bg-purple-600 hover:bg-purple-700"
                    >
                      {updateScriptMutation.isLoading ? (
                        <>
                          <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                          Saving...
                        </>
                      ) : (
                        <>
                          <CheckCircle className="w-4 h-4 mr-2" />
                          Save Script
                        </>
                      )}
                    </Button>
                  </div>
                </div>
              ) : (
                <p className="text-sm text-gray-700 whitespace-pre-wrap leading-relaxed">
                  {byte.script_text || byte.caption_text}
                </p>
              )}
            </div>
          </div>

          {/* Sources */}
          {((byte.sources && byte.sources.length > 0) || (byte.source_refs && byte.source_refs.length > 0)) && (
            <div className="border border-gray-200 rounded-lg p-4">
              <p className="font-semibold text-sm text-gray-700 mb-3">
                Sources ({(byte.sources || byte.source_refs || []).length})
              </p>
              <div className="space-y-2">
                {(byte.sources || byte.source_refs || []).map((source, idx) => (
                  <div key={idx} className="text-sm">
                    <a href={source.url} target="_blank" rel="noopener noreferrer" className="text-blue-600 hover:underline">
                      {source.title || source.url}
                    </a>
                    {source.publisher && (
                      <span className="text-gray-500 text-xs ml-2">— {source.publisher}</span>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* TTS Prompt Viewer */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-semibold text-gray-900">TTS Prompts</h3>
              {latestSnapshot && (
                <Badge variant="outline">v{latestSnapshot.prompt_version || 1}</Badge>
              )}
            </div>

            {!latestSnapshot ? (
              <div className="border border-dashed border-gray-300 rounded-lg p-6 text-center">
                <p className="text-gray-500 text-sm">No prompt snapshot available for this byte</p>
              </div>
            ) : (
              <div className="space-y-3">
                <PromptBlock
                  title="System Prompt"
                  content={latestSnapshot.system_prompt_text}
                  expandKey="system"
                />
                <PromptBlock
                  title="Channel Prompt"
                  content={latestSnapshot.channel_prompt_text}
                  expandKey="channel"
                />
                <PromptBlock
                  title="Byte Prompt"
                  content={latestSnapshot.byte_prompt_text}
                  expandKey="byte"
                />
                {latestSnapshot.injected_style_guide_text && (
                  <PromptBlock
                    title="Style Guide"
                    content={latestSnapshot.injected_style_guide_text}
                    expandKey="style"
                  />
                )}
                {latestSnapshot.full_compiled_prompt && (
                  <PromptBlock
                    title="Full Compiled Prompt"
                    content={latestSnapshot.full_compiled_prompt}
                    expandKey="full"
                  />
                )}
              </div>
            )}
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
}