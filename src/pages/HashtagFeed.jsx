import React from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';
import { ChevronLeft, Loader2 } from 'lucide-react';
import { createPageUrl } from '../utils';
import { useNavigate } from 'react-router-dom';
import ByteCard from '../components/byte/ByteCard';

export default function HashtagFeed() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const urlParams = new URLSearchParams(window.location.search);
  const tag = urlParams.get('tag');

  const { data: user } = useQuery({
    queryKey: ['currentUser'],
    queryFn: () => base44.auth.me(),
    retry: false,
  });

  const { data: bytes, isLoading } = useQuery({
    queryKey: ['bytesByTag', tag],
    queryFn: async () => {
      // Normalize tag input (remove # if present, lowercase)
      const tagNorm = tag.toLowerCase().replace('#', '').trim();
      
      // Query Byte directly by hashtags_norm (source of truth), ordered by publishedAt DESC
      const allBytes = await base44.entities.Byte.filter({ 
        status: 'published',
        visibility: 'public' 
      }, '-publishedAt', 500);
      
      // Filter by tag and ensure deterministic ordering
      const filtered = allBytes.filter(byte => byte.hashtags_norm?.includes(tagNorm));
      return filtered.sort((a, b) => {
        const aTime = new Date(a.publishedAt || a.created_date).getTime();
        const bTime = new Date(b.publishedAt || b.created_date).getTime();
        if (aTime !== bTime) return bTime - aTime;
        return b.id.localeCompare(a.id);
      });
    },
    enabled: !!tag,
  });

  const deleteMutation = useMutation({
    mutationFn: (byteId) => base44.entities.Byte.delete(byteId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['bytesByTag', tag] });
    },
  });

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="w-8 h-8 animate-spin text-[#2BB3BB]" />
      </div>
    );
  }

  return (
    <div>
      {/* Tag Header */}
      <div className="p-6 bg-gradient-to-b from-gray-50 to-white text-center">
        <h2 className="text-3xl font-bold text-[#2BB3BB]">#{tag}</h2>
        <p className="text-gray-500 mt-2">{bytes?.length || 0} Bytes</p>
      </div>

      {/* Bytes List */}
      {!bytes || bytes.length === 0 ? (
        <div className="flex flex-col items-center justify-center h-32 text-gray-500">
          <p>No Bytes with this tag yet</p>
        </div>
      ) : (
        <div className="divide-y divide-gray-100">
          {bytes.map((byte) => (
            <ByteCard 
              key={byte.id} 
              byte={byte} 
              currentUser={user}
              onDelete={(id) => deleteMutation.mutate(id)}
            />
          ))}
        </div>
      )}
    </div>
  );
}