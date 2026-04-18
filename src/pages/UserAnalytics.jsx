import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';
import { useNavigate } from 'react-router-dom';
import { createPageUrl } from '../utils';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ArrowLeft, Users, TrendingUp, Clock, Loader2, Search } from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';

export default function UserAnalytics() {
  const navigate = useNavigate();
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedUser, setSelectedUser] = useState(null);

  const { data: user } = useQuery({
    queryKey: ['currentUser'],
    queryFn: () => base44.auth.me(),
  });

  const { data: analytics, isLoading } = useQuery({
    queryKey: ['userAnalytics'],
    queryFn: () => base44.entities.UserAnalytics.list('-last_active_at'),
    enabled: user?.role === 'admin',
  });

  const { data: allUsers } = useQuery({
    queryKey: ['allUsers'],
    queryFn: () => base44.entities.User.list(),
    enabled: user?.role === 'admin',
  });

  if (user?.role !== 'admin') {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <p className="text-gray-600">Access denied. Founders only.</p>
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-purple-600" />
      </div>
    );
  }

  const totalUsers = allUsers?.length || 0;
  const activeUsers = analytics?.filter(a => {
    const lastActive = new Date(a.last_active_at);
    const dayAgo = new Date();
    dayAgo.setDate(dayAgo.getDate() - 1);
    return lastActive > dayAgo;
  }).length || 0;

  const avgListenTime = analytics?.length > 0
    ? Math.round(analytics.reduce((sum, a) => sum + (a.total_listen_time_seconds || 0), 0) / analytics.length)
    : 0;

  const retention7Day = analytics?.filter(a => a.retention_day_7).length || 0;
  const retentionRate = totalUsers > 0 ? Math.round((retention7Day / totalUsers) * 100) : 0;

  const filteredAnalytics = analytics?.filter(a => 
    a.user_id?.toLowerCase().includes(searchQuery.toLowerCase())
  ) || [];

  const formatDuration = (seconds) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  return (
    <div className="min-h-screen bg-gray-50 p-6">
      <div className="max-w-7xl mx-auto">
        <Button
          variant="ghost"
          onClick={() => navigate(createPageUrl('FoundersDashboard'))}
          className="mb-4"
        >
          <ArrowLeft className="w-4 h-4 mr-2" />
          Back to Dashboard
        </Button>

        <h1 className="text-3xl font-bold text-gray-900 mb-8">User Analytics</h1>

        {/* Overview Cards */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-6 mb-8">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-gray-500">Total Users</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex items-center gap-2">
                <Users className="w-8 h-8 text-purple-600" />
                <p className="text-3xl font-bold text-gray-900">{totalUsers}</p>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-gray-500">DAU</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex items-center gap-2">
                <TrendingUp className="w-8 h-8 text-green-600" />
                <p className="text-3xl font-bold text-gray-900">{activeUsers}</p>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-gray-500">Avg Listen Time</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex items-center gap-2">
                <Clock className="w-8 h-8 text-blue-600" />
                <p className="text-3xl font-bold text-gray-900">{formatDuration(avgListenTime)}</p>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-gray-500">7-Day Retention</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-3xl font-bold text-gray-900">{retentionRate}%</p>
            </CardContent>
          </Card>
        </div>

        {/* User Table */}
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle>User Activity</CardTitle>
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                <Input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search users..."
                  className="pl-10 w-64"
                />
              </div>
            </div>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="border-b text-left text-sm text-gray-500">
                    <th className="pb-3 font-medium">User</th>
                    <th className="pb-3 font-medium">Signup Date</th>
                    <th className="pb-3 font-medium">Last Active</th>
                    <th className="pb-3 font-medium">Listen Time</th>
                    <th className="pb-3 font-medium">Sessions</th>
                    <th className="pb-3 font-medium">Device</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredAnalytics.map((analytic) => (
                    <tr
                      key={analytic.id}
                      onClick={() => setSelectedUser(analytic)}
                      className="border-b hover:bg-gray-50 cursor-pointer"
                    >
                      <td className="py-3 text-sm font-medium text-gray-900">{analytic.user_id}</td>
                      <td className="py-3 text-sm text-gray-600">
                        {analytic.signup_date ? new Date(analytic.signup_date).toLocaleDateString() : '-'}
                      </td>
                      <td className="py-3 text-sm text-gray-600">
                        {analytic.last_active_at ? new Date(analytic.last_active_at).toLocaleDateString() : '-'}
                      </td>
                      <td className="py-3 text-sm text-gray-600">
                        {formatDuration(analytic.total_listen_time_seconds || 0)}
                      </td>
                      <td className="py-3 text-sm text-gray-600">{analytic.total_sessions || 0}</td>
                      <td className="py-3 text-sm text-gray-600 capitalize">{analytic.device_type}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>

        {/* User Detail Modal */}
        {selectedUser && (
          <Dialog open={!!selectedUser} onOpenChange={() => setSelectedUser(null)}>
            <DialogContent className="max-w-2xl">
              <DialogHeader>
                <DialogTitle>User Details: {selectedUser.user_id}</DialogTitle>
              </DialogHeader>
              <div className="space-y-4 pt-4">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <p className="text-sm text-gray-500">Total Sessions</p>
                    <p className="text-lg font-semibold">{selectedUser.total_sessions || 0}</p>
                  </div>
                  <div>
                    <p className="text-sm text-gray-500">Bytes Played</p>
                    <p className="text-lg font-semibold">{selectedUser.bytes_played || 0}</p>
                  </div>
                  <div>
                    <p className="text-sm text-gray-500">Channels Followed</p>
                    <p className="text-lg font-semibold">{selectedUser.channels_followed || 0}</p>
                  </div>
                  <div>
                    <p className="text-sm text-gray-500">Avg Session Length</p>
                    <p className="text-lg font-semibold">{formatDuration(selectedUser.avg_session_length || 0)}</p>
                  </div>
                </div>
                <div>
                  <p className="text-sm text-gray-500 mb-2">Retention</p>
                  <div className="flex gap-2">
                    <div className={`px-3 py-1 rounded-full text-xs ${selectedUser.retention_day_1 ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-600'}`}>
                      Day 1: {selectedUser.retention_day_1 ? '✓' : '✗'}
                    </div>
                    <div className={`px-3 py-1 rounded-full text-xs ${selectedUser.retention_day_7 ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-600'}`}>
                      Day 7: {selectedUser.retention_day_7 ? '✓' : '✗'}
                    </div>
                    <div className={`px-3 py-1 rounded-full text-xs ${selectedUser.retention_day_30 ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-600'}`}>
                      Day 30: {selectedUser.retention_day_30 ? '✓' : '✗'}
                    </div>
                  </div>
                </div>
              </div>
            </DialogContent>
          </Dialog>
        )}
      </div>
    </div>
  );
}