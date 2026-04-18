import React, { createContext, useContext, useState, useRef, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Home, Search, User, Mic, LogIn, Bell, MoreVertical, Plus, FileText, Music, X, Sparkles, ArrowRight } from 'lucide-react';
import { createPageUrl } from './utils';
import { base44 } from '@/api/base44Client';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { motion, AnimatePresence } from 'framer-motion';
import { Button } from '@/components/ui/button';
import { toast } from 'sonner';
import OnboardingTour from './components/onboarding/OnboardingTour';
import GlobalAudioPlayer from './components/audio/GlobalAudioPlayer';
import AuthPrompt from './components/auth/AuthPrompt';
import ProfileSetup from './components/auth/ProfileSetup';
import CreateAudioModal from './components/create/CreateAudioModal';
import ImpersonationBanner from './components/admin/ImpersonationBanner';
import SettingsMenu from './components/layout/SettingsMenu';
import NotificationsModal from './components/notifications/NotificationsModal';
import CategorySelectionModal from './components/onboarding/CategorySelectionModal';

  // Audio Player Context for global playback control
  export const AudioPlayerContext = createContext(null);

  export const useAudioPlayer = () => {
    const context = useContext(AudioPlayerContext);
    if (!context) {
      throw new Error('useAudioPlayer must be used within Layout');
    }
    return context;
  };

