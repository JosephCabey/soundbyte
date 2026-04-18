import React from 'react';
import { Mic } from 'lucide-react';

export default function VoiceBadge({ className = '' }) {
  return (
    <div className={`inline-flex items-center gap-1.5 px-2.5 py-1 bg-blue-50 border border-blue-200 rounded-full ${className}`}>
      <Mic className="w-3 h-3 text-blue-600" />
      <span className="text-xs font-medium text-blue-700">AI Voice Generated</span>
    </div>
  );
}