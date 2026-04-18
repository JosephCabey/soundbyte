import React, { useRef, useEffect, useState } from 'react';
import { base44 } from '@/api/base44Client';
import { toast } from 'sonner';

export default function AudioPlayer({ byte, onPlay, onPause, isPlaying }) {
  const audioRef = useRef(new Audio());
  const [isPreparingAudio, setIsPreparingAudio] = useState(false);
  const [mergedAudioUrl, setMergedAudioUrl] = useState(byte.merged_audio_url || null);

  useEffect(() => {
    const audio = audioRef.current;
    return () => {
      audio.pause();
      audio.src = '';
    };
  }, []);

  const prepareAudio = async () => {
    // If we already have merged audio, use it
    if (mergedAudioUrl) {
      return mergedAudioUrl;
    }

    // Check if we have segments
    const segments = await base44.entities.AudioSegment.filter({ 
      soundbyte_id: byte.id 
    });

    if (segments.length === 0) {
      // No segments, use original audio
      return byte.audio_file_url;
    }

    setIsPreparingAudio(true);

    try {
      const sortedSegments = segments.sort((a, b) => a.order_index - b.order_index);
      
      // Client-side audio concatenation
      const audioContext = new (window.AudioContext || window.webkitAudioContext)();
      const allUrls = [byte.audio_file_url, ...sortedSegments.map(s => s.audio_url)];
      
      // Fetch and decode all audio buffers
      const buffers = await Promise.all(
        allUrls.map(async (url) => {
          const response = await fetch(url);
          const arrayBuffer = await response.arrayBuffer();
          return await audioContext.decodeAudioData(arrayBuffer);
        })
      );

      // Calculate total length
      const totalLength = buffers.reduce((sum, buffer) => sum + buffer.length, 0);
      
      // Create merged buffer
      const mergedBuffer = audioContext.createBuffer(
        buffers[0].numberOfChannels,
        totalLength,
        buffers[0].sampleRate
      );

      // Copy all buffers
      let offset = 0;
      for (const buffer of buffers) {
        for (let channel = 0; channel < buffer.numberOfChannels; channel++) {
          mergedBuffer.copyToChannel(buffer.getChannelData(channel), channel, offset);
        }
        offset += buffer.length;
      }

      // Convert to WAV blob
      const wavBlob = bufferToWave(mergedBuffer, mergedBuffer.length);
      const url = URL.createObjectURL(wavBlob);
      
      setMergedAudioUrl(url);
      setIsPreparingAudio(false);
      
      return url;
    } catch (error) {
      console.error('Audio merge failed:', error);
      toast.error('Failed to prepare audio');
      setIsPreparingAudio(false);
      return byte.audio_file_url; // Fallback
    }
  };

  const handlePlay = async () => {
    const url = await prepareAudio();
    
    if (audioRef.current.src !== url) {
      audioRef.current.src = url;
      audioRef.current.load();
    }

    try {
      await audioRef.current.play();
      onPlay?.();
    } catch (error) {
      console.error('Playback failed:', error);
      toast.error('Playback failed');
    }
  };

  const handlePause = () => {
    audioRef.current.pause();
    onPause?.();
  };

  useEffect(() => {
    if (isPlaying) {
      handlePlay();
    } else {
      handlePause();
    }
  }, [isPlaying]);

  return null; // This is a headless component
}

// WAV conversion utility
function bufferToWave(abuffer, len) {
  const numOfChan = abuffer.numberOfChannels;
  const length = len * numOfChan * 2 + 44;
  const buffer = new ArrayBuffer(length);
  const view = new DataView(buffer);
  const channels = [];
  let sample;
  let offset = 0;
  let pos = 0;

  // Write WAV header
  setUint32(0x46464952);
  setUint32(length - 8);
  setUint32(0x45564157);
  setUint32(0x20746d66);
  setUint32(16);
  setUint16(1);
  setUint16(numOfChan);
  setUint32(abuffer.sampleRate);
  setUint32(abuffer.sampleRate * 2 * numOfChan);
  setUint16(numOfChan * 2);
  setUint16(16);
  setUint32(0x61746164);
  setUint32(length - pos - 4);

  for (let i = 0; i < abuffer.numberOfChannels; i++) {
    channels.push(abuffer.getChannelData(i));
  }

  while (pos < length) {
    for (let i = 0; i < numOfChan; i++) {
      sample = Math.max(-1, Math.min(1, channels[i][offset]));
      sample = (0.5 + sample < 0 ? sample * 32768 : sample * 32767) | 0;
      view.setInt16(pos, sample, true);
      pos += 2;
    }
    offset++;
  }

  return new Blob([buffer], { type: 'audio/wav' });

  function setUint16(data) {
    view.setUint16(pos, data, true);
    pos += 2;
  }

  function setUint32(data) {
    view.setUint32(pos, data, true);
    pos += 4;
  }
}