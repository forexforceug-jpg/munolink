// src/features/feed/components/AIBottomSheet.tsx

import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  Animated,
  KeyboardAvoidingView,
  Modal,
  PanResponder,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Opportunity } from '../../../services/feed.service';
import { locationService } from '../../../services/location.service';
import type { AIContext, AIItem, AISeller } from '../../../services/ai.service';
import { useAIChat, type AIChatMessage } from '../../../hooks/useAIChat';
import type { RootStackParamList } from '../../../navigation/types';
import { RichText } from './ai/RichText';
import { ItemCardCarousel } from './ai/ItemCardCarousel';
import { SellerCardList } from './ai/SellerCardList';
import { SuggestionChips } from './ai/SuggestionChips';
import { TypingDots } from './ai/TypingDots';
import { AI_COLORS, AI_GRADIENTS } from './ai/theme';

interface AIBottomSheetProps {
  bottomSheetRef?: React.RefObject<any>;
  opportunity: Opportunity | null;
  contextHint?: string;
  onClose: () => void;
  isDesktopView?: boolean;
  visible?: boolean;
}

const STATUS_LABELS: Record<string, string> = {
  thinking: 'Thinking…',
  analyzing: 'Analyzing results…',
  searching: 'Searching Munolink…',
  'reading item': 'Reading the listing…',
  'finding similar items': 'Finding similar options…',
  'comparing options': 'Comparing options…',
  'checking seller': 'Checking the seller…',
  'reading reviews': 'Reading reviews…',
  retrying: 'Trying another way…',
};

function toSearchResult(item: AIItem) {
  return {
    id: item.id,
    title: item.title,
    price: item.price ?? 0,
    currency: item.currency || 'UGX',
    imageUrl: item.imageUrl || item.images?.[0] || '',
    catalogImages: item.images ?? [],
    description: item.description ?? '',
    rating: item.rating ?? null,
    reviewCount: item.reviewCount ?? null,
    area: item.area ?? null,
    inStock: item.inStock !== false,
    category: item.category ?? null,
    type: item.kind,
    userId: item.seller?.id ?? '',
    userFullName: item.seller?.name ?? 'Munolink',
    userAvatar: item.seller?.avatarUrl || item.seller?.logoUrl || null,
    userLatitude: item.lat ?? null,
    userLongitude: item.lng ?? null,
    userPhone: item.seller?.phone ?? null,
    video: item.video ?? null,
    video_thumbnail: item.videoThumbnail ?? null,
    video_duration: null,
    video_size: null,
    specifications: item.specifications ?? {},
    price_type: item.priceType ?? null,
  };
}

