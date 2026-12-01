// src/features/opportunity/renderer/SceneRenderer.tsx

import React, {
  useState,
  useEffect,
  useRef,
  useCallback,
  memo,
  useMemo,
} from 'react';
import {
  View,
  Text,
  StyleSheet,
  Animated,
  TouchableOpacity,
  Dimensions,
  Platform,
  Image,
  FlatList,
  NativeSyntheticEvent,
  NativeScrollEvent,
  PanResponder,
  GestureResponderEvent,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useBottomTabBarHeight } from '@react-navigation/bottom-tabs';

const { width: screenWidth, height: screenHeight } = Dimensions.get('window');

// ============================================================
// TYPES
// ============================================================
export type NavigationSource = 'autoplay' | 'swipe' | 'tap' | 'arrow';

export interface SceneViewEvent {
  sceneIndex: number;
  sceneType: string;
  timeSpent: number;
  source?: NavigationSource;
}

export interface BehavioralEvent {
  type:
    | 'scene_view'
    | 'scene_navigation'
    | 'opportunity_open'
    | 'opportunity_close'
    | 'gallery_interaction'
    | 'action_trigger';
  sceneIndex?: number;
  sceneType?: string;
  timeSpent?: number;
  source?: NavigationSource;
  action?: string;
}

export interface MediaItem {
  type: 'image' | 'video';
  url: string;
  thumbnail?: string;
}

export interface TextOverlayData {
  id: string;
  text: string;
  x: number;
  y: number;
  color: string;
  fontSize: number;
  fontFamily?: string;
  fontWeight?: 'normal' | 'bold';
  fontStyle?: 'normal' | 'italic';
  textDecorationLine?: 'none' | 'underline';
  backgroundColor?: string | null;
  opacity?: number;
  letterSpacing?: number;
  lineHeight?: number;
  shadow?: boolean;
  scale?: number;
  rotation?: number;
  textAlign?: 'left' | 'center' | 'right';
  imageIndex?: number;
}

type PriceType =
  | 'fixed'
  | 'negotiable'
  | 'starting_from'
  | 'free'
  | 'showcase';

interface Props {
  media: MediaItem[];
  onSceneChange?: (index: number, source?: NavigationSource) => void;
  onBehavioralEvent?: (event: BehavioralEvent) => void;
  onCheckoutPress?: () => void;
  onShare?: () => void;
  onSave?: () => void;
  onShowMore?: () => void;
  onInboxPress?: () => void;
  showInboxButton?: boolean;
  onMediaLoadStateChange?: (isLoading: boolean) => void;
  /**
   * ✅ Reports the natural (intrinsic) pixel size of the currently
   * visible media so a parent can size its container to the media's
   * aspect ratio, letting the media render edge-to-edge.
   */
  onNaturalSize?: (
    size: { width: number; height: number } | null
  ) => void;
  /**
   * How the current media fills its box:
   *   • 'contain' (default) — no crop. Used once we know the
   *     media's aspect ratio and the box is sized to match it.
   *   • 'cover' — fills the box even if the aspect doesn't match
   *     yet (may crop for a single frame). Safety net while the
   *     aspect ratio is being resolved.
   */
  fillMode?: 'contain' | 'cover';
  width?: number;
  height?: number;
  autoPlay?: boolean;
  autoPlayInterval?: number;
  resetKey?: string | number;
  isDesktop?: boolean;
  bottomOffset?: number;
  useExplicitBottomOffset?: boolean;
  title?: string;
  price?: number;
  priceType?: PriceType | string | null;
  currency?: string;
  userName?: string;
  userAvatar?: string | null;
  userIsVerified?: boolean;
  description?: string | null;
  rating?: number | null;
  area?: string | null;
  inStock?: boolean;
  type?: 'product' | 'service' | 'event';
  providerName?: string;
  providerId?: string;
  providerType?: 'individual' | 'institution';
  createdAt?: string;
  isVisible?: boolean;
  filter?: string | null;
  textOverlays?: TextOverlayData[] | null;
}

// ============================================================
// FILTER PRESET TINTS
// ============================================================
const FILTER_TINTS: Record<string, string | null> = {
  none: null,
  warm: 'rgba(255,150,80,0.18)',
  cool: 'rgba(80,150,255,0.18)',
  vintage: 'rgba(200,150,80,0.22)',
  mono: 'rgba(120,120,120,0.25)',
  vivid: 'rgba(255,80,120,0.15)',
  sepia: 'rgba(180,140,90,0.28)',
  fade: 'rgba(255,255,255,0.22)',
};

// ============================================================
// HELPERS
// ============================================================
function formatTimeAgo(dateString?: string): string {
  if (!dateString) return '';
  const date = new Date(dateString);
  const now = new Date();
  const diff = now.getTime() - date.getTime();

  if (diff < 60000) return 'Just now';
  if (diff < 3600000) return `${Math.floor(diff / 60000)}m`;
  if (diff < 86400000) return `${Math.floor(diff / 3600000)}h`;
  if (diff < 172800000) return 'Yesterday';
  if (diff < 604800000) return `${Math.floor(diff / 86400000)}d`;
  return date.toLocaleDateString('en-US', { day: 'numeric', month: 'short' });
}

function resolveEffectivePriceType(
  rawPriceType: PriceType | string | null | undefined,
  rawPrice: number | undefined
): PriceType {
  const valid: PriceType[] = [
    'fixed',
    'negotiable',
    'starting_from',
    'free',
    'showcase',
  ];

  if (
    typeof rawPriceType === 'string' &&
    (valid as string[]).includes(rawPriceType)
  ) {
    if (
      (rawPriceType === 'fixed' || rawPriceType === 'negotiable') &&
      (!rawPrice || rawPrice <= 0)
    ) {
      return 'free';
    }
    return rawPriceType as PriceType;
  }

  if (!rawPrice || rawPrice <= 0) return 'free';
  return 'fixed';
}

