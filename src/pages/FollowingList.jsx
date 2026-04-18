import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';
import { useNavigate } from 'react-router-dom';
import { ChevronLeft, Loader2, Search, ClipboardCopy, Check } from 'lucide-react';
import { createPageUrl } from '../utils';
import { Input } from '@/components/ui/input';
import { motion } from 'framer-motion';
import FollowButton from '../components/follow/FollowButton';
import { publicHandlePath, publicHandleUrl } from '../components/utils/publicUrls';
import { toast } from 'sonner';

export default function FollowingList() {
  const navigate = useNavigate();
  const urlParams = new URLSearchParams(window.location.search);
  const userId = urlParams.get('userId');
  const [searchQuery, setSearchQuery] = useState('');
  const [copiedUserId, setCopiedUserId] = useState(null);

  const { data: currentUser } = useQuery({
    queryKey: ['currentUser'],
    queryFn: () => base44.auth.me(),
    retry: false,
  });

  const { data: profileUser } = useQuery({
    queryKey: ['userProfile', userId],
    queryFn: async () => {
      const profiles = await base44.entities.UserProfile.filter({ user_email: userId });
      return profiles[0];
    },
    enabled: !!userId,
  });

  const { data: followingData, isLoading, error, refetch } = useQuery({
    queryKey: ['following', userId],
    queryFn: async () => {
      // Get both user follows and channel follows
      const [userFollows, channelFollows] = await Promise.all([
        base44.entities.Follow.filter({ follower_user_id: userId }),
        base44.entities.AccountFollow.filter({ follower_user_id: userId })
      ]);
      
      // Process user follows
      const userItems = await Promise.all(
        userFollows.map(async (follow) => {
          const profiles = await base44.entities.UserProfile.filter({ user_email: follow.following_user_id });
          return {
            id: follow.following_user_id,
            type: 'user',
            displayName: profiles[0]?.display_name || 'User',
            username: profiles[0]?.username || follow.following_user_id.split('@')[0],
            bio: profiles[0]?.bio || '',
            avatarUrl: profiles[0]?.avatar_url || '',
          };
        })
      );
      
      // Process channel follows - LOAD FROM CANONICAL CHANNEL ENTITY
      const channelItems = await Promise.all(
        channelFollows
          .filter(f => f.target_type === 'channel')
          .map(async (follow) => {
            const channels = await base44.entities.AiChannel.filter({ handle: follow.target_handle });
            const channel = channels[0];
            return {
              id: follow.target_handle,
              type: 'channel',
              displayName: channel?.display_name || follow.target_handle,
              username: follow.target_handle,
              bio: channel?.description || '',
              avatarUrl: channel?.avatar_url || '',
            };
          })
      );
      
      return { items: [...userItems, ...channelItems] };
    },
    enabled: !!userId,
  });

  const isOwnProfile = currentUser?.email === userId;

  // Filter by search query
  const filteredItems = followingData?.items?.filter((user) => {
    if (!searchQuery.trim()) return true;
    const query = searchQuery.toLowerCase();
    return (
      user.displayName?.toLowerCase().includes(query) ||
      user.username?.toLowerCase().includes(query)
    );
  });

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <div className="bg-white border-b border-gray-200 sticky top-0 z-10">
        <div className="flex items-center gap-3 p-4">
          <button
            onClick={() => navigate(-1)}
            className="p-2 -ml-2 hover:bg-gray-100 rounded-full transition-colors"
          >
            <ChevronLeft className="w-6 h-6 text-gray-700" />
          </button>
          <div>
            <h1 className="text-xl font-bold text-gray-900">Following</h1>
            {profileUser && (
              <p className="text-sm text-gray-500">
                @{profileUser.username || 'user'}
              </p>
            )}
          </div>
        </div>

        {/* Search Bar */}
        <div className="px-4 pb-3">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
            <Input
              placeholder="Search following..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-10 rounded-full"
            />
          </div>
        </div>
      </div>

      {/* Content */}
      <div className="p-4">
        {isLoading ? (
          <div className="space-y-3">
            {[1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="bg-white rounded-xl p-4 animate-pulse">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-full bg-gray-200" />
                  <div className="flex-1">
                    <div className="h-4 bg-gray-200 rounded w-32 mb-2" />
                    <div className="h-3 bg-gray-200 rounded w-24" />
                  </div>
                  <div className="w-20 h-9 bg-gray-200 rounded-full" />
                </div>
              </div>
            ))}
          </div>
        ) : error ? (
          <div className="text-center py-12">
            <p className="text-gray-500 mb-4">Couldn't load following.</p>
            <button
              onClick={() => refetch()}
              className="px-4 py-2 bg-[#2BB3BB] text-white rounded-full font-medium"
            >
              Tap to retry
            </button>
          </div>
        ) : !filteredItems || filteredItems.length === 0 ? (
          <div className="text-center py-12">
            <p className="text-gray-500">
              {searchQuery
                ? 'No users found matching your search.'
                : isOwnProfile
                ? "You're not following anyone yet."
                : "Not following anyone yet."}
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {filteredItems.map((user, index) => {
              const handlePath = publicHandlePath(user.username);

              return (
              <motion.div
                key={user.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: index * 0.05 }}
                className="bg-white rounded-xl p-4 cursor-pointer hover:bg-gray-50 active:bg-gray-100 transition-all"
                onClick={() => navigate(handlePath)}
              >
                <div className="flex items-center gap-3">
                  {/* Avatar */}
                  <div className="w-12 h-12 rounded-full bg-gray-200 overflow-hidden flex-shrink-0">
                    {user.avatarUrl ? (
                      <img
                        src={user.avatarUrl}
                        alt={user.displayName}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full bg-gradient-to-br from-[#2BB3BB] to-[#FF6B35]" />
                    )}
                  </div>

                  {/* User Info */}
                  <div className="flex-1 min-w-0">
                    <p className="font-semibold text-gray-900 truncate">
                      {user.displayName || 'User'}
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

                  {/* Copy Link & Follow Button */}
                   <div className="flex gap-2 items-center" onClick={(e) => e.stopPropagation()}>
                     <button
                       onClick={() => {
                         const url = publicHandleUrl(user.username);
                         navigator.clipboard.writeText(url);
                         toast.success('Link copied ✓', { duration: 2000 });
                         setCopiedUserId(user.id);
                         setTimeout(() => setCopiedUserId(null), 1500);
                         if (window.navigator.vibrate) {
                           window.navigator.vibrate(30);
                         }
                       }}
                       className={`p-2 rounded-full transition-all ${copiedUserId === user.id ? 'bg-green-50 text-green-700' : 'hover:bg-gray-100 text-gray-600'}`}
                       title="Copy link"
                     >
                       {copiedUserId === user.id ? (
                         <Check className="w-4 h-4" />
                       ) : (
                         <ClipboardCopy className="w-4 h-4" />
                       )}
                     </button>
                     {currentUser && user.id !== currentUser.email && (
                        <FollowButton
                          accountId={user.type === 'channel' ? user.username : user.id}
                          accountType={user.type || 'user'}
                          size="sm"
                        />
                      )}
                   </div>
                </div>
              </motion.div>
            );
            })}
          </div>
        )}
      </div>
    </div>
  );
}