import React, { useState } from 'react';
import { base44 } from '@/api/base44Client';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Loader2, AlertTriangle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { toast } from 'sonner';

export default function ReassignChannelModal({ byte, isOpen, onClose, currentUser }) {
  const queryClient = useQueryClient();
  const [selectedChannelId, setSelectedChannelId] = useState('');
  const [confirmText, setConfirmText] = useState('');

  // Fetch all channels
  const { data: channels, isLoading: channelsLoading } = useQuery({
    queryKey: ['allChannels'],
    queryFn: () => base44.entities.AiChannel.list('-created_date', 1000),
    enabled: isOpen,
  });

  // Get current channel
  const currentChannelId = byte.channel_id || byte.ai_channel_id;
  const currentChannel = channels?.find(c => c.id === currentChannelId);

  // Reassign mutation
  const reassignMutation = useMutation({
    mutationFn: async () => {
      const selectedChannel = channels.find(c => c.id === selectedChannelId);
      
      // CRITICAL: Update ALL fields that PublicHandle queries by
      await base44.entities.Byte.update(byte.id, {
        // Ownership fields - CRITICAL for feed routing
        ownerType: 'channel',
        ownerHandle: selectedChannel.handle,
        ownerUserId: null,
        
        // Channel identity fields (REQUIRED for feed routing)
        channel_id: selectedChannelId,
        ai_channel_id: selectedChannelId,
        channel_name: selectedChannel.display_name,
        channel_handle: selectedChannel.handle,
        handle: selectedChannel.handle, // CRITICAL: PublicHandle queries by this
        
        // Ownership tracking
        published_as: 'channel',
        original_channel_id: currentChannelId,
        rerouted_by: currentUser.email,
        rerouted_at: new Date().toISOString(),
        
        // Author metadata (displayed as channel)
        user_display_name: selectedChannel.display_name,
        user_username: selectedChannel.handle,
        user_avatar_url: selectedChannel.avatar_url,
        
        // Public URL
        public_url: `/PublicHandle?handle=${selectedChannel.handle}&byteId=${byte.id}`,
        
        // Preserve existing values
        status: 'published',
        visibility: 'public',
        // publishedAt is NOT modified - preserved as-is
      });

      // Log reassignment action for audit trail
      await base44.entities.AdminAuditLog.create({
        actor_user_id: currentUser.email,
        action: 'reassign_byte_channel',
        target_user_id: byte.user_id,
        details: {
          byte_id: byte.id,
          byte_title: byte.title || byte.caption_text?.slice(0, 50),
          from_channel_id: currentChannelId,
          from_channel_name: currentChannel?.display_name,
          to_channel_id: selectedChannelId,
          to_channel_name: selectedChannel.display_name,
          to_channel_handle: selectedChannel.handle,
          preserved_published_at: byte.publishedAt,
          timestamp: new Date().toISOString(),
        },
      });

      return { channelHandle: selectedChannel.handle };
    },
    onSuccess: (data) => {
      // Invalidate all byte-related queries
      queryClient.invalidateQueries({ queryKey: ['bytes'] });
      queryClient.invalidateQueries({ queryKey: ['byte'] });
      queryClient.invalidateQueries({ queryKey: ['userBytes'] });
      queryClient.invalidateQueries({ queryKey: ['userPublicBytes'] });
      queryClient.invalidateQueries({ queryKey: ['channelBytes'] });
      
      // Invalidate channel-related queries
      queryClient.invalidateQueries({ queryKey: ['aiChannel'] });
      queryClient.invalidateQueries({ queryKey: ['allAiChannels'] });
      
      // Invalidate profile/user queries
      queryClient.invalidateQueries({ queryKey: ['userProfile'] });
      queryClient.invalidateQueries({ queryKey: ['allUsers'] });
      
      toast.success(`Moved to @${data.channelHandle}. It will no longer appear on your profile.`, {
        action: {
          label: 'View on Channel',
          onClick: () => window.location.href = `/PublicHandle?handle=${data.channelHandle}`,
        },
        duration: 5000,
      });
      onClose();
      
      // Refresh page after short delay to ensure feed updates
      setTimeout(() => {
        queryClient.invalidateQueries();
      }, 500);
    },
    onError: (error) => {
      toast.error('Failed to reassign byte: ' + error.message);
    },
  });

  const handleConfirm = () => {
    if (confirmText.toLowerCase() !== 'reassign') {
      toast.error('Please type "reassign" to confirm');
      return;
    }
    reassignMutation.mutate();
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Reassign Byte to Channel</DialogTitle>
          <DialogDescription>
            Transfer this byte to a different channel. This action is logged.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-4">
          {/* Current Channel */}
          <div>
            <label className="text-sm font-medium text-gray-700 mb-2 block">Current Channel</label>
            <div className="flex items-center gap-3 p-3 bg-gray-50 rounded-lg">
              {currentChannel ? (
                <>
                  <div className="w-10 h-10 rounded-lg overflow-hidden bg-gradient-to-br from-teal-400 to-teal-600 flex items-center justify-center">
                    {currentChannel.avatar_url ? (
                      <img src={currentChannel.avatar_url} alt="" className="w-full h-full object-cover" />
                    ) : (
                      <span className="text-white text-sm font-bold">
                        {currentChannel.display_name?.[0]?.toUpperCase()}
                      </span>
                    )}
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-gray-900">{currentChannel.display_name}</p>
                    <p className="text-xs text-gray-500">@{currentChannel.handle}</p>
                  </div>
                </>
              ) : (
                <p className="text-sm text-gray-500">No channel assigned</p>
              )}
            </div>
          </div>

          {/* New Channel */}
          <div>
            <label className="text-sm font-medium text-gray-700 mb-2 block">Reassign to Channel</label>
            {channelsLoading ? (
              <div className="flex items-center justify-center p-4">
                <Loader2 className="w-5 h-5 animate-spin text-teal-600" />
              </div>
            ) : (
              <Select value={selectedChannelId} onValueChange={setSelectedChannelId}>
                <SelectTrigger>
                  <SelectValue placeholder="Select channel..." />
                </SelectTrigger>
                <SelectContent>
                  {channels?.map((channel) => (
                    <SelectItem key={channel.id} value={channel.id}>
                      <div className="flex items-center gap-2">
                        <span>{channel.display_name}</span>
                        <span className="text-xs text-gray-500">@{channel.handle}</span>
                      </div>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </div>

          {/* Warning */}
          <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-3 flex gap-2">
            <AlertTriangle className="w-5 h-5 text-yellow-600 flex-shrink-0 mt-0.5" />
            <div className="text-xs text-yellow-800">
              <p className="font-semibold mb-1">What will be preserved:</p>
              <ul className="list-disc list-inside space-y-0.5">
                <li>Audio file & URL</li>
                <li>Cover art & metadata</li>
                <li>Script & caption</li>
                <li><strong>Published date (unchanged)</strong></li>
                <li>Engagement stats (likes, plays, comments)</li>
              </ul>
              <p className="font-semibold mt-2 mb-1">What will change:</p>
              <ul className="list-disc list-inside space-y-0.5">
                <li>Author display (new channel)</li>
                <li>Public URL (new handle)</li>
                <li>Channel association</li>
              </ul>
            </div>
          </div>

          {/* Confirmation */}
          <div>
            <label className="text-sm font-medium text-gray-700 mb-2 block">
              Type "reassign" to confirm
            </label>
            <input
              type="text"
              value={confirmText}
              onChange={(e) => setConfirmText(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500"
              placeholder="reassign"
            />
          </div>
        </div>

        <div className="flex gap-3">
          <Button
            variant="outline"
            onClick={onClose}
            className="flex-1"
            disabled={reassignMutation.isPending}
          >
            Cancel
          </Button>
          <Button
            onClick={handleConfirm}
            disabled={!selectedChannelId || confirmText.toLowerCase() !== 'reassign' || reassignMutation.isPending}
            className="flex-1 bg-teal-600 hover:bg-teal-700"
          >
            {reassignMutation.isPending ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              'Reassign Byte'
            )}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}