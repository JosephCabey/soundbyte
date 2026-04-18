import React, { useState, useCallback } from 'react';
import { base44 } from '@/api/base44Client';
import { useQuery } from '@tanstack/react-query';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { motion, AnimatePresence } from 'framer-motion';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Slider } from '@/components/ui/slider';
import { Badge } from '@/components/ui/badge';
// Removed: react-easy-crop (build dependency issue)
import { Upload, Sparkles, Image as ImageIcon, History, Loader2, RotateCw, ZoomIn, Check, X, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { getAvatarUrlSync, getAvatarHistory } from './getAvatarUrl';

const STYLE_PRESETS = [
  { label: 'Minimal', value: 'minimal clean simple' },
  { label: 'Glass', value: 'glass morphism translucent' },
  { label: 'Cartoon', value: 'cartoon playful illustrated' },
  { label: 'Realistic', value: 'realistic photographic detailed' },
  { label: 'Futuristic', value: 'futuristic sci-fi neon' },
  { label: 'Sports', value: 'sports athletic dynamic' },
  { label: 'News', value: 'professional news broadcast' },
  { label: 'Music', value: 'music artistic vibrant' },
];

const BG_OPTIONS = [
  { label: 'Transparent', value: 'transparent' },
  { label: 'Solid', value: 'solid' },
  { label: 'Gradient', value: 'gradient' },
];

export default function AvatarStudio({ isOpen, onClose, entity, entityType, onAvatarUpdated }) {
  const [activeTab, setActiveTab] = useState('upload');
  const [uploading, setUploading] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [saving, setSaving] = useState(false);

  // Image Type selector
  const [imageType, setImageType] = useState('avatar');

  // Upload/Edit state
  const [uploadedImage, setUploadedImage] = useState(null);
  const [crop, setCrop] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [rotation, setRotation] = useState(0);
  const [croppedAreaPixels, setCroppedAreaPixels] = useState(null);
  const [hasEdits, setHasEdits] = useState(false);

  // AI Generate state
  const [aiPrompt, setAiPrompt] = useState('');
  const [selectedStyle, setSelectedStyle] = useState('');
  const [selectedBg, setSelectedBg] = useState(BG_OPTIONS[0].value);
  const [generatedImages, setGeneratedImages] = useState([]);
  const [selectedGenerated, setSelectedGenerated] = useState(null);
  const [debugInfo, setDebugInfo] = useState(null);

  const { data: user } = useQuery({
    queryKey: ['currentUser'],
    queryFn: () => base44.auth.me(),
    retry: false,
  });

  // Library state
  const [avatarHistory, setAvatarHistory] = useState([]);

  const currentImageUrl = getAvatarUrlSync(entityType, entity);

  // Image type configurations
  const IMAGE_TYPES = [
    { value: 'avatar', label: 'Avatar', aspect: 1, desc: 'Square profile/channel avatar (1:1)' },
    { value: 'channel_cover', label: 'Channel Cover', aspect: 16/9, desc: 'Wide banner for channel pages (16:9)' },
    { value: 'byte_cover', label: 'Byte Cover', aspect: 1, desc: 'Episode artwork (1:1)' },
    { value: 'profile_image', label: 'Profile Image', aspect: 1, desc: 'User profile photo (1:1)' },
    { value: 'custom', label: 'Custom', aspect: 1, desc: 'General purpose image' },
  ];

  const currentImageConfig = IMAGE_TYPES.find(t => t.value === imageType) || IMAGE_TYPES[0];

  // Auto-populate AI prompt based on image type
  React.useEffect(() => {
    if (activeTab === 'ai' && !aiPrompt) {
      let defaultPrompt = '';
      const name = entity.display_name || entity.username || 'Content';
      const topics = entity.topics?.join(', ') || 'general';

      if (imageType === 'avatar') {
        defaultPrompt = entityType === 'channel' 
          ? `${name} – ${topics} channel avatar`
          : `${name} – profile avatar`;
      } else if (imageType === 'channel_cover') {
        defaultPrompt = `${name} – wide banner cover art for ${topics} channel`;
      } else if (imageType === 'byte_cover') {
        defaultPrompt = `${name} – episode cover artwork`;
      } else if (imageType === 'profile_image') {
        defaultPrompt = `${name} – profile image`;
      } else {
        defaultPrompt = `${name} – creative image`;
      }
      setAiPrompt(defaultPrompt);
    }
  }, [activeTab, imageType, entityType, entity]);

  const onCropComplete = useCallback((croppedArea, croppedAreaPixels) => {
    setCroppedAreaPixels(croppedAreaPixels);
    setHasEdits(true);
  }, []);

  const handleFileSelect = async (file) => {
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      toast.error('Please select an image file');
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      toast.error('Image must be smaller than 5MB');
      return;
    }

    const reader = new FileReader();
    reader.onload = (e) => {
      setUploadedImage(e.target.result);
      setActiveTab('edit');
      setCrop({ x: 0, y: 0 });
      setZoom(1);
      setRotation(0);
      setHasEdits(false);
    };
    reader.readAsDataURL(file);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    const file = e.dataTransfer.files?.[0];
    if (file) handleFileSelect(file);
  };

  const handleReset = () => {
    setCrop({ x: 0, y: 0 });
    setZoom(1);
    setRotation(0);
    setHasEdits(false);
  };

  const createImage = (url) =>
    new Promise((resolve, reject) => {
      const image = new Image();
      image.addEventListener('load', () => resolve(image));
      image.addEventListener('error', (error) => reject(error));
      image.setAttribute('crossOrigin', 'anonymous');
      image.src = url;
    });

  /**
   * High-quality image cropping with rotation support
   * @param {string} imageSrc - Source image URL
   * @param {Object} pixelCrop - Crop area in pixels
   * @param {number} rotation - Rotation in degrees
   * @param {number} targetSize - Output size (512 for main, 128 for thumb)
   * @returns {Promise<Blob>} High-quality cropped image
   */
  const getCroppedImg = async (imageSrc, pixelCrop, rotation = 0, targetSize = 512) => {
    const image = await createImage(imageSrc);
    
    // Check for small images
    if (image.width < 256 || image.height < 256) {
      console.warn('⚠️ Image is smaller than recommended (256px min)');
    }

    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d', { alpha: true });

    // Calculate safe area for rotation
    const maxSize = Math.max(image.width, image.height);
    const safeArea = 2 * ((maxSize / 2) * Math.sqrt(2));

    // Set canvas to safe area
    canvas.width = safeArea;
    canvas.height = safeArea;

    // Apply rotation
    ctx.translate(safeArea / 2, safeArea / 2);
    ctx.rotate((rotation * Math.PI) / 180);
    ctx.translate(-safeArea / 2, -safeArea / 2);

    // Draw image
    ctx.drawImage(
      image,
      safeArea / 2 - image.width * 0.5,
      safeArea / 2 - image.height * 0.5
    );

    const data = ctx.getImageData(0, 0, safeArea, safeArea);

    // Now crop to the specified area at target size
    canvas.width = targetSize;
    canvas.height = targetSize;

    // Enable high-quality image smoothing
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    // Calculate scaling
    const scaleX = targetSize / pixelCrop.width;
    const scaleY = targetSize / pixelCrop.height;

    // Draw the cropped area scaled to target size
    ctx.putImageData(
      data,
      Math.round((0 - safeArea / 2 + image.width * 0.5 - pixelCrop.x) * scaleX),
      Math.round((0 - safeArea / 2 + image.height * 0.5 - pixelCrop.y) * scaleY)
    );

    return new Promise((resolve) => {
      canvas.toBlob(
        (blob) => {
          resolve(blob);
        },
        'image/png',
        1.0 // Maximum quality
      );
    });
  };

  /**
   * Generate thumbnail from cropped image
   * @param {Blob} mainBlob - Full-size cropped image
   * @returns {Promise<Blob>} 128x128 thumbnail
   */
  const generateThumbnail = async (mainBlob) => {
    const image = await createImage(URL.createObjectURL(mainBlob));
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d', { alpha: true });

    canvas.width = 128;
    canvas.height = 128;

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    ctx.drawImage(image, 0, 0, 128, 128);

    return new Promise((resolve) => {
      canvas.toBlob(
        (blob) => {
          resolve(blob);
        },
        'image/png',
        0.9
      );
    });
  };

  const handleSaveAvatar = async () => {
    setSaving(true);
    try {
      let editedImageUrl;
      let thumbUrl;
      let originalImageUrl;
      const sourceType = selectedGenerated ? 'ai' : 'upload';

      if (selectedGenerated) {
        // AI generated - use as-is
        editedImageUrl = selectedGenerated;
        thumbUrl = selectedGenerated;
        originalImageUrl = selectedGenerated;
      } else if (uploadedImage && croppedAreaPixels) {
        // Generate 512x512 main avatar
        const mainBlob = await getCroppedImg(uploadedImage, croppedAreaPixels, rotation, 512);
        
        // Check if original image is too small
        const tempImg = await createImage(uploadedImage);
        if (tempImg.width < 512 || tempImg.height < 512) {
          toast.warning('Image is smaller than 512px - quality may be reduced');
        }

        // Generate 128x128 thumbnail
        const thumbBlob = await generateThumbnail(mainBlob);

        // Upload both
        const mainFile = new File([mainBlob], 'avatar.png', { type: 'image/png' });
        const thumbFile = new File([thumbBlob], 'avatar-thumb.png', { type: 'image/png' });

        const [mainResponse, thumbResponse] = await Promise.all([
          base44.integrations.Core.UploadFile({ file: mainFile }),
          base44.integrations.Core.UploadFile({ file: thumbFile }),
        ]);

        editedImageUrl = mainResponse.file_url;
        thumbUrl = thumbResponse.file_url;
        originalImageUrl = uploadedImage.startsWith('data:') ? editedImageUrl : uploadedImage;
      } else {
        toast.error('No image to save');
        return;
      }

      const ownerId = entityType === 'channel' ? entity.id : entity.user_email;

      // Deactivate old avatars
      const oldAssets = await base44.entities.AvatarAsset.filter({
        owner_type: entityType,
        owner_id: ownerId,
      });
      await Promise.all(
        oldAssets.map(asset => 
          base44.entities.AvatarAsset.update(asset.id, { is_active: false })
        )
      );

      // Create new AvatarAsset with image type metadata
      const avatarAsset = await base44.entities.AvatarAsset.create({
        owner_type: entityType,
        owner_id: ownerId,
        source_type: sourceType,
        original_image_url: originalImageUrl,
        edited_image_url: editedImageUrl,
        thumb_url: thumbUrl,
        prompt_text: sourceType === 'ai' ? aiPrompt : null,
        prompt_style: sourceType === 'ai' ? selectedStyle : null,
        background_mode: sourceType === 'ai' ? selectedBg : null,
        is_active: true,
        // Store image type for future reference
        metadata: {
          image_type: imageType,
          aspect_ratio: currentImageConfig.aspect,
        }
      });

      // Update entity based on image type
      if (imageType === 'avatar' || imageType === 'profile_image') {
        // Update avatar/profile image
        if (entityType === 'channel') {
          await base44.entities.AiChannel.update(entity.id, {
            avatar_asset_id: avatarAsset.id,
            avatar_url: editedImageUrl,
            avatar_source: sourceType === 'ai' ? 'generated' : 'uploaded',
            avatar_updated_at: new Date().toISOString(),
            avatar_version: (entity.avatar_version || 1) + 1,
          });
        } else {
          await base44.entities.UserProfile.update(entity.id, {
            avatar_asset_id: avatarAsset.id,
            avatar_url: editedImageUrl,
          });
        }
      } else if (imageType === 'channel_cover' && entityType === 'channel') {
        // Update channel cover image
        await base44.entities.AiChannel.update(entity.id, {
          cover_url: editedImageUrl,
        });
      }
      // For byte_cover and custom types, asset is saved but not auto-applied to entity

      toast.success(`${currentImageConfig.label} updated successfully`);
      onAvatarUpdated?.();
      onClose();
    } catch (error) {
      console.error('Save error:', error);
      toast.error(`Failed to save ${currentImageConfig.label.toLowerCase()}`);
    } finally {
      setSaving(false);
    }
  };

  const handleGenerateAI = async () => {
    setGenerating(true);
    setGeneratedImages([]); // Clear previous results
    setSelectedGenerated(null);
    
    try {
      const ownerId = entityType === 'channel' ? entity.id : entity.user_email;
      
      const payload = {
        ownerType: entityType,
        ownerId: ownerId,
        promptText: aiPrompt.trim(),
        stylePreset: selectedStyle,
        backgroundMode: selectedBg,
      };
      
      console.log('🎨 Generating images with:', payload);
      toast.loading(`Generating ${currentImageConfig.label.toLowerCase()}s...`, { id: 'avatar-gen' });
      
      const response = await base44.functions.invoke('generateAvatarImages', payload);

      console.log('✅ Full response:', response);
      console.log('✅ Response data:', response.data);
      console.log('✅ Response status:', response.status);

      if (response.status !== 200) {
        const errorMsg = response.data?.error || `Server error: ${response.status}`;
        toast.error(errorMsg, { id: 'avatar-gen' });
        return;
      }

      if (response.data.error) {
        const errorMsg = response.data.error;
        const debugInfo = response.data.requestId ? ` (ID: ${response.data.requestId})` : '';
        toast.error(`${errorMsg}${debugInfo}`, { id: 'avatar-gen', duration: 5000 });
        setDebugInfo({ error: errorMsg, requestId: response.data.requestId });
        return;
      }

      if (!response.data.images || response.data.images.length === 0) {
        toast.error(`No ${currentImageConfig.label.toLowerCase()}s generated. Please try again.`, { id: 'avatar-gen' });
        setDebugInfo({ error: 'No images returned', ...response.data.debug });
        return;
      }

      setGeneratedImages(response.data.images);
      setSelectedGenerated(response.data.images[0]);
      setHasEdits(false);
      setDebugInfo(response.data.debug);
      toast.success(`Generated ${response.data.images.length} variations`, { id: 'avatar-gen' });
    } catch (error) {
      console.error('❌ Generation error:', error);
      console.error('❌ Error response:', error.response);
      console.error('❌ Error data:', error.response?.data);
      const errorMessage = error.response?.data?.error || error.message || `Failed to generate ${currentImageConfig.label.toLowerCase()}s. Please try again.`;
      toast.error(errorMessage, { id: 'avatar-gen' });
    } finally {
      setGenerating(false);
    }
    };

  const previewUrl = selectedGenerated || (uploadedImage || currentImageUrl);

  const handleClose = () => {
    if (hasEdits || selectedGenerated) {
      if (confirm('You have unsaved changes. Discard them?')) {
        onClose();
      }
    } else {
      onClose();
    }
  };

  // Keyboard support
  React.useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        handleClose();
      }
      if (e.key === 'Enter' && activeTab === 'ai' && !generating) {
        handleGenerateAI();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [hasEdits, selectedGenerated, activeTab, generating, aiPrompt]);

  return (
    <Dialog open={isOpen} onOpenChange={handleClose}>
      <DialogContent className="max-w-4xl max-h-[90vh] p-0 bg-white/95 backdrop-blur-xl border border-gray-200/50 shadow-2xl flex flex-col">
        <motion.div 
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.95 }}
          transition={{ duration: 0.2 }}
          className="flex flex-col h-full max-h-[90vh]"
        >
          {/* Header */}
          <div className="px-6 py-4 border-b border-gray-200/50 bg-gradient-to-r from-gray-50/50 to-white/50">
            <h2 className="text-xl font-bold text-gray-900 tracking-tight">Image Studio</h2>
            <p className="text-sm text-gray-600 mt-0.5">
              {entityType === 'channel' ? entity.display_name : entity.display_name || entity.full_name}
            </p>
          </div>

          {/* Body */}
          <div className="flex-1 overflow-y-auto overflow-x-hidden">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 p-6">
              {/* Left: Preview */}
              <div className="space-y-4">
                <motion.div 
                  layout
                  style={{ aspectRatio: currentImageConfig.aspect }}
                  className="relative w-full max-w-md mx-auto bg-gradient-to-br from-gray-100 to-gray-50 rounded-2xl overflow-hidden shadow-lg ring-1 ring-gray-200/50"
                >
                  <motion.img
                    key={previewUrl}
                    initial={{ opacity: 0, scale: 0.95 }}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={{ duration: 0.3 }}
                    src={previewUrl}
                    alt="Preview"
                    className="w-full h-full object-cover"
                  />
                  {((imageType === 'avatar' && entity.avatar_url === previewUrl) ||
                    (imageType === 'channel_cover' && entity.cover_url === previewUrl)) && (
                    <Badge className="absolute top-3 right-3 bg-green-500 shadow-md">
                      Active {currentImageConfig.label}
                    </Badge>
                  )}
                </motion.div>
                <div className="text-center space-y-1">
                  <div className="text-sm font-semibold text-gray-700">{currentImageConfig.label}</div>
                  <div className="text-xs text-gray-500">{currentImageConfig.desc}</div>
                </div>
              </div>

              {/* Right: Tabs */}
              <div className="space-y-4">
                {/* Image Type Selector */}
                <div className="bg-gradient-to-r from-purple-50 to-pink-50 rounded-xl p-4 border border-purple-200/50">
                  <label className="text-sm font-semibold text-gray-700 mb-2 block">Image Type</label>
                  <div className="flex flex-wrap gap-2">
                    {IMAGE_TYPES.map((type) => (
                      <motion.button
                        key={type.value}
                        whileHover={{ scale: 1.05 }}
                        whileTap={{ scale: 0.95 }}
                        onClick={() => setImageType(type.value)}
                        className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-all ${
                          imageType === type.value
                            ? 'bg-purple-600 text-white shadow-md'
                            : 'bg-white text-gray-700 hover:bg-gray-100'
                        }`}
                      >
                        {type.label}
                      </motion.button>
                    ))}
                  </div>
                </div>

                <Tabs value={activeTab} onValueChange={setActiveTab}>
                  <TabsList className="grid w-full grid-cols-4 bg-gray-100/80 backdrop-blur-sm p-1 rounded-xl">
                    <TabsTrigger value="upload">
                      <Upload className="w-4 h-4 mr-1" />
                      Upload
                    </TabsTrigger>
                    <TabsTrigger value="edit">
                      <ImageIcon className="w-4 h-4 mr-1" />
                      Edit
                    </TabsTrigger>
                    <TabsTrigger value="ai">
                      <Sparkles className="w-4 h-4 mr-1" />
                      AI
                    </TabsTrigger>
                    <TabsTrigger value="library">
                      <History className="w-4 h-4 mr-1" />
                      Library
                    </TabsTrigger>
                  </TabsList>

                  {/* Upload Tab */}
                  <TabsContent value="upload" className="space-y-4">
                    <motion.div
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.2 }}
                      onDrop={handleDrop}
                      onDragOver={(e) => e.preventDefault()}
                      className="border-2 border-dashed border-gray-300 rounded-2xl p-12 text-center hover:border-teal-500 hover:bg-teal-50/30 transition-all cursor-pointer group"
                      onClick={() => document.getElementById('avatar-upload').click()}
                    >
                      <Upload className="w-12 h-12 text-gray-400 group-hover:text-teal-500 mx-auto mb-4 transition-colors" />
                      <p className="text-sm text-gray-600 mb-2 font-medium">Drag & drop or click to upload</p>
                      <p className="text-xs text-gray-400">
                        JPG, PNG, WebP • Max 5MB • {currentImageConfig.aspect === 1 ? '512x512+' : '1920x1080+'} recommended
                      </p>
                      <input
                        id="avatar-upload"
                        type="file"
                        accept="image/*"
                        onChange={(e) => handleFileSelect(e.target.files?.[0])}
                        className="hidden"
                      />
                    </motion.div>
                  </TabsContent>

                  {/* Edit Tab */}
                  <TabsContent value="edit" className="space-y-4">
                    {uploadedImage ? (
                      <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        className="space-y-4"
                      >
                        <div className="relative h-64 bg-gray-100 rounded-2xl overflow-hidden ring-1 ring-gray-200/50 shadow-inner flex items-center justify-center">
                          <img 
                            src={uploadedImage} 
                            alt="Preview" 
                            className="w-full h-full object-cover" 
                          />
                        </div>

                        <div className="space-y-4 bg-gray-50/50 rounded-xl p-4">
                          <div>
                            <label className="text-sm font-semibold flex items-center gap-2 mb-3 text-gray-700">
                              <ZoomIn className="w-4 h-4" />
                              Zoom
                            </label>
                            <Slider
                              value={[zoom]}
                              onValueChange={(v) => { setZoom(v[0]); setHasEdits(true); }}
                              min={1}
                              max={3}
                              step={0.1}
                              className="w-full"
                            />
                          </div>

                          <div>
                            <label className="text-sm font-semibold flex items-center gap-2 mb-3 text-gray-700">
                              <RotateCw className="w-4 h-4" />
                              Rotate
                            </label>
                            <div className="flex gap-2">
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => { setRotation(r => r - 90); setHasEdits(true); }}
                                className="hover:bg-gray-100"
                              >
                                -90°
                              </Button>
                              <Slider
                                value={[rotation]}
                                onValueChange={(v) => { setRotation(v[0]); setHasEdits(true); }}
                                min={-180}
                                max={180}
                                step={1}
                                className="flex-1"
                              />
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => { setRotation(r => r + 90); setHasEdits(true); }}
                                className="hover:bg-gray-100"
                              >
                                +90°
                              </Button>
                            </div>
                          </div>

                          <Button
                            variant="outline"
                            onClick={handleReset}
                            className="w-full hover:bg-gray-100 font-medium"
                          >
                            Reset All
                          </Button>
                        </div>
                      </motion.div>
                    ) : (
                      <motion.div 
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        className="text-center py-12 text-gray-500"
                      >
                        <ImageIcon className="w-12 h-12 text-gray-300 mx-auto mb-3" />
                        <p className="font-medium">Upload an image first</p>
                      </motion.div>
                    )}
                  </TabsContent>

                  {/* AI Generate Tab */}
                  <TabsContent value="ai" className="space-y-4">
                    <motion.div
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      className="space-y-4"
                    >
                      <Textarea
                        placeholder={`Describe your ${currentImageConfig.label.toLowerCase()} (leave empty for smart defaults)`}
                        value={aiPrompt}
                        onChange={(e) => setAiPrompt(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && (e.metaKey || e.ctrlKey) && !generating) {
                            handleGenerateAI();
                          }
                        }}
                        rows={3}
                        className="resize-none rounded-xl border-gray-200 focus:ring-2 focus:ring-teal-500/20"
                      />

                      <div>
                        <label className="text-sm font-semibold mb-2 block text-gray-700">Style</label>
                        <div className="flex flex-wrap gap-2">
                          {STYLE_PRESETS.map((style) => (
                            <motion.button
                              key={style.value}
                              whileHover={{ scale: 1.05 }}
                              whileTap={{ scale: 0.95 }}
                              onClick={() => setSelectedStyle(style.value)}
                              className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-all ${
                                selectedStyle === style.value
                                  ? 'bg-teal-600 text-white shadow-md'
                                  : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                              }`}
                            >
                              {style.label}
                            </motion.button>
                          ))}
                        </div>
                      </div>

                      <div>
                        <label className="text-sm font-semibold mb-2 block text-gray-700">Background</label>
                        <div className="flex flex-wrap gap-2">
                          {BG_OPTIONS.map((bg) => (
                            <motion.button
                              key={bg.value}
                              whileHover={{ scale: 1.05 }}
                              whileTap={{ scale: 0.95 }}
                              onClick={() => setSelectedBg(bg.value)}
                              className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-all ${
                                selectedBg === bg.value
                                  ? 'bg-teal-600 text-white shadow-md'
                                  : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                              }`}
                            >
                              {bg.label}
                            </motion.button>
                          ))}
                        </div>
                      </div>

                      <Button
                        onClick={handleGenerateAI}
                        disabled={generating}
                        className="w-full bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-700 hover:to-pink-700 shadow-lg hover:shadow-xl transition-all font-semibold text-base h-12"
                      >
                        {generating ? (
                          <>
                            <Loader2 className="w-5 h-5 mr-2 animate-spin" />
                            Generating 4 variations...
                          </>
                        ) : (
                          <>
                              <Sparkles className="w-5 h-5 mr-2" />
                              Create Image
                            </>
                        )}
                      </Button>

                      {generating && (
                        <div className="grid grid-cols-2 gap-3">
                          {[...Array(4)].map((_, idx) => (
                            <div
                              key={idx}
                              className="aspect-square rounded-xl bg-gradient-to-br from-gray-100 to-gray-200 animate-pulse"
                            />
                          ))}
                        </div>
                      )}

                      {!generating && generatedImages.length > 0 && (
                        <motion.div
                          initial={{ opacity: 0 }}
                          animate={{ opacity: 1 }}
                          className="space-y-2"
                        >
                          <p className="text-xs font-semibold text-gray-700">
                            Select your favorite:
                          </p>
                          <div className="grid grid-cols-2 gap-2">
                            {generatedImages.map((url, idx) => (
                              <motion.button
                                key={idx}
                                initial={{ opacity: 0, scale: 0.9 }}
                                animate={{ opacity: 1, scale: 1 }}
                                transition={{ delay: idx * 0.1 }}
                                whileHover={{ scale: 1.05, y: -4 }}
                                whileTap={{ scale: 0.95 }}
                                onClick={() => setSelectedGenerated(url)}
                                className={`relative aspect-square rounded-xl overflow-hidden border-2 transition-all shadow-md ${
                                  selectedGenerated === url
                                    ? 'border-teal-600 ring-2 ring-teal-200 shadow-xl'
                                    : 'border-gray-200 hover:border-teal-300 hover:shadow-lg'
                                }`}
                              >
                                <img src={url} alt={`Variation ${idx + 1}`} className="w-full h-full object-cover object-center" style={{ objectFit: 'cover' }} />
                                {selectedGenerated === url && (
                                  <motion.div
                                    initial={{ opacity: 0 }}
                                    animate={{ opacity: 1 }}
                                    className="absolute inset-0 bg-teal-600/20 flex items-center justify-center backdrop-blur-[1px]"
                                  >
                                    <Check className="w-10 h-10 text-white drop-shadow-lg" />
                                  </motion.div>
                                )}
                              </motion.button>
                            ))}
                          </div>

                          {user?.role === 'admin' && debugInfo && (
                            <details className="mt-4 text-xs">
                              <summary className="cursor-pointer text-gray-500 hover:text-gray-700 font-medium">
                                🔍 Debug Info (Admin only)
                              </summary>
                              <div className="mt-2 p-3 bg-gray-50 rounded-lg font-mono text-xs space-y-1">
                                {debugInfo.error && (
                                  <div className="text-red-600">Error: {debugInfo.error}</div>
                                )}
                                {debugInfo.requestId && (
                                  <div>Request ID: {debugInfo.requestId}</div>
                                )}
                                {debugInfo.provider && (
                                  <div>Provider: {debugInfo.provider}</div>
                                )}
                                {debugInfo.model && (
                                  <div>Model: {debugInfo.model}</div>
                                )}
                                {debugInfo.durationMs && (
                                  <div>Duration: {debugInfo.durationMs}ms</div>
                                )}
                              </div>
                            </details>
                          )}
                        </motion.div>
                      )}
                    </motion.div>
                  </TabsContent>

                  {/* Library Tab */}
                  <TabsContent value="library" className="space-y-4">
                    <motion.div
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      className="text-center py-12 text-gray-500"
                    >
                      <History className="w-12 h-12 text-gray-300 mx-auto mb-3" />
                      <p className="font-medium">Image history coming soon</p>
                      <p className="text-xs text-gray-400 mt-2">View and restore previous images</p>
                    </motion.div>
                  </TabsContent>
                </Tabs>
              </div>
            </div>
          </div>

          {/* Footer */}
          <div className="flex-shrink-0 px-6 py-5 border-t border-gray-200/50 bg-gradient-to-r from-gray-50/50 to-white/50 flex justify-between items-center gap-4">
            <div className="flex-1 text-sm">
              {hasEdits && (
                <motion.span
                  initial={{ opacity: 0, x: -10 }}
                  animate={{ opacity: 1, x: 0 }}
                  className="flex items-center gap-2 text-orange-600 font-medium text-xs"
                >
                  <span className="w-1.5 h-1.5 bg-orange-600 rounded-full animate-pulse" />
                  Unsaved
                </motion.span>
              )}
            </div>
            <div className="flex gap-2">
              <Button 
                variant="outline" 
                onClick={handleClose}
                className="hover:bg-gray-100 font-medium px-4"
              >
                Cancel
              </Button>
              <Button
                onClick={handleSaveAvatar}
                disabled={saving || (!uploadedImage && !selectedGenerated) || (!hasEdits && !selectedGenerated)}
                className="bg-teal-600 hover:bg-teal-700 shadow-lg hover:shadow-xl transition-all font-semibold px-8 h-11"
              >
                {saving ? (
                  <>
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    Saving...
                  </>
                ) : (
                  <>
                    <Check className="w-5 h-5 mr-2" />
                    Save {currentImageConfig.label}
                  </>
                )}
              </Button>
            </div>
          </div>
        </motion.div>
      </DialogContent>
    </Dialog>
  );
}