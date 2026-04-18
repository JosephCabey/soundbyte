import React from 'react';
import { Link } from 'react-router-dom';
import { createPageUrl } from '../../utils';
import TopicFollowButton from '../follow/TopicFollowButton';

const tagColors = {
  news: 'bg-blue-50 text-blue-600 border-blue-200',
  music: 'bg-purple-50 text-purple-600 border-purple-200',
  comedy: 'bg-yellow-50 text-yellow-600 border-yellow-200',
  tech: 'bg-green-50 text-green-600 border-green-200',
  sports: 'bg-red-50 text-red-600 border-red-200',
  food: 'bg-orange-50 text-orange-600 border-orange-200',
  arts: 'bg-pink-50 text-pink-600 border-pink-200',
  movies: 'bg-indigo-50 text-indigo-600 border-indigo-200',
};

export default function TagButton({ tag, size = 'normal' }) {
  const colorClass = tagColors[tag.name.toLowerCase()] || 'bg-gray-50 text-gray-600 border-gray-200';
  
  return (
    <div className="flex items-center gap-2">
      <Link
        to={createPageUrl(`HashtagFeed?tag=${tag.name}`)}
        className={`
          inline-flex items-center justify-center border rounded-full font-medium transition-all
          active:scale-95 hover:shadow-sm
          ${colorClass}
          ${size === 'large' ? 'px-6 py-3 text-base' : 'px-4 py-2 text-sm'}
        `}
      >
        #{tag.name}
      </Link>
      <TopicFollowButton topic={tag.name} />
    </div>
  );
}