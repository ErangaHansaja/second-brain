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
import type { NodePillar, NodeStatus, NodeType, ParsedNode } from '@/types';
import { STATUS_LIST, STATUS_PRESETS, type StatusConfig } from '@/constants/statuses';
import {
  SOUL_KIND_OPTIONS,
  getGearSpecPreview,
  getSoulKind,
} from '@/constants/pillars';
import { createNode } from '@/db/repository';
import {
  detectDuplicateKind,
  scoreFuzzyMatch,
} from '@/utils/fuzzySearch';
import {
  hapticLight,
  hapticMedium,
  hapticSelection,
  hapticWarning,
} from '@/utils/haptics';
import { TextInputField } from '../common/TextInputField';

export interface AddNodeFABProps {
  parentId: string;
  parentDepth: number;
  pillar?: NodePillar;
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
  pillar = 'core',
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
  const [entryStatus, setEntryStatus] = useState<NodeStatus | null>(null);
  const [entryRating, setEntryRating] = useState<number | null>(null);
  const [entrySoulKind, setEntrySoulKind] = useState<string | null>(null);
  const [entryNotes, setEntryNotes] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [allowSimilarOverride, setAllowSimilarOverride] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const resetForm = () => {
    setTitle('');
    setDescription('');
    setEntryStatus(null);
    setEntryRating(null);
    setEntrySoulKind(null);
    setEntryNotes('');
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
      const trimmedNotes = entryNotes.trim();

      const newNode = await createNode({
        parentId,
        title: trimmedTitle,
        nodeType: effectiveNodeType,
        description:
          effectiveNodeType === 'folder'
            ? description.trim() || undefined
            : undefined,
        status:
          effectiveNodeType === 'entry' && pillar === 'core'
            ? entryStatus
            : null,
        rating:
          effectiveNodeType === 'entry' && pillar === 'core'
            ? entryRating
            : null,
        metadata:
          effectiveNodeType === 'entry' && pillar === 'soul' && entrySoulKind
            ? { Kind: entrySoulKind }
            : undefined,
        notes:
          effectiveNodeType === 'entry' && trimmedNotes ? trimmedNotes : null,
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
                    ? pillar === 'soul'
                      ? 'e.g. Principles, Routines, Values'
                      : pillar === 'gear'
                      ? 'e.g. Desk Setup, Audio, Bikes'
                      : 'e.g. Science, Tech, Media'
                    : pillar === 'soul'
                    ? 'e.g. Morning Walk, Dark Mode First'
                    : pillar === 'gear'
                    ? 'e.g. ThinkPad T14, Keychron Q1'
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
                    const siblingPillar = sibling.pillar ?? 'core';
                    const statusPreset =
                      !siblingIsFolder && siblingPillar === 'core'
                        ? getStatusPreset(sibling.status)
                        : null;
                    const hasRating =
                      !siblingIsFolder &&
                      siblingPillar === 'core' &&
                      sibling.rating !== null &&
                      sibling.rating !== undefined;
                    const siblingGearSpec =
                      !siblingIsFolder && siblingPillar === 'gear'
                        ? getGearSpecPreview(sibling.metadata, 1)
                        : null;
                    const siblingSoulKind =
                      !siblingIsFolder && siblingPillar === 'soul'
                        ? getSoulKind(sibling.metadata)
                        : null;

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

                        {siblingGearSpec ? (
                          <Text
                            style={styles.previewGearSpec}
                            numberOfLines={1}>
                            {siblingGearSpec}
                          </Text>
                        ) : null}

                        {siblingSoulKind ? (
                          <View style={styles.previewSoulChip}>
                            <Text
                              style={styles.previewSoulChipText}
                              numberOfLines={1}>
                              {siblingSoulKind}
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
              ) : pillar === 'core' ? (
                <>
                  {/* Optional Status */}
                  <View style={styles.entryFieldGroup}>
                    <View style={styles.fieldHeaderRow}>
                      <Text style={styles.fieldLabel}>Status (Optional)</Text>
                      {entryStatus !== null ? (
                        <Pressable
                          hitSlop={8}
                          onPress={() => setEntryStatus(null)}>
                          <Text style={styles.clearActionText}>Clear</Text>
                        </Pressable>
                      ) : null}
                    </View>
                    <View style={styles.chipsWrap}>
                      {STATUS_LIST.map((preset) => {
                        const active = entryStatus === preset.value;
                        return (
                          <Pressable
                            key={String(preset.value)}
                            onPress={() => {
                              hapticSelection();
                              setEntryStatus((prev) =>
                                prev === preset.value ? null : preset.value
                              );
                            }}
                            style={[
                              styles.hairlineChip,
                              active && {
                                borderColor: preset.color,
                                backgroundColor: 'rgba(255, 255, 255, 0.07)',
                              },
                            ]}
                            accessibilityRole="button"
                            accessibilityState={{ selected: active }}>
                            <Text
                              style={[
                                styles.hairlineChipText,
                                active && {
                                  color: preset.color,
                                  fontWeight: FontWeight.bold,
                                },
                              ]}>
                              {preset.label}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  </View>

                  {/* Optional 1-10 Rating */}
                  <View style={styles.entryFieldGroup}>
                    <View style={styles.fieldHeaderRow}>
                      <Text style={styles.fieldLabel}>Rating (Optional)</Text>
                      {entryRating !== null ? (
                        <Pressable
                          hitSlop={8}
                          onPress={() => setEntryRating(null)}>
                          <Text style={styles.clearActionText}>Clear</Text>
                        </Pressable>
                      ) : null}
                    </View>
                    <View style={styles.compactRatingRow}>
                      <View style={styles.compactDotsRow}>
                        {Array.from({ length: 10 }, (_, idx) => {
                          const score = idx + 1;
                          const active =
                            entryRating !== null && score <= entryRating;
                          return (
                            <Pressable
                              key={score}
                              hitSlop={4}
                              onPress={() => {
                                hapticLight();
                                setEntryRating((prev) =>
                                  prev === score ? null : score
                                );
                              }}
                              style={styles.compactDotTouch}
                              accessibilityRole="button"
                              accessibilityLabel={`Rate ${score} out of 10`}>
                              <View
                                style={[
                                  styles.compactDot,
                                  active
                                    ? styles.compactDotActive
                                    : styles.compactDotInactive,
                                ]}
                              />
                            </Pressable>
                          );
                        })}
                      </View>
                      <Text style={styles.compactRatingText}>
                        {entryRating !== null ? `${entryRating}/10` : 'Unrated'}
                      </Text>
                    </View>
                  </View>

                  {/* Optional Notes */}
                  <TextInputField
                    label="Notes (Optional)"
                    value={entryNotes}
                    onChangeText={setEntryNotes}
                    placeholder="Thoughts, reviews, or reminders..."
                    multiline
                    numberOfLines={2}
                    inputStyle={styles.compactNotesInput}
                    style={styles.inputSpacing}
                  />
                </>
              ) : pillar === 'gear' ? (
                <TextInputField
                  label="Specs / Notes (Optional)"
                  value={entryNotes}
                  onChangeText={setEntryNotes}
                  placeholder="Key specs or maintenance notes..."
                  multiline
                  numberOfLines={2}
                  inputStyle={styles.compactNotesInput}
                  style={styles.inputSpacing}
                />
              ) : (
                <>
                  {/* Soul Kind / Rhythm Selector */}
                  <View style={styles.entryFieldGroup}>
                    <View style={styles.fieldHeaderRow}>
                      <Text style={styles.fieldLabel}>
                        Kind / Rhythm (Optional)
                      </Text>
                      {entrySoulKind !== null ? (
                        <Pressable
                          hitSlop={8}
                          onPress={() => setEntrySoulKind(null)}>
                          <Text style={styles.clearActionText}>Clear</Text>
                        </Pressable>
                      ) : null}
                    </View>
                    <View style={styles.chipsWrap}>
                      {SOUL_KIND_OPTIONS.map((kindOption) => {
                        const active = entrySoulKind === kindOption;
                        return (
                          <Pressable
                            key={kindOption}
                            onPress={() => {
                              hapticSelection();
                              setEntrySoulKind((prev) =>
                                prev === kindOption ? null : kindOption
                              );
                            }}
                            style={[
                              styles.hairlineChip,
                              active && styles.soulChipActive,
                            ]}
                            accessibilityRole="button"
                            accessibilityState={{ selected: active }}>
                            <Text
                              style={[
                                styles.hairlineChipText,
                                active && styles.soulChipTextActive,
                              ]}>
                              {kindOption}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  </View>

                  {/* Optional Notes */}
                  <TextInputField
                    label="Notes (Optional)"
                    value={entryNotes}
                    onChangeText={setEntryNotes}
                    placeholder="Context, principles, or reflections..."
                    multiline
                    numberOfLines={2}
                    inputStyle={styles.compactNotesInput}
                    style={styles.inputSpacing}
                  />
                </>
              )}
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
    maxHeight: '88%',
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
    flexShrink: 1,
    maxHeight: 380,
  },
  inputSpacing: {
    marginBottom: Spacing.md,
  },
  compactNotesInput: {
    minHeight: 68,
    maxHeight: 96,
    textAlignVertical: 'top',
  },
  entryFieldGroup: {
    marginBottom: Spacing.md,
    gap: Spacing.xs + 2,
  },
  fieldHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  fieldLabel: {
    fontSize: FontSize.xs,
    fontWeight: FontWeight.medium,
    color: Colors.text.secondary,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  clearActionText: {
    fontFamily: FontFamily.mono,
    fontSize: FontSize.xs,
    color: Colors.text.muted,
  },
  chipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.xs + 2,
  },
  hairlineChip: {
    paddingHorizontal: Spacing.sm + 2,
    paddingVertical: Spacing.xs + 1,
    borderRadius: Radius.full,
    borderWidth: 1,
    borderColor: Colors.border.subtle,
    backgroundColor: Colors.bg.surface,
  },
  hairlineChipText: {
    fontFamily: FontFamily.mono,
    fontSize: FontSize.xs,
    fontWeight: FontWeight.medium,
    color: Colors.text.secondary,
  },
  soulChipActive: {
    backgroundColor: 'rgba(255, 255, 255, 0.09)',
    borderColor: 'rgba(165, 180, 252, 0.45)',
  },
  soulChipTextActive: {
    color: Colors.text.primary,
    fontWeight: FontWeight.bold,
  },
  compactRatingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  compactDotsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  compactDotTouch: {
    paddingVertical: 4,
    paddingHorizontal: 1,
  },
  compactDot: {
    width: 12,
    height: 12,
    borderRadius: Radius.sm,
  },
  compactDotActive: {
    backgroundColor: Colors.tier.core,
    borderWidth: 1,
    borderColor: 'rgba(245, 166, 35, 0.6)',
  },
  compactDotInactive: {
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    borderWidth: 1,
    borderColor: Colors.border.subtle,
  },
  compactRatingText: {
    fontFamily: FontFamily.mono,
    fontSize: FontSize.xs,
    color: Colors.text.secondary,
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
  previewGearSpec: {
    fontFamily: FontFamily.mono,
    fontSize: 10,
    color: Colors.text.secondary,
    maxWidth: 110,
  },
  previewSoulChip: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: Radius.sm,
    borderWidth: 1,
    borderColor: Colors.border.subtle,
    backgroundColor: 'rgba(255, 255, 255, 0.03)',
    maxWidth: 96,
  },
  previewSoulChipText: {
    fontFamily: FontFamily.mono,
    fontSize: 10,
    fontWeight: FontWeight.medium,
    color: Colors.text.secondary,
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
