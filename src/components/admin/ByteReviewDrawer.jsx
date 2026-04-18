import React, { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';
import { X, Loader2 } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import ByteCard from '../byte/ByteCard';

export default function ByteReviewDrawer({ isOpen, onClose, entityType, entityId, entityName }) {
  const { data: currentUser } = useQuery({
    queryKey: ['currentUser'],
    queryFn: () => base44.auth.me(),
  });
  const { data: bytes, isLoading } = useQuery({
    queryKey: ['reviewBytes', entityType, entityId],
    queryFn: async () => {
      if (entityType === 'channel') {
        return base44.entities.Byte.filter({
          ai_channel_id: entityId,
          status: 'published',
          visibility: 'public',
        }, '-publishedAt', 100);
      } else {
        // Get all bytes for user, then filter out channel-assigned bytes
        const allBytes = await base44.entities.Byte.filter({
          user_id: entityId,
          status: 'published',
          visibility: 'public',
          is_test: false,
        }, '-publishedAt', 100);
        
        // Only show bytes that don't belong to a channel
        return allBytes.filter(b => !b.channel_id && !b.ai_channel_id);
      }
    },
    enabled: isOpen && !!entityId,
  });

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/40 z-40"
          />

          {/* Drawer */}
          <motion.div
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', damping: 25, stiffness: 300 }}
            className="fixed right-0 top-0 bottom-0 w-full max-w-2xl bg-white shadow-2xl z-50 flex flex-col overflow-hidden"
          >
            {/* Header */}
            <div className="flex items-center justify-between p-4 border-b border-gray-200">
              <div>
                <h2 className="text-lg font-semibold text-gray-900">
                  {entityType === 'channel' ? 'Channel' : 'User'} Bytes
                </h2>
                <p className="text-sm text-gray-600">{entityName}</p>
              </div>
              <button
                onClick={onClose}
                className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
              >
                <X className="w-5 h-5 text-gray-500" />
              </button>
            </div>

            {/* Content */}
            <div className="flex-1 overflow-y-auto">
              {isLoading ? (
                <div className="flex items-center justify-center h-32">
                  <Loader2 className="w-6 h-6 animate-spin text-teal-600" />
                </div>
              ) : !bytes || bytes.length === 0 ? (
                <div className="flex items-center justify-center h-32 text-gray-500">
                  <p>No bytes found</p>
                </div>
              ) : (
                <div className="divide-y divide-gray-100 p-4 space-y-4">
                  {bytes.map((byte) => (
                    <div key={byte.id} className="pb-4">
                      <ByteCard
                        byte={byte}
                        currentUser={currentUser}
                      />
                    </div>
                  ))}
                </div>
              )}
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}