export default function Layout({ children, currentPageName }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [currentPlayingId, setCurrentPlayingId] = useState(null);
  const [currentAudioUrl, setCurrentAudioUrl] = useState(null);
  const [isPlayingState, setIsPlayingState] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(1);
  const [showAuthPrompt, setShowAuthPrompt] = useState(false);
  const [authAction, setAuthAction] = useState('continue');
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [previewMode, setPreviewMode] = useState(null);
  const [showDemoWelcome, setShowDemoWelcome] = useState(false);
  const [showSettingsMenu, setShowSettingsMenu] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);
  const [showCategoryModal, setShowCategoryModal] = useState(false);
  const [currentQueue, setCurrentQueue] = useState([]);
  const audioRef = useRef(new Audio());
  
  // Check for preview/impersonation/demo mode
  useEffect(() => {
    // Check URL for demo parameter
    const urlParams = new URLSearchParams(window.location.search);
    const demoParam = urlParams.get('demo');
    
    if (demoParam === '1' || demoParam === 'true') {
      // Auto-start demo mode from URL
      const source = urlParams.get('src') || urlParams.get('utm_source') || 'direct';
      
      localStorage.removeItem('preview_mode');
      localStorage.setItem('demo_mode', JSON.stringify({
        active: true,
        started_at: new Date().toISOString(),
        source: source,
      }));
      
      setPreviewMode({ mode: 'demo', source });
      console.log('🎭 Demo Mode auto-started from URL, source:', source);
      
      // Show demo welcome after short delay
      setTimeout(() => {
        setShowDemoWelcome(true);
      }, 1500);
      
      // Clean URL (optional - remove demo param)
      window.history.replaceState({}, '', window.location.pathname);
      return;
    }
    
    const mode = localStorage.getItem('preview_mode');
    const demoMode = localStorage.getItem('demo_mode');
    
    if (demoMode) {
      try {
        const parsedDemo = JSON.parse(demoMode);
        if (parsedDemo.active) {
          setPreviewMode({ mode: 'demo', ...parsedDemo });
          console.log('🎭 Demo Mode active');
        }
      } catch (e) {
        console.error('Failed to parse demo mode:', e);
      }
    } else if (mode) {
      try {
        const parsedMode = JSON.parse(mode);
        setPreviewMode(parsedMode);
        
        // If in public preview mode, ensure we're treated as logged out
        if (parsedMode.mode === 'public') {
          console.log('🔓 Public Preview Mode active - simulating logged-out user');
        }
      } catch (e) {
        console.error('Failed to parse preview mode:', e);
      }
    }
  }, []);
  
  // Handle user auth based on mode
  const { data: user, isLoading: isLoadingUser } = useQuery({
    queryKey: ['currentUser'],
    queryFn: async () => {
      // In demo mode, return a demo user
      if (previewMode?.mode === 'demo') {
        return {
          email: 'demo@soundbyte.app',
          full_name: 'Demo User',
          role: 'user',
          is_demo: true,
        };
      }

      // For all other modes, fetch the actual user
      return base44.auth.me();
    },
    retry: false,
    staleTime: 5 * 60 * 1000, // Cache for 5 minutes to prevent unnecessary refetches
  });

  const { data: userProfile, isLoading: isLoadingProfile } = useQuery({
    queryKey: ['userProfile', user?.email],
    queryFn: async () => {
      if (!user?.email) return null;

      // Fetch existing profile
      const existing = await base44.entities.UserProfile.filter({ user_email: user.email });
      
      // Return existing profile or null (don't auto-create here)
      return existing.length > 0 ? existing[0] : null;
    },
    enabled: !!user?.email,
    staleTime: 2 * 60 * 1000, // Cache for 2 minutes
  });

  const profile = userProfile;

  const { data: unreadCount } = useQuery({
    queryKey: ['unreadNotificationsCount', user?.email],
    queryFn: async () => {
      if (!user?.email) return 0;
      const notifications = await base44.entities.Notification.filter({ 
        user_id: user.email, 
        read: false 
      });
      return notifications.length;
    },
    enabled: !!user?.email,
    refetchInterval: 30000, // Refetch every 30 seconds
  });

  // Pages that should bypass profile setup requirement
  const bypassProfileSetupPages = ['FollowingList', 'FollowersList', 'ByteDetail', 'ShareByte', 'PublicUserProfile', 'MyChannels'];
  const shouldBypassProfileSetup = bypassProfileSetupPages.includes(currentPageName);

  // Critical: Only check for profile setup AFTER both user and profile queries complete
  const isAuthLoading = isLoadingUser || isLoadingProfile;
  const needsProfileSetup = !isAuthLoading && user && !user.is_demo && !profile && !shouldBypassProfileSetup;

  // Check if user needs to complete category selection
  const needsCategorySelection = !isAuthLoading && user && !user.is_demo && user.onboardingComplete === false;

  const playAudio = (byteId, audioUrl) => {
    if (!audioUrl) {
      console.error('❌ No audio URL provided for byte:', byteId);
      return;
    }

    if (currentPlayingId === byteId) {
      // Toggle play/pause for the same byte
      if (audioRef.current.paused) {
        audioRef.current.play().catch(err => {
          console.error('Play error:', err);
        });
      } else {
        audioRef.current.pause();
      }
    } else {
      // Stop current and play new byte
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      audioRef.current.src = audioUrl;
      audioRef.current.load();

      setCurrentPlayingId(byteId);
      setCurrentAudioUrl(audioUrl);

      // Wait for audio to be ready and actually start playing
      const handleCanPlay = () => {
        audioRef.current.removeEventListener('canplay', handleCanPlay);
        audioRef.current.play()
          .then(() => {
            setIsPlayingState(true);
            console.log('✅ Audio playing:', byteId, audioUrl);
          })
          .catch(err => {
            console.error('❌ Play error:', err);
          });
      };

      audioRef.current.addEventListener('canplay', handleCanPlay);

      // Fallback timeout
      setTimeout(() => {
        if (audioRef.current.paused && audioRef.current.src === audioUrl) {
          console.warn('⚠️ Audio failed to start, attempting direct play');
          audioRef.current.play()
            .then(() => setIsPlayingState(true))
            .catch(err => console.error('❌ Fallback play error:', err));
        }
      }, 2000);
    }
  };

  const pauseAudio = () => {
    audioRef.current.pause();
    setIsPlayingState(false);
  };

  const stopAudio = () => {
    audioRef.current.pause();
    audioRef.current.currentTime = 0;
    setCurrentPlayingId(null);
    setCurrentAudioUrl(null);
    setIsPlayingState(false);
    setCurrentTime(0);
  };

  const seekAudio = (time) => {
    audioRef.current.currentTime = time;
    setCurrentTime(time);
  };

  const playNextInQueue = () => {
    if (!currentPlayingId || currentQueue.length === 0) return;

    const currentIndex = currentQueue.findIndex(b => b.id === currentPlayingId);
    if (currentIndex === -1 || currentIndex === currentQueue.length - 1) {
      // Last item or not found - stop playback
      return;
    }

    // Try next items (up to 5) until we find one with audio
    for (let i = currentIndex + 1; i < Math.min(currentIndex + 6, currentQueue.length); i++) {
      const nextByte = currentQueue[i];
      if (nextByte.audio_url) {
        playAudio(nextByte.id, nextByte.audio_url);
        return;
      }
    }
  };

  // Show category selection modal when needed
  useEffect(() => {
    if (needsCategorySelection && !shouldBypassProfileSetup) {
      setShowCategoryModal(true);
    }
  }, [needsCategorySelection, shouldBypassProfileSetup]);

  useEffect(() => {
    const audio = audioRef.current;
    audio.volume = volume;

    const handlePlay = () => setIsPlayingState(true);
    const handlePause = () => setIsPlayingState(false);
    const handleEnded = () => {
      setIsPlayingState(false);
      // Auto-advance to next byte
      playNextInQueue();
    };
    const handleTimeUpdate = () => setCurrentTime(audio.currentTime);
    const handleLoadedMetadata = () => setDuration(audio.duration);

    audio.addEventListener('play', handlePlay);
    audio.addEventListener('pause', handlePause);
    audio.addEventListener('ended', handleEnded);
    audio.addEventListener('timeupdate', handleTimeUpdate);
    audio.addEventListener('loadedmetadata', handleLoadedMetadata);

    return () => {
      audio.removeEventListener('play', handlePlay);
      audio.removeEventListener('pause', handlePause);
      audio.removeEventListener('ended', handleEnded);
      audio.removeEventListener('timeupdate', handleTimeUpdate);
      audio.removeEventListener('loadedmetadata', handleLoadedMetadata);
    };
  }, [volume, currentPlayingId, currentQueue]);

  const handleCreateClick = () => {
    // Haptic feedback
    if (window.navigator.vibrate) {
      window.navigator.vibrate(50);
    }
    
    // Check for public preview mode (but allow demo mode)
    const isPublicPreview = previewMode?.mode === 'public';
    const isDemoMode = previewMode?.mode === 'demo';
    
    if ((!effectiveUser || isPublicPreview) && !isDemoMode) {
      setAuthAction('post');
      setShowAuthPrompt(true);
      return;
    }
    setShowCreateModal(true);
  };

  const handleProfileClick = () => {
    // Check for public preview mode
    const isPublicPreview = previewMode?.mode === 'public';
    
    if (!effectiveUser || isPublicPreview) {
      setAuthAction('continue');
      setShowAuthPrompt(true);
      return;
    }
    navigate(createPageUrl('Profile'));
  };

  const handleCreateAccountClick = () => {
    base44.auth.redirectToLogin(window.location.pathname + window.location.search);
  };

  const handleNotificationsClick = () => {
    // Haptic feedback
    if (window.navigator.vibrate) {
      window.navigator.vibrate(30);
    }
    
    // Check for public preview mode
    const isPublicPreview = previewMode?.mode === 'public';
    
    if (!effectiveUser || isPublicPreview) {
      setAuthAction('continue');
      setShowAuthPrompt(true);
      return;
    }
    
    setShowNotifications(true);
  };

  const handleMoreClick = () => {
    // Haptic feedback
    if (window.navigator.vibrate) {
      window.navigator.vibrate(30);
    }
    setShowSettingsMenu(true);
  };
  
  const exitPreviewMode = async () => {
  const mode = localStorage.getItem('preview_mode');
  const demoMode = localStorage.getItem('demo_mode');

  if (demoMode) {
    // Cleanup demo content before exit (optional)
    try {
      const demoBytes = await base44.entities.Byte.filter({ 
        user_id: 'demo@soundbyte.app',
        is_test: true 
      });
      await Promise.all(demoBytes.map(b => base44.entities.Byte.delete(b.id)));
      console.log('🧹 Demo content cleaned up');
    } catch (e) {
      console.error('Failed to clean demo content:', e);
    }

    // Exit demo mode
    localStorage.removeItem('demo_mode');
    setPreviewMode({ mode: 'public' }); // Return to public preview
    window.location.reload();
    return;
  }

    if (mode) {
      try {
        const session = JSON.parse(mode);
        // Log session end
        base44.entities.AdminAuditLog.create({
          actor_user_id: session.founder_id,
          action: 'end_impersonation',
          target_user_id: session.target_user_id || null,
          details: {
            mode: session.mode,
            started_at: session.started_at,
            ended_at: new Date().toISOString(),
          },
        }).catch(console.error);
      } catch (e) {
        console.error('Failed to log preview end:', e);
      }
    }
    localStorage.removeItem('preview_mode');
    setPreviewMode(null);
    window.location.reload();
  };

  // Hide layout on certain pages
  const hideLayout = ['Record', 'ShareByte'].includes(currentPageName);

  if (hideLayout) {
    return (
              <AudioPlayerContext.Provider value={{
                // Actions
                playAudio,
                pauseAudio,
                stopAudio,
                seekAudio,
                // State
                currentPlayingId,
                currentAudioUrl,
                isPlayingState,
                currentTime,
                duration,
                volume,
                setVolume,
                // Ref
                audioRef,
              }}>
        <div className="min-h-screen bg-white">
          <OnboardingTour />
          {children}
        </div>
      </AudioPlayerContext.Provider>
    );
  }

  // Get effective user based on preview mode
  const effectiveUser = (() => {
    if (previewMode?.mode === 'demo') {
      // Demo mode: use demo user
      return user;
    }
    if (previewMode?.mode === 'impersonate') {
      // Impersonation: replace with target user
      return { ...user, email: previewMode.target_user_id, isImpersonating: true };
    }
    // Normal mode (including public): real user
    return user;
  })();
  
  return (
    <AudioPlayerContext.Provider value={{ playAudio, pauseAudio, stopAudio, seekAudio, isPlayingState, currentPlayingId, currentAudioUrl, currentTime, duration, audioRef, volume, setVolume, setCurrentQueue }}>
      {previewMode && (
        <ImpersonationBanner
          mode={previewMode.mode}
          targetUser={previewMode.mode === 'impersonate' ? { email: previewMode.target_user_id, display_name: previewMode.target_user_name } : null}
          allowActions={previewMode.allow_actions}
          onExit={exitPreviewMode}
        />
      )}
      <OnboardingTour />
          
          {/* Show loading overlay while auth is resolving (prevents profile modal flash) */}
          {isAuthLoading && !shouldBypassProfileSetup && (
            <div className="fixed inset-0 bg-white z-[60] flex items-center justify-center">
              <div className="text-center">
                <div className="w-16 h-16 rounded-full bg-gradient-to-br from-[#2BB3BB] to-[#229A9A] flex items-center justify-center mx-auto mb-4 animate-pulse">
                  <Sparkles className="w-8 h-8 text-white" />
                </div>
                <p className="text-gray-500 text-sm">Loading...</p>
              </div>
            </div>
          )}
          
          {needsProfileSetup && (
            <ProfileSetup 
              user={user} 
              onComplete={() => {
                // Force refetch profile after creation
                queryClient.invalidateQueries({ queryKey: ['userProfile'] });
                queryClient.refetchQueries({ queryKey: ['userProfile', user?.email] });
              }}
            />
          )}
          <CategorySelectionModal
            isOpen={showCategoryModal}
            onComplete={() => {
              setShowCategoryModal(false);
              // Refetch user data to confirm onboardingComplete is set
              queryClient.invalidateQueries({ queryKey: ['currentUser'] });
            }}
          />
          <AuthPrompt 
            isOpen={showAuthPrompt} 
            onClose={() => setShowAuthPrompt(false)}
            action={authAction}
          />
          <CreateAudioModal
            isOpen={showCreateModal}
            onClose={() => setShowCreateModal(false)}
            user={effectiveUser}
          />
          <SettingsMenu
            isOpen={showSettingsMenu}
            onClose={() => setShowSettingsMenu(false)}
            user={effectiveUser}
          />
          <NotificationsModal
            isOpen={showNotifications}
            onClose={() => setShowNotifications(false)}
            user={effectiveUser}
          />
          <AnimatePresence>
            {showDemoWelcome && effectiveUser?.is_demo && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[150] flex items-center justify-center p-4"
                onClick={() => setShowDemoWelcome(false)}
              >
                <motion.div
                  initial={{ scale: 0.9, opacity: 0, y: 20 }}
                  animate={{ scale: 1, opacity: 1, y: 0 }}
                  exit={{ scale: 0.9, opacity: 0, y: 20 }}
                  onClick={(e) => e.stopPropagation()}
                  className="bg-white rounded-3xl shadow-2xl overflow-hidden max-w-md w-full"
                >
                  <div className="relative p-8 pb-6 bg-gradient-to-br from-purple-50 via-pink-50 to-blue-50">
                    <button
                      onClick={() => setShowDemoWelcome(false)}
                      className="absolute top-4 right-4 p-1 text-gray-400 hover:text-gray-600 transition-colors"
                    >
                      <X className="w-5 h-5" />
                    </button>

                    <div className="text-center">
                      <div className="w-16 h-16 bg-gradient-to-br from-purple-600 to-pink-600 rounded-2xl mx-auto mb-4 flex items-center justify-center shadow-lg">
                        <Sparkles className="w-8 h-8 text-white" />
                      </div>

                      <h2 className="text-2xl font-bold text-gray-900 mb-2">
                        Welcome to SoundByte! 🎉
                      </h2>

                      <p className="text-gray-600 mb-6">
                        You're in Demo Mode. Experience the full platform risk-free — record audio, generate AI artwork, and publish Bytes.
                      </p>

                      <div className="bg-white/80 rounded-xl p-4 mb-6 text-left space-y-2">
                        <div className="flex items-start gap-3">
                          <div className="w-6 h-6 rounded-full bg-purple-100 flex items-center justify-center flex-shrink-0 mt-0.5">
                            <span className="text-xs font-bold text-purple-600">1</span>
                          </div>
                          <div>
                            <p className="text-sm font-semibold text-gray-900">Record your audio</p>
                            <p className="text-xs text-gray-600">Tap the orange + button</p>
                          </div>
                        </div>
                        <div className="flex items-start gap-3">
                          <div className="w-6 h-6 rounded-full bg-purple-100 flex items-center justify-center flex-shrink-0 mt-0.5">
                            <span className="text-xs font-bold text-purple-600">2</span>
                          </div>
                          <div>
                            <p className="text-sm font-semibold text-gray-900">Generate cover art</p>
                            <p className="text-xs text-gray-600">AI creates stunning visuals</p>
                          </div>
                        </div>
                        <div className="flex items-start gap-3">
                          <div className="w-6 h-6 rounded-full bg-purple-100 flex items-center justify-center flex-shrink-0 mt-0.5">
                            <span className="text-xs font-bold text-purple-600">3</span>
                          </div>
                          <div>
                            <p className="text-sm font-semibold text-gray-900">Publish your Byte</p>
                            <p className="text-xs text-gray-600">Safe & isolated demo content</p>
                          </div>
                        </div>
                      </div>

                      <Button
                        onClick={() => {
                          sessionStorage.setItem('demo_welcome_shown', 'true');
                          setShowDemoWelcome(false);
                          setShowCreateModal(true);
                        }}
                        className="w-full h-14 bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-700 hover:to-pink-700 text-white text-lg font-semibold rounded-xl shadow-lg mb-3"
                      >
                        <Sparkles className="w-5 h-5 mr-2" />
                        Create Your First Byte
                        <ArrowRight className="w-5 h-5 ml-2" />
                      </Button>

                      <button
                        onClick={() => {
                          sessionStorage.setItem('demo_welcome_shown', 'true');
                          setShowDemoWelcome(false);
                        }}
                        className="w-full text-center text-sm text-gray-500 hover:text-gray-700"
                      >
                        I'll explore on my own
                      </button>
                    </div>
                  </div>
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>
      <style>{`
        :root {
            --color-teal: #2BB3BB;
            --color-orange: #FF6B35;
            --color-orange-hover: #E85A28;
          }

          @supports (padding: max(0px)) {
            .safe-area-top {
              padding-top: max(env(safe-area-inset-top), 0px);
            }
            .safe-area-bottom {
              padding-bottom: max(env(safe-area-inset-bottom), 16px);
            }
          }
        `}</style>
        <div className="min-h-screen bg-white" style={{ paddingTop: previewMode ? '104px' : '56px', paddingBottom: '96px' }}>
          {/* Top Navigation Banner */}
          <motion.header 
            initial={{ y: -64, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ duration: 0.3 }}
            className="fixed top-0 left-0 right-0 z-50 bg-[#2FB6B2] text-white shadow-md safe-area-top"
            style={{ borderBottom: '2px solid #F97316' }}
          >
            <div className="flex items-center justify-between px-4 h-14 md:h-16">
              {/* Left: Avatar */}
              <button 
                onClick={handleProfileClick} 
                className="w-9 h-9 rounded-full overflow-hidden bg-white/20 flex items-center justify-center flex-shrink-0 active:opacity-70 transition-opacity"
              >
                {profile?.avatar_url ? (
                  <img src={profile.avatar_url} alt="" className="w-full h-full object-cover" />
                ) : user ? (
                  <User className="w-5 h-5 text-white" />
                ) : (
                  <LogIn className="w-5 h-5 text-white" />
                )}
              </button>

              {/* Center: Brand */}
              <h1 className="text-xl font-semibold tracking-tight absolute left-1/2 -translate-x-1/2">
                SoundByte
              </h1>

              {/* Right: Action Icons */}
              <div className="flex items-center gap-2">
                <button
                  onClick={handleNotificationsClick}
                  className="w-10 h-10 rounded-full flex items-center justify-center hover:bg-[#F97316]/20 active:bg-[#F97316]/30 transition-colors relative"
                  aria-label="Notifications"
                >
                  <Bell className="w-5 h-5" />
                  {unreadCount > 0 && (
                    <span className="absolute top-1 right-1 w-4 h-4 bg-red-500 text-white text-xs font-bold rounded-full flex items-center justify-center">
                      {unreadCount > 9 ? '9+' : unreadCount}
                    </span>
                  )}
                </button>
                <button
                  onClick={handleMoreClick}
                  className="w-10 h-10 rounded-full flex items-center justify-center hover:bg-[#F97316]/20 active:bg-[#F97316]/30 transition-colors"
                  aria-label="More options"
                >
                  <MoreVertical className="w-5 h-5" />
                </button>
              </div>
            </div>
          </motion.header>

        {/* Main Content */}
        <main>
          {children}
        </main>

        {/* Global Audio Player */}
        <GlobalAudioPlayer />

        {/* Bottom Navigation Bar */}
        <nav className="fixed bottom-0 left-0 right-0 bg-white shadow-[0_-2px_10px_rgba(0,0,0,0.05)] safe-area-bottom z-50">
          <div className="flex items-center justify-around h-16 md:h-18 px-2 relative">
            {/* Home */}
            <Link 
              to={createPageUrl('Home')} 
              className={`flex items-center justify-center w-14 h-14 transition-colors rounded-full ${
                currentPageName === 'Home' ? 'text-[#2FB6B2]' : 'text-gray-400'
              }`}
              onClick={() => window.navigator.vibrate && window.navigator.vibrate(30)}
            >
              <Home className="w-6 h-6" strokeWidth={currentPageName === 'Home' ? 2.5 : 2} />
            </Link>

            {/* Explore */}
            <Link 
              to={createPageUrl('Explore')} 
              className={`flex items-center justify-center w-14 h-14 transition-colors rounded-full ${
                currentPageName === 'Explore' ? 'text-[#2FB6B2]' : 'text-gray-400'
              }`}
              onClick={() => window.navigator.vibrate && window.navigator.vibrate(30)}
            >
              <Search className="w-6 h-6" strokeWidth={currentPageName === 'Explore' ? 2.5 : 2} />
            </Link>

            {/* Create Button (Center - Elevated) */}
            <button
              onClick={handleCreateClick}
              className="absolute left-1/2 -translate-x-1/2 -top-4 w-16 h-16 bg-[#F97316] rounded-full flex items-center justify-center shadow-lg hover:shadow-xl transition-all active:scale-90"
            >
              <Plus className="w-8 h-8 text-white" strokeWidth={3} />
            </button>

            {/* Playlists */}
            <Link 
              to={createPageUrl('Playlists')} 
              className={`flex items-center justify-center w-14 h-14 transition-colors rounded-full ${
                currentPageName === 'Playlists' ? 'text-[#2FB6B2]' : 'text-gray-400'
              }`}
              onClick={() => window.navigator.vibrate && window.navigator.vibrate(30)}
            >
              <Music className="w-6 h-6" strokeWidth={currentPageName === 'Playlists' ? 2.5 : 2} />
            </Link>

            {/* Profile */}
            <button
              onClick={handleProfileClick}
              className={`flex items-center justify-center w-14 h-14 transition-colors rounded-full ${
                currentPageName === 'Profile' ? 'text-[#2FB6B2]' : 'text-gray-400'
              }`}
            >
              {profile?.avatar_url ? (
                <div className={`w-7 h-7 rounded-full overflow-hidden ${currentPageName === 'Profile' ? 'ring-2 ring-[#2FB6B2]' : ''}`}>
                  <img src={profile.avatar_url} alt="" className="w-full h-full object-cover" />
                </div>
              ) : (
                <User className="w-6 h-6" strokeWidth={currentPageName === 'Profile' ? 2.5 : 2} />
              )}
            </button>
          </div>
        </nav>
      </div>
    </AudioPlayerContext.Provider>
  );
}