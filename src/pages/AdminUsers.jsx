import React, { useState } from 'react';
import { base44 } from '@/api/base44Client';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { createPageUrl } from '../utils';
import { Loader2, Users, Shield, ArrowLeft, Eye, Music, FileText } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { getUserPublishedByteCount } from '../components/utils/userByteHelpers';

export default function AdminUsers() {
  const navigate = useNavigate();
  const [searchQuery, setSearchQuery] = useState('');

  const { data: currentUser, isLoading: userLoading } = useQuery({
    queryKey: ['currentUser'],
    queryFn: () => base44.auth.me(),
  });

  const { data: allUsers, isLoading: usersLoading } = useQuery({
    queryKey: ['allUsers'],
    queryFn: async () => {
      const users = await base44.entities.User.list('-created_date', 1000);
      
      // Fetch profiles, bytes, and channels for each user
      const enrichedUsers = await Promise.all(users.map(async (user) => {
        const [profiles, byteCount, channels] = await Promise.all([
          base44.entities.UserProfile.filter({ user_email: user.email }),
          getUserPublishedByteCount(base44, user.email),
          base44.entities.AiChannel.filter({ created_by: user.email }),
        ]);

        return {
          ...user,
          profile: profiles[0],
          total_bytes_count: byteCount,
          owned_channels_count: channels.length,
        };
      }));

      return enrichedUsers;
    },
    enabled: !!currentUser && (currentUser.role === 'founder' || currentUser.role === 'super_admin' || currentUser.role === 'admin'),
  });

  // Access control
  if (userLoading) {
    return (
      <div className="flex items-center justify-center h-screen">
        <Loader2 className="w-8 h-8 animate-spin text-teal-600" />
      </div>
    );
  }

  if (!currentUser || (currentUser.role !== 'founder' && currentUser.role !== 'super_admin' && currentUser.role !== 'admin')) {
    return (
      <div className="flex flex-col items-center justify-center h-screen px-4">
        <Shield className="w-16 h-16 text-red-500 mb-4" />
        <h1 className="text-2xl font-bold text-gray-900 mb-2">Access Denied</h1>
        <p className="text-gray-600 mb-6">You don't have permission to view this page.</p>
        <Button onClick={() => navigate(createPageUrl('Home'))}>Go Home</Button>
      </div>
    );
  }

  const filteredUsers = allUsers?.filter((user) => {
    const query = searchQuery.toLowerCase();
    return (
      user.full_name?.toLowerCase().includes(query) ||
      user.email?.toLowerCase().includes(query) ||
      user.profile?.username?.toLowerCase().includes(query) ||
      user.profile?.display_name?.toLowerCase().includes(query)
    );
  }) || [];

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
              <h1 className="text-2xl font-bold text-gray-900">Global User Directory</h1>
              <p className="text-sm text-gray-600">Manage all users and their content</p>
            </div>
          </div>

          {/* Search */}
          <Input
            type="search"
            placeholder="Search by name, email, or username..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="max-w-md"
          />
        </div>
      </div>

      {/* Content */}
      <div className="max-w-7xl mx-auto px-4 py-6">
        {usersLoading ? (
          <div className="flex items-center justify-center h-64">
            <Loader2 className="w-8 h-8 animate-spin text-teal-600" />
          </div>
        ) : (
          <>
            <div className="bg-white rounded-xl shadow-sm border border-gray-200 mb-4 p-4">
              <div className="flex items-center gap-4 text-sm text-gray-600">
                <div className="flex items-center gap-2">
                  <Users className="w-4 h-4" />
                  <span className="font-semibold">{filteredUsers.length}</span> users
                </div>
              </div>
            </div>

            {/* Users Table */}
            <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead className="bg-gray-50 border-b border-gray-200">
                    <tr>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        User
                      </th>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Role
                      </th>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Bytes
                      </th>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Channels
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
                            <div className="w-10 h-10 rounded-full overflow-hidden bg-gray-200 flex-shrink-0">
                              {user.profile?.avatar_url ? (
                                <img src={user.profile.avatar_url} alt="" className="w-full h-full object-cover" />
                              ) : (
                                <div className="w-full h-full bg-gradient-to-br from-teal-400 to-teal-600" />
                              )}
                            </div>
                            <div className="min-w-0">
                              <p className="text-sm font-medium text-gray-900 truncate">
                                {user.profile?.display_name || user.full_name || 'Unknown'}
                              </p>
                              <p className="text-xs text-gray-500 truncate">
                                @{user.profile?.username || user.email?.split('@')[0]}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-4 whitespace-nowrap">
                          <span className={`inline-flex px-2 py-1 text-xs font-semibold rounded-full ${
                            user.role === 'founder' || user.role === 'super_admin'
                              ? 'bg-purple-100 text-purple-800'
                              : user.role === 'admin'
                              ? 'bg-blue-100 text-blue-800'
                              : 'bg-gray-100 text-gray-800'
                          }`}>
                            {user.role || 'user'}
                          </span>
                        </td>
                        <td className="px-4 py-4 whitespace-nowrap">
                          <span className="text-sm text-gray-900">{user.total_bytes_count}</span>
                        </td>
                        <td className="px-4 py-4 whitespace-nowrap">
                          <span className="text-sm text-gray-900">{user.owned_channels_count}</span>
                        </td>
                        <td className="px-4 py-4 whitespace-nowrap">
                          <span className="text-sm text-gray-500">
                            {new Date(user.created_date).toLocaleDateString()}
                          </span>
                        </td>
                        <td className="px-4 py-4 whitespace-nowrap">
                          <div className="flex items-center gap-2">
                            <button
                              onClick={() => navigate(createPageUrl(`Profile?userId=${user.email}`))}
                              className="p-1.5 hover:bg-gray-100 rounded-lg transition-colors"
                              title="View Profile"
                            >
                              <Eye className="w-4 h-4 text-gray-600" />
                            </button>
                            {user.total_bytes_count > 0 && (
                              <button
                                onClick={() => navigate(createPageUrl(`Profile?userId=${user.email}`))}
                                className="p-1.5 hover:bg-gray-100 rounded-lg transition-colors"
                                title="View Bytes"
                              >
                                <FileText className="w-4 h-4 text-gray-600" />
                              </button>
                            )}
                            {user.owned_channels_count > 0 && (
                              <button
                                onClick={() => navigate(createPageUrl('AdminAiChannels'))}
                                className="p-1.5 hover:bg-gray-100 rounded-lg transition-colors"
                                title="View Channels"
                              >
                                <Music className="w-4 h-4 text-gray-600" />
                              </button>
                            )}
                          </div>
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
          </>
        )}
      </div>
    </div>
  );
}