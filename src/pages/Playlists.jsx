import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';
import { Plus, Music, Lock, Globe, MoreHorizontal, Play, Trash2, Edit } from 'lucide-react';
import { Link } from 'react-router-dom';
import { createPageUrl } from '../utils';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { toast } from 'sonner';
import { motion } from 'framer-motion';

export default function Playlists() {
  const queryClient = useQueryClient();
  const [showCreateDialog, setShowCreateDialog] = useState(false);
  const [editingPlaylist, setEditingPlaylist] = useState(null);
  const [formData, setFormData] = useState({ name: '', description: '', visibility: 'public' });

  const { data: currentUser } = useQuery({
    queryKey: ['currentUser'],
    queryFn: () => base44.auth.me(),
  });

  const { data: playlists } = useQuery({
    queryKey: ['playlists', currentUser?.email],
    queryFn: () => base44.entities.Playlist.filter({ user_id: currentUser.email }, '-created_date', 50),
    enabled: !!currentUser?.email,
  });

  const createMutation = useMutation({
    mutationFn: (data) => base44.entities.Playlist.create({
      ...data,
      user_id: currentUser.email,
    }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['playlists'] });
      setShowCreateDialog(false);
      setFormData({ name: '', description: '', visibility: 'public' });
      toast.success('Playlist created!');
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }) => base44.entities.Playlist.update(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['playlists'] });
      setEditingPlaylist(null);
      setShowCreateDialog(false);
      setFormData({ name: '', description: '', visibility: 'public' });
      toast.success('Playlist updated!');
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id) => base44.entities.Playlist.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['playlists'] });
      toast.success('Playlist deleted');
    },
  });

  const handleCreate = () => {
    setEditingPlaylist(null);
    setFormData({ name: '', description: '', visibility: 'public' });
    setShowCreateDialog(true);
  };

  const handleEdit = (playlist) => {
    setEditingPlaylist(playlist);
    setFormData({
      name: playlist.name,
      description: playlist.description || '',
      visibility: playlist.visibility,
    });
    setShowCreateDialog(true);
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (editingPlaylist) {
      updateMutation.mutate({ id: editingPlaylist.id, data: formData });
    } else {
      createMutation.mutate(formData);
    }
  };

  const handleDelete = (id) => {
    if (confirm('Delete this playlist?')) {
      deleteMutation.mutate(id);
    }
  };

  return (
    <div className="p-6">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold text-gray-900">My Playlists</h1>
        <Button
          onClick={handleCreate}
          className="bg-[#2FB6B2] hover:bg-[#229A9A] rounded-full"
          size="sm"
        >
          <Plus className="w-4 h-4 mr-2" />
          New Playlist
        </Button>
      </div>

      {/* Playlists Grid */}
      {!playlists || playlists.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-16 text-center">
          <Music className="w-16 h-16 text-gray-300 mb-4" />
          <h3 className="text-lg font-semibold text-gray-700 mb-2">No playlists yet</h3>
          <p className="text-gray-500 mb-6">Create your first playlist to organize your favorite bytes</p>
          <Button onClick={handleCreate} className="bg-[#2FB6B2] hover:bg-[#229A9A]">
            <Plus className="w-4 h-4 mr-2" />
            Create Playlist
          </Button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {playlists.map((playlist) => (
            <motion.div
              key={playlist.id}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              className="bg-white rounded-xl p-4 shadow-sm hover:shadow-md transition-shadow"
            >
              <div className="flex items-start justify-between mb-3">
                <Link
                  to={createPageUrl(`PlaylistDetail?id=${playlist.id}`)}
                  className="flex-1"
                >
                  <div className="w-full aspect-square bg-gradient-to-br from-[#2FB6B2] to-[#229A9A] rounded-lg mb-3 flex items-center justify-center">
                    <Music className="w-12 h-12 text-white" />
                  </div>
                  <h3 className="font-semibold text-gray-900 truncate">{playlist.name}</h3>
                  <p className="text-sm text-gray-500 line-clamp-2 mt-1">{playlist.description || 'No description'}</p>
                  <div className="flex items-center gap-2 mt-2">
                    {playlist.visibility === 'private' ? (
                      <Lock className="w-3 h-3 text-gray-400" />
                    ) : (
                      <Globe className="w-3 h-3 text-gray-400" />
                    )}
                    <span className="text-xs text-gray-500">
                      {playlist.byte_ids?.length || 0} bytes
                    </span>
                  </div>
                </Link>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <button className="p-2 hover:bg-gray-100 rounded-full transition-colors">
                      <MoreHorizontal className="w-5 h-5 text-gray-600" />
                    </button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem onClick={() => handleEdit(playlist)}>
                      <Edit className="w-4 h-4 mr-2" />
                      Edit
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => handleDelete(playlist.id)} className="text-red-500">
                      <Trash2 className="w-4 h-4 mr-2" />
                      Delete
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            </motion.div>
          ))}
        </div>
      )}

      {/* Create/Edit Dialog */}
      <Dialog open={showCreateDialog} onOpenChange={setShowCreateDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editingPlaylist ? 'Edit Playlist' : 'Create Playlist'}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4 pt-4">
            <div>
              <label className="text-sm font-medium text-gray-700 mb-2 block">Name</label>
              <Input
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                placeholder="My Playlist"
                required
              />
            </div>
            <div>
              <label className="text-sm font-medium text-gray-700 mb-2 block">Description</label>
              <Textarea
                value={formData.description}
                onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                placeholder="Add a description..."
                rows={3}
              />
            </div>
            <div>
              <label className="text-sm font-medium text-gray-700 mb-2 block">Visibility</label>
              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={() => setFormData({ ...formData, visibility: 'public' })}
                  className={`flex-1 flex items-center justify-center gap-2 px-4 py-3 rounded-lg text-sm font-medium transition-colors ${
                    formData.visibility === 'public'
                      ? 'bg-[#2FB6B2] text-white'
                      : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                  }`}
                >
                  <Globe className="w-4 h-4" />
                  Public
                </button>
                <button
                  type="button"
                  onClick={() => setFormData({ ...formData, visibility: 'private' })}
                  className={`flex-1 flex items-center justify-center gap-2 px-4 py-3 rounded-lg text-sm font-medium transition-colors ${
                    formData.visibility === 'private'
                      ? 'bg-[#2FB6B2] text-white'
                      : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                  }`}
                >
                  <Lock className="w-4 h-4" />
                  Private
                </button>
              </div>
            </div>
            <div className="flex gap-3 pt-4">
              <Button
                type="button"
                variant="outline"
                onClick={() => setShowCreateDialog(false)}
                className="flex-1"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={createMutation.isPending || updateMutation.isPending}
                className="flex-1 bg-[#2FB6B2] hover:bg-[#229A9A]"
              >
                {editingPlaylist ? 'Update' : 'Create'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}