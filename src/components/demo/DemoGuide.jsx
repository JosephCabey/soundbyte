import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, ArrowRight, Play, Image as ImageIcon, Send } from 'lucide-react';
import { Button } from '@/components/ui/button';

export default function DemoGuide({ onClose, onComplete }) {
  const [currentStep, setCurrentStep] = useState(0);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    // Check if guide was already completed/dismissed
    const completed = sessionStorage.getItem('demo_guide_completed');
    if (completed) {
      setDismissed(true);
    }
  }, []);

  const steps = [
    {
      title: '🎙️ Record your audio',
      description: 'Tap the microphone to record your first Byte',
      action: 'Tap the orange button below to start recording',
      icon: Play,
    },
    {
      title: '🎨 Generate cover art',
      description: 'AI creates beautiful artwork for your Byte',
      action: 'Tap "Generate" in the Cover Art panel',
      icon: ImageIcon,
    },
    {
      title: '📤 Publish your Byte',
      description: 'Share your creation with the world',
      action: 'Tap "Publish" when you\'re ready',
      icon: Send,
    },
  ];

  const handleNext = () => {
    if (currentStep < steps.length - 1) {
      setCurrentStep(currentStep + 1);
    } else {
      handleComplete();
    }
  };

  const handleSkip = () => {
    sessionStorage.setItem('demo_guide_completed', 'true');
    setDismissed(true);
    onClose();
  };

  const handleComplete = () => {
    sessionStorage.setItem('demo_guide_completed', 'true');
    setDismissed(true);
    onComplete?.();
  };

  if (dismissed) return null;

  const step = steps[currentStep];
  const Icon = step.icon;

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="fixed inset-0 z-[200] bg-black/60 backdrop-blur-sm flex items-center justify-center p-4"
        onClick={handleSkip}
      >
        <motion.div
          initial={{ scale: 0.9, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          exit={{ scale: 0.9, opacity: 0 }}
          onClick={(e) => e.stopPropagation()}
          className="bg-white rounded-2xl shadow-2xl max-w-md w-full overflow-hidden"
        >
          {/* Progress Bar */}
          <div className="h-1 bg-gray-200">
            <motion.div
              className="h-full bg-gradient-to-r from-purple-600 to-pink-600"
              initial={{ width: 0 }}
              animate={{ width: `${((currentStep + 1) / steps.length) * 100}%` }}
              transition={{ duration: 0.3 }}
            />
          </div>

          <div className="p-6">
            {/* Close button */}
            <button
              onClick={handleSkip}
              className="absolute top-4 right-4 p-1 text-gray-400 hover:text-gray-600"
            >
              <X className="w-5 h-5" />
            </button>

            {/* Icon */}
            <div className="w-16 h-16 bg-gradient-to-br from-purple-100 to-pink-100 rounded-2xl flex items-center justify-center mb-4">
              <Icon className="w-8 h-8 text-purple-600" />
            </div>

            {/* Content */}
            <h2 className="text-2xl font-bold text-gray-900 mb-2">
              {step.title}
            </h2>
            <p className="text-gray-600 mb-2">
              {step.description}
            </p>
            <p className="text-sm text-purple-600 font-medium">
              {step.action}
            </p>

            {/* Step indicator */}
            <div className="flex justify-center gap-2 mt-6 mb-4">
              {steps.map((_, idx) => (
                <div
                  key={idx}
                  className={`h-2 rounded-full transition-all ${
                    idx === currentStep
                      ? 'w-8 bg-purple-600'
                      : idx < currentStep
                      ? 'w-2 bg-purple-400'
                      : 'w-2 bg-gray-300'
                  }`}
                />
              ))}
            </div>

            {/* Actions */}
            <div className="flex gap-3">
              <Button
                onClick={handleSkip}
                variant="ghost"
                className="flex-1"
              >
                Skip
              </Button>
              <Button
                onClick={handleNext}
                className="flex-1 bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-700 hover:to-pink-700"
              >
                {currentStep < steps.length - 1 ? (
                  <>
                    Next
                    <ArrowRight className="w-4 h-4 ml-2" />
                  </>
                ) : (
                  'Got it!'
                )}
              </Button>
            </div>
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}