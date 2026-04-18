import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';
import { useNavigate } from 'react-router-dom';
import { createPageUrl } from '../utils';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { ArrowLeft, Copy, Mail, CheckCircle, Clock, XCircle, Loader2 } from 'lucide-react';
import InviteUserDialog from '../components/admin/InviteUserDialog';

export default function InviteManagement() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [copiedToken, setCopiedToken] = useState(null);

  const { data: user } = useQuery({
    queryKey: ['currentUser'],
    queryFn: () => base44.auth.me(),
  });

  const { data: pendingUsers, isLoading } = useQuery({
    queryKey: ['pendingUsers'],
    queryFn: () => base44.entities.PendingUser.list('-created_date'),
    enabled: user?.role === 'admin',
  });

  const { data: claimTokens } = useQuery({
    queryKey: ['claimTokens'],
    queryFn: () => base44.entities.ClaimToken.list(),
    enabled: user?.role === 'admin',
  });

  const resendInviteMutation = useMutation({
    mutationFn: async (email) => {
      await base44.functions.invoke('inviteUser', { 
        first_name: pendingUsers.find(p => p.email === email)?.first_name,
        last_name: pendingUsers.find(p => p.email === email)?.last_name,
        email,
        role: pendingUsers.find(p => p.email === email)?.role,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['claimTokens'] });
      alert('✅ Invite resent successfully');
    },
  });

  if (user?.role !== 'admin') {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <p className="text-gray-600">Access denied. Founders only.</p>
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-[#2BB3BB]" />
      </div>
    );
  }

  const getTokenForUser = (email) => {
    return claimTokens?.find(t => t.email === email && !t.used);
  };

  const copyClaimLink = (token) => {
    const link = `${window.location.origin}/claim-profile?token=${token}`;
    navigator.clipboard.writeText(link);
    setCopiedToken(token);
    setTimeout(() => setCopiedToken(null), 2000);
  };

  const getStatusBadge = (status) => {
    switch (status) {
      case 'pending':
        return <Badge variant="outline" className="bg-yellow-50 text-yellow-700 border-yellow-200"><Clock className="w-3 h-3 mr-1" />Pending</Badge>;
      case 'claimed':
        return <Badge className="bg-green-50 text-green-700 border-green-200"><CheckCircle className="w-3 h-3 mr-1" />Claimed</Badge>;
      case 'expired':
        return <Badge variant="outline" className="bg-gray-50 text-gray-600"><XCircle className="w-3 h-3 mr-1" />Expired</Badge>;
      default:
        return <Badge variant="outline">{status}</Badge>;
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 p-6">
      <div className="max-w-6xl mx-auto">
        <Button
          variant="ghost"
          onClick={() => navigate(createPageUrl('FoundersDashboard'))}
          className="mb-4"
        >
          <ArrowLeft className="w-4 h-4 mr-2" />
          Back to Dashboard
        </Button>

        <div className="flex items-center justify-between mb-8">
          <div>
            <h1 className="text-3xl font-bold text-gray-900">Invite Management</h1>
            <p className="text-gray-600 mt-1">Manage invitations and referral links</p>
          </div>
          <InviteUserDialog />
        </div>

        {/* Stats Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-gray-500">Total Invites</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-3xl font-bold text-gray-900">{pendingUsers?.length || 0}</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-gray-500">Pending</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-3xl font-bold text-yellow-600">
                {pendingUsers?.filter(p => p.status === 'pending').length || 0}
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-gray-500">Claimed</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-3xl font-bold text-green-600">
                {pendingUsers?.filter(p => p.status === 'claimed').length || 0}
              </p>
            </CardContent>
          </Card>
        </div>

        {/* Invites Table */}
        <Card>
          <CardHeader>
            <CardTitle>Active Invitations</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              {!pendingUsers || pendingUsers.length === 0 ? (
                <div className="text-center py-12 text-gray-500">
                  <Mail className="w-12 h-12 mx-auto mb-4 text-gray-300" />
                  <p>No invitations yet</p>
                  <p className="text-sm mt-1">Click "Invite User" to get started</p>
                </div>
              ) : (
                pendingUsers.map((pendingUser) => {
                  const token = getTokenForUser(pendingUser.email);
                  const isExpired = token && new Date(token.expires_at) < new Date();

                  return (
                    <div
                      key={pendingUser.id}
                      className="flex items-center justify-between p-4 border border-gray-200 rounded-lg hover:border-gray-300 transition-colors"
                    >
                      <div className="flex-1">
                        <div className="flex items-center gap-3 mb-2">
                          <h3 className="font-semibold text-gray-900">
                            {pendingUser.first_name} {pendingUser.last_name}
                          </h3>
                          {getStatusBadge(pendingUser.status)}
                          <Badge variant="secondary">{pendingUser.role}</Badge>
                        </div>
                        <p className="text-sm text-gray-600">{pendingUser.email}</p>
                        <div className="flex items-center gap-4 mt-2 text-xs text-gray-500">
                          <span>Invited by: {pendingUser.invited_by}</span>
                          <span>•</span>
                          <span>{new Date(pendingUser.created_date).toLocaleDateString()}</span>
                          {token && (
                            <>
                              <span>•</span>
                              <span>Expires: {new Date(token.expires_at).toLocaleDateString()}</span>
                            </>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        {token && !token.used && !isExpired && (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => copyClaimLink(token.token)}
                          >
                            {copiedToken === token.token ? (
                              <>
                                <CheckCircle className="w-4 h-4 mr-2" />
                                Copied!
                              </>
                            ) : (
                              <>
                                <Copy className="w-4 h-4 mr-2" />
                                Copy Link
                              </>
                            )}
                          </Button>
                        )}
                        
                        {pendingUser.status === 'pending' && (isExpired || !token) && (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => resendInviteMutation.mutate(pendingUser.email)}
                            disabled={resendInviteMutation.isPending}
                          >
                            <Mail className="w-4 h-4 mr-2" />
                            Resend
                          </Button>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}