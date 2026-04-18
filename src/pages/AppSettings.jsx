import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';
import { useNavigate } from 'react-router-dom';
import { createPageUrl } from '../utils';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { Input } from '@/components/ui/input';
import { Slider } from '@/components/ui/slider';
import { ArrowLeft, Save, Loader2 } from 'lucide-react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';

export default function AppSettings() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  
  const [settings, setSettings] = useState({
    ai_auto_publish: false,
    default_byte_length: 45,
    max_bytes_per_day: 3,
    require_approval: true,
    autoplay_bytes: true,
    default_feed_type: 'personalized',
    allow_explicit: false,
    profanity_threshold: 50,
    sensitive_handling: 'warn',
    enable_new_channels: true,
    enable_voice_previews: true,
    enable_recording: true,
  });

  const { data: user } = useQuery({
    queryKey: ['currentUser'],
    queryFn: () => base44.auth.me(),
  });

  const { data: appSettings, isLoading } = useQuery({
    queryKey: ['appSettings'],
    queryFn: async () => {
      const allSettings = await base44.entities.AppSettings.list();
      const settingsMap = {};
      allSettings.forEach(s => {
        try {
          settingsMap[s.setting_key] = JSON.parse(s.value);
        } catch {
          settingsMap[s.setting_key] = s.value;
        }
      });
      return settingsMap;
    },
    enabled: user?.role === 'admin',
  });

  // Apply loaded settings when data arrives
  React.useEffect(() => {
    if (appSettings) {
      setSettings(prev => ({ ...prev, ...appSettings }));
    }
  }, [appSettings]);

  const saveSettingsMutation = useMutation({
    mutationFn: async () => {
      // Fetch all existing settings once
      const allExisting = await base44.entities.AppSettings.list();
      const existingMap = {};
      allExisting.forEach(s => { existingMap[s.setting_key] = s; });

      for (const [key, value] of Object.entries(settings)) {
        const category = 
          ['ai_auto_publish', 'default_byte_length', 'max_bytes_per_day', 'require_approval'].includes(key) ? 'ai_content' :
          ['autoplay_bytes', 'default_feed_type', 'allow_explicit'].includes(key) ? 'user_experience' :
          ['profanity_threshold', 'sensitive_handling'].includes(key) ? 'safety' :
          'features';

        if (existingMap[key]) {
          await base44.entities.AppSettings.update(existingMap[key].id, {
            value: JSON.stringify(value),
            last_updated_by: user.email,
          });
        } else {
          await base44.entities.AppSettings.create({
            setting_key: key,
            category,
            value: JSON.stringify(value),
            last_updated_by: user.email,
          });
        }
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['appSettings'] });
      alert('✅ Settings saved successfully');
    },
    onError: (error) => {
      alert('❌ Failed to save settings: ' + error.message);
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
        <Loader2 className="w-8 h-8 animate-spin text-purple-600" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 p-6">
      <div className="max-w-4xl mx-auto">
        <Button
          variant="ghost"
          onClick={() => navigate(createPageUrl('FoundersDashboard'))}
          className="mb-4"
        >
          <ArrowLeft className="w-4 h-4 mr-2" />
          Back to Dashboard
        </Button>

        <div className="flex items-center justify-between mb-8">
          <h1 className="text-3xl font-bold text-gray-900">App Settings</h1>
          <Button
            onClick={() => saveSettingsMutation.mutate()}
            disabled={saveSettingsMutation.isLoading}
            className="bg-purple-600 hover:bg-purple-700"
          >
            {saveSettingsMutation.isLoading ? (
              <Loader2 className="w-4 h-4 mr-2 animate-spin" />
            ) : (
              <Save className="w-4 h-4 mr-2" />
            )}
            Save All Changes
          </Button>
        </div>

        <Tabs defaultValue="ai">
          <TabsList className="mb-6">
            <TabsTrigger value="ai">AI & Content</TabsTrigger>
            <TabsTrigger value="ux">User Experience</TabsTrigger>
            <TabsTrigger value="safety">Safety</TabsTrigger>
            <TabsTrigger value="features">Features</TabsTrigger>
          </TabsList>

          <TabsContent value="ai" className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle>AI Publishing</CardTitle>
                <CardDescription>Control how AI-generated content is published</CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="font-medium text-gray-900">Auto-Publish AI Bytes</p>
                    <p className="text-sm text-gray-500">Automatically publish approved AI content</p>
                  </div>
                  <Switch
                    checked={settings.ai_auto_publish}
                    onCheckedChange={(checked) => setSettings({ ...settings, ai_auto_publish: checked })}
                  />
                </div>

                <div className="flex items-center justify-between">
                  <div>
                    <p className="font-medium text-gray-900">Require Human Approval</p>
                    <p className="text-sm text-gray-500">All AI bytes need manual review</p>
                  </div>
                  <Switch
                    checked={settings.require_approval}
                    onCheckedChange={(checked) => setSettings({ ...settings, require_approval: checked })}
                  />
                </div>

                <div>
                  <label className="font-medium text-gray-900 block mb-2">
                    Default Byte Length (seconds)
                  </label>
                  <Input
                    type="number"
                    value={settings.default_byte_length}
                    onChange={(e) => setSettings({ ...settings, default_byte_length: parseInt(e.target.value) })}
                    min={20}
                    max={180}
                  />
                </div>

                <div>
                  <label className="font-medium text-gray-900 block mb-2">
                    Max Bytes Per Channel Per Day
                  </label>
                  <Input
                    type="number"
                    value={settings.max_bytes_per_day}
                    onChange={(e) => setSettings({ ...settings, max_bytes_per_day: parseInt(e.target.value) })}
                    min={1}
                    max={10}
                  />
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="ux" className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle>User Experience</CardTitle>
                <CardDescription>Configure app behavior and defaults</CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="font-medium text-gray-900">Autoplay Bytes</p>
                    <p className="text-sm text-gray-500">Automatically play next byte in feed</p>
                  </div>
                  <Switch
                    checked={settings.autoplay_bytes}
                    onCheckedChange={(checked) => setSettings({ ...settings, autoplay_bytes: checked })}
                  />
                </div>

                <div className="flex items-center justify-between">
                  <div>
                    <p className="font-medium text-gray-900">Allow Explicit Content</p>
                    <p className="text-sm text-gray-500">Show content with explicit tags</p>
                  </div>
                  <Switch
                    checked={settings.allow_explicit}
                    onCheckedChange={(checked) => setSettings({ ...settings, allow_explicit: checked })}
                  />
                </div>

                <div>
                  <label className="font-medium text-gray-900 block mb-2">Default Feed Type</label>
                  <select
                    value={settings.default_feed_type}
                    onChange={(e) => setSettings({ ...settings, default_feed_type: e.target.value })}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2"
                  >
                    <option value="personalized">Personalized (For You)</option>
                    <option value="chronological">Chronological (Latest)</option>
                  </select>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="safety" className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle>Safety & Compliance</CardTitle>
                <CardDescription>Manage content safety rules</CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                <div>
                  <label className="font-medium text-gray-900 block mb-4">
                    Profanity Threshold: {settings.profanity_threshold}%
                  </label>
                  <Slider
                    value={[settings.profanity_threshold]}
                    onValueChange={(value) => setSettings({ ...settings, profanity_threshold: value[0] })}
                    min={0}
                    max={100}
                    step={10}
                  />
                  <p className="text-sm text-gray-500 mt-2">
                    Higher = More strict filtering
                  </p>
                </div>

                <div>
                  <label className="font-medium text-gray-900 block mb-2">
                    Sensitive Topic Handling
                  </label>
                  <select
                    value={settings.sensitive_handling}
                    onChange={(e) => setSettings({ ...settings, sensitive_handling: e.target.value })}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2"
                  >
                    <option value="allow">Allow</option>
                    <option value="warn">Show Warning</option>
                    <option value="block">Block Content</option>
                  </select>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="features" className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle>Feature Flags</CardTitle>
                <CardDescription>Enable or disable platform features</CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="font-medium text-gray-900">New AI Channels</p>
                    <p className="text-sm text-gray-500">Allow creating new AI channels</p>
                  </div>
                  <Switch
                    checked={settings.enable_new_channels}
                    onCheckedChange={(checked) => setSettings({ ...settings, enable_new_channels: checked })}
                  />
                </div>

                <div className="flex items-center justify-between">
                  <div>
                    <p className="font-medium text-gray-900">Voice Previews</p>
                    <p className="text-sm text-gray-500">Enable TTS voice preview feature</p>
                  </div>
                  <Switch
                    checked={settings.enable_voice_previews}
                    onCheckedChange={(checked) => setSettings({ ...settings, enable_voice_previews: checked })}
                  />
                </div>

                <div className="flex items-center justify-between">
                  <div>
                    <p className="font-medium text-gray-900">User Recording</p>
                    <p className="text-sm text-gray-500">Allow users to record audio bytes</p>
                  </div>
                  <Switch
                    checked={settings.enable_recording}
                    onCheckedChange={(checked) => setSettings({ ...settings, enable_recording: checked })}
                  />
                </div>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}