import React, { useState } from 'react';
import { base44 } from '@/api/base44Client';
import { Loader2, Sparkles, FileText, Link as LinkIcon, Plus, ExternalLink, Clock, Play, Pause } from 'lucide-react';
import { toast } from 'sonner';
import { useNavigate } from 'react-router-dom';
import { createPageUrl } from '../../utils';
import { formatChicagoTime } from '../utils/timezone';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import DraftLengthControls from './DraftLengthControls';
import VoiceSelector from './VoiceSelector';
import AudioGenerationStatus from './AudioGenerationStatus';
import TranscodeStatusPill from '../audio/TranscodeStatusPill';
import { useQuery } from '@tanstack/react-query';

export default function ReviewModal({ draft, onClose, onSuccess }) {
  const navigate = useNavigate();
  const [title, setTitle] = useState(draft?.title || '');
  const [script, setScript] = useState(draft?.script_text || '');
  const [processing, setProcessing] = useState(false);
  const [publishError, setPublishError] = useState(null);
  const [showSources, setShowSources] = useState(true);
  const [newSourceUrl, setNewSourceUrl] = useState('');
  const [newSourceReason, setNewSourceReason] = useState('');
  const [localDraft, setLocalDraft] = useState(draft);
  const [showUrlHelper, setShowUrlHelper] = useState(false);
  const [sources, setSources] = useState(draft?.sources || []);
  const [previewPlaying, setPreviewPlaying] = useState(false);
  const [previewProgress, setPreviewProgress] = useState(0);
  const [previewCurrentTime, setPreviewCurrentTime] = useState(0);
  const [generatingPreview, setGeneratingPreview] = useState(false);
  const [previewError, setPreviewError] = useState(null);
  const [usedFallbackVoice, setUsedFallbackVoice] = useState(false);
  const [previewState, setPreviewState] = useState('idle'); // idle, generating, ready, playing, error
  const previewAudioRef = React.useRef(new Audio());
  const autoplayAttemptedRef = React.useRef(false);
  const [generatingAssets, setGeneratingAssets] = useState(false);
  const [previewChunks, setPreviewChunks] = useState([]);
  const [currentChunkIndex, setCurrentChunkIndex] = useState(0);

  const { data: user } = useQuery({
    queryKey: ['currentUser'],
    queryFn: () => base44.auth.me(),
    retry: false,
  });

  const { data: channel } = useQuery({
    queryKey: ['channel', draft?.channel_id],
    queryFn: () => base44.entities.AiChannel.filter({ id: draft.channel_id }).then(res => res[0]),
    enabled: !!draft?.channel_id,
  });

  // Compute preview hash using simple string hash (handles Unicode)
  const computePreviewHash = (scriptText, voiceId, speakingRate, pitch) => {
    const input = `${scriptText}::${voiceId}::${speakingRate}::${pitch}`;
    let hash = 0;
    for (let i = 0; i < input.length; i++) {
      const char = input.charCodeAt(i);
      hash = ((hash << 5) - hash) + char;
      hash = hash & hash; // Convert to 32bit integer
    }
    return Math.abs(hash).toString(16).padStart(8, '0');
  };

  // Check if preview is out of date
  const currentHash = React.useMemo(() => {
    if (!localDraft) return null;
    return computePreviewHash(
      script || '',
      localDraft.voice_id || 'neutral_newsroom',
      localDraft.speaking_rate || 1.0,
      localDraft.pitch || 0.0
    );
  }, [script, localDraft?.voice_id, localDraft?.speaking_rate, localDraft?.pitch]);

  const isPreviewOutOfDate = localDraft?.tts_preview_url && 
    localDraft?.preview_audio_hash !== currentHash;

  // Setup preview audio element with autoplay handling
  React.useEffect(() => {
    const audio = previewAudioRef.current;
    
    const handleTimeUpdate = () => {
      if (audio.duration) {
        setPreviewProgress((audio.currentTime / audio.duration) * 100);
        setPreviewCurrentTime(audio.currentTime);
      }
    };

    const handlePlay = () => {
      setPreviewPlaying(true);
      setPreviewState('playing');
    };
    
    const handlePause = () => {
      setPreviewPlaying(false);
      if (previewState === 'playing') {
        setPreviewState('ready');
      }
    };

    audio.addEventListener('timeupdate', handleTimeUpdate);
    audio.addEventListener('play', handlePlay);
    audio.addEventListener('pause', handlePause);

    return () => {
      audio.removeEventListener('timeupdate', handleTimeUpdate);
      audio.removeEventListener('play', handlePlay);
      audio.removeEventListener('pause', handlePause);
      audio.pause();
      audio.src = '';
    };
  }, [previewState]);

  // Update audio source when preview URL changes and attempt autoplay
  React.useEffect(() => {
    if (localDraft?.tts_preview_url && previewState === 'ready') {
      const audio = previewAudioRef.current;
      audio.src = localDraft.tts_preview_url;
      
      // Attempt autoplay after ensuring audio is loaded
      if (!autoplayAttemptedRef.current) {
        autoplayAttemptedRef.current = true;
        const playPromise = audio.play();
        
        if (playPromise !== undefined) {
          playPromise
            .then(() => {
              console.log('[ReviewModal] Autoplay successful');
            })
            .catch((error) => {
              console.warn('[ReviewModal] Autoplay blocked, requires user interaction:', error);
              // Autoplay was blocked - user will need to click Play manually
            });
        }
      }
    }
  }, [localDraft?.tts_preview_url, previewState]);

  const handleGeneratePreview = async () => {
     // Validate script before attempting preview
     if (!draft?.id) {
       setPreviewState('error');
       toast.error('❌ Draft not found');
       return;
     }

     // Check if preview is out of date and regenerate only if needed
     if (!isPreviewOutOfDate && localDraft?.tts_preview_url) {
       // Preview is current, just play it
       autoplayAttemptedRef.current = false;
       setPreviewState('ready');
       return;
     }

     setGeneratingPreview(true);
     setPreviewState('generating');
     autoplayAttemptedRef.current = false;

     try {
       // Debug logging for founder/admin - FULL SCRIPT (no limit)
       if (user?.role === 'admin') {
         console.log('[ReviewModal Preview] Full script debug:', {
           textarea_chars: script.length,
           max_allowed: 'UNLIMITED (no character limit)',
         });
       }

       // Call previewVoiceTTS with FULL script text (no truncation, no limit)
       const response = await base44.functions.invoke('previewVoiceTTS', {
         script_text: script,  // FULL text, NO character limit
         voice_name: localDraft.tts_voice_id || 'en-US-Chirp3-HD-Achird',
         language_code: 'en-US',
         speaking_rate: localDraft.speaking_rate || 1.0,
         pitch: localDraft.pitch || 0,
         audio_encoding: 'MP3',
       });

       console.log('[ReviewModal] Preview response:', { 
         chunks: response.data.chunks?.length,
         total_chars: response.data.total_chars,
         received_chars: response.data.received_chars
       });

       if (!response.data?.ok) {
         const errorMsg = response.data?.error || 'Preview generation failed';
         const errorCode = response.data?.code;
         const errorDetails = response.data?.details;

         console.error('[ReviewModal] Preview generation error:', {
           code: errorCode,
           message: errorMsg,
           details: errorDetails,
         });

         setPreviewState('error');
         toast.error(errorMsg);
         return;
       }

       // Store chunks for sequential playback
       const chunks = response.data.chunks || [];
       console.log(`[ReviewModal] ✅ Received ${chunks.length} audio chunks from ${response.data.received_chars} input chars`);

       if (chunks.length === 0) {
         setPreviewState('error');
         toast.error('No audio chunks returned');
         return;
       }

       // Set up sequential chunk playback
       setupChunkPlayback(chunks);

       setLocalDraft({
         ...localDraft,
         tts_preview_url: 'chunked',  // Marker for chunked playback
         preview_audio_hash: currentHash,
         preview_status: 'ready',
         preview_audio_chunks: chunks,  // Store for later use (save on "Use This Audio")
       });

       setPreviewState('ready');
       toast.success(`🎧 Preview ready (${chunks.length} chunks, ${response.data.received_chars} total chars)`);
     } catch (error) {
       console.error('[ReviewModal] Preview generation error:', error.message);
       setPreviewState('error');
       toast.error('Preview failed: ' + (error.message || 'Try again.'));
     } finally {
       setGeneratingPreview(false);
     }
   };

  // Helper: Convert base64 to Blob
  const base64ToBlob = (base64, mimeType) => {
    const binaryString = atob(base64);
    const bytes = new Uint8Array(binaryString.length);
    for (let i = 0; i < binaryString.length; i++) {
      bytes[i] = binaryString.charCodeAt(i);
    }
    return new Blob([bytes], { type: mimeType });
  };

  // Helper: Sequential chunk playback queue
  const setupChunkPlayback = (chunks) => {
    setPreviewChunks(chunks);
    setCurrentChunkIndex(0);
    playChunk(chunks, 0);
  };

  const playChunk = (chunks, index) => {
    if (index >= chunks.length) {
      setPreviewPlaying(false);
      setPreviewState('ready');
      setCurrentChunkIndex(0);
      return;
    }

    const chunk = chunks[index];
    const audioBlob = base64ToBlob(chunk.audio_base64, 'audio/mpeg');
    const audioUrl = URL.createObjectURL(audioBlob);

    const audio = previewAudioRef.current;
    audio.src = audioUrl;
    
    // Remove old listener
    audio.removeEventListener('ended', handleChunkEnded);
    
    // Add listener for next chunk
    const handleChunkEnded = () => {
      setCurrentChunkIndex(index + 1);
      playChunk(chunks, index + 1);
    };
    audio.addEventListener('ended', handleChunkEnded);

    audio.play().catch(err => console.error('Chunk playback error:', err));
  };

  // Helper: Merge for single storage (optional, future use)
  const mergeAudioChunks = async (chunks) => {
    const binaryChunks = chunks.map(c => {
      const binaryString = atob(c.audio_base64);
      const bytes = new Uint8Array(binaryString.length);
      for (let i = 0; i < binaryString.length; i++) {
        bytes[i] = binaryString.charCodeAt(i);
      }
      return bytes;
    });

    const totalLength = binaryChunks.reduce((sum, chunk) => sum + chunk.length, 0);
    const merged = new Uint8Array(totalLength);

    let offset = 0;
    for (const chunk of binaryChunks) {
      merged.set(chunk, offset);
      offset += chunk.length;
    }

    const blob = new Blob([merged], { type: 'audio/mpeg' });
    return URL.createObjectURL(blob);
  };

  const handlePreviewPlayPause = async () => {
    const audio = previewAudioRef.current;

    if (previewPlaying) {
      audio.pause();
      setPreviewPlaying(false);
    } else {
      try {
        if (previewChunks.length > 0) {
          playChunk(previewChunks, currentChunkIndex);
        } else {
          await audio.play();
        }
      } catch (error) {
        console.error('[ReviewModal] Playback error:', error);
        toast.error('Playback failed. Try regenerating the preview.');
      }
    }
  };

  const handleSeekPreview = (e) => {
    const audio = previewAudioRef.current;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const percentage = x / rect.width;
    audio.currentTime = percentage * audio.duration;
  };

  const formatTime = (seconds) => {
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  // Initialize: extract any URLs from script on mount
  React.useEffect(() => {
    if (draft?.script_text) {
      const urls = extractUrls(draft.script_text);
      
      if (urls.length > 0) {
        // Extract URLs to sources
        const existingUrls = sources.map(s => s.url.toLowerCase());
        const newSources = urls
          .filter(url => url.startsWith('http://') || url.startsWith('https://'))
          .filter(url => !existingUrls.includes(url.toLowerCase()))
          .map(url => {
            try {
              const hostname = new URL(url).hostname;
              return {
                url: url,
                reason: 'Extracted from script',
                createdAt: new Date().toISOString(),
                publisher: hostname
              };
            } catch {
              return null;
            }
          })
          .filter(Boolean);
        
        if (newSources.length > 0) {
          const updatedSources = [...sources, ...newSources];
          setSources(updatedSources);
          
          // Persist to DB
          base44.entities.AiByteDraft.update(draft.id, {
            sources: updatedSources
          }).catch(console.error);
        }
        
        // Clean script
        const cleanScript = stripUrls(draft.script_text);
        setScript(cleanScript);
      }
    }
  }, [draft?.id]);

  // Extract URLs from text (including bracketed domains)
  const extractUrls = (text) => {
    const urls = [];
    
    // Match full URLs: http(s)://...
    const urlRegex = /(https?:\/\/[^\s\)]+)/g;
    const urlMatches = text.match(urlRegex) || [];
    urls.push(...urlMatches);
    
    // Match bracketed domains: (domain.com)
    const bracketedDomainRegex = /\(([a-zA-Z0-9-]+\.([a-zA-Z0-9-]+\.)*[a-zA-Z]{2,})\)/g;
    let match;
    while ((match = bracketedDomainRegex.exec(text)) !== null) {
      urls.push('https://' + match[1]);
    }
    
    // Trim trailing punctuation from URLs
    return urls.map(url => url.replace(/[.,;:!?)\]]+$/, ''));
  };

  // Strip URLs and bracketed domains from text
  const stripUrls = (text) => {
    return text
      .replace(/(https?:\/\/[^\s\)]+)/g, '') // Remove URLs
      .replace(/\(([a-zA-Z0-9-]+\.([a-zA-Z0-9-]+\.)*[a-zA-Z]{2,})\)/g, '') // Remove bracketed domains
      .replace(/\s+/g, ' ')
      .trim();
  };

  // Auto-detect and extract URLs when script changes
  const handleScriptChange = async (newScript) => {
    const urls = extractUrls(newScript);
    
    if (urls.length > 0) {
      setShowUrlHelper(true);
      setTimeout(() => setShowUrlHelper(false), 3000);
      
      // Add URLs to sources if not already present (deduplicate)
      const existingUrls = sources.map(s => s.url.toLowerCase());
      const newSources = urls
        .filter(url => !existingUrls.includes(url.toLowerCase()))
        .map(url => {
          // Validate URL format
          if (!url.startsWith('http://') && !url.startsWith('https://')) {
            return null;
          }
          
          try {
            const hostname = new URL(url).hostname;
            return {
              url: url,
              reason: 'Extracted from script',
              createdAt: new Date().toISOString(),
              publisher: hostname
            };
          } catch {
            return null;
          }
        })
        .filter(Boolean);
      
      if (newSources.length > 0) {
        const updatedSources = [...sources, ...newSources];
        setSources(updatedSources);
        
        // Persist to DB immediately
        try {
          await base44.entities.AiByteDraft.update(draft.id, {
            sources: updatedSources
          });
        } catch (error) {
          console.error('Failed to save sources:', error);
        }
      }
      
      // Strip URLs from script for clean TTS
      const cleanScript = stripUrls(newScript);
      setScript(cleanScript);
    } else {
      setScript(newScript);
    }
  };

  const expandScript = async () => {
    setProcessing(true);
    try {
      // CRITICAL: Preserve channel context during regeneration
      const response = await base44.integrations.Core.InvokeLLM({
        prompt: `Expand this informational podcast script by 20-30% while keeping it factual, concise, and engaging. Add more context and details but maintain the same tone:\n\n${script}`,
        response_json_schema: {
          type: "object",
          properties: {
            expanded_script: { type: "string" }
          }
        }
      });
      setScript(response.expanded_script);
      
      // Update draft to maintain channel context
      await base44.entities.AiByteDraft.update(draft.id, {
        script_text: response.expanded_script,
        word_count: response.expanded_script.split(/\s+/).length,
        estimated_seconds: Math.ceil(response.expanded_script.split(/\s+/).length / 2.5),
        generation_source: 'regenerate'
      });
    } catch (error) {
      alert(`Failed to expand: ${error.message}`);
    } finally {
      setProcessing(false);
    }
  };

  const rewriteStyle = async (style) => {
    setProcessing(true);
    try {
      const stylePrompts = {
        newsroom: "professional, neutral, authoritative newsroom anchor",
        sports: "energetic, engaging sports radio host with excitement",
        tech: "clear, educational tech explainer with analogies",
        comedy: "dry wit, clever humor while keeping facts accurate"
      };

      const response = await base44.integrations.Core.InvokeLLM({
        prompt: `Rewrite this script in a ${stylePrompts[style]} tone while keeping all facts accurate:\n\n${script}`,
        response_json_schema: {
          type: "object",
          properties: {
            rewritten_script: { type: "string" }
          }
        }
      });
      setScript(response.rewritten_script);
      
      // Update draft to maintain channel context
      await base44.entities.AiByteDraft.update(draft.id, {
        script_text: response.rewritten_script,
        word_count: response.rewritten_script.split(/\s+/).length,
        estimated_seconds: Math.ceil(response.rewritten_script.split(/\s+/).length / 2.5),
        generation_source: 'regenerate'
      });
    } catch (error) {
      alert(`Failed to rewrite: ${error.message}`);
    } finally {
      setProcessing(false);
    }
  };

  const shortenScript = async () => {
    setProcessing(true);
    try {
      const response = await base44.integrations.Core.InvokeLLM({
        prompt: `Shorten this script to 30-45 seconds of speaking time (~75-120 words) while keeping the key facts:\n\n${script}`,
        response_json_schema: {
          type: "object",
          properties: {
            shortened_script: { type: "string" }
          }
        }
      });
      setScript(response.shortened_script);
      
      // Update draft to maintain channel context
      await base44.entities.AiByteDraft.update(draft.id, {
        script_text: response.shortened_script,
        word_count: response.shortened_script.split(/\s+/).length,
        estimated_seconds: Math.ceil(response.shortened_script.split(/\s+/).length / 2.5),
        generation_source: 'regenerate'
      });
    } catch (error) {
      alert(`Failed to shorten: ${error.message}`);
    } finally {
      setProcessing(false);
    }
  };

  const suggestSources = async () => {
    setProcessing(true);
    try {
      const response = await base44.integrations.Core.InvokeLLM({
        prompt: `Suggest 3-5 additional credible sources for this topic: "${title}". Return reputable news sources, research sites, or official sources.`,
        add_context_from_internet: true,
        response_json_schema: {
          type: "object",
          properties: {
            sources: {
              type: "array",
              items: {
                type: "object",
                properties: {
                  query: { type: "string" },
                  url: { type: "string" },
                  reason: { type: "string" }
                }
              }
            }
          }
        }
      });

      const updated = await base44.entities.AiByteDraft.update(draft.id, {
        suggested_sources: response.sources
      });
      onSuccess();
    } catch (error) {
      alert(`Failed to suggest sources: ${error.message}`);
    } finally {
      setProcessing(false);
    }
  };

  const addSource = async () => {
    if (!newSourceUrl.trim()) return;
    
    // Validate URL format
    if (!newSourceUrl.startsWith('http://') && !newSourceUrl.startsWith('https://')) {
      alert('URL must start with http:// or https://');
      return;
    }

    try {
      // Check for duplicate
      const isDuplicate = sources.some(s => s.url.toLowerCase() === newSourceUrl.toLowerCase());
      if (isDuplicate) {
        alert('This source already exists');
        return;
      }
      
      const hostname = new URL(newSourceUrl).hostname;
      
      const newSource = {
        url: newSourceUrl.trim(),
        reason: newSourceReason.trim() || 'Manually added',
        createdAt: new Date().toISOString(),
        publisher: hostname
      };
      
      const updatedSources = [...sources, newSource];
      setSources(updatedSources);
      
      // Persist to DB immediately
      await base44.entities.AiByteDraft.update(draft.id, {
        sources: updatedSources
      });
      
      setNewSourceUrl('');
      setNewSourceReason('');
    } catch (error) {
      alert(`Failed to add source: ${error.message}`);
    }
  };

  const generateAssets = async () => {
    setGeneratingAssets(true);
    setPublishError(null);
    
    try {
      const cleanScript = stripUrls(script);

      // Update draft with current edits
      await base44.entities.AiByteDraft.update(draft.id, {
        title,
        script_text: cleanScript,
        sources: sources,
      });

      console.log('[ReviewModal] Generating assets for draft', { draft_id: draft.id });

      // Step 1: Save voice and other settings before generating audio
      await base44.entities.AiByteDraft.update(draft.id, {
        tts_voice_id: localDraft.tts_voice_id || 'en-US-Chirp3-HD-Achird',
        speaking_rate: localDraft.speaking_rate || 1.0,
        pitch: localDraft.pitch || 0.0,
      });

      // Step 2: Generate audio using new function
      const audioResponse = await base44.functions.invoke('generateDraftAudio', {
        draft_id: draft.id,
      });

      if (!audioResponse.data?.ok) {
        const audioError = audioResponse.data?.error || 'Audio generation failed';
        console.error('[ReviewModal] Audio generation failed:', audioError);
        toast.error('🎵 Audio: ' + audioError, { duration: 5000 });
        setPublishError(audioError);
        return;
      } else {
        toast.success('✅ Audio generated');
      }

      // Step 3: Generate artwork
      const artworkResponse = await base44.functions.invoke('generateArtwork', {
        draft_id: draft.id,
        title: title,
        topics: localDraft?.topics || [],
      });

      if (!artworkResponse.data?.ok) {
        const artworkError = artworkResponse.data?.error || 'Artwork generation failed';
        console.error('[ReviewModal] Artwork generation failed:', artworkError);
        toast.error('🎨 Artwork: ' + artworkError, { duration: 5000 });
      } else {
        toast.success('✅ Artwork generated');
      }

      // Refresh draft data
      const updated = await base44.entities.AiByteDraft.filter({ id: draft.id });
      setLocalDraft(updated[0]);
      toast.success('✅ Assets ready!');
    } catch (error) {
      console.error('[ReviewModal] Asset generation error', { error: error.message });
      const errorMsg = error.response?.data?.message || error.message;
      setPublishError(errorMsg);
      toast.error(`Failed to generate assets: ${errorMsg}`, { duration: 5000 });
    } finally {
      setGeneratingAssets(false);
    }
  };

  const approveAndPublish = async () => {
    // Publishing gate: audio is REQUIRED
    const hasAudio = !!localDraft?.audio_url && localDraft?.audio_status === 'ready';

    if (!hasAudio) {
      toast.error('❌ Audio required. Click "Generate Audio & Artwork" first.', { duration: 5000 });
      return;
    }

    // Artwork is optional, but generate if missing
    const hasArtwork = !!localDraft?.artwork_url;

    if (!hasArtwork) {
      // Auto-generate assets then publish
      setGeneratingAssets(true);
      setPublishError(null);
      
      try {
        const currentUser = await base44.auth.me();
        const cleanScript = stripUrls(script);

        // Update draft with current edits
        await base44.entities.AiByteDraft.update(draft.id, {
          title,
          script_text: cleanScript,
          sources: sources,
        });

        console.log('[ReviewModal] Generating assets before publish', { draft_id: draft.id });

        // Generate assets
        const assetResponse = await base44.functions.invoke('generateDraftAssets', {
          draft_id: draft.id
        });

        if (!assetResponse.data?.ok) {
          const errorMsg = assetResponse.data?.message || 'Asset generation failed';
          setPublishError(errorMsg);
          toast.error(errorMsg, { duration: 5000 });
          return;
        }

        // Refresh draft
        const updated = await base44.entities.AiByteDraft.filter({ id: draft.id });
        setLocalDraft(updated[0]);
        
        toast.success('✅ Assets generated');
        setGeneratingAssets(false);
        setProcessing(true);

        // Now publish
        console.log('[ReviewModal] Publishing draft', { draft_id: draft.id });

        const publishResponse = await base44.functions.invoke('publishAiByte', {
          draft_id: draft.id
        });

        if (publishResponse.data?.ok || publishResponse.data?.success) {
          const publishedByteId = publishResponse.data.byteId || publishResponse.data.byte_id;
          
          if (publishResponse.data.alreadyPublished) {
            toast.info('ℹ️ Draft was already published');
          } else {
            toast.success('✅ Published to feed!');
          }
          
          onClose();
          onSuccess();
          
          if (publishedByteId) {
            navigate(createPageUrl(`ByteDetail?id=${publishedByteId}`));
          }
        } else {
          const errorMsg = publishResponse.data?.message || 'Publish failed';
          setPublishError(errorMsg);
          toast.error(`Failed to publish: ${errorMsg}`, { duration: 5000 });
        }
      } catch (error) {
        console.error('[ReviewModal] Error during asset generation + publish', { error: error.message });
        const errorMsg = error.response?.data?.message || error.message;
        setPublishError(errorMsg);
        toast.error(`Failed: ${errorMsg}`, { duration: 5000 });
      } finally {
        setGeneratingAssets(false);
        setProcessing(false);
      }
      return;
    }

    // Assets exist, publish directly
    setProcessing(true);
    setPublishError(null);
    
    try {
      const currentUser = await base44.auth.me();
      const cleanScript = stripUrls(script);

      console.log('[ReviewModal] Publishing draft with existing assets', { draft_id: draft.id });

      // Update draft
      await base44.entities.AiByteDraft.update(draft.id, {
        title,
        script_text: cleanScript,
        sources: sources,
        approved_by: currentUser.email,
        approved_at: new Date().toISOString()
      });

      // Publish via function
      const response = await base44.functions.invoke('publishAiByte', {
        draft_id: draft.id
      });

      if (response.data?.ok || response.data?.success) {
        const publishedByteId = response.data.byteId || response.data.byte_id;
        
        if (response.data.alreadyPublished) {
          toast.info('ℹ️ Draft was already published');
        } else {
          toast.success('✅ Published to feed!');
        }
        
        onClose();
        onSuccess();
        
        if (publishedByteId) {
          navigate(createPageUrl(`ByteDetail?id=${publishedByteId}`));
        }
      } else {
        const errorMsg = response.data?.message || response.data?.error || response.data?.detail || 'Unknown error';
        console.error('[ReviewModal] Publish failed', { error: errorMsg, code: response.data?.code });
        setPublishError(errorMsg);
        toast.error(`Failed to publish: ${errorMsg}`, { duration: 5000 });
      }
    } catch (error) {
      console.error('[ReviewModal] Publish error', { 
        error: error.message,
        status: error.response?.status,
        data: error.response?.data
      });
      
      const errorMsg = error.response?.data?.message || 
                       error.response?.data?.error || 
                       error.response?.data?.detail || 
                       error.message;
      
      setPublishError(errorMsg);
      toast.error(`Failed to publish: ${errorMsg}`, { duration: 5000 });
    } finally {
      setProcessing(false);
    }
  };

  const reject = async () => {
    if (!confirm('Reject this draft?')) return;

    try {
      await base44.entities.AiByteDraft.update(draft.id, {
        status: 'rejected'
      });
      onClose();
      onSuccess();
    } catch (error) {
      alert(`Failed to reject: ${error.message}`);
    }
  };

  if (!draft) return null;

  return (
    <Dialog open={!!draft} onOpenChange={onClose}>
      <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Review & Edit Draft</DialogTitle>
        </DialogHeader>

        {/* Timestamps */}
        <div className="bg-gray-50 border border-gray-200 rounded-lg p-3 text-xs text-gray-600 space-y-1">
          <div className="flex justify-between">
            <span className="font-medium">Generated:</span>
            <span>{formatChicagoTime(draft.generatedAt || draft.created_date)}</span>
          </div>
          {user?.role === 'admin' && (
            <div className="flex justify-between text-[10px] text-blue-600 mt-2 pt-2 border-t border-gray-300">
              <span className="font-medium">Debug Raw:</span>
              <span className="font-mono">{draft.generatedAt || draft.created_date}</span>
            </div>
          )}
          {draft.approved_at && (
            <div className="flex justify-between">
              <span className="font-medium">Approved:</span>
              <span>{formatChicagoTime(draft.approved_at)}</span>
            </div>
          )}
          <div className="flex justify-between">
            <span className="font-medium">Updated:</span>
            <span>{formatChicagoTime(draft.updated_date)}</span>
          </div>
        </div>

        <div className="space-y-6">
            {/* Title */}
            <div>
              <label className="text-sm font-semibold text-gray-700 mb-2 block">
                Episode Title
              </label>
              <Input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="text-lg"
              />
            </div>

            {/* Length Controls */}
             {localDraft && channel && (
               <DraftLengthControls
                 draft={localDraft}
                 channel={channel}
                 onUpdate={() => {
                   base44.entities.AiByteDraft.filter({ id: draft.id }).then(res => {
                     setLocalDraft(res[0]);
                     setScript(res[0].script_text);
                   });
                 }}
               />
             )}

          {/* Sources Section */}
          <div>
            <Button
              onClick={() => setShowSources(!showSources)}
              variant="outline"
              className="w-full justify-between"
            >
              <span className="flex items-center gap-2">
                <FileText className="w-4 h-4" />
                Sources ({sources.length})
              </span>
              <Badge>{showSources ? 'Hide' : 'Show'}</Badge>
            </Button>

            {showSources && (
              <div className="mt-4 space-y-4 border rounded-lg p-4 bg-gray-50">
                {/* Existing Sources */}
                {sources.map((source, idx) => (
                  <div key={idx} className="bg-white rounded-lg p-3 border">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex-1 min-w-0">
                        <a
                          href={source.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-sm text-blue-600 hover:underline break-all"
                        >
                          {source.url}
                        </a>
                        <p className="text-xs text-gray-500 mt-1">{source.publisher}</p>
                        {source.reason && (
                          <p className="text-xs text-gray-600 mt-1">{source.reason}</p>
                        )}
                        <p className="text-xs text-gray-400 mt-1">
                          {new Date(source.createdAt || source.retrieved_at).toLocaleString()}
                        </p>
                      </div>
                      <ExternalLink className="w-4 h-4 text-gray-400 flex-shrink-0" />
                    </div>
                  </div>
                ))}

                {/* Suggested Sources */}
                {draft.suggested_sources?.map((source, idx) => (
                  <div key={idx} className="bg-blue-50 rounded-lg p-3 border border-blue-200">
                    <Badge className="mb-2" variant="outline">AI Suggested</Badge>
                    <p className="text-xs text-gray-600 mb-1">{source.reason}</p>
                    <a
                      href={source.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-xs text-blue-600 hover:underline"
                    >
                      {source.url}
                    </a>
                  </div>
                ))}

                {/* Add New Source */}
                <div className="border-t pt-4 space-y-2">
                  <Input
                    placeholder="Source URL"
                    value={newSourceUrl}
                    onChange={(e) => setNewSourceUrl(e.target.value)}
                  />
                  <Input
                    placeholder="Reason (optional)"
                    value={newSourceReason}
                    onChange={(e) => setNewSourceReason(e.target.value)}
                  />
                  <div className="flex gap-2">
                    <Button onClick={addSource} size="sm" className="flex-1">
                      <Plus className="w-4 h-4 mr-1" />
                      Add Source
                    </Button>
                    <Button onClick={suggestSources} disabled={processing} variant="outline" size="sm">
                      {processing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                    </Button>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Assets Status */}
          <div className="bg-gray-50 border border-gray-200 rounded-lg p-4 space-y-3">
            <h3 className="text-sm font-semibold text-gray-900">Publishing Assets</h3>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-sm text-gray-700">Audio:</span>
                {localDraft?.audio_url ? (
                  <Badge className="bg-green-100 text-green-700 border-green-200">
                    ✅ Generated
                  </Badge>
                ) : (
                  <Badge variant="outline" className="text-orange-600 border-orange-300">
                    ⚠️ Not generated
                  </Badge>
                )}
              </div>

              <div className="flex items-center justify-between">
                <span className="text-sm text-gray-700">Artwork:</span>
                {localDraft?.artwork_url ? (
                  <Badge className="bg-green-100 text-green-700 border-green-200">
                    ✅ Generated
                  </Badge>
                ) : (
                  <Badge variant="outline" className="text-orange-600 border-orange-300">
                    ⚠️ Not generated
                  </Badge>
                )}
              </div>
            </div>

            {/* Transcode Status */}
            {localDraft?.audio_asset_id && (
              <div className="space-y-2">
                <label className="text-xs font-semibold text-gray-700">Audio Transcoding Status</label>
                <TranscodeStatusPill
                  audioAssetId={localDraft.audio_asset_id}
                  transcodeStatus={localDraft?.transcode_status}
                  transcodeError={localDraft?.transcode_error}
                  onStatusUpdate={async () => {
                    const updated = await base44.entities.AiByteDraft.filter({ id: draft.id });
                    setLocalDraft(updated[0]);
                  }}
                />
              </div>
            )}

            {/* Audio Generation Status (with error display) */}
            <AudioGenerationStatus
              byteId={localDraft?.id}
              audioStatus={localDraft?.audio_status}
              audioError={localDraft?.audio_error}
              audioUrl={localDraft?.audio_url}
              onRetry={() => {
                base44.entities.AiByteDraft.filter({ id: draft.id }).then(res => {
                  setLocalDraft(res[0]);
                });
              }}
            />

            {/* Artwork Preview */}
            {localDraft?.artwork_url && (
              <div className="mt-3">
                <img 
                  src={localDraft.artwork_url} 
                  alt="Cover artwork"
                  className="w-full rounded-lg border border-gray-300 shadow-sm"
                />
              </div>
            )}

            {(!localDraft?.audio_url || !localDraft?.artwork_url) && (
              <Button
                onClick={generateAssets}
                disabled={generatingAssets}
                className="w-full bg-blue-600 hover:bg-blue-700"
              >
                {generatingAssets ? (
                  <>
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    Generating audio & artwork...
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4 mr-2" />
                    Generate Audio & Artwork
                  </>
                )}
              </Button>
            )}

            {localDraft?.assets_generated_at && (
              <p className="text-xs text-gray-500">
                Generated: {formatChicagoTime(localDraft.assets_generated_at, 'time')}
              </p>
            )}

            {localDraft?.generation_error && (
              <div className="p-2 bg-red-50 border border-red-200 rounded text-xs text-red-600">
                {localDraft.generation_error}
              </div>
            )}
          </div>

          {/* Error Display */}
          {publishError && (
            <div className="p-4 bg-red-50 border border-red-200 rounded-lg">
              <p className="text-sm text-red-600 font-medium">Publish Failed</p>
              <p className="text-sm text-red-700 mt-1">{publishError}</p>
              <Button
                onClick={() => setPublishError(null)}
                variant="ghost"
                size="sm"
                className="mt-2 text-red-600 hover:text-red-700"
              >
                Dismiss
              </Button>
            </div>
          )}

          {/* Action Buttons */}
          <div className="flex gap-3 pt-4 border-t">
            <Button
              onClick={reject}
              variant="outline"
              className="text-red-600"
              disabled={processing}
            >
              Reject
            </Button>
            <Button
              onClick={approveAndPublish}
              disabled={processing || generatingAssets}
              className="flex-1 bg-green-600 hover:bg-green-700"
            >
              {generatingAssets ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  Generating Assets...
                </>
              ) : processing ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  Publishing...
                </>
              ) : (
                'Approve & Publish'
              )}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}