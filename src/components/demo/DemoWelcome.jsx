import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Sparkles, X, Play, ArrowRight } from 'lucide-react';
import { Button } from '@/components/ui/button';

export default function DemoWelcome({ onStartCreating, onDismiss }) {
  const [show, setShow] = useState(false);

  useEffect(() => {
    // Check if welcome was already shown
    const shown = sessionStorage.getItem('demo_welcome_shown');
    if (!shown) {
      setTimeout(() => setShow(true), 500);
    }
  }, []);

  const handleStartCreating = () => {
    sessionStorage.setItem('demo_welcome_shown', 'true');
    setShow(false);
    setTimeout(onStartCreating, 300);
  };

  const handleDismiss = () => {
    sessionStorage.setItem('demo_welcome_shown', 'true');
    setShow(false);
    onDismiss?.();
  };

  return (
    <AnimatePresence>
      {show && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[150]"
            onClick={handleDismiss}
          />
          
          <motion.div
            initial={{ scale: 0.9, opacity: 0, y: 20 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            exit={{ scale: 0.9, opacity: 0, y: 20 }}
            className="fixed inset-x-4 top-1/2 -translate-y-1/2 z-[151] bg-white rounded-3xl shadow-2xl overflow-hidden max-w-md mx-auto"
          >
            <div className="relative p-8 pb-6 bg-gradient-to-br from-purple-50 via-pink-50 to-blue-50">
              <button
                onClick={handleDismiss}
                className="absolute top-4 right-4 p-1 text-gray-400 hover:text-gray-600 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>

              <div className="text-center">
                <div className="w-16 h-16 bg-gradient-to-br from-purple-600 to-pink-600 rounded-2xl mx-auto mb-4 flex items-center justify-center shadow-lg">
                  <Sparkles className="w-8 h-8 text-white" />
                </div>
                
                <h2 className="text-2xl font-bold text-gray-900 mb-2">
                  Welcome to SoundByte Demo! 🎉
                </h2>
                
                <p className="text-gray-600 mb-6">
                  Experience the full platform risk-free. Record audio, generate AI artwork, and publish your first Byte in under a minute.
                </p>

                <div className="bg-white/80 rounded-xl p-4 mb-6 text-left space-y-2">
                  <div className="flex items-start gap-3">
                    <div className="w-6 h-6 rounded-full bg-purple-100 flex items-center justify-center flex-shrink-0 mt-0.5">
                      <span className="text-xs font-bold text-purple-600">1</span>
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-gray-900">Record or upload audio</p>
                      <p className="text-xs text-gray-600">Tap the orange mic button</p>
                    </div>
                  </div>
                  <div className="flex items-start gap-3">
                    <div className="w-6 h-6 rounded-full bg-purple-100 flex items-center justify-center flex-shrink-0 mt-0.5">
                      <span className="text-xs font-bold text-purple-600">2</span>
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-gray-900">Generate cover art</p>
                      <p className="text-xs text-gray-600">AI creates stunning visuals</p>
                    </div>
                  </div>
                  <div className="flex items-start gap-3">
                    <div className="w-6 h-6 rounded-full bg-purple-100 flex items-center justify-center flex-shrink-0 mt-0.5">
                      <span className="text-xs font-bold text-purple-600">3</span>
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-gray-900">Publish your Byte</p>
                      <p className="text-xs text-gray-600">Demo content is safe and isolated</p>
                    </div>
                  </div>
                </div>

                <Button
                  onClick={handleStartCreating}
                  className="w-full h-14 bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-700 hover:to-pink-700 text-white text-lg font-semibold rounded-xl shadow-lg"
                >
                  <Sparkles className="w-5 h-5 mr-2" />
                  Start Creating
                  <ArrowRight className="w-5 h-5 ml-2" />
                </Button>

                <button
                  onClick={handleDismiss}
                  className="w-full text-center text-sm text-gray-500 hover:text-gray-700 mt-3"
                >
                  I'll explore on my own
                </button>
              </div>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}