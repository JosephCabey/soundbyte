/**
 * TTSPlayer - Native and Web Speech API Text-to-Speech
 * 
 * Priority:
 * 1. Native TTS (if window.NativeTTS exists - Capacitor/React Native)
 * 2. Web Speech API (browser fallback)
 * 3. Unsupported message
 */

class TTSPlayer {
  constructor() {
    this.currentUtterance = null;
    this.isPlayingState = false;
    this.currentText = null;
    this.listeners = new Set();
    
    // Check for native bridge
    this.hasNativeTTS = typeof window !== 'undefined' && window.NativeTTS;
    
    // Check for Web Speech API
    this.hasWebSpeech = typeof window !== 'undefined' && 'speechSynthesis' in window;
    
    this.isSupported = this.hasNativeTTS || this.hasWebSpeech;
  }

  /**
   * Start speaking text
   * @param {string} text - Text to speak
   * @param {Object} opts - Options: voiceId, rate, pitch, voiceStyle
   * @returns {Promise<void>}
   */
  async speak(text, opts = {}) {
    const {
      voiceId = null,
      rate = 1.0,
      pitch = 1.0,
      voiceStyle = 'newsroom' // 'newsroom' | 'casual' | 'sports'
    } = opts;

    // Stop any current playback
    this.stop();
    
    this.currentText = text;
    this.isPlayingState = true;
    this.notifyListeners();

    try {
      if (this.hasNativeTTS) {
        // Use native TTS
        await window.NativeTTS.speak({
          text,
          voiceId,
          rate,
          pitch
        });
      } else if (this.hasWebSpeech) {
        // Use Web Speech API
        return new Promise((resolve, reject) => {
          const utterance = new SpeechSynthesisUtterance(text);
          
          // Voice style mapping
          const voicePreferences = {
            newsroom: { rate: 0.95, pitch: 1.0 },
            casual: { rate: 1.0, pitch: 1.1 },
            sports: { rate: 1.1, pitch: 1.05 }
          };
          
          const styleSettings = voicePreferences[voiceStyle] || voicePreferences.newsroom;
          utterance.rate = rate * styleSettings.rate;
          utterance.pitch = pitch * styleSettings.pitch;
          utterance.volume = 1.0;
          
          // Try to select a suitable voice
          const voices = window.speechSynthesis.getVoices();
          if (voices.length > 0) {
            // Prefer English voices
            const englishVoice = voices.find(v => v.lang.startsWith('en-'));
            if (englishVoice) {
              utterance.voice = englishVoice;
            }
          }
          
          utterance.onend = () => {
            this.isPlayingState = false;
            this.currentUtterance = null;
            this.notifyListeners();
            resolve();
          };
          
          utterance.onerror = (error) => {
            this.isPlayingState = false;
            this.currentUtterance = null;
            this.notifyListeners();
            reject(error);
          };
          
          this.currentUtterance = utterance;
          window.speechSynthesis.speak(utterance);
        });
      } else {
        throw new Error('TTS not supported on this device');
      }
    } catch (error) {
      this.isPlayingState = false;
      this.notifyListeners();
      throw error;
    }
  }

  /**
   * Stop speaking
   */
  stop() {
    if (this.hasNativeTTS && window.NativeTTS.stop) {
      window.NativeTTS.stop();
    } else if (this.hasWebSpeech) {
      window.speechSynthesis.cancel();
    }
    
    this.isPlayingState = false;
    this.currentUtterance = null;
    this.currentText = null;
    this.notifyListeners();
  }

  /**
   * Pause speaking (if supported)
   */
  pause() {
    if (this.hasNativeTTS && window.NativeTTS.pause) {
      window.NativeTTS.pause();
      this.isPlayingState = false;
      this.notifyListeners();
    } else if (this.hasWebSpeech) {
      window.speechSynthesis.pause();
      this.isPlayingState = false;
      this.notifyListeners();
    }
  }

  /**
   * Resume speaking (if supported)
   */
  resume() {
    if (this.hasNativeTTS && window.NativeTTS.resume) {
      window.NativeTTS.resume();
      this.isPlayingState = true;
      this.notifyListeners();
    } else if (this.hasWebSpeech) {
      window.speechSynthesis.resume();
      this.isPlayingState = true;
      this.notifyListeners();
    }
  }

  /**
   * Check if currently speaking
   */
  isSpeaking() {
    if (this.hasNativeTTS && window.NativeTTS.isSpeaking) {
      return window.NativeTTS.isSpeaking();
    }
    return this.isPlayingState;
  }

  /**
   * Subscribe to state changes
   */
  subscribe(listener) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  notifyListeners() {
    this.listeners.forEach(listener => listener({
      isPlaying: this.isPlayingState,
      currentText: this.currentText
    }));
  }

  /**
   * Get support info
   */
  getSupportInfo() {
    return {
      isSupported: this.isSupported,
      hasNativeTTS: this.hasNativeTTS,
      hasWebSpeech: this.hasWebSpeech,
      provider: this.hasNativeTTS ? 'native' : this.hasWebSpeech ? 'web' : 'none'
    };
  }
}

// Singleton instance
export const ttsPlayer = new TTSPlayer();