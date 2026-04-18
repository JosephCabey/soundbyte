import React, { useState, useEffect, useRef } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Loader2, X, Image as ImageIcon, Upload, Sparkles, RotateCcw, Wand2, Mic, Eye } from 'lucide-react';
import { base44 } from '@/api/base44Client';
import { useMutation, useQueryClient, useQuery } from '@tanstack/react-query';
import { toast } from 'sonner';
import { motion } from 'framer-motion';
import PreviewModal from '../create/PreviewModal';

export default function EditByteDialog({ byte, open, onClose }) {
  const queryClient = useQueryClient();
  const [caption, setCaption] = useState(byte?.caption_text || '');
  const [tags, setTags] = useState(byte?.tags || []);
  const [tagInput, setTagInput] = useState('');
  const [coverUrl, setCoverUrl] = useState(byte?.cover_image_url || null);
  const [uploadingCover, setUploadingCover] = useState(false);
  const [coverMode, setCoverMode] = useState('upload');
  const [coverStyle, setCoverStyle] = useState('clean');
  const [coverMood, setCoverMood] = useState('');
  const [coverTheme, setCoverTheme] = useState('');
  const [isGeneratingCover, setIsGeneratingCover] = useState(false);
  const [coverVariations, setCoverVariations] = useState([]);
  const [selectedVariationIndex, setSelectedVariationIndex] = useState(0);
  const [isListening, setIsListening] = useState(false);
  const [showPreview, setShowPreview] = useState(false);
  const [visibility, setVisibility] = useState('public');
  
  const recognitionRef = useRef(null);

  const { data: currentUser } = useQuery({
    queryKey: ['currentUser'],
    queryFn: () => base44.auth.me(),
  });

  // Initialize speech recognition
  useEffect(() => {
    if ('webkitSpeechRecognition' in window || 'SpeechRecognition' in window) {
      const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
      recognitionRef.current = new SpeechRecognition();
      recognitionRef.current.continuous = true;
      recognitionRef.current.interimResults = true;

      recognitionRef.current.onresult = (event) => {
        let finalTranscript = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
          if (event.results[i].isFinal) {
            finalTranscript += event.results[i][0].transcript + ' ';
          }
        }
        if (finalTranscript) {
          setCoverTheme(prev => (prev ? prev + ' ' : '') + finalTranscript.trim());
        }
      };

      recognitionRef.current.onerror = (event) => {
        console.error('Speech recognition error:', event.error);
        setIsListening(false);
        if (event.error === 'not-allowed') {
          toast.error('Microphone access denied');
        }
      };

      recognitionRef.current.onend = () => {
        setIsListening(false);
      };
    }

    return () => {
      if (recognitionRef.current) {
        recognitionRef.current.stop();
      }
    };
  }, []);

  // Track original values for change detection
  const [originalValues, setOriginalValues] = useState({
    caption: '',
    tags: [],
    coverUrl: null
  });

  // Reset state when dialog opens or byte data changes
  useEffect(() => {
    if (open && byte) {
      const initCaption = byte.caption_text || '';
      const initTags = byte.tags || [];
      const initCoverUrl = byte.cover_image_url || null;
      const initVisibility = byte.visibility || 'public';
      
      setCaption(initCaption);
      setTags(initTags);
      setCoverUrl(initCoverUrl);
      setVisibility(initVisibility);
      setCoverVariations([]);
      setSelectedVariationIndex(0);
      
      // Store original values
      setOriginalValues({
        caption: initCaption,
        tags: initTags,
        coverUrl: initCoverUrl
      });
    }
  }, [open, byte?.id, byte?.cover_image_url]);

  const updateMutation = useMutation({
    mutationFn: async (updates) => {
      await base44.entities.Byte.update(byte.id, updates);
    },
    onSuccess: async (_, updates) => {
      // Refetch all queries to get updated data
      await Promise.all([
        queryClient.refetchQueries({ queryKey: ['bytes'] }),
        queryClient.refetchQueries({ queryKey: ['byte', byte.id] }),
        queryClient.refetchQueries({ queryKey: ['userBytes'] }),
        queryClient.refetchQueries({ queryKey: ['drafts'] })
      ]);
      
      if (updates.status === 'published') {
        toast.success(`Published to ${updates.visibility === 'public' ? 'Public' : 'Private'}!`);
      } else {
        toast.success('Byte updated');
      }
      onClose();
    },
  });

  const handleSave = (e) => {
    e?.preventDefault();
    e?.stopPropagation();
    
    console.log('Saving byte with cover URL:', coverUrl);
    
    updateMutation.mutate({
      caption_text: caption,
      tags: tags,
      cover_image_url: coverUrl || null,
      visibility: visibility
    });
  };

  const handlePublish = async () => {
    console.log('Publishing byte with cover URL:', coverUrl);
    
    // Confirmation for public publishing
    if (visibility === 'public' && byte.visibility !== 'public') {
      const confirmed = window.confirm('Publish publicly? Anyone can listen to this byte.');
      if (!confirmed) return;
    }
    
    updateMutation.mutate({
      caption_text: caption,
      tags: tags,
      cover_image_url: coverUrl || null,
      visibility: visibility,
      status: 'published',
      published_at: new Date().toISOString()
    });
  };

  const hasChanges = () => {
    return caption !== originalValues.caption ||
           JSON.stringify(tags) !== JSON.stringify(originalValues.tags) ||
           coverUrl !== originalValues.coverUrl;
  };

  const handleAutoSave = async () => {
    if (hasChanges()) {
      try {
        await base44.entities.Byte.update(byte.id, {
          caption_text: caption,
          tags: tags,
          cover_image_url: coverUrl || null
        });
        await queryClient.refetchQueries({ queryKey: ['bytes'] });
        await queryClient.refetchQueries({ queryKey: ['byte', byte.id] });
        await queryClient.refetchQueries({ queryKey: ['userBytes'] });
        await queryClient.refetchQueries({ queryKey: ['drafts'] });
        toast.success('Changes auto-saved');
      } catch (error) {
        console.error('Auto-save failed:', error);
      }
    }
  };

  const handleDialogClose = () => {
    if (hasChanges()) {
      handleAutoSave();
    }
    onClose();
  };

  const handleCoverUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploadingCover(true);
    try {
      const { file_url } = await base44.integrations.Core.UploadFile({ file });
      setCoverUrl(file_url);
      setCoverVariations([]);
      toast.success('Cover uploaded');
    } catch (error) {
      toast.error('Failed to upload cover');
    } finally {
      setUploadingCover(false);
    }
  };

  const generateCoverArt = async () => {
    setIsGeneratingCover(true);
    
    try {
      const styleDescriptions = {
        clean: 'minimal Apple-podcast aesthetic with soft gradients and subtle typography, centered composition',
        editorial: 'magazine-style layout with strong headline text and structured hierarchy',
        bold: 'high contrast with large typography and punchy colors',
        meme: 'playful and expressive with internet-culture friendly visuals'
      };

      const moodText = coverMood ? `, ${coverMood} mood` : '';
      const themeText = coverTheme ? ` about ${coverTheme}` : caption ? ` about ${caption.substring(0, 100)}` : '';
      
      const prompt = `Modern podcast cover art${themeText}${moodText}, ${styleDescriptions[coverStyle]}, clean and professional, high contrast for small sizes, abstract visuals, SoundByte brand aesthetic with teal and orange accents, 3000x3000px square format, no text, no logos, no copyrighted content`;

      // Generate 3 variations
      const variations = await Promise.all([
        base44.integrations.Core.GenerateImage({ prompt }),
        base44.integrations.Core.GenerateImage({ prompt }),
        base44.integrations.Core.GenerateImage({ prompt })
      ]);

      setCoverVariations(variations.map(v => v.url));
      setSelectedVariationIndex(0);
      setCoverUrl(variations[0].url);
      toast.success('Cover art generated!');
      
      // Force layout recalculation for iOS Safari
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          // Ensure body and document scrolling is enabled
          document.body.style.overflow = '';
          document.documentElement.style.overflow = '';
          
          // Trigger reflow
          const dialogContent = document.querySelector('[role="dialog"]');
          if (dialogContent) {
            dialogContent.scrollTop = dialogContent.scrollTop;
          }
        });
      });
    } catch (error) {
      console.error('Cover generation error:', error);
      toast.error('Failed to generate cover art');
    } finally {
      setIsGeneratingCover(false);
    }
  };

  const addTag = () => {
    const normalized = tagInput.toLowerCase().trim().replace(/[^a-z0-9]/g, '');
    if (normalized && !tags.includes(normalized)) {
      setTags([...tags, normalized]);
      setTagInput('');
    }
  };

  const removeTag = (tag) => {
    setTags(tags.filter(t => t !== tag));
  };

  const [isImprovingCaption, setIsImprovingCaption] = useState(false);
  const [isGeneratingTags, setIsGeneratingTags] = useState(false);

  const improveCaption = async () => {
    if (!caption.trim()) return;
    
    setIsImprovingCaption(true);
    try {
      const result = await base44.integrations.Core.InvokeLLM({
        prompt: `Improve this audio byte caption for better engagement, clarity, and discoverability. Keep it authentic and conversational. Make it compelling but don't change the core message. Return ONLY the improved caption text:\n\n${caption}`,
      });
      
      setCaption(result);
      toast.success('Caption improved!');
    } catch (error) {
      toast.error('Failed to improve caption');
    } finally {
      setIsImprovingCaption(false);
    }
  };

  const generateTags = async () => {
    if (!caption.trim()) return;
    
    setIsGeneratingTags(true);
    try {
      const result = await base44.integrations.Core.InvokeLLM({
        prompt: `Analyze this audio byte content and suggest 3-5 relevant tags/hashtags. Return ONLY a comma-separated list of lowercase tags without # symbols:\n\n${caption}`,
      });
      
      const newTags = result.split(',').map(t => t.trim().toLowerCase()).filter(t => t && !tags.includes(t));
      setTags([...tags, ...newTags]);
      toast.success('Tags generated!');
    } catch (error) {
      toast.error('Failed to generate tags');
    } finally {
      setIsGeneratingTags(false);
    }
  };

  const toggleSpeechToText = () => {
    if (!recognitionRef.current) {
      toast.error('Speech recognition not supported');
      return;
    }

    if (isListening) {
      try {
        recognitionRef.current.stop();
      } catch (e) {
        console.error(e);
      }
      setIsListening(false);
    } else {
      try {
        recognitionRef.current.start();
        setIsListening(true);
        if (window.navigator.vibrate) {
          window.navigator.vibrate(50);
        }
      } catch (e) {
        console.error('Failed to start recognition:', e);
        toast.error('Failed to start voice input');
      }
    }
  };

  // Create preview byte object
  const previewByte = byte ? {
    ...byte,
    caption_text: caption,
    tags: tags,
    cover_image_url: coverUrl,
  } : null;

  return (
    <>
      <PreviewModal
        isOpen={showPreview}
        onClose={() => setShowPreview(false)}
        draftByte={previewByte}
        currentUser={currentUser}
        onPublish={handlePublish}
        isPublishing={updateMutation.isPending}
        visibility={visibility}
        setVisibility={setVisibility}
      />
      <Dialog open={open} onOpenChange={handleDialogClose}>
      <DialogContent className="max-w-lg max-h-[90vh] flex flex-col" style={{ WebkitOverflowScrolling: 'touch' }}>
        <DialogHeader>
          <DialogTitle>Edit Byte</DialogTitle>
        </DialogHeader>

        <div className="space-y-4 py-4 overflow-y-auto flex-1" style={{ WebkitOverflowScrolling: 'touch', minHeight: 0 }}>
          {/* Script Section - For AI Voice bytes */}
          {byte?.script_text && (
            <div>
              <label className="text-sm font-medium mb-2 block">Script</label>
              <div className="p-3 bg-gray-50 rounded-lg border border-gray-200 max-h-40 overflow-y-auto">
                <p className="text-sm text-gray-700 whitespace-pre-wrap leading-relaxed">
                  {byte.script_text}
                </p>
              </div>
            </div>
          )}

          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="text-sm font-medium">Caption</label>
              <Button
                type="button"
                onClick={improveCaption}
                disabled={isImprovingCaption || !caption}
                variant="ghost"
                size="sm"
                className="text-purple-600 hover:bg-purple-50"
              >
                {isImprovingCaption ? (
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                ) : (
                  <Wand2 className="w-4 h-4 mr-2" />
                )}
                Improve
              </Button>
            </div>
            <Textarea
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              placeholder="What's this about?"
              rows={4}
            />
          </div>

          <div>
            <label className="text-sm font-medium mb-2 block">Cover Art</label>
            
            {/* Mode Toggle */}
            <div className="flex gap-2 mb-3">
              <button
                onClick={() => setCoverMode('upload')}
                className={`flex-1 flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs font-medium transition-all ${
                  coverMode === 'upload'
                    ? 'bg-[#2FB6B2] text-white shadow-sm'
                    : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                }`}
              >
                <Upload className="w-3 h-3" />
                Upload
              </button>
              <button
                onClick={() => setCoverMode('auto')}
                className={`flex-1 flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs font-medium transition-all ${
                  coverMode === 'auto'
                    ? 'bg-[#2FB6B2] text-white shadow-sm'
                    : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                }`}
              >
                <Sparkles className="w-3 h-3" />
                AI Generate
              </button>
            </div>

            {coverMode === 'upload' ? (
              /* Upload Mode */
              coverUrl && !coverVariations.length ? (
                <div className="relative w-32 h-32 rounded-lg overflow-hidden border border-gray-200">
                  <img src={coverUrl} alt="Cover" className="w-full h-full object-cover" />
                  <button
                    onClick={() => setCoverUrl(null)}
                    className="absolute top-1 right-1 p-1 bg-red-500 text-white rounded-full hover:bg-red-600"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              ) : (
                <label className="w-32 h-32 border-2 border-dashed border-gray-300 rounded-lg flex flex-col items-center justify-center gap-2 hover:border-[#2BB3BB] hover:bg-gray-50 transition-colors cursor-pointer">
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleCoverUpload}
                    className="hidden"
                    disabled={uploadingCover}
                  />
                  {uploadingCover ? (
                    <Loader2 className="w-6 h-6 text-gray-400 animate-spin" />
                  ) : (
                    <>
                      <Upload className="w-6 h-6 text-gray-400" />
                      <span className="text-xs text-gray-500">Upload</span>
                    </>
                  )}
                </label>
              )
            ) : (
              /* AI Generate Mode */
              <div className="space-y-3">
                {/* Current Cover Preview */}
                {coverUrl && (
                  <div className="relative rounded-xl overflow-hidden max-w-48">
                    <img src={coverUrl} alt="Cover" className="w-full aspect-square object-cover" />
                    <button
                      onClick={() => {
                        setCoverUrl(null);
                        setCoverVariations([]);
                      }}
                      className="absolute top-2 right-2 p-1.5 bg-black/60 hover:bg-black/80 rounded-full transition-colors"
                    >
                      <X className="w-3 h-3 text-white" />
                    </button>
                  </div>
                )}

                {/* Variations Grid */}
                {coverVariations.length > 0 && (
                  <div className="space-y-2">
                    <label className="text-xs font-semibold text-gray-700">Choose a variation:</label>
                    <div className="grid grid-cols-3 gap-2 max-w-72">
                      {coverVariations.map((url, idx) => (
                        <button
                          key={idx}
                          onClick={() => {
                            setSelectedVariationIndex(idx);
                            setCoverUrl(url);
                          }}
                          className={`relative aspect-square rounded-lg overflow-hidden transition-all ${
                            selectedVariationIndex === idx
                              ? 'ring-2 ring-[#2FB6B2] ring-offset-2'
                              : 'ring-1 ring-gray-200 hover:ring-gray-300'
                          }`}
                        >
                          <img src={url} alt={`Option ${idx + 1}`} className="w-full h-full object-cover" />
                          {selectedVariationIndex === idx && (
                            <div className="absolute inset-0 bg-[#2FB6B2]/20 flex items-center justify-center">
                              <div className="w-5 h-5 bg-[#2FB6B2] rounded-full flex items-center justify-center">
                                <svg className="w-3 h-3 text-white" fill="currentColor" viewBox="0 0 20 20">
                                  <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                                </svg>
                              </div>
                            </div>
                          )}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Style Options */}
                <div className="grid grid-cols-2 gap-2">
                  {['clean', 'editorial', 'bold', 'meme'].map(style => (
                    <button
                      key={style}
                      onClick={() => setCoverStyle(style)}
                      className={`px-3 py-2 rounded-lg text-xs font-medium transition-colors ${
                        coverStyle === style
                          ? 'bg-[#2FB6B2] text-white'
                          : 'bg-gray-100 text-gray-700 hover:bg-gray-200 border border-gray-200'
                      }`}
                    >
                      {style.charAt(0).toUpperCase() + style.slice(1)}
                    </button>
                  ))}
                </div>

                {/* Mood & Theme */}
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={coverMood}
                    onChange={(e) => setCoverMood(e.target.value)}
                    className="px-3 py-2 rounded-lg border border-gray-200 text-xs bg-white"
                  >
                    <option value="">Mood: Auto</option>
                    <option value="calm">Calm</option>
                    <option value="bold">Bold</option>
                    <option value="serious">Serious</option>
                    <option value="funny">Funny</option>
                    <option value="urgent">Urgent</option>
                  </select>

                  <div className="relative">
                    <Input
                      value={coverTheme}
                      onChange={(e) => setCoverTheme(e.target.value)}
                      placeholder="Theme..."
                      className="text-xs h-auto py-2 pr-10"
                    />
                    <button
                      type="button"
                      onClick={toggleSpeechToText}
                      className={`absolute right-2 top-1/2 -translate-y-1/2 p-1.5 rounded-full transition-all ${
                        isListening
                          ? 'bg-[#F97316] text-white'
                          : 'hover:bg-gray-100 text-gray-400'
                      }`}
                      title="Voice input"
                    >
                      <Mic className="w-3 h-3" />
                    </button>
                  </div>
                </div>

                {/* Generate Button */}
                <Button
                  onClick={generateCoverArt}
                  disabled={isGeneratingCover}
                  className="w-full bg-[#2FB6B2] hover:bg-[#229A9A]"
                  size="sm"
                >
                  {isGeneratingCover ? (
                    <>
                      <motion.div
                        animate={{ rotate: 360 }}
                        transition={{ duration: 1, repeat: Infinity, ease: "linear" }}
                        className="w-4 h-4 border-2 border-white border-t-transparent rounded-full mr-2"
                      />
                      Designing...
                    </>
                  ) : coverVariations.length > 0 ? (
                    <>
                      <RotateCcw className="w-4 h-4 mr-2" />
                      Regenerate
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-4 h-4 mr-2" />
                      Generate
                    </>
                  )}
                </Button>
              </div>
            )}
          </div>

          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="text-sm font-medium">Tags</label>
              <Button
                type="button"
                onClick={generateTags}
                disabled={isGeneratingTags || !caption}
                variant="ghost"
                size="sm"
                className="text-blue-600 hover:bg-blue-50"
              >
                {isGeneratingTags ? (
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                ) : (
                  <Sparkles className="w-4 h-4 mr-2" />
                )}
                Auto-generate
              </Button>
            </div>
            <div className="flex gap-2 mb-2">
              <Input
                value={tagInput}
                onChange={(e) => setTagInput(e.target.value)}
                onKeyPress={(e) => e.key === 'Enter' && addTag()}
                placeholder="Add tag"
              />
              <Button onClick={addTag} variant="outline" size="sm">
                Add
              </Button>
            </div>
            <div className="flex flex-wrap gap-2">
              {tags.map((tag) => (
                <Badge
                  key={tag}
                  variant="secondary"
                  className="cursor-pointer flex items-center gap-1"
                  onClick={() => removeTag(tag)}
                >
                  #{tag}
                  <X className="w-3 h-3" />
                </Badge>
              ))}
            </div>
          </div>

          {/* Visibility Section */}
          {byte?.status === 'draft' && (
            <div>
              <label className="text-sm font-medium mb-2 block">Visibility</label>
              <div className="grid grid-cols-2 gap-2 mb-2">
                <button
                  onClick={() => setVisibility('public')}
                  className={`px-4 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                    visibility === 'public'
                      ? 'bg-[#2FB6B2] text-white'
                      : 'bg-gray-100 text-gray-700 hover:bg-gray-200 border border-gray-200'
                  }`}
                >
                  🌍 Public
                </button>
                <button
                  onClick={() => setVisibility('private')}
                  className={`px-4 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                    visibility === 'private'
                      ? 'bg-[#2FB6B2] text-white'
                      : 'bg-gray-100 text-gray-700 hover:bg-gray-200 border border-gray-200'
                  }`}
                >
                  🔒 Private
                </button>
              </div>
              <p className="text-xs text-gray-500">
                {visibility === 'public' ? 'Visible to everyone' : 'Only you can see this'}
              </p>
            </div>
          )}

          <div className="sticky bottom-0 left-0 right-0 flex justify-end gap-2 pt-4 pb-2 border-t bg-white z-10" style={{ paddingBottom: 'max(0.5rem, env(safe-area-inset-bottom))' }}>
            <Button 
              variant="outline" 
              onClick={(e) => { 
                e.stopPropagation(); 
                handleDialogClose(); 
              }}
              disabled={updateMutation.isPending}
            >
              Cancel
            </Button>
            {byte?.status !== 'draft' && (
              <Button
                onClick={() => setShowPreview(true)}
                variant="outline"
                className="border-[#2FB6B2] text-[#2FB6B2] hover:bg-[#2FB6B2]/10"
              >
                <Eye className="w-4 h-4 mr-2" />
                Preview
              </Button>
            )}
            <Button
              onClick={handleSave}
              disabled={updateMutation.isPending || byte?.status === 'draft'}
              className="bg-[#2BB3BB] hover:bg-[#229A9A]"
            >
              {updateMutation.isPending ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  Saving...
                </>
              ) : (
                'Save Changes'
              )}
            </Button>
            {byte?.status === 'draft' && (
              <Button
                onClick={handlePublish}
                disabled={updateMutation.isPending}
                className="bg-gradient-to-r from-[#F97316] to-[#E85A28] hover:from-[#E85A28] hover:to-[#D84A20] text-white"
              >
                {updateMutation.isPending ? (
                  <>
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    Publishing...
                  </>
                ) : (
                  'Publish'
                )}
              </Button>
            )}
          </div>
        </div>
      </DialogContent>
      </Dialog>
    </>
  );
}