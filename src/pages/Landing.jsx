import React, { useEffect, useRef, useState } from 'react';
import { motion, useInView, useScroll, useTransform } from 'framer-motion';
import { createPageUrl } from '../utils';
import { base44 } from '@/api/base44Client';
import { useQuery } from '@tanstack/react-query';

const TEAL = '#2BB3BB';
const ORANGE = '#F97316';
const BG = '#0B0F12';

// ─── Helpers ────────────────────────────────────────────────────────────────

function FadeIn({ children, delay = 0, className = '' }) {
  const ref = useRef(null);
  const inView = useInView(ref, { once: true, margin: '-60px' });
  return (
    <motion.div
      ref={ref}
      initial={{ opacity: 0, y: 36 }}
      animate={inView ? { opacity: 1, y: 0 } : {}}
      transition={{ duration: 0.9, delay, ease: [0.22, 1, 0.36, 1] }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

// ─── Hero Logo with pulse glow ───────────────────────────────────────────────

function HeroLogo() {
  const [hovered, setHovered] = useState(false);
  return (
    <div
      className="relative flex items-center justify-center"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      {/* Teal glow */}
      <motion.div
        className="absolute rounded-full pointer-events-none"
        style={{ width: 520, height: 520, background: 'radial-gradient(circle, rgba(43,179,187,0.22) 0%, transparent 65%)', filter: 'blur(50px)' }}
        animate={{ scale: hovered ? 1.15 : [1, 1.06, 1], opacity: hovered ? 1 : [0.7, 1, 0.7] }}
        transition={{ duration: hovered ? 0.4 : 3.5, repeat: hovered ? 0 : Infinity, ease: 'easeInOut' }}
      />
      {/* Orange glow */}
      <motion.div
        className="absolute rounded-full pointer-events-none"
        style={{ width: 360, height: 360, background: 'radial-gradient(circle, rgba(249,115,22,0.12) 0%, transparent 65%)', filter: 'blur(40px)' }}
        animate={{ scale: hovered ? 1.2 : [1.05, 0.95, 1.05], opacity: hovered ? 0.8 : [0.4, 0.7, 0.4] }}
        transition={{ duration: hovered ? 0.4 : 4, repeat: hovered ? 0 : Infinity, ease: 'easeInOut', delay: 0.5 }}
      />
      <motion.img
        src="https://qtrypzzcjebvfcihiynt.supabase.co/storage/v1/object/public/base44-prod/public/6944a92d422afde15723b895/c2efa58e2_ChatGPTImageFeb20202604_20_50AM.png"
        alt="SoundByte"
        initial={{ opacity: 0, scale: 0.75 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 1.2, ease: [0.22, 1, 0.36, 1] }}
        whileHover={{ scale: 1.04 }}
        style={{ position: 'relative', zIndex: 2, width: 'clamp(260px, 40vw, 480px)', filter: 'drop-shadow(0 0 30px rgba(43,179,187,0.4))' }}
      />
    </div>
  );
}

// ─── Animated background waveform layers ────────────────────────────────────

function BgWaveformLayer({ count = 50, opacity = 0.05, color = TEAL, yOffset = 0, speed = 3 }) {
  const heights = useRef(Array.from({ length: count }, (_, i) => 12 + Math.abs(Math.sin(i * 0.45 + yOffset)) * 70));
  return (
    <div className="absolute inset-0 flex items-center justify-center pointer-events-none overflow-hidden" style={{ opacity }}>
      <div className="flex items-end gap-[3px]" style={{ transform: `translateY(${yOffset}px)` }}>
        {heights.current.map((h, i) => (
          <motion.div
            key={i}
            className="rounded-full"
            style={{ width: 3, backgroundColor: color }}
            animate={{ height: [h * 0.35, h, h * 0.55, h * 0.85, h * 0.35] }}
            transition={{ duration: speed + (i % 4) * 0.3, repeat: Infinity, delay: i * 0.04, ease: 'easeInOut' }}
          />
        ))}
      </div>
    </div>
  );
}

// ─── Orange audio line ───────────────────────────────────────────────────────

function OrangeAudioLine() {
  return (
    <div className="absolute left-0 right-0 pointer-events-none overflow-hidden" style={{ bottom: '8%', height: 2, zIndex: 0 }}>
      <motion.div
        style={{ height: 2, background: `linear-gradient(90deg, transparent 0%, ${ORANGE} 30%, ${TEAL} 60%, transparent 100%)`, opacity: 0.2 }}
        animate={{ x: ['-100%', '100%'] }}
        transition={{ duration: 6, repeat: Infinity, ease: 'linear' }}
      />
    </div>
  );
}

// ─── Grain overlay ───────────────────────────────────────────────────────────

function GrainOverlay() {
  return (
    <div
      className="fixed inset-0 z-[1] pointer-events-none"
      style={{
        opacity: 0.025,
        backgroundImage: `url("data:image/svg+xml,%3Csvg viewBox='0 0 256 256' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='noise'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='4' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23noise)'/%3E%3C/svg%3E")`,
        backgroundRepeat: 'repeat',
        backgroundSize: '200px 200px',
      }}
    />
  );
}

// ─── Scrollable audio carousel ───────────────────────────────────────────────

function CarouselCard({ byte, index, playingId, onPlay }) {
  const playing = playingId === byte.id;
  const tag = byte.channel_name || byte.user_display_name || 'SoundByte';
  const dur = byte.duration_seconds ? `${Math.round(byte.duration_seconds)} sec` : '';
  const tagLabel = dur ? `${tag} · ${dur}` : tag;

  return (
    <motion.div
      initial={{ opacity: 0, y: 24 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true }}
      transition={{ delay: index * 0.08, duration: 0.6 }}
      onClick={() => onPlay(byte)}
      className="flex-shrink-0 w-56 rounded-2xl p-4 cursor-pointer select-none transition-all"
      style={{
        background: playing ? 'rgba(249,115,22,0.1)' : 'rgba(255,255,255,0.04)',
        border: `1px solid ${playing ? 'rgba(249,115,22,0.4)' : 'rgba(255,255,255,0.07)'}`,
        boxShadow: playing ? `0 0 30px rgba(249,115,22,0.18)` : 'none',
      }}
    >
      <div className="flex items-center justify-between mb-4">
        <span className="text-xs font-semibold tracking-widest uppercase truncate mr-2" style={{ color: playing ? ORANGE : 'rgba(255,255,255,0.3)' }}>
          {tagLabel}
        </span>
        <motion.div
          whileHover={{ scale: 1.1 }}
          className="flex-shrink-0 w-8 h-8 rounded-full flex items-center justify-center"
          style={{ background: playing ? ORANGE : 'rgba(255,255,255,0.08)' }}
        >
          {playing ? (
            <svg width="10" height="10" viewBox="0 0 10 10" fill="white">
              <rect x="1" y="1" width="3" height="8" rx="1" />
              <rect x="6" y="1" width="3" height="8" rx="1" />
            </svg>
          ) : (
            <svg width="10" height="10" viewBox="0 0 10 10" fill="white" opacity="0.7">
              <polygon points="2,1 9,5 2,9" />
            </svg>
          )}
        </motion.div>
      </div>
      <p className="text-white font-semibold text-sm mb-0.5 truncate">{byte.title || 'Untitled'}</p>
      <p className="text-xs mb-4 truncate" style={{ color: 'rgba(255,255,255,0.4)' }}>{byte.caption_text || byte.primary_topic || ''}</p>
      <div className="flex items-end gap-[2px] h-8">
        {Array.from({ length: 28 }).map((_, i) => {
          const h = 3 + Math.abs(Math.sin(i * 0.6 + index)) * 22;
          return (
            <motion.div
              key={i}
              className="rounded-full"
              style={{ width: 2, background: playing ? (i % 3 === 0 ? ORANGE : TEAL) : 'rgba(255,255,255,0.15)' }}
              animate={playing ? { height: [h * 0.4, h, h * 0.6] } : { height: h * 0.3 }}
              transition={{ duration: 1.2 + (i % 3) * 0.2, repeat: Infinity, delay: i * 0.03, ease: 'easeInOut' }}
            />
          );
        })}
      </div>
    </motion.div>
  );
}

function LiveCarousel() {
  const audioRef = useRef(new Audio());
  const [playingId, setPlayingId] = useState(null);
  const snippetTimerRef = useRef(null);

  const { data: bytes = [] } = useQuery({
    queryKey: ['landingCarouselBytes'],
    queryFn: async () => {
      const results = await base44.entities.Byte.filter({
        status: 'published',
        visibility: 'public',
        audio_ready: true,
      }, '-publishedAt', 30);
      // Pick up to 6 bytes that have audio_url and title
      return results.filter(b => b.audio_url && b.title && !b.deleted_at).slice(0, 6);
    },
    staleTime: 5 * 60 * 1000,
  });

  const handlePlay = (byte) => {
    if (!byte.audio_url) return;
    clearTimeout(snippetTimerRef.current);

    if (playingId === byte.id) {
      audioRef.current.pause();
      setPlayingId(null);
      return;
    }

    audioRef.current.pause();
    audioRef.current.src = byte.audio_url;
    audioRef.current.currentTime = 0;
    audioRef.current.volume = 0.85;
    audioRef.current.play().catch(() => {});
    setPlayingId(byte.id);

    // Auto-stop after 14 seconds
    snippetTimerRef.current = setTimeout(() => {
      audioRef.current.pause();
      setPlayingId(null);
    }, 14000);
  };

  useEffect(() => {
    const audio = audioRef.current;
    const onEnded = () => setPlayingId(null);
    audio.addEventListener('ended', onEnded);
    return () => {
      audio.removeEventListener('ended', onEnded);
      audio.pause();
      clearTimeout(snippetTimerRef.current);
    };
  }, []);

  // Fall back to placeholder cards if bytes not loaded yet
  const cards = bytes.length > 0 ? bytes : Array.from({ length: 6 }, (_, i) => ({
    id: `placeholder-${i}`,
    title: ['Tech Brief', 'NFL Roundup', 'Market Pulse', 'Culture Drop', 'Daily Brief', 'Comedy Hour'][i],
    caption_text: ['AI Makes Its Move', 'Wild Card Weekend', 'Fed Decision Day', "What's trending", 'Top stories, fast', 'Late-night energy'][i],
    channel_name: ['Tech', 'Sports', 'Finance', 'Culture', 'News', 'Comedy'][i],
    duration_seconds: [120, 90, 75, 60, 120, 180][i],
    audio_url: null,
  }));

  return (
    <div
      className="flex gap-4 px-8"
      style={{ overflowX: 'auto', scrollbarWidth: 'none', WebkitOverflowScrolling: 'touch', paddingBottom: 8 }}
    >
      {cards.map((byte, i) => (
        <CarouselCard key={byte.id} byte={byte} index={i} playingId={playingId} onPlay={handlePlay} />
      ))}
    </div>
  );
}

// ─── Signal Rising section ───────────────────────────────────────────────────

function SignalRising() {
  const ref = useRef(null);
  const inView = useInView(ref, { once: false, margin: '-100px' });
  return (
    <section ref={ref} className="relative py-48 px-6 overflow-hidden flex items-center justify-center text-center" style={{ background: '#080C0F' }}>
      {/* Teal waveform bg */}
      <div className="absolute inset-0 flex items-center justify-center opacity-15">
        <div className="flex items-center gap-[3px]">
          {Array.from({ length: 70 }).map((_, i) => {
            const h = 8 + Math.abs(Math.sin(i * 0.35)) * 120;
            return (
              <motion.div
                key={i}
                className="rounded-full"
                style={{ width: 3, backgroundColor: TEAL }}
                animate={inView ? { height: [h * 0.3, h, h * 0.5, h * 0.9, h * 0.3] } : { height: h * 0.2 }}
                transition={{ duration: 2.5 + (i % 5) * 0.4, repeat: Infinity, delay: i * 0.03, ease: 'easeInOut' }}
              />
            );
          })}
        </div>
      </div>
      {/* Orange pulse glow */}
      <motion.div
        className="absolute rounded-full pointer-events-none"
        style={{ width: 600, height: 300, background: `radial-gradient(ellipse, rgba(249,115,22,0.12) 0%, transparent 70%)`, filter: 'blur(60px)' }}
        animate={{ scale: [1, 1.1, 1], opacity: [0.5, 1, 0.5] }}
        transition={{ duration: 3.5, repeat: Infinity, ease: 'easeInOut' }}
      />
      <div className="relative z-10">
        <motion.h2
          initial={{ opacity: 0, y: 50 }}
          animate={inView ? { opacity: 1, y: 0 } : {}}
          transition={{ duration: 1.1, ease: [0.22, 1, 0.36, 1] }}
          style={{
            fontSize: 'clamp(3rem, 10vw, 8rem)',
            fontWeight: 900,
            letterSpacing: '-0.04em',
            lineHeight: 1.05,
            background: `linear-gradient(135deg, white 40%, ${TEAL} 70%, ${ORANGE} 100%)`,
            WebkitBackgroundClip: 'text',
            WebkitTextFillColor: 'transparent',
            backgroundClip: 'text',
          }}
        >
          The Signal<br />Is Rising.
        </motion.h2>
      </div>
    </section>
  );
}

// ─── Main ────────────────────────────────────────────────────────────────────

import { AnimatePresence } from 'framer-motion';

// Pre-approved Chirp3-HD voices
const CHIRP3_HD_VOICES = [
  'en-US-Chirp3-HD-Achird',
  'en-US-Chirp3-HD-Cherie',
  'en-US-Chirp3-HD-Chester'
];

const FALLBACK_AUDIO_URL = 'https://qtrypzzcjebvfcihiynt.supabase.co/storage/v1/object/public/base44-prod/demo-audio-fallback.mp3';

function DemoCard({ onClose, demoStep, setDemoStep, demoName, setDemoName, demoScript, setDemoScript, demoAudioUrl, setDemoAudioUrl, demoError, setDemoError }) {
  const [currentTime, setCurrentTime] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const audioRef = useRef(new Audio());
  const timeoutRef = useRef(null);

  // Generate landing demo audio with exact script (TTS-only, no record creation)
  const generateLandingDemoAudio = async () => {
    setDemoStep('GENERATING');
    setDemoError('');

    try {
      // Validate name: 1-40 characters
      const trimmedName = demoName.trim();
      if (trimmedName.length < 1 || trimmedName.length > 40) {
        throw new Error('Name must be 1-40 characters');
      }

      // Build exact script BEFORE calling TTS
      const script = `Hi ${trimmedName}, welcome to SoundByte. Join the wave.`;
      setDemoScript(script);
      console.log('🎭 Demo script built:', script);

      // Call Enter the Wave TTS function
      const ttsResponse = await base44.functions.invoke('enterTheWaveTtsPreview', {
        text: script,
        voiceId: 'en-US-Chirp3-HD-Achird',
        speakingRate: 1.0,
        pitch: 0,
        dryRun: false,
      });
      
      const ttsResult = ttsResponse.data;
      if (!ttsResult?.ok) {
        const errorMsg = ttsResult?.errorCode 
          ? `TTS failed (${ttsResult.errorCode}): ${ttsResult.message}`
          : ttsResult?.message || 'TTS generation failed';
        throw new Error(errorMsg);
      }

      if (!ttsResult.audioUrl) {
        throw new Error(`TTS error: ${ttsResult.errorCode || 'No audio URL returned'}`);
      }

      console.log('✅ TTS success:', { voiceName: ttsResult.voiceName, audioUrl: ttsResult.audioUrl });
      setDemoAudioUrl(ttsResult.audioUrl);
      setDemoStep('PLAYING');

      // Play audio after it's set
      if (ttsResult.audioUrl) {
        playLandingDemoAudio(ttsResult.audioUrl);
      }
    } catch (error) {
      console.error('❌ Demo generation failed:', error.message);
      setDemoError(error.message || 'Failed to generate demo');
      setDemoAudioUrl(null);
      setDemoStep('NAME');
    }
  };

  // Play the landing demo audio
  const playLandingDemoAudio = (audioUrl) => {
    if (!audioUrl) {
      console.log('🎭 playLandingDemoAudio: no audioUrl provided');
      return;
    }

    // Create a new audio instance each time
    const audio = new Audio(audioUrl);
    audio.volume = 0.85;

    const handleCanPlayThrough = () => {
      console.log('🎭 Audio canplaythrough event fired, starting playback...');
      audio.play()
        .then(() => {
          console.log('✅ Audio playback started');
          setDemoStep('PLAYING');
          setIsPlaying(true);
        })
        .catch((err) => {
          // Autoplay blocked - show play button
          console.error('❌ Autoplay failed:', err.message);
          setDemoError('Tap the play button to start audio');
          setIsPlaying(false);
        });
      audio.removeEventListener('canplaythrough', handleCanPlayThrough);
    };

    const handleEnded = () => {
      console.log('🎭 Audio ended, demoStep set to DONE');
      setDemoStep('DONE');
      setIsPlaying(false);
    };

    audio.addEventListener('canplaythrough', handleCanPlayThrough);
    audio.addEventListener('ended', handleEnded);
    audio.load();
  };



  // Play audio when transitioning to PLAYING
  useEffect(() => {
    if (demoStep !== 'PLAYING' || !demoAudioUrl) return;

    const audio = audioRef.current;
    audio.src = demoAudioUrl;

    const handleCanPlayThrough = () => {
      audio.play()
        .then(() => setIsPlaying(true))
        .catch(err => {
          console.error('Autoplay failed:', err.message);
          // Autoplay blocked by browser policy - user will click play button
          setIsPlaying(false);
        });
      audio.removeEventListener('canplaythrough', handleCanPlayThrough);
    };

    audio.addEventListener('canplaythrough', handleCanPlayThrough);
    audio.load();

    return () => {
      audio.removeEventListener('canplaythrough', handleCanPlayThrough);
    };
  }, [demoStep, demoAudioUrl]);

  // Sync waveform to audio playback
  useEffect(() => {
    const audio = audioRef.current;
    
    const handleTimeUpdate = () => setCurrentTime(audio.currentTime);
    const handleEnded = () => {
      setIsPlaying(false);
      setCurrentTime(0);
      setDemoStep('DONE');
    };

    audio.addEventListener('timeupdate', handleTimeUpdate);
    audio.addEventListener('ended', handleEnded);

    return () => {
      audio.removeEventListener('timeupdate', handleTimeUpdate);
      audio.removeEventListener('ended', handleEnded);
    };
  }, []);

  // Cleanup on close
  const handleClose = () => {
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    audioRef.current.pause();
    audioRef.current.currentTime = 0;
    audioRef.current.src = '';
    onClose();
  };

  const BARS = 52;
  const barHeights = Array.from({ length: BARS }, (_, i) => 4 + Math.abs(Math.sin(i * 0.38 + 1)) * 36);

  return (
    <AnimatePresence>
      <motion.div
        key="demo-overlay"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.3, ease: 'easeInOut' }}
        onClick={handleClose}
        className="fixed inset-0 z-[200] flex items-center justify-center p-4"
        style={{ backdropFilter: 'blur(6px)', WebkitBackdropFilter: 'blur(6px)', background: 'rgba(0,0,0,0.6)' }}
      >
        <motion.div
          key="demo-card"
          initial={{ scale: 0.15, opacity: 0, borderRadius: '9999px' }}
          animate={{ scale: 1, opacity: 1, borderRadius: '24px' }}
          exit={{ scale: 0.15, opacity: 0, borderRadius: '9999px' }}
          transition={{ duration: 0.3, ease: 'easeInOut' }}
          onClick={e => e.stopPropagation()}
          style={{
            width: 'min(520px, 90vw)',
            maxHeight: '90vh',
            overflowY: 'auto',
            background: 'linear-gradient(135deg, rgba(20,28,36,0.95) 0%, rgba(10,15,20,0.98) 100%)',
            backdropFilter: 'blur(20px)',
            WebkitBackdropFilter: 'blur(20px)',
            border: '1px solid rgba(255,255,255,0.08)',
            boxShadow: '0 32px 80px rgba(0,0,0,0.7), 0 0 60px rgba(43,179,187,0.12)',
            padding: 'clamp(24px, 5vw, 40px)',
            paddingTop: 'clamp(24px, 5vw, 40px)',
            position: 'relative',
          }}
        >
          {/* Close Button */}
          <motion.button
            onClick={handleClose}
            className="absolute top-4 right-4 z-50 w-8 h-8 rounded-full flex items-center justify-center transition-colors"
            style={{ background: 'rgba(255,255,255,0.07)', color: 'rgba(255,255,255,0.5)' }}
            onMouseEnter={e => e.currentTarget.style.background = 'rgba(255,255,255,0.13)'}
            onMouseLeave={e => e.currentTarget.style.background = 'rgba(255,255,255,0.07)'}
            whileHover={{ scale: 1.1 }}
            whileTap={{ scale: 0.9 }}
          >
            <svg width="12" height="12" viewBox="0 0 12 12" fill="currentColor">
              <path d="M1 1l10 10M11 1L1 11" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"/>
            </svg>
          </motion.button>

          {/* Title and Label — fades between states */}
          <div className="relative mb-2 text-center overflow-hidden">
            <AnimatePresence mode="wait">
              {demoStep === 'NAME' ? (
                <motion.div key="name-title"
                  initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                  transition={{ duration: 0.15 }}
                  className="absolute inset-0"
                >
                  <p className="text-sm font-semibold tracking-wide mb-1" style={{ color: TEAL, letterSpacing: '0.02em' }}>
                    This is your frequency.
                  </p>
                  <p className="text-xs font-normal" style={{ color: 'rgba(255,255,255,0.4)' }}>
                    What's your first name?
                  </p>
                </motion.div>
              ) : demoStep === 'GENERATING' ? (
                <motion.p key="gen-label"
                  initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                  transition={{ duration: 0.15 }}
                  className="absolute inset-0 text-xs font-bold tracking-widest uppercase"
                  style={{ color: ORANGE }}
                >
                  Generating your demo Byte…
                </motion.p>
              ) : (
                <motion.p key="play-label"
                  initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                  transition={{ duration: 0.15 }}
                  className="absolute inset-0 text-sm font-semibold tracking-wide"
                  style={{ color: TEAL, letterSpacing: '0.02em' }}
                >
                  This is your frequency.
                </motion.p>
              )}
            </AnimatePresence>
          </div>
          
          {/* Error message display */}
          {demoError && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.2 }}
              className="mb-4 p-3 rounded-lg text-sm text-center"
              style={{ background: 'rgba(239, 68, 68, 0.15)', color: '#EF4444', border: '1px solid rgba(239, 68, 68, 0.3)' }}
            >
              {demoError}
            </motion.div>
          )}
          
          <div className="h-6 mb-6" />

          {/* Input or Play Button — conditional based on demoStep */}
          <AnimatePresence mode="wait">
            {demoStep === 'NAME' ? (
              <motion.div
                key="name-input"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.3 }}
                className="mb-7 space-y-4"
              >
                <input
                  type="text"
                  placeholder="Enter your first name"
                  value={demoName}
                  onChange={(e) => setDemoName(e.target.value)}
                  onKeyDown={(e) => {
                    const trimmed = demoName.trim();
                    if (e.key === 'Enter' && trimmed.length >= 1 && trimmed.length <= 40) {
                      generateLandingDemoAudio();
                    }
                  }}
                  autoFocus
                  className="w-full px-4 py-3 rounded-xl bg-white/10 border border-white/20 text-white placeholder-white/40 focus:outline-none focus:border-white/40 text-center font-medium transition-colors"
                />
                <button
                  onClick={() => {
                    const trimmed = demoName.trim();
                    if (trimmed.length >= 1 && trimmed.length <= 40) {
                      generateLandingDemoAudio();
                    }
                  }}
                  disabled={demoName.trim().length < 1 || demoName.trim().length > 40}
                  className="w-full py-3 rounded-xl font-semibold text-sm transition-all"
                  style={{
                    background: demoName.trim().length >= 1 && demoName.trim().length <= 40 ? `linear-gradient(135deg, ${TEAL}, ${ORANGE})` : 'rgba(255,255,255,0.1)',
                    color: 'white',
                    opacity: demoName.trim().length >= 1 && demoName.trim().length <= 40 ? 1 : 0.5,
                    cursor: demoName.trim().length >= 1 && demoName.trim().length <= 40 ? 'pointer' : 'not-allowed',
                  }}
                >
                  Enter the Wave
                </button>
              </motion.div>
            ) : (
              <motion.div
                key="play-button"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.3 }}
                className="flex items-center justify-center mb-7"
              >
                <motion.div
                  onClick={() => {
                    if (demoStep === 'PLAYING' && demoAudioUrl) {
                      audioRef.current?.pause();
                      setIsPlaying(false);
                    } else if (demoStep === 'PLAYING') {
                      audioRef.current?.play();
                      setIsPlaying(true);
                    }
                  }}
                  whileHover={demoStep !== 'GENERATING' ? { scale: 1.08 } : {}}
                  whileTap={demoStep !== 'GENERATING' ? { scale: 0.96 } : {}}
                  className="w-20 h-20 rounded-full flex items-center justify-center"
                  style={{
                    background: `linear-gradient(135deg, ${TEAL}, ${ORANGE})`,
                    boxShadow: `0 0 50px rgba(249,115,22,0.4)`,
                    cursor: demoStep === 'GENERATING' ? 'not-allowed' : 'pointer',
                    opacity: demoStep === 'GENERATING' ? 0.6 : 1,
                    pointerEvents: demoStep === 'GENERATING' ? 'none' : 'auto',
                  }}
                >
                  {/* Glow pulse during playback */}
                  {isPlaying && (
                    <motion.div
                      className="absolute w-20 h-20 rounded-full"
                      style={{ border: `2px solid ${ORANGE}` }}
                      animate={{ scale: [1, 1.3], opacity: [1, 0] }}
                      transition={{ duration: 1.2, repeat: Infinity, ease: 'easeOut' }}
                    />
                  )}
                
                  <AnimatePresence mode="wait">
                    {demoStep === 'GENERATING' ? (
                      <motion.svg key="spin" width="22" height="22" viewBox="0 0 22 22" fill="none"
                        initial={{ opacity: 0, rotate: 0 }} animate={{ opacity: 1, rotate: 360 }} exit={{ opacity: 0 }}
                        transition={{ opacity: { duration: 0.15 }, rotate: { duration: 1, repeat: Infinity, ease: 'linear' } }}
                      >
                        <circle cx="11" cy="11" r="8" stroke="rgba(255,255,255,0.25)" strokeWidth="2.5" />
                        <path d="M11 3a8 8 0 0 1 8 8" stroke="white" strokeWidth="2.5" strokeLinecap="round" />
                      </motion.svg>
                    ) : isPlaying ? (
                      <motion.svg key="pause" width="26" height="26" viewBox="0 0 26 26" fill="white"
                        initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                        transition={{ duration: 0.15 }}
                      >
                        <rect x="5" y="4" width="5" height="18" rx="2" />
                        <rect x="16" y="4" width="5" height="18" rx="2" />
                      </motion.svg>
                    ) : (
                      <motion.svg key="play" width="26" height="26" viewBox="0 0 26 26" fill="white"
                        initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                        transition={{ duration: 0.15 }}
                      >
                        <polygon points="7,3 21,13 7,23" />
                      </motion.svg>
                    )}
                  </AnimatePresence>
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Success Info — show when audio generated successfully */}
          <AnimatePresence>
            {demoAudioUrl && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                transition={{ duration: 0.3 }}
                className="bg-green-50 border border-green-200 rounded-lg p-4 mb-4 space-y-2"
              >
                <p className="text-sm font-semibold text-green-900">Generation Successful</p>
                <div className="text-xs text-green-700 space-y-1">
                  <p>Voice: Archid (Male)</p>
                  <p>Encoding: MP3</p>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Waveform — only show in generating or playback phases */}
          <AnimatePresence>
            {demoStep !== 'NAME' && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                transition={{ duration: 0.3 }}
              >
                <motion.div
                  initial={{ width: 120 }}
                  animate={{ width: '100%' }}
                  transition={{ duration: 0.2, ease: 'easeInOut' }}
                  style={{ overflow: 'hidden', marginBottom: 24, willChange: 'width', transform: 'translateZ(0)', position: 'relative' }}
                >
            {/* Shimmer overlay — only during generating */}
            <AnimatePresence>
              {demoStep === 'GENERATING' && (
                <motion.div
                  key="shimmer"
                  initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                  transition={{ duration: 0.15 }}
                  style={{
                    position: 'absolute', inset: 0, zIndex: 2, pointerEvents: 'none',
                    borderRadius: 8, overflow: 'hidden',
                  }}
                >
                  <motion.div
                    style={{
                      position: 'absolute', top: 0, bottom: 0, width: '40%',
                      background: `linear-gradient(90deg, transparent 0%, rgba(249,115,22,0.18) 40%, rgba(43,179,187,0.18) 60%, transparent 100%)`,
                      willChange: 'transform', transform: 'translateZ(0)',
                    }}
                    animate={{ x: ['-40%', '280%'] }}
                    transition={{ duration: 1.1, repeat: Infinity, ease: 'linear' }}
                  />
                </motion.div>
              )}
            </AnimatePresence>

            <motion.div
              animate={{ boxShadow: [`0 0 18px rgba(249,115,22,0.25)`, `0 0 28px rgba(43,179,187,0.3)`, `0 0 18px rgba(249,115,22,0.25)`] }}
              transition={{ duration: 2.4, repeat: Infinity, ease: 'easeInOut' }}
              style={{ borderRadius: 8, padding: '8px 0', willChange: 'box-shadow', transform: 'translateZ(0)' }}
            >
              <div className="flex items-center justify-center gap-[2.5px] h-12">
                {barHeights.map((h, i) => {
                  const isActive = i > 15 && i < 38;
                  const distFromCentre = Math.abs(i - (BARS / 2));
                  const riseDelay = demoStep === 'GENERATING' ? (distFromCentre / (BARS / 2)) * 1.2 : 0;

                  // Sync to audio playback: scale height based on currentTime
                  const playbackProgress = isPlaying && audioRef.current.duration
                    ? currentTime / audioRef.current.duration
                    : 0;
                  const syncedHeight = demoStep === 'PLAYING' && isPlaying
                    ? h * (0.3 + Math.sin(playbackProgress * Math.PI * 2 + i * 0.1) * 0.35)
                    : h * 0.5;

                  return (
                    <motion.div key={i} className="rounded-full"
                      style={{
                        width: 2.5,
                        background: isActive ? (i % 2 === 0 ? ORANGE : TEAL) : 'rgba(255,255,255,0.1)',
                        willChange: 'height',
                        transform: 'translateZ(0)',
                      }}
                      animate={demoStep === 'GENERATING'
                        ? { height: [2, h * 0.9, h * 0.55] }
                        : demoStep === 'PLAYING'
                        ? { height: syncedHeight }
                        : { height: [h * 0.5, h, h * 0.65] }
                      }
                      transition={demoStep === 'GENERATING'
                        ? { duration: 1.3, delay: riseDelay, ease: [0.22, 1, 0.36, 1] }
                        : demoStep === 'PLAYING'
                        ? { duration: 0.05, type: 'tween' }
                        : { duration: 1.6 + (i % 3) * 0.25, repeat: Infinity, delay: i * 0.035, ease: 'easeInOut' }
                      }
                    />
                  );
                })}
              </div>
                </motion.div>
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Progress bar — only show in generating or playback phases */}
          <AnimatePresence>
            {demoStep !== 'NAME' && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.3 }}
              >
                <div className="w-full h-1 rounded-full mb-4" style={{ background: 'rgba(255,255,255,0.08)' }}>
                  <motion.div
                    className="h-1 rounded-full"
                    style={{ background: `linear-gradient(90deg, ${TEAL}, ${ORANGE})` }}
                    initial={{ width: '0%' }}
                    animate={{ width: demoStep === 'GENERATING' ? '0%' : '38%' }}
                    transition={{ duration: 0.8, ease: 'easeOut', delay: demoStep === 'GENERATING' ? 0 : 0.2 }}
                  />
                </div>

                <div className="flex items-center justify-between text-xs" style={{ color: 'rgba(255,255,255,0.25)' }}>
                  <span>0:14</span>
                  <span>Live · SoundByte</span>
                  <span>∞</span>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* CTA — shows after audio ends */}
          <div style={{ minHeight: '104px' }} className="relative">
            <AnimatePresence mode="wait">
              {demoStep === 'DONE' && (
                <motion.div
                  key="done-cta"
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 20 }}
                  transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
                  className="mt-6 pt-5 space-y-3"
                  style={{ borderTop: '1px solid rgba(255,255,255,0.06)' }}
                >
                  <motion.a
                    href={createPageUrl('Home')}
                    whileHover={{ scale: 1.02 }}
                    whileTap={{ scale: 0.98 }}
                    className="block w-full text-center py-3.5 rounded-2xl font-semibold text-sm transition-all"
                    style={{ background: `linear-gradient(135deg, ${TEAL}, ${ORANGE})`, color: 'white', display: 'block' }}
                  >
                    Open SoundByte →
                  </motion.a>
                  <motion.button
                    onClick={() => playLandingDemoAudio(demoAudioUrl)}
                    whileHover={{ opacity: 0.85 }}
                    className="w-full text-center py-3 rounded-2xl font-medium text-sm transition-all"
                    style={{ background: 'transparent', color: TEAL, border: `1px solid ${TEAL}` }}
                  >
                    Replay demo
                  </motion.button>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}

