import React from 'react';
import { StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';
import {
  Colors,
  FontFamily,
  FontSize,
  FontWeight,
  Radius,
  Spacing,
  getTierName,
  tierColor,
} from '@/theme/tokens';
import { getPillarDisplayName } from '@/constants/pillars';
import type { NodePillar } from '@/types';

export interface TierBadgeProps {
  depth: number;
  pillar?: NodePillar;
  style?: StyleProp<ViewStyle>;
}

export function TierBadge({ depth, pillar = 'core', style }: TierBadgeProps) {
  const isPillarRoot = depth === 0;
  const color = isPillarRoot ? Colors.pillar[pillar] : tierColor(depth);
  const name = isPillarRoot ? getPillarDisplayName(pillar) : getTierName(depth);

  return (
    <View style={[styles.container, style]}>
      <View style={[styles.dot, { backgroundColor: color }]} />
      <Text style={[styles.text, { color }]}>{name}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs + 2,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 3,
    borderRadius: Radius.sm,
    backgroundColor: 'rgba(255, 255, 255, 0.04)',
    borderWidth: 1,
    borderColor: Colors.border.subtle,
    alignSelf: 'flex-start',
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  text: {
    fontFamily: FontFamily.mono,
    fontSize: FontSize.xs,
    fontWeight: FontWeight.medium,
    letterSpacing: 0.3,
  },
});