export const AIBottomSheet: React.FC<AIBottomSheetProps> = ({
  opportunity,
  contextHint,
  onClose,
  isDesktopView = false,
  visible = false,
}) => {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const navigation =
    useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const isVisible = isDesktopView || visible;

  const [input, setInput] = useState('');
  const [inputFocused, setInputFocused] = useState(false);
  const scrollRef = useRef<ScrollView>(null);
  const translateY = useRef(new Animated.Value(0)).current;
  const sheetHeight = Math.min(height * 0.92, 880);

  const context = useMemo<AIContext>(() => {
    const cached = locationService.getCachedLocation();
    return {
      screen: isDesktopView ? 'desktop-context-panel' : 'feed',
      itemId: opportunity?.id,
      itemKind: opportunity
        ? opportunity.type === 'service'
          ? 'service'
          : 'product'
        : undefined,
      query: contextHint || undefined,
      location: cached
        ? {
            latitude: cached.latitude,
            longitude: cached.longitude,
            city: cached.city,
            area: cached.district || cached.city || null,
          }
        : undefined,
    };
  }, [opportunity, contextHint, isDesktopView]);

  const { messages, isStreaming, status, send, stop, reset } = useAIChat({
    context,
  });

  const contextKey = opportunity?.id ?? 'general';
  const lastContextKey = useRef<string | null>(null);

  useEffect(() => {
    if (!isVisible) return;
    if (lastContextKey.current === contextKey) return;
    lastContextKey.current = contextKey;
    reset();
    setInput('');
  }, [isVisible, contextKey, reset]);

  useEffect(() => {
    if (!isVisible) return;
    if (isDesktopView || Platform.OS === 'web') {
      translateY.setValue(0);
      return;
    }
    translateY.setValue(sheetHeight);
    Animated.spring(translateY, {
      toValue: 0,
      damping: 26,
      stiffness: 230,
      mass: 0.9,
      useNativeDriver: true,
    }).start();
  }, [isVisible, isDesktopView, sheetHeight, translateY]);

  const handleClose = useCallback(() => {
    if (isDesktopView || Platform.OS === 'web') {
      onClose();
      return;
    }
    Animated.timing(translateY, {
      toValue: sheetHeight,
      duration: 210,
      useNativeDriver: true,
    }).start(() => onClose());
  }, [isDesktopView, onClose, sheetHeight, translateY]);

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, gesture) =>
          gesture.dy > 6 && Math.abs(gesture.dy) > Math.abs(gesture.dx),
        onPanResponderMove: (_, gesture) => {
          if (gesture.dy > 0) translateY.setValue(gesture.dy);
        },
        onPanResponderRelease: (_, gesture) => {
          if (gesture.dy > 130 || gesture.vy > 1.1) {
            handleClose();
            return;
          }
          Animated.spring(translateY, {
            toValue: 0,
            damping: 26,
            stiffness: 260,
            useNativeDriver: true,
          }).start();
        },
        onPanResponderTerminate: () => {
          Animated.spring(translateY, {
            toValue: 0,
            damping: 26,
            stiffness: 260,
            useNativeDriver: true,
          }).start();
        },
      }),
    [handleClose, translateY]
  );

  const navigateAfterClose = useCallback(
    (action: () => void) => {
      handleClose();
      setTimeout(action, isDesktopView ? 60 : 220);
    },
    [handleClose, isDesktopView]
  );

  const openItem = useCallback(
    (item: AIItem, index: number, items: AIItem[]) => {
      const results = items.map(toSearchResult);
      navigateAfterClose(() => {
        navigation.navigate('SearchResults', {
          results,
          query: item.title,
          initialIndex: Math.max(0, index),
          initialViewMode: 'fullscreen',
        });
      });
    },
    [navigateAfterClose, navigation]
  );

  const openSeller = useCallback(
    (seller: AISeller) => {
      if (!seller?.id) return;
      navigateAfterClose(() => {
        navigation.navigate('UserProfile', {
          userId: seller.id,
          userName: seller.name,
        });
      });
    },
    [navigateAfterClose, navigation]
  );

  const suggestions = useMemo(() => {
    if (opportunity) {
      if (opportunity.type === 'service') {
        return [
          'Compare providers',
          'What is included?',
          'Who is the best rated nearby?',
          'Find cheaper options',
          'Are they available this weekend?',
        ];
      }
      return [
        'Is this a good deal?',
        'Compare with similar',
        'Show customer reviews',
        'Who is the seller?',
        'How far is it from me?',
      ];
    }
    return [
      'Find a cheap phone',
      'Best plumbers near me',
      'How do payments work?',
      'Show trending services',
      'How do I sell on Munolink?',
    ];
  }, [opportunity]);

  const handleSend = useCallback(() => {
    const text = input.trim();
    if (!text || isStreaming) return;
    setInput('');
    send(text);
  }, [input, isStreaming, send]);

  const handleComposerAction = useCallback(() => {
    if (isStreaming) {
      stop();
      return;
    }
    handleSend();
  }, [handleSend, isStreaming, stop]);

  const statusLabel = STATUS_LABELS[status] ?? 'Working on it…';
  const canSend = input.trim().length > 0 && !isStreaming;
  const useNativeDriver = Platform.OS !== 'web';

  const renderMessage = (message: AIChatMessage) => {
    const isUser = message.role === 'user';
    return (
      <View
        key={message.id}
        style={[styles.messageRow, isUser ? styles.userRow : styles.assistantRow]}
      >
        {!isUser ? (
          <LinearGradient colors={AI_GRADIENTS.accent} style={styles.botAvatar}>
            <Ionicons name="sparkles" size={12} color={AI_COLORS.white} />
          </LinearGradient>
        ) : null}

        <View style={[styles.bubble, isUser ? styles.userBubble : styles.assistantBubble]}>
          {message.text ? (
            <RichText text={message.text} variant={isUser ? 'user' : 'assistant'} />
          ) : null}

          {!isUser && message.status === 'streaming' && !message.text ? (
            <TypingDots label={statusLabel} />
          ) : null}

          {!isUser && message.status === 'streaming' && message.text ? (
            <View style={styles.streamingCursor} />
          ) : null}

          {message.items.length > 0 ? (
            <View style={styles.cardsSection}>
              <ItemCardCarousel
                items={message.items}
                onOpenItem={openItem}
                onOpenSeller={openSeller}
                cardWidth={width < 380 ? 184 : 208}
              />
            </View>
          ) : null}

          {message.sellers.length > 0 ? (
            <View style={styles.cardsSection}>
              <Text style={styles.sectionLabel}>Sellers</Text>
              <SellerCardList sellers={message.sellers} onOpenSeller={openSeller} />
            </View>
          ) : null}

          {message.status === 'error' && message.error ? (
            <View style={styles.errorRow}>
              <Ionicons
                name="alert-circle-outline"
                size={13}
                color={AI_COLORS.danger}
              />
              <Text style={styles.errorText}>{message.error}</Text>
            </View>
          ) : null}
        </View>
      </View>
    );
  };

  const renderGreeting = () => (
    <View style={styles.greeting}>
      <LinearGradient colors={AI_GRADIENTS.accent} style={styles.greetingIcon}>
        <Ionicons name="sparkles" size={22} color={AI_COLORS.white} />
      </LinearGradient>
      <Text style={styles.greetingTitle}>Hi, I&apos;m Muno</Text>
      <Text style={styles.greetingSubtitle}>
        {opportunity
          ? `Ask me anything about ${opportunity.title} — price, reviews, the seller, distance, or similar options.`
          : 'Your assistant for products, services, sellers, and everything on Munolink.'}
      </Text>
      {contextHint ? (
        <View style={styles.contextPill}>
          <Ionicons name="search" size={11} color={AI_COLORS.accent} />
          <Text style={styles.contextPillText} numberOfLines={1}>
            {contextHint}
          </Text>
        </View>
      ) : null}

      <View style={styles.capabilityGrid}>
        <View style={styles.capability}>
          <Ionicons name="pricetags-outline" size={15} color={AI_COLORS.accent} />
          <Text style={styles.capabilityText}>Find & compare</Text>
        </View>
        <View style={styles.capability}>
          <Ionicons name="shield-checkmark-outline" size={15} color={AI_COLORS.accent} />
          <Text style={styles.capabilityText}>Seller insights</Text>
        </View>
        <View style={styles.capability}>
          <Ionicons name="help-circle-outline" size={15} color={AI_COLORS.accent} />
          <Text style={styles.capabilityText}>Platform help</Text>
        </View>
      </View>

      <Text style={styles.suggestionsLabel}>Try asking</Text>
      <SuggestionChips suggestions={suggestions} onPress={send} disabled={isStreaming} />
    </View>
  );

  const renderContent = () => (
    <View style={styles.content}>
      <View style={styles.header}>
        {!isDesktopView ? (
          <View style={styles.dragZone} {...panResponder.panHandlers}>
            <View style={styles.dragHandle} />
          </View>
        ) : null}

        <View style={styles.headerRow}>
          <LinearGradient colors={AI_GRADIENTS.accent} style={styles.headerAvatar}>
            <Ionicons name="sparkles" size={16} color={AI_COLORS.white} />
          </LinearGradient>

          <View style={styles.headerText}>
            <View style={styles.titleRow}>
              <Text style={styles.title}>Muno AI</Text>
              <View style={styles.livePill}>
                <View style={styles.liveDot} />
                <Text style={styles.liveText}>LIVE</Text>
              </View>
            </View>
            <Text style={styles.subtitle} numberOfLines={1}>
              {opportunity
                ? `About ${opportunity.title}`
                : 'Ask anything on Munolink'}
            </Text>
          </View>

          {messages.length > 0 ? (
            <TouchableOpacity
              onPress={reset}
              style={styles.iconButton}
              accessibilityLabel="Start a new conversation"
            >
              <Ionicons name="refresh" size={17} color={AI_COLORS.textMuted} />
            </TouchableOpacity>
          ) : null}

          <TouchableOpacity
            onPress={handleClose}
            style={styles.iconButton}
            accessibilityLabel="Close Muno AI"
          >
            <Ionicons name="close" size={19} color={AI_COLORS.textMuted} />
          </TouchableOpacity>
        </View>
      </View>

      <ScrollView
        ref={scrollRef}
        style={styles.messages}
        contentContainerStyle={styles.messagesContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        onContentSizeChange={() => {
          scrollRef.current?.scrollToEnd({ animated: true });
        }}
      >
        {messages.length === 0 ? renderGreeting() : messages.map(renderMessage)}
      </ScrollView>

      <View
        style={[
          styles.composer,
          { paddingBottom: Math.max(insets.bottom, 10) },
        ]}
      >
        <View
          style={[
            styles.inputWrap,
            inputFocused ? styles.inputWrapFocused : null,
          ]}
        >
          <TextInput
            value={input}
            onChangeText={setInput}
            onFocus={() => setInputFocused(true)}
            onBlur={() => setInputFocused(false)}
            placeholder={
              opportunity ? 'Ask about this listing…' : 'Ask Muno anything…'
            }
            placeholderTextColor={AI_COLORS.textFaint}
            style={styles.input}
            multiline
            maxLength={1000}
            editable={!isStreaming}
            returnKeyType="send"
            blurOnSubmit={false}
            onSubmitEditing={handleSend}
          />

          <TouchableOpacity
            onPress={handleComposerAction}
            disabled={!isStreaming && !canSend}
            activeOpacity={0.85}
            style={styles.sendButton}
            accessibilityLabel={isStreaming ? 'Stop response' : 'Send message'}
          >
            <LinearGradient
              colors={
                isStreaming || canSend
                  ? AI_GRADIENTS.send
                  : ['#2A3550', '#2A3550']
              }
              style={styles.sendGradient}
            >
              <Ionicons
                name={isStreaming ? 'stop' : 'arrow-up'}
                size={18}
                color={isStreaming || canSend ? AI_COLORS.white : AI_COLORS.textFaint}
              />
            </LinearGradient>
          </TouchableOpacity>
        </View>

        <Text style={styles.disclaimer}>
          Muno AI can make mistakes. Check important details before paying.
        </Text>
      </View>
    </View>
  );

  if (isDesktopView) {
    return <View style={styles.desktopShell}>{renderContent()}</View>;
  }

  return (
    <Modal
      visible={visible}
      transparent
      animationType="none"
      statusBarTranslucent
      onRequestClose={handleClose}
    >
      <View style={styles.modalRoot}>
        <Animated.View
          style={[
            styles.backdrop,
            {
              opacity: translateY.interpolate({
                inputRange: [0, sheetHeight],
                outputRange: [1, 0],
                extrapolate: 'clamp',
              }),
            },
          ]}
        >
          <Pressable style={StyleSheet.absoluteFill} onPress={handleClose} />
        </Animated.View>

        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.keyboardWrap}
          pointerEvents="box-none"
        >
          <Animated.View
            style={[
              styles.sheet,
              {
                height: sheetHeight,
                transform: [{ translateY }],
                paddingTop: Platform.OS === 'android' ? Math.max(insets.top, 6) : 0,
              },
            ]}
          >
            {renderContent()}
          </Animated.View>
        </KeyboardAvoidingView>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  modalRoot: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  backdrop: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(3,6,14,0.66)',
  },
  keyboardWrap: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: AI_COLORS.background,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderWidth: 1,
    borderColor: AI_COLORS.border,
    overflow: 'hidden',
  },
  desktopShell: {
    flex: 1,
    backgroundColor: AI_COLORS.background,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: AI_COLORS.border,
    overflow: 'hidden',
  },
  content: {
    flex: 1,
  },
  header: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: AI_COLORS.border,
    backgroundColor: 'rgba(19,26,44,0.72)',
  },
  dragZone: {
    paddingTop: 8,
    paddingBottom: 4,
    alignItems: 'center',
  },
  dragHandle: {
    width: 42,
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(255,255,255,0.18)',
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 12,
  },
  headerAvatar: {
    width: 34,
    height: 34,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerText: {
    flex: 1,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  title: {
    color: AI_COLORS.text,
    fontSize: 16,
    fontWeight: '800',
    letterSpacing: 0.2,
  },
  livePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 5,
    backgroundColor: 'rgba(61,214,140,0.14)',
  },
  liveDot: {
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: AI_COLORS.success,
  },
  liveText: {
    color: AI_COLORS.success,
    fontSize: 8,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  subtitle: {
    color: AI_COLORS.textMuted,
    fontSize: 11.5,
    marginTop: 1,
  },
  iconButton: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.04)',
  },
  messages: {
    flex: 1,
  },
  messagesContent: {
    paddingHorizontal: 14,
    paddingTop: 16,
    paddingBottom: 18,
    gap: 14,
  },
  messageRow: {
    flexDirection: 'row',
    gap: 8,
  },
  userRow: {
    justifyContent: 'flex-end',
  },
  assistantRow: {
    justifyContent: 'flex-start',
  },
  botAvatar: {
    width: 24,
    height: 24,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  bubble: {
    borderRadius: 16,
  },
  userBubble: {
    maxWidth: '86%',
    backgroundColor: AI_COLORS.bubbleUser,
    paddingHorizontal: 13,
    paddingVertical: 10,
    borderTopRightRadius: 5,
  },
  assistantBubble: {
    flex: 1,
    backgroundColor: AI_COLORS.bubbleAssistant,
    borderWidth: 1,
    borderColor: AI_COLORS.border,
    paddingHorizontal: 13,
    paddingVertical: 11,
    borderTopLeftRadius: 5,
  },
  streamingCursor: {
    width: 6,
    height: 14,
    borderRadius: 2,
    backgroundColor: AI_COLORS.accent,
    marginTop: 6,
    opacity: 0.8,
  },
  cardsSection: {
    marginTop: 12,
    gap: 8,
  },
  sectionLabel: {
    color: AI_COLORS.textMuted,
    fontSize: 10.5,
    fontWeight: '800',
    letterSpacing: 0.6,
    textTransform: 'uppercase',
  },
  errorRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 6,
    marginTop: 8,
    paddingTop: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: AI_COLORS.border,
  },
  errorText: {
    flex: 1,
    color: AI_COLORS.danger,
    fontSize: 11.5,
    lineHeight: 16,
  },
  greeting: {
    paddingTop: 8,
    paddingBottom: 4,
  },
  greetingIcon: {
    width: 52,
    height: 52,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  greetingTitle: {
    color: AI_COLORS.text,
    fontSize: 22,
    fontWeight: '800',
    letterSpacing: -0.3,
  },
  greetingSubtitle: {
    color: AI_COLORS.textMuted,
    fontSize: 13.5,
    lineHeight: 20,
    marginTop: 6,
    maxWidth: 460,
  },
  contextPill: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 10,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 8,
    backgroundColor: AI_COLORS.accentSoft,
    maxWidth: '100%',
  },
  contextPillText: {
    color: AI_COLORS.accent,
    fontSize: 11,
    fontWeight: '600',
    flexShrink: 1,
  },
  capabilityGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 16,
  },
  capability: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: AI_COLORS.surface,
    borderWidth: 1,
    borderColor: AI_COLORS.border,
  },
  capabilityText: {
    color: AI_COLORS.text,
    fontSize: 11.5,
    fontWeight: '600',
  },
  suggestionsLabel: {
    color: AI_COLORS.textFaint,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.7,
    textTransform: 'uppercase',
    marginTop: 20,
    marginBottom: 8,
  },
  composer: {
    paddingHorizontal: 14,
    paddingTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: AI_COLORS.border,
    backgroundColor: 'rgba(11,16,32,0.96)',
  },
  inputWrap: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 8,
    paddingLeft: 14,
    paddingRight: 6,
    paddingVertical: 6,
    borderRadius: 18,
    backgroundColor: AI_COLORS.surfaceElevated,
    borderWidth: 1,
    borderColor: AI_COLORS.border,
  },
  inputWrapFocused: {
    borderColor: 'rgba(79,124,255,0.55)',
  },
  input: {
    flex: 1,
    color: AI_COLORS.text,
    fontSize: 14,
    lineHeight: 20,
    maxHeight: 96,
    paddingTop: Platform.OS === 'ios' ? 8 : 6,
    paddingBottom: Platform.OS === 'ios' ? 8 : 6,
  },
  sendButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    overflow: 'hidden',
  },
  sendGradient: {
    width: '100%',
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  disclaimer: {
    color: AI_COLORS.textFaint,
    fontSize: 9.5,
    textAlign: 'center',
    marginTop: 7,
  },
});
