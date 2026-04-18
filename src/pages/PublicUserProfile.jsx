import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';
import { useParams } from 'react-router-dom';
import { Loader2, Users, Music, ClipboardCopy, Check } from 'lucide-react';
import { motion } from 'framer-motion';
import { Link } from 'react-router-dom';
import ByteCard from '../components/byte/ByteCard';
import FollowButton from '../components/follow/FollowButton';
import { publicHandleUrl } from '../components/utils/publicUrls';
import { toast } from 'sonner';
import { useState } from 'react';

export default function PublicUserProfile() {
  const { handle: rawHandle } = useParams();
  const [linkCopied, setLinkCopied] = useState(false);
  
  // Normalize handle: decode, strip @, lowercase
  const handle = rawHandle
    ? decodeURIComponent(rawHandle).trim()
        .replace(/^@/, '')
        .toLowerCase()
    : '';

  // Fetch all profiles and resolve by handle
  const { data: resolvedProfile, isLoading: resolving } = useQuery({
    queryKey: ['publicUserProfile', handle],
    queryFn: async () => {
      if (!handle) return null;
      
      const profiles = await base44.entities.UserProfile.list('-created_date', 1000);
      const profile = profiles.find(p => {
        const profileHandle = (p.username || '').toLowerCase().replace(/^@/, '');
        return profileHandle === handle;
      });
      
      return profile || null;
    },
    enabled: !!handle,
  });

  // Fetch public bytes for resolved user — strict creator-based filter only
   const { data: publicBytes, isLoading: bytesLoading } = useQuery({
    queryKey: ['publicUserBytes', resolvedProfile?.user_email],
    queryFn: async () => {
      if (!resolvedProfile?.user_email) return [];

      const bytes = await base44.entities.Byte.filter({
        user_id: resolvedProfile.user_email,
        status: 'published',
        visibility: 'public',
        is_test: false,
      }, '-publishedAt', 100);

      // CRITICAL: Defensive filter — ensure only bytes created by this user are shown
      // Do NOT use channel_id, channel_handle, or ownership fields as inclusion criteria
      const ownerBytes = bytes.filter(b => {
        const isOwned = b.user_id === resolvedProfile.user_email;

        // Log if a byte fails ownership check (dev/debug only)
        if (!isOwned && b.status === 'published') {
          console.warn(
            `[PublicUserProfile] Byte ${b.id} failed ownership check for @${resolvedProfile.username}`,
            { user_id: b.user_id, channel_id: b.channel_id, channel_handle: b.channel_handle }
          );
        }

        return isOwned && !b.deleted_at;
      });

      return ownerBytes;
    },
    enabled: !!resolvedProfile?.user_email,
   });

  // Fetch follower/following counts
  const { data: stats } = useQuery({
    queryKey: ['userStats', resolvedProfile?.user_email],
    queryFn: async () => {
      if (!resolvedProfile?.user_email) return { followers: 0, following: 0 };
      
      const followers = await base44.entities.Follow.filter({
        following_user_id: resolvedProfile.user_email,
      });
      const following = await base44.entities.Follow.filter({
        follower_user_id: resolvedProfile.user_email,
      });
      
      return {
        followers: followers.length,
        following: following.length,
      };
    },
    enabled: !!resolvedProfile?.user_email,
  });

  if (resolving) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="w-8 h-8 animate-spin text-[#2BB3BB]" />
      </div>
    );
  }

  // Not found
  if (!resolvedProfile) {
    return (
      <div className="flex flex-col items-center justify-center h-screen px-4">
        <Users className="w-16 h-16 text-gray-300 mb-4" />
        <h1 className="text-2xl font-bold text-gray-900 mb-2">User Not Found</h1>
        <p className="text-gray-600 mb-6">
          Couldn't find a user with handle <strong>@{handle}</strong>
        </p>
        <Link 
          to="/"
          className="px-6 py-2 bg-[#2BB3BB] text-white rounded-full font-medium hover:bg-[#229A9A] transition-colors"
        >
          Go Home
        </Link>
      </div>
    );
  }

  const displayName = resolvedProfile?.display_name || 'User';
  const username = resolvedProfile?.username || handle;
  const avatarUrl = resolvedProfile?.avatar_url;
  const bio = resolvedProfile?.bio;

  return (
    <div>
      {/* Profile Header */}
      <div className="p-6 bg-gradient-to-b from-gray-50 to-white">
        <div className="flex items-start gap-4">
          <div className="w-20 h-20 rounded-full bg-gray-200 overflow-hidden flex-shrink-0">
            {avatarUrl ? (
              <img src={avatarUrl} alt="" className="w-full h-full object-cover" />
            ) : (
              <div className="w-full h-full bg-gradient-to-br from-[#2BB3BB] to-[#FF6B35]" />
            )}
          </div>
          <div className="flex-1">
            <h2 className="text-xl font-bold text-gray-900">{displayName}</h2>
            <p className="text-gray-500">@{username}</p>
            {bio && (
              <p className="text-gray-600 mt-2 text-sm">{bio}</p>
            )}
          </div>
        </div>

        {/* Stats */}
        <div className="flex gap-6 mt-6">
          <div className="text-center">
            <p className="text-xl font-bold text-gray-900">{publicBytes?.length || 0}</p>
            <p className="text-sm text-gray-500">Bytes</p>
          </div>
          <div className="text-center">
            <p className="text-xl font-bold text-gray-900">{stats?.followers || 0}</p>
            <p className="text-sm text-gray-500">Followers</p>
          </div>
          <div className="text-center">
            <p className="text-xl font-bold text-gray-900">{stats?.following || 0}</p>
            <p className="text-sm text-gray-500">Following</p>
          </div>
        </div>

        {/* Actions */}
         <div className="mt-6 flex gap-3">
           <FollowButton 
             accountId={resolvedProfile.user_email} 
             accountType="user" 
             size="default"
             variant="default"
           />
           <button
             onClick={() => {
               const url = publicHandleUrl(username);
               navigator.clipboard.writeText(url);
               toast.success('Link copied ✓', { duration: 2000 });
               setLinkCopied(true);
               setTimeout(() => setLinkCopied(false), 1500);
               if (window.navigator.vibrate) {
                 window.navigator.vibrate(30);
               }
             }}
             className={`flex-1 px-4 py-2.5 rounded-full font-medium transition-all ${linkCopied ? 'bg-green-50 border border-green-300 text-green-700' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'}`}
           >
             {linkCopied ? (
               <>
                 <Check className="w-4 h-4 inline mr-2" />
                 Copied!
               </>
             ) : (
               <>
                 <ClipboardCopy className="w-4 h-4 inline mr-2" />
                 Share
               </>
             )}
           </button>
         </div>
      </div>

      {/* Public Bytes */}
      <div className="border-t border-gray-100">
        <div className="px-4 py-3 bg-gray-50">
          <h3 className="font-semibold text-gray-900">Bytes</h3>
        </div>

        {bytesLoading ? (
          <div className="flex items-center justify-center h-32">
            <Loader2 className="w-6 h-6 animate-spin text-[#2BB3BB]" />
          </div>
        ) : !publicBytes || publicBytes.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-32 text-gray-500">
            <Music className="w-8 h-8 mb-2" />
            <p>No Bytes yet</p>
          </div>
        ) : (
          <div className="divide-y divide-gray-100">
            {publicBytes.map((byte) => (
              <ByteCard 
                key={byte.id} 
                byte={byte} 
                currentUser={null}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}