// src/features/profile/UserProfileScreen.tsx

import React, {
  useState,
  useEffect,
  useCallback,
  useRef,
  useMemo,
} from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Image,
  Dimensions,
  StatusBar,
  Platform,
  ActivityIndicator,
  RefreshControl,
  FlatList,
  ViewToken,
  ViewabilityConfig,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useAuth } from '../../context/AuthContext';
import { ResponsiveLayout } from '../../layouts/ResponsiveLayout';
import { useBreakpoint } from '../../hooks/useBreakpoint';
import { backendData } from '../../lib/backendData';
import { SceneRenderer } from '../opportunity/renderer/SceneRenderer';
import { FloatingActionRail } from '../feed/components/FloatingActionRail';
import { ReviewsBottomSheet } from '../feed/components/ReviewsBottomSheet';
import { AIBottomSheet } from '../feed/components/AIBottomSheet';
import { DirectionsBottomSheet } from '../feed/components/DirectionsBottomSheet';
import { StyledAlert } from '../feed/components/StyledAlert';
import * as Haptics from 'expo-haptics';
import { Opportunity, calculateDistance } from '../../services/feed.service';
import { locationService } from '../../services/location.service';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { BottomSheetModalProvider } from '@gorhom/bottom-sheet';
import { useIsFocused } from '@react-navigation/native';

const { width, height } = Dimensions.get('window');

const FULLSCREEN_VIEWABILITY_CONFIG: ViewabilityConfig = {
  itemVisiblePercentThreshold: 60,
  minimumViewTime: 100,
};

const DESKTOP_FEED_ASPECT = 9 / 16;
const DESKTOP_FALLBACK_MAX_HEIGHT = 900;
const DESKTOP_GRID_COLUMNS = 6;

type PriceType =
  | 'fixed'
  | 'negotiable'
  | 'starting_from'
  | 'free'
  | 'showcase';

const VALID_PRICE_TYPES: PriceType[] = [
  'fixed',
  'negotiable',
  'starting_from',
  'free',
  'showcase',
];

interface UserProfileData {
  id: string;
  full_name: string | null;
  phone_number: string;
  avatar_url: string | null;
  cover_url: string | null;
  bio: string | null;
  role: string | null;
  wallet_balance: number | null;
  lifetime_savings: number | null;
  kyc_verified: boolean | null;
  created_at: string | null;
  location_city: string | null;
  location_region: string | null;
  location_country: string | null;
  latitude: number | null;
  longitude: number | null;
  posts_count?: number;
  followers_count?: number;
  following_count?: number;
  likes_count?: number;
  is_following?: boolean;
}

interface UserPost {
  id: string;
  name: string;
  category: string;
  description: string | null;
  images: string[] | null;
  video: string | null;
  video_thumbnail: string | null;
  price: number | null;
  like_count: number;
  view_count: number;
  share_count: number;
  comment_count: number;
  created_at: string | null;
  specifications?: any;
  distance?: number;
  saveCount?: number;
  isSaved?: boolean;
  price_type?: string | null;
}

interface UserProfileScreenProps {
  route: any;
  navigation: any;
}

function isSpecificationsObject(specs: any): specs is { [key: string]: any } {
  return specs && typeof specs === 'object' && !Array.isArray(specs);
}

function extractPriceFromSpecifications(post: any): number {
  let price = post.price || 0;
  const specs = post.specifications || {};

  if (price === 0 && isSpecificationsObject(specs)) {
    const specPrice = specs.price || specs.regular_price || null;
    if (specPrice !== null && specPrice !== undefined) {
      const parsedPrice =
        typeof specPrice === 'number'
          ? specPrice
          : parseFloat(String(specPrice));
      if (!isNaN(parsedPrice)) price = parsedPrice;
    }
  }
  return price;
}

function extractPriceType(post: any): PriceType | null {
  const candidates: unknown[] = [
    post?.price_type,
    post?.specifications?.price_type,
  ];
  for (const c of candidates) {
    if (typeof c === 'string' && (VALID_PRICE_TYPES as string[]).includes(c)) {
      return c as PriceType;
    }
  }
  return null;
}

function resolvePostPriceType(post: any): PriceType {
  const t = extractPriceType(post);
  if (t) return t;
  const p = extractPriceFromSpecifications(post);
  return p === 0 ? 'free' : 'fixed';
}

const StatsRow = ({ likes, followers, following, onStatPress }: any) => (
  <View style={styles.statsRow}>
    <TouchableOpacity
      style={styles.statItem}
      onPress={() => onStatPress('likes')}
    >
      <Text style={styles.statNumber}>{likes || 0}</Text>
      <Text style={styles.statLabel}>Likes</Text>
    </TouchableOpacity>
    <TouchableOpacity
      style={styles.statItem}
      onPress={() => onStatPress('followers')}
    >
      <Text style={styles.statNumber}>{followers || 0}</Text>
      <Text style={styles.statLabel}>Followers</Text>
    </TouchableOpacity>
    <TouchableOpacity
      style={styles.statItem}
      onPress={() => onStatPress('following')}
    >
      <Text style={styles.statNumber}>{following || 0}</Text>
      <Text style={styles.statLabel}>Following</Text>
    </TouchableOpacity>
  </View>
);

const GridPostItem = ({ item, onPress, userName }: any) => {
  const imageUrl =
    item.images && item.images.length > 0
      ? item.images[0]
      : item.video_thumbnail || null;
  const hasVideo = !!item.video;
  const displayName = userName || 'User';

  const price = extractPriceFromSpecifications(item);
  const effectivePriceType = resolvePostPriceType(item);

  const isFree = effectivePriceType === 'free';
  const isShowcase = effectivePriceType === 'showcase';
  const hasPrice = !isFree && !isShowcase && price > 0;

  return (
    <TouchableOpacity
      style={styles.gridPostItem}
      onPress={() => onPress(item)}
      activeOpacity={0.8}
    >
      {imageUrl ? (
        <Image source={{ uri: imageUrl }} style={styles.gridPostImage} />
      ) : (
        <View style={styles.gridPostPlaceholder}>
          <Ionicons name="image-outline" size={32} color="#8A8AAE" />
        </View>
      )}

      {hasVideo && (
        <View style={styles.gridVideoBadge}>
          <Ionicons name="play-circle" size={20} color="#FFFFFF" />
        </View>
      )}

      <View style={styles.gridOverlay}>
        <LinearGradient
          colors={['transparent', 'rgba(0,0,0,0.85)']}
          style={styles.gridGradient}
        />
        <View style={styles.gridInfo}>
          <Text style={styles.gridTitle} numberOfLines={1}>
            {item.name || 'Post'}
          </Text>

          {isFree && <Text style={styles.gridPriceFree}>Free</Text>}
          {isShowcase && (
            <Text style={styles.gridPriceShowcase}>Showcase</Text>
          )}
          {hasPrice && (
            <Text style={styles.gridPrice}>
              UGX {price.toLocaleString()}
            </Text>
          )}

          <View style={styles.gridFooter}>
            <Text style={styles.gridUser} numberOfLines={1}>
              {displayName}
            </Text>
            {item.like_count && item.like_count > 0 && (
              <Text style={styles.gridLikes}>❤️ {item.like_count}</Text>
            )}
          </View>
        </View>
      </View>
    </TouchableOpacity>
  );
};

interface PostsGridProps {
  items: UserPost[];
  onPress: (item: UserPost) => void;
  userName: string;
  numColumns: number;
}

const PostsGrid: React.FC<PostsGridProps> = ({
  items,
  onPress,
  userName,
  numColumns,
}) => {
  const rows: (UserPost | null)[][] = useMemo(() => {
    const out: (UserPost | null)[][] = [];
    for (let i = 0; i < items.length; i += numColumns) {
      const row: (UserPost | null)[] = items.slice(i, i + numColumns);
      while (row.length < numColumns) row.push(null);
      out.push(row);
    }
    return out;
  }, [items, numColumns]);

  return (
    <View style={styles.postsGridWrap}>
      {rows.map((row, rowIdx) => (
        <View key={`row-${rowIdx}`} style={styles.postsGridRow}>
          {row.map((cell, colIdx) =>
            cell ? (
              <GridPostItem
                key={cell.id}
                item={cell}
                onPress={onPress}
                userName={userName}
              />
            ) : (
              <View
                key={`spacer-${rowIdx}-${colIdx}`}
                style={styles.gridPostSpacer}
              />
            )
          )}
        </View>
      ))}
    </View>
  );
};

