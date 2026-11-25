// src/features/feed/components/ai/SellerCardList.tsx

import React from 'react';
import {
  Image,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { AISeller } from '../../../../services/ai.service';
import { AI_COLORS } from './theme';

type SellerCardListProps = {
  sellers: AISeller[];
  onOpenSeller: (seller: AISeller) => void;
};

const KIND_LABEL: Record<string, string> = {
  shop: 'Shop',
  provider: 'Service provider',
  individual: 'Individual seller',
  institution: 'Institution',
};

function formatDistance(distance?: number | null): string | null {
  if (distance === null || distance === undefined) return null;
  if (distance < 1) return `${Math.round(distance * 1000)} m away`;
  return `${distance.toFixed(1)} km away`;
}

export const SellerCardList: React.FC<SellerCardListProps> = ({
  sellers,
  onOpenSeller,
}) => {
  if (sellers.length === 0) return null;

  return (
    <View style={styles.list}>
      {sellers.map((seller) => {
        const avatar = seller.avatarUrl || seller.logoUrl;
        const distance = formatDistance(seller.distanceKm);
        return (
          <TouchableOpacity
            key={seller.id}
            activeOpacity={0.8}
            style={styles.card}
            onPress={() => onOpenSeller(seller)}
          >
            {avatar ? (
              <Image source={{ uri: avatar }} style={styles.avatar} />
            ) : (
              <View style={styles.avatarFallback}>
                <Text style={styles.initial}>
                  {seller.name?.charAt(0)?.toUpperCase() || 'M'}
                </Text>
              </View>
            )}

            <View style={styles.body}>
              <View style={styles.nameRow}>
                <Text style={styles.name} numberOfLines={1}>
                  {seller.name}
                </Text>
                {seller.isVerified ? (
                  <Ionicons
                    name="checkmark-circle"
                    size={14}
                    color={AI_COLORS.accent}
                  />
                ) : null}
              </View>

              <Text style={styles.kind}>
                {KIND_LABEL[seller.kind] || 'Seller'}
                {seller.rating ? ` · ${seller.rating.toFixed(1)}★` : ''}
                {seller.reviewCount ? ` (${seller.reviewCount})` : ''}
              </Text>

              {seller.area || distance ? (
                <View style={styles.locationRow}>
                  <Ionicons
                    name="location-outline"
                    size={11}
                    color={AI_COLORS.textFaint}
                  />
                  <Text style={styles.location} numberOfLines={1}>
                    {[seller.area, distance].filter(Boolean).join(' · ')}
                  </Text>
                </View>
              ) : null}
            </View>

            <View style={styles.openButton}>
              <Text style={styles.openText}>View</Text>
              <Ionicons
                name="chevron-forward"
                size={13}
                color={AI_COLORS.accent}
              />
            </View>
          </TouchableOpacity>
        );
      })}
    </View>
  );
};

const styles = StyleSheet.create({
  list: {
    gap: 8,
    marginTop: 2,
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 10,
    borderRadius: 14,
    backgroundColor: AI_COLORS.surface,
    borderWidth: 1,
    borderColor: AI_COLORS.border,
  },
  avatar: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: AI_COLORS.surfaceSoft,
  },
  avatarFallback: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: AI_COLORS.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  initial: {
    color: AI_COLORS.accent,
    fontSize: 17,
    fontWeight: '800',
  },
  body: {
    flex: 1,
    gap: 2,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  name: {
    color: AI_COLORS.text,
    fontSize: 13.5,
    fontWeight: '700',
    flexShrink: 1,
  },
  kind: {
    color: AI_COLORS.textMuted,
    fontSize: 11.5,
  },
  locationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  location: {
    color: AI_COLORS.textFaint,
    fontSize: 11,
    flexShrink: 1,
  },
  openButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 1,
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: AI_COLORS.accentSoft,
  },
  openText: {
    color: AI_COLORS.accent,
    fontSize: 11.5,
    fontWeight: '700',
  },
});
