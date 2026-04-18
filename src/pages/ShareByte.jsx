import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { X, Loader2, Hash, Sparkles } from 'lucide-react';
import { createPageUrl } from '../utils';
import { motion } from 'framer-motion';
import { base44 } from '@/api/base44Client';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';

const DEFAULT_TAGS = ['News', 'Music', 'Comedy', 'Tech', 'Sports', 'Food', 'Arts', 'Movies'];

export default function ShareByte() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [caption, setCaption] = useState('');
  const [selectedTags, setSelectedTags] = useState([]);
  const [isUploading, setIsUploading] = useState(false);
  const [showTagSuggestions, setShowTagSuggestions] = useState(false);
  const [tagSearchQuery, setTagSearchQuery] = useState('');
  const textareaRef = useRef(null);

  const { data: user } = useQuery({
    queryKey: ['currentUser'],
    queryFn: () => base44.auth.me(),
  });

  const { data: userProfile } = useQuery({
    queryKey: ['userProfile', user?.email],
    queryFn: () => base44.entities.UserProfile.filter({ user_email: user.email }),
    enabled: !!user?.email,
  });

  const { data: existingTags } = useQuery({
    queryKey: ['tags'],
    queryFn: () => base44.entities.Tag.list('-bytes_count', 50),
  });

  const profile = userProfile?.[0];

  useEffect(() => {
    // Check if we have recorded audio
    if (!window.recordedAudioBlob) {
      navigate(createPageUrl('Record'));
      return;
    }

    // Auto-focus caption field
    textareaRef.current?.focus();
  }, [navigate]);

  const toggleTag = (tag) => {
    const normalized = tag.toLowerCase();
    setSelectedTags(prev => {
      if (prev.includes(normalized)) {
        return prev.filter(t => t !== normalized);
      } else {
        return prev.length < 5 ? [...prev, normalized] : prev; // Max 5 tags
      }
    });
  };

  const handleCaptionChange = (e) => {
    const text = e.target.value;
    setCaption(text);

    // Detect hashtag typing
    const words = text.split(/\s+/);
    const lastWord = words[words.length - 1];
    
    if (lastWord.startsWith('#') && lastWord.length > 1) {
      setTagSearchQuery(lastWord.substring(1).toLowerCase());
      setShowTagSuggestions(true);
    } else {
      setShowTagSuggestions(false);
      setTagSearchQuery('');
    }
  };

  const insertTag = (tag) => {
    const words = caption.split(/\s+/);
    words[words.length - 1] = `#${tag} `;
    setCaption(words.join(' '));
    setShowTagSuggestions(false);
    setTagSearchQuery('');
    
    // Auto-add to selected tags
    if (!selectedTags.includes(tag.toLowerCase())) {
      toggleTag(tag);
    }
  };

  const getTagSuggestions = () => {
    if (!tagSearchQuery) return DEFAULT_TAGS.slice(0, 5);
    
    const popular = existingTags?.filter(t => 
      t.name.toLowerCase().includes(tagSearchQuery)
    ).slice(0, 3).map(t => t.name) || [];
    
    const defaults = DEFAULT_TAGS.filter(t => 
      t.toLowerCase().includes(tagSearchQuery)
    ).slice(0, 5);
    
    return [...new Set([...popular, ...defaults])].slice(0, 5);
  };

  const parseHashtags = (text) => {
    const regex = /#(\w+)/g;
    const matches = [];
    let match;
    while ((match = regex.exec(text)) !== null) {
      matches.push(match[1].toLowerCase());
    }
    return matches;
  };

  const handleShare = async () => {
    // Validate: must have caption OR audio
    const trimmedCaption = caption.trim();
    if (!trimmedCaption && !window.recordedAudioBlob && !window.recordedAudioUrl) {
      alert('Add text or record audio before publishing.');
      return;
    }
    
    setIsUploading(true);

    try {
      let audioUrl = window.recordedAudioUrl;
      let audioDuration = window.recordedAudioDuration || 0;

      // Upload audio file if we have a blob
      if (window.recordedAudioBlob && !audioUrl) {
        const file = new File([window.recordedAudioBlob], 'byte.webm', { type: 'audio/webm' });
        const uploadResponse = await base44.integrations.Core.UploadFile({ file });
        audioUrl = uploadResponse.file_url;
      }

      // Parse hashtags from caption
      const captionTags = parseHashtags(caption);
      const allTags = [...new Set([...selectedTags, ...captionTags])];

      // Create or update existing tags
      const existingTags = await base44.entities.Tag.list();
      const existingTagNames = existingTags.map(t => t.name.toLowerCase());
      
      for (const tagName of allTags) {
        if (!existingTagNames.includes(tagName)) {
          await base44.entities.Tag.create({ name: tagName, bytes_count: 1 });
        } else {
          const tag = existingTags.find(t => t.name.toLowerCase() === tagName);
          if (tag) {
            await base44.entities.Tag.update(tag.id, { bytes_count: (tag.bytes_count || 0) + 1 });
          }
        }
      }

      // Create the Byte
      const newByte = await base44.entities.Byte.create({
        user_id: user.email,
        user_display_name: profile?.display_name || user.full_name || 'User',
        user_username: profile?.username || user.email.split('@')[0],
        user_avatar_url: profile?.avatar_url || '',
        caption_text: trimmedCaption,
        audio_file_url: audioUrl,
        duration_seconds: audioDuration,
        visibility: 'public',
        plays_count: 0,
        likes_count: 0,
        comments_count: 0,
        tags: allTags,
      });

      // Clean up
      window.recordedAudioBlob = null;
      window.recordedAudioUrl = null;
      window.recordedAudioDuration = null;
      sessionStorage.removeItem('recordedAudioBlob');
      sessionStorage.removeItem('recordedAudioDuration');

      // Optimistically add to feed
      queryClient.setQueryData(['bytes'], (oldData) => {
        return oldData ? [newByte, ...oldData] : [newByte];
      });
      
      // Trigger refetch
      queryClient.invalidateQueries({ queryKey: ['bytes'] });
      
      // Success feedback
      sessionStorage.setItem('newBytePublished', 'true');
      navigate(createPageUrl('Home'));
    } catch (err) {
      console.error('Error sharing byte:', err);
      alert(`Publish failed: ${err.message || 'Please try again.'}`);
    } finally {
      setIsUploading(false);
    }
  };

  const handleBack = () => {
    if (confirm('Are you sure? Your recording will be lost.')) {
      window.recordedAudioBlob = null;
      window.recordedAudioUrl = null;
      navigate(createPageUrl('Home'));
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className="fixed inset-0 bg-white z-50 flex flex-col"
    >
      {/* Header */}
      <div className="flex items-center justify-between px-4 h-14 border-b border-gray-100">
        <button onClick={handleBack} className="w-10 h-10 flex items-center justify-center text-gray-500">
          <X className="w-6 h-6" />
        </button>
        <h1 className="text-base font-medium text-gray-900">Add Details</h1>
        <div className="w-10" />
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto">
        <div className="p-6 space-y-8">
          {/* Caption with Smart Tag Suggestions */}
          <div className="relative">
            <div className="flex items-center gap-2 mb-2">
              <Sparkles className="w-4 h-4 text-[#FF6B35]" />
              <label className="text-sm font-semibold text-gray-700">
                What's this about?
              </label>
            </div>
            <Textarea
              ref={textareaRef}
              placeholder="Share your thoughts... #music #tech"
              value={caption}
              onChange={handleCaptionChange}
              className="min-h-32 text-base border-gray-200 focus:border-[#2BB3BB] focus:ring-[#2BB3BB] rounded-xl resize-none"
            />
            
            {/* Tag Suggestions Popup */}
            {showTagSuggestions && (
              <motion.div
                initial={{ opacity: 0, y: -10 }}
                animate={{ opacity: 1, y: 0 }}
                className="absolute bottom-full left-0 right-0 mb-2 bg-white rounded-xl shadow-lg border border-gray-200 overflow-hidden"
              >
                {getTagSuggestions().map((tag) => (
                  <button
                    key={tag}
                    onClick={() => insertTag(tag)}
                    className="w-full px-4 py-3 text-left hover:bg-gray-50 transition-colors flex items-center gap-2"
                  >
                    <Hash className="w-4 h-4 text-[#2BB3BB]" />
                    <span className="font-medium text-gray-900">{tag}</span>
                  </button>
                ))}
              </motion.div>
            )}
          </div>

          {/* Quick Tag Selection */}
          <div>
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <Hash className="w-4 h-4 text-[#2BB3BB]" />
                <h3 className="text-sm font-semibold text-gray-700">Quick Tags</h3>
              </div>
              <span className="text-xs text-gray-400">
                {selectedTags.length}/5
              </span>
            </div>
            <div className="flex flex-wrap gap-2">
              {DEFAULT_TAGS.map((tag) => (
                <button
                  key={tag}
                  onClick={() => toggleTag(tag)}
                  disabled={!selectedTags.includes(tag.toLowerCase()) && selectedTags.length >= 5}
                  className={`px-4 py-2 rounded-full text-sm font-medium transition-all ${
                    selectedTags.includes(tag.toLowerCase())
                      ? 'bg-[#2BB3BB] text-white shadow-sm'
                      : 'bg-gray-100 text-gray-700 hover:bg-gray-200 disabled:opacity-40'
                  }`}
                >
                  #{tag}
                </button>
              ))}
            </div>
            {selectedTags.length > 0 && (
              <p className="text-xs text-gray-500 mt-3">
                💡 Tags help people discover your Byte
              </p>
            )}
          </div>

          {/* Selected Tags Display */}
          {selectedTags.length > 0 && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              className="bg-[#2BB3BB]/5 rounded-xl p-4"
            >
              <p className="text-xs font-medium text-gray-600 mb-2">Your tags:</p>
              <div className="flex flex-wrap gap-2">
                {selectedTags.map((tag) => (
                  <span
                    key={tag}
                    className="px-3 py-1 bg-white rounded-full text-sm text-[#2BB3BB] font-medium border border-[#2BB3BB]/20"
                  >
                    #{tag}
                  </span>
                ))}
              </div>
            </motion.div>
          )}
        </div>
      </div>

      {/* Publish Button */}
      <div className="p-4 border-t border-gray-100 bg-white">
        <Button
          onClick={handleShare}
          disabled={isUploading || (!caption.trim() && !window.recordedAudioBlob && !window.recordedAudioUrl)}
          className="w-full h-14 bg-[#FF6B35] hover:bg-[#E85A28] text-white text-lg font-semibold rounded-full shadow-lg disabled:opacity-50"
        >
          {isUploading ? (
            <>
              <Loader2 className="w-5 h-5 mr-2 animate-spin" />
              Publishing...
            </>
          ) : (
            <>
              <Sparkles className="w-5 h-5 mr-2" />
              Publish Byte
            </>
          )}
        </Button>
        {!caption.trim() && !window.recordedAudioBlob && !window.recordedAudioUrl && (
          <p className="text-xs text-red-500 text-center mt-2">
            Add text or record audio before publishing
          </p>
        )}
      </div>
    </motion.div>
  );
}