function buildOpportunityFromPost(
  item: UserPost,
  profile: UserProfileData | null,
  isSaved: boolean
): Opportunity {
  const price = extractPriceFromSpecifications(item);
  const effectivePriceType = resolvePostPriceType(item);
  const specs = (item as any).specifications || {};

  return {
    id: item.id,
    title: item.name || 'Post',
    price: price,
    currency: 'UGX',
    imageUrl: item.images?.[0] || item.video_thumbnail || '',
    catalogImages: item.images || [],
    description: item.description || '',
    rating: null,
    reviewCount: item.comment_count || 0,
    area: profile?.location_city || null,
    userLatitude: profile?.latitude ?? null,
    userLongitude: profile?.longitude ?? null,
    userPhone: profile?.phone_number || null,
    inStock: true,
    category: item.category || null,
    type: 'product',
    createdAt: item.created_at || undefined,
    userId: profile?.id || '',
    userFullName: profile?.full_name || 'User',
    userAvatar: profile?.avatar_url || null,
    video: item.video || null,
    video_thumbnail: item.video_thumbnail || null,
    video_duration: null,
    video_size: null,
    likeCount: item.like_count || 0,
    viewCount: item.view_count || 0,
    shareCount: item.share_count || 0,
    commentCount: item.comment_count || 0,
    saveCount: item.saveCount || 0,
    isSaved,
    distance: item.distance,
    specifications: {
      ...specs,
      price_type: effectivePriceType,
    },
    ...({ price_type: effectivePriceType } as any),
  } as any;
}

const ItemMediaLoadingSpinner: React.FC = () => {
  return (
    <View style={[styles.itemMediaSpinnerOverlay, { pointerEvents: 'none' }]}>
      <ActivityIndicator size="large" color="#FFFFFF" />
    </View>
  );
};

const PostsLoadingSpinner: React.FC = () => {
  return (
    <View style={styles.postsLoadingContainer}>
      <ActivityIndicator size="large" color="#4A7DFF" />
      <Text style={styles.postsLoadingText}>Loading posts...</Text>
    </View>
  );
};

interface FullscreenItemProps {
  item: UserPost;
  index: number;
  fullscreenIndex: number;
  isFocused: boolean;
  isDesktop: boolean;
  cardWidth: number;
  cardHeight: number;
  userProfile: UserProfileData | null;
  userId: string | undefined;
  currentUserId: string | undefined;
  isSaved: boolean;
  isLiked: boolean;
  likeCount: number;
  isItemLoading: boolean;
  onShowMore: (item: UserPost) => void;
  onShare: () => void;
  onSave: (item: UserPost) => void;
  onLike: (item: UserPost) => void;
  onInbox: () => void;
  onCheckout: (item: UserPost) => void;
  onMediaLoadStateChange: (isLoading: boolean) => void;
  onUserPress: () => void;
  onReviewsPress: (item: UserPost) => void;
  onDirectionsPress: (item: UserPost) => void;
  onAIPress: (item: UserPost) => void;
  onNaturalSize?: (
    size: { width: number; height: number } | null
  ) => void;
  fillMode?: 'contain' | 'cover';
}

const FullscreenItem: React.FC<FullscreenItemProps> = ({
  item,
  index,
  fullscreenIndex,
  isFocused,
  isDesktop,
  cardWidth,
  cardHeight,
  userProfile,
  isSaved,
  userId,
  currentUserId,
  isLiked,
  likeCount,
  isItemLoading,
  onShowMore,
  onShare,
  onSave,
  onLike,
  onInbox,
  onCheckout,
  onMediaLoadStateChange,
  onUserPress,
  onReviewsPress,
  onDirectionsPress,
  onAIPress,
  onNaturalSize,
  fillMode = 'contain',
}) => {
  const opportunity = buildOpportunityFromPost(item, userProfile, isSaved);

  const mediaItems: {
    type: 'image' | 'video';
    url: string;
    thumbnail?: string;
  }[] = [];

  const thumbnail =
    item.video_thumbnail ||
    (item.images && item.images.length > 0 ? item.images[0] : null);

  if (item.video) {
    mediaItems.push({
      type: 'video',
      url: item.video,
      thumbnail: thumbnail || undefined,
    });
  }
  if (item.images && item.images.length > 0) {
    for (const img of item.images) {
      if (mediaItems.some((m) => m.url === img)) continue;
      mediaItems.push({ type: 'image', url: img });
    }
  }
  if (mediaItems.length === 0) {
    const placeholderText = encodeURIComponent(item.name || 'Post');
    mediaItems.push({
      type: 'image',
      url: `https://via.placeholder.com/400x400/1A2A4F/4A7DFF?text=${placeholderText.substring(
        0,
        20
      )}`,
    });
  }

  const price = extractPriceFromSpecifications(item);
  const effectivePriceType = resolvePostPriceType(item);
  const isVisible = isFocused && index === fullscreenIndex;
  const specs = (item as any).specifications || {};

  return (
    <View
      style={{
        height: cardHeight,
        width: cardWidth,
        alignItems: 'center',
        justifyContent: 'center',
        position: 'relative',
      }}
    >
      <SceneRenderer
        key={item.id}
        media={mediaItems}
        title={item.name || 'Post'}
        price={price}
        priceType={effectivePriceType}
        currency="UGX"
        userName={userProfile?.full_name || 'User'}
        userAvatar={userProfile?.avatar_url || null}
        description={item.description || null}
        rating={null}
        area={userProfile?.location_city || null}
        inStock={true}
        filter={specs.filter ?? null}
        textOverlays={specs.text_overlays ?? null}
        type="product"
        createdAt={item.created_at || undefined}
        isDesktop={isDesktop}
        width={cardWidth}
        height={cardHeight}
        onShowMore={() => onShowMore(item)}
        onShare={onShare}
        onSave={() => onSave(item)}
        onCheckoutPress={userId ? () => onCheckout(item) : undefined}
        onInboxPress={onInbox}
        showInboxButton={userId !== currentUserId}
        onMediaLoadStateChange={onMediaLoadStateChange}
        onSceneChange={(idx, source) => {
          if (__DEV__) console.log('Scene changed:', idx, source);
        }}
        onBehavioralEvent={(event) => {
          if (__DEV__) console.log('Behavioral event:', event);
        }}
        autoPlay={true}
        autoPlayInterval={5000}
        resetKey={item.id}
        useExplicitBottomOffset={isDesktop ? false : true}
        bottomOffset={0}
        isVisible={isVisible}
        onNaturalSize={onNaturalSize}
        fillMode={isDesktop ? fillMode : 'contain'}
      />

      {isItemLoading && isVisible && <ItemMediaLoadingSpinner />}

      {!isDesktop && (
        <View style={styles.actionRailWrapper}>
          <FloatingActionRail
            key={`rail-${item.id}`}
            opportunity={opportunity}
            isLiked={isLiked}
            likeCount={likeCount}
            onLikePress={() => onLike(item)}
            onUserPress={onUserPress}
            onReviewsPress={() => onReviewsPress(item)}
            onDirectionsPress={() => onDirectionsPress(item)}
            onSharePress={onShare}
            onAIPress={() => onAIPress(item)}
            onSavePress={() => onSave(item)}
            isSaved={isSaved}
            savedCount={item.saveCount || 0}
            shareCount={item.share_count || 0}
            reviewCount={item.comment_count || 0}
            distance={item.distance || 0}
            userAvatar={userProfile?.avatar_url || null}
          />
        </View>
      )}
    </View>
  );
};

interface UserProfileContentProps {
  route: any;
  navigation: any;
  viewMode: 'grid' | 'fullscreen';
  setViewMode: (mode: 'grid' | 'fullscreen') => void;
  onDesktopFullscreenStateChange?: (state: {
    fullscreenIndex: number;
    totalCount: number;
    currentItem: UserPost | null;
    isSaved: boolean;
    isLiked: boolean;
    likeCount: number;
    userProfile: UserProfileData | null;
  }) => void;
  onDesktopScrollToIndex?: (fn: (idx: number) => void) => void;
  onDesktopRailHandlersChange?: (handlers: {
    onLike: () => void;
    onSave: () => void;
    onUser: () => void;
    onReviews: () => void;
    onDirections: () => void;
    onShare: () => void;
    onAI: () => void;
  }) => void;
  onDesktopReviewsRequest?: (
    opportunity: Opportunity,
    productTitle: string
  ) => void;
  onDesktopDirectionsRequest?: (opportunity: Opportunity) => void;
  onDesktopAIRequest?: (opportunity: Opportunity) => void;
  onDesktopDetailsRequest?: (opportunity: Opportunity) => void;
}

