import React, { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Mic, Play, Pause, Trash2, RotateCcw, Plus, Lock, Globe, ZoomIn, ZoomOut, Volume2, Image, Sparkles, ChevronDown, ChevronUp, Sliders, Smile, Eye, Loader2, Check, MoreVertical } from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import PreviewModal from './PreviewModal';
import PublishProgressModal from './PublishProgressModal';
import AddAudioModal from './AddAudioModal';
import CreateAudioStartStep from './CreateAudioStartStep';
import CoverArtPanel from './CoverArtPanel';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Slider } from '@/components/ui/slider';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { base44 } from '@/api/base44Client';
import { useMutation, useQueryClient, useQuery } from '@tanstack/react-query';
import { toast } from 'sonner';
import { AlertTriangle } from 'lucide-react';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Checkbox } from '@/components/ui/checkbox';

export default function CreateAudioModal({ isOpen, onClose, user }) {
  const queryClient = useQueryClient();
  const [step, setStep] = useState('start');
  const [loadedDraftId, setLoadedDraftId] = useState(null);
  const [caption, setCaption] = useState('');
  const [audioBlob, setAudioBlob] = useState(null);
  const [audioUrl, setAudioUrl] = useState(null);
  const [audioReady, setAudioReady] = useState(false);
  const [audioStage, setAudioStage] = useState('idle');
  const [audioError, setAudioError] = useState(null);
  const [isRecording, setIsRecording] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [recordingTime, setRecordingTime] = useState(0);
  const [selectedTags, setSelectedTags] = useState([]);
  const [waveformBars, setWaveformBars] = useState(Array(24).fill(0));
  const [visibility, setVisibility] = useState('public');
  const [timelineZoom, setTimelineZoom] = useState(1);
  const [playheadPosition, setPlayheadPosition] = useState(0);
  const [trimStart] = useState(0);
  const [trimEnd] = useState(100);
  const [staticWaveform, setStaticWaveform] = useState([]);
  const [showVoicePanel, setShowVoicePanel] = useState(false);
  const [voicePreset, setVoicePreset] = useState('neutral');
  const [voiceSpeed, setVoiceSpeed] = useState(1.0);
  const [voicePitch, setVoicePitch] = useState(0);
  const [voiceClarity, setVoiceClarity] = useState(false);
  const [noiseCleanup, setNoiseCleanup] = useState(false);
  const [showBackgroundPanel, setShowBackgroundPanel] = useState(false);
  const [backgroundEnabled, setBackgroundEnabled] = useState(false);
  const [backgroundPreset, setBackgroundPreset] = useState('ambient');
  const [backgroundVolume, setBackgroundVolume] = useState(20);
  const [showCoverPanel, setShowCoverPanel] = useState(false);
  const [coverUrl, setCoverUrl] = useState(null);
  const [coverStyle, setCoverStyle] = useState('clean');
  const [coverMode, setCoverMode] = useState('auto');
  const [coverMood, setCoverMood] = useState('');
  const [coverTheme, setCoverTheme] = useState('');
  const [coverVariations, setCoverVariations] = useState([]);
  const [isGeneratingCover, setIsGeneratingCover] = useState(false);
  const [selectedVariationIndex, setSelectedVariationIndex] = useState(0);
  const [showPromptEditor, setShowPromptEditor] = useState(false);
  const [customPrompt, setCustomPrompt] = useState('');
  const [showPreview, setShowPreview] = useState(false);
  const [autoSaving, setAutoSaving] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [showPublishProgress, setShowPublishProgress] = useState(false);
  const [publishStage, setPublishStage] = useState('');
  const [publishError, setPublishError] = useState('');
  const [showAddAudioModal, setShowAddAudioModal] = useState(false);
  const [audioSegments, setAudioSegments] = useState([]);
  const [isAppendRecording, setIsAppendRecording] = useState(false);
  const [appendRecordingTime, setAppendRecordingTime] = useState(0);
  const [appendWaveformBars, setAppendWaveformBars] = useState([]);
  const [newSegmentHighlight, setNewSegmentHighlight] = useState(false);
  const [isPreparingAudio, setIsPreparingAudio] = useState(false);
  const [mergedAudioUrl, setMergedAudioUrl] = useState(null);
  const [captionState, setCaptionState] = useState('idle');
  const [listeningMode, setListeningMode] = useState('caption');
  const [isImprovingCaption, setIsImprovingCaption] = useState(false);
  const [isGeneratingTags, setIsGeneratingTags] = useState(false);
  const [showAIScriptDialog, setShowAIScriptDialog] = useState(false);
  const [scriptTopic, setScriptTopic] = useState('');
  const [isGeneratingScript, setIsGeneratingScript] = useState(false);
  const [showResetConfirm, setShowResetConfirm] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [keepCoverArt, setKeepCoverArt] = useState(false);
  const [draftToDelete, setDraftToDelete] = useState(null);
  const [durationOption, setDurationOption] = useState(30);

  const autoSaveTimerRef = useRef(null);
  const recognitionRef = useRef(null);
  const captionTimeoutRef = useRef(null);
  const listeningModeRef = useRef('caption');
  const mediaRecorderRef = useRef(null);
  const audioChunksRef = useRef([]);
  const timerRef = useRef(null);
  const audioRef = useRef(new Audio());
  const analyserRef = useRef(null);
  const animationFrameRef = useRef(null);
  const textareaRef = useRef(null);
  const audioReadyTimeoutRef = useRef(null);
  const appendMediaRecorderRef = useRef(null);
  const appendAudioChunksRef = useRef([]);
  const appendTimerRef = useRef(null);
  const appendAnalyserRef = useRef(null);
  const appendAnimationFrameRef = useRef(null);

  const popularEmojis = ['😀','😂','❤️','🔥','✨','🎉','👍','🙌','💯','🎵','🎙️','🎧','📻','🎤','🎶','💬','👀','💪','🌟','⚡','🚀','💡','🎯','📢','🏆','💎','🎨','📸','🌈','☀️'];
  const suggestedTags = ['tech','news','sports','business','music','comedy'];
  const maxDuration = 120;

  const { data: drafts } = useQuery({
    queryKey: ['drafts', user?.email],
    queryFn: async () => {
      const allDrafts = await base44.entities.Byte.filter({ user_id: user.email, status: 'draft' }, '-updated_date', 10);
      return allDrafts.filter(d => !d.deleted_at);
    },
    enabled: !!user?.email && isOpen,
  });

  const { data: userProfile } = useQuery({
    queryKey: ['userProfile', user?.email],
    queryFn: () => base44.entities.UserProfile.filter({ user_email: user.email }),
    enabled: !!user?.email,
  });

  useEffect(() => {
    if (isRecording && !isPaused) {
      timerRef.current = setInterval(() => setRecordingTime(prev => { if (prev >= maxDuration) { stopRecording(); return prev; } return prev + 1; }), 1000);
    } else { clearInterval(timerRef.current); }
    return () => clearInterval(timerRef.current);
  }, [isRecording, isPaused]);

  useEffect(() => {
    if (isRecording && !isPaused && analyserRef.current) {
      const updateWaveform = () => {
        const dataArray = new Uint8Array(analyserRef.current.frequencyBinCount);
        analyserRef.current.getByteFrequencyData(dataArray);
        setWaveformBars(Array(24).fill(0).map((_, i) => dataArray[Math.floor((i / 24) * dataArray.length)] / 255));
        animationFrameRef.current = requestAnimationFrame(updateWaveform);
      };
      updateWaveform();
    } else { cancelAnimationFrame(animationFrameRef.current); }
    return () => cancelAnimationFrame(animationFrameRef.current);
  }, [isRecording, isPaused]);

  useEffect(() => {
    if (audioRef.current && audioUrl) { audioRef.current.playbackRate = voiceSpeed; audioRef.current.currentTime = 0; setPlayheadPosition(0); audioRef.current.play().catch(() => {}); setIsPlaying(true); }
  }, [voiceSpeed]);

  useEffect(() => {
    if (audioRef.current && audioUrl && (step === 'review' || step === 'finalize')) { audioRef.current.playbackRate = voiceSpeed; audioRef.current.currentTime = 0; setPlayheadPosition(0); audioRef.current.play().then(() => setIsPlaying(true)).catch(() => {}); }
  }, [voicePreset, voiceClarity]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || !audioUrl) return;
    const handleCanPlay = () => { if (audioReadyTimeoutRef.current) clearTimeout(audioReadyTimeoutRef.current); setAudioReady(true); setAudioStage('ready'); setAudioError(null); };
    const handleError = () => {
      if (audioReadyTimeoutRef.current) clearTimeout(audioReadyTimeoutRef.current);
      setAudioReady(false); setAudioStage('failed');
      setAudioError(audio.error?.code === MediaError.MEDIA_ERR_DECODE ? 'Audio format not supported. Please re-record.' : 'Failed to load audio. Please try again.');
    };
    audio.addEventListener('loadedmetadata', handleCanPlay);
    audio.addEventListener('canplay', handleCanPlay);
    audio.addEventListener('error', handleError);
    if (audio.src !== audioUrl) { audio.src = audioUrl; audio.load(); }
    return () => { audio.removeEventListener('loadedmetadata', handleCanPlay); audio.removeEventListener('canplay', handleCanPlay); audio.removeEventListener('error', handleError); if (audioReadyTimeoutRef.current) clearTimeout(audioReadyTimeoutRef.current); };
  }, [audioUrl]);

  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const audioContext = new AudioContext();
      const source = audioContext.createMediaStreamSource(stream);
      analyserRef.current = audioContext.createAnalyser();
      analyserRef.current.fftSize = 256;
      source.connect(analyserRef.current);
      let mimeType = 'audio/webm';
      if (MediaRecorder.isTypeSupported('audio/mp4')) mimeType = 'audio/mp4';
      else if (MediaRecorder.isTypeSupported('audio/webm;codecs=opus')) mimeType = 'audio/webm;codecs=opus';
      mediaRecorderRef.current = new MediaRecorder(stream, { mimeType });
      audioChunksRef.current = [];
      mediaRecorderRef.current.ondataavailable = (e) => { if (e.data.size > 0) audioChunksRef.current.push(e.data); };
      mediaRecorderRef.current.onstop = () => {
        const mt = mediaRecorderRef.current.mimeType || 'audio/webm';
        const blob = new Blob(audioChunksRef.current, { type: mt });
        if (!blob || blob.size === 0) { setAudioStage('failed'); setAudioError('Recording failed. Please try again.'); stream.getTracks().forEach(t => t.stop()); return; }
        setAudioBlob(blob); setAudioReady(false); setAudioError(null);
        setStaticWaveform(Array(40).fill(0).map(() => Math.random() * 60 + 20));
        setStep('review'); stream.getTracks().forEach(t => t.stop());
        setTimeout(() => {
          const url = URL.createObjectURL(blob);
          setAudioUrl(url); setAudioStage('processing');
          if (audioRef.current) { audioRef.current.pause(); audioRef.current.currentTime = 0; audioRef.current.src = url; audioRef.current.type = mt; audioRef.current.load(); audioReadyTimeoutRef.current = setTimeout(() => { if (!audioReady) { setAudioStage('failed'); setAudioError('Audio processing timed out.'); } }, 15000); }
        }, 100);
      };
      mediaRecorderRef.current.start();
      setIsRecording(true); setStep('recording'); setRecordingTime(0);
      if (window.navigator.vibrate) window.navigator.vibrate(50);
    } catch { toast.error('Microphone access denied'); }
  };

  const pauseRecording = () => { if (mediaRecorderRef.current?.state === 'recording') { mediaRecorderRef.current.pause(); setIsPaused(true); } };
  const resumeRecording = () => { if (mediaRecorderRef.current?.state === 'paused') { mediaRecorderRef.current.resume(); setIsPaused(false); } };
  const stopRecording = () => { if (mediaRecorderRef.current?.state !== 'inactive') { mediaRecorderRef.current.stop(); setIsRecording(false); setIsPaused(false); } };
  const cancelRecording = () => { stopRecording(); setAudioBlob(null); setAudioUrl(null); setRecordingTime(0); setStep('start'); };

  const bufferToWave = (abuffer, len) => {
    const numOfChan = abuffer.numberOfChannels, length = len * numOfChan * 2 + 44;
    const buffer = new ArrayBuffer(length), view = new DataView(buffer);
    const channels = []; let sample, offset = 0, pos = 0;
    const su16 = (d) => { view.setUint16(pos, d, true); pos += 2; };
    const su32 = (d) => { view.setUint32(pos, d, true); pos += 4; };
    su32(0x46464952); su32(length - 8); su32(0x45564157); su32(0x20746d66); su32(16); su16(1); su16(numOfChan); su32(abuffer.sampleRate); su32(abuffer.sampleRate * 2 * numOfChan); su16(numOfChan * 2); su16(16); su32(0x61746164); su32(length - pos - 4);
    for (let i = 0; i < abuffer.numberOfChannels; i++) channels.push(abuffer.getChannelData(i));
    while (pos < length) { for (let i = 0; i < numOfChan; i++) { sample = Math.max(-1, Math.min(1, channels[i][offset])); sample = (0.5 + sample < 0 ? sample * 32768 : sample * 32767) | 0; view.setInt16(pos, sample, true); pos += 2; } offset++; }
    return new Blob([buffer], { type: 'audio/wav' });
  };

  const prepareAudioForPlayback = async () => {
    if (audioSegments.length === 0) return audioUrl;
    setIsPreparingAudio(true);
    try {
      let allSegments = audioSegments.map((seg, idx) => ({ audio_url: seg.audio_url, duration_ms: seg.duration_seconds * 1000, order_index: idx }));
      if (loadedDraftId) { const segs = await base44.entities.AudioSegment.filter({ soundbyte_id: loadedDraftId }); if (segs.length > 0) allSegments = segs.sort((a, b) => a.order_index - b.order_index); }
      const audioContext = new (window.AudioContext || window.webkitAudioContext)();
      const buffers = await Promise.all([audioUrl, ...allSegments.map(s => s.audio_url)].map(async (url) => { const r = await fetch(url); const ab = await r.arrayBuffer(); return await audioContext.decodeAudioData(ab); }));
      const totalLength = buffers.reduce((sum, b) => sum + b.length, 0);
      const totalDuration = buffers.reduce((sum, b) => sum + b.duration, 0);
      const mergedBuffer = audioContext.createBuffer(buffers[0].numberOfChannels, totalLength, buffers[0].sampleRate);
      let offset = 0;
      for (const buf of buffers) { for (let ch = 0; ch < buf.numberOfChannels; ch++) mergedBuffer.copyToChannel(buf.getChannelData(ch), ch, offset); offset += buf.length; }
      const wavBlob = await bufferToWave(mergedBuffer, mergedBuffer.length);
      const mergedUrl = URL.createObjectURL(wavBlob);
      setMergedAudioUrl(mergedUrl); setRecordingTime(Math.floor(totalDuration)); setIsPreparingAudio(false);
      return mergedUrl;
    } catch { toast.error('Failed to prepare audio.'); setIsPreparingAudio(false); return audioUrl; }
  };

  const playAudio = async () => {
    if (!audioUrl || !audioRef.current) { toast.error('Audio not ready.'); return; }
    const playbackUrl = await prepareAudioForPlayback();
    if (!playbackUrl) return;
    if (!audioRef.current.src || audioRef.current.src !== playbackUrl) { audioRef.current.src = playbackUrl; audioRef.current.load(); }
    audioRef.current.playbackRate = voiceSpeed;
    audioRef.current.play().then(() => setIsPlaying(true)).catch((err) => { toast.error(err.name === 'NotAllowedError' ? 'Playback blocked. Tap to retry.' : `Playback error: ${err.message}`); setIsPlaying(false); });
    audioRef.current.onended = () => setIsPlaying(false);
    audioRef.current.ontimeupdate = () => setPlayheadPosition((audioRef.current.currentTime / audioRef.current.duration) * 100);
  };

  const pauseAudio = () => { audioRef.current?.pause(); setIsPlaying(false); };
  const seekAudio = (percent) => { if (audioRef.current.duration) { audioRef.current.currentTime = (percent / 100) * audioRef.current.duration; setPlayheadPosition(percent); } };

  const resetAudioState = () => {
    if (audioReadyTimeoutRef.current) clearTimeout(audioReadyTimeoutRef.current);
    setAudioBlob(null); setAudioUrl(null); setRecordingTime(0); setAudioReady(false); setAudioStage('idle'); setAudioError(null); setStep('start');
  };

  const retryAudioLoad = () => {
    setAudioError(null); setAudioReady(false); setAudioStage('processing');
    if (audioRef.current && audioBlob) {
      if (audioUrl) URL.revokeObjectURL(audioUrl);
      const newUrl = URL.createObjectURL(audioBlob);
      setAudioUrl(newUrl); audioRef.current.pause(); audioRef.current.currentTime = 0; audioRef.current.src = newUrl; audioRef.current.load();
      audioReadyTimeoutRef.current = setTimeout(() => { if (!audioReady) { setAudioStage('failed'); setAudioError('Audio processing timed out.'); } }, 15000);
    }
  };

  const toggleTag = (tag) => setSelectedTags(prev => prev.includes(tag) ? prev.filter(t => t !== tag) : [...prev, tag]);

  const saveDraftMutation = useMutation({
    mutationFn: async () => {
      const profiles = await base44.entities.UserProfile.filter({ user_email: user.email });
      const profile = profiles[0];
      let file_url = null, duration = 0;
      if (audioBlob) {
        const file = new File([audioBlob], 'recording.webm', { type: 'audio/webm' });
        const result = await base44.integrations.Core.UploadFile({ file });
        file_url = result.file_url;
        base44.functions.invoke('finalizeAudio', { audioUrl: file_url }).catch(console.error);
        const audio = new Audio(audioUrl);
        await new Promise(resolve => { audio.onloadedmetadata = resolve; });
        duration = Math.floor(audio.duration);
      }
      if (loadedDraftId) {
        const updates = { title: caption ? caption.substring(0, 50) : 'Untitled Draft', caption_text: caption, visibility, tags: selectedTags };
        if (file_url) { updates.audio_file_url = file_url; updates.audio_url = file_url; updates.audio_status = 'uploaded'; }
        if (duration) updates.duration_seconds = duration;
        if (coverUrl != null) updates.cover_image_url = coverUrl;
        await base44.entities.Byte.update(loadedDraftId, updates);
      } else {
        const newDraft = await base44.entities.Byte.create({ user_id: user.email, user_display_name: profile?.display_name || user.full_name, user_username: profile?.username || user.email.split('@')[0], user_avatar_url: profile?.avatar_url || '', title: caption ? caption.substring(0, 50) : 'Untitled Draft', caption_text: caption, audio_file_url: file_url, audio_url: file_url, audio_status: 'uploaded', duration_seconds: duration, type: 'audio_upload', status: 'draft', visibility, tags: selectedTags, cover_image_url: coverUrl ?? null });
        setLoadedDraftId(newDraft.id);
      }
    },
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['bytes'] }); queryClient.invalidateQueries({ queryKey: ['drafts'] }); toast.success('Draft saved! ✓'); handleClose(); },
    onError: () => toast.error('Failed to save draft'),
  });

  const autoSaveMutation = useMutation({
    mutationFn: async () => {
      const profiles = await base44.entities.UserProfile.filter({ user_email: user.email });
      const profile = profiles[0];
      let file_url = null, duration = 0;
      if (audioBlob) {
        const file = new File([audioBlob], 'recording.webm', { type: 'audio/webm' });
        const result = await base44.integrations.Core.UploadFile({ file });
        file_url = result.file_url;
        const audio = new Audio(audioUrl);
        await new Promise(resolve => { audio.onloadedmetadata = resolve; });
        duration = Math.floor(audio.duration);
      }
      if (loadedDraftId) {
        const updates = { title: caption ? caption.substring(0, 50) : 'Untitled Draft', caption_text: caption, visibility, tags: selectedTags, audio_segments: audioSegments };
        if (file_url) { updates.audio_file_url = file_url; updates.audio_url = file_url; updates.audio_status = 'uploaded'; }
        if (duration) updates.duration_seconds = duration;
        if (coverUrl != null) updates.cover_image_url = coverUrl;
        await base44.entities.Byte.update(loadedDraftId, updates);
      } else {
        const newDraft = await base44.entities.Byte.create({ user_id: user.email, user_display_name: profile?.display_name || user.full_name, user_username: profile?.username || user.email.split('@')[0], user_avatar_url: profile?.avatar_url || '', title: caption ? caption.substring(0, 50) : 'Untitled Draft', caption_text: caption, audio_file_url: file_url, audio_url: file_url, audio_status: 'uploaded', duration_seconds: duration, type: 'audio_upload', status: 'draft', visibility, tags: selectedTags, cover_image_url: coverUrl ?? null, audio_segments: audioSegments });
        setLoadedDraftId(newDraft.id);
      }
    },
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['drafts'] }); setAutoSaving(false); },
    onError: () => setAutoSaving(false),
  });

  const createByteMutation = useMutation({
    mutationFn: async () => {
      if (!audioBlob) throw new Error('Audio is required to publish');
      if (!coverUrl) throw new Error('Cover artwork is required to publish');
      let isSandbox = false, isDemo = false;
      try { const dm = JSON.parse(localStorage.getItem('demo_mode') || 'null'); if (dm?.active) isDemo = true; } catch {}
      try { const pm = JSON.parse(localStorage.getItem('preview_mode') || 'null'); if (pm?.sandbox_publish) isSandbox = true; } catch {}
      setShowPublishProgress(true); setPublishError('');
      try {
        const profiles = await base44.entities.UserProfile.filter({ user_email: user.email });
        const profile = profiles[0];
        const ownerHandle = profile?.username || user.email.split('@')[0];
        if (loadedDraftId) {
          const drafts = await base44.entities.Byte.filter({ id: loadedDraftId });
          const draft = drafts[0];
          if (!draft || !(draft.audio_url || draft.audio_file_url)) throw new Error('Audio upload required.');
          setPublishStage('publishing');
          await base44.entities.Byte.update(loadedDraftId, { title: caption ? caption.substring(0, 50) : 'Untitled', caption_text: caption, status: 'published', published_at: new Date().toISOString(), publishedAt: new Date().toISOString(), visibility, tags: selectedTags, cover_image_url: coverUrl, is_test: isSandbox || isDemo, audio_segments: audioSegments, publish_stage: 'done', publish_error: null, published_as: 'user', ownerType: 'user', ownerHandle, handle: ownerHandle });
          if (draft.audio_url && !draft.playback_url) base44.functions.invoke('finalizeAudio', { audioUrl: draft.audio_url, byteId: loadedDraftId }).catch(console.error);
        } else {
          setPublishStage('uploading_audio');
          const file = new File([audioBlob], 'recording.webm', { type: 'audio/webm' });
          setPublishStage('saving_file');
          const { file_url } = await base44.integrations.Core.UploadFile({ file });
          const audio = new Audio(audioUrl);
          await new Promise(resolve => { audio.onloadedmetadata = resolve; });
          const duration = Math.floor(audio.duration);
          setPublishStage('publishing');
          const newByte = await base44.entities.Byte.create({ user_id: user.email, user_display_name: profile?.display_name || user.full_name, user_username: ownerHandle, user_avatar_url: profile?.avatar_url || '', title: caption ? caption.substring(0, 50) : 'Untitled', caption_text: caption, audio_file_url: file_url, audio_url: file_url, audio_status: 'uploaded', duration_seconds: duration, type: 'audio_upload', status: 'published', published_at: new Date().toISOString(), publishedAt: new Date().toISOString(), visibility, tags: selectedTags, cover_image_url: coverUrl, is_test: isSandbox || isDemo, audio_segments: audioSegments, publish_stage: 'indexing', publish_error: null, published_as: 'user', ownerType: 'user', ownerHandle, handle: ownerHandle });
          base44.functions.invoke('finalizeAudio', { audioUrl: file_url, byteId: newByte.id }).catch(console.error);
        }
        setPublishStage('indexing');
        await new Promise(resolve => setTimeout(resolve, 500));
        setPublishStage('done');
      } catch (error) { setPublishError(error.message || 'Unknown error occurred'); throw error; }
    },
    onSuccess: () => {
      setTimeout(() => {
        setShowPublishProgress(false); setShowPreview(false);
        queryClient.invalidateQueries({ queryKey: ['bytes'] }); queryClient.invalidateQueries({ queryKey: ['userBytes'] }); queryClient.invalidateQueries({ queryKey: ['drafts'] });
        sessionStorage.setItem('newBytePublished', 'true'); toast.success('Posted! 🎉');
        setTimeout(() => handleClose(), 100);
      }, 1000);
    },
    onError: () => {},
  });

  const retryPublish = () => { setPublishError(''); createByteMutation.mutate(); };

  const handleClose = () => {
    if (audioReadyTimeoutRef.current) clearTimeout(audioReadyTimeoutRef.current);
    setStep('start'); setCaption(''); setAudioBlob(null); setAudioUrl(null); setRecordingTime(0); setSelectedTags([]); setVisibility('public');
    setTimelineZoom(1); setPlayheadPosition(0); setShowVoicePanel(false); setShowBackgroundPanel(false); setShowCoverPanel(false);
    setCoverUrl(null); setCoverVariations([]); setCoverMode('auto'); setCoverMood(''); setCoverTheme(''); setShowPromptEditor(false);
    setLoadedDraftId(null); setAudioReady(false); setAudioStage('idle'); setAudioError(null);
    onClose();
  };

  const resetDraftMutation = useMutation({
    mutationFn: async () => { if (!loadedDraftId) return; const { data } = await base44.functions.invoke('resetByteDraft', { byteId: loadedDraftId, keepCoverArt }); return data; },
    onSuccess: () => {
      setAudioBlob(null); setAudioUrl(null); setAudioSegments([]); setMergedAudioUrl(null); setRecordingTime(0); setCaption(''); setSelectedTags([]);
      if (!keepCoverArt) { setCoverUrl(null); setCoverVariations([]); }
      setStep('start'); setShowResetConfirm(false); toast.success('Ready to re-record.'); queryClient.invalidateQueries({ queryKey: ['drafts'] });
    },
    onError: (error) => toast.error(error.message || 'Failed to reset draft'),
  });

  const deleteDraftMutation = useMutation({
    mutationFn: async () => { if (!loadedDraftId) return; const { data } = await base44.functions.invoke('deleteByteDraft', { byteId: loadedDraftId }); return data; },
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['drafts'] }); queryClient.invalidateQueries({ queryKey: ['bytes'] }); toast.success('Draft deleted.'); handleClose(); },
    onError: (error) => toast.error(error.message || 'Failed to delete draft'),
  });

  const deleteSpecificDraftMutation = useMutation({
    mutationFn: async (draftId) => { const { data } = await base44.functions.invoke('deleteByteDraft', { byteId: draftId }); return data; },
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['drafts'] }); setDraftToDelete(null); toast.success('Draft deleted'); },
    onError: (error) => { toast.error(error.message || 'Failed to delete draft'); setDraftToDelete(null); },
  });

  const generateScript = async () => {
    if (!scriptTopic.trim()) { toast.error('Please enter a topic'); return; }
    setIsGeneratingScript(true);
    try {
      const result = await base44.integrations.Core.InvokeLLM({ prompt: `Generate a 60-90 second engaging audio script for SoundByte about: ${scriptTopic}. Conversational, designed to be read aloud. Return ONLY the script text.` });
      setCaption(result); setShowAIScriptDialog(false); setScriptTopic(''); toast.success('Script generated!');
    } catch { toast.error('Failed to generate script'); } finally { setIsGeneratingScript(false); }
  };

  const improveCaption = async () => {
    if (!caption.trim()) { toast.error('Please enter some text first'); return; }
    setIsImprovingCaption(true);
    try {
      const result = await base44.integrations.Core.InvokeLLM({ prompt: `Improve this caption for better engagement. Keep it authentic. Return ONLY the improved text:\n\n${caption}` });
      setCaption(result); toast.success('Caption improved!');
    } catch { toast.error('Failed to improve caption'); } finally { setIsImprovingCaption(false); }
  };

  const generateTags = async () => {
    if (!caption.trim()) { toast.error('Please enter some text first'); return; }
    setIsGeneratingTags(true);
    try {
      const result = await base44.integrations.Core.InvokeLLM({ prompt: `Suggest 3-5 relevant tags. Return ONLY a comma-separated list of lowercase tags without #:\n\n${caption}` });
      const newTags = result.split(',').map(t => t.trim().toLowerCase()).filter(t => t);
      setSelectedTags(prev => [...new Set([...prev, ...newTags])]); toast.success('Tags generated!');
    } catch { toast.error('Failed to generate tags'); } finally { setIsGeneratingTags(false); }
  };

  const generateCoverArt = async (useCustomPrompt = false) => {
    setIsGeneratingCover(true);
    try {
      const styleDescriptions = { clean: 'minimal Apple-podcast aesthetic with soft gradients', editorial: 'magazine-style layout', bold: 'high contrast with large typography', meme: 'playful and expressive' };
      const prompt = (useCustomPrompt && customPrompt) ? customPrompt : `Modern podcast cover art${coverTheme ? ` about ${coverTheme}` : ''}${coverMood ? `, ${coverMood} mood` : ''}, ${styleDescriptions[coverStyle]}, SoundByte brand aesthetic with teal and orange accents, square format, no text, no logos`;
      const variations = await Promise.all([base44.integrations.Core.GenerateImage({ prompt }), base44.integrations.Core.GenerateImage({ prompt }), base44.integrations.Core.GenerateImage({ prompt })]);
      setCoverVariations(variations.map(v => v.url)); setSelectedVariationIndex(0); setCoverUrl(variations[0].url); setCustomPrompt(prompt); toast.success('Cover art generated!');
    } catch { toast.error('Failed to generate cover art'); } finally { setIsGeneratingCover(false); }
  };

  const handleCoverUpload = async (file) => {
    try { const { file_url } = await base44.integrations.Core.UploadFile({ file }); setCoverUrl(file_url); setCoverVariations([]); toast.success('Cover uploaded'); }
    catch { toast.error('Upload failed'); }
  };

  useEffect(() => {
    if (isOpen && (step === 'review' || step === 'finalize')) {
      if (autoSaveTimerRef.current) clearTimeout(autoSaveTimerRef.current);
      autoSaveTimerRef.current = setTimeout(() => { if (caption || audioBlob || selectedTags.length > 0 || coverUrl) { setAutoSaving(true); autoSaveMutation.mutate(); } }, 3000);
    }
    return () => { if (autoSaveTimerRef.current) clearTimeout(autoSaveTimerRef.current); };
  }, [caption, selectedTags, visibility, coverUrl]);

  useEffect(() => {
    if ('webkitSpeechRecognition' in window || 'SpeechRecognition' in window) {
      const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
      recognitionRef.current = new SR();
      recognitionRef.current.continuous = true;
      recognitionRef.current.interimResults = true;
      recognitionRef.current.onresult = (event) => {
        let finalTranscript = '', interimTranscript = '';
        for (let i = event.resultIndex; i < event.results.length; i++) { const t = event.results[i][0].transcript; if (event.results[i].isFinal) finalTranscript += t + ' '; else interimTranscript += t; }
        if (interimTranscript) setCaptionState('transcribing');
        if (finalTranscript) {
          if (listeningModeRef.current === 'theme') setCoverTheme(prev => (prev ? prev + ' ' : '') + finalTranscript.trim());
          else setCaption(prev => (prev ? prev + ' ' : '') + finalTranscript.trim());
          setCaptionState('completed');
          if (captionTimeoutRef.current) clearTimeout(captionTimeoutRef.current);
          captionTimeoutRef.current = setTimeout(() => setCaptionState(isListening ? 'listening' : 'idle'), 2000);
        }
      };
      recognitionRef.current.onerror = (event) => {
        setIsListening(false); setCaptionState('error');
        setTimeout(() => setCaptionState('idle'), 2000);
        if (event.error === 'no-speech') toast.error('No speech detected.'); else if (event.error === 'not-allowed') toast.error('Microphone access denied');
      };
      recognitionRef.current.onend = () => { setIsListening(false); if (captionState !== 'completed' && captionState !== 'error') setCaptionState('idle'); };
    }
    return () => { if (recognitionRef.current) recognitionRef.current.stop(); if (captionTimeoutRef.current) clearTimeout(captionTimeoutRef.current); };
  }, []);

  const toggleSpeechToText = (mode = 'caption') => {
    if (!recognitionRef.current) { toast.error('Speech recognition not supported'); return; }
    if (isListening) {
      try { recognitionRef.current.stop(); } catch {}
      setIsListening(false); setCaptionState('idle');
      if (captionTimeoutRef.current) clearTimeout(captionTimeoutRef.current);
      if (listeningMode !== mode) {
        setTimeout(() => { setListeningMode(mode); listeningModeRef.current = mode; try { recognitionRef.current.start(); setIsListening(true); setCaptionState('listening'); } catch {} }, 100);
      }
    } else {
      setListeningMode(mode); listeningModeRef.current = mode;
      try { recognitionRef.current.start(); setIsListening(true); setCaptionState('listening'); if (window.navigator.vibrate) window.navigator.vibrate(50); }
      catch { toast.error('Failed to start voice input'); }
    }
  };

  const loadDraft = async (draft) => {
    setCaption(draft.caption_text || ''); setSelectedTags(draft.tags || []); setVisibility(draft.visibility || 'public'); setLoadedDraftId(draft.id);
    if (draft.cover_image_url) setCoverUrl(draft.cover_image_url);
    if (draft.audio_file_url) {
      try {
        const response = await fetch(draft.audio_file_url);
        const blob = await response.blob();
        setAudioBlob(blob); setAudioUrl(URL.createObjectURL(blob));
        const segments = await base44.entities.AudioSegment.filter({ soundbyte_id: draft.id });
        const sortedSegments = segments.sort((a, b) => a.order_index - b.order_index);
        setAudioSegments(sortedSegments.map(s => ({ segment_id: s.id, audio_url: s.audio_url, insert_at_seconds: 0, duration_seconds: Math.floor(s.duration_ms / 1000) })));
        let totalDuration = draft.duration_seconds || 0;
        if (sortedSegments.length > 0) totalDuration = sortedSegments.reduce((sum, s) => sum + Math.floor(s.duration_ms / 1000), totalDuration);
        setRecordingTime(totalDuration);
        setStaticWaveform(Array(40).fill(0).map(() => Math.random() * 60 + 20));
        setStep('review');
      } catch { toast.error('Failed to load audio'); }
    } else { setStep('start'); }
  };

  const handleAddSegment = (segment) => { setAudioSegments(prev => [...prev, segment]); setRecordingTime(prev => prev + segment.duration_seconds); toast.success('Audio segment added!'); };
  const handleUndoLastSegment = () => { if (audioSegments.length === 0) return; const last = audioSegments[audioSegments.length - 1]; setAudioSegments(prev => prev.slice(0, -1)); setRecordingTime(prev => prev - last.duration_seconds); toast.success('Last segment removed'); };

  const startAppendRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const audioContext = new AudioContext();
      const source = audioContext.createMediaStreamSource(stream);
      appendAnalyserRef.current = audioContext.createAnalyser(); appendAnalyserRef.current.fftSize = 256; source.connect(appendAnalyserRef.current);
      let mimeType = 'audio/webm';
      if (MediaRecorder.isTypeSupported('audio/mp4')) mimeType = 'audio/mp4';
      else if (MediaRecorder.isTypeSupported('audio/webm;codecs=opus')) mimeType = 'audio/webm;codecs=opus';
      appendMediaRecorderRef.current = new MediaRecorder(stream, { mimeType });
      appendAudioChunksRef.current = [];
      appendMediaRecorderRef.current.ondataavailable = (e) => { if (e.data.size > 0) appendAudioChunksRef.current.push(e.data); };
      appendMediaRecorderRef.current.onstop = async () => {
        const blob = new Blob(appendAudioChunksRef.current, { type: mimeType }); stream.getTracks().forEach(t => t.stop());
        try {
          const file = new File([blob], 'append.webm', { type: blob.type });
          const { file_url } = await base44.integrations.Core.UploadFile({ file });
          const audio = new Audio(URL.createObjectURL(blob));
          await new Promise(resolve => { audio.onloadedmetadata = resolve; });
          const durationMs = Math.floor(audio.duration * 1000);
          if (loadedDraftId) await base44.entities.AudioSegment.create({ soundbyte_id: loadedDraftId, audio_url: file_url, duration_ms: durationMs, order_index: audioSegments.length });
          setAudioSegments(prev => [...prev, { segment_id: Date.now().toString(), audio_url: file_url, insert_at_seconds: recordingTime, duration_seconds: Math.floor(durationMs / 1000) }]);
          setRecordingTime(prev => prev + Math.floor(durationMs / 1000)); setMergedAudioUrl(null);
          setNewSegmentHighlight(true); setTimeout(() => setNewSegmentHighlight(false), 2000); toast.success('Audio appended!');
        } catch { toast.error('Failed to save audio'); }
        setIsAppendRecording(false); setAppendRecordingTime(0); setAppendWaveformBars([]);
      };
      appendMediaRecorderRef.current.start(); setIsAppendRecording(true); setAppendRecordingTime(0);
      if (window.navigator.vibrate) window.navigator.vibrate(50);
    } catch { toast.error('Microphone access denied'); }
  };

  const stopAppendRecording = () => { if (appendMediaRecorderRef.current?.state !== 'inactive') appendMediaRecorderRef.current.stop(); };

  useEffect(() => {
    if (isAppendRecording) { appendTimerRef.current = setInterval(() => setAppendRecordingTime(prev => prev + 1), 1000); } else { clearInterval(appendTimerRef.current); }
    return () => clearInterval(appendTimerRef.current);
  }, [isAppendRecording]);

  useEffect(() => {
    if (isAppendRecording && appendAnalyserRef.current) {
      const updateWaveform = () => {
        const dataArray = new Uint8Array(appendAnalyserRef.current.frequencyBinCount);
        appendAnalyserRef.current.getByteFrequencyData(dataArray);
        setAppendWaveformBars(Array(12).fill(0).map((_, i) => dataArray[Math.floor((i / 12) * dataArray.length)] / 255));
        appendAnimationFrameRef.current = requestAnimationFrame(updateWaveform);
      };
      updateWaveform();
    } else { cancelAnimationFrame(appendAnimationFrameRef.current); }
    return () => cancelAnimationFrame(appendAnimationFrameRef.current);
  }, [isAppendRecording]);

  const insertEmoji = (emoji) => {
    const textarea = textareaRef.current;
    if (!textarea) return;
    const start = textarea.selectionStart, end = textarea.selectionEnd;
    setCaption(caption.substring(0, start) + emoji + caption.substring(end));
    setTimeout(() => { textarea.selectionStart = textarea.selectionEnd = start + emoji.length; textarea.focus(); }, 0);
  };

  const formatTime = (seconds) => `${Math.floor(seconds / 60).toString().padStart(2, '0')}:${(seconds % 60).toString().padStart(2, '0')}`;

  const previewByte = audioUrl ? {
    id: 'preview-' + Date.now(), user_id: user?.email,
    user_display_name: userProfile?.[0]?.display_name || user?.full_name || 'You',
    user_username: userProfile?.[0]?.username || user?.email?.split('@')[0] || 'user',
    user_avatar_url: userProfile?.[0]?.avatar_url || '',
    title: caption ? caption.substring(0, 50) : 'Untitled', caption_text: caption,
    audio_file_url: audioUrl, duration_seconds: recordingTime, type: 'audio_upload', status: 'draft',
    visibility, tags: selectedTags, cover_image_url: coverUrl, plays_count: 0, likes_count: 0, comments_count: 0,
    created_date: new Date().toISOString(),
  } : null;

  if (!isOpen) return null;

  return (
    <>
      <PublishProgressModal isOpen={showPublishProgress} onClose={() => { setShowPublishProgress(false); setPublishStage(''); setPublishError(''); }} stage={publishStage} error={publishError} onRetry={retryPublish} onCancel={() => { createByteMutation.reset(); setShowPublishProgress(false); setPublishStage(''); setPublishError(''); }} />
      <AddAudioModal isOpen={showAddAudioModal} onClose={() => setShowAddAudioModal(false)} onAdd={handleAddSegment} currentDuration={recordingTime} />

      <Dialog open={showAIScriptDialog} onOpenChange={setShowAIScriptDialog}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle className="flex items-center gap-2"><Sparkles className="w-5 h-5 text-purple-500" />AI Script Generator</DialogTitle></DialogHeader>
          <div className="space-y-4 pt-4">
            <div>
              <label className="text-sm font-medium text-gray-700 mb-2 block">What's your topic?</label>
              <Textarea value={scriptTopic} onChange={(e) => setScriptTopic(e.target.value)} placeholder="E.g., 'Latest developments in AI technology'" rows={4} />
            </div>
            <div className="flex gap-3">
              <Button type="button" variant="outline" onClick={() => { setShowAIScriptDialog(false); setScriptTopic(''); }} className="flex-1">Cancel</Button>
              <Button type="button" onClick={generateScript} disabled={isGeneratingScript || !scriptTopic.trim()} className="flex-1 bg-purple-600 hover:bg-purple-700">
                {isGeneratingScript ? <><Loader2 className="w-4 h-4 mr-2 animate-spin" />Generating...</> : <><Sparkles className="w-4 h-4 mr-2" />Generate</>}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <PreviewModal isOpen={showPreview} onClose={() => setShowPreview(false)} draftByte={previewByte} currentUser={user} onPublish={() => createByteMutation.mutate()} isPublishing={createByteMutation.isPending} visibility={visibility} setVisibility={setVisibility} />

      <AlertDialog open={showResetConfirm} onOpenChange={setShowResetConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader><AlertDialogTitle>Start over?</AlertDialogTitle><AlertDialogDescription>This will remove the current recording and edits.</AlertDialogDescription></AlertDialogHeader>
          <div className="flex items-center space-x-2 py-4"><Checkbox id="keep-cover" checked={keepCoverArt} onCheckedChange={setKeepCoverArt} /><label htmlFor="keep-cover" className="text-sm font-medium">Keep cover art</label></div>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => resetDraftMutation.mutate()} disabled={resetDraftMutation.isPending} className="bg-[#F97316] hover:bg-[#E85A28]">{resetDraftMutation.isPending ? 'Resetting...' : 'Start Over'}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={showDeleteConfirm} onOpenChange={setShowDeleteConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader><AlertDialogTitle>Delete this draft?</AlertDialogTitle><AlertDialogDescription>This can't be undone.</AlertDialogDescription></AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => deleteDraftMutation.mutate()} disabled={deleteDraftMutation.isPending} className="bg-red-600 hover:bg-red-700">{deleteDraftMutation.isPending ? 'Deleting...' : 'Delete Draft'}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={!!draftToDelete} onOpenChange={(open) => !open && setDraftToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader><AlertDialogTitle>Delete draft?</AlertDialogTitle><AlertDialogDescription>This will permanently delete this audio draft.</AlertDialogDescription></AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => draftToDelete && deleteSpecificDraftMutation.mutate(draftToDelete.id)} disabled={deleteSpecificDraftMutation.isPending} className="bg-red-600 hover:bg-red-700">{deleteSpecificDraftMutation.isPending ? 'Deleting...' : 'Delete'}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AnimatePresence>
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-[100] flex items-end justify-center bg-black/50 backdrop-blur-sm" onClick={handleClose}>
          <motion.div initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }} transition={{ type: 'spring', damping: 30, stiffness: 300 }} onClick={(e) => e.stopPropagation()} className="w-full h-[95vh] bg-white rounded-t-3xl shadow-2xl flex flex-col" style={{ maxHeight: '95vh', touchAction: 'pan-y' }}>
            {/* Header */}
            <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100">
              <button onClick={handleClose} className="p-2 hover:bg-gray-100 rounded-full transition-colors"><X className="w-5 h-5 text-gray-600" /></button>
              <div><h2 className="text-lg font-semibold text-gray-900">Editor Studio</h2><p className="text-xs text-gray-500">Edit and refine your audio before publishing</p></div>
              <div className="flex items-center gap-2">
                {(step === 'review' || step === 'finalize') && (
                  <>
                    {autoSaving && <span className="text-xs text-gray-500 flex items-center gap-1 px-3 py-2"><Loader2 className="w-3 h-3 animate-spin" />Auto-saving...</span>}
                    <Button onClick={() => saveDraftMutation.mutate()} disabled={saveDraftMutation.isPending} variant="outline" size="sm">{saveDraftMutation.isPending ? 'Saving...' : 'Save Draft'}</Button>
                  </>
                )}
                {(step === 'review' || step === 'finalize') && audioBlob && coverUrl && (
                  <Button onClick={() => setShowPreview(true)} variant="outline" size="sm" className="border-[#2FB6B2] text-[#2FB6B2] hover:bg-[#2FB6B2]/10"><Eye className="w-4 h-4 mr-2" />Preview</Button>
                )}
                {loadedDraftId && (
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild><Button variant="outline" size="sm"><MoreVertical className="w-4 h-4" /></Button></DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      {(step === 'review' || step === 'finalize') && <DropdownMenuItem onClick={() => setShowResetConfirm(true)}><RotateCcw className="w-4 h-4 mr-2" />Start Over</DropdownMenuItem>}
                      <DropdownMenuItem onClick={() => setShowDeleteConfirm(true)} className="text-red-600"><Trash2 className="w-4 h-4 mr-2" />Delete Draft</DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                )}
                <Button onClick={() => createByteMutation.mutate()} disabled={!audioBlob || !coverUrl || createByteMutation.isPending} className="bg-[#F97316] hover:bg-[#E85A28] disabled:opacity-40" size="sm">
                  {createByteMutation.isPending ? 'Publishing...' : !coverUrl ? 'Add Cover Art' : !audioBlob ? 'Add Audio' : 'Publish'}
                </Button>
              </div>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto px-6 py-8" style={{ WebkitOverflowScrolling: 'touch', overscrollBehavior: 'contain', touchAction: 'pan-y', minHeight: 0 }}>
              {/* START STATE */}
              {step === 'start' && (
                <CreateAudioStartStep
                  caption={caption} setCaption={setCaption}
                  durationOption={durationOption} setDurationOption={setDurationOption}
                  isImprovingCaption={isImprovingCaption} improveCaption={improveCaption}
                  isGeneratingTags={isGeneratingTags} generateTags={generateTags}
                  drafts={drafts} loadDraft={loadDraft} setDraftToDelete={setDraftToDelete}
                  startRecording={startRecording} textareaRef={textareaRef}
                  captionState={captionState} isListening={isListening} toggleSpeechToText={toggleSpeechToText}
                  insertEmoji={insertEmoji} popularEmojis={popularEmojis}
                  onScriptGenerated={(script) => setCaption(script)}
                  onCoverArtGenerated={(url) => setCoverUrl(url)}
                  onTagsGenerated={(tags) => setSelectedTags(prev => [...new Set([...prev, ...tags])])}
                  setShowAIScriptDialog={setShowAIScriptDialog}
                />
              )}

              {/* RECORDING STATE */}
              {step === 'recording' && (
                <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex flex-col items-center justify-center h-full space-y-8">
                  <div className="text-center">
                    <p className="text-sm text-gray-500 mb-2">{isPaused ? 'Paused' : 'Recording...'}</p>
                    <p className="text-2xl font-semibold text-gray-900">{formatTime(recordingTime)} / {formatTime(maxDuration)}</p>
                  </div>
                  <div className="flex items-center justify-center gap-1 h-24">
                    {waveformBars.map((height, i) => (
                      <motion.div key={i} animate={{ height: `${Math.max(height * 100, 10)}%` }} transition={{ duration: 0.1 }} className="w-1 rounded-full" style={{ background: 'linear-gradient(to top, #F97316, #2FB6B2)' }} />
                    ))}
                  </div>
                  <div className="flex items-center gap-4">
                    <Button onClick={cancelRecording} variant="outline" size="lg" className="rounded-full"><X className="w-5 h-5 mr-2" />Cancel</Button>
                    <motion.button whileTap={{ scale: 0.95 }} onClick={isPaused ? resumeRecording : pauseRecording} className="w-16 h-16 bg-[#F97316] rounded-full flex items-center justify-center shadow-lg">
                      {isPaused ? <Play className="w-8 h-8 text-white" fill="white" /> : <Pause className="w-8 h-8 text-white" fill="white" />}
                    </motion.button>
                    <Button onClick={stopRecording} variant="outline" size="lg" className="rounded-full">Done</Button>
                  </div>
                </motion.div>
              )}

              {/* REVIEW / FINALIZE STATE */}
              {(step === 'review' || step === 'finalize') && audioUrl && (
                <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-6">
                  <div className="relative">
                    <Textarea ref={textareaRef} value={caption} onChange={(e) => { const maxWords = durationOption === 15 ? 40 : durationOption === 30 ? 85 : 170; const words = e.target.value.split(/\s+/).filter(w => w.length > 0); if (words.length <= maxWords) setCaption(e.target.value); }} placeholder="Add a caption..." className="border-none text-lg resize-none focus-visible:ring-0 pr-32" rows={3} />
                    <div className="absolute bottom-3 right-3 flex gap-1">
                      <button type="button" onClick={improveCaption} disabled={isImprovingCaption} className="p-2 hover:bg-purple-50 rounded-full transition-colors" title="AI Improve Caption">
                        {isImprovingCaption ? <Loader2 className="w-5 h-5 text-purple-500 animate-spin" /> : <Sparkles className="w-5 h-5 text-purple-500" />}
                      </button>
                      <div className="relative">
                        {captionState !== 'idle' && (
                          <motion.div initial={{ opacity: 0, y: 5 }} animate={{ opacity: 1, y: 0 }} className="absolute -top-6 right-0 whitespace-nowrap text-xs font-medium">
                            {captionState === 'listening' && <span className="text-[#F97316]">Listening...</span>}
                            {captionState === 'transcribing' && <span className="text-[#F97316]">Transcribing...</span>}
                            {captionState === 'completed' && <span className="text-green-600 flex items-center gap-1"><Check className="w-3 h-3" />Captions ready</span>}
                            {captionState === 'error' && <span className="text-red-600">Error</span>}
                          </motion.div>
                        )}
                        {(captionState === 'listening' || captionState === 'transcribing') && (
                          <motion.div animate={{ scale: [1, 1.3, 1], opacity: [0.5, 0.8, 0.5] }} transition={{ duration: 2, repeat: Infinity, ease: "easeInOut" }} className="absolute inset-0 rounded-full bg-[#F97316] blur-sm" />
                        )}
                        <motion.button type="button" onClick={toggleSpeechToText} className={`relative p-2 rounded-full transition-all ${captionState === 'listening' || captionState === 'transcribing' ? 'bg-[#F97316] text-white shadow-lg' : captionState === 'completed' ? 'bg-green-100 text-green-600' : captionState === 'error' ? 'bg-red-100 text-red-600' : 'hover:bg-gray-100 text-gray-400'}`}>
                          {captionState === 'completed' ? <Check className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
                        </motion.button>
                      </div>
                      <Popover>
                        <PopoverTrigger asChild><button type="button" className="p-2 hover:bg-gray-100 rounded-full transition-colors"><Smile className="w-5 h-5 text-gray-400" /></button></PopoverTrigger>
                        <PopoverContent className="w-72 p-3 z-[110]" align="end">
                          <p className="text-xs font-medium text-gray-700 mb-2">Emojis</p>
                          <div className="grid grid-cols-6 gap-1 max-h-48 overflow-y-auto">
                            {popularEmojis.map((emoji, i) => <button key={i} type="button" onClick={() => insertEmoji(emoji)} className="text-2xl p-2 hover:bg-gray-100 rounded transition-colors">{emoji}</button>)}
                          </div>
                        </PopoverContent>
                      </Popover>
                    </div>
                  </div>

                  {/* Timeline Editor */}
                  <div className="bg-gradient-to-br from-gray-50 to-gray-100 rounded-2xl p-4 space-y-4">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        {isAppendRecording ? (
                          <button onClick={stopAppendRecording} className="w-12 h-12 bg-red-500 rounded-full flex items-center justify-center shadow-lg"><div className="w-4 h-4 bg-white rounded-sm" /></button>
                        ) : (
                          <button onClick={isPlaying ? pauseAudio : playAudio} disabled={!audioUrl || !audioReady || audioStage === 'failed' || isPreparingAudio} className="w-12 h-12 bg-[#2FB6B2] rounded-full flex items-center justify-center shadow-lg hover:shadow-xl transition-shadow disabled:opacity-50 disabled:cursor-not-allowed">
                            {isPreparingAudio || (!audioReady && audioUrl && audioStage !== 'failed') ? <Loader2 className="w-5 h-5 text-white animate-spin" /> : isPlaying ? <Pause className="w-5 h-5 text-white" fill="white" /> : <Play className="w-5 h-5 text-white" fill="white" />}
                          </button>
                        )}
                        <div className="text-xs">
                          {isPreparingAudio && <span className="text-blue-600 flex items-center gap-1"><Loader2 className="w-3 h-3 animate-spin" />Preparing...</span>}
                          {!isPreparingAudio && audioStage === 'processing' && <span className="text-blue-600 flex items-center gap-1"><Loader2 className="w-3 h-3 animate-spin" />Processing...</span>}
                          {!isPreparingAudio && audioStage === 'ready' && <span className="text-green-600 font-medium">Ready</span>}
                          {!isPreparingAudio && audioStage === 'failed' && <span className="text-red-600 font-medium">Failed</span>}
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <button onClick={() => setTimelineZoom(Math.max(0.5, timelineZoom - 0.25))} className="p-2 hover:bg-white rounded-lg"><ZoomOut className="w-4 h-4 text-gray-600" /></button>
                        <span className="text-xs text-gray-600 w-12 text-center">{timelineZoom.toFixed(2)}x</span>
                        <button onClick={() => setTimelineZoom(Math.min(3, timelineZoom + 0.25))} className="p-2 hover:bg-white rounded-lg"><ZoomIn className="w-4 h-4 text-gray-600" /></button>
                      </div>
                      <p className="text-sm font-medium text-gray-700">{formatTime(recordingTime)}</p>
                    </div>

                    {audioStage === 'failed' && audioError && (
                      <div className="bg-red-50 border border-red-200 rounded-lg p-3">
                        <div className="flex items-start gap-2">
                          <AlertTriangle className="w-4 h-4 text-red-600 flex-shrink-0 mt-0.5" />
                          <div className="flex-1">
                            <p className="text-sm font-semibold text-red-900">Audio Error</p>
                            <p className="text-xs text-red-700 mt-1">{audioError}</p>
                            <div className="flex gap-2 mt-2">
                              <Button onClick={retryAudioLoad} size="sm" variant="outline" className="h-7 text-xs border-red-300 hover:bg-red-100">Retry</Button>
                              <Button onClick={resetAudioState} size="sm" variant="outline" className="h-7 text-xs border-red-300 hover:bg-red-100">Re-record</Button>
                            </div>
                          </div>
                        </div>
                      </div>
                    )}

                    <div className="relative">
                      <div className="flex items-center gap-0.5 h-20 bg-white rounded-lg p-3 cursor-pointer relative" onClick={(e) => { if (isAppendRecording) return; const rect = e.currentTarget.getBoundingClientRect(); seekAudio(Math.max(trimStart, Math.min(trimEnd, ((e.clientX - rect.left) / rect.width) * 100))); }}>
                        {staticWaveform.slice(0, Math.floor(40 * timelineZoom)).map((height, i) => { const position = (i / (40 * timelineZoom)) * 100; const isInTrim = position >= trimStart && position <= trimEnd; return <div key={i} className={`flex-1 rounded-full transition-all ${newSegmentHighlight ? 'animate-pulse' : ''}`} style={{ height: `${height}%`, background: isInTrim ? 'linear-gradient(to top, #F97316, #2FB6B2)' : '#E5E7EB', opacity: isInTrim ? 1 : 0.3 }} />; })}
                        {isAppendRecording && appendWaveformBars.map((height, i) => <motion.div key={`a-${i}`} animate={{ height: `${Math.max(height * 100, 10)}%` }} transition={{ duration: 0.1 }} className="w-1 rounded-full bg-gradient-to-t from-[#F97316] to-[#2FB6B2] opacity-80" />)}
                        {!isAppendRecording && <div className="absolute top-0 bottom-0 w-0.5 bg-[#F97316] pointer-events-none" style={{ left: `${playheadPosition}%` }}><div className="absolute -top-1 left-1/2 -translate-x-1/2 w-3 h-3 bg-[#F97316] rounded-full shadow-lg" /></div>}
                        {!isAppendRecording && !isPlaying && audioUrl && audioReady && (
                          <div className="absolute right-2 top-1/2 -translate-y-1/2 z-10">
                            <motion.div animate={{ scale: [1, 1.2, 1], opacity: [0.3, 0.5, 0.3] }} transition={{ duration: 3, repeat: Infinity }} className="absolute inset-0 bg-[#F97316] rounded-full blur-md" />
                            <motion.button initial={{ scale: 0, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} whileTap={{ scale: 0.95 }} onClick={(e) => { e.stopPropagation(); startAppendRecording(); }} className="relative w-11 h-11 bg-gradient-to-br from-[#F97316] to-[#E85A28] rounded-full flex items-center justify-center shadow-lg">
                              <Mic className="w-5 h-5 text-white relative z-10" />
                            </motion.button>
                          </div>
                        )}
                        {isAppendRecording && (
                          <div className="absolute right-2 top-1/2 -translate-y-1/2 z-10">
                            <motion.div animate={{ scale: [1, 1.15, 1], opacity: [0.3, 0.5, 0.3] }} transition={{ duration: 0.6, repeat: Infinity }} className="absolute inset-0 bg-[#F97316] rounded-full blur-lg" />
                            <div className="relative w-11 h-11 bg-gradient-to-br from-[#F97316] to-[#E85A28] rounded-full flex items-center justify-center shadow-lg">
                              <Mic className="w-5 h-5 text-white" />
                              <motion.div initial={{ scale: 0, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="absolute -top-1 -right-1 bg-red-500 text-white text-xs font-bold px-1.5 py-0.5 rounded-full shadow-sm">+{appendRecordingTime}s</motion.div>
                            </div>
                          </div>
                        )}
                      </div>
                      <div className="flex justify-between mt-1 text-xs text-gray-400">
                        <span>0:00</span><span>{formatTime(Math.floor(recordingTime / 2))}</span><span>{formatTime(recordingTime)}</span>
                      </div>
                    </div>
                  </div>

                  {/* Editor Panels */}
                  <div className="space-y-3">
                    {/* Voice Studio */}
                    <div className="border border-gray-200 rounded-xl overflow-hidden">
                      <button onClick={() => setShowVoicePanel(!showVoicePanel)} className="w-full flex items-center justify-between p-4 hover:bg-gray-50 transition-colors">
                        <div className="flex items-center gap-3"><Sliders className="w-5 h-5 text-[#2FB6B2]" /><div className="text-left"><p className="font-semibold text-gray-900">Voice Studio</p><p className="text-xs text-gray-500">Adjust tone, speed, and clarity</p></div></div>
                        {showVoicePanel ? <ChevronUp className="w-5 h-5" /> : <ChevronDown className="w-5 h-5" />}
                      </button>
                      {showVoicePanel && (
                        <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} className="px-4 pb-4 space-y-4 bg-gray-50">
                          <div><label className="text-xs font-medium text-gray-700 mb-2 block">Voice Preset</label>
                            <div className="flex flex-wrap gap-2">{['neutral','energetic','calm','radio','podcast'].map(preset => <button key={preset} onClick={() => setVoicePreset(preset)} className={`px-3 py-1.5 rounded-full text-xs font-medium transition-colors ${voicePreset === preset ? 'bg-[#2FB6B2] text-white' : 'bg-white text-gray-700 hover:bg-gray-100'}`}>{preset.charAt(0).toUpperCase() + preset.slice(1)}</button>)}</div>
                          </div>
                          <div><label className="text-xs font-medium text-gray-700 mb-2 block">Speed: {voiceSpeed.toFixed(2)}x</label><Slider value={[voiceSpeed]} onValueChange={([val]) => setVoiceSpeed(val)} min={0.75} max={1.25} step={0.05} className="w-full" /></div>
                          <div><label className="text-xs font-medium text-gray-700 mb-2 block">Pitch: {voicePitch > 0 ? '+' : ''}{voicePitch}</label><Slider value={[voicePitch]} onValueChange={([val]) => setVoicePitch(val)} min={-3} max={3} step={1} className="w-full" /></div>
                          <div className="flex gap-3">
                            <button onClick={() => setVoiceClarity(!voiceClarity)} className={`flex-1 px-3 py-2 rounded-lg text-xs font-medium transition-colors ${voiceClarity ? 'bg-[#2FB6B2] text-white' : 'bg-white text-gray-700'}`}>Clarity+</button>
                            <button onClick={() => setNoiseCleanup(!noiseCleanup)} className={`flex-1 px-3 py-2 rounded-lg text-xs font-medium transition-colors ${noiseCleanup ? 'bg-[#2FB6B2] text-white' : 'bg-white text-gray-700'}`}>Noise Cleanup</button>
                          </div>
                        </motion.div>
                      )}
                    </div>

                    {/* Background Audio */}
                    <div className="border border-gray-200 rounded-xl overflow-hidden">
                      <button onClick={() => setShowBackgroundPanel(!showBackgroundPanel)} className="w-full flex items-center justify-between p-4 hover:bg-gray-50 transition-colors">
                        <div className="flex items-center gap-3"><Volume2 className="w-5 h-5 text-[#2FB6B2]" /><div className="text-left"><p className="font-semibold text-gray-900">Background Audio</p><p className="text-xs text-gray-500">Add ambient sound bed</p></div></div>
                        {showBackgroundPanel ? <ChevronUp className="w-5 h-5" /> : <ChevronDown className="w-5 h-5" />}
                      </button>
                      {showBackgroundPanel && (
                        <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} className="px-4 pb-4 space-y-4 bg-gray-50">
                          <div className="flex items-center justify-between"><span className="text-sm font-medium text-gray-700">Enable</span><button onClick={() => setBackgroundEnabled(!backgroundEnabled)} className={`w-12 h-6 rounded-full transition-colors ${backgroundEnabled ? 'bg-[#2FB6B2]' : 'bg-gray-300'}`}><div className={`w-5 h-5 bg-white rounded-full shadow-sm transition-transform ${backgroundEnabled ? 'translate-x-6' : 'translate-x-0.5'}`} /></button></div>
                          {backgroundEnabled && (<>
                            <div><label className="text-xs font-medium text-gray-700 mb-2 block">Sound Bed</label><div className="grid grid-cols-3 gap-2">{['ambient','lofi','upbeat','calm','nature','urban'].map(preset => <button key={preset} onClick={() => setBackgroundPreset(preset)} className={`px-2 py-1.5 rounded-lg text-xs font-medium transition-colors ${backgroundPreset === preset ? 'bg-[#2FB6B2] text-white' : 'bg-white text-gray-700 hover:bg-gray-100'}`}>{preset.charAt(0).toUpperCase() + preset.slice(1)}</button>)}</div></div>
                            <div><label className="text-xs font-medium text-gray-700 mb-2 block">Volume: {backgroundVolume}%</label><Slider value={[backgroundVolume]} onValueChange={([val]) => setBackgroundVolume(val)} min={0} max={50} step={5} className="w-full" /></div>
                          </>)}
                        </motion.div>
                      )}
                    </div>

                    {/* Cover Art */}
                    <div className="border border-gray-200 rounded-xl overflow-hidden">
                      <button onClick={() => setShowCoverPanel(!showCoverPanel)} className="w-full flex items-center justify-between p-4 hover:bg-gray-50 transition-colors">
                        <div className="flex items-center gap-3"><Image className="w-5 h-5 text-[#2FB6B2]" /><div className="text-left"><p className="font-semibold text-gray-900">Cover Art</p><p className="text-xs text-gray-500">Auto-generate or upload</p></div></div>
                        {showCoverPanel ? <ChevronUp className="w-5 h-5" /> : <ChevronDown className="w-5 h-5" />}
                      </button>
                      {showCoverPanel && (
                        <CoverArtPanel
                          coverUrl={coverUrl} setCoverUrl={setCoverUrl}
                          coverMode={coverMode} setCoverMode={setCoverMode}
                          coverStyle={coverStyle} setCoverStyle={setCoverStyle}
                          coverMood={coverMood} setCoverMood={setCoverMood}
                          coverTheme={coverTheme} setCoverTheme={setCoverTheme}
                          coverVariations={coverVariations} setCoverVariations={setCoverVariations}
                          isGeneratingCover={isGeneratingCover}
                          selectedVariationIndex={selectedVariationIndex} setSelectedVariationIndex={setSelectedVariationIndex}
                          showPromptEditor={showPromptEditor} setShowPromptEditor={setShowPromptEditor}
                          customPrompt={customPrompt} setCustomPrompt={setCustomPrompt}
                          isListening={isListening} listeningMode={listeningMode}
                          toggleSpeechToText={toggleSpeechToText}
                          generateCoverArt={generateCoverArt}
                          handleCoverUpload={handleCoverUpload}
                        />
                      )}
                    </div>
                  </div>

                  {/* Quick Actions */}
                  <div className="flex gap-3">
                    <Button onClick={() => setShowAddAudioModal(true)} variant="outline" size="sm" className="flex-1 rounded-full border-[#2FB6B2] text-[#2FB6B2] hover:bg-[#2FB6B2]/10"><Plus className="w-4 h-4 mr-2" />Add Audio</Button>
                    {audioSegments.length > 0 && <Button onClick={handleUndoLastSegment} variant="outline" size="sm" className="rounded-full"><RotateCcw className="w-4 h-4 mr-2" />Undo</Button>}
                  </div>
                  <div className="flex gap-3">
                    <Button onClick={resetAudioState} variant="outline" size="sm" className="flex-1 rounded-full"><RotateCcw className="w-4 h-4 mr-2" />Replace All</Button>
                    <Button onClick={resetAudioState} variant="outline" size="sm" className="flex-1 rounded-full text-red-600 border-red-200 hover:bg-red-50"><Trash2 className="w-4 h-4 mr-2" />Remove</Button>
                  </div>

                  {audioSegments.length > 0 && (
                    <div className="bg-blue-50 border border-blue-200 rounded-xl p-3">
                      <p className="text-xs font-semibold text-blue-900 mb-1">{audioSegments.length} additional segment{audioSegments.length > 1 ? 's' : ''} added</p>
                      <p className="text-xs text-blue-700">Total duration: {formatTime(recordingTime)}</p>
                    </div>
                  )}

                  {step === 'finalize' && (
                    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="space-y-3">
                      <p className="text-sm font-medium text-gray-700">Visibility</p>
                      <div className="flex gap-3">
                        <button onClick={() => setVisibility('public')} className={`flex-1 flex items-center justify-center gap-2 px-4 py-3 rounded-xl text-sm font-medium transition-colors ${visibility === 'public' ? 'bg-[#2FB6B2] text-white' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'}`}><Globe className="w-4 h-4" />Public</button>
                        <button onClick={() => setVisibility('private')} className={`flex-1 flex items-center justify-center gap-2 px-4 py-3 rounded-xl text-sm font-medium transition-colors ${visibility === 'private' ? 'bg-[#2FB6B2] text-white' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'}`}><Lock className="w-4 h-4" />Private</button>
                      </div>
                    </motion.div>
                  )}

                  {step === 'finalize' && (
                    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="space-y-3">
                      <div className="flex items-center justify-between">
                        <p className="text-sm font-medium text-gray-700">Add tags</p>
                        <Button type="button" onClick={generateTags} disabled={isGeneratingTags || !caption} variant="ghost" size="sm" className="text-blue-600 hover:bg-blue-50">
                          {isGeneratingTags ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Sparkles className="w-4 h-4 mr-2" />}Auto-generate
                        </Button>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {selectedTags.map(tag => <button key={tag} onClick={() => toggleTag(tag)} className="px-4 py-2 rounded-full text-sm font-medium bg-[#F97316] text-white">#{tag}</button>)}
                        {suggestedTags.filter(t => !selectedTags.includes(t)).map(tag => <button key={tag} onClick={() => toggleTag(tag)} className="px-4 py-2 rounded-full text-sm font-medium bg-gray-100 text-gray-700 hover:bg-gray-200 transition-colors">#{tag}</button>)}
                      </div>
                    </motion.div>
                  )}

                  {step === 'review' && <Button onClick={() => setStep('finalize')} className="w-full bg-[#2FB6B2] hover:bg-[#229A9A] rounded-full h-12 text-base">Continue</Button>}
                </motion.div>
              )}
            </div>
          </motion.div>
        </motion.div>
      </AnimatePresence>
    </>
  );
}