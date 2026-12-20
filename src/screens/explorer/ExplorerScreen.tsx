import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  BackHandler,
  FlatList,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { router, useFocusEffect, useIsFocused } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Colors, FontFamily, FontSize, FontWeight, Radius, Spacing } from '@/theme/tokens';
import { PILLAR_OPTIONS } from '@/constants/pillars';
import {
  deleteNode,
  getDescendantCount,
  getMoveTargets,
  moveNode,
  seedStarterTemplates,
  updateNode,
} from '@/db/repository';
import {
  useAncestors,
  useChildren,
  useNode,
  usePillarRoots,
} from '@/hooks';
import type { NodePillar, ParsedNode } from '@/types';
import {
  hapticLight,
  hapticMedium,
  hapticSelection,
  hapticSuccess,
  hapticWarning,
} from '@/utils/haptics';
import { ScreenContainer } from '@/components/layout/ScreenContainer';
import { EmptyState } from '@/components/common/EmptyState';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { TierBadge } from '@/components/explorer/TierBadge';
import { Breadcrumb } from '@/components/explorer/Breadcrumb';
import { AddNodeFAB } from '@/components/explorer/AddNodeFAB';
import { MoveNodeModal, type MoveTargetFolder } from '@/components/explorer/MoveNodeModal';
import { ExplorerNodeItem } from './ExplorerNodeItem';
import { NodeActionsModal } from './NodeActionsModal';
import { RenameNodeModal } from './RenameNodeModal';

export interface ExplorerScreenProps {
  initialNodeId?: string;
  initialPillar?: NodePillar;
}

const OBSIDIAN_SWITCHER_BG = 'rgba(8, 10, 18, 0.78)';
const OBSIDIAN_SWITCHER_BORDER = 'rgba(255, 255, 255, 0.08)';

const PILLAR_EMPTY_COPY: Record<
  NodePillar,
  { icon: keyof typeof Ionicons.glyphMap; title: string; subtitle: string }
> = {
  core: {
    icon: 'planet-outline',
    title: 'Your Brain Pillar is Empty',
    subtitle:
      'Load starter categories for Entertainment, Work, Projects, Study, and Food — or tap + to create your own.',
  },
  soul: {
    icon: 'sparkles-outline',
    title: 'Your Soul Pillar is Empty',
    subtitle:
      'Load starter folders for Identity, Preferences, and Habits — or tap + to create your own.',
  },
  gear: {
    icon: 'cube-outline',
    title: 'Your Gear Pillar is Empty',
    subtitle:
      'Load starter folders for Tech & Desk, Electronics & DIY, and Vehicles — or tap + to create your own.',
  },
};

type ActiveModal = 'none' | 'actions' | 'rename' | 'move' | 'delete';
type SortMode = 'alpha' | 'rating' | 'recent';

const SORT_OPTIONS: {
  key: SortMode;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
}[] = [
  { key: 'alpha', label: 'A–Z', icon: 'text-outline' },
  { key: 'rating', label: 'Top Rated', icon: 'star-outline' },
  { key: 'recent', label: 'Recent', icon: 'time-outline' },
];

interface FeedbackBanner {
  type: 'info' | 'error';
  message: string;
}

