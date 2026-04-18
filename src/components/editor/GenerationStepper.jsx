import React from 'react';
import { Check, Loader2 } from 'lucide-react';

const STEPS = [
  { key: 'sources', label: 'Sources' },
  { key: 'script', label: 'Script' },
  { key: 'artwork', label: 'Artwork' },
  { key: 'tags', label: 'Tags' },
];

// statuses: 'pending' | 'active' | 'done' | 'error'
export default function GenerationStepper({ stepStatuses }) {
  return (
    <div className="flex items-center gap-0">
      {STEPS.map((step, idx) => {
        const status = stepStatuses?.[step.key] || 'pending';
        const isLast = idx === STEPS.length - 1;

        return (
          <React.Fragment key={step.key}>
            <div className="flex flex-col items-center gap-1">
              <div
                className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold transition-all ${
                  status === 'done'
                    ? 'bg-green-500 text-white'
                    : status === 'active'
                    ? 'bg-[#2BB3BB] text-white'
                    : status === 'error'
                    ? 'bg-red-500 text-white'
                    : 'bg-gray-200 text-gray-500'
                }`}
              >
                {status === 'done' ? (
                  <Check className="w-4 h-4" />
                ) : status === 'active' ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  idx + 1
                )}
              </div>
              <span
                className={`text-xs font-medium ${
                  status === 'done'
                    ? 'text-green-600'
                    : status === 'active'
                    ? 'text-[#2BB3BB]'
                    : status === 'error'
                    ? 'text-red-600'
                    : 'text-gray-400'
                }`}
              >
                {step.label}
              </span>
            </div>
            {!isLast && (
              <div
                className={`flex-1 h-0.5 mb-5 mx-1 ${
                  stepStatuses?.[STEPS[idx + 1]?.key] !== 'pending' || status === 'done'
                    ? 'bg-[#2BB3BB]'
                    : 'bg-gray-200'
                }`}
              />
            )}
          </React.Fragment>
        );
      })}
    </div>
  );
}