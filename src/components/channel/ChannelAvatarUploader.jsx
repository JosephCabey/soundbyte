import React, { useState } from 'react';
import { base44 } from '@/api/base44Client';
import { Upload, Loader2, X, Image as ImageIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { toast } from 'sonner';
import { resolveChannelAvatar } from './resolveChannelAvatar';

export default function ChannelAvatarUploader({ channel, onAvatarUpdated }) {
  const [uploading, setUploading] = useState(false);
  const [previewUrl, setPreviewUrl] = useState(null);

  const handleFileSelect = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Validate file type
    if (!file.type.startsWith('image/')) {
      toast.error('Please select an image file');
      return;
    }

    // Validate file size (max 5MB)
    if (file.size > 5 * 1024 * 1024) {
      toast.error('Image must be smaller than 5MB');
      return;
    }

    // Show preview
    const reader = new FileReader();
    reader.onload = (e) => setPreviewUrl(e.target.result);
    reader.readAsDataURL(file);

    // Upload
    setUploading(true);
    try {
      const response = await base44.integrations.Core.UploadFile({ file });
      const avatarUrl = response.file_url;

      // Update channel
      await base44.entities.AiChannel.update(channel.id, {
        avatar_url: avatarUrl,
        avatar_source: 'uploaded',
        avatar_updated_at: new Date().toISOString(),
        avatar_version: (channel.avatar_version || 1) + 1,
      });

      toast.success('Avatar updated successfully');
      onAvatarUpdated?.();
      setPreviewUrl(null);
    } catch (error) {
      console.error('Avatar upload error:', error);
      toast.error('Failed to upload avatar');
      setPreviewUrl(null);
    } finally {
      setUploading(false);
    }
  };

  const handleResetToDefault = async () => {
    try {
      await base44.entities.AiChannel.update(channel.id, {
        avatar_url: null,
        avatar_source: 'default',
        avatar_updated_at: new Date().toISOString(),
        avatar_version: (channel.avatar_version || 1) + 1,
      });

      toast.success('Avatar reset to default');
      onAvatarUpdated?.();
    } catch (error) {
      console.error('Reset error:', error);
      toast.error('Failed to reset avatar');
    }
  };

  return (
    <div className="space-y-4">
      {/* Current Avatar */}
      <div className="flex items-center gap-4">
        <div className="w-24 h-24 rounded-xl overflow-hidden bg-gray-100 flex-shrink-0">
          <img
            src={previewUrl || resolveChannelAvatar(channel)}
            alt=""
            className="w-full h-full object-cover"
          />
        </div>
        <div className="flex-1">
          <p className="text-sm text-gray-600 mb-2">
            {channel.avatar_source === 'uploaded' && 'Custom uploaded'}
            {channel.avatar_source === 'generated' && 'AI generated'}
            {channel.avatar_source === 'default' && 'Default avatar'}
          </p>
          <div className="flex gap-2">
            <label>
              <input
                type="file"
                accept="image/*"
                onChange={handleFileSelect}
                className="hidden"
                disabled={uploading}
              />
              <Button
                as="span"
                size="sm"
                disabled={uploading}
                className="cursor-pointer"
              >
                {uploading ? (
                  <>
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    Uploading...
                  </>
                ) : (
                  <>
                    <Upload className="w-4 h-4 mr-2" />
                    Upload New
                  </>
                )}
              </Button>
            </label>
            {channel.avatar_source !== 'default' && (
              <Button
                size="sm"
                variant="outline"
                onClick={handleResetToDefault}
                disabled={uploading}
              >
                <X className="w-4 h-4 mr-2" />
                Reset to Default
              </Button>
            )}
          </div>
        </div>
      </div>

      {/* Guidelines */}
      <div className="text-xs text-gray-500 space-y-1">
        <p>• Recommended: 512×512px or larger, square aspect ratio</p>
        <p>• Max file size: 5MB</p>
        <p>• Formats: JPG, PNG, WebP</p>
      </div>
    </div>
  );
}