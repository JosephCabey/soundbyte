import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';
import { Button } from '@/components/ui/button';
import { Loader2, Plus, Check } from 'lucide-react';
import AuthPrompt from '../auth/AuthPrompt';

export default function TopicFollowButton({ topic, size = 'sm' }) {
  const queryClient = useQueryClient();
  const [showAuthPrompt, setShowAuthPrompt] = useState(false);

  const { data: user } = useQuery({
    queryKey: ['currentUser'],
    queryFn: () => base44.auth.me(),
    retry: false,
  });

  const { data: follows, isLoading } = useQuery({
    queryKey: ['topicFollow', user?.email, topic],
    queryFn: () => base44.entities.TopicFollow.filter({
      user_id: user.email,
      topic: topic,
    }),
    enabled: !!user?.email && !!topic,
  });

  const isFollowing = follows && follows.length > 0;

  const followMutation = useMutation({
    mutationFn: async () => {
      if (isFollowing) {
        await base44.entities.TopicFollow.delete(follows[0].id);
      } else {
        await base44.entities.TopicFollow.create({
          user_id: user.email,
          topic: topic,
        });
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['topicFollow'] });
      queryClient.invalidateQueries({ queryKey: ['bytes'] });
    },
  });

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
        variant={isFollowing ? 'secondary' : 'outline'}
        onClick={handleClick}
        disabled={followMutation.isLoading || isLoading}
      >
      {followMutation.isLoading ? (
        <Loader2 className="w-3 h-3 animate-spin" />
      ) : isFollowing ? (
        <>
          <Check className="w-3 h-3 mr-1" />
          Following
        </>
      ) : (
        <>
          <Plus className="w-3 h-3 mr-1" />
          Follow
        </>
      )}
      </Button>
    </>
  );
}