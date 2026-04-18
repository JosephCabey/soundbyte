import React, { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';
import { Edit2, Loader2, LogOut, Sparkles, FileText, BarChart3, Music, Clock, Share2, ClipboardCopy, Check, MoreVertical, UserMinus } from 'lucide-react';
import { createPageUrl } from '../utils';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { toast } from 'sonner';
import ByteCard from '../components/byte/ByteCard';
import AvatarUploader from '../components/profile/AvatarUploader';
import ByteAnalytics from '../components/analytics/ByteAnalytics';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { publicHandleUrl, publicHandlePath, getPublicBaseUrl } from '../components/utils/publicUrls';
import FollowButton from '../components/follow/FollowButton';
import { getUserPublishedBytes } from '../components/utils/userByteHelpers';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

export default function Profile() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [isEditing, setIsEditing] = useState(false);
  const [editForm, setEditForm] = useState({});
  const [contentFilter, setContentFilter] = useState('published');
  const [showAnalytics, setShowAnalytics] = useState(false);
  const [copyLinkCopied, setCopyLinkCopied] = useState(false);

  const { data: currentUser } = useQuery({
    queryKey: ['currentUser'],
    queryFn: () => base44.auth.me(),
  });

  // Always load current user - ignore any query params
  const targetUserId = currentUser?.email;

  const { data: userProfile, isLoading: profileLoading } = useQuery({
    queryKey: ['userProfile', targetUserId],
    queryFn: async () => {
      const profiles = await base44.entities.UserProfile.filter({ user_email: targetUserId });
      
      // Compute live follower/following counts from Follow table
      if (profiles.length > 0) {
        const followers = await base44.entities.Follow.filter({ following_user_id: targetUserId });
        const following = await base44.entities.Follow.filter({ follower_user_id: targetUserId });
        
        profiles[0].followers_count = followers.length;
        profiles[0].following_count = following.length;
      }
      
      return profiles;
    },
    enabled: !!targetUserId,
  });

  const profile = userProfile?.[0];

  const { data: userBytes, isLoading: bytesLoading } = useQuery({
    queryKey: ['userBytes', targetUserId, contentFilter, profile?.username],
    queryFn: async () => {
      let bytes = [];
      
      if (contentFilter === 'published') {
        // Use canonical helper for published bytes
        bytes = await getUserPublishedBytes(base44, targetUserId);
      } else if (contentFilter === 'drafts') {
        bytes = await base44.entities.Byte.filter({
          user_id: targetUserId,
          status: 'draft'
        }, '-publishedAt', 100);
      } else if (contentFilter === 'private') {
        bytes = await base44.entities.Byte.filter({
          user_id: targetUserId,
          visibility: 'private',
          status: 'published'
        }, '-publishedAt', 100);
      } else if (contentFilter === 'test') {
        bytes = await base44.entities.Byte.filter({
          user_id: targetUserId,
          is_test: true
        }, '-publishedAt', 100);
      }
      
      return bytes.filter(b => !b.deleted_at);
    },
    enabled: !!targetUserId,
    refetchInterval: 3000,
  });

  const { data: userPlaylists } = useQuery({
    queryKey: ['userPlaylists', targetUserId],
    queryFn: async () => {
      return base44.entities.Playlist.filter({ user_id: targetUserId }, '-created_date', 10);
    },
    enabled: !!targetUserId,
  });

  const { data: pinnedByte } = useQuery({
    queryKey: ['pinnedByte', profile?.pinned_byte_id],
    queryFn: async () => {
      const bytes = await base44.entities.Byte.filter({ id: profile.pinned_byte_id });
      return bytes[0];
    },
    enabled: !!profile?.pinned_byte_id,
  });

  const { data: userChannels, refetch: refetchChannels } = useQuery({
    queryKey: ['userChannels', currentUser?.email],
    queryFn: async () => {
      const allChannels = await base44.entities.AiChannel.list();
      return allChannels.filter(ch => ch.owner_user_id === currentUser?.email);
    },
    enabled: !!currentUser?.email,
  });

  const removeChannelOwnershipMutation = useMutation({
    mutationFn: async (channel) => {
      await base44.entities.AiChannel.update(channel.id, {
        owner_user_id: null,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['userChannels', currentUser?.email] });
      queryClient.invalidateQueries({ queryKey: ['myChannels', currentUser?.email] });
      toast.success('Ownership removed from channel');
    },
    onError: (error) => {
      toast.error('Failed to remove ownership: ' + error.message);
    },
  });

  const updateProfileMutation = useMutation({
    mutationFn: async (data) => {
      if (profile) {
        await base44.entities.UserProfile.update(profile.id, data);
      } else {
        await base44.entities.UserProfile.create({
          user_email: currentUser.email,
          ...data,
        });
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['userProfile'] });
      setIsEditing(false);
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (byteId) => base44.entities.Byte.delete(byteId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['userBytes'] });
      queryClient.invalidateQueries({ queryKey: ['bytes'] });
    },
  });

  const pinByteMutation = useMutation({
    mutationFn: async (byteId) => {
      if (profile) {
        await base44.entities.UserProfile.update(profile.id, { pinned_byte_id: byteId });
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['userProfile'] });
      toast.success('Byte pinned to profile');
    },
  });

  const unpinByteMutation = useMutation({
    mutationFn: async () => {
      if (profile) {
        await base44.entities.UserProfile.update(profile.id, { pinned_byte_id: null });
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['userProfile'] });
      toast.success('Byte unpinned');
    },
  });

  const isOwnProfile = !profile || currentUser?.email === targetUserId;

  const openEditDialog = () => {
    setEditForm({
      display_name: profile?.display_name || currentUser?.full_name || '',
      username: profile?.username || currentUser?.email?.split('@')[0] || '',
      bio: profile?.bio || '',
      avatar_url: profile?.avatar_url || '',
    });
    setIsEditing(true);
  };

  const handleSaveProfile = () => {
    updateProfileMutation.mutate(editForm);
    // Haptic feedback on save
    if (window.navigator.vibrate) {
      window.navigator.vibrate(50);
    }
  };

  const handleAvatarChange = (newAvatarUrl) => {
    setEditForm({ ...editForm, avatar_url: newAvatarUrl });
  };

  const handleLogout = () => {
    base44.auth.logout(createPageUrl('Home'));
  };

  useEffect(() => {
    const handlePinByte = (e) => {
      const byteId = e.detail;
      if (profile?.pinned_byte_id === byteId) {
        unpinByteMutation.mutate();
      } else {
        pinByteMutation.mutate(byteId);
      }
    };

    window.addEventListener('pinByte', handlePinByte);
    return () => window.removeEventListener('pinByte', handlePinByte);
  }, [profile?.pinned_byte_id, pinByteMutation, unpinByteMutation]);

  if (profileLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="w-8 h-8 animate-spin text-[#2BB3BB]" />
      </div>
    );
  }

  const displayName = profile?.display_name || currentUser?.full_name || 'User';
  const username = profile?.username || targetUserId?.split('@')[0] || 'user';
  const avatarUrl = profile?.avatar_url;

  return (
    <div>
      {/* My Profile Label */}
      <div className="px-6 py-3 bg-blue-50 border-b border-blue-100">
        <p className="text-sm font-semibold text-blue-900">My Profile</p>
      </div>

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
            {profile?.bio && (
              <p className="text-gray-600 mt-2 text-sm">{profile.bio}</p>
            )}
          </div>
        </div>

        {/* Stats */}
        <div className="flex gap-6 mt-6">
          <div className="text-center">
            <p className="text-xl font-bold text-gray-900">{userBytes?.length || 0}</p>
            <p className="text-sm text-gray-500">Bytes</p>
          </div>
          <button
            onClick={() => navigate(createPageUrl(`FollowersList?userId=${targetUserId}`))}
            className="text-center hover:opacity-70 transition-opacity"
          >
            <p className="text-xl font-bold text-gray-900">{profile?.followers_count || 0}</p>
            <p className="text-sm text-gray-500">Followers</p>
          </button>
          <button
            onClick={() => navigate(createPageUrl(`FollowingList?userId=${targetUserId}`))}
            className="text-center hover:opacity-70 transition-opacity"
          >
            <p className="text-xl font-bold text-gray-900">{profile?.following_count || 0}</p>
            <p className="text-sm text-gray-500">Following</p>
          </button>
        </div>

        {/* Actions */}
        <div className="space-y-3 mt-6">
          {isOwnProfile ? (
            <>
              {/* Admin Link - Primary */}
              {currentUser?.role === 'admin' && (
                <Link to={createPageUrl('FoundersDashboard')}>
                  <motion.div whileTap={{ scale: 0.97 }}>
                    <Button
                      className="w-full h-12 rounded-full bg-[#2BB3BB] hover:bg-[#229A9A] text-white font-semibold shadow-md hover:shadow-lg transition-all"
                    >
                      <Sparkles className="w-5 h-5 mr-2" />
                      Founders Dashboard
                    </Button>
                  </motion.div>
                </Link>
              )}

              {/* Playback History */}
              <Link to={createPageUrl('PlaybackHistory')}>
                <Button
                  variant="outline"
                  className="w-full h-11 rounded-full"
                >
                  <Clock className="w-4 h-4 mr-2" />
                  Playback History
                </Button>
              </Link>

              {/* Edit Profile & Copy Link - Side by side */}
              <div className="flex gap-3">
                <Button
                  onClick={openEditDialog}
                  variant="outline"
                  className="flex-1 h-11 rounded-full"
                >
                  <Edit2 className="w-4 h-4 mr-2" />
                  Edit
                </Button>
                <Button
                    onClick={() => {
                      const url = publicHandleUrl(username);
                      navigator.clipboard.writeText(url);
                      toast.success('Link copied ✓', { duration: 2000 });
                      
                      setCopyLinkCopied(true);
                      setTimeout(() => setCopyLinkCopied(false), 1500);
                      
                      // Haptic feedback
                      if (window.navigator.vibrate) {
                        window.navigator.vibrate(50);
                      }
                    }}
                    variant="outline"
                    className={`flex-1 h-11 rounded-full transition-all ${copyLinkCopied ? 'bg-green-50 border-green-300 text-green-700' : ''}`}
                    disabled={!username}
                    title={!username ? 'Set a handle to enable public link' : 'Copy public profile link'}
                  >
                    {copyLinkCopied ? (
                      <>
                        <Check className="w-4 h-4 mr-2" />
                        Copied!
                      </>
                    ) : (
                      <>
                        <ClipboardCopy className="w-4 h-4 mr-2" />
                        Copy Link
                      </>
                    )}
                  </Button>
              </div>

              {/* Logout */}
              <Button
                onClick={handleLogout}
                variant="ghost"
                className="w-full rounded-full text-gray-500"
              >
                <LogOut className="w-4 h-4 mr-2" />
                Log Out
              </Button>
            </>
          ) : (
            <div className="flex gap-3">
              <FollowButton 
                accountId={targetUserId} 
                accountType="user" 
                size="default"
                variant="default"
              />
              <Button
                variant="outline"
                className={`flex-1 h-11 rounded-full transition-all ${copyLinkCopied ? 'bg-green-50 border-green-300 text-green-700' : ''}`}
                onClick={() => {
                  const url = publicHandleUrl(username);
                  navigator.clipboard.writeText(url);
                  toast.success('Link copied ✓', { duration: 2000 });

                  setCopyLinkCopied(true);
                  setTimeout(() => setCopyLinkCopied(false), 1500);

                  // Haptic feedback
                  if (window.navigator.vibrate) {
                    window.navigator.vibrate(50);
                  }
                }}
              >
                {copyLinkCopied ? (
                  <>
                    <Check className="w-4 h-4 mr-2" />
                    Copied!
                  </>
                ) : (
                  <>
                    <Share2 className="w-4 h-4 mr-2" />
                    Share
                  </>
                )}
              </Button>
            </div>
          )}
        </div>
      </div>

      {/* Channels Section */}
      {userChannels && userChannels.length > 0 && (
        <div className="p-6 border-t border-gray-100 bg-gray-50">
          <h3 className="text-sm font-semibold text-gray-900 mb-4 flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-purple-600" />
            Channels
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {userChannels.map((channel) => (
              <div key={channel.id} className="bg-white rounded-lg p-4 shadow-sm hover:shadow-md transition-shadow">
                <div className="flex items-start gap-3">
                  <Link
                    to={createPageUrl(`ChannelPage?handle=${channel.handle}`)}
                    className="flex-1 min-w-0"
                  >
                    <div className="flex items-start gap-3">
                      <div className="w-12 h-12 rounded-full bg-gradient-to-br from-purple-400 to-pink-600 flex items-center justify-center flex-shrink-0 overflow-hidden">
                        {channel.avatar_url ? (
                          <img src={channel.avatar_url} alt="" className="w-full h-full object-cover" />
                        ) : (
                          <span className="text-white font-bold text-lg">
                            {channel.display_name?.[0]?.toUpperCase() || 'C'}
                          </span>
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <h4 className="font-semibold text-gray-900 truncate">{channel.display_name}</h4>
                        <p className="text-sm text-gray-500">@{channel.handle}</p>
                        <p className="text-xs text-gray-600 mt-1 line-clamp-2">{channel.description || 'No description'}</p>
                      </div>
                    </div>
                  </Link>
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button variant="ghost" size="icon" className="flex-shrink-0">
                        <MoreVertical className="w-4 h-4" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                       <DropdownMenuItem
                         onClick={(e) => {
                           e.preventDefault();
                           if (confirm(`Remove your ownership of "${channel.display_name}"?`)) {
                             removeChannelOwnershipMutation.mutate(channel);
                           }
                         }}
                       >
                         <UserMinus className="w-4 h-4 mr-2 text-orange-600" />
                         <span className="text-orange-600">Remove Ownership</span>
                       </DropdownMenuItem>
                     </DropdownMenuContent>
                  </DropdownMenu>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Pinned Byte */}
      {pinnedByte && (
        <div className="p-6 border-t border-gray-100 bg-gradient-to-b from-blue-50/50 to-white">
          <div className="flex items-center gap-2 mb-4">
            <div className="w-6 h-6 bg-blue-600 rounded-full flex items-center justify-center">
              <svg className="w-4 h-4 text-white" fill="currentColor" viewBox="0 0 20 20">
                <path d="M10 3a1 1 0 011 1v5h5a1 1 0 110 2h-5v5a1 1 0 11-2 0v-5H4a1 1 0 110-2h5V4a1 1 0 011-1z" transform="rotate(45 10 10)" />
              </svg>
            </div>
            <h3 className="text-sm font-semibold text-gray-900">Featured Byte</h3>
          </div>
          <ByteCard byte={pinnedByte} currentUser={currentUser} />
        </div>
      )}

      {/* Playlists Showcase */}
      {userPlaylists && userPlaylists.length > 0 && (
        <div className="p-6 border-t border-gray-100 bg-gray-50">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-semibold text-gray-900">Playlists</h3>
            <Link to={createPageUrl('Playlists')} className="text-[#2FB6B2] text-sm font-medium">
              View All →
            </Link>
          </div>
          <div className="grid grid-cols-2 gap-3">
            {userPlaylists.slice(0, 4).map((playlist) => (
              <Link
                key={playlist.id}
                to={createPageUrl(`PlaylistDetail?id=${playlist.id}`)}
                className="bg-white rounded-lg p-3 shadow-sm hover:shadow-md transition-shadow"
              >
                <div className="w-full aspect-square bg-gradient-to-br from-[#2FB6B2] to-[#229A9A] rounded-lg mb-2 flex items-center justify-center">
                  <Music className="w-8 h-8 text-white" />
                </div>
                <h4 className="font-semibold text-sm text-gray-900 truncate">{playlist.name}</h4>
                <p className="text-xs text-gray-500">{playlist.byte_ids?.length || 0} bytes</p>
              </Link>
            ))}
          </div>
        </div>
      )}

      {/* User's Bytes */}
      <div className="border-t border-gray-100">
              <div className="px-4 py-3 bg-gray-50">
                <div className="flex items-center gap-2 overflow-x-auto">
                  <button
                    onClick={() => { setContentFilter('published'); setShowAnalytics(false); }}
                    className={`px-4 py-2 rounded-full text-sm font-medium transition-colors whitespace-nowrap ${
                      contentFilter === 'published' && !showAnalytics
                        ? 'bg-[#2FB6B2] text-white'
                        : 'bg-white text-gray-700 hover:bg-gray-100'
                    }`}
                  >
                    Published
                  </button>
                  <button
                    onClick={() => { setContentFilter('drafts'); setShowAnalytics(false); }}
                    className={`px-4 py-2 rounded-full text-sm font-medium transition-colors whitespace-nowrap ${
                      contentFilter === 'drafts' && !showAnalytics
                        ? 'bg-[#2FB6B2] text-white'
                        : 'bg-white text-gray-700 hover:bg-gray-100'
                    }`}
                  >
                    <FileText className="w-3 h-3 inline mr-1" />
                    Drafts
                  </button>
                  <button
                    onClick={() => { setContentFilter('private'); setShowAnalytics(false); }}
                    className={`px-4 py-2 rounded-full text-sm font-medium transition-colors whitespace-nowrap ${
                      contentFilter === 'private' && !showAnalytics
                        ? 'bg-[#2FB6B2] text-white'
                        : 'bg-white text-gray-700 hover:bg-gray-100'
                    }`}
                  >
                    Private
                  </button>
                  {currentUser?.role === 'admin' && (
                    <button
                      onClick={() => { setContentFilter('test'); setShowAnalytics(false); }}
                      className={`px-4 py-2 rounded-full text-sm font-medium transition-colors whitespace-nowrap ${
                        contentFilter === 'test' && !showAnalytics
                          ? 'bg-[#2FB6B2] text-white'
                          : 'bg-white text-gray-700 hover:bg-gray-100'
                      }`}
                    >
                      Test Bytes
                    </button>
                  )}
                  <button
                    onClick={() => { setShowAnalytics(true); setContentFilter('published'); }}
                    className={`px-4 py-2 rounded-full text-sm font-medium transition-colors whitespace-nowrap ${
                      showAnalytics
                        ? 'bg-[#2FB6B2] text-white'
                        : 'bg-white text-gray-700 hover:bg-gray-100'
                    }`}
                  >
                    <BarChart3 className="w-3 h-3 inline mr-1" />
                    Analytics
                  </button>
                </div>
              </div>
        
        {bytesLoading ? (
          <div className="flex items-center justify-center h-32">
            <Loader2 className="w-6 h-6 animate-spin text-[#2BB3BB]" />
          </div>
        ) : showAnalytics ? (
          <div className="p-6 space-y-6">
            {userBytes && userBytes.length > 0 ? (
              userBytes.map((byte) => (
                <motion.div
                  key={byte.id}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="bg-white rounded-xl p-4 shadow-sm"
                >
                  <Link to={createPageUrl(`ByteDetail?id=${byte.id}`)} className="block mb-4">
                    <div className="flex items-start gap-3">
                      {/* Cover Art Thumbnail */}
                      <div className="w-16 h-16 rounded-lg overflow-hidden bg-gradient-to-br from-gray-200 to-gray-300 flex-shrink-0">
                        {byte.cover_image_url ? (
                          <img 
                            src={byte.cover_image_url} 
                            alt={byte.title || 'Byte cover'} 
                            className="w-full h-full object-cover"
                            loading="lazy"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center">
                            <Music className="w-6 h-6 text-gray-400" />
                          </div>
                        )}
                      </div>
                      
                      {/* Title and Date */}
                      <div className="flex-1 min-w-0">
                        <h4 className="font-semibold text-gray-900 truncate">
                          {byte.title || byte.caption_text?.substring(0, 50) || 'Untitled'}
                        </h4>
                        <p className="text-xs text-gray-500 mt-1">
                          {new Date(byte.created_date).toLocaleDateString()}
                        </p>
                      </div>
                    </div>
                  </Link>
                  <ByteAnalytics byte={byte} variant="compact" />
                </motion.div>
              ))
            ) : (
              <p className="text-center text-gray-500 py-8">No bytes to analyze</p>
            )}
          </div>
        ) : !userBytes || userBytes.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-32 text-gray-500">
            <p>No Bytes yet</p>
          </div>
        ) : (
          <div className="divide-y divide-gray-100">
            {userBytes.map((byte) => (
              <ByteCard 
                key={byte.id} 
                byte={byte} 
                currentUser={currentUser}
                onDelete={(id) => deleteMutation.mutate(id)}
              />
            ))}
          </div>
        )}
      </div>

      {/* Edit Profile Dialog */}
      <Dialog open={isEditing} onOpenChange={setIsEditing}>
        <DialogContent className="sm:max-w-md max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Edit Profile</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 pt-4">
            {/* Avatar Uploader */}
            <AvatarUploader
              currentAvatarUrl={editForm.avatar_url}
              displayName={editForm.display_name}
              onAvatarChange={handleAvatarChange}
            />

            <div>
              <label className="text-sm font-medium text-gray-700">Display Name</label>
              <Input
                value={editForm.display_name || ''}
                onChange={(e) => setEditForm({ ...editForm, display_name: e.target.value })}
                className="mt-1"
              />
            </div>
            <div>
              <label className="text-sm font-medium text-gray-700">Username</label>
              <Input
                value={editForm.username || ''}
                onChange={(e) => setEditForm({ ...editForm, username: e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, '') })}
                className="mt-1"
              />
            </div>
            <div>
              <label className="text-sm font-medium text-gray-700">Bio</label>
              <Textarea
                value={editForm.bio || ''}
                onChange={(e) => setEditForm({ ...editForm, bio: e.target.value })}
                className="mt-1"
                rows={3}
              />
            </div>
            <div className="flex gap-3 pt-4">
              <Button
                variant="outline"
                onClick={() => setIsEditing(false)}
                className="flex-1"
              >
                Cancel
              </Button>
              <Button
                onClick={handleSaveProfile}
                disabled={updateProfileMutation.isPending}
                className="flex-1 bg-[#2BB3BB] hover:bg-[#229A9A]"
              >
                {updateProfileMutation.isPending ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  'Save'
                )}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}