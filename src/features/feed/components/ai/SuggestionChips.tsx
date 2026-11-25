// src/features/feed/components/ai/SuggestionChips.tsx

import React from 'react';
import {
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { AI_COLORS } from './theme';

type SuggestionChipsProps = {
  suggestions: string[];
  onPress: (suggestion: string) => void;
  disabled?: boolean;
};

export const SuggestionChips: React.FC<SuggestionChipsProps> = ({
  suggestions,
  onPress,
  disabled = false,
}) => {
  if (suggestions.length === 0) return null;

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.content}
    >
      {suggestions.map((suggestion) => (
        <TouchableOpacity
          key={suggestion}
          activeOpacity={0.8}
          disabled={disabled}
          onPress={() => onPress(suggestion)}
          style={[styles.chip, disabled ? styles.chipDisabled : null]}
        >
          <Ionicons
            name="sparkles-outline"
            size={12}
            color={AI_COLORS.accent}
          />
          <Text style={styles.chipText} numberOfLines={1}>
            {suggestion}
          </Text>
        </TouchableOpacity>
      ))}
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  content: {
    gap: 8,
    paddingVertical: 2,
    paddingHorizontal: 1,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 8,
    borderRadius: 18,
    backgroundColor: AI_COLORS.chip,
    borderWidth: 1,
    borderColor: AI_COLORS.border,
  },
  chipDisabled: {
    opacity: 0.45,
  },
  chipText: {
    color: AI_COLORS.text,
    fontSize: 12,
    fontWeight: '600',
    maxWidth: 220,
  },
});
