import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Eye, Search, Users, Globe, Shield, CheckCircle2, ArrowRight, Loader2, AlertTriangle } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useNavigate } from 'react-router-dom';
import { createPageUrl } from '../utils';
import { toast } from 'sonner';
import { motion } from 'framer-motion';

export default function PreviewMode() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [searchQuery, setSearchQuery] = useState('');
  const [allowActions, setAllowActions] = useState(false);
  const [sandboxPublish, setSandboxPublish] = useState(true);
  const [showActionsConfirm, setShowActionsConfirm] = useState(false);
  const [pendingUser, setPendingUser] = useState(null);

  const { data: currentUser } = useQuery({
    queryKey: ['currentUser'],
    queryFn: () => base44.auth.me(),
  });

  const { data: allUsers } = useQuery({
    queryKey: ['allUsers'],
    queryFn: async () => {
      const users = await base44.entities.User.list('-created_date', 50);
      return users;
    },
    enabled: currentUser?.role === 'admin',
  });

  const { data: userProfiles } = useQuery({
    queryKey: ['userProfiles'],
    queryFn: async () => {
      return base44.entities.UserProfile.list('-created_date', 50);
    },
    enabled: currentUser?.role === 'admin',
  });

  const filteredUsers = allUsers?.filter(user => {
    if (!searchQuery) return true;
    const query = searchQuery.toLowerCase();
    const profile = userProfiles?.find(p => p.user_email === user.email);
    return (
      user.email.toLowerCase().includes(query) ||
      user.full_name?.toLowerCase().includes(query) ||
      profile?.username?.toLowerCase().includes(query) ||
      profile?.display_name?.toLowerCase().includes(query)
    );
  });

  const startPublicPreview = () => {
    localStorage.setItem('preview_mode', JSON.stringify({
      mode: 'public',
      started_at: new Date().toISOString(),
      founder_id: currentUser.email,
    }));
    
    toast.success('Public preview mode activated');
    navigate(createPageUrl('Home'));
    window.location.reload();
  };

  const startImpersonation = (targetUser) => {
    if (allowActions) {
      // Show confirmation for actions
      setPendingUser(targetUser);
      setShowActionsConfirm(true);
    } else {
      proceedWithImpersonation(targetUser);
    }
  };

  const proceedWithImpersonation = (targetUser) => {
    const session = {
      mode: 'impersonate',
      target_user_id: targetUser.email,
      target_user_name: targetUser.full_name,
      founder_id: currentUser.email,
      allow_actions: allowActions,
      sandbox_publish: sandboxPublish,
      started_at: new Date().toISOString(),
    };
    
    localStorage.setItem('preview_mode', JSON.stringify(session));
    
    // Log impersonation session
    base44.entities.AdminAuditLog.create({
      actor_user_id: currentUser.email,
      action: 'start_impersonation',
      target_user_id: targetUser.email,
      details: {
        allow_actions: allowActions,
        sandbox_publish: sandboxPublish,
        timestamp: new Date().toISOString(),
      },
    }).catch(console.error);
    
    toast.success(`Now previewing as ${targetUser.full_name || targetUser.email}`);
    navigate(createPageUrl('Home'));
    window.location.reload();
  };

  if (currentUser?.role !== 'admin') {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Shield className="w-5 h-5 text-red-600" />
              Access Denied
            </CardTitle>
            <CardDescription>This feature is only available to founders</CardDescription>
          </CardHeader>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-50 to-gray-100 p-6">
      <div className="max-w-4xl mx-auto space-y-6">
        <div>
          <h1 className="text-3xl font-bold text-gray-900 flex items-center gap-3">
            <Eye className="w-8 h-8 text-[#2FB6B2]" />
            Preview & Impersonation
          </h1>
          <p className="text-gray-600 mt-2">
            Test the app from different perspectives to identify bugs and improve the user experience
          </p>
        </div>

        {/* Public Preview Mode */}
        <Card className="border-2 border-[#2FB6B2]">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Globe className="w-5 h-5 text-[#2FB6B2]" />
              Public Preview Mode
            </CardTitle>
            <CardDescription>
              Experience the app as a completely logged-out guest user - tests signup flow and auth gating
            </CardDescription>
            </CardHeader>
            <CardContent>
            <div className="space-y-4">
              <div className="bg-blue-50 rounded-lg p-4 text-sm text-blue-900">
                <p className="font-semibold mb-2">What this does:</p>
                <ul className="space-y-1 ml-4 list-disc">
                  <li>Simulates logged-out guest experience</li>
                  <li>Gates privileged actions behind signup/login</li>
                  <li>Tests the complete authentication flow</li>
                  <li>Validates that public feed works for guests</li>
                  <li>Returns to previous context after auth</li>
                </ul>
              </div>
              <Button
                onClick={startPublicPreview}
                className="w-full bg-[#2FB6B2] hover:bg-[#229A9A]"
                size="lg"
              >
                <Eye className="w-4 h-4 mr-2" />
                Start Public Preview
                <ArrowRight className="w-4 h-4 ml-2" />
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* Impersonate User */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Users className="w-5 h-5 text-purple-600" />
              Impersonate User
            </CardTitle>
            <CardDescription>
              View the app as a specific user to debug their experience
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              <div className="bg-amber-50 rounded-lg p-4 text-sm text-amber-900">
                <p className="font-semibold mb-2">Safety features:</p>
                <ul className="space-y-1 ml-4 list-disc">
                  <li>Read-only by default (can be overridden)</li>
                  <li>All sessions are logged</li>
                  <li>Persistent banner shows who you're previewing as</li>
                  <li>One-click exit to return to founder mode</li>
                </ul>
              </div>

              {/* Actions Toggle */}
              <div className="space-y-3">
                <div className="flex items-center justify-between p-4 bg-gray-50 rounded-lg">
                  <div>
                    <p className="font-semibold text-sm">Allow Actions</p>
                    <p className="text-xs text-gray-600">Enable posting, editing, and deleting as this user</p>
                  </div>
                  <button
                    onClick={() => setAllowActions(!allowActions)}
                    className={`w-12 h-6 rounded-full transition-colors ${
                      allowActions ? 'bg-orange-600' : 'bg-gray-300'
                    }`}
                  >
                    <div className={`w-5 h-5 bg-white rounded-full shadow-sm transition-transform ${
                      allowActions ? 'translate-x-6' : 'translate-x-0.5'
                    }`} />
                  </button>
                </div>

                {/* Sandbox Publish Toggle */}
                {allowActions && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    className="flex items-center justify-between p-4 bg-blue-50 rounded-lg border border-blue-200"
                  >
                    <div>
                      <p className="font-semibold text-sm text-blue-900">Sandbox Publish</p>
                      <p className="text-xs text-blue-700">Test posts won't appear in public feeds</p>
                    </div>
                    <button
                      onClick={() => setSandboxPublish(!sandboxPublish)}
                      className={`w-12 h-6 rounded-full transition-colors ${
                        sandboxPublish ? 'bg-blue-600' : 'bg-gray-300'
                      }`}
                    >
                      <div className={`w-5 h-5 bg-white rounded-full shadow-sm transition-transform ${
                        sandboxPublish ? 'translate-x-6' : 'translate-x-0.5'
                      }`} />
                    </button>
                  </motion.div>
                )}
              </div>

              {/* User Search */}
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                <Input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search by email, name, or username..."
                  className="pl-10"
                />
              </div>

              {/* User List */}
              <div className="space-y-2 max-h-96 overflow-y-auto">
                {filteredUsers?.map((user) => {
                  const profile = userProfiles?.find(p => p.user_email === user.email);
                  return (
                    <motion.button
                      key={user.email}
                      onClick={() => startImpersonation(user)}
                      whileHover={{ scale: 1.01 }}
                      whileTap={{ scale: 0.99 }}
                      className="w-full text-left p-4 bg-white rounded-lg border border-gray-200 hover:border-purple-400 hover:bg-purple-50/50 transition-all"
                    >
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-full bg-gradient-to-br from-[#2FB6B2] to-[#229A9A] flex items-center justify-center">
                          {profile?.avatar_url ? (
                            <img src={profile.avatar_url} alt="" className="w-full h-full rounded-full object-cover" />
                          ) : (
                            <span className="text-white font-semibold">
                              {(profile?.display_name || user.full_name || user.email)[0].toUpperCase()}
                            </span>
                          )}
                        </div>
                        <div className="flex-1">
                          <p className="font-semibold text-gray-900">
                            {profile?.display_name || user.full_name || 'User'}
                          </p>
                          <p className="text-sm text-gray-600">
                            @{profile?.username || user.email.split('@')[0]} • {user.email}
                          </p>
                        </div>
                        <ArrowRight className="w-4 h-4 text-gray-400" />
                      </div>
                    </motion.button>
                  );
                })}
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Actions Confirmation Dialog */}
        <Dialog open={showActionsConfirm} onOpenChange={setShowActionsConfirm}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <AlertTriangle className="w-5 h-5 text-orange-600" />
                Confirm Actions
              </DialogTitle>
              <DialogDescription>
                You are about to take actions as <strong>{pendingUser?.full_name || pendingUser?.email}</strong>.
                This includes posting, editing, and deleting content on their behalf.
              </DialogDescription>
            </DialogHeader>
            
            {sandboxPublish && (
              <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
                <div className="flex items-start gap-2">
                  <Shield className="w-5 h-5 text-blue-600 flex-shrink-0 mt-0.5" />
                  <div>
                    <p className="text-sm font-semibold text-blue-900">Sandbox Mode Enabled</p>
                    <p className="text-xs text-blue-700 mt-1">
                      Published content will be marked as test and won't appear in public feeds or analytics.
                    </p>
                  </div>
                </div>
              </div>
            )}

            <DialogFooter>
              <Button
                variant="outline"
                onClick={() => {
                  setShowActionsConfirm(false);
                  setPendingUser(null);
                }}
              >
                Cancel
              </Button>
              <Button
                onClick={() => {
                  setShowActionsConfirm(false);
                  proceedWithImpersonation(pendingUser);
                }}
                className="bg-orange-600 hover:bg-orange-700"
              >
                I Understand, Proceed
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    </div>
  );
}