import { Platform } from 'react-native';
import type { EdgeInsets } from 'react-native-safe-area-context';

export const BASE_TAB_HEIGHT = 60;
export const WEB_BOTTOM_BUFFER = 12;
export const TAB_BAR_PADDING_TOP = 8;
export const TAB_BAR_PADDING_BOTTOM_EXTRA = 6;

let cachedWebSafeBottom: number | null = null;

export function getWebSafeAreaBottom(): number {
  if (Platform.OS !== 'web') return 0;
  if (cachedWebSafeBottom !== null) return cachedWebSafeBottom;

  if (typeof document === 'undefined') {
    cachedWebSafeBottom = 0;
    return 0;
  }

  try {
    const probe = document.createElement('div');
    probe.style.position = 'fixed';
    probe.style.bottom = '0';
    probe.style.left = '0';
    probe.style.width = '0';
    probe.style.height = 'env(safe-area-inset-bottom, 0px)';
    probe.style.pointerEvents = 'none';
    probe.style.visibility = 'hidden';
    document.body.appendChild(probe);
    const rect = probe.getBoundingClientRect();
    const value = rect.height || 0;
    document.body.removeChild(probe);
    cachedWebSafeBottom = value;
    return value;
  } catch {
    cachedWebSafeBottom = 0;
    return 0;
  }
}

export function getTabBarHeight(insets: EdgeInsets): number {
  const webSafeBottom = getWebSafeAreaBottom();

  const effectiveBottomInset =
    Platform.OS === 'web'
      ? Math.max(insets.bottom, webSafeBottom) + WEB_BOTTOM_BUFFER
      : insets.bottom;

  return (
    BASE_TAB_HEIGHT +
    effectiveBottomInset +
    TAB_BAR_PADDING_TOP +
    TAB_BAR_PADDING_BOTTOM_EXTRA
  );
}
