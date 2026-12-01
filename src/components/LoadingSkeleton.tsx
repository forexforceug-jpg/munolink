// src/components/LoadingSkeleton.tsx
// Layout-matched skeleton placeholders used instead of spinners so screens keep
// their final shape while data loads. A single shared shimmer animation drives
// every bone, which keeps things light even when many placeholders are mounted.

import React, { useRef } from 'react';
import {
  View,
  StyleSheet,
  Animated,
  Easing,
  useWindowDimensions,
  ViewStyle,
  StyleProp,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';

const baseColor = '#1A1C1F';
const deepColor = '#111316';
const highlightColor = 'rgba(255, 255, 255, 0.07)';
const railColor = '#22262C';

const SHIMMER_SPAN = 900;

interface BoneProps {
  width?: number | string;
  height?: number | string;
  borderRadius?: number;
  style?: StyleProp<ViewStyle>;
  color?: string;
  direction?: string;
  colorScheme?: string;
}

/** A single shimmering bone with enhanced animation support. */
const Bone: React.FC<BoneProps> = ({
  width,
  height,
  borderRadius = 8,
  style,
  color,
  direction = 'left-to-right',
  colorScheme = 'default',
}) => {
  // Use shared shimmer animation if available, otherwise create local
  const shimmer = useRef(new Animated.Value(0)).current;

  // Start shimmer animation on first mount
  React.useEffect(() => {
    const animation = Animated.loop(
      Animated.timing(shimmer, {
        toValue: 1,
        duration: 1300,
        easing: Easing.linear,
        useNativeDriver: false,
      }),
    );
    animation.start();
    return () => animation.stop();
  }, [shimmer]);

  const colors = {
    base: color ?? baseColor,
    deep: deepColor,
    highlight: highlightColor,
    rail: railColor,
  };

  const SHIMMER_AMOUNT = 900;

  const transformX = shimmer.interpolate({
    inputRange: [0, 1],
    outputRange: [-SHIMMER_AMOUNT, SHIMMER_AMOUNT * 2],
  });

  const transformY = shimmer.interpolate({
    inputRange: [0, 1],
    outputRange: [-SHIMMER_AMOUNT, SHIMMER_AMOUNT * 2],
  });

  // Apply transform based on direction
  const transform =
    direction === 'right-to-left'
      ? [{ translateX: transformX }]
      : direction === 'top-to-bottom'
        ? [{ translateY: transformY }]
        : [{ translateX: transformX }]; // default left-to-right

  return (
    <View
      style={[
        styles.bone,
        {
          width: width as ViewStyle['width'],
          height: height as ViewStyle['height'],
          borderRadius,
          backgroundColor: color ?? baseColor,
        },
        style,
      ]}
    >
      <Animated.View
        style={[
          styles.shimmerBand,
          { transform },
        ]}
      >
        <LinearGradient
          colors={['transparent', highlightColor, 'transparent']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0 }}
          style={StyleSheet.absoluteFill}
        />
      </Animated.View>
    </View>
  );
};

/**
 * Full-screen feed skeleton that mirrors the immersive post layout: top tabs,
 * full-bleed media, bottom author/caption/price block and the right action rail.
 */
export const FeedPostSkeleton: React.FC<{ desktop?: boolean }> = ({
  desktop = false,
}) => {
  const { width, height } = useWindowDimensions();
  return (
    <View style={[styles.feedPost, { width, height }]}>
      <LinearGradient
        colors={['rgba(0,0,0,0.65)', 'transparent']}
        style={styles.feedTopFade}
        pointerEvents="none"
      />
      <View style={styles.feedTabs}>
        <Bone width={64} height={14} borderRadius={7} />
        <Bone width={54} height={14} borderRadius={7} />
        <Bone width={54} height={14} borderRadius={7} />
      </View>

      <View style={[styles.feedInfo, desktop && styles.feedInfoDesktop]}>
        <View style={styles.feedAuthorRow}>
          <SkeletonCircle size={40} color={railColor} />
          <View style={styles.feedAuthorText}>
            <Bone width={120} height={13} borderRadius={6} />
            <Bone width={78} height={10} borderRadius={5} style={styles.mt6} />
          </View>
          <Bone width={64} height={26} borderRadius={13} />
        </View>
        <Bone width="82%" height={16} borderRadius={8} style={styles.mt14} />
        <Bone width="64%" height={14} borderRadius={7} style={styles.mt6} />
        <View style={styles.feedPriceRow}>
          <Bone width={96} height={22} borderRadius={11} />
          <Bone width={72} height={30} borderRadius={15} />
        </View>
      </View>

      <View style={styles.feedRail}>
        <SkeletonCircle size={46} color={railColor} />
        {[0, 1, 2, 3].map((item) => (
          <View key={item} style={styles.feedRailItem}>
            <SkeletonCircle size={38} color={railColor} />
            <Bone width={24} height={8} borderRadius={4} style={styles.mt6} />
          </View>
        ))}
      </View>
    </View>
  );
};