const UserProfileContent: React.FC<UserProfileContentProps> = ({
  route,
  navigation,
  viewMode,
  setViewMode,
  onDesktopFullscreenStateChange,
  onDesktopScrollToIndex,
  onDesktopRailHandlersChange,
  onDesktopReviewsRequest,
  onDesktopDirectionsRequest,
  onDesktopAIRequest,
  onDesktopDetailsRequest,
}) => {
  const { userId } = route.params || {};
  const { user: currentUser } = useAuth();
  const { isDesktop } = useBreakpoint();
  const isFocused = useIsFocused();

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [userProfile, setUserProfile] = useState<UserProfileData | null>(null);
  const [userPosts, setUserPosts] = useState<UserPost[]>([]);
  const [postsLoading, setPostsLoading] = useState(true);
  const [isFollowing, setIsFollowing] = useState(false);
  const [followersCount, setFollowersCount] = useState(0);
  const [followingCount, setFollowingCount] = useState(0);
  const [likesCount, setLikesCount] = useState(0);
  const [isOwnProfile, setIsOwnProfile] = useState(false);

  const [selectedItem, setSelectedItem] = useState<UserPost | null>(null);
  const [savedItemsMap, setSavedItemsMap] = useState<Record<string, boolean>>(
    {}
  );

  const [likedItemsMap, setLikedItemsMap] = useState<Record<string, boolean>>(
    {}
  );
  const [likeCountMap, setLikeCountMap] = useState<Record<string, number>>({});

  const [loadingItemsMap, setLoadingItemsMap] = useState<
    Record<string, boolean>
  >({});

  const [fullscreenIndex, setFullscreenIndex] = useState(0);

  const [selectedOpportunity, setSelectedOpportunity] =
    useState<Opportunity | null>(null);
  const [showReviewsModal, setShowReviewsModal] = useState(false);
  const [showAIModal, setShowAIModal] = useState(false);
  const [showDirectionsModal, setShowDirectionsModal] = useState(false);

  const aspectCacheRef = useRef<Map<string, number>>(new Map());
  const [aspectCacheVersion, setAspectCacheVersion] = useState(0);
  const [reportedAspect, setReportedAspect] = useState<number | null>(null);
  const reportedAspectPostIdRef = useRef<string | null>(null);
  const [currentMediaAspect, setCurrentMediaAspect] = useState<number | null>(
    null
  );

  const [desktopItemHeight, setDesktopItemHeight] = useState<number | null>(
    null
  );
  const [desktopItemWidth, setDesktopItemWidth] = useState<number | null>(
    null
  );

  const desktopFallbackHeight = Math.min(
    height * 0.92,
    DESKTOP_FALLBACK_MAX_HEIGHT
  );
  const desktopFallbackWidth = desktopFallbackHeight * DESKTOP_FEED_ASPECT;

  const itemHeight = isDesktop
    ? desktopItemHeight ?? desktopFallbackHeight
    : height;
  const itemWidth = isDesktop ? desktopItemWidth ?? desktopFallbackWidth : width;

  const [styledAlertConfig, setStyledAlertConfig] = useState<{
    visible: boolean;
    title: string;
    message: string;
    icon?: string;
    iconColor?: string;
    buttons: {
      text: string;
      onPress: () => void;
      style?: 'default' | 'cancel' | 'destructive' | 'primary';
    }[];
  }>({
    visible: false,
    title: '',
    message: '',
    buttons: [],
  });

  const showStyledAlert = useCallback(
    (config: {
      title: string;
      message: string;
      icon?: string;
      iconColor?: string;
      buttons: {
        text: string;
        onPress: () => void;
        style?: 'default' | 'cancel' | 'destructive' | 'primary';
      }[];
    }) => {
      setStyledAlertConfig({
        visible: true,
        ...config,
      });
    },
    []
  );

  const hideStyledAlert = useCallback(() => {
    setStyledAlertConfig((prev) => ({ ...prev, visible: false }));
  }, []);

  const handleInboxPress = useCallback(() => {
    if (!currentUser) {
      showStyledAlert({
        title: 'Sign in required',
        message: 'Please sign in to message this user.',
        icon: 'lock-closed-outline',
        iconColor: '#4A7DFF',
        buttons: [{ text: 'OK', style: 'primary', onPress: hideStyledAlert }],
      });
      return;
    }
    if (isOwnProfile) {
      showStyledAlert({
        title: 'Info',
        message: 'You cannot message yourself.',
        icon: 'information-circle-outline',
        iconColor: '#4A7DFF',
        buttons: [{ text: 'OK', style: 'primary', onPress: hideStyledAlert }],
      });
      return;
    }

    navigation.navigate('Inbox', {
      userId: userId,
      userName: userProfile?.full_name || 'User',
    });
  }, [
    currentUser,
    userId,
    userProfile,
    isOwnProfile,
    navigation,
    showStyledAlert,
    hideStyledAlert,
  ]);

  const fetchUserProfile = useCallback(async () => {
    if (!userId) return;

    try {
      const { data: userData, error: userError } = await backendData
        .from('users')
        .select('*')
        .eq('id', userId)
        .single();

      if (userError) throw userError;

      const isOwn = currentUser?.id === userId;
      setIsOwnProfile(isOwn);

      const { count: postsCount } = await backendData
        .from('catalog')
        .select('*', { count: 'exact', head: true })
        .eq('user_id', userId)
        .eq('status', 'active');

      let followersCountData = 0;
      let followingCountData = 0;
      let isFollowingUser = false;
      let totalLikes = 0;

      try {
        const { count } = await backendData
          .from('follows')
          .select('*', { count: 'exact', head: true })
          .eq('following_id', userId);
        followersCountData = count || 0;
      } catch {}

      try {
        const { count } = await backendData
          .from('follows')
          .select('*', { count: 'exact', head: true })
          .eq('follower_id', userId);
        followingCountData = count || 0;
      } catch {}

      if (currentUser && !isOwn) {
        try {
          const { data: followData } = await backendData
            .from('follows')
            .select('*')
            .eq('follower_id', currentUser.id)
            .eq('following_id', userId)
            .maybeSingle();
          if (followData) isFollowingUser = true;
        } catch {}
      }

      try {
        const { data: myPostIds } = await backendData
          .from('catalog')
          .select('id')
          .eq('user_id', userId)
          .eq('status', 'active');

        const postIds = (myPostIds || []).map((r: any) => r.id);

        if (postIds.length > 0) {
          const { count, error: likeErr } = await (backendData as any)
            .from('likes')
            .select('*', { count: 'exact', head: true })
            .in('post_id', postIds);

          if (!likeErr) {
            totalLikes = count || 0;
          }
        }
      } catch (err) {
        console.warn('Failed to count likes:', err);
      }

      setUserProfile({
        id: userData.id,
        full_name: userData.full_name || 'User',
        phone_number: userData.phone_number || '',
        avatar_url: userData.avatar_url || null,
        cover_url: userData.cover_url || null,
        bio: userData.bio || null,
        role: userData.role || 'customer',
        wallet_balance: userData.wallet_balance || 0,
        lifetime_savings: userData.lifetime_savings || 0,
        kyc_verified: userData.kyc_verified || false,
        created_at: userData.created_at || null,
        location_city: userData.location_city || null,
        location_region: userData.location_region || null,
        location_country: userData.location_country || null,
        latitude: userData.latitude ?? null,
        longitude: userData.longitude ?? null,
        posts_count: postsCount || 0,
        followers_count: followersCountData,
        following_count: followingCountData,
        likes_count: totalLikes,
        is_following: isFollowingUser,
      });

      setIsFollowing(isFollowingUser);
      setFollowersCount(followersCountData);
      setFollowingCount(followingCountData);
      setLikesCount(totalLikes);
    } catch (error) {
      console.error('Error fetching user profile:', error);
      showStyledAlert({
        title: 'Error',
        message: 'Failed to load user profile',
        icon: 'alert-circle-outline',
        iconColor: '#E74C3C',
        buttons: [{ text: 'OK', style: 'primary', onPress: hideStyledAlert }],
      });
    }
  }, [userId, currentUser, showStyledAlert, hideStyledAlert]);

  const fetchUserPosts = useCallback(async () => {
    if (!userId || !userProfile) return;

    setPostsLoading(true);

    try {
      const { data, error } = await backendData
        .from('catalog')
        .select('*')
        .eq('user_id', userId)
        .eq('status', 'active')
        .order('created_at', { ascending: false });

      if (error) throw error;

      const rows = data || [];

      let commentCounts: Record<string, number> = {};
      try {
        const { data: commentData, error: commentError } = await backendData
          .from('comments')
          .select('post_id')
          .in(
            'post_id',
            rows.map((r: any) => r.id)
          );
        if (!commentError && commentData) {
          commentData.forEach((c: any) => {
            commentCounts[c.post_id] = (commentCounts[c.post_id] || 0) + 1;
          });
        }
      } catch {}

      let saveCounts: Record<string, number> = {};
      try {
        const { data: saveData, error: saveError } = await backendData
          .from('saves')
          .select('post_id')
          .in(
            'post_id',
            rows.map((r: any) => r.id)
          );
        if (!saveError && saveData) {
          saveData.forEach((s: any) => {
            saveCounts[s.post_id] = (saveCounts[s.post_id] || 0) + 1;
          });
        }
      } catch {}

      let userCoords: { latitude: number; longitude: number } | undefined;
      try {
        const loc = await locationService.getCurrentLocation();
        if (loc?.latitude != null && loc?.longitude != null) {
          userCoords = { latitude: loc.latitude, longitude: loc.longitude };
        }
      } catch {}

      const posts: UserPost[] = rows.map((item: any) => {
        let distance: number | undefined;
        if (
          userCoords &&
          userProfile.latitude != null &&
          userProfile.longitude != null
        ) {
          distance = calculateDistance(
            userCoords.latitude,
            userCoords.longitude,
            userProfile.latitude,
            userProfile.longitude
          );
        }

        return {
          id: item.id,
          name: item.name || 'Untitled',
          category: item.category || 'Uncategorized',
          description: item.description || null,
          images: item.images || null,
          video: item.video || null,
          video_thumbnail: item.video_thumbnail || null,
          price: item.price || null,
          like_count: item.like_count || 0,
          view_count: item.view_count || 0,
          share_count: item.share_count || 0,
          comment_count: commentCounts[item.id] || 0,
          created_at: item.created_at || null,
          specifications: item.specifications || {},
          distance,
          saveCount: saveCounts[item.id] || 0,
          isSaved: false,
          price_type: extractPriceType(item),
        };
      });

      setUserPosts(posts);
    } catch (error) {
      console.error('Error fetching user posts:', error);
    } finally {
      setPostsLoading(false);
    }
  }, [userId, userProfile]);

  const loadAllData = useCallback(async () => {
    setLoading(true);
    try {
      await fetchUserProfile();
    } catch (error) {
      console.error('Error loading profile:', error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [fetchUserProfile]);

  useEffect(() => {
    if (userProfile) fetchUserPosts();
  }, [userProfile, fetchUserPosts]);

  useEffect(() => {
    if (userId) loadAllData();
  }, [userId]);

  useEffect(() => {
    if (userPosts.length === 0) return;

    setLoadingItemsMap((prev) => {
      const next = { ...prev };
      let changed = false;
      for (const post of userPosts) {
        if (next[post.id] === undefined) {
          next[post.id] = true;
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [userPosts]);

  useEffect(() => {
    if (!currentUser?.id) return;
    const postIds = userPosts.map((p) => p.id);
    if (postIds.length === 0) return;

    let cancelled = false;
    (async () => {
      try {
        const { data, error } = await (backendData as any)
          .from('likes')
          .select('post_id')
          .eq('user_id', currentUser.id)
          .in('post_id', postIds);

        if (cancelled || error || !data) return;

        const likedIds: Record<string, boolean> = {};
        data.forEach((row: any) => {
          likedIds[row.post_id] = true;
        });
        setLikedItemsMap((prev) => ({ ...prev, ...likedIds }));
      } catch (e) {
        console.warn('Failed to prefetch likes:', e);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [currentUser?.id, userPosts]);

  const handleMediaLoadStateChange = useCallback(
    (postId: string, isLoading: boolean) => {
      setLoadingItemsMap((prev) => {
        if (prev[postId] === isLoading) return prev;
        return { ...prev, [postId]: isLoading };
      });
    },
    []
  );

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    loadAllData();
  }, [loadAllData]);

  const handleFollowPress = useCallback(async () => {
    if (!currentUser) {
      showStyledAlert({
        title: 'Sign in required',
        message: 'Please sign in to follow this user.',
        icon: 'lock-closed-outline',
        iconColor: '#4A7DFF',
        buttons: [{ text: 'OK', style: 'primary', onPress: hideStyledAlert }],
      });
      return;
    }
    if (isOwnProfile) {
      showStyledAlert({
        title: 'Info',
        message: 'You cannot follow yourself.',
        icon: 'information-circle-outline',
        iconColor: '#4A7DFF',
        buttons: [{ text: 'OK', style: 'primary', onPress: hideStyledAlert }],
      });
      return;
    }

    try {
      if (isFollowing) {
        const { error } = await backendData
          .from('follows')
          .delete()
          .eq('follower_id', currentUser.id)
          .eq('following_id', userId);
        if (error) throw error;
        setIsFollowing(false);
        setFollowersCount((prev) => Math.max(0, prev - 1));
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      } else {
        const { error } = await backendData
          .from('follows')
          .insert({ follower_id: currentUser.id, following_id: userId });
        if (error) throw error;
        setIsFollowing(true);
        setFollowersCount((prev) => prev + 1);
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      }
    } catch (error) {
      console.error('Follow error:', error);
      showStyledAlert({
        title: 'Error',
        message: 'Failed to update follow status',
        icon: 'alert-circle-outline',
        iconColor: '#E74C3C',
        buttons: [{ text: 'OK', style: 'primary', onPress: hideStyledAlert }],
      });
    }
  }, [
    currentUser,
    userId,
    isFollowing,
    isOwnProfile,
    showStyledAlert,
    hideStyledAlert,
  ]);

  const handleLikePress = useCallback(
    async (item: UserPost) => {
      if (!currentUser?.id) {
        showStyledAlert({
          title: 'Sign in required',
          message: 'Please sign in to like posts.',
          icon: 'lock-closed-outline',
          iconColor: '#4A7DFF',
          buttons: [
            { text: 'OK', style: 'primary', onPress: hideStyledAlert },
          ],
        });
        return;
      }

      const currentlyLiked = likedItemsMap[item.id] || false;
      const nextLiked = !currentlyLiked;

      setLikedItemsMap((prev) => ({ ...prev, [item.id]: nextLiked }));
      setLikeCountMap((prev) => {
        const current = prev[item.id] ?? item.like_count ?? 0;
        return {
          ...prev,
          [item.id]: Math.max(0, current + (nextLiked ? 1 : -1)),
        };
      });

      setLikesCount((prev) => Math.max(0, prev + (nextLiked ? 1 : -1)));

      try {
        if (nextLiked) {
          const { error } = await (backendData as any)
            .from('likes')
            .insert({ user_id: currentUser.id, post_id: item.id });
          if (error && (error as any).code !== '23505') throw error;
        } else {
          const { error } = await (backendData as any)
            .from('likes')
            .delete()
            .eq('user_id', currentUser.id)
            .eq('post_id', item.id);
          if (error) throw error;
        }
      } catch (err) {
        console.error('Like toggle failed:', err);
        setLikedItemsMap((prev) => ({ ...prev, [item.id]: currentlyLiked }));
        setLikeCountMap((prev) => {
          const current = prev[item.id] ?? item.like_count ?? 0;
          return {
            ...prev,
            [item.id]: Math.max(0, current + (currentlyLiked ? 1 : -1)),
          };
        });
        setLikesCount((prev) =>
          Math.max(0, prev + (currentlyLiked ? 1 : -1))
        );
      }
    },
    [
      currentUser?.id,
      likedItemsMap,
      showStyledAlert,
      hideStyledAlert,
    ]
  );

  const handleItemPress = useCallback(
    (item: UserPost) => {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      const idx = userPosts.findIndex((p) => p.id === item.id);
      setSelectedItem(item);
      setFullscreenIndex(idx >= 0 ? idx : 0);
      setViewMode('fullscreen');
    },
    [userPosts, setViewMode]
  );

  const handleBackToGrid = useCallback(() => {
    setViewMode('grid');
    setSelectedItem(null);
    setFullscreenIndex(0);
  }, [setViewMode]);

  const handleStatPress = useCallback(
    (type: string) => {
      let count = 0;
      let label = '';
      let icon = 'information-circle-outline';
      switch (type) {
        case 'likes':
          count = likesCount;
          label = 'Likes';
          icon = 'heart-outline';
          break;
        case 'followers':
          count = followersCount;
          label = 'Followers';
          icon = 'people-outline';
          break;
        case 'following':
          count = followingCount;
          label = 'Following';
          icon = 'person-add-outline';
          break;
      }
      showStyledAlert({
        title: label,
        message: `${count} ${label.toLowerCase()}`,
        icon,
        iconColor: '#4A7DFF',
        buttons: [{ text: 'OK', style: 'primary', onPress: hideStyledAlert }],
      });
    },
    [likesCount, followersCount, followingCount, showStyledAlert, hideStyledAlert]
  );

  const handleCloseAI = useCallback(() => {
    setShowAIModal(false);
    setSelectedOpportunity(null);
  }, []);
  const handleCloseDirections = useCallback(() => {
    setShowDirectionsModal(false);
    setSelectedOpportunity(null);
  }, []);
  const handleCloseReviews = useCallback(() => {
    setShowReviewsModal(false);
    setSelectedOpportunity(null);
  }, []);

  const onViewableItemsChangedRef = useRef<
    | ((info: {
        viewableItems: ViewToken<UserPost>[];
        changed: ViewToken<UserPost>[];
      }) => void)
    | null
  >(null);

  onViewableItemsChangedRef.current = (info) => {
    const { viewableItems } = info;
    if (!viewableItems || viewableItems.length === 0) return;

    const firstItem = viewableItems[0];
    const idx = firstItem.index;
    if (idx == null) return;
    if (idx === fullscreenIndex) return;
    setFullscreenIndex(idx);
  };

  const handleFullscreenViewableItemsChanged = useRef(
    (info: {
      viewableItems: ViewToken<UserPost>[];
      changed: ViewToken<UserPost>[];
    }) => {
      onViewableItemsChangedRef.current?.(info);
    }
  ).current;

  // ============================================================
  // ASPECT RESOLUTION
  // ============================================================
  const getPostAspect = useCallback((item: UserPost | null | undefined) => {
    if (!item) return null;
    const cached = aspectCacheRef.current.get(item.id);
    if (cached && isFinite(cached) && cached > 0) return cached;
    return null;
  }, []);

  const resolvePostAspect = useCallback(async (item: UserPost) => {
    if (!item?.id) return;
    if (aspectCacheRef.current.has(item.id)) return;

    const url =
      (item.images && item.images[0]) ||
      item.video_thumbnail ||
      undefined;
    if (!url || typeof url !== 'string') return;

    try {
      const size = await new Promise<{ width: number; height: number }>(
        (resolve, reject) => {
          (Image as any).getSize(
            url,
            (w: number, h: number) => resolve({ width: w, height: h }),
            (err: any) => reject(err)
          );
        }
      );
      if (size.width > 0 && size.height > 0) {
        aspectCacheRef.current.set(item.id, size.width / size.height);
        setAspectCacheVersion((v) => v + 1);
      }
    } catch {
      /* ignore */
    }
  }, []);

  useEffect(() => {
    if (!isDesktop) return;
    if (viewMode !== 'fullscreen') return;
    const start = Math.max(0, fullscreenIndex - 1);
    const end = Math.min(userPosts.length - 1, fullscreenIndex + 3);
    for (let i = start; i <= end; i++) {
      const post = userPosts[i];
      if (post) resolvePostAspect(post);
    }
  }, [isDesktop, viewMode, userPosts, fullscreenIndex, resolvePostAspect]);

  useEffect(() => {
    if (!isDesktop) {
      setCurrentMediaAspect(null);
      return;
    }
    const post = userPosts[fullscreenIndex] ?? null;
    if (!post) {
      setCurrentMediaAspect(null);
      return;
    }
    const cached = getPostAspect(post);
    if (cached) {
      setCurrentMediaAspect(cached);
      return;
    }
    if (reportedAspect && reportedAspectPostIdRef.current === post.id) {
      setCurrentMediaAspect(reportedAspect);
    } else {
      setCurrentMediaAspect(null);
    }
  }, [
    isDesktop,
    userPosts,
    fullscreenIndex,
    aspectCacheVersion,
    reportedAspect,
    getPostAspect,
  ]);

  const desktopFillMode: 'contain' | 'cover' =
    isDesktop && currentMediaAspect ? 'contain' : 'cover';

  // ============================================================
  // Report fullscreen state upward
  // ============================================================
  useEffect(() => {
    if (!isDesktop) return;
    if (viewMode !== 'fullscreen') return;
    if (!onDesktopFullscreenStateChange) return;

    const item = userPosts[fullscreenIndex] ?? null;
    if (!item) return;

    const isSaved = savedItemsMap[item.id] ?? item.isSaved ?? false;
    const isLiked = likedItemsMap[item.id] || false;
    const likeCount = likeCountMap[item.id] ?? item.like_count ?? 0;

    onDesktopFullscreenStateChange({
      fullscreenIndex,
      totalCount: userPosts.length,
      currentItem: item,
      isSaved,
      isLiked,
      likeCount,
      userProfile,
    });
  }, [
    isDesktop,
    viewMode,
    userPosts,
    fullscreenIndex,
    savedItemsMap,
    likedItemsMap,
    likeCountMap,
    userProfile,
    onDesktopFullscreenStateChange,
  ]);

  useEffect(() => {
    if (!isDesktop) return;
    if (!onDesktopScrollToIndex) return;

    const fn = (idx: number) => {
      if (idx >= 0 && idx < userPosts.length) {
        setFullscreenIndex(idx);
      }
    };

    onDesktopScrollToIndex(fn);
  }, [isDesktop, userPosts.length, onDesktopScrollToIndex]);

  useEffect(() => {
    if (!isDesktop) return;
    if (!onDesktopRailHandlersChange) return;

    const item = userPosts[fullscreenIndex] ?? null;
    if (!item) return;

    const isSaved = savedItemsMap[item.id] ?? item.isSaved ?? false;
    const opportunity = buildOpportunityFromPost(
      item,
      userProfile,
      isSaved
    );

    onDesktopRailHandlersChange({
      onLike: () => handleLikePress(item),
      onSave: () => {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        setSavedItemsMap((prev) => ({
          ...prev,
          [item.id]: !(prev[item.id] ?? item.isSaved ?? false),
        }));
      },
      onUser: () => {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      },
      onReviews: () => {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        if (isDesktop && onDesktopReviewsRequest) {
          onDesktopReviewsRequest(opportunity, item.name || 'Post');
        } else {
          setSelectedOpportunity(opportunity);
          setShowReviewsModal(true);
        }
      },
      onDirections: () => {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        if (isDesktop && onDesktopDirectionsRequest) {
          onDesktopDirectionsRequest(opportunity);
        } else {
          setSelectedOpportunity(opportunity);
          setShowDirectionsModal(true);
        }
      },
      onShare: () => {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      },
      onAI: () => {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
        if (isDesktop && onDesktopAIRequest) {
          onDesktopAIRequest(opportunity);
        } else {
          setSelectedOpportunity(opportunity);
          setShowAIModal(true);
        }
      },
    });
  }, [
    isDesktop,
    userPosts,
    fullscreenIndex,
    savedItemsMap,
    likedItemsMap,
    likeCountMap,
    userProfile,
    handleLikePress,
    onDesktopRailHandlersChange,
    onDesktopReviewsRequest,
    onDesktopDirectionsRequest,
    onDesktopAIRequest,
  ]);

  if (loading) {
    return (
      <SafeAreaView
        style={[
          styles.container,
          Platform.OS === 'web' ? styles.containerWeb : { height },
        ]}
        edges={['top']}
      >
        <StatusBar barStyle="light-content" backgroundColor="#0B0B0D" />
        <ActivityIndicator size="large" color="#4A7DFF" />
        <Text style={styles.loadingText}>Loading profile...</Text>
      </SafeAreaView>
    );
  }

  if (!userProfile) {
    return (
      <SafeAreaView
        style={[
          styles.container,
          Platform.OS === 'web' ? styles.containerWeb : { height },
        ]}
        edges={['top']}
      >
        <Text style={styles.errorText}>User not found</Text>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Text style={styles.goBackText}>Go Back</Text>
        </TouchableOpacity>
      </SafeAreaView>
    );
  }

  // ============================================================
  // FULLSCREEN
  // ============================================================
  if (viewMode === 'fullscreen' && selectedItem) {
    const allItems = userPosts;
    const currentIndex = allItems.findIndex(
      (item) => item.id === selectedItem.id
    );
    const initialIndex = currentIndex !== -1 ? currentIndex : 0;

    return (
      <View style={styles.fullscreenContainer}>
        <StatusBar barStyle="light-content" backgroundColor="#0B0B0D" />

        <TouchableOpacity
          style={styles.fullscreenBackButton}
          onPress={handleBackToGrid}
        >
          <Ionicons name="arrow-back" size={24} color="#FFFFFF" />
          <Text style={styles.fullscreenBackText}>Back</Text>
        </TouchableOpacity>

        <View
          style={{ flex: 1, width: '100%' }}
          onLayout={(e) => {
            if (!isDesktop) return;
            const { width: w, height: h } = e.nativeEvent.layout;
            if (
              h > 0 &&
              (Math.abs(h - (desktopItemHeight ?? 0)) > 1 ||
                Math.abs(w - (desktopItemWidth ?? 0)) > 1)
            ) {
              setDesktopItemHeight(h);
              setDesktopItemWidth(w);
            }
          }}
        >
          <FlatList
            data={allItems}
            renderItem={({ item, index }) => (
              <View
                style={{
                  height: isDesktop ? itemHeight : height,
                  width: isDesktop ? itemWidth : width,
                }}
              >
                <FullscreenItem
                  item={item}
                  index={index}
                  fullscreenIndex={fullscreenIndex}
                  isFocused={isFocused}
                  isDesktop={isDesktop}
                  cardWidth={isDesktop ? itemWidth : width}
                  cardHeight={isDesktop ? itemHeight : height}
                  userProfile={userProfile}
                  userId={userId}
                  currentUserId={currentUser?.id}
                  isSaved={savedItemsMap[item.id] || false}
                  isLiked={likedItemsMap[item.id] || false}
                  likeCount={likeCountMap[item.id] ?? item.like_count ?? 0}
                  isItemLoading={loadingItemsMap[item.id] === true}
                  onShowMore={(p) => {
                    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                    const opp = buildOpportunityFromPost(
                      p,
                      userProfile,
                      false
                    );
                    if (isDesktop && onDesktopDetailsRequest) {
                      onDesktopDetailsRequest(opp);
                    } else {
                      setSelectedOpportunity(opp);
                      setShowAIModal(true);
                    }
                  }}
                  onShare={() =>
                    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)
                  }
                  onSave={(p) => {
                    if (!currentUser?.id) return;
                    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                    setSavedItemsMap((prev) => ({
                      ...prev,
                      [p.id]: !(prev[p.id] ?? p.isSaved ?? false),
                    }));
                  }}
                  onLike={(p) => {
                    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                    handleLikePress(p);
                  }}
                  onInbox={handleInboxPress}
                  onCheckout={(item) => {
                    if (!userId || userId === currentUser?.id) return;
                    navigation.navigate('MainTabs', {
                      screen: 'Pay',
                      params: {
                        checkout: {
                          sellerId: userId,
                          sellerName: userProfile?.full_name || 'User',
                          title: item.name || 'Listing',
                          unitPrice: extractPriceFromSpecifications(item),
                          currency: 'UGX',
                          priceType: resolvePostPriceType(item),
                        },
                      },
                    });
                  }}
                  onMediaLoadStateChange={(isLoading) =>
                    handleMediaLoadStateChange(item.id, isLoading)
                  }
                  onUserPress={() =>
                    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)
                  }
                  onReviewsPress={(p) => {
                    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                    const opp = buildOpportunityFromPost(
                      p,
                      userProfile,
                      false
                    );
                    if (isDesktop && onDesktopReviewsRequest) {
                      onDesktopReviewsRequest(opp, p.name || 'Post');
                    } else {
                      setSelectedOpportunity(opp);
                      setShowReviewsModal(true);
                    }
                  }}
                  onDirectionsPress={(p) => {
                    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                    const opp = buildOpportunityFromPost(
                      p,
                      userProfile,
                      false
                    );
                    if (isDesktop && onDesktopDirectionsRequest) {
                      onDesktopDirectionsRequest(opp);
                    } else {
                      setSelectedOpportunity(opp);
                      setShowDirectionsModal(true);
                    }
                  }}
                  onAIPress={(p) => {
                    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
                    const opp = buildOpportunityFromPost(
                      p,
                      userProfile,
                      false
                    );
                    if (isDesktop && onDesktopAIRequest) {
                      onDesktopAIRequest(opp);
                    } else {
                      setSelectedOpportunity(opp);
                      setShowAIModal(true);
                    }
                  }}
                  onNaturalSize={(size) => {
                    if (!isDesktop) return;
                    if (index !== fullscreenIndex) return;
                    if (size && size.width > 0 && size.height > 0) {
                      const aspect = size.width / size.height;
                      if (!aspectCacheRef.current.has(item.id)) {
                        aspectCacheRef.current.set(item.id, aspect);
                        setAspectCacheVersion((v) => v + 1);
                      }
                      setReportedAspect(aspect);
                      reportedAspectPostIdRef.current = item.id;
                    }
                  }}
                  fillMode={desktopFillMode}
                />
              </View>
            )}
            keyExtractor={(item, index) => `fullscreen-${item.id}-${index}`}
            pagingEnabled={!isDesktop}
            showsVerticalScrollIndicator={false}
            snapToInterval={isDesktop ? undefined : height}
            snapToAlignment="start"
            decelerationRate="fast"
            initialScrollIndex={initialIndex}
            getItemLayout={(data, index) => {
              const h = isDesktop ? itemHeight : height;
              return {
                length: h,
                offset: h * index,
                index,
              };
            }}
            viewabilityConfig={FULLSCREEN_VIEWABILITY_CONFIG}
            onViewableItemsChanged={handleFullscreenViewableItemsChanged}
            extraData={`${fullscreenIndex}-${isFocused}-${
              isDesktop ? currentMediaAspect ?? 'na' : 'na'
            }-${Object.keys(loadingItemsMap)
              .map((k) => `${k}:${loadingItemsMap[k] ? 1 : 0}`)
              .join(',')}`}
            removeClippedSubviews={false}
            maxToRenderPerBatch={isDesktop ? 3 : 2}
            windowSize={isDesktop ? 5 : 3}
            scrollEventThrottle={16}
          />
        </View>

        {!isDesktop && (
          <>
            <ReviewsBottomSheet
              visible={showReviewsModal}
              productId={selectedOpportunity?.id || ''}
              productTitle={selectedOpportunity?.title || ''}
              onClose={handleCloseReviews}
            />

            <AIBottomSheet
              visible={showAIModal}
              opportunity={selectedOpportunity}
              contextHint={
                selectedOpportunity
                  ? `${userProfile.full_name || 'User'}'s post`
                  : ''
              }
              onClose={handleCloseAI}
              isDesktopView={false}
            />

            <DirectionsBottomSheet
              visible={showDirectionsModal}
              opportunity={selectedOpportunity}
              onClose={handleCloseDirections}
              isDesktopView={false}
            />
          </>
        )}

        <StyledAlert
          visible={styledAlertConfig.visible}
          title={styledAlertConfig.title}
          message={styledAlertConfig.message}
          icon={styledAlertConfig.icon}
          iconColor={styledAlertConfig.iconColor}
          buttons={styledAlertConfig.buttons}
          onClose={hideStyledAlert}
        />
      </View>
    );
  }

  // ============================================================
  // GRID
  // ============================================================
  const gridColumns = isDesktop ? DESKTOP_GRID_COLUMNS : 3;

  return (
    <SafeAreaView
      style={[styles.container, isDesktop && styles.desktopContainer]}
      edges={['top']}
    >
      <StatusBar barStyle="light-content" backgroundColor="#0B0B0D" />

      <View style={styles.header}>
        <TouchableOpacity
          style={styles.backButton}
          onPress={() => navigation.goBack()}
        >
          <Ionicons name="arrow-back" size={24} color="#FFFFFF" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>
          {userProfile.full_name || 'User'}
        </Text>
        <View style={styles.headerRight}>
          <TouchableOpacity style={styles.headerIcon}>
            <Ionicons name="ellipsis-vertical" size={22} color="#FFFFFF" />
          </TouchableOpacity>
        </View>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor="#4A7DFF"
          />
        }
        scrollEnabled={true}
      >
        <View style={styles.coverContainer}>
          {userProfile.cover_url ? (
            <Image
              source={{ uri: userProfile.cover_url }}
              style={styles.coverImage}
            />
          ) : (
            <View style={[styles.coverImage, styles.coverPlaceholder]}>
              <LinearGradient
                colors={['rgba(74,125,255,0.3)', 'rgba(74,125,255,0.1)']}
                style={styles.coverGradient}
              />
            </View>
          )}
        </View>

        <View style={styles.profileHeader}>
          <View style={styles.profileImageContainer}>
            <Image
              source={{
                uri:
                  userProfile.avatar_url ||
                  `https://ui-avatars.com/api/?name=${encodeURIComponent(
                    userProfile.full_name || 'User'
                  )}&background=4A7DFF&color=fff&size=200&bold=true`,
              }}
              style={styles.profileImage}
            />
          </View>

          <View style={styles.profileActions}>
            {!isOwnProfile && (
              <>
                <TouchableOpacity
                  style={[
                    styles.followButton,
                    isFollowing && styles.followingButton,
                  ]}
                  onPress={handleFollowPress}
                >
                  <Text
                    style={[
                      styles.followButtonText,
                      isFollowing && styles.followingButtonText,
                    ]}
                  >
                    {isFollowing ? 'Following' : 'Follow'}
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.inboxButton}
                  onPress={handleInboxPress}
                >
                  <Ionicons
                    name="chatbubble-outline"
                    size={20}
                    color="#4A7DFF"
                  />
                </TouchableOpacity>
              </>
            )}
            {isOwnProfile && (
              <TouchableOpacity
                style={styles.editProfileButton}
                onPress={() => navigation.navigate('Account')}
              >
                <Text style={styles.editProfileButtonText}>Edit Profile</Text>
              </TouchableOpacity>
            )}
          </View>
        </View>

        <View style={styles.userInfo}>
          <Text style={styles.userName}>
            {userProfile.full_name || 'User'}
          </Text>

          {userProfile.bio ? (
            <Text style={styles.userBio}>{userProfile.bio}</Text>
          ) : null}

          {(userProfile.location_city ||
            userProfile.location_region ||
            userProfile.location_country) && (
            <View style={styles.userLocation}>
              <Ionicons name="location-outline" size={14} color="#8A8AAE" />
              <Text style={styles.userLocationText}>
                {[
                  userProfile.location_city,
                  userProfile.location_region,
                  userProfile.location_country,
                ]
                  .filter(Boolean)
                  .join(', ')}
              </Text>
            </View>
          )}
        </View>

        <StatsRow
          likes={likesCount}
          followers={followersCount}
          following={followingCount}
          onStatPress={handleStatPress}
        />

        {postsLoading ? (
          <PostsLoadingSpinner />
        ) : userPosts.length === 0 ? (
          <View style={styles.emptyPosts}>
            <Ionicons name="images-outline" size={48} color="#8A8AAE" />
            <Text style={styles.emptyPostsTitle}>No posts yet</Text>
            <Text style={styles.emptyPostsSubtext}>
              {isOwnProfile
                ? 'Share your first post with the community'
                : 'This user has not posted anything yet'}
            </Text>
          </View>
        ) : (
          <PostsGrid
            items={userPosts}
            onPress={handleItemPress}
            userName={userProfile.full_name || 'User'}
            numColumns={gridColumns}
          />
        )}

        <View style={styles.bottomSpacer} />
      </ScrollView>

      <StyledAlert
        visible={styledAlertConfig.visible}
        title={styledAlertConfig.title}
        message={styledAlertConfig.message}
        icon={styledAlertConfig.icon}
        iconColor={styledAlertConfig.iconColor}
        buttons={styledAlertConfig.buttons}
        onClose={hideStyledAlert}
      />
    </SafeAreaView>
  );
};

// ============================================================
// MAIN EXPORT
// ============================================================
export const UserProfileScreen = ({
  route,
  navigation,
}: UserProfileScreenProps) => {
  const { isDesktop } = useBreakpoint();

  const [viewMode, setViewMode] = useState<'grid' | 'fullscreen'>('grid');

  const [fsState, setFsState] = useState<{
    fullscreenIndex: number;
    totalCount: number;
    currentItem: UserPost | null;
    isSaved: boolean;
    isLiked: boolean;
    likeCount: number;
    userProfile: UserProfileData | null;
  } | null>(null);

  const scrollToFullscreenIndexRef = useRef<((idx: number) => void) | null>(
    null
  );

  const [railHandlers, setRailHandlers] = useState<{
    onLike: () => void;
    onSave: () => void;
    onUser: () => void;
    onReviews: () => void;
    onDirections: () => void;
    onShare: () => void;
    onAI: () => void;
  } | null>(null);

  const [contextPanelView, setContextPanelView] = useState<
    'details' | 'reviews' | 'directions' | null
  >(null);
  const [aiViewActive, setAiViewActive] = useState(false);
  const [selectedOpportunity, setSelectedOpportunity] =
    useState<Opportunity | null>(null);
  const [selectedProductId, setSelectedProductId] = useState<string>('');
  const [selectedProductTitle, setSelectedProductTitle] =
    useState<string>('');

  if (!isDesktop) {
    return (
      <UserProfileContent
        route={route}
        navigation={navigation}
        viewMode={viewMode}
        setViewMode={setViewMode}
      />
    );
  }

  const currentItem = fsState?.currentItem || null;
  const currentUserProfile = fsState?.userProfile || null;
  const currentOpportunity = currentItem
    ? buildOpportunityFromPost(
        currentItem,
        currentUserProfile,
        fsState?.isSaved || false
      )
    : null;

  const renderDesktopActionRail = () => {
    if (viewMode !== 'fullscreen') return null;
    if (!currentItem || !railHandlers) return null;

    return (
      <FloatingActionRail
        key={`profile-rail-${currentItem.id}`}
        opportunity={currentOpportunity!}
        bottomInset={0}
        rightShift={0}
        isLiked={fsState?.isLiked || false}
        likeCount={fsState?.likeCount || 0}
        onLikePress={railHandlers.onLike}
        onUserPress={railHandlers.onUser}
        onReviewsPress={() => {
          if (!currentOpportunity) return;
          setSelectedOpportunity(currentOpportunity);
          setSelectedProductId(currentOpportunity.id);
          setSelectedProductTitle(currentOpportunity.title || 'Post');
          setAiViewActive(false);
          setContextPanelView('reviews');
        }}
        onDirectionsPress={() => {
          if (!currentOpportunity) return;
          setSelectedOpportunity(currentOpportunity);
          setAiViewActive(false);
          setContextPanelView('directions');
        }}
        onSharePress={railHandlers.onShare}
        onAIPress={() => {
          if (!currentOpportunity) return;
          setSelectedOpportunity(currentOpportunity);
          setContextPanelView(null);
          setAiViewActive(true);
        }}
        onSavePress={railHandlers.onSave}
        isSaved={fsState?.isSaved || false}
        savedCount={currentItem.saveCount || 0}
        shareCount={currentItem.share_count || 0}
        reviewCount={currentItem.comment_count || 0}
        distance={currentItem.distance || 0}
        userAvatar={currentUserProfile?.avatar_url || null}
      />
    );
  };

  const renderDesktopNavArrows = () => {
    if (viewMode !== 'fullscreen') return null;
    if (!fsState) return null;

    const atStart = fsState.fullscreenIndex === 0;
    const atEnd = fsState.fullscreenIndex >= fsState.totalCount - 1;

    return (
      <View style={{ alignItems: 'center', gap: 8 }}>
        <TouchableOpacity
          style={[styles.navArrow, atStart && styles.navArrowDisabled]}
          onPress={() => {
            if (!atStart) {
              scrollToFullscreenIndexRef.current?.(
                fsState.fullscreenIndex - 1
              );
            }
          }}
          disabled={atStart}
          activeOpacity={0.7}
        >
          <Ionicons
            name="chevron-up"
            size={28}
            color={atStart ? '#555' : '#FFFFFF'}
          />
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.navArrow, atEnd && styles.navArrowDisabled]}
          onPress={() => {
            if (!atEnd) {
              scrollToFullscreenIndexRef.current?.(
                fsState.fullscreenIndex + 1
              );
            }
          }}
          disabled={atEnd}
          activeOpacity={0.7}
        >
          <Ionicons
            name="chevron-down"
            size={28}
            color={atEnd ? '#555' : '#FFFFFF'}
          />
        </TouchableOpacity>
      </View>
    );
  };

  const isGrid = viewMode === 'grid';

  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: '#0B0B0D' }}>
      <BottomSheetModalProvider>
        <ResponsiveLayout
          currentRoute="UserProfile"
          fullWidth={isGrid}
          hideContextPanel={isGrid}
          desktopActionRail={renderDesktopActionRail()}
          desktopNavArrows={renderDesktopNavArrows()}
          feedAspectRatio={undefined}
          selectedOpportunity={
            selectedOpportunity || currentOpportunity || null
          }
          featuredOpportunities={[]}
          contextPanelView={contextPanelView}
          onContextPanelViewChange={setContextPanelView}
          selectedProductId={selectedProductId}
          selectedProductTitle={selectedProductTitle}
          selectedOpportunityForModal={selectedOpportunity}
          aiViewActive={aiViewActive}
          onAIClose={() => {
            setAiViewActive(false);
            setSelectedOpportunity(null);
            setContextPanelView(null);
          }}
          aiContextHint={
            selectedOpportunity
              ? `${currentUserProfile?.full_name || 'User'}'s post`
              : ''
          }
          directionsViewActive={contextPanelView === 'directions'}
          onDirectionsClose={() => {
            setContextPanelView(null);
            setSelectedOpportunity(null);
          }}
          onReviewsPress={(productId, productTitle) => {
            setSelectedProductId(productId);
            setSelectedProductTitle(productTitle || '');
            setAiViewActive(false);
            setContextPanelView('reviews');
          }}
          onShowMorePress={(opp) => {
            setSelectedOpportunity(opp);
            setAiViewActive(false);
            setContextPanelView('details');
          }}
          onSharePress={() => {
            /* handled inside UserProfileContent */
          }}
          onAIPress={(opp) => {
            setSelectedOpportunity(opp);
            setContextPanelView(null);
            setAiViewActive(true);
          }}
          onCloseReviews={() => {
            setContextPanelView(null);
            setSelectedProductId('');
            setSelectedProductTitle('');
          }}
          onCloseDetails={() => {
            setContextPanelView(null);
            setSelectedOpportunity(null);
          }}
        >
          <UserProfileContent
            route={route}
            navigation={navigation}
            viewMode={viewMode}
            setViewMode={setViewMode}
            onDesktopFullscreenStateChange={setFsState}
            onDesktopScrollToIndex={(fn) => {
              scrollToFullscreenIndexRef.current = fn;
            }}
            onDesktopRailHandlersChange={setRailHandlers}
            onDesktopReviewsRequest={(opp, title) => {
              setSelectedOpportunity(opp);
              setSelectedProductId(opp.id);
              setSelectedProductTitle(title);
              setAiViewActive(false);
              setContextPanelView('reviews');
            }}
            onDesktopDirectionsRequest={(opp) => {
              setSelectedOpportunity(opp);
              setAiViewActive(false);
              setContextPanelView('directions');
            }}
            onDesktopAIRequest={(opp) => {
              setSelectedOpportunity(opp);
              setContextPanelView(null);
              setAiViewActive(true);
            }}
            onDesktopDetailsRequest={(opp) => {
              setSelectedOpportunity(opp);
              setAiViewActive(false);
              setContextPanelView('details');
            }}
          />
        </ResponsiveLayout>
      </BottomSheetModalProvider>
    </GestureHandlerRootView>
  );
};

// ============================================================
// STYLES
// ============================================================
const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0B0B0D' },
  desktopContainer: { padding: 24 },
  centered: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  loadingText: { color: '#8A8AAE', fontSize: 14, marginTop: 12 },
  errorText: { color: '#E74C3C', fontSize: 18, fontWeight: 'bold' },
  goBackText: { color: '#4A7DFF', fontSize: 16, marginTop: 12 },

  itemMediaSpinnerOverlay: {
    ...StyleSheet.absoluteFill,
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 100,
    backgroundColor: 'rgba(0,0,0,0.35)',
  },

  postsLoadingContainer: {
    paddingVertical: 60,
    justifyContent: 'center',
    alignItems: 'center',
  },
  postsLoadingText: {
    color: '#8A8AAE',
    fontSize: 13,
    marginTop: 12,
  },

  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 8,
    backgroundColor: '#0B0B0D',
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'rgba(255,255,255,0.06)',
  },
  headerTitle: {
    color: '#F3F4F6',
    fontSize: 16,
    fontWeight: '600',
    flex: 1,
    textAlign: 'center',
  },
  headerRight: { flexDirection: 'row', gap: 12 },
  headerIcon: { padding: 4 },
  backButton: { padding: 4, zIndex: 10 },
  scrollContent: { paddingBottom: 20 },
  coverContainer: { height: 150, backgroundColor: '#1A1A2E' },
  coverImage: { width: '100%', height: '100%' },
  coverPlaceholder: { backgroundColor: 'rgba(74,125,255,0.1)' },
  coverGradient: { width: '100%', height: '100%' },
  profileHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    marginTop: -30,
  },
  profileImageContainer: {
    padding: 3,
    backgroundColor: '#0B0B0D',
    borderRadius: 50,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
  },
  profileImage: {
    width: 70,
    height: 70,
    borderRadius: 35,
    borderWidth: 3,
    borderColor: '#4A7DFF',
  },
  profileActions: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
  },
  followButton: {
    height: 38,
    paddingHorizontal: 20,
    justifyContent: 'center',
    backgroundColor: '#4A7DFF',
    borderRadius: 12,
  },
  followingButton: { backgroundColor: 'rgba(255,255,255,0.08)' },
  followButtonText: { color: '#FFFFFF', fontSize: 13, fontWeight: '600' },
  followingButtonText: { color: '#C4CBD3' },
  inboxButton: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.06)',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
  },
  editProfileButton: {
    height: 38,
    paddingHorizontal: 16,
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
  },
  editProfileButtonText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '500',
  },
  userInfo: {
    marginHorizontal: 16,
    marginTop: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderRadius: 16,
    backgroundColor: 'rgba(255,255,255,0.045)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.07)',
  },
  userName: { color: '#F3F4F6', fontSize: 18, fontWeight: '700' },
  userBio: {
    color: '#8A8AAE',
    fontSize: 14,
    marginTop: 6,
    lineHeight: 20,
  },
  userLocation: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 6,
  },
  userLocationText: { color: '#8A8AAE', fontSize: 12 },
  statsRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    paddingVertical: 16,
    paddingHorizontal: 16,
    marginHorizontal: 16,
    marginTop: 12,
    marginBottom: 8,
    borderRadius: 16,
    backgroundColor: 'rgba(255,255,255,0.045)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.07)',
  },
  statItem: { alignItems: 'center' },
  statNumber: { color: '#FFFFFF', fontSize: 18, fontWeight: 'bold' },
  statLabel: { color: '#8A8AAE', fontSize: 12, marginTop: 2 },

  postsGridWrap: {
    width: '100%',
    paddingHorizontal: 4,
  },
  postsGridRow: {
    flexDirection: 'row',
    width: '100%',
  },
  gridPostItem: {
    flex: 1 / 3,
    aspectRatio: 1,
    padding: 2,
    position: 'relative',
  },
  gridPostSpacer: {
    flex: 1 / 3,
    aspectRatio: 1,
    padding: 2,
  },
  gridPostImage: { width: '100%', height: '100%', borderRadius: 4 },
  gridPostPlaceholder: {
    width: '100%',
    height: '100%',
    borderRadius: 4,
    backgroundColor: 'rgba(255,255,255,0.03)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  gridVideoBadge: {
    position: 'absolute',
    top: 8,
    right: 8,
    backgroundColor: 'rgba(0,0,0,0.6)',
    borderRadius: 12,
    padding: 4,
    zIndex: 5,
  },
  gridOverlay: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: '55%',
  },
  gridGradient: { width: '100%', height: '100%' },
  gridInfo: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    padding: 8,
  },
  gridTitle: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '600',
    textShadowColor: 'rgba(0,0,0,0.8)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 3,
  },
  gridPrice: {
    color: '#4A7DFF',
    fontSize: 10,
    fontWeight: '700',
    textShadowColor: 'rgba(0,0,0,0.8)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 3,
    marginTop: 1,
  },
  gridPriceFree: {
    color: '#2ECC71',
    fontSize: 10,
    fontWeight: '700',
    textShadowColor: 'rgba(0,0,0,0.8)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 3,
    marginTop: 1,
  },
  gridPriceShowcase: {
    color: '#6C5CE7',
    fontSize: 10,
    fontWeight: '700',
    textShadowColor: 'rgba(0,0,0,0.8)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 3,
    marginTop: 1,
  },
  gridFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 2,
  },
  gridUser: {
    color: 'rgba(255,255,255,0.7)',
    fontSize: 9,
    flex: 1,
  },
  gridLikes: { color: '#F1C40F', fontSize: 9 },
  emptyPosts: { alignItems: 'center', paddingVertical: 60 },
  emptyPostsTitle: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
    marginTop: 12,
  },
  emptyPostsSubtext: {
    color: '#8A8AAE',
    fontSize: 13,
    marginTop: 4,
  },
  bottomSpacer: { height: 20 },
  fullscreenContainer: { flex: 1, backgroundColor: '#000000' },
  fullscreenBackButton: {
    position: 'absolute',
    top: 50,
    left: 16,
    flexDirection: 'row',
    alignItems: 'center',
    zIndex: 60,
    backgroundColor: 'rgba(0,0,0,0.6)',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 20,
    gap: 6,
  },
  fullscreenBackText: { color: '#FFFFFF', fontSize: 13, fontWeight: '500' },
  actionRailWrapper: {
    position: 'absolute',
    right: 16,
    top: '50%',
    transform: [{ translateY: -150 }],
    zIndex: 50,
  },
  navArrow: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
  },
  navArrowDisabled: {
    backgroundColor: 'rgba(0,0,0,0.2)',
    borderColor: 'rgba(255,255,255,0.05)',
  },
  containerWeb: {
    flex: 1,
    backgroundColor: '#0B0B0D',
    height: '100dvh' as any,
    maxHeight: '100dvh' as any,
    overflow: 'hidden',
    position: 'relative' as any,
  },
});