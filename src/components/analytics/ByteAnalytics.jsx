import React from 'react';
import { Play, Heart, MessageCircle, Share2, TrendingUp, Eye } from 'lucide-react';
import { motion } from 'framer-motion';

export default function ByteAnalytics({ byte, variant = 'compact' }) {
  const stats = [
    { icon: Play, label: 'Plays', value: byte.plays_count || 0, color: 'text-blue-600', bg: 'bg-blue-50' },
    { icon: Heart, label: 'Likes', value: byte.likes_count || 0, color: 'text-red-600', bg: 'bg-red-50' },
    { icon: MessageCircle, label: 'Comments', value: byte.comments_count || 0, color: 'text-green-600', bg: 'bg-green-50' },
    { icon: Share2, label: 'Shares', value: byte.shares_count || 0, color: 'text-purple-600', bg: 'bg-purple-50' },
  ];

  const totalEngagement = (byte.plays_count || 0) + (byte.likes_count || 0) + (byte.comments_count || 0) + (byte.shares_count || 0);

  if (variant === 'detailed') {
    return (
      <div className="space-y-4">
        <div className="flex items-center gap-2 mb-4">
          <TrendingUp className="w-5 h-5 text-[#2FB6B2]" />
          <h3 className="text-lg font-semibold text-gray-900">Performance</h3>
        </div>
        
        <div className="grid grid-cols-2 gap-3">
          {stats.map((stat, idx) => (
            <motion.div
              key={stat.label}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: idx * 0.05 }}
              className={`${stat.bg} rounded-xl p-4`}
            >
              <div className="flex items-center gap-3">
                <div className={`p-2 rounded-lg bg-white ${stat.color}`}>
                  <stat.icon className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-xs text-gray-600 font-medium">{stat.label}</p>
                  <p className={`text-2xl font-bold ${stat.color}`}>{stat.value.toLocaleString()}</p>
                </div>
              </div>
            </motion.div>
          ))}
        </div>

        <div className="bg-gradient-to-r from-[#2FB6B2]/10 to-[#F97316]/10 rounded-xl p-4 border border-gray-100">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-600 font-medium">Total Engagement</p>
              <p className="text-3xl font-bold text-gray-900">{totalEngagement.toLocaleString()}</p>
            </div>
            <Eye className="w-10 h-10 text-[#2FB6B2]" />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-4 text-sm text-gray-600">
      {stats.map((stat) => (
        <div key={stat.label} className="flex items-center gap-1.5">
          <stat.icon className={`w-4 h-4 ${stat.color}`} />
          <span className="font-medium">{stat.value.toLocaleString()}</span>
        </div>
      ))}
    </div>
  );
}