export default function Landing() {
  const [scrolled, setScrolled] = useState(false);
  const [demoModalOpen, setDemoModalOpen] = useState(false);
  const [demoStep, setDemoStep] = useState('NAME'); // "NAME" | "GENERATING" | "PLAYING" | "DONE"
  const [demoName, setDemoName] = useState('');
  const [demoScript, setDemoScript] = useState('');
  const [demoAudioUrl, setDemoAudioUrl] = useState('');
  const [demoError, setDemoError] = useState('');

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 40);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const startLandingDemo = async () => {
    setDemoModalOpen(true);
    setDemoError('');

    try {
      const user = await base44.auth.me();
      console.log('🎭 Demo started - Auth status:', user ? `logged in as ${user.email}` : 'not authenticated');
      
      if (user?.email && user?.full_name) {
        const firstName = user.full_name.split(' ')[0];
        setDemoName(firstName);
        setDemoStep('GENERATING');
        console.log('🎭 Demo demoStep set to: GENERATING (auto for known user)');
      } else {
        setDemoStep('NAME');
        console.log('🎭 Demo demoStep set to: NAME (need user input)');
      }
    } catch (e) {
      // User not authenticated
      setDemoStep('NAME');
      console.log('🎭 Demo demoStep set to: NAME (auth check failed)');
    }
  };

  const handleDemoClose = () => {
    setDemoModalOpen(false);
  };

  return (
    <div style={{ background: BG, minHeight: '100vh', color: 'white', fontFamily: "'Inter', -apple-system, sans-serif" }}>
      {demoModalOpen && (
        <DemoCard
          onClose={handleDemoClose}
          demoStep={demoStep}
          setDemoStep={setDemoStep}
          demoName={demoName}
          setDemoName={setDemoName}
          demoScript={demoScript}
          setDemoScript={setDemoScript}
          demoAudioUrl={demoAudioUrl}
          setDemoAudioUrl={setDemoAudioUrl}
          demoError={demoError}
          setDemoError={setDemoError}
        />
      )}
      <GrainOverlay />

      {/* ── NAVBAR ─────────────────────────────────────────────────────────── */}
      <motion.nav
        className="fixed top-0 left-0 right-0 z-50 flex items-center justify-between"
        animate={{
          paddingLeft: scrolled ? 28 : 32,
          paddingRight: scrolled ? 28 : 32,
          paddingTop: scrolled ? 12 : 20,
          paddingBottom: scrolled ? 12 : 20,
        }}
        transition={{ duration: 0.3 }}
        style={{
          background: scrolled ? 'rgba(8,12,15,0.95)' : 'rgba(11,15,18,0.6)',
          backdropFilter: 'blur(24px)',
          WebkitBackdropFilter: 'blur(24px)',
          borderBottom: `1px solid ${scrolled ? 'rgba(255,255,255,0.08)' : 'rgba(255,255,255,0.04)'}`,
        }}
      >
        <div className="flex items-center">
          <img
            src="https://qtrypzzcjebvfcihiynt.supabase.co/storage/v1/object/public/base44-prod/public/6944a92d422afde15723b895/c2efa58e2_ChatGPTImageFeb20202604_20_50AM.png"
            alt="SoundByte"
            style={{ height: 108, width: 'auto', objectFit: 'contain' }}
          />
        </div>
        <div className="flex items-center gap-5">
          <a href={createPageUrl('Explore')} className="text-sm hidden md:block transition-colors hover:text-white" style={{ color: 'rgba(255,255,255,0.45)' }}>
            Explore
          </a>
          <a
            href={createPageUrl('Home')}
            className="text-sm font-semibold px-5 py-2.5 rounded-full transition-all hover:scale-105 hover:brightness-110"
            style={{ background: ORANGE, color: 'white', boxShadow: `0 0 20px rgba(249,115,22,0.3)` }}
          >
            Get Started
          </a>
        </div>
      </motion.nav>

      {/* ── HERO ───────────────────────────────────────────────────────────── */}
      <section className="relative min-h-screen flex flex-col items-center justify-center px-6 pt-32 pb-32">
        {/* Background layers — z-index 0, overflow clipped independently */}
        <div className="absolute inset-0 overflow-hidden" style={{ zIndex: 0 }}>
          <BgWaveformLayer count={55} opacity={0.06} color={TEAL} yOffset={60} speed={3.5} />
          <BgWaveformLayer count={40} opacity={0.04} color={ORANGE} yOffset={-40} speed={4.5} />
          <motion.div
            className="absolute pointer-events-none"
            style={{ width: 800, height: 800, top: '-10%', left: '50%', x: '-50%', background: 'radial-gradient(circle, rgba(43,179,187,0.09) 0%, transparent 65%)', filter: 'blur(80px)' }}
            animate={{ y: [0, -20, 0], scale: [1, 1.05, 1] }}
            transition={{ duration: 8, repeat: Infinity, ease: 'easeInOut' }}
          />
          <motion.div
            className="absolute pointer-events-none"
            style={{ width: 500, height: 500, bottom: '5%', right: '-10%', background: 'radial-gradient(circle, rgba(249,115,22,0.07) 0%, transparent 65%)', filter: 'blur(60px)' }}
            animate={{ y: [0, 20, 0], scale: [1.05, 1, 1.05] }}
            transition={{ duration: 10, repeat: Infinity, ease: 'easeInOut', delay: 2 }}
          />
          <OrangeAudioLine />
        </div>

        {/* HERO CONTENT – offset left */}
        <div className="relative w-full max-w-6xl mx-auto grid md:grid-cols-[1fr_auto] gap-12 items-center" style={{ zIndex: 10 }}>
          <div>
            {/* Big logo */}
            <motion.div
              initial={{ opacity: 0, y: 30 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 1, ease: [0.22, 1, 0.36, 1] }}
              className="mb-10"
            >
              <HeroLogo />
            </motion.div>

            <motion.h1
              initial={{ opacity: 0, y: 44 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.95, delay: 0.25 }}
              className="font-black tracking-tight mb-6"
              style={{ fontSize: 'clamp(2.6rem, 7vw, 5.5rem)', letterSpacing: '-0.04em', lineHeight: 1.12 }}
            >
              Your Voice.<br />
              Your Wave.<br />
              <span style={{
                background: `linear-gradient(90deg, ${TEAL} 0%, ${ORANGE} 100%)`,
                WebkitBackgroundClip: 'text',
                WebkitTextFillColor: 'transparent',
                backgroundClip: 'text',
              }}>
                Your SoundByte.
              </span>
            </motion.h1>

            <motion.p
              initial={{ opacity: 0, y: 28 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.9, delay: 0.42 }}
              className="text-lg md:text-xl leading-relaxed mb-10"
              style={{ color: 'rgba(255,255,255,0.5)', maxWidth: '480px' }}
            >
              Create a podcast in under 30 seconds.<br />
              Or tune in to the world's smartest daily audio digest.
            </motion.p>

            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.9, delay: 0.58 }}
              className="flex flex-wrap gap-4"
            >
              <a
                href={createPageUrl('Home')}
                className="px-8 py-4 rounded-full font-bold text-base transition-all hover:scale-105 hover:brightness-110"
                style={{
                  background: `linear-gradient(135deg, ${TEAL} 0%, ${ORANGE} 100%)`,
                  color: 'white',
                  boxShadow: `0 0 40px rgba(249,115,22,0.3)`,
                }}
              >
                Create Your SoundByte
              </a>
              <a
                href={createPageUrl('Explore')}
                className="px-8 py-4 rounded-full font-bold text-base transition-all group"
                style={{ background: 'rgba(255,255,255,0.05)', color: 'white', border: '1px solid rgba(255,255,255,0.1)' }}
              >
                <span className="group-hover:text-[#2BB3BB] transition-colors">Listen Now</span>
              </a>
            </motion.div>
          </div>
        </div>

        {/* Scroll indicator */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 1.8 }}
          className="absolute bottom-10 left-1/2 -translate-x-1/2 flex flex-col items-center gap-1"
        >
          <span className="text-xs tracking-widest uppercase" style={{ color: ORANGE, opacity: 0.5 }}>scroll</span>
          <motion.div
            animate={{ y: [0, 8, 0] }}
            transition={{ duration: 1.8, repeat: Infinity, ease: 'easeInOut' }}
          >
            <svg width="18" height="18" viewBox="0 0 18 18" fill={ORANGE} opacity="0.5">
              <path d="M9 11l-4.5-4.5 1.06-1.06L9 8.88l3.44-3.44L13.5 6.5z" />
            </svg>
          </motion.div>
        </motion.div>
      </section>

      {/* ── SECTION 2 – HOW IT FEELS ───────────────────────────────────────── */}
      <section className="py-32 px-6 relative overflow-hidden">
        {/* orange divider */}
        <div className="w-full h-px mb-20" style={{ background: `linear-gradient(90deg, transparent, ${ORANGE}40, transparent)` }} />
        <div className="max-w-4xl mx-auto text-center">
          <FadeIn>
            <p className="text-xs font-bold tracking-widest uppercase mb-6" style={{ color: ORANGE }}>
              The new rhythm
            </p>
            <h2 className="font-black mb-12" style={{ fontSize: 'clamp(2.2rem, 5vw, 4rem)', letterSpacing: '-0.03em', lineHeight: 1.1 }}>
              Built for the way we<br />consume today.
            </h2>
          </FadeIn>
          <FadeIn delay={0.2}>
            <p className="text-2xl md:text-3xl font-light leading-relaxed mb-8" style={{ color: 'rgba(255,255,255,0.5)', lineHeight: 1.9 }}>
              We don't scroll anymore.<br />
              We <span style={{ color: 'white', fontWeight: 600 }}>listen</span>.<br />
              We <span style={{ color: 'white', fontWeight: 600 }}>absorb</span>.<br />
              We <span style={{ background: `linear-gradient(90deg, ${TEAL}, ${ORANGE})`, WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent', backgroundClip: 'text', fontWeight: 700 }}>move</span>.
            </p>
          </FadeIn>
          <FadeIn delay={0.35}>
            <p className="text-lg mx-auto" style={{ color: 'rgba(255,255,255,0.35)', maxWidth: '540px', lineHeight: 1.75 }}>
              SoundByte transforms information into beautiful, bite-sized audio experiences — ready when you are.
            </p>
          </FadeIn>
        </div>
      </section>

      {/* ── CAROUSEL SECTION ────────────────────────────────────────────────── */}
      <section className="py-24 overflow-hidden" style={{ background: 'rgba(255,255,255,0.015)' }}>
        <FadeIn className="px-6 text-center mb-12">
          <p className="text-xs font-bold tracking-widest uppercase mb-4" style={{ color: TEAL }}>Now Playing</p>
          <h2 className="font-black" style={{ fontSize: 'clamp(1.8rem, 4vw, 3rem)', letterSpacing: '-0.03em' }}>
            Or just press play.
          </h2>
          <p className="mt-4 text-base" style={{ color: 'rgba(255,255,255,0.35)' }}>
            No fluff. No noise. <span style={{ color: 'rgba(255,255,255,0.7)' }}>Just the signal.</span>
          </p>
        </FadeIn>
        <LiveCarousel />
        <style>{`.carousel-hide::-webkit-scrollbar { display: none; }`}</style>
      </section>

      {/* ── SECTION 3 – CREATE YOUR WAVE ────────────────────────────────────── */}
      <section className="py-32 px-6 relative overflow-hidden">
        <div className="w-full h-px mb-20" style={{ background: `linear-gradient(90deg, transparent, ${TEAL}40, transparent)` }} />
        <div className="max-w-6xl mx-auto grid md:grid-cols-2 gap-16 items-center">
          <div>
            <FadeIn>
              <p className="text-xs font-bold tracking-widest uppercase mb-5" style={{ color: ORANGE }}>Create</p>
              <h2 className="font-black mb-6" style={{ fontSize: 'clamp(2rem, 4vw, 3.2rem)', letterSpacing: '-0.03em', lineHeight: 1.15 }}>
                Start your own channel.<br />
                Drop your perspective.<br />
                <span style={{ color: TEAL }}>Share your frequency.</span>
              </h2>
            </FadeIn>
            <FadeIn delay={0.2}>
              <p className="text-lg leading-relaxed mb-10" style={{ color: 'rgba(255,255,255,0.4)', lineHeight: 1.8 }}>
                Whether it's sports, culture, finance, comedy, or your own unique take — your wave belongs here.
              </p>
              <a
                href={createPageUrl('Home')}
                className="inline-flex items-center gap-3 px-7 py-3.5 rounded-full font-semibold text-sm transition-all hover:scale-105"
                style={{ background: `linear-gradient(135deg, ${TEAL}22, ${ORANGE}22)`, color: 'white', border: `1px solid rgba(249,115,22,0.3)` }}
              >
                Start Creating
                <svg width="14" height="14" viewBox="0 0 14 14" fill="currentColor" style={{ color: ORANGE }}>
                  <path d="M7 1l6 6-6 6-1.2-1.2L9.6 8H1V6h8.6L5.8 2.2z" />
                </svg>
              </a>
            </FadeIn>
          </div>

          <FadeIn delay={0.25} className="relative">
            <div className="relative rounded-3xl p-7 overflow-hidden"
              style={{ background: 'rgba(255,255,255,0.025)', border: '1px solid rgba(255,255,255,0.06)' }}>
              <div className="absolute -top-16 -right-16 w-56 h-56 rounded-full pointer-events-none"
                style={{ background: `radial-gradient(circle, rgba(43,179,187,0.2) 0%, transparent 70%)`, filter: 'blur(40px)' }} />
              <div className="absolute -bottom-10 -left-10 w-40 h-40 rounded-full pointer-events-none"
                style={{ background: `radial-gradient(circle, rgba(249,115,22,0.15) 0%, transparent 70%)`, filter: 'blur(30px)' }} />
              <div className="flex items-center justify-center mb-8 mt-2">
                <motion.div
                  whileHover={!demoModalOpen ? { scale: 1.1 } : {}}
                  onClick={startLandingDemo}
                  className="w-20 h-20 rounded-full flex items-center justify-center"
                  style={{ 
                    background: `linear-gradient(135deg, ${TEAL}, ${ORANGE})`, 
                    boxShadow: `0 0 50px rgba(249,115,22,0.35)`,
                    cursor: demoModalOpen ? 'not-allowed' : 'pointer',
                    opacity: demoModalOpen ? 0.6 : 1,
                    pointerEvents: demoModalOpen ? 'none' : 'auto',
                    transition: 'all 0.2s ease-out',
                  }}
                >
                  <svg width="26" height="26" viewBox="0 0 26 26" fill="white">
                    <polygon points="7,3 21,13 7,23" />
                  </svg>
                </motion.div>
              </div>
              <div className="flex items-center justify-center gap-[2.5px] mb-5 h-10">
                {Array.from({ length: 52 }).map((_, i) => {
                  const h = 4 + Math.abs(Math.sin(i * 0.38 + 1)) * 32;
                  const isActive = i > 20 && i < 32;
                  return (
                    <motion.div key={i} className="rounded-full"
                      style={{ width: 2.5, background: isActive ? (i % 2 === 0 ? ORANGE : TEAL) : 'rgba(255,255,255,0.12)' }}
                      animate={{ height: [h * 0.5, h, h * 0.65] }}
                      transition={{ duration: 1.6 + (i % 3) * 0.25, repeat: Infinity, delay: i * 0.035, ease: 'easeInOut' }}
                    />
                  );
                })}
              </div>
              <div className="text-center">
                <p className="text-white font-semibold text-sm">Your Channel Name</p>
                <p className="text-xs mt-1" style={{ color: 'rgba(255,255,255,0.25)' }}>Live on SoundByte.cloud</p>
              </div>
            </div>
          </FadeIn>
        </div>
      </section>

      {/* ── SIGNAL RISING ──────────────────────────────────────────────────── */}
      <SignalRising />

      {/* ── FINAL CTA ──────────────────────────────────────────────────────── */}
      <section className="py-44 px-6 relative overflow-hidden text-center">
        <motion.div className="absolute inset-0 flex items-center justify-center pointer-events-none">
          <div style={{ width: 800, height: 400, background: `radial-gradient(ellipse, rgba(249,115,22,0.12) 0%, rgba(43,179,187,0.08) 50%, transparent 70%)`, filter: 'blur(80px)' }} />
        </motion.div>
        <div className="relative z-10 max-w-2xl mx-auto">
          <FadeIn>
            <h2 className="font-black mb-8" style={{ fontSize: 'clamp(2.8rem, 7vw, 5rem)', letterSpacing: '-0.04em', lineHeight: 1.05 }}>
              Ready to press<br />
              <span style={{ color: ORANGE }}>record?</span>
            </h2>
          </FadeIn>
          <FadeIn delay={0.2}>
            <a
              href={createPageUrl('Home')}
              className="inline-block px-12 py-5 rounded-full font-black text-xl transition-all hover:scale-105 hover:brightness-110 mb-5"
              style={{
                background: `linear-gradient(135deg, ${TEAL} 0%, ${ORANGE} 100%)`,
                color: 'white',
                boxShadow: `0 0 80px rgba(249,115,22,0.35)`,
                letterSpacing: '-0.01em',
              }}
            >
              Launch Your Channel
            </a>
            <p className="text-sm mt-5" style={{ color: 'rgba(255,255,255,0.2)' }}>
              Your SoundByte starts now.
            </p>
          </FadeIn>
        </div>
      </section>

      {/* ── FOOTER ─────────────────────────────────────────────────────────── */}
      <footer className="py-8 px-8" style={{ borderTop: '1px solid rgba(255,255,255,0.05)' }}>
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4">
          <span className="font-semibold text-sm" style={{ color: 'rgba(255,255,255,0.25)' }}>
            © 2026 SoundByte.cloud
          </span>
          <div className="flex items-center gap-6">
            <a
              href="/Privacy"
              className="text-sm transition-colors"
              style={{ color: 'rgba(255,255,255,0.3)', textDecoration: 'none' }}
              onMouseEnter={e => e.target.style.color = TEAL}
              onMouseLeave={e => e.target.style.color = 'rgba(255,255,255,0.3)'}
            >
              Privacy
            </a>
            <span style={{ color: 'rgba(255,255,255,0.1)' }}>|</span>
            <a
              href="/Terms"
              className="text-sm transition-colors"
              style={{ color: 'rgba(255,255,255,0.3)', textDecoration: 'none' }}
              onMouseEnter={e => e.target.style.color = ORANGE}
              onMouseLeave={e => e.target.style.color = 'rgba(255,255,255,0.3)'}
            >
              Terms
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}