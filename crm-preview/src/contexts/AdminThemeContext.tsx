import { crmPathname } from '@/lib/previewPath';
import { local as localStorage } from '@/demo/storage.js'
import React, { createContext, useContext, useState, useEffect } from 'react';

export type AdminTheme = 'classic-gold' | 'hr-management' | 'royal-blue' | 'deep-indigo' | 'ocean-teal';

interface AdminThemeContextType {
  adminTheme: AdminTheme;
  setAdminTheme: (theme: AdminTheme) => void;
  toggleAdminTheme: () => void;
}

const AdminThemeContext = createContext<AdminThemeContextType | undefined>(undefined);

export const AdminThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const owner = /^\/admin(?:\/|$)/.test(crmPathname());
  const manager = /^\/manager(?:\/|$)/.test(crmPathname());
  const staff = /^\/staff(?:\/|$)/.test(crmPathname());
  const key = owner ? 'owner_adl_palette' : manager ? 'manager_adl_palette' : staff ? 'staff_adl_palette' : 'saloniq_admin_theme';
  const defaultPalette: AdminTheme = owner ? 'royal-blue' : manager ? 'deep-indigo' : staff ? 'ocean-teal' : 'classic-gold';
  const [adminTheme, setAdminThemeState] = useState<AdminTheme>(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem(key) as AdminTheme;
      if (saved === 'classic-gold' || saved === 'hr-management') {
        return saved;
      }
    }
    return defaultPalette;
  });

  const setAdminTheme = (theme: AdminTheme) => {
    setAdminThemeState(theme);
    localStorage.setItem(key, theme);
  };

  const toggleAdminTheme = () => {
    const nextTheme = adminTheme === 'classic-gold' ? 'hr-management' : adminTheme === 'hr-management' ? defaultPalette : 'classic-gold';
    setAdminTheme(nextTheme);
  };

  useEffect(() => {
    const root = document.documentElement;
    const body = document.body;
    if (adminTheme === 'hr-management') {
      root.setAttribute('data-admin-theme', 'hr-management');
      body.setAttribute('data-admin-theme', 'hr-management');
      root.classList.add('admin-theme-hr');
      body.classList.add('admin-theme-hr');
    } else {
      root.removeAttribute('data-admin-theme');
      body.removeAttribute('data-admin-theme');
      root.classList.remove('admin-theme-hr');
      body.classList.remove('admin-theme-hr');
    }
  }, [adminTheme]);

  return (
    <AdminThemeContext.Provider value={{ adminTheme, setAdminTheme, toggleAdminTheme }}>
      {children}
    </AdminThemeContext.Provider>
  );
};

export const useAdminTheme = () => {
  const context = useContext(AdminThemeContext);
  if (!context) {
    throw new Error('useAdminTheme must be used within an AdminThemeProvider');
  }
  return context;
};
