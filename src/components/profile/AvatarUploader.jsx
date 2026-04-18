import React, { useState, useCallback, useRef, useEffect } from 'react';
import Cropper from 'react-easy-crop';
import { Upload, X, Loader2, Image as ImageIcon, Camera, ImagePlus, RotateCcw, Check } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Slider } from '@/components/ui/slider';
import { base44 } from '@/api/base44Client';
import { toast } from 'sonner';
import { motion, AnimatePresence } from 'framer-motion';
import { Dialog, DialogContent } from '@/components/ui/dialog';

const createImage = (url) =>
  new Promise((resolve, reject) => {
    const image = new Image();
    image.addEventListener('load', () => resolve(image));
    image.addEventListener('error', (error) => reject(error));
    image.src = url;
  });

const getCroppedImg = async (imageSrc, pixelCrop) => {
  const image = await createImage(imageSrc);
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');

  const size = 1024; // Output size
  canvas.width = size;
  canvas.height = size;

  ctx.drawImage(
    image,
    pixelCrop.x,
    pixelCrop.y,
    pixelCrop.width,
    pixelCrop.height,
    0,
    0,
    size,
    size
  );

  return new Promise((resolve) => {
    canvas.toBlob((blob) => {
      resolve(blob);
    }, 'image/jpeg', 0.95);
  });
};

const getInitials = (name) => {
  if (!name) return '?';
  const parts = name.split(' ');
  if (parts.length >= 2) {
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }
  return name[0].toUpperCase();
};