function formatTime(seconds: number): string {
  if (!isFinite(seconds) || seconds < 0) return '0:00';
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

function computeContainedRect(
  containerW: number,
  containerH: number,
  naturalW: number | undefined,
  naturalH: number | undefined
): { left: number; top: number; width: number; height: number } {
  if (!naturalW || !naturalH || naturalW <= 0 || naturalH <= 0) {
    return { left: 0, top: 0, width: containerW, height: containerH };
  }

  const imageAspect = naturalW / naturalH;
  const containerAspect = containerW / containerH;

  let drawW: number;
  let drawH: number;

  if (imageAspect > containerAspect) {
    drawW = containerW;
    drawH = containerW / imageAspect;
  } else {
    drawH = containerH;
    drawW = containerH * imageAspect;
  }

  return {
    left: (containerW - drawW) / 2,
    top: (containerH - drawH) / 2,
    width: drawW,
    height: drawH,
  };
}

// ============================================================
// VIDEO PROGRESS BAR
// ============================================================
interface VideoProgressBarProps {
  player: any;
  isPlaying: boolean;
}

function VideoProgressBar({ player, isPlaying }: VideoProgressBarProps) {
  const [progress, setProgress] = useState(0);
  const [duration, setDuration] = useState(0);
  const [isScrubbing, setIsScrubbing] = useState(false);
  const [barWidth, setBarWidth] = useState(0);

  const barWidthRef = useRef(0);
  barWidthRef.current = barWidth;
  const durationRef = useRef(0);
  durationRef.current = duration;
  const playerRef = useRef<any>(null);
  playerRef.current = player;

  const wasPlayingRef = useRef(false);

  const activeAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.timing(activeAnim, {
      toValue: isScrubbing ? 1 : 0,
      duration: 150,
      useNativeDriver: false,
    }).start();
  }, [isScrubbing, activeAnim]);

  const barHeight = activeAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [2, 4],
  });

  const thumbSize = activeAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [5, 10],
  });

  const thumbRadius = activeAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [2, 6],
  });

  const barTop = activeAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [9, 8],
  });

  const thumbTop = activeAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [7.5, 5],
  });

  const thumbMarginLeft = activeAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [2.5, -5],
  });

  useEffect(() => {
    if (!player) return;

    const updateProgress = () => {
      if (isScrubbing) return;

      try {
        const current = player.currentTime ?? 0;
        const d = player.duration ?? 0;
        setDuration(d);
        if (d > 0) {
          setProgress(Math.max(0, Math.min(1, current / d)));
        } else {
          setProgress(0);
        }
      } catch {
        setProgress(0);
      }
    };

    const subs: any[] = [];
    try {
      subs.push(player.addListener('timeUpdate', updateProgress));
    } catch {}
    try {
      subs.push(
        player.addListener('playingChange', () =>
          setTimeout(updateProgress, 60)
        )
      );
    } catch {}
    try {
      subs.push(
        player.addListener('statusChange', () =>
          setTimeout(updateProgress, 60)
        )
      );
    } catch {}

    const poll = setInterval(updateProgress, 250);
    updateProgress();

    return () => {
      subs.forEach((s) => {
        try {
          s?.remove?.();
        } catch {}
      });
      clearInterval(poll);
    };
  }, [player, isScrubbing]);

  const seekFromX = useCallback((x: number) => {
    const w = barWidthRef.current;
    const d = durationRef.current;
    if (w <= 0 || d <= 0) return;

    const ratio = Math.max(0, Math.min(1, x / w));
    const targetTime = ratio * d;

    setProgress(ratio);

    try {
      playerRef.current.currentTime = targetTime;
    } catch {}
  }, []);

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onStartShouldSetPanResponderCapture: () => true,
        onMoveShouldSetPanResponderCapture: () => true,
        onPanResponderTerminationRequest: () => false,

        onPanResponderGrant: (evt: GestureResponderEvent) => {
          setIsScrubbing(true);
          try {
            wasPlayingRef.current = !!playerRef.current?.playing;
            playerRef.current?.pause?.();
          } catch {}

          const x = evt.nativeEvent.locationX;
          seekFromX(x);
        },

        onPanResponderMove: (evt) => {
          const x = evt.nativeEvent.locationX;
          seekFromX(x);
        },

        onPanResponderRelease: (evt) => {
          const x = evt.nativeEvent.locationX;
          seekFromX(x);
          setIsScrubbing(false);

          if (wasPlayingRef.current) {
            try {
              playerRef.current?.play?.();
            } catch {}
          }
        },

        onPanResponderTerminate: () => {
          setIsScrubbing(false);
          if (wasPlayingRef.current) {
            try {
              playerRef.current?.play?.();
            } catch {}
          }
        },
      }),
    [seekFromX]
  );

  if (!isPlaying && progress === 0 && !isScrubbing) return null;

  const currentSeconds = progress * duration;

  return (
    <View style={styles.videoProgressBarWrapper}>
      <View style={styles.videoProgressTimeRow}>
        <Text style={styles.videoProgressTimeText}>
          {formatTime(currentSeconds)}
        </Text>
        <Text style={styles.videoProgressTimeText}>
          {formatTime(duration)}
        </Text>
      </View>

      <View
        style={styles.videoProgressBarContainer}
        onLayout={(e) => setBarWidth(e.nativeEvent.layout.width)}
        {...panResponder.panHandlers}
      >
        <Animated.View
          style={[
            styles.videoProgressBarTrack,
            { top: barTop, height: barHeight },
          ]}
        />

        <Animated.View
          style={[
            styles.videoProgressBarFill,
            {
              top: barTop,
              height: barHeight,
              width: `${progress * 100}%`,
            },
          ]}
        />

        <Animated.View
          style={[
            styles.videoProgressBarThumb,
            {
              top: thumbTop,
              width: thumbSize,
              height: thumbSize,
              borderRadius: thumbRadius,
              marginLeft: thumbMarginLeft,
              left: `${progress * 100}%`,
            },
          ]}
        />
      </View>
    </View>
  );
}

// ============================================================
// VIDEO ITEM
// ============================================================
interface VideoItemProps {
  url: string;
  width: number;
  height: number;
  isCurrent: boolean;
  isVisible: boolean;
  onPlayingChange: (playing: boolean) => void;
  onReadyChange: (isLoading: boolean) => void;
  onPlayerReady: (player: any) => void;
  fillMode?: 'contain' | 'cover';
}

