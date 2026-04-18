import React, { useState } from 'react';
import { base44 } from '@/api/base44Client';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { createPageUrl } from '../utils';
import { Loader2, Shield, ArrowLeft, AlertTriangle, CheckCircle2, Zap } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { toast } from 'sonner';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export default function AdminDiagnostics() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [fixingByteId, setFixingByteId] = useState(null);
  const [selectedChannels, setSelectedChannels] = useState({});

  // Access control: founder only
  const { data: currentUser, isLoading: userLoading } = useQuery({
    queryKey: ['currentUser'],
    queryFn: async () => {
      const user = await base44.auth.me();
      if (user && user.role !== 'founder' && user.role !== 'super_admin') {
        throw new Error('FORBIDDEN');
      }
      return user;
    },
    retry: false,
  });

  // Fetch all channels for dropdown
  const { data: allChannels = [] } = useQuery({
    queryKey: ['allChannels'],
    queryFn: () => base44.entities.AiChannel.list(),
    enabled: !!currentUser,
  });

  // Fetch all bytes and identify issues
  const { data: diagnostics, isLoading: diagnosticsLoading } = useQuery({
    queryKey: ['diagnostics'],
    queryFn: async () => {
      const allBytes = await base44.entities.Byte.list('-created_date', 10000);
      
      const problematicBytes = allBytes.filter(byte => {
        // Missing both channel references
        const missingChannelId = !byte.channel_id || byte.channel_id.trim() === '';
        const missingAiChannelId = !byte.ai_channel_id || byte.ai_channel_id.trim() === '';
        
        return missingChannelId && missingAiChannelId;
      });

      return {
        total_bytes: allBytes.length,
        problematic_bytes: problematicBytes,
        health_percent: allBytes.length > 0 
          ? Math.round(((allBytes.length - problematicBytes.length) / allBytes.length) * 100)
          : 100,
      };
    },
    enabled: !!currentUser,
  });

  // Fix byte by assigning channel
  const fixByteMutation = useMutation({
    mutationFn: async ({ byteId, channelId }) => {
      const channel = allChannels.find(c => c.id === channelId);
      if (!channel) throw new Error('Channel not found');

      await base44.entities.Byte.update(byteId, {
        channel_id: channelId,
        ai_channel_id: channelId,
        user_display_name: channel.display_name,
        user_username: channel.handle,
        user_avatar_url: channel.avatar_url,
        public_url: `/@${channel.handle}/bytes/${byteId}`,
      });

      // Log fix action
      const byte = diagnostics.problematic_bytes.find(b => b.id === byteId);
      await base44.entities.AdminAuditLog.create({
        actor_user_id: currentUser.email,
        action: 'fix_byte_channel_reference',
        target_user_id: byte?.user_id,
        details: {
          byte_id: byteId,
          byte_title: byte?.title,
          assigned_channel_id: channelId,
          assigned_channel_name: channel.display_name,
          timestamp: new Date().toISOString(),
        },
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['diagnostics'] });
      toast.success('✅ Byte channel reference fixed');
      setFixingByteId(null);
    },
    onError: (error) => {
      toast.error('Failed to fix: ' + error.message);
    },
  });

  // Access control
  if (userLoading) {
    return (
      <div className="flex items-center justify-center h-screen">
        <Loader2 className="w-8 h-8 animate-spin text-teal-600" />
      </div>
    );
  }

  if (!currentUser || (currentUser.role !== 'founder' && currentUser.role !== 'super_admin')) {
    return (
      <div className="flex flex-col items-center justify-center h-screen px-4">
        <Shield className="w-16 h-16 text-red-500 mb-4" />
        <h1 className="text-2xl font-bold text-gray-900 mb-2">Access Denied</h1>
        <p className="text-gray-600 mb-6">Founder access required.</p>
        <Button onClick={() => navigate(createPageUrl('Home'))}>Go Home</Button>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <div className="bg-white border-b border-gray-200">
        <div className="max-w-5xl mx-auto px-4 py-4">
          <div className="flex items-center gap-4">
            <button
              onClick={() => navigate(-1)}
              className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
            >
              <ArrowLeft className="w-5 h-5 text-gray-700" />
            </button>
            <div className="flex-1">
              <h1 className="text-2xl font-bold text-gray-900">Admin Diagnostics</h1>
              <p className="text-sm text-gray-600">System health & data integrity checks</p>
            </div>
          </div>
        </div>
      </div>

      {/* Content */}
      <div className="max-w-5xl mx-auto px-4 py-6 space-y-6">
        {diagnosticsLoading ? (
          <div className="flex items-center justify-center h-64">
            <Loader2 className="w-8 h-8 animate-spin text-teal-600" />
          </div>
        ) : (
          <>
            {/* Health Score */}
            <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
              <div className="flex items-center gap-4">
                {diagnostics.health_percent === 100 ? (
                  <CheckCircle2 className="w-12 h-12 text-green-600" />
                ) : (
                  <AlertTriangle className="w-12 h-12 text-yellow-600" />
                )}
                <div className="flex-1">
                  <p className="text-sm text-gray-600">System Health</p>
                  <p className="text-3xl font-bold text-gray-900">
                    {diagnostics.health_percent}%
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-2xl font-bold text-gray-900">
                    {diagnostics.total_bytes}
                  </p>
                  <p className="text-sm text-gray-600">total bytes</p>
                </div>
              </div>
            </div>

            {/* Issues */}
            <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
              <div className="border-b border-gray-200 bg-gray-50 px-6 py-4">
                <h2 className="font-semibold text-gray-900 flex items-center gap-2">
                  <AlertTriangle className="w-5 h-5 text-yellow-600" />
                  Missing Channel References
                  <Badge variant="outline" className="ml-auto">
                    {diagnostics.problematic_bytes.length}
                  </Badge>
                </h2>
              </div>

              {diagnostics.problematic_bytes.length === 0 ? (
                <div className="p-12 text-center">
                  <CheckCircle2 className="w-12 h-12 text-green-600 mx-auto mb-3" />
                  <p className="text-gray-600 font-medium">All bytes have valid channel references</p>
                </div>
              ) : (
                <div className="divide-y divide-gray-200">
                  {diagnostics.problematic_bytes.map((byte) => (
                    <div key={byte.id} className="p-4 hover:bg-gray-50 transition-colors">
                      <div className="flex items-start justify-between gap-4 mb-3">
                        <div className="flex-1 min-w-0">
                          <h3 className="font-semibold text-gray-900 truncate">
                            {byte.title || byte.caption_text?.substring(0, 50) || 'Untitled'}
                          </h3>
                          <p className="text-sm text-gray-600 mt-1">
                            By: {byte.user_display_name || byte.user_id}
                          </p>
                          <div className="flex gap-2 mt-2">
                            {!byte.channel_id && (
                              <Badge variant="outline" className="text-red-700">missing channel_id</Badge>
                            )}
                            {!byte.ai_channel_id && (
                              <Badge variant="outline" className="text-red-700">missing ai_channel_id</Badge>
                            )}
                          </div>
                        </div>
                        <div className="text-sm text-gray-600 flex-shrink-0">
                          ID: {byte.id.substring(0, 8)}...
                        </div>
                      </div>

                      {/* Fix Action */}
                      {fixingByteId === byte.id ? (
                        <div className="space-y-2">
                          <label className="text-sm font-medium text-gray-700">Select Channel to Assign</label>
                          <div className="flex gap-2">
                            <Select
                              value={selectedChannels[byte.id] || ''}
                              onValueChange={(value) => {
                                setSelectedChannels({ ...selectedChannels, [byte.id]: value });
                              }}
                            >
                              <SelectTrigger className="flex-1">
                                <SelectValue placeholder="Choose channel..." />
                              </SelectTrigger>
                              <SelectContent>
                                {allChannels.map((channel) => (
                                  <SelectItem key={channel.id} value={channel.id}>
                                    {channel.display_name} (@{channel.handle})
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                            <Button
                              size="sm"
                              onClick={() => {
                                const channelId = selectedChannels[byte.id];
                                if (channelId) {
                                  fixByteMutation.mutate({ byteId: byte.id, channelId });
                                } else {
                                  toast.error('Please select a channel');
                                }
                              }}
                              disabled={!selectedChannels[byte.id] || fixByteMutation.isPending}
                              className="bg-teal-600 hover:bg-teal-700"
                            >
                              {fixByteMutation.isPending ? (
                                <Loader2 className="w-4 h-4 animate-spin" />
                              ) : (
                                <CheckCircle2 className="w-4 h-4" />
                              )}
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => setFixingByteId(null)}
                            >
                              Cancel
                            </Button>
                          </div>
                        </div>
                      ) : (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => setFixingByteId(byte.id)}
                          className="text-teal-600 border-teal-200 hover:bg-teal-50"
                        >
                          <Zap className="w-4 h-4 mr-1" />
                          Assign Channel
                        </Button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}