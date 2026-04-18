import React, { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { X, Plus } from 'lucide-react';

export default function TrainingTopicMixTab({ profileData, setProfileData }) {
  const [newBucket, setNewBucket] = useState({ name: '', weight: 50, keywords: [] });
  const [newKeyword, setNewKeyword] = useState('');
  const [editingIdx, setEditingIdx] = useState(null);

  const addBucket = () => {
    if (!newBucket.name.trim()) return;
    const topics = profileData.topic_mix || [];
    setProfileData({
      ...profileData,
      topic_mix: [
        ...topics,
        {
          name: newBucket.name,
          weight: newBucket.weight,
          keywords: newBucket.keywords,
        },
      ],
    });
    setNewBucket({ name: '', weight: 50, keywords: [] });
  };

  const removeBucket = (idx) => {
    setProfileData({
      ...profileData,
      topic_mix: (profileData.topic_mix || []).filter((_, i) => i !== idx),
    });
  };

  const addKeywordToBucket = (bucketIdx) => {
    if (!newKeyword.trim()) return;
    const topics = profileData.topic_mix || [];
    const updated = [...topics];
    updated[bucketIdx].keywords = [...(updated[bucketIdx].keywords || []), newKeyword];
    setProfileData({
      ...profileData,
      topic_mix: updated,
    });
    setNewKeyword('');
  };

  const removeKeyword = (bucketIdx, keyword) => {
    const topics = profileData.topic_mix || [];
    const updated = [...topics];
    updated[bucketIdx].keywords = (updated[bucketIdx].keywords || []).filter(k => k !== keyword);
    setProfileData({
      ...profileData,
      topic_mix: updated,
    });
  };

  const updateBucketWeight = (idx, weight) => {
    const topics = profileData.topic_mix || [];
    const updated = [...topics];
    updated[idx].weight = weight;
    setProfileData({
      ...profileData,
      topic_mix: updated,
    });
  };

  const totalWeight = (profileData.topic_mix || []).reduce((sum, b) => sum + b.weight, 0);

  return (
    <div className="space-y-4">
      {/* Add New Topic Bucket */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Add Topic Bucket</CardTitle>
          <p className="text-xs text-gray-600 mt-1">
            Create topic categories to drive content diversity
          </p>
        </CardHeader>
        <CardContent className="space-y-4">
          <div>
            <label className="text-sm font-medium text-gray-700 block mb-2">Bucket Name</label>
            <Input
              value={newBucket.name}
              onChange={(e) => setNewBucket({ ...newBucket, name: e.target.value })}
              placeholder="e.g., Releases, Tours, Industry News"
            />
          </div>

          <div>
            <label className="text-sm font-medium text-gray-700 block mb-2">
              Weight: {newBucket.weight}%
            </label>
            <input
              type="range"
              min="0"
              max="100"
              value={newBucket.weight}
              onChange={(e) => setNewBucket({ ...newBucket, weight: parseInt(e.target.value) })}
              className="w-full"
            />
            <p className="text-xs text-gray-500 mt-1">
              Higher weight = more likely to be selected for generation
            </p>
          </div>

          <Button onClick={addBucket} className="w-full bg-blue-600 hover:bg-blue-700">
            <Plus className="w-4 h-4 mr-2" />
            Create Bucket
          </Button>
        </CardContent>
      </Card>

      {/* Topic Buckets List */}
      {(profileData.topic_mix || []).map((bucket, idx) => (
        <Card key={idx}>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle className="text-base">{bucket.name}</CardTitle>
              <button
                onClick={() => removeBucket(idx)}
                className="p-1 text-gray-400 hover:text-red-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-gray-600 mt-1">
              Weight: {bucket.weight}% {totalWeight > 0 && `(${((bucket.weight / totalWeight) * 100).toFixed(0)}% of total)`}
            </p>
          </CardHeader>
          <CardContent className="space-y-4">
            {/* Weight Slider */}
            <div>
              <label className="text-sm font-medium text-gray-700 block mb-2">
                Adjust Weight
              </label>
              <input
                type="range"
                min="0"
                max="100"
                value={bucket.weight}
                onChange={(e) => updateBucketWeight(idx, parseInt(e.target.value))}
                className="w-full"
              />
            </div>

            {/* Keywords */}
            <div>
              <label className="text-sm font-medium text-gray-700 block mb-2">
                Keywords for this topic
              </label>
              <div className="flex gap-2 mb-3">
                <Input
                  value={newKeyword}
                  onChange={(e) => setNewKeyword(e.target.value)}
                  placeholder="e.g., album, release, chart"
                  onKeyPress={(e) => e.key === 'Enter' && addKeywordToBucket(idx)}
                />
                <Button
                  onClick={() => addKeywordToBucket(idx)}
                  size="sm"
                  className="bg-blue-600 hover:bg-blue-700"
                >
                  <Plus className="w-4 h-4" />
                </Button>
              </div>

              <div className="flex flex-wrap gap-2">
                {(bucket.keywords || []).map((keyword) => (
                  <div
                    key={keyword}
                    className="flex items-center gap-2 bg-blue-50 px-3 py-1 rounded-full border border-blue-200"
                  >
                    <span className="text-sm text-blue-900">{keyword}</span>
                    <button
                      onClick={() => removeKeyword(idx, keyword)}
                      className="text-blue-400 hover:text-blue-600"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </CardContent>
        </Card>
      ))}

      {(profileData.topic_mix || []).length === 0 && (
        <Card>
          <CardContent className="pt-8 pb-8 text-center text-gray-500">
            <p>No topic buckets yet. Create one to start diversifying content.</p>
          </CardContent>
        </Card>
      )}
    </div>
  );
}