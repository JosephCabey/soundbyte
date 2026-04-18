import React, { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { X, Plus, AlertTriangle } from 'lucide-react';

export default function TrainingExclusionsTab({ profileData, setProfileData }) {
  const [newEntity, setNewEntity] = useState('');
  const [newKeyword, setNewKeyword] = useState('');
  const [newTopic, setNewTopic] = useState('');

  const addEntity = () => {
    if (!newEntity.trim()) return;
    const list = profileData.exclusions.excluded_entities || [];
    if (!list.includes(newEntity)) {
      setProfileData({
        ...profileData,
        exclusions: {
          ...profileData.exclusions,
          excluded_entities: [...list, newEntity],
        },
      });
    }
    setNewEntity('');
  };

  const removeEntity = (entity) => {
    setProfileData({
      ...profileData,
      exclusions: {
        ...profileData.exclusions,
        excluded_entities: (profileData.exclusions.excluded_entities || []).filter(e => e !== entity),
      },
    });
  };

  const addKeyword = () => {
    if (!newKeyword.trim()) return;
    const list = profileData.exclusions.excluded_keywords || [];
    if (!list.includes(newKeyword)) {
      setProfileData({
        ...profileData,
        exclusions: {
          ...profileData.exclusions,
          excluded_keywords: [...list, newKeyword],
        },
      });
    }
    setNewKeyword('');
  };

  const removeKeyword = (keyword) => {
    setProfileData({
      ...profileData,
      exclusions: {
        ...profileData.exclusions,
        excluded_keywords: (profileData.exclusions.excluded_keywords || []).filter(k => k !== keyword),
      },
    });
  };

  const addTopic = () => {
    if (!newTopic.trim()) return;
    const list = profileData.exclusions.excluded_topics || [];
    if (!list.includes(newTopic)) {
      setProfileData({
        ...profileData,
        exclusions: {
          ...profileData.exclusions,
          excluded_topics: [...list, newTopic],
        },
      });
    }
    setNewTopic('');
  };

  const removeTopic = (topic) => {
    setProfileData({
      ...profileData,
      exclusions: {
        ...profileData.exclusions,
        excluded_topics: (profileData.exclusions.excluded_topics || []).filter(t => t !== topic),
      },
    });
  };

  return (
    <div className="space-y-4">
      <div className="bg-amber-50 border border-amber-200 rounded-lg p-4 flex gap-3">
        <AlertTriangle className="w-5 h-5 text-amber-600 flex-shrink-0 mt-0.5" />
        <div>
          <p className="font-semibold text-amber-900 text-sm">Content Exclusions</p>
          <p className="text-xs text-amber-800 mt-1">
            These entities, keywords, and topics will be excluded from AI-generated content unless explicitly requested by the user.
          </p>
        </div>
      </div>

      {/* Excluded Entities */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Excluded Entities</CardTitle>
          <p className="text-xs text-gray-600 mt-1">
            People, artists, companies, etc. to avoid (e.g., Madonna, Kanye West)
          </p>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex gap-2">
            <Input
              value={newEntity}
              onChange={(e) => setNewEntity(e.target.value)}
              placeholder="e.g., Madonna, Kanye West"
              onKeyPress={(e) => e.key === 'Enter' && addEntity()}
            />
            <Button onClick={addEntity} size="sm" className="bg-red-600 hover:bg-red-700">
              <Plus className="w-4 h-4" />
            </Button>
          </div>

          <div className="space-y-2">
            {(profileData.exclusions.excluded_entities || []).map((entity) => (
              <div
                key={entity}
                className="flex items-center justify-between bg-red-50 p-3 rounded-lg border border-red-200"
              >
                <span className="text-sm text-gray-900">⛔ {entity}</span>
                <button
                  onClick={() => removeEntity(entity)}
                  className="p-1 text-gray-400 hover:text-red-600"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Excluded Keywords */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Excluded Keywords</CardTitle>
          <p className="text-xs text-gray-600 mt-1">
            Words and phrases to avoid in content
          </p>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex gap-2">
            <Input
              value={newKeyword}
              onChange={(e) => setNewKeyword(e.target.value)}
              placeholder="e.g., scandal, conspiracy"
              onKeyPress={(e) => e.key === 'Enter' && addKeyword()}
            />
            <Button onClick={addKeyword} size="sm" className="bg-orange-600 hover:bg-orange-700">
              <Plus className="w-4 h-4" />
            </Button>
          </div>

          <div className="space-y-2">
            {(profileData.exclusions.excluded_keywords || []).map((keyword) => (
              <div
                key={keyword}
                className="flex items-center justify-between bg-orange-50 p-3 rounded-lg border border-orange-200"
              >
                <span className="text-sm text-gray-900">"{keyword}"</span>
                <button
                  onClick={() => removeKeyword(keyword)}
                  className="p-1 text-gray-400 hover:text-red-600"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Excluded Topics */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Excluded Topics</CardTitle>
          <p className="text-xs text-gray-600 mt-1">
            Categories or subjects to avoid
          </p>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex gap-2">
            <Input
              value={newTopic}
              onChange={(e) => setNewTopic(e.target.value)}
              placeholder="e.g., Politics, Death"
              onKeyPress={(e) => e.key === 'Enter' && addTopic()}
            />
            <Button onClick={addTopic} size="sm" className="bg-red-600 hover:bg-red-700">
              <Plus className="w-4 h-4" />
            </Button>
          </div>

          <div className="space-y-2">
            {(profileData.exclusions.excluded_topics || []).map((topic) => (
              <div
                key={topic}
                className="flex items-center justify-between bg-red-50 p-3 rounded-lg border border-red-200"
              >
                <span className="text-sm text-gray-900">🚫 {topic}</span>
                <button
                  onClick={() => removeTopic(topic)}
                  className="p-1 text-gray-400 hover:text-red-600"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Diversity Rules */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Diversity Rules</CardTitle>
          <p className="text-xs text-gray-600 mt-1">
            Prevent repetitive content across drafts
          </p>
        </CardHeader>
        <CardContent className="space-y-4">
          <div>
            <label className="flex items-center gap-3 p-3 bg-blue-50 rounded-lg border border-blue-200 cursor-pointer">
              <input
                type="checkbox"
                checked={profileData.diversity_rules?.rotate_topics || false}
                onChange={(e) =>
                  setProfileData({
                    ...profileData,
                    diversity_rules: {
                      ...profileData.diversity_rules,
                      rotate_topics: e.target.checked,
                    },
                  })
                }
                className="w-4 h-4 rounded"
              />
              <span className="text-sm font-medium text-gray-900">
                Force topic rotation between drafts
              </span>
            </label>
          </div>

          <div>
            <label className="text-sm font-medium text-gray-700 block mb-2">
              Max entity frequency (in last 7 drafts)
            </label>
            <input
              type="number"
              min="1"
              max="7"
              value={profileData.diversity_rules?.max_entity_frequency || 1}
              onChange={(e) =>
                setProfileData({
                  ...profileData,
                  diversity_rules: {
                    ...profileData.diversity_rules,
                    max_entity_frequency: parseInt(e.target.value),
                  },
                })
              }
              className="w-full px-3 py-2 border border-gray-300 rounded-lg"
            />
            <p className="text-xs text-gray-500 mt-1">
              Prevents same primary entity from appearing more than this many times in last 7 drafts
            </p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}