import React from 'react';
import { Bot, BadgeCheck } from 'lucide-react';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";

export default function AIBadge({ className = "" }) {
  return (
    <TooltipProvider>
      <Tooltip>
        <TooltipTrigger asChild>
          <div className={`inline-flex items-center gap-1.5 px-2.5 py-1 bg-gradient-to-r from-purple-50 to-blue-50 border border-purple-200 rounded-full ${className}`}>
            <Bot className="w-3.5 h-3.5 text-purple-600" />
            <span className="text-xs font-medium text-purple-700">AI-Generated</span>
            <BadgeCheck className="w-3.5 h-3.5 text-blue-600" />
          </div>
        </TooltipTrigger>
        <TooltipContent>
          <p className="text-xs max-w-xs">
            This Byte was automatically generated to keep the feed fresh.
            All AI content is clearly labeled.
          </p>
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}