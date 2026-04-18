import React from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';
import { Button } from '@/components/ui/button';
import { UserPlus, UserMinus, Loader2 } from 'lucide-react';
import { toast } from 'sonner';

export default function FollowButton({ handle, size = 'sm' }) {
  const queryClient = useQueryClient();

  const { data: currentUser } = useQuery({
    queryKey: ['currentUser'],
    queryFn: () => base44.auth.me(),
    retry: false,
  });

  const { data: followerCount = 0 } = useQuery({
    queryKey: ['channelFollowerCount', handle],
    queryFn: async () => {
      const follows = await base44.entities.AccountFollow.filter({
        target_type: 'channel',
        target_handle: handle
      });
      return follows.length;
    },
    enabled: !!handle,
  });

  const { data: isFollowing = false } = useQuery({
    queryKey: ['isFollowingChannel', handle, currentUser?.email],
    queryFn: async () => {
      if (!currentUser?.email) return false;
      const follows = await base44.entities.AccountFollow.filter({
        follower_user_id: currentUser.email,
        target_type: 'channel',
        target_handle: handle
      });
      return follows.length > 0;
    },
    enabled: !!handle && !!currentUser?.email,
  });

  const toggleFollowMutation = useMutation({
    mutationFn: async () => {
      if (!currentUser?.email) {
        base44.auth.redirectToLogin();
        return;
      }

      if (isFollowing) {
        // Unfollow
        const follows = await base44.entities.AccountFollow.filter({
          follower_user_id: currentUser.email,
          target_type: 'channel',
          target_handle: handle
        });
        if (follows.length > 0) {
          await base44.entities.AccountFollow.delete(follows[0].id);
        }
      } else {
        // Follow
        await base44.entities.AccountFollow.create({
          follower_user_id: currentUser.email,
          target_type: 'channel',
          target_handle: handle
        });
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['channelFollowerCount', handle] });
      queryClient.invalidateQueries({ queryKey: ['isFollowingChannel', handle] });
      toast.success(isFollowing ? 'Unfollowed' : 'Followed');
    },
    onError: (error) => {
      toast.error(`Failed: ${error.message}`);
    },
  });

  const handleClick = () => {
    if (!currentUser) {
      base44.auth.redirectToLogin();
      return;
    }
    toggleFollowMutation.mutate();
  };

  return (
    <div className="flex items-center gap-3">
      <Button
        size={size}
        onClick={handleClick}
        disabled={toggleFollowMutation.isPending}
        className={isFollowing ? 'bg-gray-600 hover:bg-gray-700' : 'bg-teal-600 hover:bg-teal-700'}
      >
        {toggleFollowMutation.isPending ? (
          <Loader2 className="w-4 h-4 mr-1 animate-spin" />
        ) : isFollowing ? (
          <UserMinus className="w-4 h-4 mr-1" />
        ) : (
          <UserPlus className="w-4 h-4 mr-1" />
        )}
        {isFollowing ? 'Following' : 'Follow'}
      </Button>
      {followerCount > 0 && (
        <span className="text-sm text-gray-600">
          <span className="font-semibold text-gray-900">{followerCount}</span> follower{followerCount !== 1 ? 's' : ''}
        </span>
      )}
    </div>
  );
}