export default function ExplorerScreen({
  initialNodeId,
  initialPillar,
}: ExplorerScreenProps) {
  const isFocused = useIsFocused();
  const {
    roots,
    loading: rootsLoading,
    error: rootsError,
    refresh: refreshRoots,
  } = usePillarRoots();

  const [selectedPillar, setSelectedPillar] = useState<NodePillar>(
    initialPillar ?? 'core'
  );
  const [currentNodeId, setCurrentNodeId] = useState<string | null>(
    initialNodeId ?? null
  );
  const [viewMode, setViewMode] = useState<'list' | 'grid'>('list');
  const [sortMode, setSortMode] = useState<SortMode>('alpha');
  const [refreshKey, setRefreshKey] = useState<number>(0);
  const [seeding, setSeeding] = useState<boolean>(false);
  const [banner, setBanner] = useState<FeedbackBanner | null>(null);

  // Selected node & modal orchestration state
  const [selectedNode, setSelectedNode] = useState<ParsedNode | null>(null);
  const [activeModal, setActiveModal] = useState<ActiveModal>('none');
  const [mutating, setMutating] = useState<boolean>(false);
  const [moveTargets, setMoveTargets] = useState<MoveTargetFolder[]>([]);
  const [deleteChildCount, setDeleteChildCount] = useState<number>(0);

  const prevCoreRootIdRef = useRef<string | null>(null);

  // Sync pillar roots on initial load and snap cleanly if root UUID changes (e.g., backup restore)
  useEffect(() => {
    if (!roots) return;
    if (!currentNodeId && !initialNodeId && !initialPillar) {
      setCurrentNodeId(roots[selectedPillar].id);
    } else if (
      prevCoreRootIdRef.current &&
      prevCoreRootIdRef.current !== roots.core.id
    ) {
      setSelectedPillar('core');
      setCurrentNodeId(roots.core.id);
    }
    prevCoreRootIdRef.current = roots.core.id;
  }, [roots, currentNodeId, initialNodeId, initialPillar, selectedPillar]);

  // Sync incoming nodeId / folderId route param (and optional pillar atomically)
  useEffect(() => {
    if (!initialNodeId) return;
    if (initialPillar) {
      setSelectedPillar(initialPillar);
    }
    setCurrentNodeId(initialNodeId);
    if (isFocused) {
      router.setParams({
        nodeId: undefined,
        folderId: undefined,
        pillar: undefined,
      } as any);
    }
  }, [initialNodeId, initialPillar, isFocused]);

  // Sync incoming pillar route param (e.g. tapping Soul or Gear on Cosmos Stage 0)
  useEffect(() => {
    if (!initialPillar || !roots || initialNodeId) return;
    setSelectedPillar(initialPillar);
    setCurrentNodeId(roots[initialPillar].id);
    if (isFocused) {
      router.setParams({ pillar: undefined } as any);
    }
  }, [initialPillar, initialNodeId, roots, isFocused]);

  // Reset sort mode when changing folders so folder-only views don't retain entry sorts
  useEffect(() => {
    setSortMode('alpha');
  }, [currentNodeId]);

  // Auto-dismiss info banners cleanly
  useEffect(() => {
    if (!banner || banner.type !== 'info') return;
    const timer = setTimeout(() => {
      setBanner(null);
    }, 3000);
    return () => clearTimeout(timer);
  }, [banner]);

  const {
    node: currentNode,
    loading: nodeLoading,
    error: nodeError,
    refresh: refreshNode,
  } = useNode(currentNodeId);

  const activePillar: NodePillar = currentNode?.pillar ?? selectedPillar;
  const activeRootNode = roots ? roots[activePillar] : null;
  const coreRootNode = roots?.core ?? null;

  useEffect(() => {
    if (currentNode && currentNode.pillar !== selectedPillar) {
      setSelectedPillar(currentNode.pillar);
    }
  }, [currentNode, selectedPillar]);

  const {
    children,
    loading: childrenLoading,
    error: childrenError,
    refresh: refreshChildren,
  } = useChildren(currentNodeId);

  const {
    ancestors,
    refresh: refreshAncestors,
  } = useAncestors(currentNodeId);

  const hasEntryChildren = useMemo(
    () => children.some((child) => child.nodeType === 'entry'),
    [children]
  );

  const renameSiblings = useMemo(
    () =>
      selectedNode
        ? children.filter((child) => child.id !== selectedNode.id)
        : children,
    [children, selectedNode]
  );

  const effectiveSortMode: SortMode =
    sortMode === 'rating' && (activePillar !== 'core' || !hasEntryChildren)
      ? 'alpha'
      : sortMode;

  const sortedChildren = useMemo(() => {
    if (children.length <= 1) return children;
    return [...children].sort((a, b) => {
      // Always keep folders ordered above entries
      if (a.nodeType !== b.nodeType) {
        return a.nodeType === 'folder' ? -1 : 1;
      }

      if (effectiveSortMode === 'rating' && a.nodeType === 'entry') {
        const aRated = a.rating !== null && a.rating !== undefined;
        const bRated = b.rating !== null && b.rating !== undefined;
        if (aRated !== bRated) {
          return bRated ? 1 : -1;
        }
        if (aRated && bRated && a.rating !== b.rating) {
          return (b.rating as number) - (a.rating as number);
        }
        return a.title.localeCompare(b.title, undefined, { sensitivity: 'base' });
      }

      if (effectiveSortMode === 'recent') {
        const aTime = Date.parse(a.updatedAt);
        const bTime = Date.parse(b.updatedAt);
        if (!Number.isNaN(aTime) && !Number.isNaN(bTime) && bTime !== aTime) {
          return bTime - aTime;
        }
        const isoCmp = b.updatedAt.localeCompare(a.updatedAt);
        if (isoCmp !== 0) return isoCmp;
        return a.title.localeCompare(b.title, undefined, { sensitivity: 'base' });
      }

      return a.title.localeCompare(b.title, undefined, { sensitivity: 'base' });
    });
  }, [children, effectiveSortMode]);

  // Recover to root automatically if active node no longer resolves (e.g. backup restore or deletion)
  useEffect(() => {
    const fallbackRoot = activeRootNode ?? coreRootNode;
    if (
      !rootsLoading &&
      !nodeLoading &&
      !nodeError &&
      fallbackRoot &&
      currentNodeId &&
      currentNode === null &&
      currentNodeId !== fallbackRoot.id
    ) {
      setCurrentNodeId(fallbackRoot.id);
    }
  }, [
    rootsLoading,
    nodeLoading,
    nodeError,
    activeRootNode,
    coreRootNode,
    currentNodeId,
    currentNode,
  ]);

  const handleRefresh = useCallback(() => {
    refreshRoots();
    refreshNode();
    refreshChildren();
    refreshAncestors();
    setRefreshKey((prev) => prev + 1);
  }, [refreshRoots, refreshNode, refreshChildren, refreshAncestors]);

  // Refresh data whenever returning to Explorer tab
  useFocusEffect(
    useCallback(() => {
      handleRefresh();
    }, [handleRefresh])
  );

  // Scoped Android hardware back button handling while Explorer is focused
  useFocusEffect(
    useCallback(() => {
      const subscription = BackHandler.addEventListener(
        'hardwareBackPress',
        () => {
          if (currentNode && currentNode.parentId) {
            setCurrentNodeId(currentNode.parentId);
            return true;
          }
          return false;
        }
      );
      return () => subscription.remove();
    }, [currentNode])
  );

  const showError = (err: unknown, fallback: string) => {
    const message = err instanceof Error ? err.message : fallback;
    setBanner({ type: 'error', message });
  };

  const handleSeedStarter = async () => {
    if (!activeRootNode || seeding) return;
    try {
      setSeeding(true);
      setBanner(null);
      await seedStarterTemplates(activePillar);
      hapticSuccess();
      handleRefresh();
      setBanner({ type: 'info', message: 'Starter categories loaded' });
    } catch (err) {
      showError(err, 'Failed to load starter categories');
    } finally {
      setSeeding(false);
    }
  };

  const handleSelectPillar = useCallback(
    (pillar: NodePillar) => {
      if (!roots) return;
      const targetRootId = roots[pillar].id;
      if (activePillar === pillar && currentNodeId === targetRootId) {
        return;
      }
      hapticSelection();
      setSelectedPillar(pillar);
      setCurrentNodeId(targetRootId);
    },
    [roots, activePillar, currentNodeId]
  );

  const handleNodePress = useCallback((node: ParsedNode) => {
    if (node.nodeType === 'folder') {
      setCurrentNodeId(node.id);
    } else {
      router.push(`/node/${node.id}` as any);
    }
  }, []);

  const handleNodeCreated = useCallback(
    (newNode: ParsedNode) => {
      handleRefresh();
      if (newNode.nodeType === 'entry') {
        router.push(`/node/${newNode.id}?edit=1` as any);
      }
    },
    [handleRefresh]
  );

  const handleNodeLongPress = useCallback((node: ParsedNode) => {
    hapticMedium();
    setSelectedNode(node);
    setActiveModal('actions');
  }, []);

  const handleCloseModals = () => {
    if (mutating) return;
    setActiveModal('none');
    setSelectedNode(null);
  };

  const handleStartRename = (node: ParsedNode) => {
    setSelectedNode(node);
    setActiveModal('rename');
  };

  const handleConfirmRename = async (
    newTitle: string,
    newDescription: string | null
  ) => {
    if (!selectedNode) return;
    const isFolder = selectedNode.nodeType === 'folder';
    try {
      setMutating(true);
      if (isFolder) {
        await updateNode(selectedNode.id, {
          title: newTitle,
          description: newDescription,
        });
      } else {
        await updateNode(selectedNode.id, { title: newTitle });
      }
      hapticSuccess();
      setActiveModal('none');
      setSelectedNode(null);
      handleRefresh();
      setBanner({
        type: 'info',
        message: isFolder
          ? `Updated "${newTitle}"`
          : `Renamed to "${newTitle}"`,
      });
    } catch (err) {
      setActiveModal('none');
      showError(
        err,
        isFolder ? 'Failed to update folder' : 'Failed to rename item'
      );
    } finally {
      setMutating(false);
    }
  };

  const handleStartMove = async (node: ParsedNode) => {
    try {
      setSelectedNode(node);
      const targets = await getMoveTargets(node.id);
      setMoveTargets(targets);
      setActiveModal('move');
    } catch (err) {
      setActiveModal('none');
      showError(err, 'Failed to load destination folders');
    }
  };

  const handleConfirmMove = async (targetParentId: string) => {
    if (!selectedNode) return;
    const movedTitle = selectedNode.title;
    try {
      setMutating(true);
      await moveNode(selectedNode.id, targetParentId);
      setActiveModal('none');
      setSelectedNode(null);
      handleRefresh();
      setBanner({ type: 'info', message: `Moved "${movedTitle}"` });
    } catch (err) {
      setActiveModal('none');
      showError(err, 'Failed to move item');
    } finally {
      setMutating(false);
    }
  };

  const handleStartDelete = async (node: ParsedNode) => {
    try {
      setSelectedNode(node);
      const count =
        node.nodeType === 'folder' ? await getDescendantCount(node.id) : 0;
      setDeleteChildCount(count);
      hapticWarning();
      setActiveModal('delete');
    } catch (err) {
      setActiveModal('none');
      showError(err, 'Failed to inspect item before delete');
    }
  };

  const handleConfirmDelete = async () => {
    if (!selectedNode) return;
    const deletedTitle = selectedNode.title;
    try {
      setMutating(true);
      await deleteNode(selectedNode.id);
      setActiveModal('none');
      setSelectedNode(null);
      handleRefresh();
      setBanner({ type: 'info', message: `Deleted "${deletedTitle}"` });
    } catch (err) {
      setActiveModal('none');
      showError(err, 'Failed to delete item');
    } finally {
      setMutating(false);
    }
  };

  const activeError = rootsError || nodeError || childrenError;
  const isInitialLoading =
    rootsLoading ||
    (nodeLoading && !currentNode) ||
    (childrenLoading && children.length === 0 && !currentNode);
  const fallbackTitle =
    activePillar === 'soul' ? 'Soul' : activePillar === 'gear' ? 'Gear' : 'Me';
  const emptyPillarCopy = PILLAR_EMPTY_COPY[activePillar];
  const fallbackRecoveryRoot = activeRootNode ?? coreRootNode;

  const deleteMessage = selectedNode
    ? selectedNode.nodeType === 'folder' && deleteChildCount > 0
      ? `Delete "${selectedNode.title}" and its ${deleteChildCount} nested ${
          deleteChildCount === 1 ? 'item' : 'items'
        }? This action cannot be undone.`
      : `Delete "${selectedNode.title}"? This action cannot be undone.`
    : '';

  return (
    <ScreenContainer>
      {/* Top Explorer Header */}
      <View style={styles.headerBar}>
        <View style={styles.headerLeft}>
          <View style={styles.titleRow}>
            <Text style={styles.headerTitle} numberOfLines={1}>
              {currentNode ? currentNode.title : fallbackTitle}
            </Text>
            {currentNode ? (
              <TierBadge depth={currentNode.depth} pillar={currentNode.pillar} />
            ) : null}
          </View>
          {currentNode?.description ? (
            <Text style={styles.headerDescription} numberOfLines={1}>
              {currentNode.description}
            </Text>
          ) : null}
        </View>

        <View style={styles.headerRight}>
          {currentNode?.parentId ? (
            <Pressable
              hitSlop={8}
              onPress={() => setCurrentNodeId(currentNode.parentId)}
              style={({ pressed }) => [
                styles.iconButton,
                pressed && styles.iconButtonPressed,
              ]}
              accessibilityLabel="Navigate up one level"
              accessibilityRole="button">
              <Ionicons
                name="arrow-back"
                size={19}
                color={Colors.text.primary}
              />
            </Pressable>
          ) : null}

          <Pressable
            hitSlop={8}
            onPress={() => {
              hapticLight();
              setViewMode((prev) => (prev === 'list' ? 'grid' : 'list'));
            }}
            style={({ pressed }) => [
              styles.iconButton,
              pressed && styles.iconButtonPressed,
            ]}
            accessibilityLabel={
              viewMode === 'list' ? 'Switch to grid view' : 'Switch to list view'
            }
            accessibilityRole="button">
            <Ionicons
              name={viewMode === 'list' ? 'grid-outline' : 'list-outline'}
              size={19}
              color={Colors.text.primary}
            />
          </Pressable>
        </View>
      </View>

      {/* Hairline 3-Pillar Obsidian Switcher */}
      {roots ? (
        <View style={styles.pillarBar}>
          <View style={styles.pillarSwitcher}>
            {PILLAR_OPTIONS.map((option) => {
              const isActive = activePillar === option.key;
              return (
                <Pressable
                  key={option.key}
                  onPress={() => handleSelectPillar(option.key)}
                  style={[
                    styles.pillarSegment,
                    isActive && styles.pillarSegmentActive,
                  ]}
                  accessibilityRole="button"
                  accessibilityState={{ selected: isActive }}
                  accessibilityLabel={`Switch to ${option.label} pillar`}>
                  <View
                    style={[
                      styles.pillarDot,
                      {
                        backgroundColor: option.accent,
                        opacity: isActive ? 1 : 0.45,
                      },
                    ]}
                  />
                  <Text
                    style={[
                      styles.pillarText,
                      isActive && styles.pillarTextActive,
                    ]}>
                    {option.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      ) : null}

      {/* Breadcrumb Bar (hidden at root depth 0) */}
      {currentNode && currentNode.depth > 0 ? (
        <Breadcrumb
          ancestors={ancestors}
          current={currentNode.title}
          onPress={(id) => setCurrentNodeId(id)}
        />
      ) : null}

      {/* Sort Controls (hidden when folder has <= 1 child; Top Rated shown only for Core entries) */}
      {children.length > 1 ? (
        <View style={styles.sortBar}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.sortBarContent}>
            {SORT_OPTIONS.filter(
              (option) =>
                option.key !== 'rating' ||
                (activePillar === 'core' && hasEntryChildren)
            ).map((option) => {
              const active = effectiveSortMode === option.key;
              return (
                <Pressable
                  key={option.key}
                  onPress={() => {
                    hapticLight();
                    setSortMode(option.key);
                  }}
                  style={({ pressed }) => [
                    styles.sortPill,
                    active && styles.sortPillActive,
                    pressed && styles.sortPillPressed,
                  ]}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  accessibilityLabel={`Sort items by ${option.label}`}>
                  <Ionicons
                    name={option.icon}
                    size={12}
                    color={active ? Colors.tier.core : Colors.text.secondary}
                  />
                  <Text
                    style={[
                      styles.sortPillText,
                      active && styles.sortPillTextActive,
                    ]}>
                    {option.label}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>
      ) : null}

      {/* Inline Feedback / Error Banner */}
      {banner || activeError ? (
        <View
          style={[
            styles.banner,
            banner?.type === 'error' || activeError
              ? styles.bannerError
              : styles.bannerInfo,
          ]}>
          <Ionicons
            name={
              banner?.type === 'error' || activeError
                ? 'alert-circle-outline'
                : 'checkmark-circle-outline'
            }
            size={16}
            color={
              banner?.type === 'error' || activeError
                ? Colors.semantic.danger
                : Colors.tier.core
            }
          />
          <Text
            style={[
              styles.bannerText,
              (banner?.type === 'error' || Boolean(activeError)) &&
                styles.bannerTextError,
            ]}
            numberOfLines={2}>
            {banner?.message ?? activeError?.message}
          </Text>
          {banner ? (
            <Pressable hitSlop={8} onPress={() => setBanner(null)}>
              <Ionicons name="close" size={14} color={Colors.text.muted} />
            </Pressable>
          ) : null}
        </View>
      ) : null}

      {/* Node List / Grid */}
      {isInitialLoading ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={Colors.tier.core} />
        </View>
      ) : !currentNode && !nodeLoading && fallbackRecoveryRoot ? (
        <View style={styles.emptyContainer}>
          <EmptyState
            icon="planet-outline"
            title="Folder Unavailable"
            subtitle="This location could not be found. It may have been deleted."
            actionLabel={`Return to ${fallbackRecoveryRoot.title}`}
            onAction={() => setCurrentNodeId(fallbackRecoveryRoot.id)}
          />
        </View>
      ) : (
        <FlatList
          key={viewMode}
          data={sortedChildren}
          keyExtractor={(item) => item.id}
          numColumns={viewMode === 'grid' ? 2 : 1}
          columnWrapperStyle={
            viewMode === 'grid' ? styles.gridColumnWrapper : undefined
          }
          contentContainerStyle={
            children.length === 0 ? styles.emptyContainer : styles.listContent
          }
          showsVerticalScrollIndicator={false}
          renderItem={({ item }) => (
            <ExplorerNodeItem
              node={item}
              refreshKey={refreshKey}
              viewMode={viewMode}
              onPress={handleNodePress}
              onLongPress={handleNodeLongPress}
            />
          )}
          ListEmptyComponent={
            childrenLoading ? (
              <View style={styles.loadingContainer}>
                <ActivityIndicator size="small" color={Colors.tier.core} />
              </View>
            ) : currentNode && currentNode.depth === 0 ? (
              <EmptyState
                icon={emptyPillarCopy.icon}
                title={emptyPillarCopy.title}
                subtitle={emptyPillarCopy.subtitle}
                actionLabel={
                  seeding ? 'Loading Starter Categories...' : 'Load Starter Categories'
                }
                onAction={handleSeedStarter}
              />
            ) : (
              <EmptyState
                icon="folder-open-outline"
                title="Empty Folder"
                subtitle="Tap the + button below to add a sub-folder or entry."
              />
            )
          }
        />
      )}

      {/* Floating Add Button */}
      {currentNode ? (
        <AddNodeFAB
          parentId={currentNode.id}
          parentDepth={currentNode.depth}
          pillar={activePillar}
          existingSiblings={children}
          onCreated={handleNodeCreated}
          onSelectExisting={handleNodePress}
        />
      ) : null}

      {/* Long-Press Actions Menu */}
      <NodeActionsModal
        visible={activeModal === 'actions'}
        node={selectedNode}
        onRename={handleStartRename}
        onMove={handleStartMove}
        onDelete={handleStartDelete}
        onClose={handleCloseModals}
      />

      {/* Rename / Edit Folder Modal */}
      <RenameNodeModal
        visible={activeModal === 'rename'}
        nodeType={selectedNode?.nodeType}
        initialTitle={selectedNode?.title ?? ''}
        initialDescription={selectedNode?.description ?? null}
        existingSiblings={renameSiblings}
        submitting={mutating}
        onSave={handleConfirmRename}
        onCancel={handleCloseModals}
      />

      {/* Move Destination Modal */}
      <MoveNodeModal
        visible={activeModal === 'move'}
        nodeTitle={selectedNode?.title ?? ''}
        folders={moveTargets}
        currentParentId={selectedNode?.parentId ?? ''}
        onSelect={handleConfirmMove}
        onCancel={handleCloseModals}
      />

      {/* Delete Confirmation Dialog */}
      <ConfirmDialog
        visible={activeModal === 'delete'}
        title="Delete Item"
        message={deleteMessage}
        confirmLabel="Delete"
        destructive
        onConfirm={handleConfirmDelete}
        onCancel={handleCloseModals}
      />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  headerBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm + 4,
    backgroundColor: Colors.bg.void,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Colors.border.subtle,
    gap: Spacing.sm,
  },
  headerLeft: {
    flex: 1,
    gap: 4,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    flexWrap: 'wrap',
  },
  headerTitle: {
    fontSize: FontSize.xl,
    fontWeight: FontWeight.bold,
    color: Colors.text.primary,
    flexShrink: 1,
  },
  headerDescription: {
    fontSize: FontSize.xs,
    color: Colors.text.secondary,
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
  },
  iconButton: {
    width: 36,
    height: 36,
    borderRadius: Radius.sm,
    backgroundColor: Colors.bg.surface,
    borderWidth: 1,
    borderColor: Colors.border.subtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconButtonPressed: {
    borderColor: Colors.border.active,
    backgroundColor: Colors.bg.elevated,
  },
  pillarBar: {
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs + 3,
    backgroundColor: Colors.bg.void,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Colors.border.subtle,
    alignItems: 'flex-start',
  },
  pillarSwitcher: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: OBSIDIAN_SWITCHER_BG,
    borderWidth: 1,
    borderColor: OBSIDIAN_SWITCHER_BORDER,
    borderRadius: Radius.full,
    padding: 2,
    gap: 2,
  },
  pillarSegment: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 13,
    paddingVertical: 5,
    borderRadius: Radius.full,
  },
  pillarSegmentActive: {
    backgroundColor: 'rgba(255, 255, 255, 0.09)',
  },
  pillarDot: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
  },
  pillarText: {
    fontSize: FontSize.xs,
    fontWeight: FontWeight.medium,
    color: Colors.text.secondary,
    letterSpacing: 0.25,
  },
  pillarTextActive: {
    color: Colors.text.primary,
    fontWeight: FontWeight.bold,
  },
  sortBar: {
    flexGrow: 0,
    backgroundColor: Colors.bg.void,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Colors.border.subtle,
    paddingVertical: Spacing.xs + 2,
  },
  sortBarContent: {
    paddingHorizontal: Spacing.md,
    gap: Spacing.xs + 2,
    alignItems: 'center',
  },
  sortPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: Spacing.sm + 4,
    paddingVertical: Spacing.xs + 1,
    borderRadius: Radius.full,
    backgroundColor: Colors.bg.surface,
    borderWidth: 1,
    borderColor: Colors.border.subtle,
  },
  sortPillActive: {
    borderColor: Colors.border.active,
    backgroundColor: 'rgba(245, 166, 35, 0.12)',
  },
  sortPillPressed: {
    opacity: 0.85,
  },
  sortPillText: {
    fontFamily: FontFamily.mono,
    fontSize: FontSize.xs,
    fontWeight: FontWeight.medium,
    color: Colors.text.secondary,
  },
  sortPillTextActive: {
    color: Colors.tier.core,
    fontWeight: FontWeight.bold,
  },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    marginHorizontal: Spacing.md,
    marginTop: Spacing.sm,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderRadius: Radius.md,
    borderWidth: 1,
    backgroundColor: Colors.bg.surface,
  },
  bannerInfo: {
    borderColor: Colors.border.active,
  },
  bannerError: {
    borderColor: Colors.semantic.danger,
    backgroundColor: 'rgba(244, 63, 94, 0.08)',
  },
  bannerText: {
    flex: 1,
    fontFamily: FontFamily.mono,
    fontSize: FontSize.xs,
    color: Colors.tier.core,
  },
  bannerTextError: {
    color: Colors.semantic.danger,
  },
  loadingContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: Spacing.xxl,
  },
  emptyContainer: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingBottom: Spacing.xxl,
  },
  listContent: {
    paddingHorizontal: Spacing.md,
    paddingTop: Spacing.md,
    paddingBottom: 112,
  },
  gridColumnWrapper: {
    justifyContent: 'space-between',
  },
});
