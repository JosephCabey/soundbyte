import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';
import { useNavigate } from 'react-router-dom';
import { createPageUrl } from '../utils';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ArrowLeft, AlertTriangle, CheckCircle, X, Play, Pause, Loader2 } from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';

export default function ContentModeration() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [selectedItem, setSelectedItem] = useState(null);
  const [notes, setNotes] = useState('');
  const [playing, setPlaying] = useState(false);
  const [audioRef] = useState(new Audio());

  const { data: user } = useQuery({
    queryKey: ['currentUser'],
    queryFn: () => base44.auth.me(),
  });

  const { data: queue, isLoading } = useQuery({
    queryKey: ['moderationQueue'],
    queryFn: () => base44.entities.ContentModerationQueue.list('-created_date'),
    enabled: user?.role === 'admin',
  });

  const reviewMutation = useMutation({
    mutationFn: async ({ id, status, notes }) => {
      await base44.entities.ContentModerationQueue.update(id, {
        status,
        reviewed_by: user.email,
        reviewed_at: new Date().toISOString(),
        moderation_notes: notes,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['moderationQueue'] });
      setSelectedItem(null);
      setNotes('');
    },
  });

  if (user?.role !== 'admin') {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <p className="text-gray-600">Access denied. Founders only.</p>
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-purple-600" />
      </div>
    );
  }

  const pendingItems = queue?.filter(q => q.status === 'pending') || [];
  const approvedItems = queue?.filter(q => q.status === 'approved') || [];
  const rejectedItems = queue?.filter(q => q.status === 'rejected') || [];

  const playAudio = (url) => {
    if (playing) {
      audioRef.pause();
      setPlaying(false);
    } else {
      audioRef.src = url;
      audioRef.play();
      setPlaying(true);
      audioRef.onended = () => setPlaying(false);
    }
  };

  const ModerationItem = ({ item }) => (
    <Card
      className="cursor-pointer hover:shadow-lg transition-shadow"
      onClick={() => {
        setSelectedItem(item);
        setNotes(item.moderation_notes || '');
      }}
    >
      <CardContent className="p-4">
        <div className="flex items-start justify-between mb-3">
          <div className="flex-1">
            <div className="flex items-center gap-2 mb-2">
              <Badge variant="outline">{item.content_type}</Badge>
              <Badge variant={item.source === 'AI' ? 'default' : 'secondary'}>{item.source}</Badge>
              {item.channel && <Badge variant="outline">{item.channel}</Badge>}
            </div>
            <p className="text-sm text-gray-700 line-clamp-2">{item.text_script}</p>
          </div>
          {item.status === 'pending' && (
            <AlertTriangle className="w-5 h-5 text-yellow-500 ml-3" />
          )}
        </div>
        <div className="flex items-center justify-between text-xs text-gray-500">
          <span>{item.flagged_reason}</span>
          {item.confidence_score && (
            <span>Confidence: {Math.round(item.confidence_score * 100)}%</span>
          )}
        </div>
      </CardContent>
    </Card>
  );

  return (
    <div className="min-h-screen bg-gray-50 p-6">
      <div className="max-w-7xl mx-auto">
        <Button
          variant="ghost"
          onClick={() => navigate(createPageUrl('FoundersDashboard'))}
          className="mb-4"
        >
          <ArrowLeft className="w-4 h-4 mr-2" />
          Back to Dashboard
        </Button>

        <h1 className="text-3xl font-bold text-gray-900 mb-8">Content Moderation</h1>

        <Tabs defaultValue="pending">
          <TabsList className="mb-6">
            <TabsTrigger value="pending">Pending ({pendingItems.length})</TabsTrigger>
            <TabsTrigger value="approved">Approved ({approvedItems.length})</TabsTrigger>
            <TabsTrigger value="rejected">Rejected ({rejectedItems.length})</TabsTrigger>
          </TabsList>

          <TabsContent value="pending" className="space-y-4">
            {pendingItems.length === 0 ? (
              <Card>
                <CardContent className="py-12 text-center text-gray-500">
                  No pending items to review
                </CardContent>
              </Card>
            ) : (
              pendingItems.map(item => <ModerationItem key={item.id} item={item} />)
            )}
          </TabsContent>

          <TabsContent value="approved" className="space-y-4">
            {approvedItems.map(item => <ModerationItem key={item.id} item={item} />)}
          </TabsContent>

          <TabsContent value="rejected" className="space-y-4">
            {rejectedItems.map(item => <ModerationItem key={item.id} item={item} />)}
          </TabsContent>
        </Tabs>

        {/* Review Modal */}
        {selectedItem && (
          <Dialog open={!!selectedItem} onOpenChange={() => setSelectedItem(null)}>
            <DialogContent className="max-w-2xl">
              <DialogHeader>
                <DialogTitle>Review Content</DialogTitle>
              </DialogHeader>
              <div className="space-y-4 pt-4">
                <div className="flex gap-2">
                  <Badge>{selectedItem.content_type}</Badge>
                  <Badge variant={selectedItem.source === 'AI' ? 'default' : 'secondary'}>
                    {selectedItem.source}
                  </Badge>
                  {selectedItem.channel && <Badge variant="outline">{selectedItem.channel}</Badge>}
                </div>

                <div>
                  <p className="text-sm font-medium text-gray-700 mb-2">Script Text</p>
                  <div className="bg-gray-50 rounded-lg p-4">
                    <p className="text-sm text-gray-900 whitespace-pre-wrap">{selectedItem.text_script}</p>
                  </div>
                </div>

                <div>
                  <p className="text-sm font-medium text-gray-700 mb-2">Flagged Reason</p>
                  <p className="text-sm text-gray-600">{selectedItem.flagged_reason}</p>
                </div>

                {selectedItem.audio_url && (
                  <div>
                    <Button
                      onClick={() => playAudio(selectedItem.audio_url)}
                      variant="outline"
                      className="w-full"
                    >
                      {playing ? (
                        <>
                          <Pause className="w-4 h-4 mr-2" />
                          Pause Audio
                        </>
                      ) : (
                        <>
                          <Play className="w-4 h-4 mr-2" />
                          Play Audio
                        </>
                      )}
                    </Button>
                  </div>
                )}

                <div>
                  <p className="text-sm font-medium text-gray-700 mb-2">Moderation Notes</p>
                  <Textarea
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Add internal notes..."
                    rows={3}
                  />
                </div>

                {selectedItem.status === 'pending' && (
                  <div className="flex gap-3 pt-4">
                    <Button
                      variant="destructive"
                      className="flex-1"
                      onClick={() => reviewMutation.mutate({ id: selectedItem.id, status: 'rejected', notes })}
                      disabled={reviewMutation.isLoading}
                    >
                      <X className="w-4 h-4 mr-2" />
                      Reject
                    </Button>
                    <Button
                      className="flex-1 bg-green-600 hover:bg-green-700"
                      onClick={() => reviewMutation.mutate({ id: selectedItem.id, status: 'approved', notes })}
                      disabled={reviewMutation.isLoading}
                    >
                      <CheckCircle className="w-4 h-4 mr-2" />
                      Approve
                    </Button>
                  </div>
                )}
              </div>
            </DialogContent>
          </Dialog>
        )}
      </div>
    </div>
  );
}