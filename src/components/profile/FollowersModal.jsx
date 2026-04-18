import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';
import { useNavigate } from 'react-router-dom';
import { X, Search, Loader2, UserX } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { publicHandlePath } from '../utils/publicUrls';
import { toast } from 'sonner';
import { motion, AnimatePresence } from 'framer-motion';

export default function FollowersModal({ isOpen, onClose, userId, type = 'followers', currentUser }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [searchQuery, setSearchQuery] = useState('');

  const { data: listData, isLoading } = useQuery({
    queryKey: [type, userId],
    queryFn: async () => {
      const endpoint = type === 'followers' ? 'getFollowers' : 'getFollowing';
      const response = await base44.functions.invoke(endpoint, { userId, limit: 100 });
      return response.data;
    },
    enabled: isOpen && !!userId,
  });

  const { data: myFollowing } = useQuery({
    queryKey: ['myFollowing', currentUser?.email],
    queryFn: async () => {
      if (!currentUser?.email) return [];
      const follows = await base44.entities.Follow.filter({ follower_user_id: currentUser.email });
      return follows.map(f => f.following_user_id);
    },
    enabled: !!currentUser?.email,
  });

  const handleToggleFollow = async (targetUserId) => {
    if (!currentUser) return;

    try {
      const response = await base44.functions.invoke('toggleFollow', { targetUserId });
      const isNowFollowing = response.data.isFollowing;

      toast.success(isNowFollowing ? 'Following' : 'Unfollowed');

      // Invalidate relevant queries
      queryClient.invalidateQueries({ queryKey: ['followers', userId] });
      queryClient.invalidateQueries({ queryKey: ['following', userId] });
      queryClient.invalidateQueries({ queryKey: ['myFollowing'] });
      queryClient.invalidateQueries({ queryKey: ['publicHandle'] });
    } catch (error) {
      toast.error('Failed to update follow status');
      console.error('Follow error:', error);
    }
  };

  const filteredItems = (listData?.items || []).filter(item => {
    const query = searchQuery.toLowerCase();
    return (
      item.displayName?.toLowerCase().includes(query) ||
      item.username?.toLowerCase().includes(query) ||
      item.bio?.toLowerCase().includes(query)
    );
  });

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-end md:items-center justify-center">
      <motion.div
        initial={{ y: '100%', opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        exit={{ y: '100%', opacity: 0 }}
        transition={{ type: 'spring', damping: 25, stiffness: 300 }}
        className="bg-white w-full md:max-w-lg md:rounded-2xl max-h-[85vh] md:max-h-[80vh] flex flex-col"
      >
        {/* Header */}
        <div className="border-b border-gray-200 p-4 flex items-center justify-between flex-shrink-0">
          <h2 className="text-lg font-bold text-gray-900">
            {type === 'followers' ? 'Followers' : 'Following'}
          </h2>
          <button
            onClick={onClose}
            className="p-2 hover:bg-gray-100 rounded-full transition-colors"
          >
            <X className="w-5 h-5 text-gray-600" />
          </button>
        </div>

        {/* Search */}
        <div className="p-4 border-b border-gray-100 flex-shrink-0">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <Input
              placeholder="Search..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-10"
            />
          </div>
        </div>

        {/* List */}
        <div className="flex-1 overflow-y-auto">
          {isLoading ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="w-8 h-8 animate-spin text-teal-600" />
            </div>
          ) : filteredItems.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 px-4">
              <UserX className="w-12 h-12 text-gray-300 mb-3" />
              <p className="text-gray-600 text-center">
                {searchQuery
                  ? 'No results found'
                  : type === 'followers'
                  ? 'No followers yet'
                  : 'Not following anyone yet'}
              </p>
            </div>
          ) : (
            <div className="divide-y divide-gray-100">
              {filteredItems.map((item) => {
                const isFollowing = myFollowing?.includes(item.id);
                const isSelf = currentUser?.email === item.id;

                return (
                  <div
                    key={item.id}
                    className="p-4 hover:bg-gray-50 transition-colors flex items-start gap-3"
                  >
                    <button
                      onClick={() => {
                        navigate(publicHandlePath(item.username || item.id));
                        onClose();
                      }}
                      className="flex-1 flex items-start gap-3 min-w-0"
                    >
                      {/* Avatar */}
                      <div className="w-12 h-12 rounded-full overflow-hidden bg-gradient-to-br from-blue-400 to-blue-600 flex-shrink-0">
                        {item.avatarUrl ? (
                          <img src={item.avatarUrl} alt="" className="w-full h-full object-cover" />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center">
                            <span className="text-white text-lg font-bold">
                              {item.displayName?.[0]?.toUpperCase() || 'U'}
                            </span>
                          </div>
                        )}
                      </div>

                      {/* Info */}
                      <div className="flex-1 min-w-0 text-left">
                        <p className="font-semibold text-gray-900 truncate">
                          {item.displayName || 'User'}
                        </p>
                        <p className="text-sm text-gray-600 truncate">
                          @{item.username || item.id}
                        </p>
                        {item.bio && (
                          <p className="text-sm text-gray-500 line-clamp-2 mt-1">
                            {item.bio}
                          </p>
                        )}
                      </div>
                    </button>

                    {/* Follow Button */}
                    {currentUser && !isSelf && (
                      <Button
                        size="sm"
                        variant={isFollowing ? 'outline' : 'default'}
                        className={isFollowing ? '' : 'bg-teal-600 hover:bg-teal-700'}
                        onClick={() => handleToggleFollow(item.id)}
                      >
                        {isFollowing ? 'Following' : 'Follow'}
                      </Button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </motion.div>
    </div>
  );
}