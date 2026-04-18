import React, { useState } from 'react';
import { base44 } from '@/api/base44Client';
import { useQuery } from '@tanstack/react-query';
import { ChevronDown, Copy } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { motion, AnimatePresence } from 'framer-motion';
import { toast } from 'sonner';
import WaveLogDetailDrawer from './WaveLogDetailDrawer';

export default function WaveLogsViewer() {
  const [isOpen, setIsOpen] = useState(false);
  const [selectedLog, setSelectedLog] = useState(null);
  const [showDrawer, setShowDrawer] = useState(false);

  const { data: logs = [], isLoading } = useQuery({
    queryKey: ['waveDebugLogs'],
    queryFn: async () => {
      const results = await base44.entities.WaveDebugLog.list('-created_date', 50);
      return results;
    },
    refetchInterval: 30000, // Refetch every 30 seconds
  });

  const getStatusColor = (status) => {
    return status === 'success' ? 'bg-green-50 text-green-900' : 'bg-red-50 text-red-900';
  };

  const getStatusBadge = (status) => {
    return status === 'success' ? (
      <span className="px-2 py-1 text-xs font-medium bg-green-100 text-green-700 rounded">
        ✓ Success
      </span>
    ) : (
      <span className="px-2 py-1 text-xs font-medium bg-red-100 text-red-700 rounded">
        ✗ Failed
      </span>
    );
  };

  const handleRowClick = (log) => {
    setSelectedLog(log);
    setShowDrawer(true);
  };

  const formatDate = (dateString) => {
    return new Date(dateString).toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  };

  return (
    <>
      <Card className="border border-gray-200 overflow-hidden">
        {/* Header */}
        <button
          onClick={() => setIsOpen(!isOpen)}
          className="w-full p-4 flex items-center justify-between hover:bg-gray-50 transition-colors"
        >
          <h3 className="text-lg font-semibold text-gray-900">Recent Enter the Wave Logs</h3>
          <motion.div
            animate={{ rotate: isOpen ? 180 : 0 }}
            transition={{ duration: 0.2 }}
          >
            <ChevronDown className="w-5 h-5 text-gray-600" />
          </motion.div>
        </button>

        {/* Content */}
        <AnimatePresence>
          {isOpen && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.2 }}
              className="border-t border-gray-200 overflow-hidden"
            >
              <div className="p-4">
                {isLoading ? (
                  <div className="text-center py-8 text-gray-500">Loading logs...</div>
                ) : logs.length === 0 ? (
                  <div className="text-center py-8 text-gray-500">No logs yet</div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-b border-gray-200 bg-gray-50">
                          <th className="px-3 py-2 text-left font-medium text-gray-700">Time</th>
                          <th className="px-3 py-2 text-left font-medium text-gray-700">Handle</th>
                          <th className="px-3 py-2 text-left font-medium text-gray-700">Status</th>
                          <th className="px-3 py-2 text-left font-medium text-gray-700">HTTP</th>
                          <th className="px-3 py-2 text-left font-medium text-gray-700">Duration</th>
                          <th className="px-3 py-2 text-left font-medium text-gray-700">Request ID</th>
                        </tr>
                      </thead>
                      <tbody>
                        {logs.map((log) => (
                          <tr
                            key={log.id}
                            onClick={() => handleRowClick(log)}
                            className="border-b border-gray-100 hover:bg-gray-50 cursor-pointer transition-colors"
                          >
                            <td className="px-3 py-2 text-gray-600 text-xs">
                              {formatDate(log.created_date)}
                            </td>
                            <td className="px-3 py-2 font-mono text-gray-900">{log.handle}</td>
                            <td className="px-3 py-2">{getStatusBadge(log.status)}</td>
                            <td className={`px-3 py-2 font-mono ${log.httpStatus >= 400 ? 'text-red-600' : 'text-green-600'}`}>
                              {log.httpStatus}
                            </td>
                            <td className="px-3 py-2 text-gray-600">{log.durationMs}ms</td>
                            <td className="px-3 py-2 font-mono text-xs text-gray-500 truncate">
                              {log.requestId}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </Card>

      {/* Detail Drawer */}
      {selectedLog && (
        <WaveLogDetailDrawer
          isOpen={showDrawer}
          onClose={() => {
            setShowDrawer(false);
            setSelectedLog(null);
          }}
          log={selectedLog}
        />
      )}
    </>
  );
}