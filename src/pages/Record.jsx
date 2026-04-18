import React, { useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { X, Mic, Square, Play, Pause, RotateCcw, Send, Loader2 } from 'lucide-react';
import { createPageUrl } from '../utils';
import { motion, AnimatePresence } from 'framer-motion';
import { base44 } from '@/api/base44Client';
import { useQuery } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';

const MAX_DURATION = 90; // 90 seconds max
const MIN_DURATION = 2000; // 2000ms min
const MIN_TAP_INTERVAL = 400; // Prevent double-tap within 400ms

export default function Record() {
  const navigate = useNavigate();
  const [recordingState, setRecordingState] = useState('idle'); // idle, recording, reviewing, saving
  const [recordingTime, setRecordingTime] = useState(0);
  const [actualDuration, setActualDuration] = useState(0);
  const [audioBlob, setAudioBlob] = useState(null);
  const [audioUrl, setAudioUrl] = useState(null);
  const [isPlayingPreview, setIsPlayingPreview] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  
  const mediaRecorderRef = useRef(null);
  const chunksRef = useRef([]);
  const timerRef = useRef(null);
  const streamRef = useRef(null);
  const previewAudioRef = useRef(new Audio());
  const startTimeRef = useRef(null);
  const lastTapTimeRef = useRef(0);
  const recordedBytesRef = useRef(0);

  const { data: user } = useQuery({
    queryKey: ['currentUser'],
    queryFn: () => base44.auth.me(),
  });

  useEffect(() => {
    const audio = previewAudioRef.current;
    audio.onended = () => setIsPlayingPreview(false);
    
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
      if (streamRef.current) {
        streamRef.current.getTracks().forEach(track => track.stop());
      }
      audio.pause();
      audio.src = '';
    };
  }, []);

  const getSupportedMimeType = () => {
    const types = [
      'audio/webm;codecs=opus',
      'audio/webm',
      'audio/ogg;codecs=opus',
      'audio/mp4'
    ];
    
    for (const type of types) {
      if (MediaRecorder.isTypeSupported(type)) {
        return type;
      }
    }
    return null;
  };

  const startRecording = async () => {
    const now = performance.now();
    if (now - lastTapTimeRef.current < MIN_TAP_INTERVAL) {
      return; // Prevent double-tap
    }
    lastTapTimeRef.current = now;

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ 
        audio: { 
          echoCancellation: true, 
          noiseSuppression: true, 
          autoGainControl: true 
        } 
      });
      streamRef.current = stream;
      
      const mimeType = getSupportedMimeType();
      const options = mimeType ? { mimeType } : {};
      const mediaRecorder = new MediaRecorder(stream, options);
      mediaRecorderRef.current = mediaRecorder;
      chunksRef.current = [];
      recordedBytesRef.current = 0;
      startTimeRef.current = performance.now();

      mediaRecorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) {
          chunksRef.current.push(e.data);
          recordedBytesRef.current += e.data.size;
        }
      };

      mediaRecorder.onstop = () => {
        const stopTime = performance.now();
        const durationMs = stopTime - startTimeRef.current;
        const mimeType = mediaRecorder.mimeType || 'audio/webm';
        const blob = new Blob(chunksRef.current, { type: mimeType });
        
        // Stop stream
        stream.getTracks().forEach(track => track.stop());
        
        // Validate recording
        if (durationMs < MIN_DURATION) {
          setErrorMessage(`Recording must be at least 2 seconds—try again. (Got ${Math.round(durationMs / 1000)}s)`);
          setRecordingState('idle');
          setRecordingTime(0);
          setTimeout(() => setErrorMessage(''), 4000);
          return;
        }
        
        if (recordedBytesRef.current < 1000 || blob.size < 1000) {
          setErrorMessage('No audio captured—check your microphone and try again.');
          setRecordingState('idle');
          setRecordingTime(0);
          setTimeout(() => setErrorMessage(''), 4000);
          return;
        }
        
        // Valid recording - create object URL and go to review
        const url = URL.createObjectURL(blob);
        setAudioBlob(blob);
        setAudioUrl(url);
        setActualDuration(Math.round(durationMs / 1000));
        setRecordingState('reviewing');
      };

      mediaRecorder.start(250); // timeslice for consistent dataavailable
      setRecordingState('recording');
      setRecordingTime(0);
      setErrorMessage('');

      timerRef.current = setInterval(() => {
        setRecordingTime(prev => {
          const newTime = prev + 1;
          if (newTime >= MAX_DURATION) {
            setTimeout(() => stopRecording(), 0);
            return MAX_DURATION;
          }
          return newTime;
        });
      }, 1000);

    } catch (err) {
      if (err.name === 'NotAllowedError') {
        setErrorMessage('Mic permission denied');
      } else {
        setErrorMessage('Could not access microphone—please check permissions.');
      }
      setTimeout(() => setErrorMessage(''), 4000);
    }
  };

  const stopRecording = () => {
    const now = performance.now();
    if (now - lastTapTimeRef.current < MIN_TAP_INTERVAL) {
      return; // Prevent immediate stop after start
    }
    
    if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
      mediaRecorderRef.current.stop();
      if (timerRef.current) {
        clearInterval(timerRef.current);
      }
    }
  };

  const togglePlayPreview = () => {
    const audio = previewAudioRef.current;
    if (isPlayingPreview) {
      audio.pause();
      setIsPlayingPreview(false);
    } else {
      audio.src = audioUrl;
      audio.play();
      setIsPlayingPreview(true);
    }
  };

  const handleReRecord = () => {
    previewAudioRef.current.pause();
    setIsPlayingPreview(false);
    
    // Cleanup old URL
    if (audioUrl) {
      URL.revokeObjectURL(audioUrl);
    }
    
    setRecordingState('idle');
    setRecordingTime(0);
    setActualDuration(0);
    setAudioBlob(null);
    setAudioUrl(null);
    setErrorMessage('');
  };

  const handleSaveRecording = async () => {
    setRecordingState('saving');
    
    try {
      // Upload audio file
      const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
      const extension = audioBlob.type.includes('webm') ? 'webm' : 'ogg';
      const filename = `soundbyte_recording_${timestamp}.${extension}`;
      
      const audioFile = new File([audioBlob], filename, { type: audioBlob.type });
      const uploadResponse = await base44.integrations.Core.UploadFile({
        file: audioFile
      });
      
      // Store recording data and navigate to caption/tags screen
      window.recordedAudioBlob = audioBlob;
      window.recordedAudioUrl = uploadResponse.file_url;
      window.recordedAudioDuration = actualDuration;
      sessionStorage.setItem('recordedAudioBlob', 'true');
      sessionStorage.setItem('recordedAudioDuration', actualDuration.toString());
      
      navigate(createPageUrl('ShareByte'));
    } catch (error) {
      setErrorMessage('Failed to save recording. Please try again.');
      setRecordingState('reviewing');
      setTimeout(() => setErrorMessage(''), 4000);
    }
  };

  const handleClose = () => {
    if (recordingState === 'recording') {
      if (confirm('Stop recording and discard?')) {
        if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
          mediaRecorderRef.current.stop();
        }
        if (streamRef.current) {
          streamRef.current.getTracks().forEach(track => track.stop());
        }
        navigate(-1);
      }
    } else if (recordingState === 'reviewing') {
      if (confirm('Discard this recording?')) {
        if (audioUrl) {
          URL.revokeObjectURL(audioUrl);
        }
        navigate(-1);
      }
    } else {
      navigate(-1);
    }
  };

  const formatTime = (seconds) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  const getHintText = () => {
    if (recordingState === 'idle') return 'Tap to start recording';
    if (recordingState === 'recording') return 'Recording…';
    if (recordingState === 'reviewing') return 'Review your recording';
    if (recordingState === 'saving') return 'Saving…';
    return '';
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 bg-white z-50 flex flex-col"
    >
      {/* Header */}
      <div className="flex items-center justify-between px-4 h-14 border-b border-gray-100">
        <button onClick={handleClose} className="w-10 h-10 flex items-center justify-center text-gray-500">
          <X className="w-6 h-6" />
        </button>
        <h1 className="text-base font-medium text-gray-900">
          {recordingState === 'reviewing' ? 'Review' : recordingState === 'saving' ? 'Saving' : 'Record Byte'}
        </h1>
        <div className="w-10" />
      </div>

      {/* Content */}
      <div className="flex-1 flex flex-col items-center justify-center px-6">
        {/* Hint Text */}
        <motion.p
          key={getHintText()}
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          className="text-gray-500 text-center mb-12"
        >
          {getHintText()}
        </motion.p>

        {/* Timer */}
        <motion.div
          className="text-7xl font-light text-gray-900 mb-12 tabular-nums"
          animate={{
            scale: recordingState === 'recording' ? [1, 1.05, 1] : 1,
          }}
          transition={{
            duration: 1,
            repeat: recordingState === 'recording' ? Infinity : 0,
          }}
        >
          {formatTime(recordingTime)}
        </motion.div>

        {/* Max Duration Warning */}
        {recordingState === 'recording' && recordingTime >= MAX_DURATION - 10 && (
          <motion.p
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="text-orange-500 text-sm mb-4"
          >
            {MAX_DURATION - recordingTime}s remaining
          </motion.p>
        )}

        {/* Error Messages */}
        <AnimatePresence>
          {errorMessage && (
            <motion.div
              initial={{ opacity: 0, y: -20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              className="absolute top-20 left-4 right-4 bg-red-50 border border-red-200 rounded-lg p-3 text-center"
            >
              <p className="text-red-600 text-sm font-medium">
                {errorMessage}
              </p>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Waveform Animation */}
        {recordingState === 'recording' && (
          <motion.div 
            className="flex items-center gap-1.5 mb-12"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
          >
            {[...Array(7)].map((_, i) => (
              <motion.div
                key={i}
                className="w-1.5 bg-[#FF6B35] rounded-full"
                animate={{
                  height: [12, 32, 12],
                }}
                transition={{
                  duration: 0.6,
                  repeat: Infinity,
                  delay: i * 0.1,
                  ease: "easeInOut",
                }}
              />
            ))}
          </motion.div>
        )}

        {/* Main Action Button */}
        <AnimatePresence mode="wait">
          {recordingState === 'reviewing' ? (
            <div className="flex flex-col items-center gap-6">
              <motion.button
                key="preview"
                initial={{ scale: 0 }}
                animate={{ scale: 1 }}
                exit={{ scale: 0 }}
                whileTap={{ scale: 0.95 }}
                onClick={togglePlayPreview}
                className="w-28 h-28 rounded-full bg-gradient-to-br from-[#2BB3BB] to-[#229A9A] flex items-center justify-center shadow-2xl"
              >
                {isPlayingPreview ? (
                  <Pause className="w-12 h-12 text-white" fill="white" />
                ) : (
                  <Play className="w-12 h-12 text-white ml-2" fill="white" />
                )}
              </motion.button>
              
              {/* Audio player with scrubber */}
              <audio 
                ref={previewAudioRef}
                controls 
                src={audioUrl} 
                className="w-full max-w-sm"
                onPlay={() => setIsPlayingPreview(true)}
                onPause={() => setIsPlayingPreview(false)}
                onEnded={() => setIsPlayingPreview(false)}
              />
              
              <p className="text-gray-500 text-sm">Duration: {actualDuration}s</p>
            </div>
          ) : recordingState === 'saving' ? (
            <motion.div
              key="saving"
              initial={{ scale: 0 }}
              animate={{ scale: 1 }}
              className="w-28 h-28 rounded-full bg-gradient-to-br from-[#2BB3BB] to-[#229A9A] flex items-center justify-center shadow-2xl"
            >
              <Loader2 className="w-12 h-12 text-white animate-spin" />
            </motion.div>
          ) : (
            <motion.button
              key="record"
              whileTap={{ scale: 0.95 }}
              onClick={recordingState === 'recording' ? stopRecording : startRecording}
              disabled={recordingState === 'saving'}
              className={`w-28 h-28 rounded-full flex items-center justify-center shadow-2xl transition-all ${
                recordingState === 'recording' 
                  ? 'bg-red-500' 
                  : 'bg-[#FF6B35] hover:bg-[#E85A28]'
              }`}
              animate={{
                boxShadow: recordingState === 'recording' 
                  ? ['0 20px 60px rgba(239, 68, 68, 0.4)', '0 20px 60px rgba(239, 68, 68, 0.2)', '0 20px 60px rgba(239, 68, 68, 0.4)']
                  : '0 20px 60px rgba(255, 107, 53, 0.3)',
              }}
              transition={{
                boxShadow: {
                  duration: 2,
                  repeat: recordingState === 'recording' ? Infinity : 0,
                },
              }}
            >
              {recordingState === 'recording' ? (
                <Square className="w-12 h-12 text-white" />
              ) : (
                <Mic className="w-12 h-12 text-white" />
              )}
            </motion.button>
          )}
        </AnimatePresence>
      </div>

      {/* Bottom Actions (Review State) */}
      <AnimatePresence>
        {recordingState === 'reviewing' && (
          <motion.div
            initial={{ y: 100, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 100, opacity: 0 }}
            className="p-4 border-t border-gray-100 space-y-3"
          >
            <Button
              onClick={handleSaveRecording}
              className="w-full h-14 bg-[#FF6B35] hover:bg-[#E85A28] text-white text-lg font-semibold rounded-full"
            >
              <Send className="w-5 h-5 mr-2" />
              Save & Continue
            </Button>
            <Button
              onClick={handleReRecord}
              variant="outline"
              className="w-full h-12 rounded-full"
            >
              <RotateCcw className="w-4 h-4 mr-2" />
              Re-record
            </Button>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}