/**
 * Explore grid skeleton matching the 3-column mobile / 6-column desktop grid,
 * including the filter chip row at the top.
 */
export const ExploreGridSkeleton: React.FC<{
  cols?: number;
  count?: number;
}> = ({ cols = 3, count = 12 }) => {
  const { width } = useWindowDimensions();
  const rows: number[][] = [];
  for (let i = 0; i < count; i += cols) {
    rows.push(Array.from({ length: cols }, (_, j) => i + j));
  }
  return (
    <View style={styles.exploreSkeleton}>
      <View style={styles.exploreChips}>
        {[52, 72, 60, 84, 66].map((chipWidth, index) => (
          <Bone
            key={index}
            width={chipWidth}
            height={30}
            borderRadius={15}
            style={styles.exploreChip}
          />
        ))}
      </View>
      <View style={styles.exploreGrid}>
        {rows.map((row, rowIndex) => (
          <View key={rowIndex} style={styles.exploreRow}>
            {row.map((cell) => (
              <View
                key={cell}
                style={[
                  styles.exploreCell,
                  { width: (width - 16) / cols - 4 },
                ]}
              >
                <Bone
                  width="100%"
                  height="100%"
                  borderRadius={12}
                  color={deepColor}
                />
                <View style={styles.exploreCellOverlay}>
                  <Bone width="76%" height={11} borderRadius={5} />
                  <Bone width="46%" height={9} borderRadius={4} style={styles.mt6} />
                </View>
              </View>
            ))}
          </View>
        ))}
      </View>
    </View>
  );
};

/**
 * Feed-card skeleton: mirrors a compact opportunity card (media + avatar + text).
 */
export const FeedCardSkeleton: React.FC = () => {
  const { width } = useWindowDimensions();
  return (
    <View style={[styles.feedCardContainer, { width: width - 20 }]}>
      <Bone width="100%" height={260} borderRadius={16} />
      <View style={styles.metaRow}>
        <SkeletonCircle size={34} />
        <View style={styles.textColumn}>
          <Bone width="62%" height={14} borderRadius={7} />
          <Bone width="88%" height={11} borderRadius={6} style={styles.mt6} />
        </View>
      </View>
      <View style={styles.bodyLines}>
        <Bone width="100%" height={16} borderRadius={8} />
        <Bone width="72%" height={14} borderRadius={7} />
        <Bone width="50%" height={12} borderRadius={6} />
      </View>
    </View>
  );
};

/**
 * Grid-card skeleton: mirrors an explore/catalog grid item.
 */
export const GridCardSkeleton: React.FC<{ cols?: number }> = ({ cols = 2 }) => {
  const { width } = useWindowDimensions();
  return (
    <View style={[styles.gridCardContainer, { width: width / cols - 16 }]}>
      <Bone width="100%" height={undefined} borderRadius={12} style={styles.gridMediaSkeleton} />
      <View style={styles.gridBody}>
        <Bone width="100%" height={14} borderRadius={7} />
        <Bone width="70%" height={12} borderRadius={6} />
      </View>
    </View>
  );
};

/**
 * Group of grid cards for a page-level loading state.
 */
