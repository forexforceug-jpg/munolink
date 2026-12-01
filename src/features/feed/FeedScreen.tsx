// src/features/feed/FeedScreen.tsx

import React, {
  useEffect,
  useState,
  useRef,
  useCallback,
  useMemo,
} from 'react';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../../context/AuthContext';
import { backendData } from '../../lib/backendData';
import { ResponsiveLayout } from '../../layouts/ResponsiveLayout';
import { useBreakpoint } from '../../hooks/useBreakpoint';
import {
  SceneRenderer,
  BehavioralEvent,
} from '../opportunity/renderer/SceneRenderer';
import { GuestPromptCard } from './components/GuestPromptCard';
import {
  FeedPostSkeleton,
  SkeletonPulse,
} from '../../components/LoadingSkeleton';
import {
  View,
  StyleSheet,
  Text,
  TouchableOpacity,
  Share,
  useWindowDimensions,
  Image,
  StatusBar,
  Dimensions,
  FlatList,
  ViewabilityConfig,
  ViewToken,
  Platform,
  RefreshControl,
  Linking,
} from 'react-native';
import {
  SafeAreaView,
  useSafeAreaInsets,
} from 'react-native-safe-area-context';
import { useQuery } from '@tanstack/react-query';
import { FloatingActionRail } from './components/FloatingActionRail';
import { useFeedStore } from '../../store/feedStore';
import {
  feedService,
  Opportunity,
  calculateDistance,
} from '../../services/feed.service';
import {
  BottomSheetModal,
  BottomSheetModalProvider,
} from '@gorhom/bottom-sheet';
import { ReviewsBottomSheet } from './components/ReviewsBottomSheet';
import { AIBottomSheet } from './components/AIBottomSheet';
import { DirectionsBottomSheet } from './components/DirectionsBottomSheet';
import * as Haptics from 'expo-haptics';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { recommendationService } from '../../services/recommendation.service';
import { mapItemType } from '../../utils/typeHelpers';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../navigation/types';
import { locationService, UserLocation } from '../../services/location.service';
import { LocationPicker } from './components/LocationPicker';
import { useIsFocused } from '@react-navigation/native';
import { StyledAlert } from './components/StyledAlert';
import { sharePost } from '../../utils/share';
import { getTabBarHeight } from '../../navigation/tabBarLayout';
import { useSidebarSearch } from '../search/useSidebarSearch';

const { height: screenHeight, width: screenWidth } = Dimensions.get('window');

const APP_DEEP_LINK =
  'https://expo.dev/accounts/forexforceug/projects/munolink/builds/affe04a9-726f-4d71-877f-c83907ba7414';

const SCENE_INFO_GAP = 40;

const DESKTOP_FEED_ASPECT = 9 / 16;
const DESKTOP_FALLBACK_MAX_HEIGHT = 900;

type FeedScreenNavigationProp = NativeStackNavigationProp<
  RootStackParamList,
  'MainTabs'
>;

interface FeedScreenProps {
  navigation: FeedScreenNavigationProp;
  route?: {
    params?: {
      openPostId?: string;
    };
  };
}

const FEATURED_COUNT = 14;
const GUEST_PROMPT_THRESHOLD = 3;

const VIEWABILITY_CONFIG: ViewabilityConfig = {
  itemVisiblePercentThreshold: 50,
  minimumViewTime: 300,
};

const TikTokLoadingSkeleton: React.FC<{ desktop?: boolean }> = ({ desktop }) => (
  <View style={styles.tiktokLoaderContainer}>
    <FeedPostSkeleton desktop={desktop} />
  </View>
);

const ItemMediaLoadingSkeleton: React.FC = () => (
  <View style={[styles.itemMediaSpinnerOverlay, { pointerEvents: 'none' }]}>
    <SkeletonPulse size={42} />
  </View>
);

