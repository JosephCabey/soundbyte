import React, { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Mic, Play, Pause, Check } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { base44 } from '@/api/base44Client';
import { toast } from 'sonner';

export default function AddAudioModal({ isOpen, onClose, onAdd, currentDuration }) {
  const [insertMode, setInsertMode] = useState('append');
  const [isRecording, setIsRecording] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [recordingTime, setRecordingTime] = useState(0);
  const [audioBlob, setAudioBlob] = useState(null);
  const [audioUrl, setAudioUrl] = useState(null);
  const [waveformBars, setWaveformBars] = useState(Array(24).fill(0));
  const [showPreview, setShowPreview] = useState(false);

  const mediaRecorderRef = useRef(null);
  const audioChunksRef = useRef([]);
  const timerRef = useRef(null);
  const analyserRef = useRef(null);
  const animationFrameRef = useRef(null);

  useEffect(() => {
    if (isRecording && !isPaused) {
      timerRef.current = setInterval(() => {
        setRecordingTime(prev => prev + 1);
      }, 1000);
    } else {
      clearInterval(timerRef.current);
    }
    return () => clearInterval(timerRef.current);
  }, [isRecording, isPaused]);

  useEffect(() => {
    if (isRecording && !isPaused && analyserRef.current) {
      const updateWaveform = () => {
        const dataArray = new Uint8Array(analyserRef.current.frequencyBinCount);
        analyserRef.current.getByteFrequencyData(dataArray);
        
        const bars = Array(24).fill(0).map((_, i) => {
          const index = Math.floor((i / 24) * dataArray.length);
          return dataArray[index] / 255;
        });
        
        setWaveformBars(bars);
        animationFrameRef.current = requestAnimationFrame(updateWaveform);
      };
      updateWaveform();
    } else {
      cancelAnimationFrame(animationFrameRef.current);
    }
    return () => cancelAnimationFrame(animationFrameRef.current);
  }, [isRecording, isPaused]);

  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      
      const audioContext = new AudioContext();
      const source = audioContext.createMediaStreamSource(stream);
      analyserRef.current = audioContext.createAnalyser();
      analyserRef.current.fftSize = 256;
      source.connect(analyserRef.current);

      let mimeType = 'audio/webm';
      if (MediaRecorder.isTypeSupported('audio/mp4')) {
        mimeType = 'audio/mp4';
      } else if (MediaRecorder.isTypeSupported('audio/webm;codecs=opus')) {
        mimeType = 'audio/webm;codecs=opus';
      }
      
      mediaRecorderRef.current = new MediaRecorder(stream, { mimeType });
      audioChunksRef.current = [];

      mediaRecorderRef.current.ondataavailable = (e) => {
        if (e.data.size > 0) {
          audioChunksRef.current.push(e.data);
        }
      };

      mediaRecorderRef.current.onstop = () => {
        const blob = new Blob(audioChunksRef.current, { type: mimeType });
        setAudioBlob(blob);
        setAudioUrl(URL.createObjectURL(blob));
        setShowPreview(true);
        stream.getTracks().forEach(track => track.stop());
      };

      mediaRecorderRef.current.start();
      setIsRecording(true);
      setRecordingTime(0);
    } catch (error) {
      toast.error('Microphone access denied');
    }
  };

  const pauseRecording = () => {
    if (mediaRecorderRef.current?.state === 'recording') {
      mediaRecorderRef.current.pause();
      setIsPaused(true);
    }
  };

  const resumeRecording = () => {
    if (mediaRecorderRef.current?.state === 'paused') {
      mediaRecorderRef.current.resume();
      setIsPaused(false);
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current?.state !== 'inactive') {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
      setIsPaused(false);
    }
  };

  const handleConfirm = async () => {
    if (!audioBlob) return;

    try {
      // Upload segment
      const file = new File([audioBlob], 'segment.webm', { type: audioBlob.type });
      const { file_url: tempFileUrl } = await base44.integrations.Core.UploadFile({ file });

      // Finalize audio - ensure it's in public storage
      const finalizeResult = await base44.functions.invoke('finalizeAudio', {
        audioUrl: tempFileUrl,
      });
      const file_url = finalizeResult.data.public_playback_url;

      const audio = new Audio(audioUrl);
      await new Promise(resolve => { audio.onloadedmetadata = resolve; });
      const duration = Math.floor(audio.duration);

      const segment = {
        segment_id: Date.now().toString(),
        audio_url: file_url,
        insert_at_seconds: insertMode === 'append' ? currentDuration : 0,
        duration_seconds: duration,
      };

      onAdd(segment);
      handleClose();
      toast.success('Audio added successfully!');
    } catch (error) {
      toast.error('Failed to add audio');
    }
  };

  const handleClose = () => {
    if (isRecording) {
      stopRecording();
    }
    setAudioBlob(null);
    setAudioUrl(null);
    setShowPreview(false);
    setRecordingTime(0);
    onClose();
  };

  const formatTime = (seconds) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  if (!isOpen) return null;

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="fixed inset-0 z-[110] bg-black/50 backdrop-blur-sm flex items-end"
        onClick={handleClose}
      >
        <motion.div
          initial={{ y: '100%' }}
          animate={{ y: 0 }}
          exit={{ y: '100%' }}
          transition={{ type: 'spring', damping: 30, stiffness: 300 }}
          onClick={(e) => e.stopPropagation()}
          className="w-full bg-white rounded-t-3xl shadow-2xl p-6 max-h-[80vh] overflow-y-auto"
        >
          <div className="flex items-center justify-between mb-6">
            <h2 className="text-xl font-bold text-gray-900">Add More Audio</h2>
            <button onClick={handleClose} className="p-2 hover:bg-gray-100 rounded-full">
              <X className="w-5 h-5 text-gray-600" />
            </button>
          </div>

          {!showPreview ? (
            <>
              {/* Insert Mode Selection */}
              {!isRecording && (
                <div className="mb-6">
                  <p className="text-sm font-medium text-gray-700 mb-3">Where to add?</p>
                  <div className="flex gap-3">
                    <button
                      onClick={() => setInsertMode('append')}
                      className={`flex-1 px-4 py-3 rounded-xl text-sm font-medium transition-colors ${
                        insertMode === 'append'
                          ? 'bg-[#2FB6B2] text-white'
                          : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                      }`}
                    >
                      Append to End
                    </button>
                    <button
                      onClick={() => setInsertMode('insert')}
                      className={`flex-1 px-4 py-3 rounded-xl text-sm font-medium transition-colors ${
                        insertMode === 'insert'
                          ? 'bg-[#2FB6B2] text-white'
                          : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                      }`}
                    >
                      Insert at Start
                    </button>
                  </div>
                </div>
              )}

              {/* Recording Controls */}
              {!isRecording ? (
                <div className="flex flex-col items-center py-8">
                  <motion.button
                    whileTap={{ scale: 0.95 }}
                    onClick={startRecording}
                    className="w-20 h-20 bg-[#F97316] rounded-full flex items-center justify-center shadow-lg"
                  >
                    <Mic className="w-10 h-10 text-white" />
                  </motion.button>
                  <p className="text-sm text-gray-600 mt-4">Tap to start recording</p>
                </div>
              ) : (
                <div className="space-y-6">
                  <div className="text-center">
                    <p className="text-sm text-gray-500 mb-2">
                      {isPaused ? 'Paused' : 'Recording...'}
                    </p>
                    <p className="text-2xl font-semibold text-gray-900">
                      {formatTime(recordingTime)}
                    </p>
                  </div>

                  {/* Waveform */}
                  <div className="flex items-center justify-center gap-1 h-20">
                    {waveformBars.map((height, i) => (
                      <motion.div
                        key={i}
                        animate={{ height: `${Math.max(height * 100, 10)}%` }}
                        transition={{ duration: 0.1 }}
                        className="w-1 rounded-full bg-gradient-to-t from-[#2FB6B2] to-[#F97316]"
                      />
                    ))}
                  </div>

                  {/* Controls */}
                  <div className="flex items-center justify-center gap-4">
                    <Button
                      onClick={isPaused ? resumeRecording : pauseRecording}
                      variant="outline"
                      size="lg"
                      className="rounded-full"
                    >
                      {isPaused ? <Play className="w-5 h-5" /> : <Pause className="w-5 h-5" />}
                    </Button>
                    <Button
                      onClick={stopRecording}
                      className="bg-[#2FB6B2] hover:bg-[#229A9A] rounded-full"
                      size="lg"
                    >
                      Finish
                    </Button>
                  </div>
                </div>
              )}
            </>
          ) : (
            <>
              {/* Preview State */}
              <div className="space-y-6">
                <div className="text-center">
                  <p className="text-sm text-gray-600 mb-2">Preview</p>
                  <p className="text-lg font-semibold text-gray-900">
                    {formatTime(recordingTime)} recorded
                  </p>
                  <p className="text-sm text-gray-500">
                    Will be {insertMode === 'append' ? 'appended to end' : 'inserted at start'}
                  </p>
                </div>

                <div className="flex gap-3">
                  <Button
                    onClick={() => {
                      setShowPreview(false);
                      setAudioBlob(null);
                      setAudioUrl(null);
                      setRecordingTime(0);
                    }}
                    variant="outline"
                    className="flex-1"
                  >
                    Discard
                  </Button>
                  <Button
                    onClick={handleConfirm}
                    className="flex-1 bg-[#2FB6B2] hover:bg-[#229A9A]"
                  >
                    <Check className="w-5 h-5 mr-2" />
                    Confirm & Add
                  </Button>
                </div>
              </div>
            </>
          )}
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}