export const GridSkeleton: React.FC<{
  cols?: number;
  count?: number;
  style?: StyleProp<ViewStyle>;
}> = ({ cols = 3, count = 9, style }) => {
  const rows: number[][] = [];
  for (let i = 0; i < count; i += cols) {
    rows.push(Array.from({ length: cols }, (_, j) => i + j));
  }
  return (
    <View style={[styles.gridSkeleton, style]}>
      {rows.map((row, rowIndex) => (
        <View key={rowIndex} style={styles.gridSkeletonRow}>
          {row.map((cell) => (
            <View key={cell} style={styles.gridSkeletonCell}>
              <Bone width="100%" height={110} borderRadius={12} />
              <Bone width="82%" height={11} borderRadius={5} style={styles.mt8} />
              <Bone width="52%" height={9} borderRadius={4} style={styles.mt6} />
            </View>
          ))}
        </View>
      ))}
    </View>
  );
};

/**
 * List-row skeleton: avatar/thumbnail + text lines for chats, results, saves.
 */
export const ListRowSkeleton: React.FC<{ lines?: number; avatarSize?: number }> = ({
  lines = 2,
  avatarSize = 46,
}) => (
  <View style={styles.listRow}>
    <SkeletonCircle size={avatarSize} />
    <View style={styles.listRowBody}>
      <Bone width="58%" height={13} borderRadius={7} />
      {Array.from({ length: lines }).map((_, index) => (
        <Bone
          key={index}
          width={index === 0 ? '86%' : '64%'}
          height={10}
          borderRadius={5}
          style={styles.mt6}
        />
      ))}
    </View>
  </View>
);

export const ListSkeleton: React.FC<{ count?: number; lines?: number }> = ({
  count = 6,
  lines = 2,
}) => (
  <View style={styles.listContainer}>
    {Array.from({ length: count }).map((_, index) => (
      <ListRowSkeleton key={index} lines={lines} />
    ))}
  </View>
);

/**
 * Profile skeleton: avatar, name/handle, stat columns, bio and preview grid.
 */
export const ProfileSkeleton: React.FC = () => (
  <View style={styles.profileContainer}>
    <SkeletonCircle size={92} />
    <Bone width="46%" height={18} borderRadius={9} style={styles.profileLine} />
    <Bone width="30%" height={12} borderRadius={6} style={styles.mt10} />
    <View style={styles.profileStats}>
      {[0, 1, 2].map((item) => (
        <View key={item} style={styles.profileStatItem}>
          <Bone width={38} height={16} borderRadius={8} />
          <Bone width={54} height={9} borderRadius={5} style={styles.mt6} />
        </View>
      ))}
    </View>
    <View style={styles.profileBio}>
      <Bone width="92%" height={11} borderRadius={6} />
      <Bone width="78%" height={11} borderRadius={6} style={styles.mt6} />
      <Bone width="60%" height={11} borderRadius={6} style={styles.mt6} />
    </View>
    <View style={styles.profileGrid}>
      {Array.from({ length: 6 }).map((_, index) => (
        <Bone
          key={index}
          width="31.5%"
          height={undefined}
          borderRadius={12}
          style={styles.profileGridCell}
        />
      ))}
    </View>
  </View>
);

/**
 * Detail/panel skeleton: header, media block and body copy.
 */
export const DetailsSkeleton: React.FC<{ mediaHeight?: number }> = ({
  mediaHeight = 160,
}) => (
  <View style={styles.detailsContainer}>
    <Bone width="100%" height={mediaHeight} borderRadius={16} />
    <Bone width="66%" height={16} borderRadius={8} style={styles.mt14} />
    <Bone width="42%" height={12} borderRadius={6} style={styles.mt6} />
    <View style={styles.bodyLines}>
      <Bone width="100%" height={11} borderRadius={6} />
      <Bone width="92%" height={11} borderRadius={6} />
      <Bone width="74%" height={11} borderRadius={6} />
    </View>
    <ListRowSkeleton lines={1} avatarSize={38} />
    <ListRowSkeleton lines={1} avatarSize={38} />
  </View>
);

/**
 * Page-level skeleton stack: mirrors a list/grid page while data loads.
 */
export const PageSkeleton: React.FC<{ count?: number; variant?: 'feed' | 'grid' }> = ({
  count = 4,
  variant = 'feed',
}) => (
  <View style={styles.pageContainer}>
    {variant === 'grid' ? (
      <GridSkeleton cols={3} count={count * 3} />
    ) : (
      Array.from({ length: count }).map((_, i) => (
        <FeedCardSkeleton key={i} />
      ))
    )}
  </View>
);

