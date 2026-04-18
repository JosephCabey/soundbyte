import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';
import { ChevronLeft, Loader2, AlertTriangle, Activity } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { toast } from 'sonner';
import { useNavigate } from 'react-router-dom';
import { createPageUrl } from '../utils';

export default function Diagnostics() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const { data: playbackHealth, isLoading: healthLoading } = useQuery({
    queryKey: ['playbackHealth'],
    queryFn: async () => {
      const response = await base44.functions.invoke('checkPlaybackHealth', {});
      return response.data;
    },
    refetchInterval: 30000,
  });

  const [repairingAudio, setRepairingAudio] = useState(false);
  const [runningWatchdog, setRunningWatchdog] = useState(false);
  const [deletingBroken, setDeletingBroken] = useState(false);

  const handleRepairAudio = async () => {
    if (!confirm('Queue audio finalization for all published bytes missing playback URLs?')) {
      return;
    }

    setRepairingAudio(true);

    try {
      await base44.functions.invoke('repairAudioPlayback', {});
      toast.success('Repair jobs queued. Audio plays immediately via fallback.');

      setTimeout(() => {
        queryClient.invalidateQueries({ queryKey: ['playbackHealth'] });
      }, 10000);
    } catch (error) {
      toast.error('Repair failed: ' + error.message);
    } finally {
      setRepairingAudio(false);
    }
  };

  const handleWatchdog = async () => {
    setRunningWatchdog(true);
    try {
      const response = await base44.functions.invoke('audioFinalizeWatchdog', {});
      const results = response.data.results;
      toast.success(`Watchdog: ${results.retried} retried, ${results.failed} marked failed`);
      
      setTimeout(() => {
        queryClient.invalidateQueries({ queryKey: ['playbackHealth'] });
      }, 5000);
    } catch (error) {
      toast.error('Watchdog failed: ' + error.message);
    } finally {
      setRunningWatchdog(false);
    }
  };

  const handleDeleteBroken = async () => {
    const brokenCount = playbackHealth?.summary?.broken_audio || 0;
    
    if (!confirm(`⚠️ DELETE ${brokenCount} bytes with no audio URL? This cannot be undone!`)) {
      return;
    }

    setDeletingBroken(true);

    try {
      const response = await base44.functions.invoke('deleteBrokenAudio', {});
      toast.success(`🗑️ Deleted ${response.data.deleted} broken bytes`);

      queryClient.invalidateQueries({ queryKey: ['playbackHealth'] });
    } catch (error) {
      toast.error('Delete failed: ' + error.message);
    } finally {
      setDeletingBroken(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-50 to-gray-100 p-4 md:p-6">
      <div className="max-w-6xl mx-auto">
        {/* Header */}
        <div className="mb-6">
          <Button
            onClick={() => navigate(createPageUrl('FoundersDashboard'))}
            variant="ghost"
            className="mb-4"
          >
            <ChevronLeft className="w-4 h-4 mr-1" />
            Back to Dashboard
          </Button>
          <h1 className="text-2xl md:text-3xl font-bold text-gray-900 mb-2">Audio Playback Diagnostics</h1>
          <p className="text-sm text-gray-600">Technical details and repair tools</p>
        </div>

        {/* Playback Health Card */}
        <Card className="mb-6">
          <CardHeader>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-blue-500 to-blue-600 flex items-center justify-center">
                  <Activity className="w-5 h-5 text-white" />
                </div>
                <div>
                  <CardTitle>System Health Overview</CardTitle>
                  <CardDescription>Real-time audio accessibility diagnostics</CardDescription>
                </div>
              </div>
              {healthLoading && <Loader2 className="w-5 h-5 animate-spin text-blue-500" />}
            </div>
          </CardHeader>
          <CardContent>
            {healthLoading ? (
              <div className="text-center py-8 text-gray-500">Loading diagnostics...</div>
            ) : playbackHealth ? (
              <div>
                {/* Summary Stats */}
                <div className="grid grid-cols-2 md:grid-cols-6 gap-4 mb-6">
                  <div className="bg-gray-50 rounded-lg p-3">
                    <p className="text-2xl font-bold text-gray-900">{playbackHealth.summary.total_published_bytes}</p>
                    <p className="text-xs text-gray-600">Total Published</p>
                  </div>
                  <div className="bg-green-50 rounded-lg p-3">
                    <p className="text-2xl font-bold text-green-600">{playbackHealth.summary.accessible_audio}</p>
                    <p className="text-xs text-gray-600">Accessible</p>
                  </div>
                  <div className="bg-red-50 rounded-lg p-3">
                    <p className="text-2xl font-bold text-red-600">{playbackHealth.summary.broken_audio}</p>
                    <p className="text-xs text-gray-600">Broken</p>
                  </div>
                  <div className="bg-blue-50 rounded-lg p-3">
                    <p className="text-2xl font-bold text-blue-600">{playbackHealth.summary.health_percentage}%</p>
                    <p className="text-xs text-gray-600">Accessibility</p>
                  </div>
                  <div className="bg-teal-50 rounded-lg p-3">
                    <p className="text-2xl font-bold text-teal-600">{playbackHealth.summary.headers_health_percentage}%</p>
                    <p className="text-xs text-gray-600">Headers OK</p>
                  </div>
                  <div className="bg-yellow-50 rounded-lg p-3">
                    <p className="text-2xl font-bold text-yellow-600">{playbackHealth.summary.with_header_issues || 0}</p>
                    <p className="text-xs text-gray-600">Header Issues</p>
                  </div>
                </div>

                {/* Header Issues List */}
                {playbackHealth.summary.with_header_issues > 0 && (
                  <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4 mb-4">
                    <div className="flex items-center gap-2 mb-3">
                      <AlertTriangle className="w-5 h-5 text-yellow-600" />
                      <h4 className="font-semibold text-yellow-900">Header Issues ({playbackHealth.summary.with_header_issues})</h4>
                    </div>
                    <p className="text-xs text-yellow-700 mb-3">
                      These bytes are accessible but have incorrect headers that may cause iOS playback issues.
                    </p>
                    <div className="space-y-2 max-h-64 overflow-y-auto">
                      {playbackHealth.bytes.filter(b => b.audio_accessible && !b.headers_valid).map((byte) => (
                        <div key={byte.id} className="bg-white rounded p-3 text-sm">
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex-1 min-w-0">
                              <p className="font-medium text-gray-900 truncate">{byte.title}</p>
                              <p className="text-xs text-gray-500 font-mono">ID: {byte.id}</p>
                              {byte.headers && (
                                <div className="text-xs text-gray-600 mt-2 space-y-1 font-mono">
                                  <p>Content-Type: <span className={byte.headers.contentType ? 'text-gray-700' : 'text-red-600'}>{byte.headers.contentType || 'Missing'}</span></p>
                                  <p>Accept-Ranges: <span className={byte.headers.acceptRanges ? 'text-gray-700' : 'text-red-600'}>{byte.headers.acceptRanges || 'Missing'}</span></p>
                                  <p>Content-Length: <span className={byte.headers.contentLength ? 'text-gray-700' : 'text-red-600'}>{byte.headers.contentLength || 'Missing'}</span></p>
                                </div>
                              )}
                            </div>
                            <div className="text-right flex-shrink-0">
                              {byte.header_issues && (
                                <div className="space-y-1">
                                  {byte.header_issues.map((issue, idx) => (
                                    <p key={idx} className="text-xs text-yellow-700 bg-yellow-100 px-2 py-1 rounded">
                                      {issue}
                                    </p>
                                  ))}
                                </div>
                              )}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Broken Bytes List */}
                {playbackHealth.summary.broken_audio > 0 && (
                  <div className="bg-red-50 border border-red-200 rounded-lg p-4 mb-4">
                    <div className="flex items-center gap-2 mb-3">
                      <AlertTriangle className="w-5 h-5 text-red-600" />
                      <h4 className="font-semibold text-red-900">Broken Audio ({playbackHealth.summary.broken_audio})</h4>
                    </div>
                    <div className="space-y-2 max-h-96 overflow-y-auto">
                      {playbackHealth.bytes.filter(b => !b.audio_accessible).map((byte) => (
                        <div key={byte.id} className="bg-white rounded p-3 text-sm">
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex-1 min-w-0">
                              <p className="font-medium text-gray-900 truncate">{byte.title}</p>
                              <p className="text-xs text-gray-500 font-mono">ID: {byte.id}</p>
                              <p className="text-xs text-gray-500">Type: {byte.type || 'N/A'}</p>
                              {byte.audio_mime_type && (
                                <p className="text-xs text-gray-500">Format: {byte.audio_mime_type}</p>
                              )}
                              {byte.audio_file_extension && (
                                <p className="text-xs text-gray-500">Ext: .{byte.audio_file_extension}</p>
                              )}
                              {byte.audio_size_bytes && (
                                <p className="text-xs text-gray-500">Size: {(byte.audio_size_bytes / 1024 / 1024).toFixed(2)} MB</p>
                              )}
                            </div>
                            <div className="text-right flex-shrink-0">
                              <p className="text-xs text-red-600 font-medium">
                                {byte.audio_error || `Status ${byte.audio_status_code}`}
                              </p>
                              <div className="text-xs text-gray-500 mt-1">
                                {byte.has_audio_url && <span className="bg-blue-100 text-blue-700 px-1 rounded">audio_url</span>}
                                {byte.has_audio_file_url && <span className="bg-green-100 text-green-700 px-1 rounded ml-1">file_url</span>}
                                {byte.has_merged_audio_url && <span className="bg-purple-100 text-purple-700 px-1 rounded ml-1">merged</span>}
                              </div>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {playbackHealth.summary.broken_audio === 0 && playbackHealth.summary.with_header_issues === 0 && (
                  <div className="bg-green-50 border border-green-200 rounded-lg p-4 text-center">
                    <p className="text-green-700 font-medium">✅ All published bytes have accessible audio with valid headers!</p>
                  </div>
                )}

                {/* Repair Actions */}
                <div className="mt-6 space-y-2">
                  <Button
                    onClick={handleRepairAudio}
                    disabled={repairingAudio}
                    className="w-full bg-orange-600 hover:bg-orange-700"
                  >
                    {repairingAudio ? (
                      <>
                        <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                        Queuing Repairs...
                      </>
                    ) : (
                      '🔧 Repair Audio (Queue All)'
                    )}
                  </Button>
                  
                  <Button
                    onClick={handleWatchdog}
                    disabled={runningWatchdog}
                    variant="outline"
                    className="w-full"
                  >
                    {runningWatchdog ? (
                      <>
                        <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                        Running...
                      </>
                    ) : (
                      '⚡ Unstick Processing Bytes'
                    )}
                  </Button>

                  {playbackHealth.summary.broken_audio > 0 && (
                    <Button
                      onClick={handleDeleteBroken}
                      disabled={deletingBroken}
                      variant="destructive"
                      className="w-full"
                    >
                      {deletingBroken ? (
                        <>
                          <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                          Deleting...
                        </>
                      ) : (
                        `🗑️ Delete All Broken Audio (${playbackHealth.summary.broken_audio})`
                      )}
                    </Button>
                  )}
                  
                  <p className="text-xs text-gray-500 text-center">
                    Audio plays immediately via fallback while iOS version processes
                  </p>
                </div>
              </div>
            ) : (
              <div className="text-center py-8 text-gray-500">Failed to load diagnostics</div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}