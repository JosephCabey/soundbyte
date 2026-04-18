import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Sparkles, LogIn, Eye } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { base44 } from '@/api/base44Client';
import { createPageUrl } from '../../utils';
import InviteOnlyCheck from './InviteOnlyCheck';

export default function AuthPrompt({ isOpen, onClose, action = 'continue', returnUrl }) {
  const [showInviteCheck, setShowInviteCheck] = useState(true);

  const handleSignup = () => {
    const nextUrl = returnUrl || window.location.pathname + window.location.search;
    sessionStorage.setItem('post_auth_action', action);
    sessionStorage.setItem('post_auth_return', nextUrl);
    base44.auth.redirectToLogin(nextUrl);
  };

  const handleLogin = () => {
    const nextUrl = returnUrl || window.location.pathname + window.location.search;
    sessionStorage.setItem('post_auth_action', action);
    sessionStorage.setItem('post_auth_return', nextUrl);
    base44.auth.redirectToLogin(nextUrl);
  };

  const handleDemoAccount = () => {
    // Store demo mode session
    localStorage.setItem('demo_mode', JSON.stringify({
      active: true,
      started_at: new Date().toISOString(),
    }));
    
    // Store action context
    sessionStorage.setItem('post_auth_action', action);
    sessionStorage.setItem('post_auth_return', window.location.pathname + window.location.search);
    
    onClose();
    window.location.reload();
  };

  const actionMessages = {
    follow: 'Follow creators',
    like: 'Like this Byte',
    comment: 'Join the conversation',
    post: 'Share your Byte',
    save: 'Save for later',
    continue: 'continue'
  };

  return (
    <AnimatePresence>
      {isOpen && showInviteCheck && (
        <InviteOnlyCheck
          onAllowSignup={() => setShowInviteCheck(false)}
          onClose={onClose}
        />
      )}
      {isOpen && !showInviteCheck && (
        <>
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/50 z-50"
          />

          {/* Bottom Sheet */}
          <motion.div
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            transition={{ type: 'spring', damping: 30, stiffness: 300 }}
            className="fixed bottom-0 left-0 right-0 z-50 bg-white rounded-t-3xl shadow-2xl"
          >
            <div className="p-6 pb-24">
              {/* Header */}
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-2">
                  <div className="w-10 h-10 rounded-full bg-gradient-to-br from-[#2BB3BB] to-[#229A9A] flex items-center justify-center">
                    <Sparkles className="w-5 h-5 text-white" />
                  </div>
                  <h2 className="text-xl font-bold text-gray-900">
                    Create an account to {actionMessages[action]}
                  </h2>
                </div>
                <button onClick={onClose} className="text-gray-400 hover:text-gray-600">
                  <X className="w-6 h-6" />
                </button>
              </div>

              {/* Benefits */}
              <div className="mb-6 space-y-2">
                <p className="text-sm text-gray-600">
                  ✨ Follow your favorite creators and topics
                </p>
                <p className="text-sm text-gray-600">
                  🎙️ Create and share your own Bytes
                </p>
                <p className="text-sm text-gray-600">
                  💬 Join the conversation with comments and likes
                </p>
              </div>

              {/* Action Buttons */}
              <div className="space-y-3">
                <Button
                  onClick={handleSignup}
                  className="w-full h-14 bg-gradient-to-r from-[#2BB3BB] to-[#229A9A] hover:from-[#229A9A] hover:to-[#1A7B82] text-white text-lg font-semibold rounded-xl shadow-lg"
                >
                  <Sparkles className="w-5 h-5 mr-2" />
                  Sign Up
                </Button>

                <button
                  onClick={handleLogin}
                  className="w-full text-center text-sm text-gray-600 hover:text-gray-900 py-2"
                >
                  Already have an account? <span className="font-semibold text-[#2BB3BB]">Log in</span>
                </button>

                {/* Demo Account Option */}
                <div className="relative">
                  <div className="absolute inset-0 flex items-center">
                    <div className="w-full border-t border-gray-200"></div>
                  </div>
                  <div className="relative flex justify-center text-xs">
                    <span className="px-2 bg-white text-gray-500">or</span>
                  </div>
                </div>

                <Button
                  onClick={handleDemoAccount}
                  variant="outline"
                  className="w-full h-12 border-2 border-purple-300 text-purple-700 hover:bg-purple-50 hover:border-purple-400 rounded-xl font-semibold"
                >
                  <Eye className="w-4 h-4 mr-2" />
                  Try a Demo Account
                </Button>
              </div>

              {/* Guest Option */}
              <button
                onClick={onClose}
                className="w-full text-center text-xs text-gray-400 hover:text-gray-600 mt-4"
              >
                Not now
              </button>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}