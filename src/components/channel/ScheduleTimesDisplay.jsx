import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';

export default function ScheduleTimesDisplay({ channel }) {
  const { data: scheduleSnapshots = [] } = useQuery({
    queryKey: ['scheduleSnapshots'],
    queryFn: async () => {
      const today = new Date().toISOString().split('T')[0];
      return base44.entities.AiChannelScheduleDay.filter({ date_local: today });
    },
    refetchInterval: 10000,
  });

  const snapshot = scheduleSnapshots.find(s => s.channel_id === channel.id);

  if (!snapshot) return null;

  const times = snapshot.planned_times?.slice(0, 5) || [];
  if (times.length === 0) return null;

  const formatTime = (utcTimeStr) => {
    const utcTime = new Date(utcTimeStr);
    const channelTz = channel.timezone || 'America/Chicago';
    const localTime = new Date(utcTime.toLocaleString('en-US', { timeZone: channelTz }));
    return localTime.toLocaleTimeString('en-US', {
      hour: 'numeric',
      minute: '2-digit',
      hour12: true
    });
  };

  return (
    <div className="p-2 border rounded-lg text-xs bg-purple-50 border-purple-200">
      <div className="flex items-center gap-2 flex-wrap">
        <span className="text-purple-900 font-semibold">
          Scheduled Today: {times.map((t, i) => (
            <span key={i}>
              {formatTime(t)}
              {i < times.length - 1 && ' + '}
            </span>
          ))}
        </span>
      </div>
    </div>
  );
}