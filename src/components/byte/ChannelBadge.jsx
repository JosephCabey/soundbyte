import React from 'react';
import { useNavigate } from 'react-router-dom';
import { createPageUrl } from '../../utils';

export default function ChannelBadge({ channelId, channelName, onClick }) {
  const navigate = useNavigate();

  // Generate consistent color from channel name
  const getChannelColor = (name) => {
    if (!name) return { bg: 'bg-gray-100', text: 'text-gray-700', border: 'border-gray-200' };
    
    const hash = name.split('').reduce((acc, char) => acc + char.charCodeAt(0), 0);
    const colorPalette = [
      { bg: 'bg-blue-100', text: 'text-blue-700', border: 'border-blue-200' },
      { bg: 'bg-purple-100', text: 'text-purple-700', border: 'border-purple-200' },
      { bg: 'bg-green-100', text: 'text-green-700', border: 'border-green-200' },
      { bg: 'bg-pink-100', text: 'text-pink-700', border: 'border-pink-200' },
      { bg: 'bg-orange-100', text: 'text-orange-700', border: 'border-orange-200' },
      { bg: 'bg-cyan-100', text: 'text-cyan-700', border: 'border-cyan-200' },
      { bg: 'bg-indigo-100', text: 'text-indigo-700', border: 'border-indigo-200' },
      { bg: 'bg-amber-100', text: 'text-amber-700', border: 'border-amber-200' },
    ];
    
    return colorPalette[hash % colorPalette.length];
  };

  const handleClick = (e) => {
    e.stopPropagation();
    if (onClick) {
      onClick(channelId);
    } else {
      // Default: navigate to Admin AI Channels filtered by this channel
      navigate(createPageUrl(`AdminAiChannels?channelId=${channelId}`));
    }
  };

  const colors = getChannelColor(channelName);

  return (
    <button
      onClick={handleClick}
      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border transition-all hover:scale-105 active:scale-95 ${colors.bg} ${colors.text} ${colors.border}`}
    >
      <svg className="w-3 h-3" fill="currentColor" viewBox="0 0 20 20">
        <path d="M10 2a8 8 0 100 16 8 8 0 000-16zM8 9a1 1 0 112 0v4a1 1 0 11-2 0V9zm1-4a1 1 0 100 2 1 1 0 000-2z" />
      </svg>
      <span>{channelName}</span>
    </button>
  );
}