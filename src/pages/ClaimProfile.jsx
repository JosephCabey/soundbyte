import React, { useState, useEffect } from 'react';
import { useQuery, useMutation } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { base44 } from '@/api/base44Client';
import { createPageUrl } from '../utils';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Loader2, CheckCircle, AlertCircle, User } from 'lucide-react';

export default function ClaimProfile() {
  const navigate = useNavigate();
  const urlParams = new URLSearchParams(window.location.search);
  const token = urlParams.get('token');

  const [form, setForm] = useState({
    username: '',
    password: '',
    confirmPassword: '',
    avatar_url: '',
  });
  const [usernameAvailable, setUsernameAvailable] = useState(null);
  const [checkingUsername, setCheckingUsername] = useState(false);

  const { data: tokenData, isLoading: tokenLoading, error: tokenError } = useQuery({
    queryKey: ['claimToken', token],
    queryFn: async () => {
      const response = await base44.functions.invoke('validateClaimToken', { token });
      return response.data;
    },
    enabled: !!token,
    retry: false,
  });

  const claimMutation = useMutation({
    mutationFn: async () => {
      const response = await base44.functions.invoke('claimProfile', {
        token,
        username: form.username,
        password: form.password,
        avatar_url: form.avatar_url,
      });
      return response.data;
    },
    onSuccess: (data) => {
      // Redirect to appropriate page based on role
      if (data.role === 'founder') {
        navigate(createPageUrl('FoundersDashboard'));
      } else {
        navigate(createPageUrl('Home'));
      }
    },
    onError: (error) => {
      alert(`Failed to claim profile: ${error.message}`);
    },
  });

  const checkUsername = async (username) => {
    if (!username || username.length < 3) {
      setUsernameAvailable(null);
      return;
    }

    setCheckingUsername(true);
    try {
      const profiles = await base44.entities.UserProfile.filter({ username });
      setUsernameAvailable(profiles.length === 0);
    } catch (error) {
      setUsernameAvailable(null);
    }
    setCheckingUsername(false);
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      if (form.username) {
        checkUsername(form.username);
      }
    }, 500);
    return () => clearTimeout(timer);
  }, [form.username]);

  if (!token) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-gray-50 to-gray-100 flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white rounded-2xl shadow-xl p-8 text-center">
          <AlertCircle className="w-16 h-16 text-red-500 mx-auto mb-4" />
          <h1 className="text-2xl font-bold text-gray-900 mb-2">Invalid Link</h1>
          <p className="text-gray-600">This invite link is invalid or missing.</p>
        </div>
      </div>
    );
  }

  if (tokenLoading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-gray-50 to-gray-100 flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-[#2BB3BB]" />
      </div>
    );
  }

  if (tokenError || !tokenData?.valid) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-gray-50 to-gray-100 flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white rounded-2xl shadow-xl p-8 text-center">
          <AlertCircle className="w-16 h-16 text-red-500 mx-auto mb-4" />
          <h1 className="text-2xl font-bold text-gray-900 mb-2">Invite Expired</h1>
          <p className="text-gray-600 mb-6">
            This invite has expired or been used. Please request a new one.
          </p>
        </div>
      </div>
    );
  }

  const { pendingUser } = tokenData;
  const canSubmit = 
    form.username && 
    usernameAvailable === true && 
    form.password && 
    form.password === form.confirmPassword &&
    form.password.length >= 8;

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#2BB3BB] to-[#1A8A91] flex items-center justify-center p-6">
      <div className="max-w-md w-full bg-white rounded-2xl shadow-2xl p-8">
        <div className="text-center mb-8">
          <div className="w-16 h-16 bg-gradient-to-br from-[#2BB3BB] to-[#FF6B35] rounded-full flex items-center justify-center mx-auto mb-4">
            <User className="w-8 h-8 text-white" />
          </div>
          <h1 className="text-3xl font-bold text-gray-900 mb-2">
            Welcome, {pendingUser.first_name}! 🎉
          </h1>
          <p className="text-gray-600">
            Claim your SoundByte profile to get started
          </p>
        </div>

        <div className="space-y-4">
          {/* Email (locked) */}
          <div>
            <label className="text-sm font-medium text-gray-700">Email</label>
            <Input
              value={pendingUser.email}
              disabled
              className="mt-1 bg-gray-50"
            />
          </div>

          {/* Username */}
          <div>
            <label className="text-sm font-medium text-gray-700">Username *</label>
            <div className="relative mt-1">
              <Input
                value={form.username}
                onChange={(e) => setForm({ ...form, username: e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, '') })}
                placeholder="yourname"
                className={
                  form.username && usernameAvailable !== null
                    ? usernameAvailable
                      ? 'border-green-500'
                      : 'border-red-500'
                    : ''
                }
              />
              {checkingUsername && (
                <Loader2 className="absolute right-3 top-3 w-4 h-4 animate-spin text-gray-400" />
              )}
              {!checkingUsername && form.username && usernameAvailable === true && (
                <CheckCircle className="absolute right-3 top-3 w-4 h-4 text-green-500" />
              )}
              {!checkingUsername && form.username && usernameAvailable === false && (
                <AlertCircle className="absolute right-3 top-3 w-4 h-4 text-red-500" />
              )}
            </div>
            {form.username && usernameAvailable === false && (
              <p className="text-xs text-red-500 mt-1">Username already taken</p>
            )}
          </div>

          {/* Password */}
          <div>
            <label className="text-sm font-medium text-gray-700">Password *</label>
            <Input
              type="password"
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
              placeholder="Min. 8 characters"
              className="mt-1"
            />
          </div>

          {/* Confirm Password */}
          <div>
            <label className="text-sm font-medium text-gray-700">Confirm Password *</label>
            <Input
              type="password"
              value={form.confirmPassword}
              onChange={(e) => setForm({ ...form, confirmPassword: e.target.value })}
              placeholder="Re-enter password"
              className={
                form.confirmPassword && form.password !== form.confirmPassword
                  ? 'border-red-500 mt-1'
                  : 'mt-1'
              }
            />
            {form.confirmPassword && form.password !== form.confirmPassword && (
              <p className="text-xs text-red-500 mt-1">Passwords do not match</p>
            )}
          </div>

          {/* Avatar URL (optional) */}
          <div>
            <label className="text-sm font-medium text-gray-700">Profile Photo (optional)</label>
            <Input
              value={form.avatar_url}
              onChange={(e) => setForm({ ...form, avatar_url: e.target.value })}
              placeholder="https://..."
              className="mt-1"
            />
          </div>

          <Button
            onClick={() => claimMutation.mutate()}
            disabled={!canSubmit || claimMutation.isLoading}
            className="w-full bg-gradient-to-r from-[#2BB3BB] to-[#229A9A] hover:from-[#229A9A] hover:to-[#1A8A91] h-12 text-lg font-semibold"
          >
            {claimMutation.isLoading ? (
              <>
                <Loader2 className="w-5 h-5 mr-2 animate-spin" />
                Claiming...
              </>
            ) : (
              <>
                <CheckCircle className="w-5 h-5 mr-2" />
                Claim & Activate Profile
              </>
            )}
          </Button>
        </div>
      </div>
    </div>
  );
}