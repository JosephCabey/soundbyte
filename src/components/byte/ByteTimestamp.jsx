import React from 'react';
import { formatDistanceToNow } from 'date-fns';

// Relative time formatting per spec
function formatRelativeTime(dateString) {
  const date = new Date(dateString);
  const now = new Date();
  const diffMs = now - date;
  const diffMins = Math.floor(diffMs / (1000 * 60));
  const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
  const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));

  if (diffMins < 60) {
    return `${diffMins}m ago`;
  } else if (diffHours < 24) {
    return `${diffHours}h ago`;
  } else if (diffDays < 7) {
    if (diffDays === 0) return 'Today';
    if (diffDays === 1) return 'Yesterday';
    return date.toLocaleDateString('en-US', { weekday: 'long' });
  } else {
    return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  }
}

export default function ByteTimestamp({ byte, variant = 'compact' }) {
  // Use publishedAt if available, fallback to createdAt/created_date
  const publishedAt = byte.publishedAt || byte.createdAt || byte.created_date;
  
  if (!publishedAt) return null;

  const publishDate = new Date(publishedAt);

  if (variant === 'compact') {
    // Show absolute date only (no relative time)
    return (
      <span className="text-xs text-gray-500">
        {publishDate.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
      </span>
    );
  }

  // Full variant for detail page
  return (
    <div className="text-sm text-gray-600">
      <div>
        <span className="font-medium">Published</span> {publishDate.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })} • {publishDate.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}
      </div>
    </div>
  );
}