export default function AvatarUploader({ currentAvatarUrl, displayName, onAvatarChange }) {
  const [isDragging, setIsDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [cropMode, setCropMode] = useState(false);
  const [imageSrc, setImageSrc] = useState(null);
  const [crop, setCrop] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [croppedAreaPixels, setCroppedAreaPixels] = useState(null);
  const fileInputRef = useRef(null);
  const cameraInputRef = useRef(null);
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  
  // Camera states
  const [showOptionsDialog, setShowOptionsDialog] = useState(false);
  const [cameraMode, setCameraMode] = useState(false);
  const [cameraStream, setCameraStream] = useState(null);
  const [capturedPhoto, setCapturedPhoto] = useState(null);
  const [hasCamera, setHasCamera] = useState(true);
  const [uploadSuccess, setUploadSuccess] = useState(false);

  // Check for camera support on mount
  useEffect(() => {
    const checkCamera = async () => {
      try {
        const devices = await navigator.mediaDevices?.enumerateDevices();
        const videoDevices = devices?.filter(d => d.kind === 'videoinput') || [];
        setHasCamera(videoDevices.length > 0);
      } catch {
        setHasCamera(false);
      }
    };
    checkCamera();
  }, []);

  // Cleanup camera stream on unmount
  useEffect(() => {
    return () => {
      if (cameraStream) {
        cameraStream.getTracks().forEach(track => track.stop());
      }
    };
  }, [cameraStream]);

  const startCamera = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 1280 } }
      });
      setCameraStream(stream);
      setCameraMode(true);
      setShowOptionsDialog(false);
      
      // Attach stream to video element after state updates
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
      }, 100);
    } catch (error) {
      console.error('Camera error:', error);
      if (error.name === 'NotAllowedError') {
        toast.error('Camera permission denied. Please allow camera access in your browser settings.');
      } else {
        toast.error('Could not access camera. Please try uploading a photo instead.');
      }
      setHasCamera(false);
    }
  };

  const capturePhoto = () => {
    if (!videoRef.current || !canvasRef.current) return;
    
    const video = videoRef.current;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    
    // Set canvas to square (1:1 aspect ratio)
    const size = Math.min(video.videoWidth, video.videoHeight);
    canvas.width = 512;
    canvas.height = 512;
    
    // Calculate crop to center
    const sx = (video.videoWidth - size) / 2;
    const sy = (video.videoHeight - size) / 2;
    
    // Mirror the image (front camera)
    ctx.translate(canvas.width, 0);
    ctx.scale(-1, 1);
    
    ctx.drawImage(video, sx, sy, size, size, 0, 0, 512, 512);
    
    const dataUrl = canvas.toDataURL('image/jpeg', 0.9);
    setCapturedPhoto(dataUrl);
    
    // Haptic feedback
    if (window.navigator.vibrate) {
      window.navigator.vibrate(50);
    }
  };

  const retakePhoto = () => {
    setCapturedPhoto(null);
  };

  const usePhoto = () => {
    if (!capturedPhoto) return;
    
    // Stop camera stream
    if (cameraStream) {
      cameraStream.getTracks().forEach(track => track.stop());
      setCameraStream(null);
    }
    
    setImageSrc(capturedPhoto);
    setCapturedPhoto(null);
    setCameraMode(false);
    setCropMode(true);
  };

  const closeCamera = () => {
    if (cameraStream) {
      cameraStream.getTracks().forEach(track => track.stop());
      setCameraStream(null);
    }
    setCapturedPhoto(null);
    setCameraMode(false);
  };

  const handleMobileCameraCapture = (e) => {
    const file = e.target.files?.[0];
    if (file) handleFileSelect(file);
  };

  const validateFile = (file) => {
    const validTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
    const maxSize = 5 * 1024 * 1024; // 5MB

    if (!validTypes.includes(file.type)) {
      toast.error('Invalid file type. Please upload JPG, PNG, or WebP.');
      return false;
    }

    if (file.size > maxSize) {
      toast.error('File too large. Maximum size is 5MB.');
      return false;
    }

    return true;
  };

  const handleFileSelect = useCallback((file) => {
    if (!validateFile(file)) return;

    const reader = new FileReader();
    reader.onload = () => {
      setImageSrc(reader.result);
      setCropMode(true);
    };
    reader.readAsDataURL(file);
  }, []);

  const handleDrop = useCallback((e) => {
    e.preventDefault();
    setIsDragging(false);

    const file = e.dataTransfer.files[0];
    if (file) handleFileSelect(file);
  }, [handleFileSelect]);

  const handleDragOver = useCallback((e) => {
    e.preventDefault();
    setIsDragging(true);
  }, []);

  const handleDragLeave = useCallback((e) => {
    e.preventDefault();
    setIsDragging(false);
  }, []);

  const onCropComplete = useCallback((croppedArea, croppedAreaPixels) => {
    setCroppedAreaPixels(croppedAreaPixels);
  }, []);

  const handleSaveCrop = async () => {
    try {
      setUploading(true);

      // Get cropped image blob
      const croppedBlob = await getCroppedImg(imageSrc, croppedAreaPixels);
      
      // Upload to storage
      const file = new File([croppedBlob], 'avatar.jpg', { type: 'image/jpeg' });
      const response = await base44.integrations.Core.UploadFile({ file });

      // Haptic feedback
      if (window.navigator.vibrate) {
        window.navigator.vibrate([50, 50, 50]);
      }

      onAvatarChange(response.file_url);
      
      setCropMode(false);
      setImageSrc(null);
      
      // Show success animation
      setUploadSuccess(true);
      toast.success('Avatar updated!');
      setTimeout(() => setUploadSuccess(false), 2000);
    } catch (error) {
      toast.error('Failed to upload avatar. Please try again.');
      console.error('Upload error:', error);
    } finally {
      setUploading(false);
    }
  };

  const handleRemove = () => {
    onAvatarChange('');
    toast.success('Avatar removed');
  };

  // Camera capture mode
  if (cameraMode) {
    return (
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        className="fixed inset-0 bg-black z-50 flex flex-col"
      >
        {/* Hidden canvas for photo capture */}
        <canvas ref={canvasRef} className="hidden" />
        
        {/* Header */}
        <div className="flex items-center justify-between p-4 bg-black/80 safe-area-top">
          <Button
            variant="ghost"
            onClick={closeCamera}
            className="text-white hover:bg-white/10"
          >
            <X className="w-5 h-5" />
          </Button>
          <h3 className="text-white font-semibold">Take Photo</h3>
          <div className="w-10" /> {/* Spacer */}
        </div>

        {/* Camera/Preview Area */}
        <div className="flex-1 relative bg-black flex items-center justify-center overflow-hidden">
          {capturedPhoto ? (
            <motion.img
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              src={capturedPhoto}
              alt="Captured"
              className="w-full h-full object-contain"
            />
          ) : (
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className="w-full h-full object-cover"
              style={{ transform: 'scaleX(-1)' }}
            />
          )}
          
          {/* Circle overlay guide */}
          {!capturedPhoto && (
            <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
              <div className="w-64 h-64 md:w-80 md:h-80 rounded-full border-4 border-white/50" />
            </div>
          )}
        </div>

        {/* Controls */}
        <div className="p-6 bg-black/80 safe-area-bottom">
          {capturedPhoto ? (
            <div className="flex items-center justify-center gap-8">
              <Button
                onClick={retakePhoto}
                variant="outline"
                className="rounded-full h-14 px-6 bg-transparent border-white text-white hover:bg-white/10"
              >
                <RotateCcw className="w-5 h-5 mr-2" />
                Retake
              </Button>
              <Button
                onClick={usePhoto}
                className="rounded-full h-14 px-8 bg-[#2BB3BB] hover:bg-[#229A9A] text-white"
              >
                <Check className="w-5 h-5 mr-2" />
                Use Photo
              </Button>
            </div>
          ) : (
            <div className="flex items-center justify-center">
              <motion.button
                whileTap={{ scale: 0.9 }}
                onClick={capturePhoto}
                className="w-20 h-20 rounded-full bg-white flex items-center justify-center shadow-lg"
              >
                <div className="w-16 h-16 rounded-full border-4 border-gray-300" />
              </motion.button>
            </div>
          )}
        </div>
      </motion.div>
    );
  }

  if (cropMode) {
    return (
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        className="fixed inset-0 bg-black z-50 flex flex-col"
      >
        {/* Header */}
        <div className="flex items-center justify-between p-4 bg-black/50 safe-area-top">
          <Button
            variant="ghost"
            onClick={() => {
              setCropMode(false);
              setImageSrc(null);
            }}
            className="text-white"
            disabled={uploading}
          >
            Cancel
          </Button>
          <h3 className="text-white font-semibold">Adjust Photo</h3>
          <Button
            onClick={handleSaveCrop}
            disabled={uploading}
            className="bg-[#2BB3BB] hover:bg-[#229A9A] text-white"
          >
            {uploading ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              'Save'
            )}
          </Button>
        </div>

        {/* Crop Area */}
        <div className="flex-1 relative">
          <Cropper
            image={imageSrc}
            crop={crop}
            zoom={zoom}
            aspect={1}
            cropShape="round"
            showGrid={false}
            onCropChange={setCrop}
            onCropComplete={onCropComplete}
            onZoomChange={setZoom}
          />
        </div>

        {/* Zoom Control */}
        <div className="p-6 bg-black/50 safe-area-bottom">
          <div className="max-w-md mx-auto">
            <p className="text-white text-sm mb-3 text-center">Pinch or drag to zoom</p>
            <Slider
              value={[zoom]}
              onValueChange={(val) => setZoom(val[0])}
              min={1}
              max={3}
              step={0.1}
              className="w-full"
            />
          </div>
        </div>
      </motion.div>
    );
  }

  // Detect if on mobile
  const isMobile = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent);

  return (
    <div className="space-y-4">
      <label className="text-sm font-medium text-gray-700">Avatar</label>

      {/* Options Dialog */}
      <Dialog open={showOptionsDialog} onOpenChange={setShowOptionsDialog}>
        <DialogContent className="sm:max-w-sm p-0 overflow-hidden rounded-2xl">
          <div className="p-6 space-y-3">
            <h3 className="text-lg font-semibold text-center mb-4">Update Avatar</h3>
            
            {hasCamera && (
              <>
                {isMobile ? (
                  // Mobile: Use native camera input
                  <>
                    <input
                      ref={cameraInputRef}
                      type="file"
                      accept="image/*"
                      capture="user"
                      onChange={handleMobileCameraCapture}
                      className="hidden"
                    />
                    <Button
                      onClick={() => {
                        setShowOptionsDialog(false);
                        cameraInputRef.current?.click();
                      }}
                      className="w-full h-14 bg-[#2BB3BB] hover:bg-[#229A9A] text-white rounded-xl flex items-center justify-center gap-3"
                    >
                      <Camera className="w-5 h-5" />
                      Take Photo
                    </Button>
                  </>
                ) : (
                  // Desktop: Use webcam stream
                  <Button
                    onClick={startCamera}
                    className="w-full h-14 bg-[#2BB3BB] hover:bg-[#229A9A] text-white rounded-xl flex items-center justify-center gap-3"
                  >
                    <Camera className="w-5 h-5" />
                    Take Photo
                  </Button>
                )}
              </>
            )}
            
            <Button
              onClick={() => {
                setShowOptionsDialog(false);
                fileInputRef.current?.click();
              }}
              variant="outline"
              className="w-full h-14 rounded-xl flex items-center justify-center gap-3"
            >
              <ImagePlus className="w-5 h-5" />
              Choose from Library
            </Button>
            
            <Button
              onClick={() => setShowOptionsDialog(false)}
              variant="ghost"
              className="w-full h-12 text-gray-500"
            >
              Cancel
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Current Avatar Preview */}
      <div className="flex items-center gap-4">
        <motion.div 
          className="relative w-20 h-20 rounded-full bg-gray-100 overflow-hidden flex-shrink-0 border-2 border-gray-200 cursor-pointer group"
          onClick={() => setShowOptionsDialog(true)}
          whileTap={{ scale: 0.95 }}
        >
          <AnimatePresence>
            {uploadSuccess && (
              <motion.div
                initial={{ scale: 0, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0, opacity: 0 }}
                className="absolute inset-0 bg-green-500/90 flex items-center justify-center z-10"
              >
                <Check className="w-8 h-8 text-white" />
              </motion.div>
            )}
          </AnimatePresence>
          
          {currentAvatarUrl ? (
            <img src={currentAvatarUrl} alt="" className="w-full h-full object-cover" />
          ) : (
            <div className="w-full h-full bg-gradient-to-br from-[#2BB3BB] to-[#FF6B35] flex items-center justify-center text-white text-2xl font-bold">
              {getInitials(displayName)}
            </div>
          )}
          
          {/* Camera overlay on hover/tap */}
          <div className="absolute inset-0 bg-black/50 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
            <Camera className="w-6 h-6 text-white" />
          </div>
        </motion.div>

        <div className="flex gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setShowOptionsDialog(true)}
            className="border-[#2BB3BB] text-[#2BB3BB] hover:bg-[#2BB3BB]/5"
          >
            <Camera className="w-4 h-4 mr-2" />
            Change
          </Button>
          {currentAvatarUrl && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleRemove}
              className="text-red-600 border-red-200 hover:bg-red-50"
            >
              Remove
            </Button>
          )}
        </div>
      </div>

      {/* Upload Area */}
      <div
        onDrop={handleDrop}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        className={`border-2 border-dashed rounded-xl p-6 transition-colors ${
          isDragging
            ? 'border-[#2BB3BB] bg-[#2BB3BB]/5'
            : 'border-gray-200 hover:border-gray-300'
        }`}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept="image/jpeg,image/jpg,image/png,image/webp"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) handleFileSelect(file);
          }}
          className="hidden"
        />

        <div className="text-center">
          <div className="w-12 h-12 mx-auto mb-3 rounded-full bg-gray-100 flex items-center justify-center">
            <ImageIcon className="w-6 h-6 text-gray-400" />
          </div>
          <p className="text-sm text-gray-600 mb-2">
            Drag and drop your photo here
          </p>
          <p className="text-xs text-gray-500 mb-4">
            JPG, PNG, WebP • up to 5MB
          </p>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-2">
            {hasCamera && (
              <Button
                type="button"
                size="sm"
                onClick={() => {
                  if (isMobile) {
                    cameraInputRef.current?.click();
                  } else {
                    startCamera();
                  }
                }}
                className="bg-[#2BB3BB] hover:bg-[#229A9A] text-white"
              >
                <Camera className="w-4 h-4 mr-2" />
                Take Photo
              </Button>
            )}
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => fileInputRef.current?.click()}
              className="border-gray-300 text-gray-700 hover:bg-gray-50"
            >
              <Upload className="w-4 h-4 mr-2" />
              Upload
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}