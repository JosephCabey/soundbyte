import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';
import { createPageUrl } from '../utils';
import { ArrowLeft, Settings, Users, Palette, FileText, MoreVertical, Eye, Trash2, Loader2, UserMinus } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { toast } from 'sonner';
import { publicHandleUrl } from '../components/utils/publicUrls';

import EditChannelModal from '../components/channel/EditChannelModal';

export default function MyChannels() {
  const navigate = useNavigate();
  const [deletingChannel, setDeletingChannel] = useState(null);
  const [editingChannel, setEditingChannel] = useState(null);

  const { data: user } = useQuery({
    queryKey: ['currentUser'],
    queryFn: () => base44.auth.me(),
  });

  const { data: userProfile } = useQuery({
    queryKey: ['userProfile', user?.email],
    queryFn: async () => {
      if (!user?.email) return null;
      const profiles = await base44.entities.UserProfile.filter({ user_email: user.email });
      return profiles[0] || null;
    },
    enabled: !!user?.email,
  });

  const { data: myChannels = [], isLoading, refetch } = useQuery({
    queryKey: ['myChannels', user?.email],
    queryFn: async () => {
      if (!user?.email) return [];
      const allChannels = await base44.entities.AiChannel.list();
      return allChannels.filter(ch => ch.owner_user_id === user.email);
    },
    enabled: !!user?.email,
  });

  const { data: channelStats } = useQuery({
    queryKey: ['channelStats', myChannels.map(ch => ch.id)],
    queryFn: async () => {
      const stats = {};
      for (const channel of myChannels) {
        const bytes = await base44.entities.Byte.filter({ ai_channel_id: channel.id, status: 'published' });
        const drafts = await base44.entities.AiByteDraft.filter({ channel_id: channel.id });
        stats[channel.id] = {
          published: bytes.length,
          drafts: drafts.length,
        };
      }
      return stats;
    },
    enabled: myChannels.length > 0,
  });

  const { data: profileStats } = useQuery({
    queryKey: ['profileStats', user?.email],
    queryFn: async () => {
      if (!user?.email) return null;
      const bytes = await base44.entities.Byte.filter({ 
        user_id: user.email, 
        status: 'published',
        visibility: 'public',
        is_test: false,
      });
      const validBytes = bytes.filter(b => !b.deleted_at);
      const follows = await base44.entities.Follow.filter({ follower_user_id: user.email });
      const followers = await base44.entities.Follow.filter({ following_user_id: user.email });
      return {
        bytes_count: validBytes.length,
        following_count: follows.length,
        followers_count: followers.length,
      };
    },
    enabled: !!user?.email,
  });

  const handleManageSettings = (channel) => {
    navigate(createPageUrl('ChannelDetail') + `?id=${channel.id}`);
  };

  const handleManageContent = (channel) => {
    navigate(createPageUrl('DraftQueue') + `?channel=${channel.id}`);
  };

  const handleManageBranding = (channel) => {
    navigate(createPageUrl('ChannelDetail') + `?id=${channel.id}&tab=branding`);
  };

  const handleViewPublic = (channel) => {
    window.open(publicHandleUrl(channel.handle), '_blank');
  };

  const handleRemoveOwnership = async (channel) => {
   if (!confirm(`Remove your ownership of "${channel.display_name}"? The channel will remain active but you won't be able to manage it anymore.`)) {
     return;
   }

   try {
     // Remove ownership by clearing both owner_user_id and created_by
     await base44.entities.AiChannel.update(channel.id, {
       owner_user_id: null,
       created_by: null,
     });

     toast.success(`Ownership removed from "${channel.display_name}"`);
     refetch();
   } catch (error) {
     toast.error('Failed to remove ownership: ' + error.message);
   }
  };

  const handleDeleteChannel = async (channel) => {
    if (!confirm(`Delete channel "${channel.display_name}"? This will also delete all associated bytes and drafts.`)) {
      return;
    }

    setDeletingChannel(channel.id);
    try {
      // Delete all bytes
      const bytes = await base44.entities.Byte.filter({ channel_id: channel.id });
      await Promise.all(bytes.map(b => base44.entities.Byte.delete(b.id)));

      // Delete all drafts
      const drafts = await base44.entities.AiByteDraft.filter({ channel_id: channel.id });
      await Promise.all(drafts.map(d => base44.entities.AiByteDraft.delete(d.id)));

      // Delete channel
      await base44.entities.AiChannel.delete(channel.id);

      toast.success(`Channel "${channel.display_name}" deleted`);
      refetch();
    } catch (error) {
      toast.error('Failed to delete channel: ' + error.message);
    } finally {
      setDeletingChannel(null);
    }
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="w-8 h-8 animate-spin text-purple-600" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-50 to-gray-100 p-4 md:p-6">
      <div className="max-w-6xl mx-auto">
        {/* Header */}
        <div className="mb-6 flex items-center justify-between">
          <div>
            <div className="flex items-center gap-3 mb-2">
              <button
                onClick={() => navigate(createPageUrl('FoundersDashboard'))}
                className="p-2 hover:bg-white rounded-lg transition-colors"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
              <h1 className="text-2xl md:text-3xl font-bold text-gray-900">My Channels</h1>
            </div>
            <p className="text-sm text-gray-600 ml-14">
              Channels you own and manage
            </p>
          </div>
          <Button
            onClick={() => navigate(createPageUrl('ChannelStudio'))}
            className="bg-purple-600 hover:bg-purple-700"
          >
            Create Channel
          </Button>
        </div>

        {/* Stats Overview */}
         <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
           <Card>
             <CardContent className="pt-6">
               <div className="text-center">
                 <p className="text-3xl font-bold text-gray-900">{myChannels.length + (userProfile ? 1 : 0)}</p>
                 <p className="text-sm text-gray-600 mt-1">Total Channels</p>
               </div>
             </CardContent>
           </Card>
          <Card>
            <CardContent className="pt-6">
              <div className="text-center">
                <p className="text-3xl font-bold text-gray-900">
                   {(channelStats ? Object.values(channelStats).reduce((sum, s) => sum + s.published, 0) : 0) + (profileStats?.bytes_count || 0)}
                 </p>
                <p className="text-sm text-gray-600 mt-1">Published Bytes</p>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-6">
              <div className="text-center">
                <p className="text-3xl font-bold text-gray-900">
                  {channelStats ? Object.values(channelStats).reduce((sum, s) => sum + s.drafts, 0) : 0}
                </p>
                <p className="text-sm text-gray-600 mt-1">Drafts</p>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Channels List */}
         {myChannels.length === 0 && !userProfile ? (
           <Card className="text-center py-12">
             <p className="text-gray-600 mb-4">You don't own any channels yet</p>
             <Button
               onClick={() => navigate(createPageUrl('ChannelStudio'))}
               className="bg-purple-600 hover:bg-purple-700"
             >
               Create Your First Channel
             </Button>
           </Card>
         ) : (
           <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
             {userProfile && (
               <button
                 onClick={() => navigate(createPageUrl(`PublicHandle?handle=${userProfile.username}`))}
                 className="block hover:shadow-lg transition-shadow"
               >
                 <Card key="user-profile" className="border-2 border-blue-200 bg-blue-50 h-full">
                   <CardHeader className="pb-4">
                     <div className="flex items-start justify-between">
                       <div className="flex items-center gap-3">
                         <div className="w-12 h-12 rounded-full overflow-hidden bg-gradient-to-br from-blue-400 to-blue-600 flex items-center justify-center">
                           {userProfile.avatar_url ? (
                             <img src={userProfile.avatar_url} alt="" className="w-full h-full object-cover" />
                           ) : (
                             <span className="text-white font-bold text-lg">
                               {userProfile.display_name?.[0]?.toUpperCase() || 'U'}
                             </span>
                           )}
                         </div>
                         <div>
                           <CardTitle className="text-lg">{userProfile.display_name || 'My Profile'}</CardTitle>
                           <p className="text-sm text-gray-600">@{userProfile.username}</p>
                         </div>
                       </div>
                       <Badge className="bg-blue-600 text-white">Personal</Badge>
                     </div>
                   </CardHeader>
                   <CardContent className="space-y-4">
                     <div className="flex items-center gap-2">
                       <Badge className="bg-blue-100 text-blue-800">Profile</Badge>
                     </div>

                     <div className="grid grid-cols-3 gap-4 py-3 border-t border-b">
                       <div>
                         <p className="text-2xl font-bold text-gray-900">{profileStats?.bytes_count || 0}</p>
                         <p className="text-xs text-gray-600">Bytes</p>
                       </div>
                       <div>
                         <p className="text-2xl font-bold text-gray-900">{profileStats?.followers_count || 0}</p>
                         <p className="text-xs text-gray-600">Followers</p>
                       </div>
                       <div>
                         <p className="text-2xl font-bold text-gray-900">{profileStats?.following_count || 0}</p>
                         <p className="text-xs text-gray-600">Following</p>
                       </div>
                     </div>

                     <Button
                       variant="outline"
                       size="sm"
                       onClick={(e) => {
                         e.stopPropagation();
                         window.open(publicHandleUrl(userProfile.username), '_blank');
                       }}
                       className="w-full"
                     >
                       <Eye className="w-4 h-4 mr-2" />
                       View Public Profile
                     </Button>
                   </CardContent>
                 </Card>
               </button>
             )}
             {myChannels.map((channel) => {
              const stats = channelStats?.[channel.id] || { published: 0, drafts: 0 };
              const isOwner = channel.owner_user_id === user?.email || channel.created_by === user?.email;

              return (
                <Card key={channel.id} className="hover:shadow-lg transition-shadow">
                  <CardHeader className="pb-4">
                    <div className="flex items-start justify-between">
                      <div className="flex items-center gap-3">
                        <div className="w-12 h-12 rounded-full overflow-hidden bg-gradient-to-br from-purple-400 to-pink-600 flex items-center justify-center">
                          {channel.avatar_url ? (
                            <img src={channel.avatar_url} alt="" className="w-full h-full object-cover" />
                          ) : (
                            <span className="text-white font-bold text-lg">
                              {channel.display_name?.[0]?.toUpperCase() || 'C'}
                            </span>
                          )}
                        </div>
                        <div>
                          <CardTitle className="text-lg">{channel.display_name}</CardTitle>
                          <p className="text-sm text-gray-600">@{channel.handle}</p>
                        </div>
                      </div>
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="icon">
                            <MoreVertical className="w-4 h-4" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem onClick={() => setEditingChannel(channel)}>
                            <Palette className="w-4 h-4 mr-2" />
                            Edit Branding
                          </DropdownMenuItem>
                          <DropdownMenuItem onClick={() => handleViewPublic(channel)}>
                            <Eye className="w-4 h-4 mr-2" />
                            View Public Page
                          </DropdownMenuItem>
                          <DropdownMenuItem onClick={() => handleRemoveOwnership(channel)}>
                            <UserMinus className="w-4 h-4 mr-2 text-orange-600" />
                            <span className="text-orange-600">Remove Ownership</span>
                          </DropdownMenuItem>
                          <DropdownMenuItem onClick={() => handleDeleteChannel(channel)}>
                            <Trash2 className="w-4 h-4 mr-2 text-red-600" />
                            <span className="text-red-600">Delete Channel</span>
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    {/* Ownership Badge */}
                    <div className="flex items-center gap-2">
                      <Badge className="bg-purple-100 text-purple-800">
                        {isOwner ? 'Owner' : 'Co-Owner'}
                      </Badge>
                      <Badge variant="outline" className={channel.is_enabled ? 'border-green-500 text-green-700' : 'border-gray-300 text-gray-600'}>
                        {channel.is_enabled ? 'Active' : 'Disabled'}
                      </Badge>
                    </div>

                    {/* Stats */}
                    <div className="grid grid-cols-2 gap-4 py-3 border-t border-b">
                      <div>
                        <p className="text-2xl font-bold text-gray-900">{stats.published}</p>
                        <p className="text-xs text-gray-600">Published</p>
                      </div>
                      <div>
                        <p className="text-2xl font-bold text-gray-900">{stats.drafts}</p>
                        <p className="text-xs text-gray-600">Drafts</p>
                      </div>
                    </div>

                    {/* Actions */}
                    <div className="grid grid-cols-2 gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => handleManageSettings(channel)}
                        className="w-full"
                      >
                        <Settings className="w-4 h-4 mr-2" />
                        Settings
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => handleManageContent(channel)}
                        className="w-full"
                      >
                        <FileText className="w-4 h-4 mr-2" />
                        Content
                      </Button>
                    </div>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handleManageBranding(channel)}
                      className="w-full"
                    >
                      <Palette className="w-4 h-4 mr-2" />
                      Branding
                    </Button>

                    {deletingChannel === channel.id && (
                      <div className="flex items-center justify-center gap-2 text-sm text-gray-600 py-2">
                        <Loader2 className="w-4 h-4 animate-spin" />
                        Deleting...
                      </div>
                    )}
                  </CardContent>
                </Card>
              );
            })}
          </div>
          )}
          </div>

          {/* Edit Channel Modal */}
          {editingChannel && (
          <EditChannelModal
          channel={editingChannel}
          isOpen={!!editingChannel}
          onClose={() => setEditingChannel(null)}
          />
          )}
          </div>
          );
          }