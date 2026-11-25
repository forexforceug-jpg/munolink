// src/features/feed/components/ai/theme.ts

export const AI_COLORS = {
  background: '#0B1020',
  surface: '#131A2C',
  surfaceElevated: '#1A2338',
  surfaceSoft: '#1E2942',
  border: 'rgba(255,255,255,0.08)',
  borderStrong: 'rgba(255,255,255,0.14)',
  text: '#EEF2FA',
  textMuted: '#98A2B8',
  textFaint: '#6F7A92',
  accent: '#4F7CFF',
  accentSoft: 'rgba(79,124,255,0.16)',
  accentAlt: '#7C5CFF',
  success: '#3DD68C',
  warning: '#F5B544',
  danger: '#FF6B6B',
  bubbleUser: '#2A3F73',
  bubbleAssistant: '#161F33',
  chip: '#1B2540',
  white: '#FFFFFF',
  black: '#000000',
};

export const AI_GRADIENTS = {
  accent: ['#4F7CFF', '#7C5CFF'] as const,
  send: ['#4F7CFF', '#6A8CFF'] as const,
  imageFade: ['transparent', 'rgba(6,10,20,0.86)'] as const,
  avatar: ['#4F7CFF', '#7C5CFF'] as const,
};
