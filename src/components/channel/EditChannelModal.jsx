import React, { useState } from 'react';
import { base44 } from '@/api/base44Client';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Loader2, Upload, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { toast } from 'sonner';

export default function EditChannelModal({ channel, isOpen, onClose }) {
  const queryClient = useQueryClient();
  const [description, setDescription] = useState(channel?.description || '');
  const [avatarFile, setAvatarFile] = useState(null);
  const [bannerFile, setBannerFile] = useState(null);
  const [avatarPreview, setAvatarPreview] = useState(channel?.avatar_url || '');
  const [bannerPreview, setBannerPreview] = useState(channel?.cover_url || '');
  const [uploading, setUploading] = useState(false);

  const updateChannelMutation = useMutation({
    mutationFn: async (data) => {
      await base44.entities.AiChannel.update(channel.id, data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['aiChannel'] });
      queryClient.invalidateQueries({ queryKey: ['channel'] });
      queryClient.invalidateQueries({ queryKey: ['userChannels'] });
      queryClient.invalidateQueries({ queryKey: ['allChannels'] });
      toast.success('Channel updated');
      onClose();
    },
    onError: (error) => {
      toast.error('Failed to update: ' + error.message);
    },
  });

  const handleAvatarSelect = (e) => {
    const file = e.target.files?.[0];
    if (file) {
      setAvatarFile(file);
      setAvatarPreview(URL.createObjectURL(file));
    }
  };

  const handleBannerSelect = (e) => {
    const file = e.target.files?.[0];
    if (file) {
      setBannerFile(file);
      setBannerPreview(URL.createObjectURL(file));
    }
  };

  const handleSave = async () => {
    try {
      setUploading(true);
      const updates = { description };

      // Upload avatar if changed
      if (avatarFile) {
        const avatarResponse = await base44.integrations.Core.UploadFile({ file: avatarFile });
        updates.avatar_url = avatarResponse.file_url;
      }

      // Upload banner if changed
      if (bannerFile) {
        const bannerResponse = await base44.integrations.Core.UploadFile({ file: bannerFile });
        updates.cover_url = bannerResponse.file_url;
      }

      updateChannelMutation.mutate(updates);
    } catch (error) {
      toast.error('Upload failed: ' + error.message);
    } finally {
      setUploading(false);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Edit Channel</DialogTitle>
        </DialogHeader>

        <div className="space-y-6 py-4">
          {/* Banner Upload */}
          <div>
            <label className="text-sm font-medium text-gray-700 mb-2 block">Banner</label>
            <div className="relative w-full h-32 bg-gray-100 rounded-lg overflow-hidden">
              {bannerPreview ? (
                <img src={bannerPreview} alt="Banner" className="w-full h-full object-cover" />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-gray-400">
                  <Upload className="w-8 h-8" />
                </div>
              )}
              <input
                type="file"
                accept="image/*"
                onChange={handleBannerSelect}
                className="absolute inset-0 opacity-0 cursor-pointer"
              />
              {bannerPreview && (
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    setBannerFile(null);
                    setBannerPreview('');
                  }}
                  className="absolute top-2 right-2 p-1 bg-black/50 rounded-full text-white hover:bg-black/70"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
            <p className="text-xs text-gray-500 mt-1">Click to upload (16:9 recommended)</p>
          </div>

          {/* Avatar Upload */}
          <div>
            <label className="text-sm font-medium text-gray-700 mb-2 block">Avatar</label>
            <div className="flex items-center gap-4">
              <div className="relative w-24 h-24 bg-gray-100 rounded-full overflow-hidden">
                {avatarPreview ? (
                  <img src={avatarPreview} alt="Avatar" className="w-full h-full object-cover" />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-gray-400">
                    <Upload className="w-6 h-6" />
                  </div>
                )}
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleAvatarSelect}
                  className="absolute inset-0 opacity-0 cursor-pointer"
                />
                {avatarPreview && (
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      setAvatarFile(null);
                      setAvatarPreview('');
                    }}
                    className="absolute top-1 right-1 p-1 bg-black/50 rounded-full text-white hover:bg-black/70"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>
              <p className="text-xs text-gray-500">Click to upload</p>
            </div>
          </div>

          {/* Description */}
          <div>
            <label className="text-sm font-medium text-gray-700 mb-2 block">Description</label>
            <Textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe your channel..."
              rows={4}
              className="resize-none"
            />
          </div>
        </div>

        <div className="flex gap-3">
          <Button
            variant="outline"
            onClick={onClose}
            className="flex-1"
            disabled={uploading || updateChannelMutation.isPending}
          >
            Cancel
          </Button>
          <Button
            onClick={handleSave}
            disabled={uploading || updateChannelMutation.isPending}
            className="flex-1 bg-teal-600 hover:bg-teal-700"
          >
            {uploading || updateChannelMutation.isPending ? (
              <>
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                Saving...
              </>
            ) : (
              'Save Changes'
            )}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}