import React, { useState, useEffect } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Copy, AlertCircle } from 'lucide-react';
import { toast } from 'sonner';
import { getPublicUrl, getPublicBaseUrl } from '../utils/publicUrls';

export default function EditPublicLinkModal({ isOpen, onClose, entity, entityType, onSave }) {
  const [mode, setMode] = useState(entity?.public_url_mode || 'auto');
  const [customUrl, setCustomUrl] = useState(entity?.public_url_override || '');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (isOpen && entity) {
      setMode(entity.public_url_mode || 'auto');
      setCustomUrl(entity.public_url_override || '');
      setError('');
    }
  }, [isOpen, entity]);

  const autoUrl = entity ? getPublicUrl(entityType, { ...entity, public_url_mode: 'auto' }) : '';
  const entityName = entityType === 'channel' ? entity?.display_name : entity?.display_name || entity?.username;

  const validateCustomUrl = (url) => {
    if (!url || url.trim() === '') {
      return 'URL cannot be empty';
    }

    const trimmed = url.trim();

    // Check for dangerous schemes
    if (trimmed.match(/^(javascript|data|vbscript):/i)) {
      return 'Invalid URL scheme';
    }

    // Ensure it's a valid URL
    try {
      const parsed = new URL(trimmed.startsWith('http') ? trimmed : `https://${trimmed}`);
      
      // Enforce soundbyte.cloud domain (optional: allow override for founders)
      if (!parsed.hostname.includes('soundbyte.cloud')) {
        return 'URL must be on soundbyte.cloud domain';
      }

      return null;
    } catch {
      return 'Invalid URL format';
    }
  };

  const handleSave = async () => {
    if (mode === 'custom') {
      const validationError = validateCustomUrl(customUrl);
      if (validationError) {
        setError(validationError);
        return;
      }
    }

    setSaving(true);
    try {
      const updates = {
        public_url_mode: mode,
        public_url_override: mode === 'custom' ? customUrl.trim() : null,
        public_url_effective: getPublicUrl(entityType, {
          ...entity,
          public_url_mode: mode,
          public_url_override: mode === 'custom' ? customUrl.trim() : null,
        }),
      };

      await onSave(updates);
      toast.success('Public link updated');
      onClose();
    } catch (err) {
      toast.error('Failed to save: ' + err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleReset = async () => {
    setSaving(true);
    try {
      const updates = {
        public_url_mode: 'auto',
        public_url_override: null,
        public_url_effective: autoUrl,
      };

      await onSave(updates);
      toast.success('Reverted to auto link');
      onClose();
    } catch (err) {
      toast.error('Failed to reset: ' + err.message);
    } finally {
      setSaving(false);
    }
  };

  const copyAutoUrl = () => {
    navigator.clipboard.writeText(autoUrl);
    toast.success('Auto URL copied');
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Edit Public Link — {entityName}</DialogTitle>
        </DialogHeader>

        <div className="space-y-5 py-4">
          {/* URL Mode Selection */}
          <div className="space-y-3">
            <Label className="text-sm font-semibold">URL Mode</Label>
            
            <div className="space-y-2">
              <label className="flex items-start gap-3 p-3 border rounded-lg cursor-pointer hover:bg-gray-50 transition-colors">
                <input
                  type="radio"
                  name="url_mode"
                  value="auto"
                  checked={mode === 'auto'}
                  onChange={(e) => {
                    setMode(e.target.value);
                    setError('');
                  }}
                  className="mt-1"
                />
                <div className="flex-1">
                  <div className="font-medium text-sm">✅ Auto (recommended)</div>
                  <div className="text-xs text-gray-600">Generated automatically by the system</div>
                </div>
              </label>

              <label className="flex items-start gap-3 p-3 border rounded-lg cursor-pointer hover:bg-gray-50 transition-colors">
                <input
                  type="radio"
                  name="url_mode"
                  value="custom"
                  checked={mode === 'custom'}
                  onChange={(e) => {
                    setMode(e.target.value);
                    setError('');
                  }}
                  className="mt-1"
                />
                <div className="flex-1">
                  <div className="font-medium text-sm">Custom override</div>
                  <div className="text-xs text-gray-600">Use your own custom link</div>
                </div>
              </label>
            </div>
          </div>

          {/* Auto Preview */}
          {mode === 'auto' && (
            <div className="space-y-2">
              <Label className="text-sm font-semibold">Auto Generated URL (Preview)</Label>
              <div className="flex gap-2">
                <Input
                  value={autoUrl}
                  readOnly
                  className="flex-1 bg-gray-50 font-mono text-sm"
                />
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  onClick={copyAutoUrl}
                >
                  <Copy className="w-4 h-4" />
                </Button>
              </div>
            </div>
          )}

          {/* Custom URL Input */}
          {mode === 'custom' && (
            <div className="space-y-2">
              <Label className="text-sm font-semibold">Custom URL</Label>
              <Input
                type="text"
                value={customUrl}
                onChange={(e) => {
                  setCustomUrl(e.target.value);
                  setError('');
                }}
                placeholder={`https://soundbyte.cloud/@${entity?.handle || 'handle'}`}
                className={error ? 'border-red-500' : ''}
              />
              {error && (
                <div className="flex items-center gap-2 text-xs text-red-600">
                  <AlertCircle className="w-4 h-4" />
                  <span>{error}</span>
                </div>
              )}
              <p className="text-xs text-gray-500">
                Must be a valid HTTPS URL on soundbyte.cloud domain
              </p>
            </div>
          )}
        </div>

        <DialogFooter className="flex justify-between">
          <div>
            {(entity?.public_url_mode === 'custom' || mode === 'custom') && (
              <Button
                type="button"
                variant="ghost"
                onClick={handleReset}
                disabled={saving}
              >
                Reset to Auto
              </Button>
            )}
          </div>
          <div className="flex gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              disabled={saving}
            >
              Cancel
            </Button>
            <Button
              onClick={handleSave}
              disabled={saving}
            >
              {saving ? 'Saving...' : 'Save'}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}