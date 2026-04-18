import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Badge } from '@/components/ui/badge';
import { Loader2, Clock, CheckCircle, XCircle, AlertTriangle } from 'lucide-react';
import { motion } from 'framer-motion';

export default function ScheduleLogsModal({ isOpen, onClose, channelId, channelName, channelSchedule }) {
  const { data: logs = [], isLoading } = useQuery({
    queryKey: ['scheduleRunLogs', channelId],
    queryFn: async () => {
      const allLogs = await base44.entities.ScheduleRunLog.filter({ channelId });
      return allLogs.sort((a, b) => new Date(b.startedAtUtc) - new Date(a.startedAtUtc));
    },
    enabled: isOpen,
  });

  // Check if scheduler is running by comparing last run time to next run time
  const isSchedulerStuck = () => {
    if (!channelSchedule?.nextRunAtUtc || !channelSchedule?.lastRunAtUtc) {
      return false;
    }

    const nextRun = new Date(channelSchedule.nextRunAtUtc);
    const lastRun = new Date(channelSchedule.lastRunAtUtc);
    const now = new Date();

    // If nextRunAtUtc is in the past by more than 10 minutes, and no recent logs, scheduler is stuck
    const tenMinutesAgo = new Date(now.getTime() - 10 * 60 * 1000);
    const hasRecentLogs = logs.some(log => new Date(log.startedAtUtc) > tenMinutesAgo);

    return nextRun < tenMinutesAgo && !hasRecentLogs;
  };

  const getStatusIcon = (status) => {
    switch (status) {
      case 'success':
        return <CheckCircle className="w-4 h-4 text-green-600" />;
      case 'failed':
        return <XCircle className="w-4 h-4 text-red-600" />;
      case 'running':
        return <Loader2 className="w-4 h-4 text-blue-600 animate-spin" />;
      case 'skipped':
        return <AlertTriangle className="w-4 h-4 text-yellow-600" />;
      default:
        return <Clock className="w-4 h-4 text-gray-400" />;
    }
  };

  const getStatusColor = (status) => {
    switch (status) {
      case 'success':
        return 'bg-green-50 text-green-700 border-green-200';
      case 'failed':
        return 'bg-red-50 text-red-700 border-red-200';
      case 'running':
        return 'bg-blue-50 text-blue-700 border-blue-200';
      case 'skipped':
        return 'bg-yellow-50 text-yellow-700 border-yellow-200';
      default:
        return 'bg-gray-50 text-gray-700 border-gray-200';
    }
  };

  const formatTime = (dateStr) => {
    if (!dateStr) return 'N/A';
    const date = new Date(dateStr);
    return date.toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    });
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-3xl max-h-[80vh] overflow-hidden flex flex-col">
        <DialogHeader>
          <DialogTitle>Schedule Logs: {channelName}</DialogTitle>
        </DialogHeader>

        {isSchedulerStuck() && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            className="p-4 bg-red-50 border border-red-200 rounded-lg"
          >
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-red-600 flex-shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-semibold text-red-900">⚠️ Scheduler not running in backend</p>
                <p className="text-xs text-red-700 mt-1">
                  Next run was scheduled for {formatTime(channelSchedule.nextRunAtUtc)}, but no recent executions detected.
                  The background scheduler may be inactive.
                </p>
              </div>
            </div>
          </motion.div>
        )}

        <div className="flex-1 overflow-y-auto space-y-3">
          {isLoading ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="w-8 h-8 animate-spin text-gray-400" />
            </div>
          ) : logs.length === 0 ? (
            <div className="text-center py-12">
              <Clock className="w-12 h-12 mx-auto mb-3 text-gray-300" />
              <p className="text-gray-500 text-sm">No schedule runs recorded yet</p>
            </div>
          ) : (
            logs.map((log) => (
              <motion.div
                key={log.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className="p-4 border border-gray-200 rounded-lg hover:shadow-md transition-shadow"
              >
                <div className="flex items-start justify-between mb-2">
                  <div className="flex items-center gap-3">
                    {getStatusIcon(log.status)}
                    <div>
                      <p className="text-sm font-semibold text-gray-900">
                        {formatTime(log.startedAtUtc)}
                      </p>
                      <p className="text-xs text-gray-500">
                        Type: <span className="font-medium">{log.runType || 'scheduled'}</span>
                      </p>
                    </div>
                  </div>
                  <Badge variant="outline" className={`${getStatusColor(log.status)}`}>
                    {log.status}
                  </Badge>
                </div>

                {log.message && (
                  <p className="text-sm text-gray-700 mb-2 pl-7">
                    {log.message}
                  </p>
                )}

                {log.createdDraftCount > 0 && (
                  <div className="flex items-center gap-2 pl-7">
                    <Badge className="bg-purple-100 text-purple-700 border-purple-200 text-xs">
                      {log.createdDraftCount} draft{log.createdDraftCount > 1 ? 's' : ''} created
                    </Badge>
                  </div>
                )}

                {log.finishedAtUtc && (
                  <p className="text-xs text-gray-400 mt-2 pl-7">
                    Finished: {formatTime(log.finishedAtUtc)}
                  </p>
                )}
              </motion.div>
            ))
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}