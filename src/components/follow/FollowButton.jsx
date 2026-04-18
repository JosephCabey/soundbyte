import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';
import { Button } from '@/components/ui/button';
import { Loader2, UserPlus, UserCheck } from 'lucide-react';
import AuthPrompt from '../auth/AuthPrompt';

export default function FollowButton({ accountId, accountType, size = 'default', variant = 'default' }) {
  const queryClient = useQueryClient();
  const [showAuthPrompt, setShowAuthPrompt] = useState(false);

  const { data: user } = useQuery({
    queryKey: ['currentUser'],
    queryFn: () => base44.auth.me(),
    retry: false,
  });

  const { data: userProfile } = useQuery({
    queryKey: ['userProfile', user?.email],
    queryFn: () => base44.entities.UserProfile.filter({ user_email: user.email }),
    enabled: !!user?.email,
  });

  const profile = userProfile?.[0];

  // For user follows, use Follow entity; for channels, use AccountFollow
  const isUserFollow = accountType === 'user';

  const { data: follows, isLoading } = useQuery({
    queryKey: isUserFollow ? ['follow', user?.email, accountId] : ['accountFollow', user?.email, accountId],
    queryFn: async () => {
      if (isUserFollow) {
        return base44.entities.Follow.filter({
          follower_user_id: user.email,
          following_user_id: accountId,
        });
      } else {
        return base44.entities.AccountFollow.filter({
          follower_user_id: user.email,
          following_account_id: accountId,
        });
      }
    },
    enabled: !!user?.email && !!accountId,
  });

  const isFollowing = follows && follows.length > 0;

  const followMutation = useMutation({
    mutationFn: async () => {
      if (isUserFollow) {
        // Use authoritative backend function for user-to-user follows
        const response = await base44.functions.invoke('toggleFollow', { 
          targetUserId: accountId 
        });
        return response.data;
      } else {
        // Account/channel follow (keep existing logic)
        if (isFollowing) {
          await base44.entities.AccountFollow.delete(follows[0].id);
        } else {
          await base44.entities.AccountFollow.create({
            follower_user_id: user.email,
            following_account_id: accountId,
            account_type: accountType,
          });
          
          // Create notification for followed user (only for user accounts, non-blocking)
          if (accountType === 'user' && accountId !== user.email && profile) {
            try {
              await base44.entities.Notification.create({
                user_id: accountId,
                type: 'follow',
                actor_user_id: user.email,
                actor_display_name: profile.display_name || user.full_name || 'User',
                actor_avatar_url: profile.avatar_url || '',
              });
            } catch (err) {
              console.error('Failed to create notification:', err);
            }
          }
        }
        return null;
      }
    },
    onMutate: async () => {
      // Optimistic updates
      const followQueryKey = isUserFollow ? ['follow', user?.email, accountId] : ['accountFollow', user?.email, accountId];
      
      // Cancel outgoing queries
      await queryClient.cancelQueries({ queryKey: followQueryKey });
      
      // Snapshot previous values
      const previousFollows = queryClient.getQueryData(followQueryKey);
      const previousTargetProfile = queryClient.getQueryData(['userProfile', accountId]);
      const previousCurrentProfile = queryClient.getQueryData(['userProfile', user.email]);
      
      // Optimistically update follow state
      queryClient.setQueryData(followQueryKey, (old) => {
        if (isFollowing) {
          return [];
        } else {
          return [{ id: 'optimistic', follower_user_id: user.email, following_user_id: accountId }];
        }
      });
      
      // Update follower/following counts optimistically
      if (isUserFollow) {
        // Update target user's follower count
        queryClient.setQueryData(['userProfile', accountId], (old) => {
          if (!old || !old[0]) return old;
          const profile = old[0];
          return [{
            ...profile,
            followers_count: isFollowing 
              ? Math.max(0, (profile.followers_count || 0) - 1)
              : (profile.followers_count || 0) + 1
          }];
        });
        
        // Update current user's following count
        queryClient.setQueryData(['userProfile', user.email], (old) => {
          if (!old || !old[0]) return old;
          const profile = old[0];
          return [{
            ...profile,
            following_count: isFollowing 
              ? Math.max(0, (profile.following_count || 0) - 1)
              : (profile.following_count || 0) + 1
          }];
        });
      }
      
      return { previousFollows, previousTargetProfile, previousCurrentProfile };
    },
    onSuccess: (data) => {
      if (isUserFollow && data) {
        // Update counts with authoritative backend values
        console.log('✅ [FollowButton] Backend returned:', data);
        
        queryClient.setQueryData(['userProfile', accountId], (old) => {
          if (!old || !old[0]) return old;
          return [{
            ...old[0],
            followers_count: data.followersCount,
          }];
        });
        
        queryClient.setQueryData(['userProfile', user.email], (old) => {
          if (!old || !old[0]) return old;
          return [{
            ...old[0],
            following_count: data.followingCount,
          }];
        });
      }
    },
    onError: (err, variables, context) => {
      console.error('❌ [FollowButton] Error:', err);
      // Rollback on error
      const followQueryKey = isUserFollow ? ['follow', user?.email, accountId] : ['accountFollow', user?.email, accountId];
      
      if (context?.previousFollows) {
        queryClient.setQueryData(followQueryKey, context.previousFollows);
      }
      if (context?.previousTargetProfile) {
        queryClient.setQueryData(['userProfile', accountId], context.previousTargetProfile);
      }
      if (context?.previousCurrentProfile) {
        queryClient.setQueryData(['userProfile', user.email], context.previousCurrentProfile);
      }
    },
    onSettled: () => {
      // Refetch to ensure consistency
      const followQueryKey = isUserFollow ? ['follow', user?.email, accountId] : ['accountFollow', user?.email, accountId];
      queryClient.invalidateQueries({ queryKey: followQueryKey });
      queryClient.invalidateQueries({ queryKey: ['userProfile', accountId] });
      queryClient.invalidateQueries({ queryKey: ['userProfile', user.email] });
      queryClient.invalidateQueries({ queryKey: ['accountFollow'] });
      queryClient.invalidateQueries({ queryKey: ['bytes'] });
    },
  });

  if (user?.email === accountId && accountType === 'user') return null;

  const handleClick = (e) => {
    e.stopPropagation();
    if (!user) {
      setShowAuthPrompt(true);
      return;
    }
    followMutation.mutate();
  };

  return (
    <>
      <AuthPrompt 
        isOpen={showAuthPrompt} 
        onClose={() => setShowAuthPrompt(false)}
        action="follow"
      />
      <Button
        size={size}
        variant={isFollowing ? 'outline' : variant}
        onClick={handleClick}
        disabled={followMutation.isLoading || isLoading}
        className={isFollowing ? 'border-gray-300' : ''}
      >
      {followMutation.isLoading ? (
        <Loader2 className="w-4 h-4 animate-spin" />
      ) : isFollowing ? (
        <>
          <UserCheck className="w-4 h-4 mr-2" />
          Following
        </>
      ) : (
        <>
          <UserPlus className="w-4 h-4 mr-2" />
          Follow
        </>
      )}
      </Button>
    </>
  );
}