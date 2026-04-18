import React from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Copy, Twitter, Facebook, MessageCircle, Mail, Link2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { toast } from 'sonner';

export default function ShareDialog({ isOpen, onClose, shareUrl, byteTitle, onShare }) {
  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      if (onShare) onShare('copy_link');
      toast.success('Link copied to clipboard!');
      onClose();
    } catch (error) {
      toast.error('Failed to copy link');
    }
  };

  const handleShareTwitter = () => {
    const text = `Check out this SoundByte: ${byteTitle || 'Audio content'}`;
    const url = `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}&url=${encodeURIComponent(shareUrl)}`;
    if (onShare) onShare('twitter');
    window.open(url, '_blank');
    onClose();
  };

  const handleShareFacebook = () => {
    const url = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(shareUrl)}`;
    if (onShare) onShare('facebook');
    window.open(url, '_blank');
    onClose();
  };

  const handleShareWhatsApp = () => {
    const text = `Check out this SoundByte: ${shareUrl}`;
    const url = `https://wa.me/?text=${encodeURIComponent(text)}`;
    if (onShare) onShare('whatsapp');
    window.open(url, '_blank');
    onClose();
  };

  const handleShareEmail = () => {
    const subject = `Check out this SoundByte: ${byteTitle || 'Audio content'}`;
    const body = `I thought you might enjoy this:\n\n${shareUrl}`;
    const url = `mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
    if (onShare) onShare('other');
    window.location.href = url;
    onClose();
  };

  const shareOptions = [
    { icon: Copy, label: 'Copy Link', onClick: handleCopyLink, color: 'text-gray-600' },
    { icon: Twitter, label: 'Share on Twitter', onClick: handleShareTwitter, color: 'text-blue-500' },
    { icon: Facebook, label: 'Share on Facebook', onClick: handleShareFacebook, color: 'text-blue-600' },
    { icon: MessageCircle, label: 'Share on WhatsApp', onClick: handleShareWhatsApp, color: 'text-green-600' },
    { icon: Mail, label: 'Share via Email', onClick: handleShareEmail, color: 'text-red-500' },
  ];

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Share this Byte</DialogTitle>
        </DialogHeader>
        <div className="space-y-2 py-4">
          {shareOptions.map((option) => (
            <Button
              key={option.label}
              onClick={option.onClick}
              variant="ghost"
              className="w-full justify-start gap-3 h-12"
            >
              <option.icon className={`w-5 h-5 ${option.color}`} />
              <span>{option.label}</span>
            </Button>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}