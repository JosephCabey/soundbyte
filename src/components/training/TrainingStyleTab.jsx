import React from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Button } from '@/components/ui/button';
import { X, Plus } from 'lucide-react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';

export default function TrainingStyleTab({ profileData, setProfileData }) {
  const [newDoNotSay, setNewDoNotSay] = React.useState('');
  const [newMustInclude, setNewMustInclude] = React.useState('');

  const addDoNotSay = () => {
    if (!newDoNotSay.trim()) return;
    const list = profileData.style.do_not_say || [];
    if (!list.includes(newDoNotSay)) {
      setProfileData({
        ...profileData,
        style: {
          ...profileData.style,
          do_not_say: [...list, newDoNotSay],
        },
      });
    }
    setNewDoNotSay('');
  };

  const removeDoNotSay = (phrase) => {
    setProfileData({
      ...profileData,
      style: {
        ...profileData.style,
        do_not_say: (profileData.style.do_not_say || []).filter(p => p !== phrase),
      },
    });
  };

  const addMustInclude = () => {
    if (!newMustInclude.trim()) return;
    const list = profileData.style.must_include || [];
    if (!list.includes(newMustInclude)) {
      setProfileData({
        ...profileData,
        style: {
          ...profileData.style,
          must_include: [...list, newMustInclude],
        },
      });
    }
    setNewMustInclude('');
  };

  const removeMustInclude = (phrase) => {
    setProfileData({
      ...profileData,
      style: {
        ...profileData.style,
        must_include: (profileData.style.must_include || []).filter(p => p !== phrase),
      },
    });
  };

  return (
    <Tabs defaultValue="tone" className="w-full">
      <TabsList className="grid w-full grid-cols-3 mb-4">
        <TabsTrigger value="tone">Tone & Level</TabsTrigger>
        <TabsTrigger value="structure">Structure</TabsTrigger>
        <TabsTrigger value="rules">Phrases</TabsTrigger>
      </TabsList>

      <TabsContent value="tone" className="space-y-4">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Voice Style</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <label className="text-sm font-medium text-gray-700 block mb-2">Tone</label>
              <Select
                value={profileData.style.tone}
                onValueChange={(value) =>
                  setProfileData({
                    ...profileData,
                    style: { ...profileData.style, tone: value },
                  })
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="informative">Informative (factual, clear)</SelectItem>
                  <SelectItem value="funny">Funny (witty, humorous)</SelectItem>
                  <SelectItem value="edgy">Edgy (bold, provocative)</SelectItem>
                  <SelectItem value="serious">Serious (authoritative, formal)</SelectItem>
                  <SelectItem value="friendly">Friendly (conversational, warm)</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div>
              <label className="text-sm font-medium text-gray-700 block mb-2">Reading Level</label>
              <Select
                value={profileData.style.reading_level}
                onValueChange={(value) =>
                  setProfileData({
                    ...profileData,
                    style: { ...profileData.style, reading_level: value },
                  })
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="simple">Simple (everyday language)</SelectItem>
                  <SelectItem value="standard">Standard (general audience)</SelectItem>
                  <SelectItem value="advanced">Advanced (technical/expert)</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div>
              <label className="text-sm font-medium text-gray-700 block mb-2">
                Target Duration (seconds)
              </label>
              <Input
                type="number"
                min="20"
                max="300"
                value={profileData.style.duration_target_seconds || 45}
                onChange={(e) =>
                  setProfileData({
                    ...profileData,
                    style: {
                      ...profileData.style,
                      duration_target_seconds: parseInt(e.target.value),
                    },
                  })
                }
              />
              <p className="text-xs text-gray-500 mt-1">
                Typical speaking rate: ~150 words/min = 45 sec for ~110 words
              </p>
            </div>
          </CardContent>
        </Card>
      </TabsContent>

      <TabsContent value="structure" className="space-y-4">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Post Structure</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <label className="text-sm font-medium text-gray-700 block mb-2">
                Structure Template
              </label>
              <Textarea
                value={profileData.style.structure_template || ''}
                onChange={(e) =>
                  setProfileData({
                    ...profileData,
                    style: {
                      ...profileData.style,
                      structure_template: e.target.value,
                    },
                  })
                }
                placeholder="e.g., [Hook] + [Main Story] + [Impact] + [CTA]"
                className="h-24"
              />
            </div>

            <div>
              <label className="text-sm font-medium text-gray-700 block mb-2">
                Call-to-Action
              </label>
              <Input
                value={profileData.style.call_to_action || ''}
                onChange={(e) =>
                  setProfileData({
                    ...profileData,
                    style: {
                      ...profileData.style,
                      call_to_action: e.target.value,
                    },
                  })
                }
                placeholder="e.g., Follow for more daily updates"
              />
            </div>
          </CardContent>
        </Card>
      </TabsContent>

      <TabsContent value="rules" className="space-y-4">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Do Not Say</CardTitle>
            <p className="text-xs text-gray-600 mt-1">Phrases and words to avoid</p>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex gap-2">
              <Input
                value={newDoNotSay}
                onChange={(e) => setNewDoNotSay(e.target.value)}
                placeholder="e.g., I think, in my opinion"
                onKeyPress={(e) => e.key === 'Enter' && addDoNotSay()}
              />
              <Button onClick={addDoNotSay} size="sm" className="bg-red-600 hover:bg-red-700">
                <Plus className="w-4 h-4" />
              </Button>
            </div>

            <div className="space-y-2">
              {(profileData.style.do_not_say || []).map((phrase) => (
                <div
                  key={phrase}
                  className="flex items-center justify-between bg-red-50 p-3 rounded-lg border border-red-200"
                >
                  <span className="text-sm text-gray-900">"{phrase}"</span>
                  <button
                    onClick={() => removeDoNotSay(phrase)}
                    className="p-1 text-gray-400 hover:text-red-600"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Must Include</CardTitle>
            <p className="text-xs text-gray-600 mt-1">Required elements in every post</p>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex gap-2">
              <Input
                value={newMustInclude}
                onChange={(e) => setNewMustInclude(e.target.value)}
                placeholder="e.g., Channel name, #Podcast"
                onKeyPress={(e) => e.key === 'Enter' && addMustInclude()}
              />
              <Button onClick={addMustInclude} size="sm" className="bg-green-600 hover:bg-green-700">
                <Plus className="w-4 h-4" />
              </Button>
            </div>

            <div className="space-y-2">
              {(profileData.style.must_include || []).map((phrase) => (
                <div
                  key={phrase}
                  className="flex items-center justify-between bg-green-50 p-3 rounded-lg border border-green-200"
                >
                  <span className="text-sm text-gray-900">✓ {phrase}</span>
                  <button
                    onClick={() => removeMustInclude(phrase)}
                    className="p-1 text-gray-400 hover:text-red-600"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </TabsContent>
    </Tabs>
  );
}