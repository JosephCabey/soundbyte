import React from 'react';
import { motion } from 'framer-motion';
import { Eye, X, AlertTriangle } from 'lucide-react';
import { Button } from '@/components/ui/button';

export default function ImpersonationBanner({ mode, targetUser, allowActions, onExit }) {
  return (
    <motion.div
      initial={{ y: -100 }}
      animate={{ y: 0 }}
      className="fixed top-0 left-0 right-0 z-[200] bg-gradient-to-r from-orange-600 to-red-600 text-white shadow-lg"
      style={{ paddingTop: 'env(safe-area-inset-top)' }}
    >
      <div className="flex items-center justify-between px-4 py-3">
        <div className="flex items-center gap-3">
          <Eye className="w-5 h-5" />
          <div>
            <p className="font-semibold text-sm">
              {mode === 'public' ? 'Public Preview Mode' : `Previewing as: ${targetUser?.display_name || targetUser?.email}`}
            </p>
            {mode === 'impersonate' && (
              <p className="text-xs opacity-90 flex items-center gap-2">
                {allowActions ? (
                  <>
                    <span className="flex items-center gap-1">
                      <AlertTriangle className="w-3 h-3" />
                      Actions enabled
                    </span>
                    <span>•</span>
                    <span className="bg-blue-500/20 px-2 py-0.5 rounded">
                      Sandbox mode
                    </span>
                  </>
                ) : (
                  'Read-only mode'
                )}
              </p>
            )}
          </div>
        </div>
        <Button
          onClick={onExit}
          size="sm"
          variant="ghost"
          className="text-white hover:bg-white/20"
        >
          <X className="w-4 h-4 mr-2" />
          Exit Preview
        </Button>
      </div>
    </motion.div>
  );
}