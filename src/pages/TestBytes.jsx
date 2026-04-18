import React from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';
import { Button } from '@/components/ui/button';
import { Loader2, Trash2, AlertTriangle, TestTube } from 'lucide-react';
import ByteCard from '../components/byte/ByteCard';
import { toast } from 'sonner';
import { motion } from 'framer-motion';

export default function TestBytes() {
  const queryClient = useQueryClient();

  const { data: currentUser } = useQuery({
    queryKey: ['currentUser'],
    queryFn: () => base44.auth.me(),
  });

  const { data: testBytes, isLoading } = useQuery({
    queryKey: ['testBytes'],
    queryFn: async () => {
      const bytes = await base44.entities.Byte.filter({ is_test: true }, '-created_date', 100);
      return bytes.filter(b => !b.deleted_at);
    },
    enabled: currentUser?.role === 'admin',
  });

  const cleanupMutation = useMutation({
    mutationFn: async () => {
      const bytes = testBytes || [];
      await Promise.all(bytes.map(byte => base44.entities.Byte.delete(byte.id)));
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['testBytes'] });
      queryClient.invalidateQueries({ queryKey: ['bytes'] });
      queryClient.invalidateQueries({ queryKey: ['userBytes'] });
      toast.success('All test bytes cleaned up');
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (byteId) => base44.entities.Byte.delete(byteId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['testBytes'] });
      queryClient.invalidateQueries({ queryKey: ['bytes'] });
      queryClient.invalidateQueries({ queryKey: ['userBytes'] });
      toast.success('Test byte deleted');
    },
  });

  if (currentUser?.role !== 'admin') {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <p className="text-gray-500">Access denied</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-50 to-gray-100 p-6">
      <div className="max-w-4xl mx-auto">
        <div className="mb-6">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <TestTube className="w-8 h-8 text-blue-600" />
              <div>
                <h1 className="text-2xl font-bold text-gray-900">Test Bytes</h1>
                <p className="text-sm text-gray-600">
                  Sandbox content created during impersonation testing
                </p>
              </div>
            </div>
            {testBytes && testBytes.length > 0 && (
              <Button
                onClick={() => cleanupMutation.mutate()}
                disabled={cleanupMutation.isPending}
                variant="outline"
                className="text-red-600 border-red-300 hover:bg-red-50"
              >
                {cleanupMutation.isPending ? (
                  <>
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    Cleaning...
                  </>
                ) : (
                  <>
                    <Trash2 className="w-4 h-4 mr-2" />
                    Cleanup All
                  </>
                )}
              </Button>
            )}
          </div>
        </div>

        <div className="bg-amber-50 border border-amber-200 rounded-lg p-4 mb-6">
          <div className="flex items-start gap-2">
            <AlertTriangle className="w-5 h-5 text-amber-600 flex-shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-semibold text-amber-900">Sandbox Mode</p>
              <p className="text-xs text-amber-700 mt-1">
                These bytes are marked as test content. They don't appear in public feeds, won't send notifications, and don't count in analytics.
              </p>
            </div>
          </div>
        </div>

        {isLoading ? (
          <div className="flex items-center justify-center h-64">
            <Loader2 className="w-8 h-8 animate-spin text-[#2FB6B2]" />
          </div>
        ) : !testBytes || testBytes.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-64 text-gray-500">
            <TestTube className="w-16 h-16 mb-4 text-gray-300" />
            <p>No test bytes yet</p>
            <p className="text-sm mt-1">Use Preview Mode to create sandbox content</p>
          </div>
        ) : (
          <div className="space-y-4">
            {testBytes.map((byte) => (
              <motion.div
                key={byte.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className="relative"
              >
                <div className="absolute -top-2 -right-2 z-10 bg-blue-600 text-white text-xs font-semibold px-2 py-1 rounded-full shadow-sm">
                  TEST
                </div>
                <ByteCard 
                  byte={byte} 
                  currentUser={currentUser}
                  onDelete={(id) => deleteMutation.mutate(id)}
                />
              </motion.div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}