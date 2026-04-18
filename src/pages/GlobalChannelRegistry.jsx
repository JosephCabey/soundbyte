import React, { useState } from 'react';
import { base44 } from '@/api/base44Client';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { createPageUrl } from '../utils';
import { getPublicHandleUrl } from '../components/utils/publicUrls';
import { Loader2, Shield, ArrowLeft, Users, Eye, Search, Mail, Radio, Copy, ExternalLink, Edit2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { getPublicUrl, publicChannelUrl, publicProfileUrl, publicHandleUrl } from '../components/utils/publicUrls';
import { toast } from 'sonner';
import EditPublicLinkModal from '../components/admin/EditPublicLinkModal';
import ByteReviewDrawer from '../components/admin/ByteReviewDrawer';
import AvatarStudio from '../components/avatar/AvatarStudio';

export default function GlobalChannelRegistry() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [searchQuery, setSearchQuery] = useState('');
  const [editingChannel, setEditingChannel] = useState(null);
  const [editingUser, setEditingUser] = useState(null);
  const [viewingBytesFor, setViewingBytesFor] = useState(null); // {type: 'channel'|'user', id, name}
  const [editingAvatar, setEditingAvatar] = useState(null); // Channel being edited

  const { data: currentUser, isLoading: userLoading } = useQuery({
    queryKey: ['currentUser'],
    queryFn: async () => {
      const user = await base44.auth.me();
      if (user && user.role !== 'admin') {
        throw new Error('FORBIDDEN');
      }
      return user;
    },
    retry: false,
  });

  const { data: allUsers, isLoading: usersLoading } = useQuery({
    queryKey: ['allUsers'],
    queryFn: async () => {
      const users = await base44.entities.User.list('-created_date', 1000);
      // Fetch profiles for all users to get avatars and handles
      const profiles = await base44.entities.UserProfile.list('-created_date', 1000);
      const profileMap = profiles.reduce((acc, p) => {
        acc[p.user_email] = p;
        return acc;
      }, {});
      
      // Get published byte counts for each user
      const usersWithCounts = await Promise.all(
        users.map(async (user) => {
          const bytes = await base44.entities.Byte.filter({
            user_id: user.email,
            status: 'published',
            visibility: 'public',
            is_test: false
          });
          
          const profile = profileMap[user.email] || null;
          let handle = profile?.username;
          if (!handle) {
            handle = `user-${user.id.substring(0, 6)}`;
          }
          
          return {
            ...user,
            profile,
            handle: handle.startsWith('@') ? handle : `@${handle}`,
            total_bytes_count: bytes.length
          };
        })
      );
      
      return usersWithCounts;
    },
    enabled: !!currentUser,
  });

  const { data: allChannels, isLoading: channelsLoading } = useQuery({
    queryKey: ['allAiChannels'],
    queryFn: async () => {
      const channels = await base44.entities.AiChannel.list('-created_date', 1000);
      // Get byte counts for each channel
      const channelsWithCounts = await Promise.all(
        channels.map(async (channel) => {
          const bytes = await base44.entities.Byte.filter({ 
            ai_channel_id: channel.id,
            status: 'published',
            visibility: 'public'
          });
          return { ...channel, total_bytes_count: bytes.length };
        })
      );
      return channelsWithCounts;
    },
    enabled: !!currentUser,
  });

  const filteredUsers = allUsers?.filter((user) => {
    const query = searchQuery.toLowerCase();
    return (
      user.full_name?.toLowerCase().includes(query) ||
      user.email?.toLowerCase().includes(query)
    );
  }) || [];

  const filteredChannels = allChannels?.filter((channel) => {
    const query = searchQuery.toLowerCase();
    return (
      channel.display_name?.toLowerCase().includes(query) ||
      channel.handle?.toLowerCase().includes(query) ||
      channel.description?.toLowerCase().includes(query) ||
      channel.public_url_override?.toLowerCase().includes(query) ||
      channel.public_url_effective?.toLowerCase().includes(query)
    );
  }) || [];

  const handleSaveChannelUrl = async (channel, updates) => {
    await base44.entities.AiChannel.update(channel.id, updates);
    queryClient.invalidateQueries({ queryKey: ['allAiChannels'] });
  };

  const handleSaveUserUrl = async (user, updates) => {
    if (user.profile?.id) {
      await base44.entities.UserProfile.update(user.profile.id, updates);
    } else {
      // Create profile if doesn't exist
      await base44.entities.UserProfile.create({
        user_email: user.email,
        username: user.handle.replace('@', ''),
        display_name: user.full_name,
        ...updates,
      });
    }
    queryClient.invalidateQueries({ queryKey: ['allUsers'] });
  };

  // Access control - early returns AFTER all hooks
  if (userLoading) {
    return (
      <div className="flex items-center justify-center h-screen">
        <Loader2 className="w-8 h-8 animate-spin text-teal-600" />
      </div>
    );
  }

  if (!currentUser || currentUser.role !== 'admin') {
    return (
      <div className="flex flex-col items-center justify-center h-screen px-4">
        <Shield className="w-16 h-16 text-red-500 mb-4" />
        <h1 className="text-2xl font-bold text-gray-900 mb-2">Access Denied</h1>
        <p className="text-gray-600 mb-6">Admin access required.</p>
        <Button onClick={() => navigate(createPageUrl('Home'))}>Go Home</Button>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <div className="bg-white border-b border-gray-200">
        <div className="max-w-7xl mx-auto px-4 py-4">
          <div className="flex items-center gap-4 mb-4">
            <button
              onClick={() => navigate(-1)}
              className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
            >
              <ArrowLeft className="w-5 h-5 text-gray-700" />
            </button>
            <div className="flex-1">
              <h1 className="text-2xl font-bold text-gray-900">Channel Registry</h1>
              <p className="text-sm text-gray-600">Master directory of all users and AI channels</p>
            </div>
          </div>

          {/* Search */}
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <Input
              type="search"
              placeholder="Search by name, email, or handle..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-9 max-w-md"
            />
          </div>
        </div>
      </div>

      {/* Content */}
      <div className="max-w-7xl mx-auto px-4 py-6">
        {usersLoading || channelsLoading ? (
          <div className="flex items-center justify-center h-64">
            <Loader2 className="w-8 h-8 animate-spin text-teal-600" />
          </div>
        ) : (
          <>
            <div className="bg-white rounded-xl shadow-sm border border-gray-200 mb-4 p-4">
              <div className="flex items-center gap-4 text-sm text-gray-600">
                <div className="flex items-center gap-2">
                  <Radio className="w-4 h-4" />
                  <span className="font-semibold">{allChannels?.length || 0}</span> AI channels
                </div>
                <div className="flex items-center gap-2">
                  <Users className="w-4 h-4" />
                  <span className="font-semibold">{allUsers?.length || 0}</span> users
                </div>
                <div className="flex items-center gap-2">
                  <span className="font-semibold">
                    {allChannels?.reduce((sum, c) => sum + c.total_bytes_count, 0) || 0}
                  </span> total bytes
                </div>
              </div>
            </div>

            {/* AI Channels Section */}
            <div className="mb-6">
              <h2 className="text-lg font-semibold text-gray-900 mb-3 flex items-center gap-2">
                <Radio className="w-5 h-5 text-teal-600" />
                AI Channels
              </h2>
              <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full">
                    <thead className="bg-gray-50 border-b border-gray-200">
                      <tr>
                        <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                          Channel
                        </th>
                        <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                          Handle
                        </th>
                        <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                          Bytes
                        </th>
                        <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                          Status
                        </th>
                        <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider" style={{ minWidth: '280px' }}>
                          Public URL
                        </th>
                        <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                          Actions
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-200">
                      {filteredChannels.map((channel) => (
                        <tr key={channel.id} className="hover:bg-gray-50 transition-colors">
                          <td className="px-4 py-4 whitespace-nowrap">
                            <button
                              onClick={() => window.open(publicHandleUrl(channel.handle), '_blank')}
                              className="flex items-center gap-3 hover:opacity-70 transition-opacity"
                            >
                              <div className="w-10 h-10 rounded-lg overflow-hidden bg-gradient-to-br from-teal-400 to-teal-600 flex-shrink-0">
                                {channel.avatar_url ? (
                                  <img src={channel.avatar_url} alt="" className="w-full h-full object-cover" />
                                ) : (
                                  <div className="w-full h-full flex items-center justify-center">
                                    <Radio className="w-5 h-5 text-white" />
                                  </div>
                                )}
                              </div>
                              <div className="min-w-0">
                                <p className="text-sm font-semibold text-teal-600 truncate hover:underline">
                                  {channel.display_name}
                                </p>
                                <p className="text-xs text-gray-500 truncate">
                                  {channel.topics?.slice(0, 2).join(', ')}
                                </p>
                              </div>
                            </button>
                          </td>
                          <td className="px-4 py-4 whitespace-nowrap">
                            <button
                              onClick={() => window.open(publicHandleUrl(channel.handle), '_blank')}
                              className="text-sm text-teal-600 font-mono hover:text-teal-800 hover:underline transition-colors"
                            >
                              @{channel.handle}
                            </button>
                          </td>
                          <td className="px-4 py-4 whitespace-nowrap">
                            <button
                              onClick={() => setViewingBytesFor({ type: 'channel', id: channel.id, name: channel.display_name })}
                              className="text-sm text-teal-600 font-semibold hover:text-teal-800 hover:underline transition-colors"
                            >
                              {channel.total_bytes_count}
                            </button>
                          </td>
                          <td className="px-4 py-4 whitespace-nowrap">
                            <div className="flex items-center gap-2">
                              {channel.is_enabled ? (
                                <Badge className="bg-green-100 text-green-800">Active</Badge>
                              ) : (
                                <Badge variant="outline">Inactive</Badge>
                              )}
                              {channel.auto_schedule_enabled && (
                                <Badge variant="outline" className="text-xs">Auto</Badge>
                              )}
                            </div>
                          </td>
                          <td className="px-4 py-4">
                            {channel.handle ? (
                              <div className="flex items-center gap-2">
                                <div className="flex-1 min-w-0">
                                  <div className="flex items-center gap-2 mb-1">
                                    <span className="text-xs font-mono text-gray-700 truncate max-w-[200px]" title={publicHandleUrl(channel.handle)}>
                                      {publicHandleUrl(channel.handle).replace('https://', '')}
                                    </span>
                                    <Badge 
                                      variant="outline" 
                                      className={`text-[10px] px-1.5 py-0 ${
                                        channel.public_url_mode === 'custom' 
                                          ? 'bg-purple-50 text-purple-700 border-purple-200' 
                                          : 'bg-green-50 text-green-700 border-green-200'
                                      }`}
                                    >
                                      {channel.public_url_mode === 'custom' ? 'CUSTOM' : 'AUTO'}
                                    </Badge>
                                  </div>
                                </div>
                                <div className="flex items-center gap-1">
                                   <button
                                     onClick={() => window.open(publicHandleUrl(channel.handle), '_blank')}
                                     className="p-1.5 hover:bg-gray-100 rounded-lg transition-colors"
                                     title="Open Public Page"
                                   >
                                     <ExternalLink className="w-4 h-4 text-teal-600" />
                                   </button>
                                   <button
                                     onClick={() => {
                                       navigator.clipboard.writeText(publicHandleUrl(channel.handle));
                                       toast.success('Channel link copied!');
                                     }}
                                     className="p-1.5 hover:bg-gray-100 rounded-lg transition-colors"
                                     title="Copy Link"
                                   >
                                     <Copy className="w-4 h-4 text-gray-600" />
                                   </button>
                                  <button
                                    onClick={() => setEditingChannel(channel)}
                                    className="p-1.5 hover:bg-gray-100 rounded-lg transition-colors"
                                    title="Edit Public Link"
                                  >
                                    <Edit2 className="w-4 h-4 text-gray-600" />
                                  </button>
                                </div>
                              </div>
                            ) : (
                              <div className="flex items-center gap-2">
                                <span className="text-xs text-red-500">Handle required</span>
                                <button
                                  disabled
                                  className="p-1.5 bg-gray-100 rounded-lg opacity-50 cursor-not-allowed"
                                  title="Set handle first"
                                >
                                  <ExternalLink className="w-4 h-4 text-gray-400" />
                                </button>
                              </div>
                            )}
                          </td>
                          <td className="px-4 py-4 whitespace-nowrap">
                            <div className="flex items-center gap-2">
                              <button
                                onClick={() => setEditingAvatar(channel)}
                                className="p-1.5 hover:bg-gray-100 rounded-lg transition-colors"
                                title="Edit Avatar"
                              >
                                <svg className="w-4 h-4 text-gray-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                                </svg>
                              </button>
                              <button
                                onClick={() => window.open(publicHandleUrl(channel.handle), '_blank')}
                                className="p-1.5 hover:bg-gray-100 rounded-lg transition-colors"
                                title="View Channel"
                              >
                                <Eye className="w-4 h-4 text-gray-600" />
                              </button>
                              <button
                                onClick={() => navigate(createPageUrl(`ChannelDetail?channelId=${channel.id}`))}
                                className="p-1.5 hover:bg-gray-100 rounded-lg transition-colors"
                                title="Edit Settings"
                              >
                                <svg className="w-4 h-4 text-gray-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                                </svg>
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {filteredChannels.length === 0 && (
                  <div className="text-center py-12">
                    <Radio className="w-12 h-12 text-gray-300 mx-auto mb-3" />
                    <p className="text-gray-500">No AI channels found</p>
                  </div>
                )}
              </div>
            </div>

            {/* Users Section */}
            <div>
              <h2 className="text-lg font-semibold text-gray-900 mb-3 flex items-center gap-2">
                <Users className="w-5 h-5 text-blue-600" />
                Users
              </h2>
              <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full">
                    <thead className="bg-gray-50 border-b border-gray-200">
                      <tr>
                        <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                          Name
                        </th>
                        <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                          Email
                        </th>
                        <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                          Handle
                        </th>
                        <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                          Bytes
                        </th>
                        <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                          Role
                        </th>
                        <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider" style={{ minWidth: '280px' }}>
                          Public URL
                        </th>
                        <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                          Joined
                        </th>
                        <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                          Actions
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-200">
                      {filteredUsers.map((user) => (
                        <tr key={user.id} className="hover:bg-gray-50 transition-colors">
                          <td className="px-4 py-4 whitespace-nowrap">
                            <div className="flex items-center gap-3">
                              <div className="w-10 h-10 rounded-full overflow-hidden bg-gradient-to-br from-blue-400 to-blue-600 flex-shrink-0">
                                {user.profile?.avatar_url ? (
                                  <img src={user.profile.avatar_url} alt="" className="w-full h-full object-cover" />
                                ) : (
                                  <div className="w-full h-full flex items-center justify-center">
                                    <span className="text-white text-sm font-bold">
                                      {user.full_name?.[0]?.toUpperCase()}
                                    </span>
                                  </div>
                                )}
                              </div>
                              <div className="min-w-0">
                                <p className="text-sm font-semibold text-gray-900 truncate">
                                  {user.full_name}
                                </p>
                                {user.profile?.username && (
                                  <p className="text-xs text-gray-500 truncate">
                                    @{user.profile.username}
                                  </p>
                                )}
                              </div>
                            </div>
                          </td>
                          <td className="px-4 py-4 whitespace-nowrap">
                            <p className="text-sm text-gray-600">{user.email}</p>
                          </td>
                          <td className="px-4 py-4 whitespace-nowrap">
                            <p className="text-sm font-mono text-teal-600">{user.handle}</p>
                          </td>
                          <td className="px-4 py-4 whitespace-nowrap">
                            <button
                              onClick={() => setViewingBytesFor({ type: 'user', id: user.email, name: user.full_name })}
                              className="text-sm text-blue-600 font-semibold hover:text-blue-800 hover:underline transition-colors"
                            >
                              {user.total_bytes_count || 0}
                            </button>
                          </td>
                          <td className="px-4 py-4 whitespace-nowrap">
                            <Badge className={user.role === 'admin' ? 'bg-purple-100 text-purple-800' : 'bg-blue-100 text-blue-800'}>
                              {user.role}
                            </Badge>
                          </td>
                          <td className="px-4 py-4">
                            <div className="flex items-center gap-2">
                              <div className="flex-1 min-w-0">
                                <div className="flex items-center gap-2 mb-1">
                                 <span className="text-xs font-mono text-gray-700 truncate max-w-[200px]" title={publicHandleUrl(user.handle)}>
                                    {publicHandleUrl(user.handle).replace('https://', '')}
                                 </span>
                                  <Badge 
                                    variant="outline" 
                                    className={`text-[10px] px-1.5 py-0 ${
                                      user.profile?.public_url_mode === 'custom' 
                                        ? 'bg-purple-50 text-purple-700 border-purple-200' 
                                        : 'bg-green-50 text-green-700 border-green-200'
                                    }`}
                                  >
                                    {user.profile?.public_url_mode === 'custom' ? 'CUSTOM' : 'AUTO'}
                                  </Badge>
                                </div>
                              </div>
                              <div className="flex items-center gap-1">
                               <button
                                 onClick={() => window.open(publicHandleUrl(user.handle), '_blank')}
                                 className="p-1.5 hover:bg-gray-100 rounded-lg transition-colors"
                                 title="Open Public Page"
                               >
                                 <ExternalLink className="w-4 h-4 text-blue-600" />
                               </button>
                               <button
                                 onClick={() => {
                                   navigator.clipboard.writeText(publicHandleUrl(user.handle));
                                   toast.success('User link copied!');
                                 }}
                                 className="p-1.5 hover:bg-gray-100 rounded-lg transition-colors"
                                 title="Copy Link"
                               >
                                 <Copy className="w-4 h-4 text-gray-600" />
                               </button>
                               <button
                                 onClick={() => setEditingUser(user)}
                                 className="p-1.5 hover:bg-gray-100 rounded-lg transition-colors"
                                 title="Edit Public Link"
                               >
                                 <Edit2 className="w-4 h-4 text-gray-600" />
                               </button>
                              </div>
                            </div>
                          </td>
                          <td className="px-4 py-4 whitespace-nowrap">
                            <p className="text-sm text-gray-600">
                              {new Date(user.created_date).toLocaleDateString()}
                            </p>
                          </td>
                          <td className="px-4 py-4 whitespace-nowrap">
                            <button
                              className="p-1.5 hover:bg-gray-100 rounded-lg transition-colors"
                              title="Contact User"
                            >
                              <Mail className="w-4 h-4 text-gray-600" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {filteredUsers.length === 0 && (
                  <div className="text-center py-12">
                    <Users className="w-12 h-12 text-gray-300 mx-auto mb-3" />
                    <p className="text-gray-500">No users found</p>
                  </div>
                )}
              </div>
            </div>
          </>
        )}
      </div>

      {/* Edit Modals */}
      {editingChannel && (
        <EditPublicLinkModal
          isOpen={true}
          onClose={() => setEditingChannel(null)}
          entity={editingChannel}
          entityType="channel"
          onSave={(updates) => handleSaveChannelUrl(editingChannel, updates)}
        />
      )}

      {editingUser && (
        <EditPublicLinkModal
          isOpen={true}
          onClose={() => setEditingUser(null)}
          entity={editingUser.profile || { username: editingUser.handle.replace('@', ''), display_name: editingUser.full_name }}
          entityType="user"
          onSave={(updates) => handleSaveUserUrl(editingUser, updates)}
        />
      )}

      {/* Bytes Viewer Drawer */}
      {viewingBytesFor && (
        <ByteReviewDrawer
          isOpen={true}
          onClose={() => setViewingBytesFor(null)}
          entityType={viewingBytesFor.type}
          entityId={viewingBytesFor.id}
          entityName={viewingBytesFor.name}
        />
      )}

      {/* Avatar Studio */}
      {editingAvatar && (
        <AvatarStudio
          isOpen={true}
          onClose={() => setEditingAvatar(null)}
          entity={editingAvatar}
          entityType="channel"
          onAvatarUpdated={() => {
            queryClient.invalidateQueries({ queryKey: ['allAiChannels'] });
            setEditingAvatar(null);
          }}
        />
      )}
    </div>
  );
}