/**
 * Generic full-page skeleton: keeps page structure during first render instead
 * of showing a lone spinner.
 */
export const FullPageSkeleton: React.FC = () => (
  <View style={styles.fullPageContainer}>
    <View style={styles.pageContainer}>
      <Bone width="42%" height={20} borderRadius={10} style={styles.mb16} />
      <Bone width="100%" height={180} borderRadius={16} />
      <Bone width="84%" height={14} borderRadius={7} style={styles.mt14} />
      <Bone width="62%" height={12} borderRadius={6} style={styles.mt8} />
      <View style={styles.mt24}>
        {[0, 1, 2].map((item) => (
          <ListRowSkeleton key={item} lines={2} />
        ))}
      </View>
    </View>
  </View>
);

/** Single animated shimmer bar with direction and color scheme support. */
const SkeletonLine: React.FC<BoneProps> = ({
  width = '100%',
  height = 12,
  borderRadius = 6,
  style,
  color,
  direction,
  colorScheme,
}) => (
  <Bone
    width={width}
    height={height}
    borderRadius={borderRadius}
    style={style}
    color={color}
    direction={direction}
    colorScheme={colorScheme}
  />
);

/** Circular skeleton (used for avatars / media thumbnails / icons). */
const SkeletonCircle: React.FC<{
  size?: number;
  style?: StyleProp<ViewStyle>;
  color?: string;
  direction?: string;
  colorScheme?: string;
}> = ({ size = 48, style, color, direction, colorScheme }) => (
  <Bone
    width={size}
    height={size}
    borderRadius={size / 2}
    style={style}
    color={color}
    direction={direction}
    colorScheme={colorScheme}
  />
);

/** Shimmering circle used for media-loading overlays with pulse effect. */
const SkeletonPulse: React.FC<{
  size?: number;
  style?: StyleProp<ViewStyle>;
  color?: string;
  pulseColor?: string;
}> = ({ size = 40, style, color, pulseColor }) => {
  const shimmer = useRef(new Animated.Value(0)).current;

  React.useEffect(() => {
    Animated.loop(
      Animated.timing(shimmer, {
        toValue: 1,
        duration: 800,
        easing: Easing.inOut(Easing.ease),
        useNativeDriver: false,
      }),
    ).start();
  }, []);

  const scale = shimmer.interpolate({
    inputRange: [0, 0.5, 1],
    outputRange: [1, 0.95, 1],
  });

  return (
    <Animated.View
      style={[
        styles.skeletonCircle,
        {
          width: size,
          height: size,
          ...style,
        },
      ]}
    >
      <Animated.View
        style={[
          styles.shimmerBand,
          {
            transform: [
              {
                scale,
              },
            ],
          },
        ]}
      >
        <View
          style={[
            styles.circleFill,
            {
              width: size,
              height: size,
              borderRadius: size / 2,
              backgroundColor: pulseColor ?? (color ?? railColor),
            },
          ]}
        />
      </Animated.View>
    </Animated.View>
  );
};

