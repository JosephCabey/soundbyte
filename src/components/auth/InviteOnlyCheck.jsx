import React, { useEffect, useState } from 'react';
import { base44 } from '@/api/base44Client';
import { motion } from 'framer-motion';
import { Lock, Mail, ArrowRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { toast } from 'sonner';

export default function InviteOnlyCheck({ onAllowSignup, onClose }) {
  const [isInviteOnly, setIsInviteOnly] = useState(null);
  const [inviteCode, setInviteCode] = useState('');
  const [email, setEmail] = useState('');
  const [validating, setValidating] = useState(false);
  const [codeValid, setCodeValid] = useState(null);

  // Fetch platform settings on mount
  useEffect(() => {
    const checkInviteMode = async () => {
      try {
        const settings = await base44.entities.PlatformSettings.list();
        if (settings.length > 0) {
          setIsInviteOnly(settings[0].inviteOnlyMode || false);
        } else {
          // Default to open signup if no settings
          setIsInviteOnly(false);
        }
      } catch (error) {
        console.error('Error fetching PlatformSettings:', error);
        // Default to open signup on error
        setIsInviteOnly(false);
      }
    };

    checkInviteMode();
  }, []);

  // If not invite-only, allow signup immediately
  useEffect(() => {
    if (isInviteOnly === false) {
      onAllowSignup();
    }
  }, [isInviteOnly, onAllowSignup]);

  const handleValidateCode = async () => {
    if (!inviteCode.trim()) {
      toast.error('Please enter an invite code');
      return;
    }

    setValidating(true);
    try {
      // Check if invite code exists and is active
      const codes = await base44.entities.InviteCodes.filter({ code: inviteCode.toUpperCase() });
      
      if (codes.length === 0) {
        setCodeValid(false);
        toast.error('Invalid invite code');
        return;
      }

      const inviteCodeRecord = codes[0];

      // Check if code is active
      if (!inviteCodeRecord.isActive) {
        setCodeValid(false);
        toast.error('This invite code is no longer active');
        return;
      }

      // Check if code has uses remaining
      // Count how many times this code has been used
      const allCodes = await base44.entities.InviteCodes.filter({ code: inviteCode.toUpperCase() });
      const usedCount = allCodes.filter(c => c.usedBy && c.usedAt).length;

      if (usedCount >= inviteCodeRecord.maxUses) {
        setCodeValid(false);
        toast.error('This invite code has reached its maximum uses');
        return;
      }

      setCodeValid(true);
      // Store code for later use in signup
      sessionStorage.setItem('invite_code', inviteCode.toUpperCase());
      onAllowSignup();
    } catch (error) {
      console.error('Error validating code:', error);
      toast.error('Error validating code');
    } finally {
      setValidating(false);
    }
  };

  // Loading state
  if (isInviteOnly === null) {
    return (
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        className="fixed inset-0 bg-white z-50 flex items-center justify-center"
      >
        <div className="text-center">
          <div className="w-12 h-12 rounded-full bg-gradient-to-br from-[#2BB3BB] to-[#FF6B35] mx-auto mb-4 animate-pulse" />
          <p className="text-gray-600">Loading...</p>
        </div>
      </motion.div>
    );
  }

  // Invite-only mode
  if (isInviteOnly) {
    return (
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4"
      >
        <motion.div
          initial={{ scale: 0.9, y: 20 }}
          animate={{ scale: 1, y: 0 }}
          className="bg-white rounded-2xl shadow-2xl w-full max-w-md p-8"
        >
          <div className="text-center mb-8">
            <div className="w-16 h-16 rounded-full bg-gradient-to-br from-[#2BB3BB] to-[#FF6B35] flex items-center justify-center mx-auto mb-4">
              <Lock className="w-8 h-8 text-white" />
            </div>
            <h2 className="text-2xl font-bold text-gray-900 mb-2">
              Invite-Only Beta
            </h2>
            <p className="text-gray-600">
              SoundByte is currently invite-only. Enter your invite code below to get started.
            </p>
          </div>

          <div className="space-y-4">
            <div>
              <label className="text-sm font-semibold text-gray-700 mb-2 block">
                Invite Code
              </label>
              <Input
                value={inviteCode}
                onChange={(e) => {
                  setInviteCode(e.target.value);
                  setCodeValid(null);
                }}
                placeholder="Enter your invite code"
                className="h-12 text-base"
              />
              {codeValid === false && (
                <p className="text-xs text-red-600 mt-1">Invalid or already used code</p>
              )}
            </div>

            <Button
              onClick={handleValidateCode}
              disabled={!inviteCode.trim() || validating}
              className="w-full h-12 bg-[#2BB3BB] hover:bg-[#229A9A] text-white font-semibold"
            >
              {validating ? 'Validating...' : 'Continue'}
              <ArrowRight className="w-4 h-4 ml-2" />
            </Button>

            <div className="relative">
              <div className="absolute inset-0 flex items-center">
                <div className="w-full border-t border-gray-200"></div>
              </div>
              <div className="relative flex justify-center text-xs">
                <span className="px-2 bg-white text-gray-500">or</span>
              </div>
            </div>

            <div className="bg-gray-50 rounded-lg p-4">
              <p className="text-sm text-gray-700 mb-3">
                Don't have an invite code?
              </p>
              <button
                onClick={onClose}
                className="w-full flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-white border border-gray-300 text-gray-700 hover:bg-gray-50 transition-colors text-sm font-medium"
              >
                <Mail className="w-4 h-4" />
                Join the Waitlist
              </button>
            </div>

            <button
              onClick={onClose}
              className="w-full text-center text-xs text-gray-400 hover:text-gray-600 mt-2"
            >
              Close
            </button>
          </div>
        </motion.div>
      </motion.div>
    );
  }

  // Should not reach here, but return null if open signup (onAllowSignup is called)
  return null;
}