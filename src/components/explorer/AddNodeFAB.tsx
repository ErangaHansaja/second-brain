import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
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
  tierColor,
} from '@/theme/tokens';
import type { NodeType, ParsedNode } from '@/types';
import { STATUS_PRESETS, type StatusConfig } from '@/constants/statuses';
import { createNode } from '@/db/repository';
import {
  detectDuplicateKind,
  scoreFuzzyMatch,
} from '@/utils/fuzzySearch';
import { hapticLight, hapticMedium, hapticWarning } from '@/utils/haptics';
import { TextInputField } from '../common/TextInputField';

export interface AddNodeFABProps {
  parentId: string;
  parentDepth: number;
  existingSiblings?: ParsedNode[];
  onCreated: (node: ParsedNode) => void;
  onSelectExisting?: (node: ParsedNode) => void;
  style?: StyleProp<ViewStyle>;
}

const PREVIEW_LIMIT = 4;

function getStatusPreset(status: string | null): StatusConfig | null {
  if (!status) return null;
  if (status in STATUS_PRESETS) {
    return STATUS_PRESETS[status as keyof typeof STATUS_PRESETS];
  }
  return null;
}

export function AddNodeFAB({
  parentId,
  parentDepth,
  existingSiblings = [],
  onCreated,
  onSelectExisting,
  style,
}: AddNodeFABProps) {
  const isRoot = parentDepth === 0;
  const getDefaultType = (depth: number): NodeType => {
    if (depth === 0) return 'folder';
    return depth >= 2 ? 'entry' : 'folder';
  };

  const [modalVisible, setModalVisible] = useState(false);
  const [nodeType, setNodeType] = useState<NodeType>(() =>
    getDefaultType(parentDepth)
  );
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [allowSimilarOverride, setAllowSimilarOverride] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const resetForm = () => {
    setTitle('');
    setDescription('');
    setNodeType(getDefaultType(parentDepth));
    setAllowSimilarOverride(false);
    setError(null);
  };

  const handleOpen = () => {
    resetForm();
    setModalVisible(true);
  };

  const handleClose = () => {
    if (isSubmitting) return;
    resetForm();
    setModalVisible(false);
  };

  const handleOpenExisting = (node: ParsedNode) => {
    if (isSubmitting) return;
    hapticLight();
    resetForm();
    setModalVisible(false);
    onSelectExisting?.(node);
  };

  const effectiveNodeType: NodeType = isRoot ? 'folder' : nodeType;
  const isFolder = effectiveNodeType === 'folder';

  const matchingSiblings = useMemo(() => {
    const trimmed = title.trim();
    if (trimmed.length < 2 || existingSiblings.length === 0) {
      return [] as ParsedNode[];
    }

    const scored: { node: ParsedNode; score: number }[] = [];
    for (const sibling of existingSiblings) {
      const score = scoreFuzzyMatch(trimmed, sibling.title);
      if (score > 0) {
        scored.push({ node: sibling, score });
      }
    }

    scored.sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      return a.node.title.localeCompare(b.node.title, undefined, {
        sensitivity: 'base',
      });
    });

    return scored.slice(0, PREVIEW_LIMIT).map((item) => item.node);
  }, [title, existingSiblings]);

  const duplicateState = useMemo<{
    kind: 'exact' | 'similar';
    node: ParsedNode;
  } | null>(() => {
    const trimmed = title.trim();
    if (!trimmed || existingSiblings.length === 0) {
      return null;
    }

    let firstSimilar: ParsedNode | null = null;
    for (const sibling of existingSiblings) {
      const kind = detectDuplicateKind(trimmed, sibling.title);
      if (kind === 'exact') {
        return { kind: 'exact', node: sibling };
      }
      if (kind === 'similar' && !firstSimilar) {
        firstSimilar = sibling;
      }
    }

    return firstSimilar ? { kind: 'similar', node: firstSimilar } : null;
  }, [title, existingSiblings]);

  const isExactDuplicate = duplicateState?.kind === 'exact';
  const isSimilarWarning = duplicateState?.kind === 'similar';
  const showConfirmOverride = isSimilarWarning && allowSimilarOverride;

  const handleCreate = async () => {
    if (isSubmitting) return;
    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      setError('Title cannot be empty');
      return;
    }

    if (isExactDuplicate) {
      hapticWarning();
      return;
    }

    if (isSimilarWarning && !allowSimilarOverride) {
      hapticWarning();
      setAllowSimilarOverride(true);
      return;
    }

    try {
      setIsSubmitting(true);
      setError(null);

      const targetDepth = parentDepth + 1;
      const defaultIcon =
        effectiveNodeType === 'folder'
          ? 'folder-outline'
          : 'document-text-outline';

      const newNode = await createNode({
        parentId,
        title: trimmedTitle,
        nodeType: effectiveNodeType,
        description:
          effectiveNodeType === 'folder'
            ? description.trim() || undefined
            : undefined,
        icon: defaultIcon,
        color: tierColor(targetDepth),
      });

      hapticMedium();
      resetForm();
      setModalVisible(false);
      onCreated(newNode);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create item');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <>
      <Pressable
        style={({ pressed }) => [
          styles.fab,
          pressed && styles.fabPressed,
          style,
        ]}
        onPress={handleOpen}
        accessibilityLabel="Add new item"
        accessibilityRole="button">
        <Ionicons name="add" size={28} color={Colors.bg.void} />
      </Pressable>

      <Modal
        visible={modalVisible}
        transparent
        animationType="fade"
        onRequestClose={handleClose}>
        <KeyboardAvoidingView
          style={styles.modalOverlay}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
          <Pressable style={styles.backdrop} onPress={handleClose} />

          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>
                {isRoot
                  ? 'New Category'
                  : isFolder
                  ? 'Create New Folder'
                  : 'Create New Entry'}
              </Text>
              <Pressable hitSlop={8} onPress={handleClose} disabled={isSubmitting}>
                <Ionicons name="close" size={22} color={Colors.text.muted} />
              </Pressable>
            </View>

            {/* Type Selector Segment (hidden at root level where only folders are allowed) */}
            {!isRoot ? (
              <View style={styles.segmentContainer}>
                <Pressable
                  style={[
                    styles.segmentButton,
                    isFolder && styles.segmentButtonActive,
                  ]}
                  onPress={() => setNodeType('folder')}>
                  <Ionicons
                    name="folder-outline"
                    size={16}
                    color={isFolder ? Colors.tier.core : Colors.text.muted}
                  />
                  <Text
                    style={[
                      styles.segmentText,
                      isFolder && styles.segmentTextActive,
                    ]}>
                    Folder
                  </Text>
                </Pressable>

                <Pressable
                  style={[
                    styles.segmentButton,
                    !isFolder && styles.segmentButtonActive,
                  ]}
                  onPress={() => setNodeType('entry')}>
                  <Ionicons
                    name="document-text-outline"
                    size={16}
                    color={!isFolder ? Colors.tier.core : Colors.text.muted}
                  />
                  <Text
                    style={[
                      styles.segmentText,
                      !isFolder && styles.segmentTextActive,
                    ]}>
                    Entry
                  </Text>
                </Pressable>
              </View>
            ) : null}

            {/* Form Fields + Live Matching Sibling Preview */}
            <ScrollView
              style={styles.formScroll}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}>
              <TextInputField
                label="Title"
                value={title}
                onChangeText={(t) => {
                  setTitle(t);
                  if (allowSimilarOverride) setAllowSimilarOverride(false);
                  if (error) setError(null);
                }}
                placeholder={
                  isFolder
                    ? 'e.g. Science, Tech, Media'
                    : 'e.g. Interstellar, Paper Notes'
                }
                autoFocus
                error={error}
                onSubmitEditing={!isFolder ? handleCreate : undefined}
                style={styles.inputSpacing}
              />

              {/* Live Matching Siblings Preview */}
              {matchingSiblings.length > 0 ? (
                <View style={styles.previewCard}>
                  <Text style={styles.previewHeader}>
                    Already in this folder
                  </Text>
                  {matchingSiblings.map((sibling, index) => {
                    const siblingIsFolder = sibling.nodeType === 'folder';
                    const statusPreset = !siblingIsFolder
                      ? getStatusPreset(sibling.status)
                      : null;
                    const hasRating =
                      !siblingIsFolder &&
                      sibling.rating !== null &&
                      sibling.rating !== undefined;

                    return (
                      <Pressable
                        key={sibling.id}
                        style={({ pressed }) => [
                          styles.previewRow,
                          index > 0 && styles.previewRowDivider,
                          pressed && styles.previewRowPressed,
                        ]}
                        onPress={() => handleOpenExisting(sibling)}
                        accessibilityRole="button"
                        accessibilityLabel={`Open existing ${sibling.title}`}>
                        <Ionicons
                          name={
                            siblingIsFolder
                              ? 'folder-outline'
                              : 'document-text-outline'
                          }
                          size={15}
                          color={tierColor(sibling.depth)}
                        />
                        <Text style={styles.previewTitle} numberOfLines={1}>
                          {sibling.title}
                        </Text>

                        {statusPreset ? (
                          <View
                            style={[
                              styles.previewBadge,
                              { borderColor: statusPreset.color },
                            ]}>
                            <Text
                              style={[
                                styles.previewBadgeText,
                                { color: statusPreset.color },
                              ]}
                              numberOfLines={1}>
                              {statusPreset.label}
                            </Text>
                          </View>
                        ) : null}

                        {hasRating ? (
                          <View style={styles.previewRatingPill}>
                            <Ionicons
                              name="star"
                              size={10}
                              color={Colors.tier.core}
                            />
                            <Text style={styles.previewRatingText}>
                              {sibling.rating}
                            </Text>
                          </View>
                        ) : null}

                        <Ionicons
                          name="chevron-forward"
                          size={14}
                          color={Colors.text.muted}
                        />
                      </Pressable>
                    );
                  })}
                </View>
              ) : null}

              {/* Exact or Near-Duplicate Banner */}
              {duplicateState ? (
                <View
                  style={[
                    styles.guardBanner,
                    isExactDuplicate
                      ? styles.guardBannerExact
                      : styles.guardBannerSimilar,
                  ]}>
                  <View style={styles.guardBannerRow}>
                    <Ionicons
                      name={
                        isExactDuplicate
                          ? 'close-circle-outline'
                          : 'alert-circle-outline'
                      }
                      size={16}
                      color={
                        isExactDuplicate
                          ? Colors.semantic.danger
                          : Colors.semantic.warning
                      }
                    />
                    <View style={styles.guardTextCol}>
                      <Text
                        style={[
                          styles.guardText,
                          isExactDuplicate
                            ? styles.guardTextExact
                            : styles.guardTextSimilar,
                        ]}>
                        {isExactDuplicate
                          ? `Already exists in this folder: ${duplicateState.node.title}`
                          : `Similar to '${duplicateState.node.title}' already in this folder`}
                      </Text>
                      {showConfirmOverride ? (
                        <Text style={styles.guardSubtext}>
                          Tap "Create Anyway" below to confirm creating a separate item.
                        </Text>
                      ) : null}
                    </View>
                  </View>

                  {onSelectExisting ? (
                    <Pressable
                      style={({ pressed }) => [
                        styles.openExistingBtn,
                        isExactDuplicate
                          ? styles.openExistingBtnExact
                          : styles.openExistingBtnSimilar,
                        pressed && styles.btnPressed,
                      ]}
                      onPress={() => handleOpenExisting(duplicateState.node)}
                      accessibilityRole="button"
                      accessibilityLabel={`Open existing ${duplicateState.node.title}`}>
                      <Text
                        style={[
                          styles.openExistingText,
                          isExactDuplicate
                            ? styles.openExistingTextExact
                            : styles.openExistingTextSimilar,
                        ]}>
                        Open Existing
                      </Text>
                    </Pressable>
                  ) : null}
                </View>
              ) : null}

              {isFolder ? (
                <TextInputField
                  label="Description (Optional)"
                  value={description}
                  onChangeText={setDescription}
                  placeholder="Short description of this domain"
                  multiline
                  numberOfLines={2}
                  style={styles.inputSpacing}
                />
              ) : null}
            </ScrollView>

            {/* Actions */}
            <View style={styles.actionRow}>
              <Pressable
                style={({ pressed }) => [
                  styles.cancelBtn,
                  pressed && styles.btnPressed,
                ]}
                onPress={handleClose}
                disabled={isSubmitting}>
                <Text style={styles.cancelBtnText}>Cancel</Text>
              </Pressable>

              <Pressable
                style={({ pressed }) => [
                  styles.submitBtn,
                  showConfirmOverride && styles.submitBtnOverride,
                  isExactDuplicate && styles.submitBtnDisabled,
                  pressed && !isExactDuplicate && styles.btnPressed,
                ]}
                onPress={handleCreate}
                disabled={isSubmitting || isExactDuplicate}>
                {isSubmitting ? (
                  <ActivityIndicator size="small" color={Colors.bg.void} />
                ) : (
                  <Text
                    style={[
                      styles.submitBtnText,
                      showConfirmOverride && styles.submitBtnOverrideText,
                    ]}>
                    {showConfirmOverride ? 'Create Anyway' : 'Create'}
                  </Text>
                )}
              </Pressable>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  fab: {
    position: 'absolute',
    bottom: Spacing.xl,
    right: Spacing.lg,
    width: 56,
    height: 56,
    borderRadius: Radius.full,
    backgroundColor: Colors.tier.core,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: Colors.tier.core,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.35,
    shadowRadius: 10,
    elevation: 8,
    zIndex: 99,
  },
  fabPressed: {
    transform: [{ scale: 0.94 }],
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: Colors.bg.overlay,
    justifyContent: 'center',
    alignItems: 'center',
    padding: Spacing.lg,
  },
  backdrop: {
    ...StyleSheet.absoluteFill,
  },
  modalCard: {
    width: '100%',
    maxWidth: 400,
    maxHeight: '86%',
    backgroundColor: Colors.bg.elevated,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Colors.border.subtle,
    padding: Spacing.lg,
    zIndex: 1,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.md,
  },
  modalTitle: {
    fontSize: FontSize.lg,
    fontWeight: FontWeight.bold,
    color: Colors.text.primary,
  },
  segmentContainer: {
    flexDirection: 'row',
    backgroundColor: Colors.bg.surface,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.border.subtle,
    padding: 3,
    marginBottom: Spacing.md,
  },
  segmentButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.xs,
    paddingVertical: Spacing.sm,
    borderRadius: Radius.sm,
  },
  segmentButtonActive: {
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
  },
  segmentText: {
    fontSize: FontSize.sm,
    fontWeight: FontWeight.medium,
    color: Colors.text.muted,
  },
  segmentTextActive: {
    color: Colors.text.primary,
    fontWeight: FontWeight.bold,
  },
  formScroll: {
    maxHeight: 320,
  },
  inputSpacing: {
    marginBottom: Spacing.md,
  },
  previewCard: {
    backgroundColor: Colors.bg.surface,
    borderWidth: 1,
    borderColor: Colors.border.subtle,
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.sm + 4,
    paddingVertical: Spacing.xs + 4,
    marginBottom: Spacing.md,
  },
  previewHeader: {
    fontFamily: FontFamily.mono,
    fontSize: FontSize.xs,
    color: Colors.text.muted,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    marginBottom: Spacing.xs,
  },
  previewRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs + 2,
    paddingVertical: Spacing.xs + 3,
  },
  previewRowDivider: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: Colors.border.subtle,
  },
  previewRowPressed: {
    opacity: 0.72,
  },
  previewTitle: {
    flex: 1,
    fontSize: FontSize.sm,
    fontWeight: FontWeight.medium,
    color: Colors.text.primary,
  },
  previewBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: Radius.sm,
    borderWidth: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.03)',
  },
  previewBadgeText: {
    fontFamily: FontFamily.mono,
    fontSize: 10,
    fontWeight: FontWeight.medium,
  },
  previewRatingPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: Radius.sm,
    backgroundColor: Colors.bg.elevated,
    borderWidth: 1,
    borderColor: Colors.border.subtle,
  },
  previewRatingText: {
    fontFamily: FontFamily.mono,
    fontSize: 10,
    fontWeight: FontWeight.bold,
    color: Colors.tier.core,
  },
  guardBanner: {
    borderRadius: Radius.md,
    borderWidth: 1,
    paddingHorizontal: Spacing.sm + 4,
    paddingVertical: Spacing.sm,
    marginBottom: Spacing.md,
    gap: Spacing.xs + 2,
  },
  guardBannerExact: {
    borderColor: Colors.semantic.danger,
    backgroundColor: 'rgba(244, 63, 94, 0.08)',
  },
  guardBannerSimilar: {
    borderColor: Colors.semantic.warning,
    backgroundColor: 'rgba(245, 166, 35, 0.10)',
  },
  guardBannerRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.xs + 2,
  },
  guardTextCol: {
    flex: 1,
    gap: 2,
  },
  guardText: {
    fontFamily: FontFamily.mono,
    fontSize: FontSize.xs,
    lineHeight: 16,
  },
  guardTextExact: {
    color: Colors.semantic.danger,
  },
  guardTextSimilar: {
    color: Colors.semantic.warning,
  },
  guardSubtext: {
    fontSize: FontSize.xs,
    color: Colors.text.secondary,
  },
  openExistingBtn: {
    alignSelf: 'flex-start',
    paddingHorizontal: Spacing.sm + 2,
    paddingVertical: Spacing.xs + 1,
    borderRadius: Radius.sm,
    borderWidth: 1,
  },
  openExistingBtnExact: {
    borderColor: Colors.semantic.danger,
    backgroundColor: 'rgba(244, 63, 94, 0.14)',
  },
  openExistingBtnSimilar: {
    borderColor: Colors.semantic.warning,
    backgroundColor: 'rgba(245, 166, 35, 0.14)',
  },
  openExistingText: {
    fontFamily: FontFamily.mono,
    fontSize: FontSize.xs,
    fontWeight: FontWeight.bold,
  },
  openExistingTextExact: {
    color: Colors.semantic.danger,
  },
  openExistingTextSimilar: {
    color: Colors.semantic.warning,
  },
  actionRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
    gap: Spacing.sm,
    marginTop: Spacing.xs,
    paddingTop: Spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: Colors.border.subtle,
  },
  btnPressed: {
    opacity: 0.8,
  },
  cancelBtn: {
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm + 2,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.border.subtle,
  },
  cancelBtnText: {
    fontSize: FontSize.sm,
    fontWeight: FontWeight.medium,
    color: Colors.text.secondary,
  },
  submitBtn: {
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm + 2,
    borderRadius: Radius.md,
    backgroundColor: Colors.tier.core,
    minWidth: 80,
    alignItems: 'center',
  },
  submitBtnOverride: {
    backgroundColor: Colors.semantic.warning,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.25)',
  },
  submitBtnDisabled: {
    opacity: 0.4,
  },
  submitBtnText: {
    fontSize: FontSize.sm,
    fontWeight: FontWeight.bold,
    color: Colors.bg.void,
  },
  submitBtnOverrideText: {
    color: Colors.bg.void,
  },
});
