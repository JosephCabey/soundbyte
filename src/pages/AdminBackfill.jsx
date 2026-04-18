import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';
import { createPageUrl } from '../utils';
import { ArrowLeft, PlayCircle, Loader2, CheckCircle2, AlertCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { toast } from 'sonner';

export default function AdminBackfill() {
  const navigate = useNavigate();
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState(null);

  const { data: user } = useQuery({
    queryKey: ['currentUser'],
    queryFn: () => base44.auth.me(),
  });

  const isAdmin = user?.role === 'admin' || user?.role === 'founder';

  const handleRunBackfill = async () => {
    setRunning(true);
    setResult(null);

    try {
      const response = await base44.functions.invoke('backfillChannelIds', {});
      setResult(response.data);
      
      if (response.data.success) {
        toast.success(`Backfilled ${response.data.bytes_updated} bytes`);
      } else {
        toast.error('Backfill completed with issues');
      }
    } catch (error) {
      toast.error('Backfill failed: ' + error.message);
      setResult({ error: error.message });
    } finally {
      setRunning(false);
    }
  };

  if (!isAdmin) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <Card>
          <CardContent className="p-8 text-center">
            <AlertCircle className="w-12 h-12 text-red-500 mx-auto mb-4" />
            <h2 className="text-xl font-bold text-gray-900 mb-2">Admin Access Required</h2>
            <p className="text-gray-600">Only admins can access this page.</p>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-50 to-gray-100 p-6">
      <div className="max-w-4xl mx-auto">
        <div className="mb-6 flex items-center gap-3">
          <button
            onClick={() => navigate(createPageUrl('FoundersDashboard'))}
            className="p-2 hover:bg-white rounded-lg transition-colors"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div>
            <h1 className="text-3xl font-bold text-gray-900">Data Migration</h1>
            <p className="text-sm text-gray-600">Backfill channel_id for existing bytes</p>
          </div>
        </div>

        <Card className="mb-6">
          <CardHeader>
            <CardTitle>Channel ID Backfill</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="text-sm text-gray-600 space-y-2">
              <p><strong>What this does:</strong></p>
              <ul className="list-disc list-inside ml-4 space-y-1">
                <li>Finds all bytes that have <code className="bg-gray-100 px-1 rounded">channel_handle</code> but missing <code className="bg-gray-100 px-1 rounded">channel_id</code></li>
                <li>Matches them to the correct Channel by normalized handle</li>
                <li>Sets <code className="bg-gray-100 px-1 rounded">channel_id</code> for reliable channel page queries</li>
                <li>Safe to run multiple times (idempotent)</li>
              </ul>
            </div>

            <Button
              onClick={handleRunBackfill}
              disabled={running}
              className="w-full bg-purple-600 hover:bg-purple-700"
            >
              {running ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  Running Migration...
                </>
              ) : (
                <>
                  <PlayCircle className="w-4 h-4 mr-2" />
                  Run Backfill
                </>
              )}
            </Button>
          </CardContent>
        </Card>

        {result && (
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                {result.success ? (
                  <>
                    <CheckCircle2 className="w-5 h-5 text-green-600" />
                    Migration Complete
                  </>
                ) : (
                  <>
                    <AlertCircle className="w-5 h-5 text-red-600" />
                    Migration Failed
                  </>
                )}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {result.error ? (
                <div className="p-4 bg-red-50 border border-red-200 rounded-lg">
                  <p className="text-sm text-red-800 font-mono">{result.error}</p>
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                    <div className="text-center p-4 bg-gray-50 rounded-lg">
                      <p className="text-2xl font-bold text-gray-900">{result.total_bytes_checked}</p>
                      <p className="text-xs text-gray-600">Total Bytes</p>
                    </div>
                    <div className="text-center p-4 bg-yellow-50 rounded-lg">
                      <p className="text-2xl font-bold text-yellow-900">{result.bytes_needing_update}</p>
                      <p className="text-xs text-yellow-700">Needed Update</p>
                    </div>
                    <div className="text-center p-4 bg-green-50 rounded-lg">
                      <p className="text-2xl font-bold text-green-900">{result.bytes_updated}</p>
                      <p className="text-xs text-green-700">Updated</p>
                    </div>
                    <div className="text-center p-4 bg-purple-50 rounded-lg">
                      <p className="text-2xl font-bold text-purple-900">{result.channels_affected}</p>
                      <p className="text-xs text-purple-700">Channels</p>
                    </div>
                  </div>

                  {result.stats_by_channel && result.stats_by_channel.length > 0 && (
                    <div>
                      <h3 className="font-semibold text-gray-900 mb-2">Updated by Channel:</h3>
                      <div className="space-y-2 max-h-64 overflow-y-auto">
                        {result.stats_by_channel.map((stat, idx) => (
                          <div key={idx} className="flex justify-between items-center p-3 bg-gray-50 rounded-lg">
                            <div>
                              <p className="font-medium text-gray-900">{stat.channel_name}</p>
                              <p className="text-xs text-gray-600">@{stat.handle}</p>
                            </div>
                            <div className="text-right">
                              <p className="text-lg font-bold text-gray-900">{stat.bytes_updated}</p>
                              <p className="text-xs text-gray-600">bytes</p>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {result.sample_updates && result.sample_updates.length > 0 && (
                    <div>
                      <h3 className="font-semibold text-gray-900 mb-2">Sample Updates:</h3>
                      <div className="space-y-2 text-xs font-mono bg-gray-50 p-4 rounded-lg max-h-48 overflow-y-auto">
                        {result.sample_updates.map((update, idx) => (
                          <div key={idx} className="text-gray-700">
                            {update.byteId.slice(0, 8)} → {update.matchedChannel} (@{update.channelHandle})
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              )}
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}