/** Skeleton with typing indicator animation */
const TypingSkeleton: React.FC<{
  numberOfLines?: number;
  width?: string;
  style?: StyleProp<ViewStyle>;
}> = ({ numberOfLines = 3, width = '80%', style }) => {
  const shimmer = useRef(new Animated.Value(0)).current;

  React.useEffect(() => {
    Animated.loop(
      Animated.timing(shimmer, {
        toValue: 1,
        duration: 1500,
        easing: Easing.inOut(Easing.ease),
        useNativeDriver: false,
      }),
    ).start();
  }, []);

  const opacity = shimmer.interpolate({
    inputRange: [0, 0.5, 1],
    outputRange: [0.4, 0.6, 0.4],
  });

  return (
    <View style={[styles.typingBubble, style]}>
      <Animated.View
        style={[
          styles.typingLine,
          {
            width: width as ViewStyle['width'],
            opacity,
          },
        ]}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  bone: {
    overflow: 'hidden',
  },
  shimmerBand: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    width: 180,
  },
  skeletonCircle: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  circleFill: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'currentColor',
    borderRadius: '50%',
  },
  typingBubble: {
    backgroundColor: '#2A2D32',
    borderRadius: 20,
    paddingHorizontal: 8,
    paddingVertical: 4,
    marginVertical: 8,
    minWidth: 60,
  },
  typingLine: {
    height: 12,
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    borderRadius: 6,
    marginTop: 2,
    opacity: 0.6,
  },
  feedPost: {
    backgroundColor: '#000000',
    overflow: 'hidden',
  },
  feedTopFade: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 170,
  },
  feedTabs: {
    position: 'absolute',
    top: 58,
    left: 0,
    right: 0,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 22,
  },
  feedInfo: {
    position: 'absolute',
    left: 16,
    right: 86,
    bottom: 34,
    gap: 4,
  },
  feedInfoDesktop: {
    left: 120,
    right: 160,
    bottom: 56,
  },
  feedAuthorRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  feedAuthorText: {
    flex: 1,
    marginLeft: 10,
  },
  feedPriceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginTop: 14,
  },
  feedRail: {
    position: 'absolute',
    right: 14,
    bottom: 40,
    alignItems: 'center',
    gap: 20,
  },
  feedRailItem: {
    alignItems: 'center',
  },
  feedCardContainer: {
    backgroundColor: '#0B0B0D',
    borderRadius: 16,
    padding: 14,
    marginHorizontal: 10,
    marginVertical: 6,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 12,
    marginBottom: 8,
  },
  textColumn: {
    marginLeft: 10,
    flex: 1,
  },
  bodyLines: {
    gap: 6,
  },
  gridCardContainer: {
    backgroundColor: '#0B0B0D',
    borderRadius: 14,
    padding: 10,
    margin: 6,
  },
  gridMediaSkeleton: {
    aspectRatio: 1,
    marginBottom: 8,
  },
  gridBody: {
    gap: 4,
  },
  gridSkeleton: {
    padding: 8,
    gap: 8,
  },
  gridSkeletonRow: {
    flexDirection: 'row',
    gap: 8,
  },
  gridSkeletonCell: {
    flex: 1,
  },
  exploreSkeleton: {
    flex: 1,
    backgroundColor: '#0B0B0D',
    paddingTop: 56,
  },
  exploreChips: {
    flexDirection: 'row',
    paddingHorizontal: 12,
    paddingBottom: 12,
    gap: 8,
  },
  exploreChip: {
    backgroundColor: '#1D2025',
  },
  exploreGrid: {
    paddingHorizontal: 4,
  },
  exploreRow: {
    flexDirection: 'row',
  },
  exploreCell: {
    aspectRatio: 0.9,
    margin: 2,
    borderRadius: 12,
    overflow: 'hidden',
    position: 'relative',
  },
  exploreCellOverlay: {
    position: 'absolute',
    left: 10,
    right: 10,
    bottom: 10,
  },
  pageContainer: {
    padding: 14,
    gap: 6,
  },
  listContainer: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    gap: 4,
  },
  listRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 4,
    gap: 12,
  },
  listRowBody: {
    flex: 1,
    gap: 4,
  },
  profileContainer: {
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: 28,
  },
  profileLine: {
    marginTop: 10,
  },
  profileStats: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 36,
    marginTop: 20,
  },
  profileStatItem: {
    alignItems: 'center',
  },
  profileBio: {
    alignSelf: 'stretch',
    alignItems: 'center',
    marginTop: 20,
  },
  profileGrid: {
    alignSelf: 'stretch',
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginTop: 22,
  },
  profileGridCell: {
    aspectRatio: 1,
    margin: '0.75%',
  },
  detailsContainer: {
    padding: 16,
  },
  fullPageContainer: {
    flex: 1,
    backgroundColor: '#0B0B0D',
  },
  mt6: { marginTop: 6 },
  mt8: { marginTop: 8 },
  mt10: { marginTop: 10 },
  mt14: { marginTop: 14 },
  mt24: { marginTop: 24 },
  mb16: { marginBottom: 16 },
});

export {
  SkeletonLine,
  SkeletonCircle,
  SkeletonPulse,
  TypingSkeleton,
};
