import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';
import { createPageUrl } from '../utils';
import { ArrowLeft, Loader2, UserPlus, Share2, ClipboardCopy, Radio, User, GripVertical, Save, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import ByteCard from '../components/byte/ByteCard';
import { publicHandleUrl, normalizeHandle } from '../components/utils/publicUrls';
import { toast } from 'sonner';
import FollowersModal from '../components/profile/FollowersModal';
import AuthPrompt from '../components/auth/AuthPrompt';
import { DragDropContext, Droppable, Draggable } from '@hello-pangea/dnd';
import FollowButton from '../components/channel/FollowButton';
import { resolveChannelAvatar } from '../components/channel/resolveChannelAvatar';

export default function PublicHandle() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [entityType, setEntityType] = useState(null);
  const [followersModalOpen, setFollowersModalOpen] = useState(false);
  const [followingModalOpen, setFollowingModalOpen] = useState(false);
  const [showAuthPrompt, setShowAuthPrompt] = useState(false);
  const [pendingModal, setPendingModal] = useState(null);
  const [reorderMode, setReorderMode] = useState(false);
  const [reorderedBytes, setReorderedBytes] = useState([]);

  const urlParams = new URLSearchParams(window.location.search);
  const rawHandle = urlParams.get('handle') || '';
  const byteId = urlParams.get('byteId');

  const { data: currentUser } = useQuery({
    queryKey: ['currentUser'],
    queryFn: async () => {
      try {
        const isAuth = await base44.auth.isAuthenticated();
        if (!isAuth) return null;
        return await base44.auth.me();
      } catch (e) {
        return null;
      }
    },
    retry: false,
    staleTime: Infinity,
  });

  const saveOrderMutation = useMutation({
    mutationFn: async (byteIds) => {
      const response = await base44.functions.invoke('reorderChannelBytes', {
        handle: rawHandle,
        byteIds,
      });
      return response.data;
    },
    onSuccess: () => {
      toast.success('Order saved');
      setReorderMode(false);
      queryClient.invalidateQueries({ queryKey: ['channelBytes'] });
    },
    onError: (error) => {
      toast.error(`Failed to save: ${error.message}`);
    },
  });

  const { data: resolvedData, isLoading: resolveLoading, error: resolveError } = useQuery({
    queryKey: ['publicHandle', rawHandle],
    queryFn: async () => {
      if (!rawHandle) throw new Error('No handle provided');
      
      const response = await base44.functions.invoke('resolvePublicHandle', { 
        handle: rawHandle 
      });
      
      if (!response.data?.success) {
        throw new Error(response.data?.error || 'NOT_FOUND');
      }
      
      return response.data;
    },
    enabled: !!rawHandle,
    retry: false,
    staleTime: 0, // Always fetch fresh channel data
  });

  useEffect(() => {
    if (resolvedData?.type) {
      setEntityType(resolvedData.type);
    }
  }, [resolvedData]);

  const entity = resolvedData?.profile;

  const { data: channelBytes = [], refetch: refetchBytes } = useQuery({
    queryKey: ['channelBytes', entity?.id, entity?.handle, rawHandle],
    queryFn: async () => {
      if (entityType !== 'channel' || !entity) return [];
      
      console.log('🔍 Fetching bytes for channel:', entity.display_name, entity.id);
      
      // PRIMARY: Query by channel_id (most reliable)
      const byChannelId = await base44.entities.Byte.filter({
        channel_id: entity.id,
        status: 'published',
        visibility: 'public'
      }, '-publishedAt').catch(() => []);
      
      // FALLBACK: Query by normalized channel_handle for backward compatibility
      const normalizedHandle = normalizeHandle(entity.handle);
      const byChannelHandle = await base44.entities.Byte.filter({
        channel_handle: entity.handle,
        status: 'published',
        visibility: 'public'
      }, '-publishedAt').catch(() => []);
      
      // Merge and deduplicate by ID
      const mergedMap = new Map();
      [...byChannelId, ...byChannelHandle].forEach(b => {
        if (!b.deleted_at) {
          mergedMap.set(b.id, b);
        }
      });
      
      const allBytes = Array.from(mergedMap.values());
      
      // Admin debug: log query results
      if (currentUser?.role === 'admin') {
        console.log('📊 Channel Bytes Debug:', {
          channel_id: entity.id,
          channel_handle: entity.handle,
          normalized_handle: normalizedHandle,
          by_channel_id: byChannelId.length,
          by_channel_handle: byChannelHandle.length,
          total_unique: allBytes.length
        });
      }
      
      console.log(`📦 Found ${allBytes.length} bytes for @${entity.handle}`);
      
      // DEFAULT SORT: publishedAt DESC NULLS LAST, createdAt DESC
      // Manual reordering (displayOrder) is intentionally ignored unless explicitly enabled
      const sorted = allBytes.sort((a, b) => {
        const aPublished = a.publishedAt ? new Date(a.publishedAt).getTime() : 0;
        const bPublished = b.publishedAt ? new Date(b.publishedAt).getTime() : 0;
        
        // Primary sort: publishedAt DESC (nulls last)
        if (aPublished !== bPublished) {
          return bPublished - aPublished;
        }
        
        // Fallback: createdAt DESC
        const aCreated = new Date(a.created_date || 0).getTime();
        const bCreated = new Date(b.created_date || 0).getTime();
        return bCreated - aCreated;
      });
      
      return sorted;
    },
    enabled: entityType === 'channel' && !!entity,
  });

  // Initialize reordered bytes when channel bytes load
  useEffect(() => {
    if (channelBytes.length > 0) {
      setReorderedBytes(channelBytes);
    }
  }, [channelBytes]);

  useEffect(() => {
    if (byteId && channelBytes.length > 0) {
      setTimeout(() => {
        const element = document.getElementById(`byte-${byteId}`);
        if (element) {
          element.scrollIntoView({ behavior: 'smooth', block: 'center' });
          element.classList.add('ring-4', 'ring-green-400', 'ring-opacity-75');
          setTimeout(() => {
            element.classList.remove('ring-4', 'ring-green-400', 'ring-opacity-75');
          }, 2000);
        }
      }, 300);
    }
  }, [byteId, channelBytes]);

  const { data: userChannels = [] } = useQuery({
    queryKey: ['userChannels', entity?.user_email],
    queryFn: async () => {
      if (entityType !== 'user') return [];
      return base44.entities.AiChannel.filter({ created_by: entity.user_email });
    },
    enabled: entityType === 'user' && !!entity?.user_email,
  });

  const { data: userBytes = [] } = useQuery({
   queryKey: ['userPublicBytes', entity?.user_email],
   queryFn: async () => {
     if (entityType !== 'user') return [];
     const bytes = await base44.entities.Byte.filter({
       user_id: entity.user_email,
       status: 'published',
       visibility: 'public',
       is_test: false,
     }, '-publishedAt', 100);
     
     // Sort deterministically: publishedAt DESC, then created_date DESC, then id DESC
     const filtered = bytes.filter(b => !b.deleted_at);
     return filtered.sort((a, b) => {
       const aTime = new Date(a.publishedAt || a.created_date).getTime();
       const bTime = new Date(b.publishedAt || b.created_date).getTime();
       if (aTime !== bTime) return bTime - aTime;
       return b.id.localeCompare(a.id);
     });
   },
   enabled: entityType === 'user' && !!entity?.user_email,
   });

   const canReorder = currentUser && (
   currentUser.role === 'admin' || 
   entity?.created_by === currentUser.email
   );

   const handleDragEnd = (result) => {
   if (!result.destination) return;

   const items = Array.from(reorderedBytes);
   const [reorderedItem] = items.splice(result.source.index, 1);
   items.splice(result.destination.index, 0, reorderedItem);

   setReorderedBytes(items);
   };

   const handleSaveOrder = () => {
   const byteIds = reorderedBytes.map(b => b.id);
   saveOrderMutation.mutate(byteIds);
   };

   if (resolveLoading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <Loader2 className="w-12 h-12 animate-spin text-teal-600 mx-auto mb-4" />
          <p className="text-gray-600">Loading...</p>
        </div>
      </div>
    );
  }

  if (!entity || resolveError) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center px-4">
          <div className="text-6xl mb-4">🔍</div>
          <h1 className="text-2xl font-bold text-gray-900 mb-2">Not Found</h1>
          <p className="text-gray-600 mb-6">
            {rawHandle ? `The handle "@${rawHandle}" doesn't exist.` : 'This page doesn\'t exist.'}
          </p>
          <Button onClick={() => navigate(createPageUrl('Home'))}>Back to Home</Button>
        </div>
      </div>
    );
  }

  if (entityType === 'channel') {
    return (
      <div className="min-h-screen bg-gray-50">
        <div className="relative">
          {/* CANONICAL: Use only Channel.cover_url and Channel.avatar_url */}
          <div className="h-48 md:h-64 bg-gradient-to-br from-teal-400 to-teal-600 relative overflow-hidden">
            {entity.cover_url ? (
              <img src={entity.cover_url} alt={entity.display_name} className="w-full h-full object-cover" />
            ) : resolveChannelAvatar(entity) ? (
              <img src={resolveChannelAvatar(entity)} alt={entity.display_name} className="w-full h-full object-cover blur-xl scale-110 opacity-50" />
            ) : null}

            <button
              onClick={() => navigate(-1)}
              className="absolute top-4 left-4 p-2 bg-white/90 backdrop-blur-sm rounded-lg shadow-md hover:bg-white transition-colors"
            >
              <ArrowLeft className="w-5 h-5 text-gray-700" />
            </button>

            <button
              onClick={() => {
                navigator.clipboard.writeText(publicHandleUrl(entity.handle));
                toast.success('Link copied');
              }}
              className="absolute top-4 right-4 px-3 py-2 bg-white/90 backdrop-blur-sm rounded-lg shadow-md hover:bg-white transition-colors flex items-center gap-2"
            >
              <ClipboardCopy className="w-4 h-4 text-gray-700" />
              <span className="text-sm font-medium text-gray-700">Copy Link</span>
            </button>
          </div>

          <div className="max-w-4xl mx-auto px-4 -mt-16 relative z-10">
            <div className="bg-white rounded-2xl shadow-xl p-6 border border-gray-100">
              <div className="flex items-start gap-4 mb-4">
                {/* CANONICAL: Use resolveChannelAvatar helper */}
                <div className="w-24 h-24 rounded-2xl overflow-hidden shadow-lg bg-gradient-to-br from-teal-400 to-teal-600 flex-shrink-0">
                  {resolveChannelAvatar(entity) ? (
                    <img src={resolveChannelAvatar(entity)} alt={entity.display_name} className="w-full h-full object-cover" />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center">
                      <Radio className="w-12 h-12 text-white" />
                    </div>
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <h1 className="text-2xl font-bold text-gray-900 mb-1">{entity.display_name}</h1>
                  <p className="text-gray-600 mb-2">@{entity.handle}</p>
                  {entity.description && <p className="text-gray-700 text-sm">{entity.description}</p>}
                  <div className="flex gap-2 mt-3 flex-wrap">
                    {entity.topics?.map((topic, idx) => (
                      <span key={idx} className="text-xs px-3 py-1 rounded-full bg-teal-100 text-teal-700 font-medium">
                        {topic}
                      </span>
                    ))}
                  </div>
                </div>
              </div>

              <div className="border-t pt-4 flex items-center justify-between">
                <div className="flex items-center gap-4">
                  <FollowButton handle={rawHandle} />
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      navigator.clipboard.writeText(publicHandleUrl(entity.handle));
                      toast.success('Link copied');
                    }}
                  >
                    <Share2 className="w-4 h-4 mr-1" />
                    Share
                  </Button>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="max-w-4xl mx-auto px-4 py-8">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-xl font-bold text-gray-900">Recent Posts</h2>
            {canReorder && channelBytes.length > 0 && (
              <div className="flex gap-2">
                {reorderMode ? (
                  <>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setReorderMode(false);
                        setReorderedBytes(channelBytes);
                      }}
                    >
                      <X className="w-4 h-4 mr-1" />
                      Cancel
                    </Button>
                    <Button
                      size="sm"
                      onClick={handleSaveOrder}
                      disabled={saveOrderMutation.isPending}
                      className="bg-green-600 hover:bg-green-700"
                    >
                      {saveOrderMutation.isPending ? (
                        <>
                          <Loader2 className="w-4 h-4 mr-1 animate-spin" />
                          Saving...
                        </>
                      ) : (
                        <>
                          <Save className="w-4 h-4 mr-1" />
                          Save Order
                        </>
                      )}
                    </Button>
                  </>
                ) : (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setReorderMode(true)}
                  >
                    <GripVertical className="w-4 h-4 mr-1" />
                    Reorder Posts
                  </Button>
                )}
              </div>
            )}
          </div>

          {reorderMode && (
            <div className="mb-4 p-3 bg-blue-50 border border-blue-200 rounded-lg">
              <p className="text-sm text-blue-900">
                <strong>Reorder Mode:</strong> Drag and drop posts to reorder them, then click Save Order.
              </p>
            </div>
          )}

          {currentUser?.role === 'admin' && channelBytes.length === 0 && entity && (
            <div className="mb-4 p-4 bg-yellow-50 border border-yellow-200 rounded-lg">
              <p className="text-sm font-semibold text-yellow-900 mb-2">🔍 Admin Debug: No bytes found</p>
              <div className="text-xs font-mono text-yellow-800 space-y-1">
                <div>channel_id: {entity.id}</div>
                <div>channel_handle: {entity.handle}</div>
                <div>normalized_handle: {normalizeHandle(entity.handle)}</div>
                <div className="text-yellow-600 mt-2">Check console for detailed query results</div>
              </div>
            </div>
          )}

          {channelBytes.length === 0 ? (
            <div className="text-center py-12 bg-white rounded-xl border border-gray-200">
              <p className="text-gray-600">No posts yet</p>
            </div>
          ) : reorderMode ? (
            <DragDropContext onDragEnd={handleDragEnd}>
              <Droppable droppableId="bytes">
                {(provided) => (
                  <div
                    {...provided.droppableProps}
                    ref={provided.innerRef}
                    className="space-y-4"
                  >
                    {reorderedBytes.map((byte, index) => (
                      <Draggable key={byte.id} draggableId={byte.id} index={index}>
                        {(provided, snapshot) => (
                          <div
                            ref={provided.innerRef}
                            {...provided.draggableProps}
                            id={`byte-${byte.id}`}
                            className={`transition-all duration-200 rounded-lg ${
                              snapshot.isDragging ? 'shadow-2xl scale-105 ring-2 ring-blue-400' : ''
                            }`}
                          >
                            <div className="flex items-center gap-2">
                              <div
                                {...provided.dragHandleProps}
                                className="cursor-grab active:cursor-grabbing p-2 hover:bg-gray-100 rounded-lg"
                              >
                                <GripVertical className="w-5 h-5 text-gray-400" />
                              </div>
                              <div className="flex-1">
                                <ByteCard byte={byte} currentUser={currentUser} />
                              </div>
                            </div>
                          </div>
                        )}
                      </Draggable>
                    ))}
                    {provided.placeholder}
                  </div>
                )}
              </Droppable>
            </DragDropContext>
          ) : (
            <div className="space-y-4">
              {channelBytes.map(byte => (
                <div key={byte.id} id={`byte-${byte.id}`} className="transition-all duration-300 rounded-lg">
                  <ByteCard byte={byte} currentUser={currentUser} />
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  const handleFollowersClick = () => {
    if (!currentUser) {
      setPendingModal('followers');
      setShowAuthPrompt(true);
      return;
    }
    setFollowersModalOpen(true);
  };

  const handleFollowingClick = () => {
    if (!currentUser) {
      setPendingModal('following');
      setShowAuthPrompt(true);
      return;
    }
    setFollowingModalOpen(true);
  };

  if (entityType === 'user') {
    return (
      <>
        <div className="min-h-screen bg-gray-50 pb-20">
          <div className="bg-white border-b border-gray-200">
            <div className="max-w-4xl mx-auto px-4 py-4">
              <button onClick={() => navigate(-1)} className="p-2 hover:bg-gray-100 rounded-lg transition-colors mb-4">
                <ArrowLeft className="w-5 h-5 text-gray-700" />
              </button>

              <div className="flex items-start gap-4">
                <div className="w-20 h-20 rounded-full overflow-hidden bg-gradient-to-br from-blue-400 to-blue-600 flex-shrink-0">
                  {entity.avatar_url ? (
                    <img src={entity.avatar_url} alt="" className="w-full h-full object-cover" />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center">
                      <span className="text-white text-2xl font-bold">
                        {entity.display_name?.[0]?.toUpperCase() || 'U'}
                      </span>
                    </div>
                  )}
                </div>

                <div className="flex-1 min-w-0">
                  <h1 className="text-2xl font-bold text-gray-900 mb-1">
                    {entity.display_name || 'Anonymous User'}
                  </h1>
                  <p className="text-gray-600 mb-2">@{rawHandle}</p>
                  {entity.bio && <p className="text-gray-700 text-sm">{entity.bio}</p>}

                  <div className="flex gap-2 mt-3 flex-wrap">
                    <div className="px-3 py-1 bg-gray-100 rounded-full text-sm">
                      <span className="font-semibold text-gray-900">{userBytes?.length || 0}</span> Bytes
                    </div>
                    <button
                      onClick={handleFollowersClick}
                      className="px-3 py-1 bg-gray-100 hover:bg-gray-200 rounded-full text-sm transition-colors"
                    >
                      <span className="font-semibold text-gray-900">{entity.followers_count || 0}</span> Followers
                    </button>
                    <button
                      onClick={handleFollowingClick}
                      className="px-3 py-1 bg-gray-100 hover:bg-gray-200 rounded-full text-sm transition-colors"
                    >
                      <span className="font-semibold text-gray-900">{entity.following_count || 0}</span> Following
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>



          {userBytes?.length > 0 && (
            <div className="max-w-4xl mx-auto px-4 py-6">
              <h2 className="text-lg font-semibold text-gray-900 mb-4">Recent Bytes</h2>
              <div className="bg-white rounded-xl border border-gray-200 overflow-hidden divide-y divide-gray-100">
                {userBytes.map(byte => <ByteCard key={byte.id} byte={byte} currentUser={currentUser} />)}
              </div>
            </div>
          )}

          {(!userBytes || userBytes.length === 0) && (!userChannels || userChannels.length === 0) && (
            <div className="max-w-4xl mx-auto px-4 py-12 text-center">
              <div className="w-16 h-16 rounded-full bg-gray-100 flex items-center justify-center mx-auto mb-4">
                <User className="w-8 h-8 text-gray-400" />
              </div>
              <p className="text-gray-600">This user hasn't posted any content yet.</p>
            </div>
          )}
        </div>

        <FollowersModal isOpen={followersModalOpen} onClose={() => setFollowersModalOpen(false)} userId={entity.user_email} type="followers" currentUser={currentUser} />
        <FollowersModal isOpen={followingModalOpen} onClose={() => setFollowingModalOpen(false)} userId={entity.user_email} type="following" currentUser={currentUser} />
        <AuthPrompt isOpen={showAuthPrompt} onClose={() => { setShowAuthPrompt(false); setPendingModal(null); }} action="continue" />
      </>
    );
  }

  return null;
}