export const FeedScreen = ({ navigation, route }: FeedScreenProps) => {
  const { height, width } = useWindowDimensions();
  const { isDesktop } = useBreakpoint();
  const { isAuthenticated, isGuest, user, logout } = useAuth();
  const isFocused = useIsFocused();
  const insets = useSafeAreaInsets();

  const tabBarHeight = getTabBarHeight(insets);
  const computedMaxVisible = Math.max(0, height - tabBarHeight);

  const [measuredVisibleHeight, setMeasuredVisibleHeight] = useState<
    number | null
  >(null);

  const visibleHeight =
    measuredVisibleHeight != null
      ? Math.min(measuredVisibleHeight, computedMaxVisible)
      : computedMaxVisible;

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
    : visibleHeight;

  const itemWidth = isDesktop
    ? desktopItemWidth ?? desktopFallbackWidth
    : width;

  const flatListRef = useRef<FlatList>(null);
  const reviewsSheetRef = useRef<BottomSheetModal>(null);
  const aiSheetRef = useRef<BottomSheetModal>(null);

  const [activeFeed, setActiveFeed] = useState<'forYou' | 'following'>(
    'forYou'
  );
  const [followingOpportunities, setFollowingOpportunities] = useState<
    Opportunity[]
  >([]);
  const [isLoadingFollowing, setIsLoadingFollowing] = useState(false);

  const [userLocation, setUserLocation] = useState<string>('Detecting...');
  const [isLocationLoading, setIsLocationLoading] = useState(true);
  const [showLocationPicker, setShowLocationPicker] = useState(false);
  const [selectedLocation, setSelectedLocation] = useState<UserLocation | null>(
    null
  );
  const [selectedLocationLabel, setSelectedLocationLabel] =
    useState<string>('');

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

  const [selectedProductId, setSelectedProductId] = useState<string>('');
  const [selectedProductTitle, setSelectedProductTitle] = useState<string>('');
  const [selectedOpportunity, setSelectedOpportunity] =
    useState<Opportunity | null>(null);
  const [showDetailsModal, setShowDetailsModal] = useState(false);
  const [showReviewsModal, setShowReviewsModal] = useState(false);
  const [showAIModal, setShowAIModal] = useState(false);
  const [showDirectionsModal, setShowDirectionsModal] = useState(false);
  const [aiViewActive, setAiViewActive] = useState(false);
  const [aiContextHint, setAiContextHint] = useState<string>('');
  const [showGuestPrompt, setShowGuestPrompt] = useState(false);
  const [swipeCount, setSwipeCount] = useState(0);
  const [contextPanelView, setContextPanelView] = useState<
    'details' | 'reviews' | 'directions' | null
  >(null);
  const {
    searchPanelOpen,
    searchPanelContent,
    onNavigate: onSidebarNavigate,
    closeSearchPanel,
  } = useSidebarSearch(navigation, isDesktop);

  const [refreshing, setRefreshing] = useState(false);
  const [feedVersion, setFeedVersion] = useState(0);

  // ✅ Feed pagination: load current + next post first (2 items), then more pages
  // as the user scrolls. This keeps database reads bounded instead of reading
  // the entire catalog on every open.
  const FEED_FIRST_LIMIT = 2;
  const FEED_PAGE_LIMIT = 4;
  const [feedPage, setFeedPage] = useState(0);
  const hasMoreFeedRef = useRef(true);
  const feedLimit = feedPage === 0 ? FEED_FIRST_LIMIT : FEED_PAGE_LIMIT;
  const feedOffset =
    feedPage === 0 ? 0 : FEED_FIRST_LIMIT + (feedPage - 1) * FEED_PAGE_LIMIT;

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

  const recommendationsRunningRef = useRef(false);
  const recommendationsAppliedForRef = useRef<unknown>(null);

  const trackedViewRef = useRef<string>('');

  const oppOpenTimeRef = useRef<number>(Date.now());
  const lastOpenOpportunityIdRef = useRef<string | null>(null);

  const hasFetchedOnceRef = useRef(false);

  const pendingOpenPostIdRef = useRef<string | null>(null);
  const lastHandledPostIdRef = useRef<string | null>(null);

  const {
    opportunities,
    currentIndex,
    isLoading,
    error,
    setOpportunities,
    setCurrentIndex,
    setLoading,
    setError,
  } = useFeedStore();

  const {
    data,
    isLoading: queryLoading,
    isFetching: queryFetching,
    error: queryError,
    status: queryStatus,
  } = useQuery({
    queryKey: ['opportunities', feedPage],
    queryFn: async () => {
      let userCoords: { latitude: number; longitude: number } | undefined;
      try {
        const loc = await locationService.getCurrentLocation();
        if (loc?.latitude != null && loc?.longitude != null) {
          userCoords = { latitude: loc.latitude, longitude: loc.longitude };
        }
      } catch (err) {
        console.log('⚠️ Could not get location for distances:', err);
      }
      return feedService.getOpportunities(userCoords, feedLimit, feedOffset);
    },
  });

  useEffect(() => {
    if (queryStatus === 'success' || queryStatus === 'error') {
      hasFetchedOnceRef.current = true;
    }
  }, [queryStatus]);

  useEffect(() => {
    const getLocation = async () => {
      try {
        setIsLocationLoading(true);
        const location = await locationService.getCurrentLocation();
        if (location) {
          const locationString = locationService.formatLocation(location);
          setUserLocation(locationString);
          setSelectedLocation(location);
          setSelectedLocationLabel(locationString);
        } else {
          const defaultLoc = 'Jinja, Uganda';
          setUserLocation(defaultLoc);
          setSelectedLocationLabel(defaultLoc);
        }
      } catch (error) {
        console.error('Error getting location:', error);
        setUserLocation('Jinja, Uganda');
        setSelectedLocationLabel('Jinja, Uganda');
      } finally {
        setIsLocationLoading(false);
      }
    };
    getLocation();
  }, []);

  const handleLocationSelect = useCallback(
    (location: UserLocation | null, label: string) => {
      console.log('📍 Location selected:', label);

      if (location) {
        setSelectedLocation(location);
        setSelectedLocationLabel(label);
        setUserLocation(label);

        if (data && data.length > 0) {
          (async () => {
            try {
              let result: Opportunity[] = [];

              if (user?.id) {
                result =
                  await recommendationService.getPersonalizedRecommendations(
                    data,
                    user.id,
                    location
                  );
              } else {
                result = await recommendationService.getNewUserRecommendations(
                  data,
                  location
                );
              }

              const withDistances = result.map((opp) => {
                if (
                  opp.userLatitude != null &&
                  opp.userLongitude != null
                ) {
                  return {
                    ...opp,
                    distance: calculateDistance(
                      location.latitude,
                      location.longitude,
                      opp.userLatitude,
                      opp.userLongitude
                    ),
                  };
                }
                return opp;
              });

              setFeedPage(0);
              hasMoreFeedRef.current = true;
              setOpportunities(withDistances);
            } catch (error) {
              console.error('Error refreshing recommendations:', error);
            }
          })();
        }
      } else {
        setUserLocation(label);
        setSelectedLocationLabel(label);
        setSelectedLocation(null);
      }
    },
    [data, user?.id, setOpportunities]
  );

  const uniqueOpportunities = useMemo(() => {
    if (!opportunities || opportunities.length === 0) return [];
    const map = new Map<string, Opportunity>();
    opportunities.forEach((item) => {
      if (!map.has(item.id)) {
        map.set(item.id, item);
      }
    });
    return Array.from(map.values());
  }, [opportunities]);

  const activeFeedItems = useMemo(() => {
    return activeFeed === 'following'
      ? followingOpportunities
      : uniqueOpportunities;
  }, [activeFeed, followingOpportunities, uniqueOpportunities]);

  const currentOpportunity = useMemo(() => {
    if (!activeFeedItems || activeFeedItems.length === 0) return null;
    if (currentIndex < 0 || currentIndex >= activeFeedItems.length)
      return null;
    return activeFeedItems[currentIndex] || null;
  }, [activeFeedItems, currentIndex]);

  // Featured rail is sourced independently from the personalized feed:
  // admin-curated `featured_opportunities` first, then trending by engagement.
  const { data: featuredOpportunitiesData } = useQuery({
    queryKey: ['featured-opportunities', feedVersion, data?.length ?? 0],
    queryFn: () =>
      feedService.getFeaturedOpportunities(data ?? [], FEATURED_COUNT),
    enabled: Boolean(data && data.length > 0),
    staleTime: 60_000,
  });

  const featuredOpportunities = useMemo(
    () => featuredOpportunitiesData ?? [],
    [featuredOpportunitiesData]
  );

  useEffect(() => {
    if (queryError) {
      setError(queryError.message);
    }
    setLoading(queryLoading);
  }, [queryError, queryLoading, setError, setLoading]);

  const loadFollowingFeed = useCallback(async () => {
    if (!user?.id) {
      setFollowingOpportunities([]);
      return;
    }

    setIsLoadingFollowing(true);
    try {
      const { data: followRows, error: followError } = await (
        backendData as any
      )
        .from('follows')
        .select('following_id')
        .eq('follower_id', user.id);

      if (followError) throw followError;

      const followedIds: string[] = (followRows || [])
        .map((r: any) => r.following_id)
        .filter(Boolean);

      if (followedIds.length === 0) {
        setFollowingOpportunities([]);
        return;
      }

      let userCoords: { latitude: number; longitude: number } | undefined;
      try {
        const loc = await locationService.getCurrentLocation();
        if (loc?.latitude != null && loc?.longitude != null) {
          userCoords = { latitude: loc.latitude, longitude: loc.longitude };
        }
      } catch {
        /* ignore */
      }

      const raw = await feedService.getOpportunities(
        userCoords,
        2,
        0,
        followedIds,
      );

      setFollowingOpportunities(raw || []);
    } catch (err) {
      if (__DEV__) console.error('❌ Failed to load Following feed:', err);
      setFollowingOpportunities([]);
    } finally {
      setIsLoadingFollowing(false);
    }
  }, [user?.id]);

  useEffect(() => {
    if (activeFeed === 'following') {
      loadFollowingFeed();
    }
  }, [activeFeed, loadFollowingFeed]);

  useEffect(() => {
    setCurrentIndex(0);
    setContextPanelView(null);
    setFeedVersion((v) => v + 1);
    // ✅ Reset pagination when the feed tab changes.
    setFeedPage(0);
    hasMoreFeedRef.current = true;
    requestAnimationFrame(() => {
      try {
        flatListRef.current?.scrollToOffset({ offset: 0, animated: false });
      } catch {
        /* noop */
      }
    });
  }, [activeFeed, setCurrentIndex]);

  useEffect(() => {
    const openPostId = route?.params?.openPostId;
    if (openPostId) {
      pendingOpenPostIdRef.current = openPostId;
      setActiveFeed('forYou');
      if (__DEV__) console.log('📌 Pending deep-linked post:', openPostId);
    }
  }, [route?.params?.openPostId]);

  useEffect(() => {
    const openPostId = pendingOpenPostIdRef.current;

    if (!openPostId) return;
    if (uniqueOpportunities.some((o) => o.id === openPostId)) return;

    let cancelled = false;

    (async () => {
      if (__DEV__) {
        console.log('🟣 [DeepLink] Fetching post by id:', openPostId);
      }

      let userCoords: { latitude: number; longitude: number } | undefined;
      try {
        const loc = await locationService.getCurrentLocation();
        if (loc?.latitude != null && loc?.longitude != null) {
          userCoords = { latitude: loc.latitude, longitude: loc.longitude };
        }
      } catch {
        /* ignore */
      }

      const single = await feedService.getOpportunityById(
        openPostId,
        userCoords
      );

      if (cancelled) return;

      if (!single) {
        if (__DEV__) {
          console.warn('🟣 [DeepLink] Post not found in DB:', openPostId);
        }
        pendingOpenPostIdRef.current = null;
        lastHandledPostIdRef.current = openPostId;
        return;
      }

      if (__DEV__) {
        console.log('🟣 [DeepLink] Injected post into feed:', single.title);
      }

      setCurrentIndex(0);
      setOpportunities([single, ...opportunities]);
      setFeedVersion((v) => v + 1);
    })();

    return () => {
      cancelled = true;
    };
  }, [
    uniqueOpportunities,
    opportunities,
    setCurrentIndex,
    setOpportunities,
  ]);

  useEffect(() => {
    const openPostId = pendingOpenPostIdRef.current;
    if (!openPostId) return;
    if (uniqueOpportunities.length === 0) return;
    if (lastHandledPostIdRef.current === openPostId) return;

    const index = uniqueOpportunities.findIndex((o) => o.id === openPostId);
    if (index === -1) {
      if (__DEV__) {
        console.log('⚠️ Deep-linked post not in feed yet:', openPostId);
      }
      return;
    }

    if (__DEV__) {
      console.log(
        '✅ Scrolling to deep-linked post:',
        openPostId,
        'index:',
        index
      );
    }

    let cancelled = false;
    let attempts = 0;

    const tryScroll = () => {
      if (cancelled) return;
      attempts++;

      try {
        flatListRef.current?.scrollToIndex({ index, animated: false });
        setCurrentIndex(index);

        lastHandledPostIdRef.current = openPostId;
        pendingOpenPostIdRef.current = null;

        try {
          navigation.setParams({ openPostId: undefined } as any);
        } catch {
          /* noop */
        }

        if (__DEV__) console.log('🎯 Scrolled to post on attempt', attempts);
      } catch (err) {
        if (attempts < 20) {
          setTimeout(tryScroll, 150);
        } else if (__DEV__) {
          console.warn(
            '❌ Gave up scrolling to post after',
            attempts,
            'attempts:',
            err
          );
        }
      }
    };

    const timer = setTimeout(tryScroll, 300);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [uniqueOpportunities, navigation, setCurrentIndex]);

  const handleScrollToIndexFailed = useCallback(
    (info: {
      index: number;
      highestMeasuredFrameIndex: number;
      averageItemLength: number;
    }) => {
      setTimeout(() => {
        try {
          flatListRef.current?.scrollToIndex({
            index: info.index,
            animated: false,
            viewPosition: 0,
          });
        } catch (err) {
          /* noop */
        }
      }, 200);
    },
    []
  );

  useEffect(() => {
    if (!user?.id) return;
    const postIds = activeFeedItems.map((o) => o.id);
    if (postIds.length === 0) return;

    let cancelled = false;
    (async () => {
      try {
        const { data, error } = await (backendData as any)
          .from('likes')
          .select('post_id')
          .eq('user_id', user.id)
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
  }, [user?.id, activeFeedItems]);

  useEffect(() => {
    if (activeFeedItems.length === 0) return;

    setLoadingItemsMap((prev) => {
      const next = { ...prev };
      let changed = false;
      for (const opp of activeFeedItems) {
        if (next[opp.id] === undefined) {
          next[opp.id] = true;
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [activeFeedItems]);

  const handleMediaLoadStateChange = useCallback(
    (opportunityId: string, isLoading: boolean) => {
      setLoadingItemsMap((prev) => {
        if (prev[opportunityId] === isLoading) return prev;
        return { ...prev, [opportunityId]: isLoading };
      });
    },
    []
  );

  const handleRefresh = useCallback(async () => {
    if (refreshing) return;
    setRefreshing(true);
    // ✅ Reset pagination on refresh.
    setFeedPage(0);
    hasMoreFeedRef.current = true;

    try {
      if (activeFeed === 'following') {
        await loadFollowingFeed();
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        return;
      }

      let userCoords: { latitude: number; longitude: number } | undefined;
      try {
        const loc = await locationService.getCurrentLocation();
        if (loc?.latitude != null && loc?.longitude != null) {
          userCoords = { latitude: loc.latitude, longitude: loc.longitude };
        }
      } catch (err) {
        if (__DEV__) console.log('⚠️ Refresh: no location, using fallback');
      }

      const freshRaw = await feedService.getOpportunities(userCoords);

      if (!freshRaw || freshRaw.length === 0) {
        if (__DEV__)
          console.log('ℹ️ Refresh returned no data — keeping existing');
        return;
      }

      let result: Opportunity[] = freshRaw;
      try {
        if (user?.id) {
          const personalized =
            await recommendationService.getPersonalizedRecommendations(
              freshRaw,
              user.id
            );
          if (personalized && personalized.length > 0) {
            result = personalized;
          }
        } else {
          const anon =
            await recommendationService.getNewUserRecommendations(freshRaw);
          if (anon && anon.length > 0) result = anon;
        }
      } catch (err) {
        if (__DEV__) console.warn('⚠️ Refresh recommender failed:', err);
      }

      if (userCoords) {
        result = result.map((opp) => {
          if (opp.userLatitude != null && opp.userLongitude != null) {
            return {
              ...opp,
              distance: calculateDistance(
                userCoords!.latitude,
                userCoords!.longitude,
                opp.userLatitude,
                opp.userLongitude
              ),
            };
          }
          return opp;
        });
      }

      setOpportunities(result);
      setCurrentIndex(0);
      setContextPanelView(null);

      lastOpenOpportunityIdRef.current = null;
      trackedViewRef.current = '';

      setFeedVersion((v) => v + 1);

      requestAnimationFrame(() => {
        try {
          flatListRef.current?.scrollToOffset({ offset: 0, animated: false });
        } catch {
          /* noop */
        }
      });

      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch (err) {
      if (__DEV__) console.error('❌ Refresh failed:', err);
    } finally {
      setRefreshing(false);
    }
  }, [
    refreshing,
    activeFeed,
    loadFollowingFeed,
    user?.id,
    setOpportunities,
    setCurrentIndex,
  ]);

  const isLoadingMore = queryFetching && feedPage > 0;
  const canLoadMore = hasMoreFeedRef.current && !isLoadingMore;

  const loadMoreFeed = useCallback(() => {
    if (!canLoadMore) return;
    setFeedPage((p) => p + 1);
  }, [canLoadMore]);

  useEffect(() => {
    if (!data || data.length === 0) return;

    // ✅ Track whether more pages exist (a short page means the end).
    if (data.length < feedLimit) {
      hasMoreFeedRef.current = false;
    }

    if (recommendationsAppliedForRef.current === data) return;
    if (recommendationsRunningRef.current) return;

    recommendationsAppliedForRef.current = data;
    recommendationsRunningRef.current = true;

    (async () => {
      try {
        let result: Opportunity[] = [];

        if (user?.id) {
          result = await recommendationService.getPersonalizedRecommendations(
            data,
            user.id
          );

          if (result.length > 0) {
            for (const item of result.slice(0, 3)) {
              recommendationService
                .trackInteraction(
                  user.id,
                  item.id,
                  'view',
                  mapItemType(item.type)
                )
                .catch(() => {});
            }
          }
        } else {
          result = await recommendationService.getNewUserRecommendations(data);
        }

        if (result && result.length > 0) {
          // Page 0 replaces the feed; subsequent pages append as the user scrolls.
          if (feedPage === 0) {
            setOpportunities(result);
          } else {
            const currentOpps = useFeedStore.getState().opportunities;
            setOpportunities([...currentOpps, ...result]);
          }
        }
      } catch (error) {
        console.error('❌ Error applying recommendations:', error);
      } finally {
        recommendationsRunningRef.current = false;
      }
    })();
  }, [data, user?.id, setOpportunities, feedPage, feedLimit]);

  const trackOpportunityView = useCallback(
    async (opportunity: Opportunity) => {
      if (trackedViewRef.current === opportunity.id) return;

      if (user?.id) {
        try {
          trackedViewRef.current = opportunity.id;
          await recommendationService.trackInteraction(
            user.id,
            opportunity.id,
            'view',
            mapItemType(opportunity.type)
          );
        } catch (error) {
          if (__DEV__) {
            console.log('⚠️ Tracking view failed:', error);
          }
        }
      }
    },
    [user?.id]
  );

  useEffect(() => {
    if (swipeCount >= GUEST_PROMPT_THRESHOLD && !isAuthenticated && isGuest) {
      setShowGuestPrompt(true);
    }
  }, [swipeCount, isAuthenticated, isGuest]);

  const onViewableItemsChangedRef = useRef<
    | ((info: {
        viewableItems: ViewToken<Opportunity>[];
        changed: ViewToken<Opportunity>[];
      }) => void)
    | null
  >(null);

  onViewableItemsChangedRef.current = (info) => {
    const { viewableItems } = info;
    if (!viewableItems || viewableItems.length === 0) return;

    const firstItem = viewableItems[0];
    const index = firstItem.index;

    if (index === null || index === undefined) return;
    if (index === currentIndex) return;
    if (index < 0 || index >= activeFeedItems.length) return;

    const nextOpp = activeFeedItems[index];
    const prevOpp = activeFeedItems[currentIndex];

    if (prevOpp && lastOpenOpportunityIdRef.current === prevOpp.id) {
      const timeSpent = Date.now() - oppOpenTimeRef.current;
      const closeEvent: BehavioralEvent = {
        type: 'opportunity_close',
        timeSpent,
      };
      if (__DEV__) console.log('📊 Behavioral Event:', closeEvent);
    }

    if (nextOpp) {
      oppOpenTimeRef.current = Date.now();
      lastOpenOpportunityIdRef.current = nextOpp.id;
      const openEvent: BehavioralEvent = {
        type: 'opportunity_open',
        sceneIndex: 0,
        sceneType: 'media',
        source: 'swipe',
      };
      if (__DEV__) console.log('📊 Behavioral Event:', openEvent);
    }

    setCurrentIndex(index);

    if (!isAuthenticated && isGuest) {
      setSwipeCount((prev) => prev + 1);
    }

    if (nextOpp) {
      trackOpportunityView(nextOpp);
    }
    setContextPanelView(null);
  };

  const handleViewableItemsChanged = useRef(
    (info: {
      viewableItems: ViewToken<Opportunity>[];
      changed: ViewToken<Opportunity>[];
    }) => {
      onViewableItemsChangedRef.current?.(info);
    }
  ).current;

  useEffect(() => {
    if (
      activeFeedItems.length > 0 &&
      lastOpenOpportunityIdRef.current === null
    ) {
      const firstOpp = activeFeedItems[currentIndex];
      if (firstOpp) {
        lastOpenOpportunityIdRef.current = firstOpp.id;
        oppOpenTimeRef.current = Date.now();
        if (__DEV__) {
          console.log('📊 Behavioral Event:', {
            type: 'opportunity_open',
            sceneIndex: 0,
            sceneType: 'media',
            source: 'tap',
          });
        }
      }
    }
  }, [activeFeedItems, currentIndex]);

  // ============================================================
  // ACTION HANDLERS
  // ============================================================
  const handleReviewsPress = useCallback(
    (productId: string, productTitle?: string) => {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      setSelectedProductId(productId);
      setSelectedProductTitle(productTitle || '');

      if (isDesktop) {
        const opp = activeFeedItems[currentIndex] ?? null;
        if (opp) setSelectedOpportunity(opp);
        setAiViewActive(false);
        setContextPanelView('reviews');
      } else {
        setShowReviewsModal(true);
      }
    },
    [isDesktop, activeFeedItems, currentIndex]
  );

  const handleSharePress = useCallback(
    async (opportunity: Opportunity) => {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      try {
        if (user?.id) {
          await recommendationService.trackInteraction(
            user.id,
            opportunity.id,
            'share',
            mapItemType(opportunity.type)
          );
        }
      } catch (error) {
        console.error('Error tracking share:', error);
      }

      try {
        await sharePost({
          id: opportunity.id,
          title: opportunity.title,
          price: opportunity.price,
          currency: opportunity.currency,
          sellerName: opportunity.userFullName,
        });
      } catch (error) {
        console.error('Share error:', error);
      }
    },
    [user?.id]
  );

  const handleDirectionsPress = useCallback(
    (userName: string, area: string) => {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);

      if (isDesktop) {
        const opp = activeFeedItems[currentIndex] ?? null;
        if (opp) setSelectedOpportunity(opp);
        setAiViewActive(false);
        setContextPanelView('directions');
        return;
      }

      setShowDirectionsModal(true);
    },
    [isDesktop, activeFeedItems, currentIndex]
  );

  const handleAIPress = useCallback(
    (opportunity: Opportunity) => {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
      setSelectedOpportunity(opportunity);
      setAiContextHint('');

      if (isDesktop) {
        setContextPanelView(null);
        setAiViewActive(true);
      } else {
        setShowAIModal(true);
      }
    },
    [isDesktop]
  );

  const handleCloseAI = useCallback(() => {
    setShowAIModal(false);
    setAiViewActive(false);
    setSelectedOpportunity(null);
    setAiContextHint('');
    setContextPanelView(null);
  }, []);

  const handleCloseDirections = useCallback(() => {
    setShowDirectionsModal(false);
    setSelectedOpportunity(null);
    setContextPanelView(null);
  }, []);

  const handleShowMorePress = useCallback(
    (opportunity: Opportunity) => {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      setSelectedOpportunity(opportunity);

      if (isDesktop) {
        setAiViewActive(false);
        setContextPanelView('details');
      } else {
        setShowDetailsModal(true);
      }
    },
    [isDesktop]
  );

  const handleLovePress = useCallback(
    (opportunity: Opportunity, isLoved: boolean) => {
      if (!isAuthenticated) {
        showStyledAlert({
          title: '🔒 Join Munolink',
          message: 'Create a free account to save opportunities.',
          icon: 'lock-closed',
          iconColor: '#4A7DFF',
          buttons: [
            {
              text: 'Continue Browsing',
              style: 'cancel',
              onPress: hideStyledAlert,
            },
            {
              text: 'Join Now',
              style: 'primary',
              onPress: () => {
                hideStyledAlert();
                navigation.navigate('Join');
              },
            },
          ],
        });
        return;
      }
      if (user?.id && isLoved) {
        setSavedItemsMap((prev) => ({
          ...prev,
          [opportunity.id]: true,
        }));
        recommendationService
          .trackInteraction(
            user.id,
            opportunity.id,
            'save',
            mapItemType(opportunity.type)
          )
          .catch(() => {});
      }
    },
    [isAuthenticated, navigation, user?.id, showStyledAlert, hideStyledAlert]
  );

  const handleSavePress = useCallback(
    async (opportunity: Opportunity) => {
      if (!isAuthenticated || !user?.id) {
        showStyledAlert({
          title: '🔒 Join Munolink',
          message: 'Create a free account to save items.',
          icon: 'lock-closed',
          iconColor: '#4A7DFF',
          buttons: [
            {
              text: 'Continue Browsing',
              style: 'cancel',
              onPress: hideStyledAlert,
            },
            {
              text: 'Join Now',
              style: 'primary',
              onPress: () => {
                hideStyledAlert();
                navigation.navigate('Join');
              },
            },
          ],
        });
        return;
      }

      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);

      const currentlySaved = savedItemsMap[opportunity.id] || false;
      const nextSaved = !currentlySaved;

      setSavedItemsMap((prev) => ({
        ...prev,
        [opportunity.id]: nextSaved,
      }));

      try {
        if (nextSaved) {
          const { error } = await (backendData as any)
            .from('saves')
            .insert({ user_id: user.id, post_id: opportunity.id });

          if (error && (error as any).code !== '23505') throw error;
        } else {
          const { error } = await (backendData as any)
            .from('saves')
            .delete()
            .eq('user_id', user.id)
            .eq('post_id', opportunity.id);

          if (error) throw error;
        }

        recommendationService
          .trackInteraction(
            user.id,
            opportunity.id,
            nextSaved ? 'save' : 'unsave',
            mapItemType(opportunity.type)
          )
          .catch(() => {});
      } catch (err) {
        console.error('Save toggle failed:', err);
        setSavedItemsMap((prev) => ({
          ...prev,
          [opportunity.id]: currentlySaved,
        }));
      }
    },
    [
      isAuthenticated,
      navigation,
      user?.id,
      savedItemsMap,
      showStyledAlert,
      hideStyledAlert,
    ]
  );

  const handleLikePress = useCallback(
    async (opportunity: Opportunity) => {
      if (!isAuthenticated || !user?.id) {
        showStyledAlert({
          title: '🔒 Join Munolink',
          message: 'Create a free account to like posts.',
          icon: 'lock-closed',
          iconColor: '#4A7DFF',
          buttons: [
            {
              text: 'Continue Browsing',
              style: 'cancel',
              onPress: hideStyledAlert,
            },
            {
              text: 'Join Now',
              style: 'primary',
              onPress: () => {
                hideStyledAlert();
                navigation.navigate('Join');
              },
            },
          ],
        });
        return;
      }

      const currentlyLiked = likedItemsMap[opportunity.id] || false;
      const nextLiked = !currentlyLiked;

      setLikedItemsMap((prev) => ({ ...prev, [opportunity.id]: nextLiked }));
      setLikeCountMap((prev) => {
        const current = prev[opportunity.id] ?? opportunity.likeCount ?? 0;
        return {
          ...prev,
          [opportunity.id]: Math.max(0, current + (nextLiked ? 1 : -1)),
        };
      });

      try {
        if (nextLiked) {
          const { error } = await (backendData as any)
            .from('likes')
            .insert({ user_id: user.id, post_id: opportunity.id });
          if (error && (error as any).code !== '23505') throw error;
        } else {
          const { error } = await (backendData as any)
            .from('likes')
            .delete()
            .eq('user_id', user.id)
            .eq('post_id', opportunity.id);
          if (error) throw error;
        }
      } catch (err) {
        console.error('Like toggle failed:', err);
        setLikedItemsMap((prev) => ({
          ...prev,
          [opportunity.id]: currentlyLiked,
        }));
        setLikeCountMap((prev) => {
          const current = prev[opportunity.id] ?? opportunity.likeCount ?? 0;
          return {
            ...prev,
            [opportunity.id]: Math.max(
              0,
              current + (currentlyLiked ? 1 : -1)
            ),
          };
        });
      }
    },
    [
      isAuthenticated,
      user?.id,
      likedItemsMap,
      navigation,
      showStyledAlert,
      hideStyledAlert,
    ]
  );

  const handleInboxPress = useCallback(() => {
    if (!currentOpportunity) {
      return;
    }

    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);

    if (!isAuthenticated) {
      showStyledAlert({
        title: '🔒 Join Munolink',
        message: 'Create a free account to message sellers and providers.',
        icon: 'lock-closed',
        iconColor: '#4A7DFF',
        buttons: [
          {
            text: 'Continue Browsing',
            style: 'cancel',
            onPress: hideStyledAlert,
          },
          {
            text: 'Join Now',
            style: 'primary',
            onPress: () => {
              hideStyledAlert();
              navigation.navigate('Join');
            },
          },
        ],
      });
      return;
    }

    const targetUserId = currentOpportunity.userId || '';
    const targetUserName = currentOpportunity.userFullName || 'User';

    navigation.navigate('Inbox', {
      userId: targetUserId,
      userName: targetUserName,
    });
  }, [
    currentOpportunity,
    isAuthenticated,
    navigation,
    showStyledAlert,
    hideStyledAlert,
  ]);

  const scrollToIndex = useCallback(
    (index: number) => {
      if (
        flatListRef.current &&
        index >= 0 &&
        index < activeFeedItems.length
      ) {
        flatListRef.current.scrollToIndex({
          index,
          animated: true,
        });
        setCurrentIndex(index);
        setContextPanelView(null);
      }
    },
    [activeFeedItems.length, setCurrentIndex]
  );

  const goToNext = useCallback(() => {
    if (currentIndex < activeFeedItems.length - 1) {
      scrollToIndex(currentIndex + 1);
    }
  }, [currentIndex, activeFeedItems.length, scrollToIndex]);

  const goToPrevious = useCallback(() => {
    if (currentIndex > 0) {
      scrollToIndex(currentIndex - 1);
    }
  }, [currentIndex, scrollToIndex]);

  // ✅ NEW: Featured card tap in the ContextPanel → scroll center feed.
  const handleFeaturedItemPress = useCallback(
    (opportunity: Opportunity) => {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);

      const idx = activeFeedItems.findIndex(
        (o) => o.id === opportunity.id
      );
      if (idx === -1) {
        if (__DEV__) {
          console.warn(
            '⭐ Featured item not in active feed:',
            opportunity.id
          );
        }
        // Admin-featured posts may not be part of the personalized feed.
        // Open the details panel instead of doing nothing.
        handleShowMorePress(opportunity);
        return;
      }

      // Reset the panel back to Featured before scrolling.
      setContextPanelView(null);
      setAiViewActive(false);
      setSelectedOpportunity(null);
      setSelectedProductId('');
      setSelectedProductTitle('');

      scrollToIndex(idx);
    },
    [activeFeedItems, scrollToIndex, handleShowMorePress]
  );

  const renderDesktopNavArrows = useCallback(() => {
    if (!isDesktop) return null;

    return (
      <View style={{ alignItems: 'center', gap: 8 }}>
        <TouchableOpacity
          style={[
            styles.navArrow,
            currentIndex === 0 && styles.navArrowDisabled,
          ]}
          onPress={goToPrevious}
          disabled={currentIndex === 0}
          activeOpacity={0.7}
        >
          <Ionicons
            name="chevron-up"
            size={28}
            color={currentIndex === 0 ? '#555' : '#FFFFFF'}
          />
        </TouchableOpacity>
        <TouchableOpacity
          style={[
            styles.navArrow,
            currentIndex === activeFeedItems.length - 1 &&
              styles.navArrowDisabled,
          ]}
          onPress={goToNext}
          disabled={currentIndex === activeFeedItems.length - 1}
          activeOpacity={0.7}
        >
          <Ionicons
            name="chevron-down"
            size={28}
            color={
              currentIndex === activeFeedItems.length - 1
                ? '#555'
                : '#FFFFFF'
            }
          />
        </TouchableOpacity>
      </View>
    );
  }, [
    isDesktop,
    currentIndex,
    activeFeedItems.length,
    goToPrevious,
    goToNext,
  ]);

  const renderDesktopActionRail = useCallback(() => {
    if (!isDesktop) return null;
    const opp = activeFeedItems[currentIndex];
    if (!opp) return null;

    return (
      <FloatingActionRail
        key={`desktop-rail-${opp.id}`}
        opportunity={opp}
        bottomInset={0}
        rightShift={0}
        isLiked={likedItemsMap[opp.id] || false}
        likeCount={likeCountMap[opp.id] ?? opp.likeCount ?? 0}
        onLikePress={handleLikePress}
        onUserPress={() => {
          navigation.navigate('UserProfile' as any, {
            userId: opp.userId,
            userName: opp.userFullName || 'User',
          });
        }}
        onReviewsPress={(productId) =>
          handleReviewsPress(productId, opp.title)
        }
        onDirectionsPress={() => {
          setSelectedOpportunity(opp);
          setContextPanelView('directions');
        }}
        onSharePress={handleSharePress}
        onAIPress={() => {
          setSelectedOpportunity(opp);
          setContextPanelView(null);
          setAiViewActive(true);
        }}
        onSavePress={handleSavePress}
        isSaved={savedItemsMap[opp.id] || false}
        savedCount={savedItemsMap[opp.id] ? 1 : opp.saveCount || 0}
        shareCount={opp.shareCount || 0}
        reviewCount={opp.commentCount || 0}
        distance={opp.distance || 0}
        userAvatar={opp.userAvatar || null}
      />
    );
  }, [
    isDesktop,
    activeFeedItems,
    currentIndex,
    likedItemsMap,
    likeCountMap,
    savedItemsMap,
    handleLikePress,
    handleReviewsPress,
    handleSharePress,
    handleSavePress,
    navigation,
  ]);

  const renderItem = useCallback(
    ({ item, index }: { item: Opportunity; index: number }) => {
      const isSaved = savedItemsMap[item.id] || false;
      const isLiked = likedItemsMap[item.id] || false;
      const isVisible = isFocused && index === currentIndex;
      const isItemLoading = loadingItemsMap[item.id] === true;
      const specs = (item as any).specifications || {};

      let price = item.price || 0;
      let priceType:
        | 'fixed'
        | 'negotiable'
        | 'starting_from'
        | 'free'
        | 'showcase' = 'fixed';
      const specifications = (
        item as Opportunity & {
          specifications?: Record<string, unknown>;
        }
      ).specifications;

      if (specifications) {
        const specPrice =
          specifications.price || specifications.regular_price || null;
        if (specPrice) {
          price =
            typeof specPrice === 'number'
              ? specPrice
              : parseFloat(String(specPrice));
        }
        if (
          specifications.price_type === 'fixed' ||
          specifications.price_type === 'negotiable' ||
          specifications.price_type === 'starting_from' ||
          specifications.price_type === 'free' ||
          specifications.price_type === 'showcase'
        ) {
          priceType = specifications.price_type as any;
        }
      }

      if (
        (price === 0 || price === null || price === undefined) &&
        priceType !== 'free' &&
        priceType !== 'showcase'
      ) {
        price = 0;
        priceType = 'free';
      }

      const mediaItems = [];
      let videoThumbnail: string | undefined = undefined;

      if (item.catalogImages && item.catalogImages.length > 0) {
        videoThumbnail = item.catalogImages[0];
      } else if (item.imageUrl) {
        videoThumbnail = item.imageUrl;
      } else {
        const encodedTitle = encodeURIComponent(item.title || 'Video');
        videoThumbnail = `https://via.placeholder.com/400x400/1A2A4F/4A7DFF?text=${encodedTitle.substring(
          0,
          20
        )}`;
      }

      if (item.video) {
        mediaItems.push({
          type: 'video' as const,
          url: item.video,
          thumbnail: videoThumbnail,
        });
      }

      if (item.catalogImages && item.catalogImages.length > 0) {
        for (const img of item.catalogImages) {
          if (mediaItems.some((m) => m.url === img)) continue;
          mediaItems.push({ type: 'image' as const, url: img });
        }
      } else if (item.imageUrl && !item.video) {
        mediaItems.push({ type: 'image' as const, url: item.imageUrl });
      }

      if (mediaItems.length === 0) {
        const placeholderText = encodeURIComponent(item.title || 'Item');
        mediaItems.push({
          type: 'image' as const,
          url: `https://via.placeholder.com/400x400/1A2A4F/4A7DFF?text=${placeholderText.substring(
            0,
            20
          )}`,
        });
      }

      const frameWidth = isDesktop ? itemWidth : width;
      const frameHeight = isDesktop ? itemHeight : visibleHeight;

      return (
        <View
          style={{
            height: frameHeight,
            width: frameWidth,
            justifyContent: 'center',
            alignItems: 'center',
            position: 'relative',
          }}
        >
          <SceneRenderer
            media={mediaItems}
            title={item.title}
            price={price}
            filter={specs.filter ?? null}
            textOverlays={specs.text_overlays ?? null}
            priceType={priceType}
            currency={item.currency || 'UGX'}
            userName={item.userFullName || 'User'}
            userAvatar={item.userAvatar || null}
            userIsVerified={item.userIsVerified === true}
            description={item.description || null}
            rating={null}
            area={item.area || null}
            inStock={true}
            type={item.type || 'product'}
            createdAt={item.createdAt}
            isDesktop={isDesktop}
            width={frameWidth}
            height={frameHeight}
            onShowMore={() => handleShowMorePress(item)}
            onShare={() => handleSharePress(item)}
            onSave={() => handleSavePress(item)}
            onCheckoutPress={
              item.userId
                ? () =>
                    navigation.navigate('MainTabs', {
                      screen: 'Pay',
                      params: {
                        checkout: {
                          sellerId: item.userId,
                          sellerName: item.userFullName || 'User',
                          title: item.title || 'Listing',
                          unitPrice: price,
                          currency: item.currency || 'UGX',
                          priceType,
                        },
                      },
                    })
                : undefined
            }
            onInboxPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
              if (!isAuthenticated) {
                showStyledAlert({
                  title: '🔒 Join Munolink',
                  message:
                    'Create a free account to message sellers and providers.',
                  icon: 'lock-closed',
                  iconColor: '#4A7DFF',
                  buttons: [
                    {
                      text: 'Continue Browsing',
                      style: 'cancel',
                      onPress: hideStyledAlert,
                    },
                    {
                      text: 'Join Now',
                      style: 'primary',
                      onPress: () => {
                        hideStyledAlert();
                        navigation.navigate('Join');
                      },
                    },
                  ],
                });
                return;
              }
              navigation.navigate('Inbox', {
                userId: item.userId || '',
                userName: item.userFullName || 'User',
              });
            }}
            showInboxButton={item.userId !== user?.id}
            onMediaLoadStateChange={(isLoading) =>
              handleMediaLoadStateChange(item.id, isLoading)
            }
            onSceneChange={(sceneIdx, source) => {
              if (__DEV__)
                console.log(`Scene changed to: ${sceneIdx}`, source);
            }}
            onBehavioralEvent={(event) => {
              if (__DEV__) console.log('📊 Behavioral Event:', event);
            }}
            autoPlay={true}
            autoPlayInterval={5000}
            resetKey={item.id}
            useExplicitBottomOffset={isDesktop ? false : true}
            bottomOffset={isDesktop ? 0 : SCENE_INFO_GAP}
            isVisible={isVisible}
          />

          {isItemLoading && isVisible && <ItemMediaLoadingSkeleton />}

          {!isDesktop && (
            <View
              style={[
                styles.actionRailWrapper,
                styles.actionRailWrapperMobile,
                { pointerEvents: 'box-none' },
              ]}
            >
              <FloatingActionRail
                key={`rail-${item.id}`}
                opportunity={item}
                bottomInset={0}
                rightShift={0}
                isLiked={isLiked}
                likeCount={likeCountMap[item.id] ?? item.likeCount ?? 0}
                onLikePress={handleLikePress}
                onUserPress={() => {
                  navigation.navigate('UserProfile' as any, {
                    userId: item.userId,
                    userName: item.userFullName || 'User',
                  });
                }}
                onReviewsPress={(productId) =>
                  handleReviewsPress(productId, item.title)
                }
                onDirectionsPress={(userName, area) => {
                  setShowDirectionsModal(true);
                }}
                onSharePress={handleSharePress}
                onAIPress={handleAIPress}
                onSavePress={handleSavePress}
                isSaved={isSaved}
                savedCount={
                  savedItemsMap[item.id] ? 1 : item.saveCount || 0
                }
                shareCount={item.shareCount || 0}
                reviewCount={item.commentCount || 0}
                distance={item.distance || 0}
                userAvatar={item.userAvatar || null}
              />
            </View>
          )}
        </View>
      );
    },
    [
      isDesktop,
      width,
      visibleHeight,
      itemWidth,
      itemHeight,
      currentIndex,
      isFocused,
      isAuthenticated,
      navigation,
      savedItemsMap,
      likedItemsMap,
      likeCountMap,
      loadingItemsMap,
      handleShowMorePress,
      handleSharePress,
      handleSavePress,
      handleLikePress,
      handleAIPress,
      handleReviewsPress,
      handleMediaLoadStateChange,
      showStyledAlert,
      hideStyledAlert,
    ]
  );

  const handleSidebarLogout = useCallback(() => {
    showStyledAlert({
      title: 'Log Out',
      message: 'Are you sure you want to log out?',
      icon: 'log-out-outline',
      iconColor: '#E74C3C',
      buttons: [
        { text: 'Cancel', style: 'cancel', onPress: hideStyledAlert },
        {
          text: 'Log Out',
          style: 'destructive',
          onPress: async () => {
            hideStyledAlert();
            try {
              await logout();
              setSavedItemsMap({});
              setLikedItemsMap({});
              setLikeCountMap({});
              setLoadingItemsMap({});
              setFollowingOpportunities([]);
              setActiveFeed('forYou');
              setContextPanelView(null);
              closeSearchPanel();
              navigation.replace('Join');
            } catch (error) {
              console.error('Logout error:', error);
              showStyledAlert({
                title: 'Error',
                message: 'Failed to log out. Please try again.',
                icon: 'alert-circle-outline',
                iconColor: '#E74C3C',
                buttons: [
                  {
                    text: 'OK',
                    style: 'primary',
                    onPress: hideStyledAlert,
                  },
                ],
              });
            }
          },
        },
      ],
    });
  }, [
    hideStyledAlert,
    closeSearchPanel,
    logout,
    navigation,
    showStyledAlert,
  ]);

  const isInitialLoading = !hasFetchedOnceRef.current && queryLoading;

  const feedTabs = (
    <View style={styles.feedTabsRow}>
      <TouchableOpacity
        style={styles.feedTab}
        onPress={() => setActiveFeed('following')}
        activeOpacity={0.8}
        accessibilityRole="tab"
        accessibilityState={{ selected: activeFeed === 'following' }}
      >
        <Text
          style={[
            styles.feedTabLabel,
            activeFeed === 'following' && styles.feedTabLabelActive,
          ]}
        >
          Following
        </Text>
        {activeFeed === 'following' && <View style={styles.feedTabUnderline} />}
      </TouchableOpacity>

      <TouchableOpacity
        style={styles.feedTab}
        onPress={() => setActiveFeed('forYou')}
        activeOpacity={0.8}
        accessibilityRole="tab"
        accessibilityState={{ selected: activeFeed === 'forYou' }}
      >
        <Text
          style={[
            styles.feedTabLabel,
            activeFeed === 'forYou' && styles.feedTabLabelActive,
          ]}
        >
          For You
        </Text>
        {activeFeed === 'forYou' && <View style={styles.feedTabUnderline} />}
      </TouchableOpacity>
    </View>
  );

  if (
    activeFeed === 'forYou' &&
    (isInitialLoading || (isLoading && uniqueOpportunities.length === 0))
  ) {
    return (
      <View
        style={[
          styles.container,
          { height: isDesktop ? itemHeight : visibleHeight },
        ]}
      >
        <StatusBar barStyle="light-content" backgroundColor="#000000" />
        <TikTokLoadingSkeleton desktop={isDesktop} />
      </View>
    );
  }

  if (error && activeFeed === 'forYou') {
    return (
      <SafeAreaView
        style={[
          styles.centered,
          { height: isDesktop ? itemHeight : visibleHeight },
        ]}
        edges={['top']}
      >
        <Text
          style={[styles.errorText, { fontSize: width < 380 ? 16 : 18 }]}
        >
          Error loading feed
        </Text>
        <Text
          style={[
            styles.errorSubtext,
            { fontSize: width < 380 ? 12 : 14 },
          ]}
        >
          {error}
        </Text>
      </SafeAreaView>
    );
  }

  return (
    <ResponsiveLayout
      currentRoute={searchPanelOpen ? 'Search' : 'Discover'}
      onNavigate={onSidebarNavigate}
      onLogout={handleSidebarLogout}
      searchPanelOpen={searchPanelOpen}
      searchPanelContent={searchPanelContent}
      desktopNavArrows={renderDesktopNavArrows()}
      desktopActionRail={renderDesktopActionRail()}
      selectedOpportunity={activeFeedItems[currentIndex] || null}
      onReviewsPress={handleReviewsPress}
      onShowMorePress={handleShowMorePress}
      // ✅ NEW: featured-card tap in the ContextPanel scrolls center feed.
      onFeaturedItemPress={handleFeaturedItemPress}
      onSharePress={handleSharePress}
      onAIPress={handleAIPress}
      featuredOpportunities={featuredOpportunities}
      contextPanelView={contextPanelView}
      onContextPanelViewChange={setContextPanelView}
      selectedProductId={selectedProductId}
      selectedProductTitle={selectedProductTitle}
      selectedOpportunityForModal={selectedOpportunity}
      aiViewActive={aiViewActive}
      onAIClose={handleCloseAI}
      aiContextHint={aiContextHint}
      directionsViewActive={contextPanelView === 'directions'}
      onDirectionsClose={handleCloseDirections}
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
      <GestureHandlerRootView style={{ flex: 1 }}>
        <BottomSheetModalProvider>
          <SafeAreaView
            style={[
              styles.container,
              Platform.OS === 'web' ? styles.containerWeb : { flex: 1 },
            ]}
            edges={['top']}
            onLayout={(e) => {
              if (isDesktop) return;
              const h = e.nativeEvent.layout.height;
              if (h && Math.abs(h - (measuredVisibleHeight ?? 0)) > 1) {
                setMeasuredVisibleHeight(h);
              }
            }}
          >
            <StatusBar barStyle="light-content" />

            {!isDesktop && (
              <LinearGradient
                colors={[
                  'rgba(0, 0, 0, 0.92)',
                  'rgba(0, 0, 0, 0.7)',
                  'rgba(0, 0, 0, 0.4)',
                  'rgba(0, 0, 0, 0)',
                ]}
                locations={[0, 0.25, 0.5, 1]}
                start={{ x: 0, y: 0 }}
                end={{ x: 0, y: 1 }}
                style={[
                  styles.topBarGradient,
                  {
                    paddingTop:
                      Platform.OS === 'web'
                        ? ('calc(env(safe-area-inset-top, 0px) + 12px)' as any)
                        : insets.top + 12,
                  },
                ]}
              >
                <View style={styles.topBarContent}>
                  <TouchableOpacity style={styles.logoContainer}>
                    <Image
                      source={require('../../../assets/favicon.png')}
                      style={styles.logoImage}
                      resizeMode="contain"
                    />
                  </TouchableOpacity>

                  {Platform.OS === 'web' && (
                    <TouchableOpacity
                      style={styles.openInAppButton}
                      onPress={() => {
                        try {
                          Linking.openURL(APP_DEEP_LINK);
                        } catch (err) {
                          if (__DEV__)
                            console.log('Open in App failed:', err);
                        }
                      }}
                      activeOpacity={0.7}
                    >
                      <Image
                        source={require('../../../assets/favicon.png')}
                        style={styles.openInAppIcon}
                        resizeMode="contain"
                      />
                      <Text style={styles.openInAppText} numberOfLines={1}>
                        Open in App
                      </Text>
                    </TouchableOpacity>
                  )}

                  <TouchableOpacity
                    style={styles.searchContainer}
                    onPress={() => {
                      onSidebarNavigate('Search', 'stack');
                    }}
                    accessibilityRole="button"
                    accessibilityLabel="Search"
                  >
                    <Ionicons
                      name="search-outline"
                      size={24}
                      color="#FFFFFF"
                    />
                  </TouchableOpacity>
                </View>

                {feedTabs}
              </LinearGradient>
            )}

            {isDesktop && (
              <LinearGradient
                colors={[
                  'rgba(0,0,0,0.82)',
                  'rgba(0,0,0,0.42)',
                  'rgba(0,0,0,0)',
                ]}
                locations={[0, 0.6, 1]}
                start={{ x: 0, y: 0 }}
                end={{ x: 0, y: 1 }}
                style={[
                  styles.desktopFeedHeader,
                  { pointerEvents: 'box-none' },
                ]}
              >
                {feedTabs}
              </LinearGradient>
            )}

            {activeFeed === 'following' &&
            followingOpportunities.length === 0 ? (
              <View style={styles.followingEmptyContainer}>
                {isLoadingFollowing ? (
                  <>
                    <SkeletonPulse size={40} />
                    <Text style={styles.followingEmptySubtext}>
                      Loading Following feed…
                    </Text>
                  </>
                ) : (
                  <>
                    <View style={styles.followingEmptyIcon}>
                      <Ionicons
                        name="people-outline"
                        size={28}
                        color="#9DB6FF"
                      />
                    </View>
                    <Text style={styles.followingEmptyTitle}>
                      No posts yet
                    </Text>
                    <Text style={styles.followingEmptySubtext}>
                      Follow people to see their posts here
                    </Text>
                    <TouchableOpacity
                      style={styles.followingEmptyButton}
                      onPress={() => setActiveFeed('forYou')}
                      activeOpacity={0.85}
                    >
                      <Text style={styles.followingEmptyButtonText}>
                        Back to For You
                      </Text>
                    </TouchableOpacity>
                  </>
                )}
              </View>
            ) : (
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
                  key={`feed-${activeFeed}-${feedVersion}`}
                  ref={flatListRef}
                  data={activeFeedItems}
                  renderItem={renderItem}
                  keyExtractor={(item, index) => `item-${item.id}-${index}`}
                  pagingEnabled={!isDesktop}
                  showsVerticalScrollIndicator={false}
                  snapToInterval={isDesktop ? undefined : visibleHeight}
                  snapToAlignment="start"
                  decelerationRate="fast"
                  viewabilityConfig={VIEWABILITY_CONFIG}
                  onViewableItemsChanged={handleViewableItemsChanged}
                  getItemLayout={(data, index) => {
                    const h = isDesktop ? itemHeight : visibleHeight;
                    return {
                      length: h,
                      offset: h * index,
                      index,
                    };
                  }}
                  initialScrollIndex={currentIndex}
                  removeClippedSubviews={false}
                  maxToRenderPerBatch={isDesktop ? 3 : 2}
                  windowSize={isDesktop ? 5 : 3}
                  onScrollToIndexFailed={handleScrollToIndexFailed}
                  scrollEventThrottle={32}
                  onEndReached={loadMoreFeed}
                  onEndReachedThreshold={0.5}
                  ListFooterComponent={isLoadingMore ? (
                    <View style={styles.feedLoaderFooter}>
                      <SkeletonPulse size={36} />
                    </View>
                  ) : null}
                  {...(Platform.OS !== 'web'
                    ? { overScrollMode: 'always' }
                    : {})}
                  refreshControl={
                    <RefreshControl
                      refreshing={refreshing}
                      onRefresh={handleRefresh}
                      tintColor="#4A7DFF"
                      colors={['#4A7DFF']}
                      progressBackgroundColor="#12151C"
                      progressViewOffset={
                        Platform.OS === 'web' ? 0 : insets.top + 100
                      }
                    />
                  }
                  contentContainerStyle={{ paddingBottom: 0 }}
                  style={styles.flatList}
                />
              </View>
            )}

            {Platform.OS === 'web' &&
              currentIndex === 0 &&
              !isDesktop && (
                <TouchableOpacity
                  style={styles.webRefreshButton}
                  onPress={handleRefresh}
                  disabled={refreshing}
                  activeOpacity={0.7}
                  accessibilityLabel="Refresh feed"
                >
                  {refreshing ? (
                    <SkeletonPulse size={26} />
                  ) : (
                    <Ionicons name="refresh" size={22} color="#FFFFFF" />
                  )}
                </TouchableOpacity>
              )}

            <ReviewsBottomSheet
              visible={showReviewsModal}
              productId={selectedProductId}
              productTitle={selectedProductTitle}
              onClose={() => {
                setShowReviewsModal(false);
                setSelectedProductId('');
                setSelectedProductTitle('');
              }}
            />

            <AIBottomSheet
              visible={showAIModal}
              opportunity={selectedOpportunity}
              contextHint={aiContextHint}
              onClose={() => {
                setShowAIModal(false);
                setSelectedOpportunity(null);
                setAiContextHint('');
              }}
              isDesktopView={false}
            />

            <DirectionsBottomSheet
              visible={showDirectionsModal}
              opportunity={currentOpportunity}
              onClose={handleCloseDirections}
              isDesktopView={false}
            />

            <LocationPicker
              visible={showLocationPicker}
              onClose={() => setShowLocationPicker(false)}
              onSelectLocation={handleLocationSelect}
              currentLocationLabel={selectedLocationLabel || userLocation}
              isLocationLoading={isLocationLoading}
            />

            {showGuestPrompt && (
              <View style={styles.guestPromptOverlay}>
                <GuestPromptCard
                  onJoinPress={() => {
                    setShowGuestPrompt(false);
                    navigation.navigate('Join');
                  }}
                  onContinuePress={() => {
                    setShowGuestPrompt(false);
                  }}
                />
              </View>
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
          </SafeAreaView>
        </BottomSheetModalProvider>
      </GestureHandlerRootView>
    </ResponsiveLayout>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#05070f',
  },
  containerWeb: {
    flex: 1,
    backgroundColor: '#05070f',
    height: '100vh' as any,
    maxHeight: '100vh' as any,
    overflow: 'hidden',
    position: 'relative' as any,
  },
  flatList: {
    flex: 1,
    backgroundColor: '#0B0B0D',
  },
  centered: {
    flex: 1,
    backgroundColor: '#000000',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  tiktokLoaderContainer: {
    flex: 1,
    backgroundColor: '#000000',
    overflow: 'hidden',
  },
  tiktokLoaderLabel: {
    color: 'rgba(255,255,255,0.7)',
    fontSize: 13,
    marginTop: 14,
    fontWeight: '500',
    letterSpacing: 0.3,
  },
  itemMediaSpinnerOverlay: {
    ...StyleSheet.absoluteFill,
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 100,
    backgroundColor: 'rgba(0,0,0,0.35)',
  },
  feedLoaderFooter: {
    paddingVertical: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topBarGradient: {
    ...Platform.select({
      web: {
        position: 'fixed' as any,
        top: 0,
        left: 0,
        right: 0,
      },
      default: {
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
      },
    }),
    zIndex: 20,
    paddingHorizontal: 18,
    paddingBottom: 10,
  },
  topBarContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    width: '100%',
    gap: 12,
  },
  logoContainer: {
    flexShrink: 0,
  },
  logoImage: {
    width: 48,
    height: 32,
  },

  openInAppButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.08)',
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 18,
    gap: 6,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.16)',
    maxWidth: 160,
    minHeight: 38,
    flexShrink: 1,
    justifyContent: 'center',
  },
  openInAppIcon: {
    width: 16,
    height: 16,
    tintColor: '#FFFFFF',
  },
  openInAppText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '600',
    letterSpacing: 0.2,
  },

  searchContainer: {
    width: 42,
    height: 42,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 21,
    flexShrink: 0,
  },

  feedTabsRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 24,
    marginTop: 8,
  },
  feedTab: {
    alignItems: 'center',
    paddingVertical: 6,
    paddingHorizontal: 4,
  },
  feedTabLabel: {
    color: 'rgba(255,255,255,0.6)',
    fontSize: 15,
    fontWeight: '600',
    letterSpacing: 0.2,
    textShadowColor: 'rgba(0,0,0,0.55)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 3,
  },
  feedTabLabelActive: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  feedTabUnderline: {
    marginTop: 5,
    width: 24,
    height: 2,
    borderRadius: 1,
    backgroundColor: '#FFFFFF',
  },
  desktopFeedHeader: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 20,
    alignItems: 'center',
    paddingTop: 16,
    paddingBottom: 14,
  },

  followingEmptyContainer: {
    flex: 1,
    backgroundColor: '#0B0B0D',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 24,
  },
  followingEmptyIcon: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: 'rgba(255,255,255,0.08)',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 2,
  },
  followingEmptyTitle: {
    color: '#FFFFFF',
    fontSize: 19,
    fontWeight: '700',
    marginTop: 14,
  },
  followingEmptySubtext: {
    color: '#8A8AAE',
    fontSize: 14,
    marginTop: 8,
    textAlign: 'center',
    lineHeight: 20,
  },
  followingEmptyButton: {
    marginTop: 24,
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 28,
    paddingVertical: 12,
    borderRadius: 24,
    minHeight: 46,
    justifyContent: 'center',
  },
  followingEmptyButtonText: {
    color: '#111111',
    fontSize: 14,
    fontWeight: '600',
  },

  guestPromptOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 999,
    backgroundColor: 'rgba(0,0,0,0.4)',
    justifyContent: 'center',
    alignItems: 'center',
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
  errorText: {
    color: '#E74C3C',
    fontWeight: 'bold',
    fontSize: 16,
  },
  errorSubtext: {
    color: '#8A8AAE',
    marginTop: 8,
    textAlign: 'center',
    fontSize: 14,
  },
  emptyText: {
    color: '#FFFFFF',
    fontWeight: 'bold',
    fontSize: 16,
  },
  emptySubtext: {
    color: '#8A8AAE',
    marginTop: 8,
    fontSize: 14,
  },
  actionRailWrapper: {
    position: 'absolute',
    zIndex: 50,
  },
  actionRailWrapperMobile: {
    right: 16,
    top: '50%',
    transform: [{ translateY: -150 }],
  },
  webRefreshButton: {
    position: 'absolute',
    bottom: 90,
    left: '50%',
    marginLeft: -22,
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(74, 125, 255, 0.9)',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 30,
    boxShadow: '0px 4px 8px rgba(74, 125, 255, 0.35)',
    elevation: 6,
  },
});