const VideoItem = memo(
  function VideoItem({
    url,
    width,
    height,
    isCurrent,
    isVisible,
    onPlayingChange,
    onReadyChange,
    onPlayerReady,
    fillMode = 'contain',
  }: VideoItemProps) {
    const [isPlaying, setIsPlaying] = useState(false);
    const [hasEnded, setHasEnded] = useState(false);
    const [videoAspect, setVideoAspect] = useState<number | null>(null);

    const player = useVideoPlayer(url || '', (p) => {
      p.loop = false;
      p.muted = false;
    });

    useEffect(() => {
      if (player && onPlayerReady) onPlayerReady(player);
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [player]);

    useEffect(() => {
      onReadyChange(true);
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [url]);

    useEffect(() => {
      if (!player) return;

      const playingSub = player.addListener('playingChange', (payload) => {
        const playing = !!payload.isPlaying;
        setIsPlaying(playing);
        onPlayingChange(playing);
      });

      const statusSub = player.addListener('statusChange', (payload: any) => {
        const status = payload?.status;

        if (status === 'readyToPlay') {
          onReadyChange(false);

          try {
            if (!player.playing && (player.currentTime ?? 0) > 0) {
              const current = player.currentTime ?? 0;
              const duration = player.duration ?? 0;
              if (duration > 0 && current >= duration - 0.25) {
                setHasEnded(true);
              }
            }
          } catch {}
        }

        if (payload?.error) {
          onReadyChange(false);
          console.warn('[VideoItem] player error:', payload.error);
        }
      });

      let endSub: any = null;
      try {
        endSub = player.addListener('playToEnd', () => {
          setHasEnded(true);
          setIsPlaying(false);
          onPlayingChange(false);
        });
      } catch {}

      return () => {
        playingSub.remove();
        statusSub.remove();
        endSub?.remove?.();
      };
    }, [player, onPlayingChange, onReadyChange]);

    useEffect(() => {
      if (!player) return;

      const iv = setInterval(() => {
        try {
          const track = (player as any).videoTrack;
          if (track?.size?.width && track?.size?.height) {
            setVideoAspect(track.size.width / track.size.height);
            clearInterval(iv);
          }
        } catch {}
      }, 250);

      return () => clearInterval(iv);
    }, [player]);

    useEffect(() => {
      if (!player) return;

      const shouldPlay = isCurrent && isVisible;

      const applyPlayState = () => {
        try {
          if (shouldPlay) {
            setHasEnded(false);
            player.play();
          } else {
            player.pause();
            try {
              player.currentTime = 0;
            } catch {}
            setHasEnded(false);
            setIsPlaying(false);
            onPlayingChange(false);
          }
        } catch (err) {
          console.warn('[VideoItem] play/pause failed:', err);
        }
      };

      applyPlayState();
    }, [isCurrent, isVisible, player, onPlayingChange]);

    const handleToggle = useCallback(
      (e?: any) => {
        if (e && typeof e.stopPropagation === 'function') {
          e.stopPropagation();
        }
        if (!player) return;

        try {
          if (isPlaying) {
            player.pause();
          } else {
            if (hasEnded) {
              try {
                player.currentTime = 0;
              } catch {}
              setHasEnded(false);
            }
            player.play();
          }
        } catch (err) {
          console.warn('[VideoItem] toggle failed:', err);
        }
      },
      [isPlaying, hasEnded, player]
    );

    const containerAspect = width / height;
    const effectiveAspect = videoAspect ?? containerAspect;
    let videoW = width;
    let videoH = height;
    if (effectiveAspect > containerAspect) {
      videoW = width;
      videoH = width / effectiveAspect;
    } else {
      videoH = height;
      videoW = height * effectiveAspect;
    }

    const showReplayButton = hasEnded && !isPlaying;

    return (
      <View style={[styles.mediaItem, { width, height }]}>
        <View
          style={{
            width,
            height,
            justifyContent: 'center',
            alignItems: 'center',
            pointerEvents: 'box-none',
          }}
        >
          <VideoView
            player={player}
            style={{ width: videoW, height: videoH, backgroundColor: '#000' }}
            contentFit={fillMode}
            nativeControls={false}
            allowsPictureInPicture={false}
          />
        </View>

        <TouchableOpacity
          style={StyleSheet.absoluteFill}
          activeOpacity={1}
          onPress={handleToggle}
        />

        {showReplayButton && (
          <View style={[styles.videoControlsOverlay, { pointerEvents: 'none' }]}>
            <View style={styles.videoPlayButton}>
              <Ionicons
                name="refresh-circle"
                size={72}
                color="rgba(255,255,255,0.92)"
              />
            </View>
          </View>
        )}
      </View>
    );
  },
  (prev, next) =>
    prev.url === next.url &&
    prev.isCurrent === next.isCurrent &&
    prev.isVisible === next.isVisible &&
    prev.width === next.width &&
    prev.height === next.height &&
    prev.fillMode === next.fillMode
);

// ============================================================
// MEDIA OVERLAYS
// ============================================================
interface MediaOverlaysProps {
  width: number;
  height: number;
  filter?: string | null;
  textOverlays?: TextOverlayData[] | null;
  currentIndex?: number;
  naturalWidth?: number;
  naturalHeight?: number;
  isVideo?: boolean;
}

const MediaOverlays: React.FC<MediaOverlaysProps> = ({
  width,
  height,
  filter,
  textOverlays,
  currentIndex = 0,
  naturalWidth,
  naturalHeight,
  isVideo = false,
}) => {
  const tint = filter ? FILTER_TINTS[filter] ?? null : null;

  const visibleOverlays = useMemo(() => {
    if (!Array.isArray(textOverlays) || textOverlays.length === 0) return [];
    return textOverlays.filter((o) => {
      const idx = typeof o.imageIndex === 'number' ? o.imageIndex : 0;
      return idx === currentIndex;
    });
  }, [textOverlays, currentIndex]);

  const rect = useMemo(() => {
    if (isVideo) {
      return { left: 0, top: 0, width, height };
    }
    return computeContainedRect(width, height, naturalWidth, naturalHeight);
  }, [width, height, naturalWidth, naturalHeight, isVideo]);

  if (!tint && visibleOverlays.length === 0) return null;

  return (
    <View
      style={[
        StyleSheet.absoluteFill,
        styles.overlayLayer,
        { pointerEvents: 'none' },
      ]}
    >
      {tint && (
        <View style={[StyleSheet.absoluteFill, { backgroundColor: tint }]} />
      )}

      {visibleOverlays.map((overlay) => {
        const isDarkText = overlay.color === '#000000';
        const scale = overlay.scale ?? 1;
        const opacity = overlay.opacity ?? 1;
        const rotation = overlay.rotation ?? 0;
        const fontWeight = overlay.fontWeight ?? '800';
        const fontStyle = overlay.fontStyle ?? 'normal';
        const textDecorationLine = overlay.textDecorationLine ?? 'none';
        const letterSpacing = overlay.letterSpacing ?? 0;
        const lineHeightMultiplier = overlay.lineHeight ?? 1.2;
        const showShadow = overlay.shadow !== false && !overlay.backgroundColor;
        const textAlign = overlay.textAlign ?? 'center';

        return (
          <View
            key={overlay.id}
            style={[
              styles.savedOverlayWrapper,
              {
                left: rect.left + overlay.x * rect.width,
                top: rect.top + overlay.y * rect.height,
                opacity,
                transform: [{ scale }, { rotate: `${rotation}deg` }],
                backgroundColor: overlay.backgroundColor || 'transparent',
                borderRadius: overlay.backgroundColor ? 8 : 0,
                paddingHorizontal: overlay.backgroundColor ? 8 : 6,
                paddingVertical: 4,
              },
            ]}
          >
            <Text
              style={[
                styles.savedOverlayText,
                {
                  color: overlay.color,
                  fontSize: overlay.fontSize,
                  fontFamily: overlay.fontFamily || 'System',
                  fontWeight,
                  fontStyle,
                  textDecorationLine,
                  letterSpacing,
                  lineHeight: overlay.fontSize * lineHeightMultiplier,
                  textAlign,
                  textShadowColor: showShadow
                    ? isDarkText
                      ? 'rgba(255,255,255,0.7)'
                      : 'rgba(0,0,0,0.65)'
                    : 'transparent',
                  textShadowRadius: showShadow ? 6 : 0,
                  textShadowOffset: showShadow
                    ? { width: 0, height: 2 }
                    : { width: 0, height: 0 },
                },
              ]}
            >
              {overlay.text}
            </Text>
          </View>
        );
      })}
    </View>
  );
};

// ============================================================
// SAFE TAB BAR HEIGHT HOOK
// ============================================================
function useSafeTabBarHeight(): number {
  try {
    // eslint-disable-next-line react-hooks/rules-of-hooks
    return useBottomTabBarHeight();
  } catch {
    return 0;
  }
}

// ============================================================
// MAIN COMPONENT
// ============================================================
export function SceneRenderer({
  media,
  onSceneChange,
  onShare,
  onSave,
  onShowMore,
  onBehavioralEvent,
  onInboxPress,
  onCheckoutPress,
  showInboxButton = true,
  onMediaLoadStateChange,
  onNaturalSize,
  fillMode = 'contain',
  width = screenWidth,
  height = 600,
  autoPlay: _autoPlay,
  autoPlayInterval: _autoPlayInterval,
  resetKey,
  isDesktop = false,
  bottomOffset = 0,
  useExplicitBottomOffset = false,
  title = 'Product',
  price = 0,
  priceType = 'fixed',
  currency = 'UGX',
  userName = 'User',
  userAvatar = null,
  userIsVerified = false,
  description = null,
  rating = null,
  area = null,
  inStock = true,
  type = 'product',
  providerName = '',
  providerId = '',
  providerType = 'individual',
  createdAt,
  isVisible = true,
  filter = null,
  textOverlays = null,
}: Props) {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [dotPulse] = useState(new Animated.Value(0));
  const [isExpanded, setIsExpanded] = useState(false);
  const [commerceMenuOpen, setCommerceMenuOpen] = useState(false);
  const [isVideoPlaying, setIsVideoPlaying] = useState(false);

  const [activeVideoPlayer, setActiveVideoPlayer] = useState<any>(null);

  const [mediaLoadingMap, setMediaLoadingMap] = useState<
    Record<number, boolean>
  >({});

  const [activeImageNaturalSize, setActiveImageNaturalSize] = useState<{
    width: number;
    height: number;
  } | null>(null);

  const flatListRef = useRef<FlatList<MediaItem>>(null);
  const sceneStartTimeRef = useRef<number>(Date.now());
  const lastReportedIndexRef = useRef(0);
  const lastScrollIndexRef = useRef(0);
  const scrollEndTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const insets = useSafeAreaInsets();
  const tabBarHeight = useSafeTabBarHeight();

  const SCENE_INFO_GAP = 16;

  const computedBottomOffset = useExplicitBottomOffset
    ? bottomOffset
    : (tabBarHeight > 0
        ? tabBarHeight + SCENE_INFO_GAP
        : insets.bottom + 40) + bottomOffset;

  const safeMedia =
    media && media.length > 0
      ? media
      : [
          {
            type: 'image' as const,
            url: 'https://via.placeholder.com/400x400/1A1A2E/8A8AAE?text=No+Image',
          },
        ];

  useEffect(() => {
    setCommerceMenuOpen(false);
  }, [resetKey]);
  const totalItems = safeMedia.length;

  const currentMedia = safeMedia[currentIndex];
  const currentIsVideo = currentMedia?.type === 'video';

  const effectivePriceType = resolveEffectivePriceType(priceType, price);

  const getPriceBadge = (): { label: string; color: string } => {
    switch (effectivePriceType) {
      case 'negotiable':
        return { label: 'Negotiable', color: '#F1C40F' };
      case 'starting_from':
        return { label: 'Starting From', color: '#2ECC71' };
      case 'free':
        return { label: 'Free', color: '#2ECC71' };
      case 'showcase':
        return { label: 'Showcase', color: '#6C5CE7' };
      case 'fixed':
      default:
        return { label: 'Fixed', color: '#4A7DFF' };
    }
  };

  const priceBadge = getPriceBadge();
  const timeAgo = formatTimeAgo(createdAt);
  const displayName = userName || 'User';

  useEffect(() => {
    setActiveImageNaturalSize(null);
  }, [currentIndex, resetKey]);

  // ============================================================
  // IMAGE PREFETCH
  // ============================================================
  useEffect(() => {
    const cancelledFlags: { [idx: number]: boolean } = {};

    safeMedia.forEach((item, idx) => {
      if (item.type !== 'image') return;

      setMediaLoadingMap((prev) =>
        prev[idx] === undefined ? { ...prev, [idx]: true } : prev
      );

      cancelledFlags[idx] = false;

      Image.prefetch(item.url)
        .then(() => {
          if (!cancelledFlags[idx]) {
            setMediaLoadingMap((prev) => ({ ...prev, [idx]: false }));
          }
        })
        .catch(() => {
          if (!cancelledFlags[idx]) {
            setMediaLoadingMap((prev) => ({ ...prev, [idx]: false }));
          }
        });
    });

    return () => {
      Object.keys(cancelledFlags).forEach((k) => {
        cancelledFlags[Number(k)] = true;
      });
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [safeMedia]);

  useEffect(() => {
    if (!onMediaLoadStateChange) return;
    const isLoading = mediaLoadingMap[currentIndex] === true;
    onMediaLoadStateChange(isLoading);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentIndex, mediaLoadingMap, onMediaLoadStateChange]);

  // ============================================================
  // ✅ REPORT NATURAL SIZE UPWARD
  // ============================================================
  useEffect(() => {
    if (!onNaturalSize) return;

    const current = safeMedia[currentIndex];
    if (!current) {
      onNaturalSize(null);
      return;
    }

    if (current.type === 'image') {
      if (
        activeImageNaturalSize?.width &&
        activeImageNaturalSize?.height
      ) {
        onNaturalSize({
          width: activeImageNaturalSize.width,
          height: activeImageNaturalSize.height,
        });
      } else {
        onNaturalSize(null);
      }
    } else if (current.type === 'video') {
      onNaturalSize(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    currentIndex,
    activeImageNaturalSize?.width,
    activeImageNaturalSize?.height,
    onNaturalSize,
  ]);

  const handleVideoReady = useCallback(
    (index: number, isLoading: boolean) => {
      setMediaLoadingMap((prev) => {
        if (prev[index] === isLoading) return prev;
        return { ...prev, [index]: isLoading };
      });
    },
    []
  );

  useEffect(() => {
    if (!currentIsVideo) {
      setActiveVideoPlayer(null);
      setIsVideoPlaying(false);
    }
  }, [currentIsVideo]);

  const emitBehavioralEvent = useCallback(
    (event: BehavioralEvent) => {
      if (onBehavioralEvent) onBehavioralEvent(event);
      if (__DEV__) console.log('📊 Behavioral Event:', event);
    },
    [onBehavioralEvent]
  );

  const trackSceneView = useCallback(
    (index: number, source: NavigationSource = 'swipe') => {
      const timeSpent = Date.now() - sceneStartTimeRef.current;
      emitBehavioralEvent({
        type: 'scene_view',
        sceneIndex: index,
        sceneType: 'media',
        timeSpent,
        source,
      });
      sceneStartTimeRef.current = Date.now();
    },
    [emitBehavioralEvent]
  );

  const goToNextMedia = useCallback(
    (source: NavigationSource = 'tap') => {
      if (totalItems <= 1) return;
      trackSceneView(currentIndex, source);
      const nextIndex = (currentIndex + 1) % totalItems;
      setCurrentIndex(nextIndex);
      lastReportedIndexRef.current = nextIndex;
      lastScrollIndexRef.current = nextIndex;
      onSceneChange?.(nextIndex, source);
      dotPulse.setValue(0);
      flatListRef.current?.scrollToIndex({ index: nextIndex, animated: true });
    },
    [currentIndex, totalItems, onSceneChange, trackSceneView, dotPulse]
  );

  const goToPreviousMedia = useCallback(
    (source: NavigationSource = 'tap') => {
      if (totalItems <= 1) return;
      trackSceneView(currentIndex, source);
      const prevIndex = (currentIndex - 1 + totalItems) % totalItems;
      setCurrentIndex(prevIndex);
      lastReportedIndexRef.current = prevIndex;
      lastScrollIndexRef.current = prevIndex;
      onSceneChange?.(prevIndex, source);
      dotPulse.setValue(0);
      flatListRef.current?.scrollToIndex({ index: prevIndex, animated: true });
    },
    [currentIndex, totalItems, onSceneChange, trackSceneView, dotPulse]
  );

  const goToMedia = useCallback(
    (index: number, source: NavigationSource = 'tap') => {
      if (totalItems <= 1) return;
      if (index === currentIndex) return;
      trackSceneView(currentIndex, source);
      setCurrentIndex(index);
      lastReportedIndexRef.current = index;
      lastScrollIndexRef.current = index;
      onSceneChange?.(index, source);
      dotPulse.setValue(0);
      flatListRef.current?.scrollToIndex({ index, animated: true });
    },
    [currentIndex, totalItems, onSceneChange, trackSceneView, dotPulse]
  );

  const commitScrollIndex = useCallback(
    (newIndex: number, source: NavigationSource = 'swipe') => {
      if (newIndex < 0 || newIndex >= totalItems) return;
      if (newIndex === lastReportedIndexRef.current) return;

      trackSceneView(lastReportedIndexRef.current, source);
      lastReportedIndexRef.current = newIndex;
      setCurrentIndex(newIndex);
      onSceneChange?.(newIndex, source);
      dotPulse.setValue(0);
      sceneStartTimeRef.current = Date.now();
    },
    [totalItems, onSceneChange, trackSceneView, dotPulse]
  );

  const handleScroll = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      const offsetX = event.nativeEvent.contentOffset.x;
      const newIndex = Math.round(offsetX / width);

      lastScrollIndexRef.current = newIndex;

      if (scrollEndTimerRef.current) {
        clearTimeout(scrollEndTimerRef.current);
      }

      scrollEndTimerRef.current = setTimeout(() => {
        commitScrollIndex(lastScrollIndexRef.current, 'swipe');
        scrollEndTimerRef.current = null;
      }, 80);
    },
    [width, commitScrollIndex]
  );

  const handleMomentumScrollEnd = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      if (scrollEndTimerRef.current) {
        clearTimeout(scrollEndTimerRef.current);
        scrollEndTimerRef.current = null;
      }
      const offsetX = event.nativeEvent.contentOffset.x;
      const newIndex = Math.round(offsetX / width);
      commitScrollIndex(newIndex, 'swipe');
    },
    [width, commitScrollIndex]
  );

  useEffect(() => {
    return () => {
      if (scrollEndTimerRef.current) {
        clearTimeout(scrollEndTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    dotPulse.setValue(0);
    const anim = Animated.loop(
      Animated.sequence([
        Animated.timing(dotPulse, {
          toValue: 1,
          duration: 1600,
          useNativeDriver: false,
        }),
        Animated.timing(dotPulse, {
          toValue: 0,
          duration: 1600,
          useNativeDriver: false,
        }),
      ])
    );
    anim.start();
    return () => anim.stop();
  }, [currentIndex, dotPulse]);

  useEffect(() => {
    setCurrentIndex(0);
    lastReportedIndexRef.current = 0;
    lastScrollIndexRef.current = 0;
    dotPulse.setValue(0);
    onSceneChange?.(0, 'tap');
    sceneStartTimeRef.current = Date.now();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resetKey, totalItems]);

  const renderMediaItem = useCallback(
    ({ item, index }: { item: MediaItem; index: number }) => {
      const isCurrent = index === currentIndex;

      if (item.type === 'video') {
        return (
          <VideoItem
            url={item.url}
            width={width}
            height={height}
            isCurrent={isCurrent}
            isVisible={isVisible}
            fillMode={fillMode}
            onPlayingChange={(playing) => {
              setIsVideoPlaying(playing);
            }}
            onReadyChange={(isLoading) => handleVideoReady(index, isLoading)}
            onPlayerReady={(p) => {
              if (isCurrent) setActiveVideoPlayer(p);
            }}
          />
        );
      }

      return (
        <View style={[styles.mediaItem, { width, height }]}>
          <Image
            source={{ uri: item.url }}
            style={[styles.mediaImage, { width, height }]}
            // ✅ Fill mode is supplied by the parent. 'contain' when
            // the box matches the media's aspect (no crop, no
            // letterbox); 'cover' as a safety net while the aspect
            // is still being resolved.
            resizeMode={fillMode}
            onLoad={(e: any) => {
              if (isCurrent) {
                const src = e?.nativeEvent?.source;
                if (src?.width && src?.height) {
                  setActiveImageNaturalSize({
                    width: src.width,
                    height: src.height,
                  });
                }
              }
              setMediaLoadingMap((prev) =>
                prev[index] === false ? prev : { ...prev, [index]: false }
              );
            }}
            onError={() =>
              setMediaLoadingMap((prev) =>
                prev[index] === false ? prev : { ...prev, [index]: false }
              )
            }
          />
        </View>
      );
    },
    [width, height, currentIndex, isVisible, handleVideoReady, fillMode]
  );

  const shouldShowSeeDetails = description && description.length > 100;
  const displayDescription = isExpanded
    ? description
    : description
    ? description.slice(0, 100) + (description.length > 100 ? '...' : '')
    : '';

  const displayPrice =
    effectivePriceType === 'free'
      ? 'Free'
      : effectivePriceType === 'showcase'
      ? 'Showcase'
      : effectivePriceType === 'starting_from'
      ? `From ${currency} ${(price || 0).toLocaleString()}`
      : `${currency} ${(price || 0).toLocaleString()}`;

  const canCheckout =
    !!onCheckoutPress &&
    price > 0 &&
    effectivePriceType !== 'free' &&
    effectivePriceType !== 'showcase';
  const canNegotiate =
    !!onInboxPress && effectivePriceType === 'negotiable';
  const showCommerceActions =
    showInboxButton && (canCheckout || canNegotiate);

  return (
    <View style={[styles.container, { width, height }]}>
      <FlatList
        ref={flatListRef}
        data={safeMedia}
        renderItem={renderMediaItem}
        keyExtractor={(item, index) => `media-${index}`}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onScroll={handleScroll}
        onScrollEndDrag={handleMomentumScrollEnd}
        onMomentumScrollEnd={handleMomentumScrollEnd}
        scrollEventThrottle={16}
        getItemLayout={(data, index) => ({
          length: width,
          offset: width * index,
          index,
        })}
        initialScrollIndex={0}
        style={styles.carousel}
        removeClippedSubviews={false}
        decelerationRate="fast"
        directionalLockEnabled
        nestedScrollEnabled
        disableIntervalMomentum
        {...(Platform.OS === 'web' ? { pagingEnabled: true } : {})}
      />

      <MediaOverlays
        width={width}
        height={height}
        filter={filter}
        textOverlays={textOverlays}
        currentIndex={currentIndex}
        naturalWidth={activeImageNaturalSize?.width}
        naturalHeight={activeImageNaturalSize?.height}
        isVideo={currentIsVideo}
      />

      {totalItems > 1 && !currentIsVideo && isDesktop && (
        <View style={[styles.tapContainer, { pointerEvents: 'box-none' }]}>
          <TouchableOpacity
            style={styles.tapArea}
            onPress={() => {
              if (currentIndex > 0) {
                goToPreviousMedia('tap');
              }
            }}
            activeOpacity={0.3}
          />
          <TouchableOpacity
            style={styles.tapArea}
            onPress={() => {
              if (currentIndex < totalItems - 1) {
                goToNextMedia('tap');
              }
            }}
            activeOpacity={0.3}
          />
        </View>
      )}

      <LinearGradient
        colors={[
          'rgba(0,0,0,0)',
          'rgba(0,0,0,0.35)',
          'rgba(0,0,0,0.75)',
          'rgba(0,0,0,0.92)',
        ]}
        locations={[0, 0.35, 0.7, 1]}
        start={{ x: 0.5, y: 0 }}
        end={{ x: 0.5, y: 1 }}
        style={[
          styles.infoScrim,
          { height: Math.max(260, height * 0.55), pointerEvents: 'none' },
        ]}
      />

      {commerceMenuOpen && (
        <TouchableOpacity
          style={styles.commerceBackdrop}
          activeOpacity={1}
          onPress={() => setCommerceMenuOpen(false)}
          accessibilityLabel="Close purchase actions"
        />
      )}

      <View
        style={[styles.bottomContainer, { bottom: computedBottomOffset }]}
      >
        {showCommerceActions && (
          <View style={styles.commerceActions}>
            {commerceMenuOpen && (
              <View style={styles.commerceMenu}>
                <Text style={styles.commerceMenuHeader}>Actions</Text>
                {canCheckout && (
                  <TouchableOpacity
                    style={styles.commerceMenuAction}
                    onPress={() => {
                      setCommerceMenuOpen(false);
                      onCheckoutPress?.();
                    }}
                    activeOpacity={0.75}
                  >
                    <View style={[styles.commerceMenuIcon, styles.commerceMenuIconPrimary]}>
                      <Ionicons name="wallet-outline" size={18} color="#4A7DFF" />
                    </View>
                    <View style={styles.commerceMenuLabels}>
                      <Text style={styles.commerceMenuText}>Checkout</Text>
                      <Text style={styles.commerceMenuSubtext}>Buy this item now</Text>
                    </View>
                    <Ionicons name="chevron-forward" size={16} color="rgba(255,255,255,0.35)" />
                  </TouchableOpacity>
                )}
                {canCheckout && canNegotiate && <View style={styles.commerceMenuDivider} />}
                {canNegotiate && (
                  <TouchableOpacity
                    style={styles.commerceMenuAction}
                    onPress={() => {
                      setCommerceMenuOpen(false);
                      onInboxPress?.();
                    }}
                    activeOpacity={0.75}
                  >
                    <View style={[styles.commerceMenuIcon, styles.commerceMenuIconAccent]}>
                      <Ionicons name="chatbubble-ellipses-outline" size={18} color="#2ECC71" />
                    </View>
                    <View style={styles.commerceMenuLabels}>
                      <Text style={styles.commerceMenuText}>Negotiate</Text>
                      <Text style={styles.commerceMenuSubtext}>Message the seller</Text>
                    </View>
                    <Ionicons name="chevron-forward" size={16} color="rgba(255,255,255,0.35)" />
                  </TouchableOpacity>
                )}
              </View>
            )}
            <TouchableOpacity
              style={[styles.commerceTrigger, commerceMenuOpen && styles.commerceTriggerActive]}
              onPress={() => setCommerceMenuOpen((isOpen) => !isOpen)}
              activeOpacity={0.85}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              accessibilityRole="button"
              accessibilityLabel={commerceMenuOpen ? 'Close purchase actions' : 'Purchase actions'}
            >
              <Ionicons
                name={commerceMenuOpen ? 'close' : 'pricetags-outline'}
                size={22}
                color="#FFFFFF"
              />
            </TouchableOpacity>
          </View>
        )}

        <View style={styles.dotsContainer}>
          {safeMedia.map((_, index) => {
            const isActive = index === currentIndex;
            return (
              <TouchableOpacity
                key={index}
                style={styles.dotWrapper}
                onPress={() => {
                  goToMedia(index, 'tap');
                }}
                activeOpacity={0.8}
              >
                {isActive ? (
                  <Animated.View
                    style={[
                      styles.dot,
                      styles.dotActive,
                      {
                        width: dotPulse.interpolate({
                          inputRange: [0, 1],
                          outputRange: [22, 26],
                        }),
                      },
                    ]}
                  />
                ) : (
                  <View style={[styles.dot, styles.dotInactive]} />
                )}
              </TouchableOpacity>
            );
          })}
        </View>

        <View style={styles.infoPanel}>
          <Text style={styles.title} numberOfLines={1}>
            {title}
          </Text>

          <View style={styles.priceRow}>
            <Text style={styles.price}>{displayPrice}</Text>
            <View
              style={[
                styles.priceBadge,
                { backgroundColor: priceBadge.color + '20' },
              ]}
            >
              <Text
                style={[styles.priceBadgeText, { color: priceBadge.color }]}
              >
                {priceBadge.label}
              </Text>
            </View>
          </View>

          <View style={styles.userRow}>
            <Text style={styles.userName} numberOfLines={1}>
              {displayName}
            </Text>
            {userIsVerified && (
              <Ionicons
                name="checkmark-circle"
                size={14}
                color="#4A7DFF"
                style={styles.verifiedIcon}
              />
            )}
            {timeAgo && <Text style={styles.timeAgo}>�?� {timeAgo}</Text>}
          </View>

          {description && (
            <View style={styles.descriptionContainer}>
              <Text
                style={styles.description}
                numberOfLines={isExpanded ? undefined : 2}
              >
                {displayDescription}
              </Text>
              {shouldShowSeeDetails && (
                <TouchableOpacity
                  onPress={() => setIsExpanded(!isExpanded)}
                  activeOpacity={0.7}
                >
                  <Text style={styles.seeMoreText}>
                    {isExpanded ? 'See Less' : 'See More'}
                  </Text>
                </TouchableOpacity>
              )}
            </View>
          )}

          {currentIsVideo && activeVideoPlayer && (
            <VideoProgressBar
              player={activeVideoPlayer}
              isPlaying={isVideoPlaying}
            />
          )}
        </View>

      </View>

      <View style={styles.sceneCounter}>
        <Text style={styles.sceneCounterText}>
          {currentIndex + 1} / {totalItems}
        </Text>
      </View>
    </View>
  );
}

// ============================================================
// STYLES
// ============================================================
const styles = StyleSheet.create({
  container: {
    backgroundColor: '#010102',
    borderRadius: 0,
    overflow: 'hidden',
    position: 'relative',
  },
  carousel: { flex: 1 },
  mediaItem: {
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#030305',
  },
  mediaImage: { backgroundColor: '#000000' },
  videoControlsOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    justifyContent: 'center',
    alignItems: 'center',
  },
  videoPlayButton: {
    alignItems: 'center',
    justifyContent: 'center',
  },

  videoProgressBarWrapper: {
    marginTop: 10,
    width: '100%',
  },
  videoProgressTimeRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  videoProgressTimeText: {
    color: 'rgba(255,255,255,0.75)',
    fontSize: 11,
    fontWeight: '500',
    fontVariant: ['tabular-nums'],
    textShadowColor: 'rgba(0,0,0,0.85)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },

  videoProgressBarContainer: {
    height: 20,
    width: '100%',
    position: 'relative',
  },
  videoProgressBarTrack: {
    position: 'absolute',
    left: 0,
    right: 0,
    backgroundColor: 'rgba(255, 255, 255, 0.3)',
    borderRadius: 2,
  },
  videoProgressBarFill: {
    position: 'absolute',
    left: 0,
    backgroundColor: '#FFFFFF',
    borderRadius: 2,
  },
  videoProgressBarThumb: {
    position: 'absolute',
    backgroundColor: '#FFFFFF',
    boxShadow: '0px 1px 2px rgba(0, 0, 0, 0.4)',
    elevation: 3,
  },

  overlayLayer: {
    zIndex: 15,
  },
  savedOverlayWrapper: {
    position: 'absolute',
  },
  savedOverlayText: {
    fontWeight: '800',
  },

  tapContainer: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'row',
    zIndex: 10,
  },
  tapArea: { flex: 1, height: '100%' },

  infoScrim: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 20,
  },
  bottomContainer: {
    position: 'absolute',
    left: 0,
    right: 0,
    zIndex: 25,
    paddingHorizontal: 20,
  },
  dotsContainer: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
    marginBottom: 8,
  },
  commerceBackdrop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  commerceActions: {
    alignSelf: 'stretch',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
    zIndex: 30,
  },
  commerceTrigger: {
    alignItems: 'center',
    justifyContent: 'center',
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: 'rgba(18,22,29,0.94)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.16)',
    shadowColor: '#000000',
    shadowOpacity: 0.35,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
    elevation: 10,
  },
  commerceTriggerActive: {
    backgroundColor: 'rgba(74,125,255,0.96)',
    borderColor: 'rgba(255,255,255,0.4)',
  },
  commerceMenu: {
    position: 'absolute',
    bottom: 62,
    left: '50%',
    width: 240,
    marginLeft: -120,
    paddingVertical: 8,
    paddingHorizontal: 8,
    borderRadius: 18,
    backgroundColor: 'rgba(14,17,22,0.98)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
    shadowColor: '#000000',
    shadowOpacity: 0.45,
    shadowRadius: 22,
    shadowOffset: { width: 0, height: 10 },
    elevation: 14,
  },
  commerceMenuHeader: {
    color: 'rgba(255,255,255,0.45)',
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1,
    textTransform: 'uppercase',
    paddingHorizontal: 10,
    paddingTop: 4,
    paddingBottom: 8,
  },
  commerceMenuAction: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 56,
    paddingHorizontal: 10,
    borderRadius: 12,
  },
  commerceMenuIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  commerceMenuIconPrimary: {
    backgroundColor: 'rgba(74,125,255,0.16)',
  },
  commerceMenuIconAccent: {
    backgroundColor: 'rgba(46,204,113,0.16)',
  },
  commerceMenuLabels: {
    flex: 1,
  },
  commerceMenuText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '600',
  },
  commerceMenuSubtext: {
    color: 'rgba(255,255,255,0.5)',
    fontSize: 11,
    marginTop: 1,
  },
  commerceMenuDivider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: 'rgba(255,255,255,0.1)',
    marginHorizontal: 10,
  },
  dotWrapper: { paddingHorizontal: 4, paddingVertical: 6 },
  dot: {
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(255,255,255,0.3)',
  },
  dotActive: { backgroundColor: '#FFFFFF' },
  dotInactive: { width: 8 },
  infoPanel: {
    alignSelf: 'stretch',
    paddingBottom: 0,
  },
  title: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: '700',
    maxWidth: '88%',
    textShadowColor: 'rgba(0,0,0,0.85)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 4,
  },
  priceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 2,
  },
  price: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: '700',
    textShadowColor: 'rgba(0,0,0,0.85)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 3,
  },
  priceBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.15)',
  },
  priceBadgeText: {
    fontSize: 10,
    fontWeight: '600',
    letterSpacing: 0.3,
  },

  userRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 4,
    maxWidth: '92%',
    flexWrap: 'nowrap',
  },
  userName: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '500',
    textShadowColor: 'rgba(0,0,0,0.85)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 3,
    flexShrink: 1,
  },
  verifiedIcon: {
    marginLeft: 4,
    flexShrink: 0,
    textShadowColor: 'rgba(0,0,0,0.85)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  timeAgo: {
    color: 'rgba(255,255,255,0.7)',
    fontSize: 12,
    marginLeft: 4,
    textShadowColor: 'rgba(0,0,0,0.85)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
    flexShrink: 0,
  },

  descriptionContainer: {
    marginTop: 6,
    maxWidth: '85%',
    alignSelf: 'flex-start',
    paddingRight: 8,
  },
  description: {
    color: 'rgba(255,255,255,0.9)',
    fontSize: 13,
    lineHeight: 18,
    textShadowColor: 'rgba(0,0,0,0.85)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  seeMoreText: {
    color: '#4A7DFF',
    fontSize: 13,
    fontWeight: '600',
    marginTop: 4,
    textShadowColor: 'rgba(0,0,0,0.85)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },

  sceneCounter: {
    position: 'absolute',
    bottom: 12,
    right: 12,
    backgroundColor: 'rgba(0,0,0,0.7)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
    zIndex: 15,
  },
  sceneCounterText: {
    color: 'rgba(255,255,255,0.8)',
    fontSize: 11,
    fontWeight: '500',
  },
  inStock: { color: '#2ECC71' },
  outOfStock: { color: '#E74C3C' },
  available: { color: '#2ECC71' },
  unavailable: { color: '#E74C3C' },
});