import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';
import { ArrowLeft, Plus, Music, Lock, Globe, Play, X } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { createPageUrl } from '../utils';
import { Button } from '@/components/ui/button';
import { toast } from 'sonner';
import ByteCard from '../components/byte/ByteCard';
import { motion } from 'framer-motion';

export default function PlaylistDetail() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [showAddDialog, setShowAddDialog] = useState(false);
  const urlParams = new URLSearchParams(window.location.search);
  const playlistId = urlParams.get('id');

  const { data: currentUser } = useQuery({
    queryKey: ['currentUser'],
    queryFn: () => base44.auth.me(),
  });

  const { data: playlist } = useQuery({
    queryKey: ['playlist', playlistId],
    queryFn: async () => {
      const playlists = await base44.entities.Playlist.filter({ id: playlistId });
      return playlists[0];
    },
    enabled: !!playlistId,
  });

  const { data: playlistBytes } = useQuery({
    queryKey: ['playlistBytes', playlist?.byte_ids],
    queryFn: async () => {
      if (!playlist?.byte_ids || playlist.byte_ids.length === 0) return [];
      const allBytes = await base44.entities.Byte.list();
      return playlist.byte_ids
        .map(id => allBytes.find(b => b.id === id))
        .filter(b => b && !b.deleted_at);
    },
    enabled: !!playlist?.byte_ids,
  });

  const { data: availableBytes } = useQuery({
    queryKey: ['availableBytes', currentUser?.email],
    queryFn: () => base44.entities.Byte.filter({ 
      user_id: currentUser.email,
      status: 'published'
    }, '-created_date', 50),
    enabled: !!currentUser?.email && showAddDialog,
  });

  const updateMutation = useMutation({
    mutationFn: (byteIds) => base44.entities.Playlist.update(playlist.id, { byte_ids: byteIds }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['playlist', playlistId] });
      queryClient.invalidateQueries({ queryKey: ['playlistBytes'] });
      setShowAddDialog(false);
      toast.success('Playlist updated');
    },
  });

  const handleAddByte = (byteId) => {
    const currentIds = playlist.byte_ids || [];
    if (currentIds.includes(byteId)) {
      toast.error('Already in playlist');
      return;
    }
    updateMutation.mutate([...currentIds, byteId]);
  };

  const handleRemoveByte = (byteId) => {
    const currentIds = playlist.byte_ids || [];
    updateMutation.mutate(currentIds.filter(id => id !== byteId));
  };

  if (!playlist) return null;

  const isOwner = currentUser?.email === playlist.user_id;
  const filteredAvailable = availableBytes?.filter(b => 
    !playlist.byte_ids?.includes(b.id) && !b.deleted_at
  ) || [];

  return (
    <div className="p-6">
      {/* Header */}
      <div className="flex items-center gap-4 mb-6">
        <button
          onClick={() => navigate(-1)}
          className="p-2 hover:bg-gray-100 rounded-full transition-colors"
        >
          <ArrowLeft className="w-6 h-6 text-gray-700" />
        </button>
        <div className="flex-1">
          <h1 className="text-2xl font-bold text-gray-900">{playlist.name}</h1>
          {playlist.description && (
            <p className="text-gray-600 mt-1">{playlist.description}</p>
          )}
          <div className="flex items-center gap-3 mt-2 text-sm text-gray-500">
            {playlist.visibility === 'private' ? (
              <Lock className="w-4 h-4" />
            ) : (
              <Globe className="w-4 h-4" />
            )}
            <span>{playlistBytes?.length || 0} bytes</span>
          </div>
        </div>
        {isOwner && (
          <Button
            onClick={() => setShowAddDialog(true)}
            className="bg-[#2FB6B2] hover:bg-[#229A9A]"
            size="sm"
          >
            <Plus className="w-4 h-4 mr-2" />
            Add Bytes
          </Button>
        )}
      </div>

      {/* Bytes List */}
      {!playlistBytes || playlistBytes.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-16 text-center">
          <Music className="w-16 h-16 text-gray-300 mb-4" />
          <h3 className="text-lg font-semibold text-gray-700 mb-2">No bytes yet</h3>
          <p className="text-gray-500 mb-6">Add some bytes to get started</p>
          {isOwner && (
            <Button onClick={() => setShowAddDialog(true)} className="bg-[#2FB6B2] hover:bg-[#229A9A]">
              <Plus className="w-4 h-4 mr-2" />
              Add Bytes
            </Button>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {playlistBytes.map((byte, index) => (
            <motion.div
              key={byte.id}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: index * 0.05 }}
              className="relative bg-white rounded-xl overflow-hidden"
            >
              <ByteCard byte={byte} currentUser={currentUser} />
              {isOwner && (
                <button
                  onClick={() => handleRemoveByte(byte.id)}
                  className="absolute top-4 right-4 p-2 bg-red-500 text-white rounded-full hover:bg-red-600 transition-colors shadow-lg z-10"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </motion.div>
          ))}
        </div>
      )}

      {/* Add Bytes Dialog */}
      {showAddDialog && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-end justify-center"
          onClick={() => setShowAddDialog(false)}
        >
          <motion.div
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            transition={{ type: 'spring', damping: 30, stiffness: 300 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl bg-white rounded-t-3xl shadow-2xl overflow-hidden max-h-[80vh]"
          >
            <div className="p-6 border-b border-gray-100">
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-semibold text-gray-900">Add to Playlist</h3>
                <button
                  onClick={() => setShowAddDialog(false)}
                  className="p-2 hover:bg-gray-100 rounded-full transition-colors"
                >
                  <X className="w-5 h-5 text-gray-600" />
                </button>
              </div>
            </div>
            <div className="overflow-y-auto max-h-[calc(80vh-80px)] p-6">
              {filteredAvailable.length === 0 ? (
                <p className="text-center text-gray-500 py-8">No bytes available to add</p>
              ) : (
                <div className="space-y-3">
                  {filteredAvailable.map((byte) => (
                    <button
                      key={byte.id}
                      onClick={() => handleAddByte(byte.id)}
                      className="w-full flex items-center gap-3 p-4 bg-gray-50 rounded-xl hover:bg-gray-100 transition-colors text-left"
                    >
                      <div className="w-12 h-12 rounded-lg bg-gradient-to-br from-gray-200 to-gray-300 flex-shrink-0 overflow-hidden">
                        {byte.cover_image_url ? (
                          <img src={byte.cover_image_url} alt="" className="w-full h-full object-cover" />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-xl">🎙️</div>
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="font-medium text-gray-900 truncate">
                          {byte.title || byte.caption_text?.substring(0, 40) || 'Untitled'}
                        </p>
                        <p className="text-sm text-gray-500 truncate">{byte.user_display_name}</p>
                      </div>
                      <Plus className="w-5 h-5 text-[#2FB6B2] flex-shrink-0" />
                    </button>
                  ))}
                </div>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </div>
  );
}