import React from 'react';
import { X, Copy, CheckCircle2, AlertCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { motion } from 'framer-motion';
import { toast } from 'sonner';

export default function WaveLogDetailDrawer({ isOpen, onClose, log }) {
  if (!isOpen || !log) return null;

  const copyRequestId = () => {
    navigator.clipboard.writeText(log.requestId);
    toast.success('Request ID copied');
  };

  const getStatusColor = (status) => {
    return status === 'success'
      ? 'text-green-600 bg-green-50'
      : 'text-red-600 bg-red-50';
  };

  return (
    <>
      {/* Backdrop */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={onClose}
        className="fixed inset-0 bg-black/30 z-40"
      />

      {/* Drawer */}
      <motion.div
        initial={{ x: '100%' }}
        animate={{ x: 0 }}
        exit={{ x: '100%' }}
        transition={{ duration: 0.2 }}
        className="fixed right-0 top-0 bottom-0 w-full max-w-2xl bg-white shadow-2xl z-50 overflow-y-auto"
      >
        {/* Header */}
        <div className="sticky top-0 bg-white border-b border-gray-200 p-4 flex items-center justify-between">
          <div>
            <h2 className="text-lg font-semibold text-gray-900">Request Details</h2>
            <p className="text-xs text-gray-500 mt-1">
              {new Date(log.created_date).toLocaleString()}
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-4 space-y-4">
          {/* Status Row */}
          <Card className="p-4 border border-gray-200">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="text-xs font-semibold text-gray-600 uppercase">Status</label>
                <div className={`mt-2 px-3 py-1 rounded inline-flex items-center gap-1 ${getStatusColor(log.status)}`}>
                  {log.status === 'success' ? (
                    <CheckCircle2 className="w-4 h-4" />
                  ) : (
                    <AlertCircle className="w-4 h-4" />
                  )}
                  <span className="text-sm font-medium capitalize">{log.status}</span>
                </div>
              </div>
              <div>
                <label className="text-xs font-semibold text-gray-600 uppercase">HTTP Status</label>
                <p className={`mt-2 text-2xl font-mono font-bold ${log.httpStatus >= 400 ? 'text-red-600' : 'text-green-600'}`}>
                  {log.httpStatus}
                </p>
              </div>
              <div>
                <label className="text-xs font-semibold text-gray-600 uppercase">Handle</label>
                <p className="mt-2 text-sm font-mono text-gray-900">{log.handle}</p>
              </div>
              <div>
                <label className="text-xs font-semibold text-gray-600 uppercase">Duration</label>
                <p className="mt-2 text-sm font-mono text-gray-900">{log.durationMs}ms</p>
              </div>
            </div>
          </Card>

          {/* Request ID with Copy Button */}
          <Card className="p-4 border border-gray-200">
            <label className="text-xs font-semibold text-gray-600 uppercase block mb-2">
              Request ID
            </label>
            <div className="flex items-center gap-2">
              <code className="flex-1 bg-gray-50 p-3 rounded text-xs font-mono text-gray-900 break-all">
                {log.requestId}
              </code>
              <Button
                onClick={copyRequestId}
                variant="outline"
                size="icon"
                className="flex-shrink-0"
              >
                <Copy className="w-4 h-4" />
              </Button>
            </div>
          </Card>

          {/* Request Payload */}
          {log.requestPayload && (
            <Card className="p-4 border border-gray-200">
              <label className="text-xs font-semibold text-gray-600 uppercase block mb-2">
                Request Payload
              </label>
              <pre className="bg-gray-50 p-3 rounded text-xs overflow-auto max-h-48 text-gray-900">
                {JSON.stringify(log.requestPayload, null, 2)}
              </pre>
            </Card>
          )}

          {/* Response Body */}
          {log.responseBody && (
            <Card className="p-4 border border-gray-200">
              <label className="text-xs font-semibold text-gray-600 uppercase block mb-2">
                Response Body
              </label>
              <pre className="bg-gray-50 p-3 rounded text-xs overflow-auto max-h-48 text-gray-900">
                {JSON.stringify(log.responseBody, null, 2)}
              </pre>
            </Card>
          )}

          {/* Error Message */}
          {log.errorMessage && (
            <Card className="p-4 border border-red-200 bg-red-50">
              <label className="text-xs font-semibold text-red-600 uppercase block mb-2">
                Error Message
              </label>
              <p className="text-sm text-red-700">{log.errorMessage}</p>
            </Card>
          )}

          {/* Error Code */}
          {log.errorCode && (
            <Card className="p-4 border border-red-200 bg-red-50">
              <label className="text-xs font-semibold text-red-600 uppercase block mb-2">
                Error Code
              </label>
              <code className="text-sm font-mono text-red-700">{log.errorCode}</code>
            </Card>
          )}

          {/* Error Stack */}
          {log.errorStack && (
            <Card className="p-4 border border-red-200 bg-red-50">
              <label className="text-xs font-semibold text-red-600 uppercase block mb-2">
                Error Stack
              </label>
              <pre className="text-xs font-mono text-red-700 overflow-auto max-h-64 whitespace-pre-wrap break-words">
                {log.errorStack}
              </pre>
            </Card>
          )}
        </div>
      </motion.div>
    </>
  );
}