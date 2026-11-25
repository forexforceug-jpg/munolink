// src/features/feed/components/ai/TypingDots.tsx

import React, { useEffect, useRef } from 'react';
import { Animated, Platform, StyleSheet, Text, View } from 'react-native';
import { AI_COLORS } from './theme';

type TypingDotsProps = {
  label?: string;
};

export const TypingDots: React.FC<TypingDotsProps> = ({ label }) => {
  const values = useRef([0, 1, 2].map(() => new Animated.Value(0.35))).current;

  useEffect(() => {
    const useNative = Platform.OS !== 'web';
    const animations = values.map((value, index) =>
      Animated.loop(
        Animated.sequence([
          Animated.delay(index * 150),
          Animated.timing(value, {
            toValue: 1,
            duration: 360,
            useNativeDriver: useNative,
          }),
          Animated.timing(value, {
            toValue: 0.35,
            duration: 360,
            useNativeDriver: useNative,
          }),
        ])
      )
    );
    animations.forEach((animation) => animation.start());
    return () => {
      animations.forEach((animation) => animation.stop());
    };
  }, [values]);

  return (
    <View style={styles.row}>
      {values.map((value, index) => (
        <Animated.View
          key={`dot-${index}`}
          style={[styles.dot, { opacity: value, transform: [{ scale: value }] }]}
        />
      ))}
      {label ? <Text style={styles.label}>{label}</Text> : null}
    </View>
  );
};

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 6,
  },
  dot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: AI_COLORS.accent,
    marginRight: 5,
  },
  label: {
    color: AI_COLORS.textMuted,
    fontSize: 12,
    marginLeft: 6,
  },
});
