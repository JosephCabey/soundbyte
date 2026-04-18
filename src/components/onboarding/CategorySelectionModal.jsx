import React, { useState } from 'react';
import { base44 } from '@/api/base44Client';
import { Button } from '@/components/ui/button';
import { toast } from 'sonner';
import { motion, AnimatePresence } from 'framer-motion';
import { Sparkles } from 'lucide-react';

const CATEGORIES = [
  'Sports',
  'Tech',
  'Finance',
  'News',
  'Comedy',
  'Music',
  'Culture'
];

export default function CategorySelectionModal({ isOpen, onComplete }) {
  const [selected, setSelected] = useState([]);
  const [submitting, setSubmitting] = useState(false);

  const toggleCategory = (category) => {
    setSelected(prev =>
      prev.includes(category)
        ? prev.filter(c => c !== category)
        : [...prev, category]
    );
  };

  const handleSubmit = async () => {
    if (selected.length < 2) {
      toast.error('Please select at least 2 categories');
      return;
    }

    setSubmitting(true);
    try {
      await base44.auth.updateMe({
        preferredCategories: selected,
        onboardingComplete: true,
      });
      toast.success('Preferences saved!');
      onComplete();
    } catch (error) {
      toast.error('Failed to save preferences: ' + error.message);
    } finally {
      setSubmitting(false);
    }
  };

  if (!isOpen) return null;

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[200] flex items-center justify-center p-4"
      >
        <motion.div
          initial={{ scale: 0.9, opacity: 0, y: 20 }}
          animate={{ scale: 1, opacity: 1, y: 0 }}
          exit={{ scale: 0.9, opacity: 0, y: 20 }}
          className="bg-white rounded-3xl shadow-2xl max-w-md w-full overflow-hidden"
        >
          {/* Header */}
          <div className="bg-gradient-to-r from-[#2BB3BB] to-[#229A9A] p-8 text-white">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-12 h-12 bg-white/20 rounded-xl flex items-center justify-center">
                <Sparkles className="w-6 h-6" />
              </div>
            </div>
            <h2 className="text-2xl font-bold mb-2">Welcome to SoundByte!</h2>
            <p className="text-sm text-white/90">
              What do you want your Byte feed to focus on?
            </p>
          </div>

          {/* Content */}
          <div className="p-8">
            <p className="text-sm text-gray-600 mb-6">
              Select at least 2 categories to personalize your experience.
            </p>

            {/* Category Grid */}
            <div className="grid grid-cols-2 gap-3 mb-6">
              {CATEGORIES.map(category => (
                <button
                  key={category}
                  onClick={() => toggleCategory(category)}
                  className={`px-4 py-3 rounded-xl font-medium text-sm transition-all ${
                    selected.includes(category)
                      ? 'bg-[#2BB3BB] text-white shadow-lg ring-2 ring-[#2BB3BB] ring-offset-2'
                      : 'bg-gray-100 text-gray-900 hover:bg-gray-200'
                  }`}
                >
                  {category}
                </button>
              ))}
            </div>

            {/* Selection Counter */}
            <div className="text-center mb-6">
              <p className="text-sm text-gray-600">
                Selected: <span className="font-semibold text-[#2BB3BB]">{selected.length}</span> / 7
              </p>
            </div>

            {/* Submit Button */}
            <Button
              onClick={handleSubmit}
              disabled={selected.length < 2 || submitting}
              className="w-full h-12 bg-gradient-to-r from-[#2BB3BB] to-[#229A9A] hover:from-[#249999] hover:to-[#1f8585] text-white font-semibold disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {submitting ? 'Saving...' : `Continue (${selected.length}/2 required)`}
            </Button>
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}