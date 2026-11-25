// src/features/feed/components/ai/ItemCardCarousel.tsx

import React from 'react';
import {
  Image,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import type { AIItem, AISeller } from '../../../../services/ai.service';
import { AI_COLORS, AI_GRADIENTS } from './theme';

type ItemCardCarouselProps = {
  items: AIItem[];
  onOpenItem: (item: AIItem, index: number, items: AIItem[]) => void;
  onOpenSeller: (seller: AISeller) => void;
  cardWidth?: number;
};

function formatPrice(item: AIItem): string {
  if (!item.price || item.price <= 0) return 'Ask price';
  return `${item.currency || 'UGX'} ${Math.round(item.price).toLocaleString('en-US')}`;
}

function formatDistance(distance?: number | null): string | null {
  if (distance === null || distance === undefined) return null;
  if (distance < 1) return `${Math.round(distance * 1000)} m`;
  return `${distance.toFixed(1)} km`;
}

function formatRating(item: AIItem): string | null {
  if (!item.rating) return null;
  return `${item.rating.toFixed(1)}★`;
}

export const ItemCardCarousel: React.FC<ItemCardCarouselProps> = ({
  items,
  onOpenItem,
  onOpenSeller,
  cardWidth = 208,
}) => {
  if (items.length === 0) return null;

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.scrollContent}
      decelerationRate="fast"
      snapToInterval={cardWidth + 12}
      snapToAlignment="start"
    >
      {items.map((item, index) => {
        const image = item.imageUrl || item.images?.[0] || '';
        const distance = formatDistance(item.distanceKm);
        const rating = formatRating(item);
        const seller = item.seller;

        return (
          <View key={item.id} style={[styles.card, { width: cardWidth }]}>
            <TouchableOpacity
              activeOpacity={0.9}
              onPress={() => onOpenItem(item, index, items)}
              style={styles.mediaWrap}
            >
              {image ? (
                <Image source={{ uri: image }} style={styles.media} resizeMode="cover" />
              ) : (
                <LinearGradient
                  colors={['#22304F', '#151D31']}
                  style={styles.mediaPlaceholder}
                >
                  <Ionicons
                    name={item.kind === 'service' ? 'construct-outline' : 'cube-outline'}
                    size={30}
                    color={AI_COLORS.textFaint}
                  />
                </LinearGradient>
              )}

              <LinearGradient colors={AI_GRADIENTS.imageFade} style={styles.mediaFade} />

              <View style={styles.kindPill}>
                <Text style={styles.kindPillText}>
                  {item.kind === 'service' ? 'SERVICE' : 'PRODUCT'}
                </Text>
              </View>

              {distance ? (
                <View style={styles.distancePill}>
                  <Ionicons name="location" size={10} color={AI_COLORS.white} />
                  <Text style={styles.distancePillText}>{distance}</Text>
                </View>
              ) : null}

              <Text style={styles.price} numberOfLines={1}>
                {formatPrice(item)}
              </Text>
            </TouchableOpacity>

            <View style={styles.body}>
              <Text style={styles.title} numberOfLines={2}>
                {item.title}
              </Text>

              <View style={styles.metaRow}>
                {rating ? (
                  <View style={styles.metaItem}>
                    <Ionicons name="star" size={11} color={AI_COLORS.warning} />
                    <Text style={styles.metaText}>{rating}</Text>
                  </View>
                ) : null}
                {item.area ? (
                  <View style={styles.metaItem}>
                    <Ionicons name="pin-outline" size={11} color={AI_COLORS.textFaint} />
                    <Text style={styles.metaText} numberOfLines={1}>
                      {item.area}
                    </Text>
                  </View>
                ) : null}
              </View>

              {seller ? (
                <TouchableOpacity
                  activeOpacity={0.75}
                  style={styles.sellerRow}
                  onPress={() => onOpenSeller(seller)}
                >
                  {seller.avatarUrl || seller.logoUrl ? (
                    <Image
                      source={{ uri: seller.avatarUrl || seller.logoUrl || '' }}
                      style={styles.sellerAvatar}
                    />
                  ) : (
                    <View style={styles.sellerAvatarFallback}>
                      <Text style={styles.sellerInitial}>
                        {seller.name?.charAt(0)?.toUpperCase() || 'M'}
                      </Text>
                    </View>
                  )}
                  <Text style={styles.sellerName} numberOfLines={1}>
                    {seller.name}
                  </Text>
                  {seller.isVerified ? (
                    <Ionicons
                      name="checkmark-circle"
                      size={13}
                      color={AI_COLORS.accent}
                    />
                  ) : null}
                  <Ionicons
                    name="chevron-forward"
                    size={13}
                    color={AI_COLORS.textFaint}
                  />
                </TouchableOpacity>
              ) : null}
            </View>
          </View>
        );
      })}
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  scrollContent: {
    paddingHorizontal: 2,
    paddingVertical: 2,
    gap: 12,
  },
  card: {
    backgroundColor: AI_COLORS.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: AI_COLORS.border,
    overflow: 'hidden',
  },
  mediaWrap: {
    height: 132,
    width: '100%',
    backgroundColor: AI_COLORS.surfaceSoft,
  },
  media: {
    width: '100%',
    height: '100%',
  },
  mediaPlaceholder: {
    width: '100%',
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  mediaFade: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 70,
  },
  kindPill: {
    position: 'absolute',
    top: 8,
    left: 8,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 6,
    backgroundColor: 'rgba(8,12,22,0.66)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.18)',
  },
  kindPillText: {
    color: AI_COLORS.white,
    fontSize: 8.5,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  distancePill: {
    position: 'absolute',
    top: 8,
    right: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 6,
    backgroundColor: 'rgba(8,12,22,0.66)',
  },
  distancePillText: {
    color: AI_COLORS.white,
    fontSize: 9.5,
    fontWeight: '700',
  },
  price: {
    position: 'absolute',
    left: 10,
    right: 10,
    bottom: 8,
    color: AI_COLORS.white,
    fontSize: 15,
    fontWeight: '800',
  },
  body: {
    padding: 10,
    gap: 6,
  },
  title: {
    color: AI_COLORS.text,
    fontSize: 13.5,
    fontWeight: '700',
    lineHeight: 18,
    minHeight: 36,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  metaItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    flexShrink: 1,
  },
  metaText: {
    color: AI_COLORS.textMuted,
    fontSize: 11,
    flexShrink: 1,
  },
  sellerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 2,
    paddingTop: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: AI_COLORS.border,
  },
  sellerAvatar: {
    width: 20,
    height: 20,
    borderRadius: 10,
  },
  sellerAvatarFallback: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: AI_COLORS.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sellerInitial: {
    color: AI_COLORS.accent,
    fontSize: 10,
    fontWeight: '800',
  },
  sellerName: {
    flex: 1,
    color: AI_COLORS.textMuted,
    fontSize: 11,
    fontWeight: '600',
  },
});
