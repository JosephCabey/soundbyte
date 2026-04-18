import React from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Loader2, CheckCircle2, AlertCircle, X, RotateCcw } from 'lucide-react';
import { motion } from 'framer-motion';

export default function PublishProgressModal({ isOpen, onClose, stage, error, onRetry, onCancel }) {
  const stages = [
    { key: 'uploading_audio', label: 'Uploading audio' },
    { key: 'saving_file', label: 'Saving file' },
    { key: 'creating_byte', label: 'Creating byte' },
    { key: 'attaching_artwork', label: 'Attaching artwork' },
    { key: 'publishing', label: 'Publishing' },
    { key: 'indexing', label: 'Indexing' },
    { key: 'done', label: 'Done' },
  ];

  const currentStageIndex = stages.findIndex(s => s.key === stage);
  const hasError = !!error;

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            {hasError ? 'Publish Failed' : stage === 'done' ? 'Published!' : 'Publishing...'}
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-4 py-4">
          {/* Progress stages */}
          <div className="space-y-3">
            {stages.map((stageItem, idx) => {
              const isCompleted = idx < currentStageIndex || stage === 'done';
              const isCurrent = idx === currentStageIndex && !hasError;
              const isFailed = idx === currentStageIndex && hasError;

              return (
                <motion.div
                  key={stageItem.key}
                  initial={{ opacity: 0, x: -20 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: idx * 0.05 }}
                  className="flex items-center gap-3"
                >
                  <div className={`w-6 h-6 rounded-full flex items-center justify-center transition-colors ${
                    isCompleted ? 'bg-green-500' : 
                    isCurrent ? 'bg-blue-500' : 
                    isFailed ? 'bg-red-500' : 
                    'bg-gray-200'
                  }`}>
                    {isCompleted ? (
                      <CheckCircle2 className="w-4 h-4 text-white" />
                    ) : isCurrent ? (
                      <Loader2 className="w-4 h-4 text-white animate-spin" />
                    ) : isFailed ? (
                      <AlertCircle className="w-4 h-4 text-white" />
                    ) : (
                      <div className="w-2 h-2 rounded-full bg-gray-400" />
                    )}
                  </div>
                  <div className="flex-1">
                    <p className={`text-sm font-medium ${
                      isCompleted ? 'text-green-700' : 
                      isCurrent ? 'text-blue-700' : 
                      isFailed ? 'text-red-700' : 
                      'text-gray-500'
                    }`}>
                      {stageItem.label}
                    </p>
                  </div>
                </motion.div>
              );
            })}
          </div>

          {/* Error message */}
          {hasError && (
            <div className="bg-red-50 border border-red-200 rounded-lg p-4">
              <div className="flex items-start gap-2">
                <AlertCircle className="w-5 h-5 text-red-600 flex-shrink-0 mt-0.5" />
                <div className="flex-1">
                  <p className="text-sm font-semibold text-red-900">Error Details</p>
                  <p className="text-sm text-red-700 mt-1">{error}</p>
                </div>
              </div>
            </div>
          )}

          {/* Action buttons */}
          <div className="flex gap-3 pt-4">
            {hasError ? (
              <>
                <Button
                  onClick={onCancel}
                  variant="outline"
                  className="flex-1"
                >
                  <X className="w-4 h-4 mr-2" />
                  Cancel
                </Button>
                <Button
                  onClick={onRetry}
                  className="flex-1 bg-blue-600 hover:bg-blue-700"
                >
                  <RotateCcw className="w-4 h-4 mr-2" />
                  Resume Publish
                </Button>
              </>
            ) : stage !== 'done' ? (
              <Button
                onClick={onCancel}
                variant="outline"
                className="w-full"
              >
                Cancel
              </Button>
            ) : (
              <Button
                onClick={onClose}
                className="w-full bg-green-600 hover:bg-green-700"
              >
                <CheckCircle2 className="w-4 h-4 mr-2" />
                Done
              </Button>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}