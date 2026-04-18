import React from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Settings, User, LogOut, Bell, Shield, HelpCircle, Info } from 'lucide-react';
import { base44 } from '@/api/base44Client';
import { useNavigate } from 'react-router-dom';
import { createPageUrl } from '../../utils';

export default function SettingsMenu({ isOpen, onClose, user }) {
  const navigate = useNavigate();

  const handleLogout = async () => {
    await base44.auth.logout();
    onClose();
  };

  const menuItems = [
    {
      icon: User,
      label: 'Edit Profile',
      onClick: () => {
        navigate(createPageUrl('Profile'));
        onClose();
      },
    },
    {
      icon: Bell,
      label: 'Notifications',
      onClick: () => {
        // TODO: Navigate to notifications settings
        onClose();
      },
    },
    {
      icon: Shield,
      label: 'Privacy & Safety',
      onClick: () => {
        // TODO: Navigate to privacy settings
        onClose();
      },
    },
    {
      icon: HelpCircle,
      label: 'Help & Support',
      onClick: () => {
        window.open('https://soundbyte.app/help', '_blank');
        onClose();
      },
    },
    {
      icon: Info,
      label: 'About SoundByte',
      onClick: () => {
        // TODO: Navigate to about page
        onClose();
      },
    },
  ];

  if (user?.role === 'admin') {
    menuItems.unshift({
      icon: Settings,
      label: 'Admin Dashboard',
      onClick: () => {
        navigate(createPageUrl('FoundersDashboard'));
        onClose();
      },
    });
  }

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Settings & More</DialogTitle>
        </DialogHeader>
        <div className="space-y-1 py-4">
          {menuItems.map((item) => (
            <button
              key={item.label}
              onClick={item.onClick}
              className="w-full flex items-center gap-3 px-3 py-3 rounded-lg hover:bg-gray-100 transition-colors text-left"
            >
              <item.icon className="w-5 h-5 text-gray-600" />
              <span className="text-gray-900 font-medium">{item.label}</span>
            </button>
          ))}
          
          {user && (
            <>
              <div className="border-t border-gray-200 my-2" />
              <button
                onClick={handleLogout}
                className="w-full flex items-center gap-3 px-3 py-3 rounded-lg hover:bg-red-50 transition-colors text-left"
              >
                <LogOut className="w-5 h-5 text-red-600" />
                <span className="text-red-600 font-medium">Log Out</span>
              </button>
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}