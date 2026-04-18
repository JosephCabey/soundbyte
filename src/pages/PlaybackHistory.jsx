import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';
import { Loader2, Search, Clock, Trash2 } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import ByteCard from '../components/byte/ByteCard';
import { motion } from 'framer-motion';

export default function PlaybackHistory() {
  const [searchQuery, setSearchQuery] = useState('');
  const [sortOrder, setSortOrder] = useState('recent'); // 'recent' or 'oldest'

  const { data: currentUser } = useQuery({
    queryKey: ['currentUser'],
    queryFn: () => base44.auth.me(),
  });

  const { data: historyRecords, isLoading } = useQuery({
    queryKey: ['playbackHistory', currentUser?.email, sortOrder],
    queryFn: async () => {
      const history = await base44.entities.PlaybackHistory.filter(
        { user_id: currentUser.email },
        sortOrder === 'recent' ? '-played_at' : 'played_at',
        100
      );
      return history;
    },
    enabled: !!currentUser?.email,
  });

  const { data: bytes } = useQuery({
    queryKey: ['historyBytes', historyRecords],
    queryFn: async () => {
      if (!historyRecords || historyRecords.length === 0) return [];
      const byteIds = [...new Set(historyRecords.map(h => h.byte_id))];
      const bytes = await Promise.all(
        byteIds.map(id => base44.entities.Byte.filter({ id }).then(res => res[0]))
      );
      return bytes.filter(b => b && !b.deleted_at);
    },
    enabled: !!historyRecords && historyRecords.length > 0,
  });

  const filteredHistory = historyRecords?.filter(record => {
    if (!searchQuery) return true;
    const byte = bytes?.find(b => b.id === record.byte_id);
    if (!byte) return false;
    const searchLower = searchQuery.toLowerCase();
    return (
      byte.title?.toLowerCase().includes(searchLower) ||
      byte.caption_text?.toLowerCase().includes(searchLower) ||
      byte.user_display_name?.toLowerCase().includes(searchLower)
    );
  });

  // Group by byte_id to show unique bytes (most recent play)
  const uniqueBytes = filteredHistory?.reduce((acc, record) => {
    if (!acc.find(r => r.byte_id === record.byte_id)) {
      acc.push(record);
    }
    return acc;
  }, []);

  if (!currentUser) {
    return (
      <div className="flex flex-col items-center justify-center h-64 text-gray-500">
        <p>Please log in to view your playback history</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <div className="bg-white border-b border-gray-200 p-6">
        <div className="flex items-center gap-3 mb-4">
          <Clock className="w-6 h-6 text-[#2FB6B2]" />
          <h1 className="text-2xl font-bold text-gray-900">Playback History</h1>
        </div>

        {/* Search & Sort */}
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <Input
              placeholder="Search your history..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-10"
            />
          </div>
          <div className="flex gap-2">
            <Button
              variant={sortOrder === 'recent' ? 'default' : 'outline'}
              onClick={() => setSortOrder('recent')}
              className={sortOrder === 'recent' ? 'bg-[#2FB6B2] hover:bg-[#229A9A]' : ''}
            >
              Recent First
            </Button>
            <Button
              variant={sortOrder === 'oldest' ? 'default' : 'outline'}
              onClick={() => setSortOrder('oldest')}
              className={sortOrder === 'oldest' ? 'bg-[#2FB6B2] hover:bg-[#229A9A]' : ''}
            >
              Oldest First
            </Button>
          </div>
        </div>
      </div>

      {/* History List */}
      {isLoading ? (
        <div className="flex items-center justify-center h-64">
          <Loader2 className="w-8 h-8 animate-spin text-[#2BB3BB]" />
        </div>
      ) : !uniqueBytes || uniqueBytes.length === 0 ? (
        <div className="flex flex-col items-center justify-center h-64 text-gray-500">
          <Clock className="w-12 h-12 mb-3 text-gray-300" />
          <p className="text-lg font-semibold">No playback history yet</p>
          <p className="text-sm">Start listening to build your history</p>
        </div>
      ) : (
        <div className="divide-y divide-gray-100">
          {uniqueBytes.map((record) => {
            const byte = bytes?.find(b => b.id === record.byte_id);
            if (!byte) return null;
            
            return (
              <motion.div
                key={record.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className="relative"
              >
                <div className="absolute top-5 right-5 text-xs text-gray-500 z-10">
                  {new Date(record.played_at || record.created_date).toLocaleDateString()}
                </div>
                <ByteCard byte={byte} currentUser={currentUser} />
              </motion.div>
            );
          })}
        </div>
      )}
    </div>
  );
}