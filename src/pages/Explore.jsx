import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';
import { Search, ChevronRight, X, TrendingUp, Loader2 } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { createPageUrl } from '../utils';
import { Input } from '@/components/ui/input';
import TagButton from '../components/explore/TagButton';
import AIChannelsSection from '../components/explore/AIChannelsSection';
import LatestAudioBytes from '../components/explore/LatestAudioBytes';
import ByteCard from '../components/byte/ByteCard';
import { motion, AnimatePresence } from 'framer-motion';
import FollowButton from '../components/follow/FollowButton';

const DEFAULT_TAGS = ['News', 'Music', 'Comedy', 'Tech', 'Sports', 'Food', 'Arts', 'Movies'];

export default function Explore() {
  const [searchQuery, setSearchQuery] = useState('');
  const [isSearching, setIsSearching] = useState(false);
  const navigate = useNavigate();

  const { data: tags } = useQuery({
    queryKey: ['tags'],
    queryFn: () => base44.entities.Tag.list('-bytes_count', 50),
  });
  
  const { data: coreInterests } = useQuery({
    queryKey: ['coreInterests'],
    queryFn: async () => {
      const hashtags = await base44.entities.Hashtag.filter({ 
        is_core_interest: true 
      });
      // Sort by byte_count_all descending
      return hashtags.sort((a, b) => (b.byte_count_all || 0) - (a.byte_count_all || 0));
    },
  });

  const { data: currentUser } = useQuery({
    queryKey: ['currentUser'],
    queryFn: () => base44.auth.me(),
    retry: false,
  });

  const { data: searchResults, isLoading: searchLoading } = useQuery({
    queryKey: ['searchBytes', searchQuery],
    queryFn: async () => {
      const bytes = await base44.entities.Byte.filter({ 
        status: 'published', 
        visibility: 'public' 
      }, '-publishedAt', 100);
      
      // Sort deterministically: publishedAt DESC, then created_date DESC, then id DESC
      const filtered = bytes.filter(b => !b.deleted_at);
      return filtered.sort((a, b) => {
        const aTime = new Date(a.publishedAt || a.created_date).getTime();
        const bTime = new Date(b.publishedAt || b.created_date).getTime();
        if (aTime !== bTime) return bTime - aTime;
        return b.id.localeCompare(a.id);
      });
    },
    enabled: searchQuery.length > 0,
  });

  const { data: userResults, isLoading: usersLoading } = useQuery({
    queryKey: ['searchUsers', searchQuery],
    queryFn: async () => {
      const profiles = await base44.entities.UserProfile.list();
      return profiles;
    },
    enabled: searchQuery.length > 0,
  });

  const filteredTags = tags?.filter(tag => 
    tag.name.toLowerCase().includes(searchQuery.toLowerCase())
  ) || [];

  const filteredBytes = searchResults?.filter(byte => {
    const query = searchQuery.toLowerCase();
    const isHashtagSearch = query.startsWith('#');
    const searchTerm = isHashtagSearch ? query.substring(1) : query;
    
    return (
      byte.title?.toLowerCase().includes(searchTerm) ||
      byte.caption_text?.toLowerCase().includes(searchTerm) ||
      byte.tags?.some(tag => tag.toLowerCase().includes(searchTerm)) ||
      byte.hashtags_norm?.some(tag => tag.includes(searchTerm))
    );
  }) || [];

  const filteredUsers = userResults?.filter(user => {
    const query = searchQuery.toLowerCase();
    return (
      user.display_name?.toLowerCase().includes(query) ||
      user.username?.toLowerCase().includes(query)
    );
  }) || [];

  const popularTags = tags?.slice(0, 8) || DEFAULT_TAGS.map(name => ({ name: name.toLowerCase(), bytes_count: 0 }));

  const handleTagClick = (tagName) => {
    // Remove # if present and lowercase
    const normalized = tagName.toLowerCase().replace('#', '');
    navigate(createPageUrl(`HashtagFeed?tag=${normalized}`));
  };

  return (
    <div className="p-4">
      {/* Search Bar */}
      <div className="relative mb-6">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
        <Input
          placeholder="Search bytes, tags, or creators..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          onFocus={() => setIsSearching(true)}
          className="pl-10 pr-10 h-12 rounded-full bg-gray-50 border-none text-base"
        />
        {searchQuery && (
          <button 
            onClick={() => { setSearchQuery(''); setIsSearching(false); }}
            className="absolute right-3 top-1/2 -translate-y-1/2"
          >
            <X className="w-5 h-5 text-gray-400" />
          </button>
        )}
      </div>

      <AnimatePresence mode="wait">
        {isSearching && searchQuery ? (
          <motion.div
            key="results"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-semibold text-gray-900">Search Results</h2>
              <button 
                onClick={() => { setSearchQuery(''); setIsSearching(false); }}
                className="text-[#2BB3BB] font-medium"
              >
                Cancel
              </button>
            </div>

            {(searchLoading || usersLoading) ? (
              <div className="flex items-center justify-center py-12">
                <Loader2 className="w-8 h-8 animate-spin text-[#2BB3BB]" />
              </div>
            ) : (
              <div className="space-y-6">
                {/* Users */}
                {filteredUsers.length > 0 && (
                  <div>
                    <h3 className="text-sm font-semibold text-gray-700 mb-3">Users</h3>
                    <div className="space-y-3">
                      {filteredUsers.slice(0, 5).map((user) => (
                        <motion.div
                          key={user.id}
                          initial={{ opacity: 0, y: 10 }}
                          animate={{ opacity: 1, y: 0 }}
                          className="bg-white rounded-xl p-4 hover:shadow-md transition-shadow cursor-pointer"
                          onClick={() => navigate(createPageUrl(`Profile?userId=${user.user_email}`))}
                        >
                          <div className="flex items-center gap-3">
                            {/* Avatar */}
                            <div className="w-12 h-12 rounded-full bg-gray-200 overflow-hidden flex-shrink-0">
                              {user.avatar_url ? (
                                <img
                                  src={user.avatar_url}
                                  alt={user.display_name}
                                  className="w-full h-full object-cover"
                                />
                              ) : (
                                <div className="w-full h-full bg-gradient-to-br from-[#2BB3BB] to-[#FF6B35]" />
                              )}
                            </div>

                            {/* User Info */}
                            <div className="flex-1 min-w-0">
                              <p className="font-semibold text-gray-900 truncate">
                                {user.display_name || 'User'}
                              </p>
                              <p className="text-sm text-gray-500 truncate">
                                @{user.username || 'user'}
                              </p>
                              {user.bio && (
                                <p className="text-xs text-gray-600 truncate mt-1">
                                  {user.bio}
                                </p>
                              )}
                            </div>

                            {/* Follow Button */}
                            {currentUser && user.user_email !== currentUser.email && (
                              <div onClick={(e) => e.stopPropagation()}>
                                <FollowButton
                                  accountId={user.user_email}
                                  accountType="user"
                                  size="sm"
                                />
                              </div>
                            )}
                          </div>
                        </motion.div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Bytes */}
                {filteredBytes.length > 0 && (
                  <div>
                    <h3 className="text-sm font-semibold text-gray-700 mb-3">Bytes</h3>
                    <div className="divide-y divide-gray-100 bg-white rounded-xl overflow-hidden">
                      {filteredBytes.slice(0, 5).map((byte) => (
                        <ByteCard key={byte.id} byte={byte} currentUser={currentUser} />
                      ))}
                    </div>
                  </div>
                )}

                {/* Tags */}
                {filteredTags.length > 0 && (
                  <div>
                    <h3 className="text-sm font-semibold text-gray-700 mb-3">Tags</h3>
                    <div className="space-y-2">
                      {filteredTags.slice(0, 5).map((tag) => (
                        <button
                          key={tag.id || tag.name}
                          onClick={() => handleTagClick(tag.name)}
                          className="w-full flex items-center justify-between p-4 bg-white rounded-xl hover:bg-gray-50 transition-colors"
                        >
                          <span className="font-medium text-gray-900">#{tag.name}</span>
                          <ChevronRight className="w-5 h-5 text-gray-400" />
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {filteredUsers.length === 0 && filteredBytes.length === 0 && filteredTags.length === 0 && (
                  <div className="text-center py-8">
                    <p className="text-gray-500">No results found</p>
                    {searchQuery && (
                      <p className="text-sm text-gray-400 mt-2">
                        Try searching with different keywords
                      </p>
                    )}
                  </div>
                )}
              </div>
            )}
          </motion.div>
        ) : (
          <motion.div
            key="browse"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            {/* AI Channels Section */}
            <AIChannelsSection />

            {/* Latest Audio Bytes Section */}
            <LatestAudioBytes currentUser={currentUser} />

            {/* Most Popular Section */}
            <div className="mb-8">
              <div className="flex items-center gap-2 mb-4">
                <TrendingUp className="w-5 h-5 text-[#FF6B35]" />
                <h2 className="text-lg font-semibold text-gray-900">Most Popular</h2>
              </div>
              <div className="flex flex-wrap gap-3">
                {popularTags.slice(0, 4).map((tag) => (
                  <TagButton key={tag.id || tag.name} tag={tag} size="large" />
                ))}
              </div>
            </div>

            {/* Browse by Interest */}
            <div>
              <h2 className="text-lg font-semibold text-gray-900 mb-4">
                Tune in to your interests
              </h2>
              <div className="grid grid-cols-2 gap-3">
                {coreInterests && coreInterests.length > 0 ? (
                  coreInterests.map((interest) => (
                    <button
                      key={interest.id}
                      onClick={() => handleTagClick(interest.tag_norm)}
                      className="h-16 rounded-xl bg-gradient-to-br from-gray-50 to-gray-100 border border-gray-200 flex flex-col items-center justify-center font-semibold text-gray-700 hover:shadow-md transition-all active:scale-95"
                    >
                      <span>{interest.tag}</span>
                      {interest.byte_count_all > 0 && (
                        <span className="text-xs text-gray-500 mt-1">
                          {interest.byte_count_all} bytes
                        </span>
                      )}
                    </button>
                  ))
                ) : (
                  DEFAULT_TAGS.map((tagName) => (
                    <button
                      key={tagName}
                      onClick={() => handleTagClick(tagName.toLowerCase())}
                      className="h-16 rounded-xl bg-gradient-to-br from-gray-50 to-gray-100 border border-gray-200 flex items-center justify-center font-semibold text-gray-700 hover:shadow-md transition-all active:scale-95"
                    >
                      #{tagName}
                    </button>
                  ))
                )}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}