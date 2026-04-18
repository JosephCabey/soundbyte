import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import { Sparkles, Loader2, CheckCircle, XCircle, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { base44 } from '@/api/base44Client';
import { createPageUrl } from '../../utils';

const INTEREST_OPTIONS = ['sports', 'tech', 'news', 'music', 'comedy', 'food', 'arts', 'movies', 'gaming', 'business'];

export default function ProfileSetup({ user, onComplete }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [step, setStep] = useState(1);
  const [formData, setFormData] = useState({
    display_name: user?.full_name || '',
    username: '',
    bio: '',
    interests: []
  });
  const [usernameAvailable, setUsernameAvailable] = useState(null);
  const [checkingUsername, setCheckingUsername] = useState(false);

  // Auto-generate username from display name
  useEffect(() => {
    if (!formData.username && formData.display_name) {
      const suggested = formData.display_name
        .toLowerCase()
        .replace(/[^a-z0-9]/g, '_')
        .substring(0, 20);
      setFormData(prev => ({ ...prev, username: suggested }));
    }
  }, [formData.display_name, formData.username]);

  // Check username availability
  useEffect(() => {
    if (!formData.username || formData.username.length < 3) {
      setUsernameAvailable(null);
      return;
    }

    const timer = setTimeout(async () => {
      setCheckingUsername(true);
      try {
        const profiles = await base44.entities.UserProfile.filter({ username: formData.username });
        // Exclude current user's profile from check
        const otherProfiles = profiles.filter(p => p.user_email !== user.email);
        setUsernameAvailable(otherProfiles.length === 0);
      } catch (err) {
        console.error('Error checking username:', err);
      } finally {
        setCheckingUsername(false);
      }
    }, 500);

    return () => clearTimeout(timer);
  }, [formData.username, user.email]);

  const createProfileMutation = useMutation({
    mutationFn: async () => {
      // Check if profile already exists (idempotent)
      const existingProfiles = await base44.entities.UserProfile.filter({ user_email: user.email });
      
      if (existingProfiles.length > 0) {
        // Profile exists, just update it
        await base44.entities.UserProfile.update(existingProfiles[0].id, {
          username: formData.username,
          display_name: formData.display_name,
          bio: formData.bio,
        });
      } else {
        // Create new UserProfile with random avatar
        const randomAvatarNumber = Math.floor(Math.random() * 70);
        await base44.entities.UserProfile.create({
          user_email: user.email,
          username: formData.username,
          display_name: formData.display_name,
          bio: formData.bio,
          avatar_url: `https://i.pravatar.cc/150?img=${randomAvatarNumber}`,
          bytes_count: 0,
          followers_count: 0,
          following_count: 0
        });
      }

      // Mark invite code as used if present
      const inviteCode = sessionStorage.getItem('invite_code');
      if (inviteCode) {
        try {
          const codes = await base44.entities.InviteCodes.filter({ code: inviteCode });
          if (codes.length > 0) {
            // Find first unused entry of this code
            const unusedCode = codes.find(c => !c.usedBy);
            if (unusedCode) {
              await base44.entities.InviteCodes.update(unusedCode.id, {
                usedBy: user.email,
                usedAt: new Date().toISOString(),
              });
            }
          }
        } catch (err) {
          console.error('Error marking invite code as used:', err);
          // Don't fail signup if code marking fails
        }
        sessionStorage.removeItem('invite_code');
      }

      // Create TopicFollows for selected interests
      if (formData.interests.length > 0) {
        const followPromises = formData.interests.map(topic =>
          base44.entities.TopicFollow.create({
            user_id: user.email,
            topic: topic
          }).catch(() => {}) // Ignore duplicates
        );
        await Promise.all(followPromises);
      }

      // Create UserAnalytics record if it doesn't exist
      const existingAnalytics = await base44.entities.UserAnalytics.filter({ user_id: user.email });
      if (existingAnalytics.length === 0) {
        await base44.entities.UserAnalytics.create({
          user_id: user.email,
          signup_date: new Date().toISOString(),
          last_active_at: new Date().toISOString(),
          total_sessions: 1,
          device_type: 'web'
        }).catch(() => {}); // Ignore if already exists
      }
    },
    onSuccess: () => {
      // Aggressively invalidate all profile-related caches
      queryClient.invalidateQueries({ queryKey: ['userProfile'] });
      queryClient.invalidateQueries({ queryKey: ['currentUser'] });
      queryClient.invalidateQueries({ queryKey: ['myTopicFollows'] });
      
      // Force refetch to ensure profile is loaded
      queryClient.refetchQueries({ queryKey: ['userProfile', user?.email] });
      
      if (onComplete) {
        onComplete();
      }
      // Don't navigate away - let the layout handle it
    },
    onError: (error) => {
      console.error('Profile creation error:', error);
      alert('Failed to create profile. Please try again.');
    }
  });

  const toggleInterest = (interest) => {
    setFormData(prev => ({
      ...prev,
      interests: prev.interests.includes(interest)
        ? prev.interests.filter(i => i !== interest)
        : [...prev.interests, interest]
    }));
  };

  const handleNext = () => {
    if (step === 1) {
      if (!formData.display_name.trim()) {
        alert('Please enter your name');
        return;
      }
      if (!formData.username.trim() || formData.username.length < 3) {
        alert('Username must be at least 3 characters');
        return;
      }
      if (usernameAvailable === false) {
        alert('This username is taken. Try another one.');
        return;
      }
      setStep(2);
    }
  };

  const handleFinish = () => {
    createProfileMutation.mutate();
  };

  return (
    <div className="fixed inset-0 bg-gradient-to-br from-[#2BB3BB]/10 to-[#FF6B35]/10 z-50 flex items-center justify-center p-4">
      <motion.div
         initial={{ opacity: 0, scale: 0.95 }}
         animate={{ opacity: 1, scale: 1 }}
         className="bg-white rounded-3xl shadow-2xl w-full max-w-md p-8 relative"
       >
        {/* Close Button */}
         <button
           onClick={() => navigate(createPageUrl('Home'))}
           className="absolute top-4 right-4 p-1 text-gray-400 hover:text-gray-600 transition-colors"
         >
           <X className="w-5 h-5" />
         </button>

        {/* Header */}
         <div className="text-center mb-8">
          <div className="w-16 h-16 rounded-full bg-gradient-to-br from-[#2BB3BB] to-[#229A9A] flex items-center justify-center mx-auto mb-4">
            <Sparkles className="w-8 h-8 text-white" />
          </div>
          <h1 className="text-2xl font-bold text-gray-900 mb-2">
            {step === 1 ? 'Create Your Profile' : 'Choose Your Interests'}
          </h1>
          <p className="text-sm text-gray-500">
            {step === 1 ? 'Tell us about yourself' : 'Get personalized recommendations'}
          </p>
        </div>

        {/* Step 1: Profile Info */}
        {step === 1 && (
          <motion.div
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            className="space-y-4"
          >
            <div>
              <label className="text-sm font-semibold text-gray-700 mb-2 block">
                Display Name *
              </label>
              <Input
                value={formData.display_name}
                onChange={(e) => setFormData({ ...formData, display_name: e.target.value })}
                placeholder="e.g., Dan Kearns"
                className="h-12 text-base"
              />
            </div>

            <div>
              <label className="text-sm font-semibold text-gray-700 mb-2 block">
                Username *
              </label>
              <div className="relative">
                <Input
                  value={formData.username}
                  onChange={(e) => setFormData({ ...formData, username: e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, '') })}
                  placeholder="e.g., dan_kearns"
                  className="h-12 text-base pr-10"
                />
                {checkingUsername && (
                  <Loader2 className="absolute right-3 top-3.5 w-5 h-5 animate-spin text-gray-400" />
                )}
                {!checkingUsername && usernameAvailable === true && (
                  <CheckCircle className="absolute right-3 top-3.5 w-5 h-5 text-green-600" />
                )}
                {!checkingUsername && usernameAvailable === false && (
                  <XCircle className="absolute right-3 top-3.5 w-5 h-5 text-red-600" />
                )}
              </div>
              {usernameAvailable === false && (
                <p className="text-xs text-red-600 mt-1">Username already taken</p>
              )}
              {usernameAvailable === true && (
                <p className="text-xs text-green-600 mt-1">Username available!</p>
              )}
            </div>

            <div>
              <label className="text-sm font-semibold text-gray-700 mb-2 block">
                Bio (optional)
              </label>
              <Textarea
                value={formData.bio}
                onChange={(e) => setFormData({ ...formData, bio: e.target.value })}
                placeholder="Tell us about yourself..."
                className="h-24 text-base resize-none"
              />
            </div>

            <Button
              onClick={handleNext}
              disabled={!formData.display_name || !formData.username || usernameAvailable === false}
              className="w-full h-12 bg-[#2BB3BB] hover:bg-[#229A9A] text-white font-semibold"
            >
              Next
            </Button>
          </motion.div>
        )}

        {/* Step 2: Interests */}
        {step === 2 && (
          <motion.div
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            className="space-y-6"
          >
            <div className="flex flex-wrap gap-2">
              {INTEREST_OPTIONS.map((interest) => (
                <button
                  key={interest}
                  onClick={() => toggleInterest(interest)}
                  className={`px-4 py-2 rounded-full text-sm font-medium transition-all ${
                    formData.interests.includes(interest)
                      ? 'bg-[#2BB3BB] text-white shadow-sm'
                      : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                  }`}
                >
                  #{interest}
                </button>
              ))}
            </div>

            <div className="space-y-2">
              <Button
                onClick={handleFinish}
                disabled={createProfileMutation.isPending}
                className="w-full h-12 bg-gradient-to-r from-[#2BB3BB] to-[#229A9A] hover:from-[#229A9A] hover:to-[#1A7B82] text-white font-semibold"
              >
                {createProfileMutation.isPending ? (
                  <>
                    <Loader2 className="w-5 h-5 mr-2 animate-spin" />
                    Creating Profile...
                  </>
                ) : (
                  <>
                    <Sparkles className="w-5 h-5 mr-2" />
                    Get Started
                  </>
                )}
              </Button>

              <button
                onClick={() => setStep(1)}
                className="w-full text-center text-sm text-gray-500 hover:text-gray-700 py-2"
              >
                Back
              </button>
            </div>

            {formData.interests.length === 0 && (
              <p className="text-xs text-gray-400 text-center">
                You can skip this and choose interests later
              </p>
            )}
          </motion.div>
        )}
      </motion.div>
    </div>
  );
}