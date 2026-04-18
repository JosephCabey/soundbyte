import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { createPageUrl } from '../utils';
import { Loader2, Sparkles } from 'lucide-react';
import { motion } from 'framer-motion';

export default function Demo() {
  const navigate = useNavigate();
  const [status, setStatus] = useState('initializing');

  useEffect(() => {
    // Auto-start demo mode
    const initDemo = async () => {
      try {
        setStatus('setting_up');
        
        // Clear any existing auth/preview modes
        localStorage.removeItem('preview_mode');
        
        // Set demo mode
        localStorage.setItem('demo_mode', JSON.stringify({
          active: true,
          started_at: new Date().toISOString(),
          source: new URLSearchParams(window.location.search).get('src') || 'direct',
        }));
        
        setStatus('ready');
        
        // Short delay for visual feedback
        setTimeout(() => {
          // Route to home with demo active
          navigate(createPageUrl('Home'));
          window.location.reload();
        }, 800);
      } catch (error) {
        console.error('Demo init error:', error);
        setStatus('error');
      }
    };

    initDemo();
  }, [navigate]);

  return (
    <div className="min-h-screen bg-gradient-to-br from-purple-50 via-pink-50 to-blue-50 flex items-center justify-center p-6">
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="text-center"
      >
        <div className="w-20 h-20 bg-gradient-to-br from-purple-600 to-pink-600 rounded-full mx-auto mb-6 flex items-center justify-center shadow-lg">
          {status === 'error' ? (
            <span className="text-3xl">⚠️</span>
          ) : (
            <Loader2 className="w-10 h-10 text-white animate-spin" />
          )}
        </div>
        
        <h1 className="text-2xl font-bold text-gray-900 mb-2">
          {status === 'initializing' && 'Preparing Demo...'}
          {status === 'setting_up' && 'Setting up Demo Account...'}
          {status === 'ready' && '✨ Demo Ready!'}
          {status === 'error' && 'Something went wrong'}
        </h1>
        
        <p className="text-gray-600">
          {status === 'initializing' && 'Getting everything ready for you'}
          {status === 'setting_up' && 'Creating your demo experience'}
          {status === 'ready' && 'Launching SoundByte...'}
          {status === 'error' && 'Please try again or contact support'}
        </p>
      </motion.div>
    </div>
  );
}