import React from 'react';
import {
  Pressable,
  StyleProp,
  StyleSheet,
  Text,
  View,
  ViewStyle,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  Colors,
  FontFamily,
  FontSize,
  FontWeight,
  Radius,
  Spacing,
} from '@/theme/tokens';

const AMBER_HAIRLINE_BORDER = 'rgba(245, 166, 35, 0.32)';

export interface DuplicateWarningBannerProps {
  title: string;
  subtitle: string;
  actionLabel?: string;
  actionAccessibilityLabel?: string;
  onAction?: () => void;
  style?: StyleProp<ViewStyle>;
}

export function DuplicateWarningBanner({
  title,
  subtitle,
  actionLabel,
  actionAccessibilityLabel,
  onAction,
  style,
}: DuplicateWarningBannerProps) {
  return (
    <View style={[styles.container, style]} accessibilityRole="alert">
      <View style={styles.accentBar} />
      <View style={styles.body}>
        <View style={styles.headerRow}>
          <Ionicons
            name="alert-circle-outline"
            size={17}
            color={Colors.semantic.warning}
            style={styles.icon}
          />
          <View style={styles.textCol}>
            <Text style={styles.title}>{title}</Text>
            <Text style={styles.subtitle}>{subtitle}</Text>
          </View>
        </View>

        {actionLabel && onAction ? (
          <Pressable
            style={({ pressed }) => [
              styles.actionBtn,
              pressed && styles.actionBtnPressed,
            ]}
            onPress={onAction}
            hitSlop={4}
            accessibilityRole="button"
            accessibilityLabel={actionAccessibilityLabel ?? actionLabel}>
            <Text style={styles.actionText}>{actionLabel}</Text>
            <Ionicons
              name="arrow-forward"
              size={12}
              color={Colors.tier.core}
            />
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    backgroundColor: Colors.bg.surface,
    borderWidth: 1,
    borderColor: AMBER_HAIRLINE_BORDER,
    borderRadius: Radius.md,
    overflow: 'hidden',
  },
  accentBar: {
    width: 2,
    backgroundColor: Colors.semantic.warning,
    alignSelf: 'stretch',
  },
  body: {
    flex: 1,
    flexShrink: 1,
    minWidth: 0,
    paddingHorizontal: Spacing.sm + 4,
    paddingVertical: Spacing.sm + 2,
    gap: Spacing.sm,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.sm,
  },
  icon: {
    marginTop: 1,
    flexShrink: 0,
  },
  textCol: {
    flex: 1,
    flexShrink: 1,
    minWidth: 0,
    gap: 2,
  },
  title: {
    fontSize: FontSize.sm,
    fontWeight: FontWeight.bold,
    color: Colors.text.primary,
    lineHeight: 18,
  },
  subtitle: {
    fontSize: FontSize.xs,
    color: Colors.text.secondary,
    lineHeight: 17,
  },
  actionBtn: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    minHeight: 36,
    paddingHorizontal: Spacing.sm + 4,
    paddingVertical: Spacing.xs + 2,
    borderRadius: Radius.sm,
    borderWidth: 1,
    borderColor: Colors.border.subtle,
    backgroundColor: Colors.bg.elevated,
  },
  actionBtnPressed: {
    borderColor: Colors.border.active,
    opacity: 0.85,
  },
  actionText: {
    fontFamily: FontFamily.mono,
    fontSize: FontSize.xs,
    fontWeight: FontWeight.medium,
    color: Colors.tier.core,
  },
});
