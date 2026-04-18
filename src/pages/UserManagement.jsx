import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Users, UserPlus, Shield, Loader2 } from 'lucide-react';

export default function UserManagement() {
  const queryClient = useQueryClient();
  const [newUserEmail, setNewUserEmail] = useState('');
  const [newUserName, setNewUserName] = useState('');
  const [newUserRole, setNewUserRole] = useState('user');
  const [showAddDialog, setShowAddDialog] = useState(false);

  const { data: currentUser } = useQuery({
    queryKey: ['currentUser'],
    queryFn: () => base44.auth.me(),
  });

  const { data: allUsers, isLoading } = useQuery({
    queryKey: ['allUsers'],
    queryFn: () => base44.entities.User.list('-created_date', 100),
  });

  const addFounderMutation = useMutation({
    mutationFn: async ({ email, full_name, role }) => {
      // Check if user exists
      const existingUsers = await base44.entities.User.filter({ email });
      
      if (existingUsers && existingUsers.length > 0) {
        // Upgrade existing user
        await base44.auth.updateMe({ user_role: role });
        
        // Log audit
        await base44.entities.AdminAuditLog.create({
          actor_user_id: currentUser.email,
          action: `Role upgraded to ${role}`,
          target_user_id: email,
          details: { previous_role: existingUsers[0].user_role || 'user', new_role: role }
        });
        
        return { upgraded: true };
      } else {
        // Create invite (would need invite system - placeholder)
        await base44.entities.AdminAuditLog.create({
          actor_user_id: currentUser.email,
          action: `Invited as ${role}`,
          target_user_id: email,
          details: { full_name, role }
        });
        
        return { invited: true };
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['allUsers'] });
      setShowAddDialog(false);
      setNewUserEmail('');
      setNewUserName('');
      setNewUserRole('user');
      alert('User added/upgraded successfully');
    },
  });

  const addDannyKearns = async () => {
    if (confirm('Add Danny Kearns as Founder?')) {
      addFounderMutation.mutate({
        email: prompt('Enter Danny Kearns email:'),
        full_name: 'Danny Kearns',
        role: 'founder'
      });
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
    <div className="min-h-screen bg-gray-50 p-6">
      <div className="max-w-6xl mx-auto">
        <div className="flex items-center justify-between mb-8">
          <div className="flex items-center gap-3">
            <Users className="w-8 h-8 text-purple-600" />
            <h1 className="text-3xl font-bold text-gray-900">User Management</h1>
          </div>
          <div className="flex gap-2">
            <Button
              onClick={addDannyKearns}
              variant="outline"
              className="gap-2"
            >
              <Shield className="w-4 h-4" />
              Add Danny Kearns
            </Button>
            <Dialog open={showAddDialog} onOpenChange={setShowAddDialog}>
              <DialogTrigger asChild>
                <Button className="bg-purple-600 hover:bg-purple-700 gap-2">
                  <UserPlus className="w-4 h-4" />
                  Add User
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Add New User</DialogTitle>
                </DialogHeader>
                <div className="space-y-4">
                  <div>
                    <label className="text-sm font-medium mb-1 block">Email</label>
                    <Input
                      type="email"
                      value={newUserEmail}
                      onChange={(e) => setNewUserEmail(e.target.value)}
                      placeholder="user@example.com"
                    />
                  </div>
                  <div>
                    <label className="text-sm font-medium mb-1 block">Full Name</label>
                    <Input
                      value={newUserName}
                      onChange={(e) => setNewUserName(e.target.value)}
                      placeholder="John Doe"
                    />
                  </div>
                  <div>
                    <label className="text-sm font-medium mb-1 block">Role</label>
                    <Select value={newUserRole} onValueChange={setNewUserRole}>
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="user">User</SelectItem>
                        <SelectItem value="creator">Creator</SelectItem>
                        <SelectItem value="admin">Admin</SelectItem>
                        <SelectItem value="founder">Founder</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <Button
                    onClick={() => addFounderMutation.mutate({
                      email: newUserEmail,
                      full_name: newUserName,
                      role: newUserRole
                    })}
                    disabled={!newUserEmail || !newUserName}
                    className="w-full"
                  >
                    Add User
                  </Button>
                </div>
              </DialogContent>
            </Dialog>
          </div>
        </div>

        <div className="grid gap-4">
          {allUsers?.map((user) => (
            <Card key={user.id}>
              <CardContent className="p-6">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="font-semibold text-gray-900">{user.full_name}</p>
                    <p className="text-sm text-gray-500">{user.email}</p>
                  </div>
                  <Badge className={
                    user.user_role === 'founder' ? 'bg-purple-100 text-purple-800' :
                    user.user_role === 'admin' ? 'bg-blue-100 text-blue-800' :
                    'bg-gray-100 text-gray-800'
                  }>
                    {user.user_role || 'user'}
                  </Badge>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    </div>
  );
}