import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  BackHandler,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { router, useFocusEffect, useIsFocused } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import WebView, { type WebViewMessageEvent } from 'react-native-webview';
import { useAllNodes } from '@/hooks';
import {
  getGearSpecPreview,
  getPillarDisplayName,
  getSoulKind,
} from '@/constants/pillars';
import { STATUS_PRESETS, type StatusConfig } from '@/constants/statuses';
import type { NodePillar, ParsedNode } from '@/types';
import {
  Colors,
  FontFamily,
  FontSize,
  FontWeight,
  Radius,
  Spacing,
} from '@/theme/tokens';
import {
  buildCosmosGraphData,
  type CosmosNode,
} from '@/utils/cosmosLayout';
import { hapticLight, hapticSelection } from '@/utils/haptics';
import { ScreenContainer } from '@/components/layout/ScreenContainer';
import { EmptyState } from '@/components/common/EmptyState';
import {
  buildCosmosHtml,
  type CosmosEngineNode,
  type CosmosSpotlightFilter,
  type CosmosStage,
} from './cosmosEngineHtml';
import { CosmosInspectorCard } from './CosmosInspectorCard';

interface CosmosWebViewHandle {
  postMessage: (data: string) => void;
}

interface BreadcrumbScrollHandle {
  scrollToEnd: (options?: { animated?: boolean }) => void;
}

type OutgoingWebViewCommand =
  | {
      type: 'SET_DATA';
      nodes: CosmosEngineNode[];
    }
  | { type: 'SET_FILTER'; filter: CosmosSpotlightFilter }
  | { type: 'ZOOM_IN' }
  | { type: 'ZOOM_OUT' }
  | { type: 'RESET_CAMERA' }
  | { type: 'CLEAR_SELECTION' }
  | {
      type: 'NAVIGATE_TO_LEVEL';
      parentId: string | null;
      stage?: 'me' | 'triad';
    }
  | { type: 'SET_ACTIVE'; active: boolean };

interface IncomingWebViewMessage {
  type?: string;
  nodeId?: string;
  stage?: CosmosStage;
  activeParentId?: string | null;
  activePillar?: NodePillar | null;
  zoomedIn?: boolean;
}

const SPOTLIGHT_OPTIONS: { key: CosmosSpotlightFilter; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'active', label: 'Active' },
  { key: 'top', label: 'Top' },
];

const OBSIDIAN_HUD_BG = 'rgba(8, 10, 18, 0.78)';
const OBSIDIAN_HUD_BORDER = 'rgba(255, 255, 255, 0.08)';

function formatStarInspectSubtitle(node: ParsedNode): string {
  const pillar: NodePillar = node.pillar ?? 'core';

  if (pillar === 'soul') {
    const kind = getSoulKind(node.metadata);
    if (kind) return kind;
    const firstTag = node.tags[0]?.trim();
    if (firstTag) return `#${firstTag}`;
    return 'Soul';
  }

  if (pillar === 'gear') {
    const specPreview = getGearSpecPreview(node.metadata, 2);
    if (specPreview) return specPreview;
    const firstTag = node.tags[0]?.trim();
    if (firstTag) return `#${firstTag}`;
    return 'Gear';
  }

  const parts: string[] = [];

  if (node.status) {
    const preset = Object.prototype.hasOwnProperty.call(
      STATUS_PRESETS,
      node.status
    )
      ? (STATUS_PRESETS as Record<string, StatusConfig>)[node.status]
      : undefined;
    parts.push(preset ? preset.label : node.status);
  }

  if (typeof node.rating === 'number' && Number.isFinite(node.rating)) {
    parts.push(`${node.rating}/10`);
  }

  const meta = node.metadata;
  if (meta && typeof meta === 'object') {
    const progressKeys = new Set([
      'progress',
      'episodes',
      'episode',
      'chapters',
      'chapter',
      'volumes',
      'volume',
      'watched',
      'read',
    ]);
    for (const [k, v] of Object.entries(meta)) {
      if (v === null || v === undefined) continue;
      const raw = String(v).trim();
      if (!raw) continue;
      if (progressKeys.has(k.toLowerCase()) || /^\d+\s*\/\s*\d+$/.test(raw)) {
        parts.push(raw);
        break;
      }
    }
  }

  return parts.length > 0 ? parts.join(' · ') : 'Entry';
}

export default function CosmosScreen() {
  const { nodes, loading, error, refresh } = useAllNodes();
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [cosmosStage, setCosmosStage] = useState<CosmosStage>('me');
  const [activeParentId, setActiveParentId] = useState<string | null>(null);
  const [reportedPillar, setReportedPillar] = useState<NodePillar | null>(null);
  const [spotlightFilter, setSpotlightFilter] =
    useState<CosmosSpotlightFilter>('all');
  const [isSkyZoomedIn, setIsSkyZoomedIn] = useState<boolean>(false);

  const isFocused = useIsFocused();
  const webViewRef = useRef<CosmosWebViewHandle | null>(null);
  const webViewReadyRef = useRef<boolean>(false);
  const isFocusedRef = useRef<boolean>(isFocused);
  const scrollRef = useRef<BreadcrumbScrollHandle | null>(null);

  const htmlSource = useMemo(() => ({ html: buildCosmosHtml() }), []);

  const graph = useMemo(() => buildCosmosGraphData(nodes), [nodes]);

  const nodeMap = useMemo(() => {
    const map = new Map<string, ParsedNode>();
    for (const n of nodes) {
      map.set(n.id, n);
    }
    return map;
  }, [nodes]);

  const rootNode = useMemo(
    () =>
      nodes.find(
        (n) => n.pillar === 'core' && n.parentId === null && n.depth === 0
      ) ?? null,
    [nodes]
  );

  const activeParentNode = useMemo(
    () => (activeParentId ? (nodeMap.get(activeParentId) ?? null) : null),
    [activeParentId, nodeMap]
  );

  const activePillar: NodePillar | null =
    activeParentNode?.pillar ?? reportedPillar;

  const breadcrumbs = useMemo(() => {
    if (cosmosStage === 'me' || cosmosStage === 'triad' || !activeParentId) {
      return [] as ParsedNode[];
    }
    const chain: ParsedNode[] = [];
    const visited = new Set<string>();
    let currentId: string | null = activeParentId;
    while (currentId && !visited.has(currentId)) {
      visited.add(currentId);
      const found = nodeMap.get(currentId);
      if (!found) break;
      chain.push(found);
      currentId = found.parentId;
    }
    chain.reverse();
    return chain;
  }, [cosmosStage, activeParentId, nodeMap]);

  const currentLevelChildren = useMemo(() => {
    if (cosmosStage === 'me') {
      return rootNode ? [rootNode] : [];
    }
    if (cosmosStage === 'triad' || !activeParentId) {
      return [];
    }
    return nodes.filter((n) => n.parentId === activeParentId);
  }, [cosmosStage, activeParentId, nodes, rootNode]);

  const hasEntriesInLevel = useMemo(
    () => currentLevelChildren.some((child) => child.nodeType === 'entry'),
    [currentLevelChildren]
  );

  const levelCountLabel = useMemo(() => {
    if (cosmosStage === 'me') {
      return '';
    }
    if (cosmosStage === 'triad') {
      return '3 pillars';
    }
    const count = currentLevelChildren.length;
    if (cosmosStage === 'galaxies') {
      return `${count} ${count === 1 ? 'galaxy' : 'galaxies'}`;
    }
    if (cosmosStage === 'system') {
      const hasSubfolders = currentLevelChildren.some(
        (child) => child.nodeType === 'folder'
      );
      if (activePillar === 'soul' || activePillar === 'gear') {
        const noun = hasSubfolders
          ? count === 1
            ? 'cluster'
            : 'clusters'
          : count === 1
            ? 'item'
            : 'items';
        return `${count} ${noun}`;
      }
      const noun = hasSubfolders
        ? count === 1
          ? 'system'
          : 'systems'
        : count === 1
          ? 'item'
          : 'items';
      return `${count} ${noun}`;
    }
    return `${count} ${count === 1 ? 'item' : 'items'}`;
  }, [cosmosStage, currentLevelChildren, activePillar]);

  const latestEngineNodesRef = useRef<CosmosEngineNode[]>(graph.engineNodes);
  const selectedNodeIdRef = useRef<string | null>(selectedNodeId);
  const cosmosStageRef = useRef<CosmosStage>(cosmosStage);
  const activeParentIdRef = useRef<string | null>(activeParentId);
  const breadcrumbsRef = useRef<ParsedNode[]>(breadcrumbs);
  const spotlightFilterRef = useRef<CosmosSpotlightFilter>(spotlightFilter);

  useEffect(() => {
    latestEngineNodesRef.current = graph.engineNodes;
  }, [graph.engineNodes]);

  useEffect(() => {
    selectedNodeIdRef.current = selectedNodeId;
  }, [selectedNodeId]);

  useEffect(() => {
    cosmosStageRef.current = cosmosStage;
  }, [cosmosStage]);

  useEffect(() => {
    activeParentIdRef.current = activeParentId;
  }, [activeParentId]);

  useEffect(() => {
    breadcrumbsRef.current = breadcrumbs;
  }, [breadcrumbs]);

  useEffect(() => {
    spotlightFilterRef.current = spotlightFilter;
  }, [spotlightFilter]);

  const postCommand = useCallback((command: OutgoingWebViewCommand) => {
    try {
      webViewRef.current?.postMessage(JSON.stringify(command));
    } catch {
      // WebView may not be mounted yet
    }
  }, []);

  useEffect(() => {
    isFocusedRef.current = isFocused;
    if (webViewReadyRef.current) {
      postCommand({ type: 'SET_ACTIVE', active: isFocused });
    }
  }, [isFocused, postCommand]);

  // Push fresh SQLite nodes whenever WebView becomes ready or nodes update
  useEffect(() => {
    if (webViewReadyRef.current) {
      postCommand({
        type: 'SET_DATA',
        nodes: graph.engineNodes,
      });
    }
  }, [graph.engineNodes, postCommand]);

  // Recover gracefully if active folder was deleted while away in Explorer/Detail
  useEffect(() => {
    if (
      !loading &&
      cosmosStage !== 'me' &&
      cosmosStage !== 'triad' &&
      activeParentId
    ) {
      const stillExists = nodeMap.has(activeParentId);
      if (!stillExists) {
        setCosmosStage('triad');
        setActiveParentId(null);
        setReportedPillar(null);
        setSelectedNodeId(null);
        setSpotlightFilter('all');
        setIsSkyZoomedIn(false);
        if (webViewReadyRef.current) {
          postCommand({
            type: 'NAVIGATE_TO_LEVEL',
            parentId: null,
            stage: 'triad',
          });
        }
      }
    }
  }, [loading, cosmosStage, activeParentId, nodeMap, postCommand]);

  const selectedItem = useMemo(() => {
    if (!selectedNodeId) return null;
    const match = graph.items.find((item) => item.node.id === selectedNodeId);
    if (!match || match.node.nodeType !== 'entry') return null;
    return match;
  }, [graph.items, selectedNodeId]);

  useEffect(() => {
    if (selectedNodeId && !loading && !selectedItem) {
      setSelectedNodeId(null);
    }
  }, [selectedNodeId, loading, selectedItem]);

  const handleWarpToLevel = useCallback(
    (parentId: string | null, stage?: 'me' | 'triad') => {
      hapticLight();
      setSelectedNodeId(null);
      setSpotlightFilter('all');
      setIsSkyZoomedIn(false);
      postCommand({ type: 'NAVIGATE_TO_LEVEL', parentId, stage });
    },
    [postCommand]
  );

  const handleStepBack = useCallback(() => {
    const stage = cosmosStageRef.current;
    if (stage === 'me') return;
    if (stage === 'triad') {
      handleWarpToLevel(null, 'me');
      return;
    }
    const crumbs = breadcrumbsRef.current;
    if (crumbs.length <= 1) {
      handleWarpToLevel(null, 'triad');
      return;
    }
    const targetParentId = crumbs[crumbs.length - 2]?.id ?? null;
    handleWarpToLevel(targetParentId);
  }, [handleWarpToLevel]);

  // Refresh data, resume WebGL loop, reset camera on active level, and handle Android Back
  useFocusEffect(
    useCallback(() => {
      isFocusedRef.current = true;
      refresh();
      setSelectedNodeId(null);
      setIsSkyZoomedIn(false);
      if (webViewReadyRef.current) {
        postCommand({ type: 'SET_ACTIVE', active: true });
        postCommand({ type: 'RESET_CAMERA' });
      }

      const backSubscription = BackHandler.addEventListener(
        'hardwareBackPress',
        () => {
          if (selectedNodeIdRef.current !== null) {
            hapticLight();
            setSelectedNodeId(null);
            postCommand({ type: 'CLEAR_SELECTION' });
            return true;
          }
          if (cosmosStageRef.current !== 'me') {
            handleStepBack();
            return true;
          }
          return false;
        }
      );

      return () => {
        isFocusedRef.current = false;
        backSubscription.remove();
        if (webViewReadyRef.current) {
          postCommand({ type: 'SET_ACTIVE', active: false });
        }
      };
    }, [refresh, postCommand, handleStepBack])
  );

  const handleWebViewMessage = useCallback(
    (event: WebViewMessageEvent) => {
      try {
        const parsed = JSON.parse(
          event.nativeEvent.data
        ) as IncomingWebViewMessage;
        if (!parsed || !parsed.type) return;

        if (parsed.type === 'READY') {
          webViewReadyRef.current = true;
          postCommand({
            type: 'SET_DATA',
            nodes: latestEngineNodesRef.current,
          });
          if (cosmosStageRef.current === 'triad') {
            postCommand({
              type: 'NAVIGATE_TO_LEVEL',
              parentId: null,
              stage: 'triad',
            });
          } else if (
            cosmosStageRef.current !== 'me' &&
            activeParentIdRef.current !== null
          ) {
            postCommand({
              type: 'NAVIGATE_TO_LEVEL',
              parentId: activeParentIdRef.current,
            });
          }
          if (
            cosmosStageRef.current === 'cluster' &&
            spotlightFilterRef.current !== 'all'
          ) {
            postCommand({
              type: 'SET_FILTER',
              filter: spotlightFilterRef.current,
            });
          }
          postCommand({
            type: 'SET_ACTIVE',
            active: isFocusedRef.current,
          });
        } else if (parsed.type === 'LEVEL_CHANGED' && parsed.stage) {
          const nextStage = parsed.stage;
          const nextParentId = parsed.activeParentId ?? null;
          const nextPillar =
            parsed.activePillar === 'core' ||
            parsed.activePillar === 'soul' ||
            parsed.activePillar === 'gear'
              ? parsed.activePillar
              : null;
          const changed =
            cosmosStageRef.current !== nextStage ||
            activeParentIdRef.current !== nextParentId;
          if (changed) {
            hapticLight();
            setSpotlightFilter('all');
            setIsSkyZoomedIn(false);
            setSelectedNodeId(null);
          }
          setCosmosStage(nextStage);
          setActiveParentId(nextParentId);
          setReportedPillar(nextPillar);
        } else if (
          (parsed.type === 'SELECT_STAR' || parsed.type === 'SELECT_ENTRY') &&
          parsed.nodeId
        ) {
          hapticLight();
          setSelectedNodeId(parsed.nodeId);
        } else if (parsed.type === 'CLEAR_SELECTION') {
          setSelectedNodeId(null);
        } else if (parsed.type === 'ZOOM_STATE') {
          setIsSkyZoomedIn(Boolean(parsed.zoomedIn));
        }
      } catch {
        // Ignore malformed messages
      }
    },
    [postCommand]
  );

  const handleSelectFilter = useCallback(
    (filter: CosmosSpotlightFilter) => {
      if (filter === spotlightFilterRef.current) return;
      hapticSelection();
      setSpotlightFilter(filter);
      postCommand({ type: 'SET_FILTER', filter });
    },
    [postCommand]
  );

  const handleZoomIn = useCallback(() => {
    hapticLight();
    postCommand({ type: 'ZOOM_IN' });
  }, [postCommand]);

  const handleZoomOut = useCallback(() => {
    hapticLight();
    postCommand({ type: 'ZOOM_OUT' });
  }, [postCommand]);

  const handleRecenter = useCallback(() => {
    hapticLight();
    setSelectedNodeId(null);
    setIsSkyZoomedIn(false);
    postCommand({ type: 'RESET_CAMERA' });
  }, [postCommand]);

  const handleCloseInspector = useCallback(() => {
    setSelectedNodeId(null);
    postCommand({ type: 'CLEAR_SELECTION' });
  }, [postCommand]);

  const handleOpenSelected = useCallback((item: CosmosNode) => {
    if (item.node.nodeType === 'entry') {
      hapticLight();
      router.push(`/node/${item.node.id}` as any);
    }
  }, []);

  const handleOpenActiveFolderInExplorer = useCallback(() => {
    if (!activeParentId) return;
    hapticLight();
    router.navigate({
      pathname: '/(tabs)/explorer',
      params: {
        pillar: activePillar ?? 'core',
        folderId: activeParentId,
      },
    } as any);
  }, [activeParentId, activePillar]);

  const isEmptyFolderView =
    !loading &&
    !error &&
    cosmosStage !== 'me' &&
    cosmosStage !== 'triad' &&
    activeParentId !== null &&
    currentLevelChildren.length === 0;

  const emptyOverlayTitle = useMemo(() => {
    if (!activeParentNode) return 'No items here yet';
    if (activeParentNode.depth === 0) {
      return `${getPillarDisplayName(activeParentNode.pillar)} is empty`;
    }
    return `${activeParentNode.title} is empty`;
  }, [activeParentNode]);

  const emptyOverlayIcon: keyof typeof Ionicons.glyphMap = useMemo(() => {
    if (!activeParentNode || activeParentNode.depth > 0) {
      return 'folder-open-outline';
    }
    if (activeParentNode.pillar === 'soul') return 'sparkles-outline';
    if (activeParentNode.pillar === 'gear') return 'cube-outline';
    return 'planet-outline';
  }, [activeParentNode]);

  const emptyOverlayAccent =
    activePillar ? Colors.pillar[activePillar] : Colors.tier.core;

  const showSpotlightFilter =
    cosmosStage === 'cluster' &&
    activePillar === 'core' &&
    hasEntriesInLevel &&
    !loading &&
    !error;

  const showObservatoryHint =
    cosmosStage === 'cluster' &&
    !loading &&
    !error &&
    !isEmptyFolderView &&
    !selectedItem &&
    !isSkyZoomedIn;

  return (
    <ScreenContainer>
      <View style={styles.container}>
        {loading && nodes.length === 0 ? (
          <View style={styles.centerState}>
            <ActivityIndicator size="large" color={Colors.tier.core} />
          </View>
        ) : error && nodes.length === 0 ? (
          <View style={styles.centerState}>
            <EmptyState
              icon="alert-circle-outline"
              title="Could Not Load Cosmos"
              subtitle={error.message}
              actionLabel="Retry"
              onAction={refresh}
            />
          </View>
        ) : (
          <WebView
            {...({ ref: webViewRef } as object)}
            source={htmlSource}
            originWhitelist={['*']}
            javaScriptEnabled
            domStorageEnabled
            scrollEnabled={false}
            bounces={false}
            overScrollMode="never"
            androidLayerType="hardware"
            setBuiltInZoomControls={false}
            setDisplayZoomControls={false}
            showsHorizontalScrollIndicator={false}
            showsVerticalScrollIndicator={false}
            onLoadStart={() => {
              webViewReadyRef.current = false;
            }}
            onMessage={handleWebViewMessage}
            containerStyle={styles.webView}
            style={styles.webView}
          />
        )}

        {/* Top Floating HUD */}
        <View pointerEvents="box-none" style={styles.topHudStack}>
          <View pointerEvents="box-none" style={styles.topHud}>
            {cosmosStage === 'me' ? (
              <View style={styles.hudPill}>
                <Text style={styles.hudTitle}>Me</Text>
              </View>
            ) : cosmosStage === 'triad' ? (
              <>
                <View pointerEvents="box-none" style={styles.topLeftGroup}>
                  <Pressable
                    style={({ pressed }) => [
                      styles.iconPillButton,
                      pressed && styles.controlPressed,
                    ]}
                    onPress={handleStepBack}
                    accessibilityLabel="Merge back into Me"
                    accessibilityRole="button">
                    <Ionicons
                      name="arrow-back"
                      size={16}
                      color={Colors.text.primary}
                    />
                  </Pressable>

                  <View style={styles.breadcrumbPill}>
                    <View style={styles.breadcrumbScrollContent}>
                      <View style={styles.breadcrumbSegment}>
                        <Pressable
                          onPress={() => handleWarpToLevel(null, 'me')}
                          hitSlop={6}
                          accessibilityRole="button"
                          accessibilityLabel="Return to Me">
                          <Text
                            numberOfLines={1}
                            style={[
                              styles.breadcrumbText,
                              styles.breadcrumbTextAncestor,
                            ]}>
                            Me
                          </Text>
                        </Pressable>
                        <Ionicons
                          name="chevron-forward"
                          size={12}
                          color={Colors.text.muted}
                          style={styles.breadcrumbChevron}
                        />
                        <Text
                          numberOfLines={1}
                          style={[
                            styles.breadcrumbText,
                            styles.breadcrumbTextActive,
                          ]}>
                          Pillars
                        </Text>
                      </View>
                    </View>
                  </View>
                </View>

                <View pointerEvents="box-none" style={styles.topRightGroup}>
                  <View style={styles.hudPill}>
                    <Text style={styles.hudCount}>{levelCountLabel}</Text>
                  </View>
                </View>
              </>
            ) : (
              <>
                <View pointerEvents="box-none" style={styles.topLeftGroup}>
                  <Pressable
                    style={({ pressed }) => [
                      styles.iconPillButton,
                      pressed && styles.controlPressed,
                    ]}
                    onPress={handleStepBack}
                    accessibilityLabel="Back one cosmic level"
                    accessibilityRole="button">
                    <Ionicons
                      name="arrow-back"
                      size={16}
                      color={Colors.text.primary}
                    />
                  </Pressable>

                  <View style={styles.breadcrumbPill}>
                    <ScrollView
                      {...({ ref: scrollRef } as object)}
                      horizontal
                      showsHorizontalScrollIndicator={false}
                      onContentSizeChange={() =>
                        scrollRef.current?.scrollToEnd({ animated: false })
                      }
                      contentContainerStyle={styles.breadcrumbScrollContent}>
                      {breadcrumbs.map((crumb, index) => {
                        const isCurrent = index === breadcrumbs.length - 1;
                        const crumbLabel =
                          crumb.depth === 0
                            ? getPillarDisplayName(crumb.pillar)
                            : crumb.title;
                        return (
                          <View key={crumb.id} style={styles.breadcrumbSegment}>
                            {index > 0 ? (
                              <Ionicons
                                name="chevron-forward"
                                size={12}
                                color={Colors.text.muted}
                                style={styles.breadcrumbChevron}
                              />
                            ) : null}
                            <Pressable
                              disabled={isCurrent}
                              onPress={() => handleWarpToLevel(crumb.id)}
                              hitSlop={6}
                              accessibilityRole="button"
                              accessibilityLabel={`Jump to ${crumbLabel}`}>
                              <Text
                                numberOfLines={1}
                                style={[
                                  styles.breadcrumbText,
                                  isCurrent
                                    ? styles.breadcrumbTextActive
                                    : styles.breadcrumbTextAncestor,
                                ]}>
                                {crumbLabel}
                              </Text>
                            </Pressable>
                          </View>
                        );
                      })}
                    </ScrollView>
                  </View>
                </View>

                <View pointerEvents="box-none" style={styles.topRightGroup}>
                  <View style={styles.hudPill}>
                    <Text style={styles.hudCount}>{levelCountLabel}</Text>
                  </View>

                  {activeParentId ? (
                    <Pressable
                      style={({ pressed }) => [
                        styles.iconPillButton,
                        pressed && styles.controlPressed,
                      ]}
                      onPress={handleOpenActiveFolderInExplorer}
                      accessibilityLabel="Open folder in Explorer"
                      accessibilityRole="button">
                      <Ionicons
                        name="folder-open-outline"
                        size={16}
                        color={Colors.text.primary}
                      />
                    </Pressable>
                  ) : null}
                </View>
              </>
            )}
          </View>

          {showSpotlightFilter ? (
            <View style={styles.spotlightBar}>
              {SPOTLIGHT_OPTIONS.map((option) => {
                const isActive = spotlightFilter === option.key;
                return (
                  <Pressable
                    key={option.key}
                    onPress={() => handleSelectFilter(option.key)}
                    style={[
                      styles.spotlightSegment,
                      isActive && styles.spotlightSegmentActive,
                    ]}
                    accessibilityRole="button"
                    accessibilityState={{ selected: isActive }}
                    accessibilityLabel={`Spotlight ${option.label}`}>
                    <Text
                      style={[
                        styles.spotlightText,
                        isActive && styles.spotlightTextActive,
                      ]}>
                      {option.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          ) : null}
        </View>

        {/* Quiet Centered Empty Pillar / Folder Overlay */}
        {isEmptyFolderView ? (
          <View pointerEvents="box-none" style={styles.emptyOverlayWrap}>
            <View style={styles.emptyOverlayCard}>
              <View
                style={[
                  styles.emptyOverlayRing,
                  { borderColor: emptyOverlayAccent },
                ]}>
                <Ionicons
                  name={emptyOverlayIcon}
                  size={22}
                  color={emptyOverlayAccent}
                />
              </View>
              <Text style={styles.emptyOverlayTitle} numberOfLines={1}>
                {emptyOverlayTitle}
              </Text>
              <Text style={styles.emptyOverlaySubtitle}>
                Add folders or entries in Explorer to illuminate this space.
              </Text>
              <Pressable
                style={({ pressed }) => [
                  styles.emptyFolderButton,
                  pressed && styles.controlPressed,
                ]}
                onPress={handleOpenActiveFolderInExplorer}
                accessibilityRole="button"
                accessibilityLabel="Open in Explorer">
                <Ionicons
                  name="folder-open-outline"
                  size={14}
                  color={Colors.text.primary}
                />
                <Text style={styles.emptyFolderButtonText}>
                  Open in Explorer
                </Text>
              </Pressable>
            </View>
          </View>
        ) : null}

        {/* Bottom-Right Telescope / Camera Controls */}
        <View pointerEvents="box-none" style={styles.controlsWrap}>
          <Pressable
            style={({ pressed }) => [
              styles.controlButton,
              pressed && styles.controlPressed,
            ]}
            onPress={handleZoomIn}
            accessibilityLabel="Zoom in"
            accessibilityRole="button">
            <Ionicons name="add" size={18} color={Colors.text.primary} />
          </Pressable>

          <Pressable
            style={({ pressed }) => [
              styles.controlButton,
              pressed && styles.controlPressed,
            ]}
            onPress={handleZoomOut}
            accessibilityLabel="Zoom out"
            accessibilityRole="button">
            <Ionicons name="remove" size={18} color={Colors.text.primary} />
          </Pressable>

          <Pressable
            style={({ pressed }) => [
              styles.controlButton,
              pressed && styles.controlPressed,
            ]}
            onPress={handleRecenter}
            accessibilityLabel="Recenter view"
            accessibilityRole="button">
            <Ionicons
              name="locate-outline"
              size={18}
              color={Colors.text.primary}
            />
          </Pressable>
        </View>

        {/* Bottom-Left Safe Slot: Star Inspect Strip or Subtle Hint */}
        <View pointerEvents="box-none" style={styles.bottomLeftSlot}>
          {selectedItem ? (
            cosmosStage === 'cluster' ? (
              <Pressable
                style={({ pressed }) => [
                  styles.starInspectBar,
                  pressed && styles.controlPressed,
                ]}
                onPress={() => handleOpenSelected(selectedItem)}
                accessibilityRole="button"
                accessibilityLabel={`Open ${selectedItem.node.title}`}>
                <View style={styles.starInspectLeft}>
                  <Text style={styles.starInspectTitle} numberOfLines={1}>
                    {selectedItem.node.title}
                  </Text>
                  <Text style={styles.starInspectMeta} numberOfLines={1}>
                    {formatStarInspectSubtitle(selectedItem.node)}
                  </Text>
                </View>

                <View style={styles.starInspectRight}>
                  <Text style={styles.starInspectOpenText}>Open</Text>
                  <Ionicons
                    name="chevron-forward"
                    size={14}
                    color={Colors.text.secondary}
                  />
                </View>
              </Pressable>
            ) : (
              <CosmosInspectorCard
                item={selectedItem}
                onOpen={handleOpenSelected}
                onClose={handleCloseInspector}
              />
            )
          ) : showObservatoryHint ? (
            <View pointerEvents="none" style={styles.coreHintPill}>
              <Text style={styles.coreHintText} numberOfLines={1}>
                Drag 360° to explore · Pinch to reveal stars
              </Text>
            </View>
          ) : cosmosStage === 'me' && !loading && !error && rootNode ? (
            <View pointerEvents="none" style={styles.coreHintPill}>
              <Text style={styles.coreHintText} numberOfLines={1}>
                Tap or pinch Me to enter
              </Text>
            </View>
          ) : cosmosStage === 'triad' && !loading && !error && rootNode ? (
            <View pointerEvents="none" style={styles.coreHintPill}>
              <Text style={styles.coreHintText} numberOfLines={1}>
                Tap or pinch a pillar to dive
              </Text>
            </View>
          ) : null}
        </View>
      </View>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.bg.void,
  },
  centerState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing.lg,
  },
  webView: {
    flex: 1,
    backgroundColor: Colors.bg.void,
  },
  topHudStack: {
    position: 'absolute',
    top: Spacing.sm,
    left: Spacing.md,
    right: Spacing.md,
    gap: Spacing.xs + 2,
  },
  topHud: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.xs,
  },
  topLeftGroup: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    minWidth: 0,
  },
  topRightGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    flexShrink: 0,
  },
  hudPill: {
    backgroundColor: OBSIDIAN_HUD_BG,
    borderWidth: 1,
    borderColor: OBSIDIAN_HUD_BORDER,
    borderRadius: Radius.full,
    paddingHorizontal: Spacing.md - 2,
    paddingVertical: Spacing.xs + 2,
  },
  iconPillButton: {
    width: 34,
    height: 34,
    borderRadius: Radius.full,
    backgroundColor: OBSIDIAN_HUD_BG,
    borderWidth: 1,
    borderColor: OBSIDIAN_HUD_BORDER,
    alignItems: 'center',
    justifyContent: 'center',
  },
  breadcrumbPill: {
    flexShrink: 1,
    backgroundColor: OBSIDIAN_HUD_BG,
    borderWidth: 1,
    borderColor: OBSIDIAN_HUD_BORDER,
    borderRadius: Radius.full,
    paddingHorizontal: Spacing.sm + 2,
    paddingVertical: Spacing.xs + 1,
  },
  breadcrumbScrollContent: {
    alignItems: 'center',
  },
  breadcrumbSegment: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  breadcrumbChevron: {
    marginHorizontal: Spacing.xs - 1,
  },
  breadcrumbText: {
    fontSize: FontSize.sm,
    maxWidth: 140,
  },
  breadcrumbTextActive: {
    color: Colors.text.primary,
    fontWeight: FontWeight.bold,
  },
  breadcrumbTextAncestor: {
    color: Colors.text.secondary,
    fontWeight: FontWeight.medium,
  },
  hudTitle: {
    fontSize: FontSize.md,
    fontWeight: FontWeight.bold,
    color: Colors.text.primary,
  },
  hudCount: {
    fontFamily: FontFamily.mono,
    fontSize: FontSize.xs,
    color: Colors.text.secondary,
  },
  spotlightBar: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: OBSIDIAN_HUD_BG,
    borderWidth: 1,
    borderColor: OBSIDIAN_HUD_BORDER,
    borderRadius: Radius.full,
    padding: 2,
    gap: 2,
  },
  spotlightSegment: {
    paddingHorizontal: 11,
    paddingVertical: 4,
    borderRadius: Radius.full,
  },
  spotlightSegmentActive: {
    backgroundColor: 'rgba(255, 255, 255, 0.09)',
  },
  spotlightText: {
    fontSize: 11.5,
    fontWeight: FontWeight.medium,
    color: Colors.text.secondary,
    letterSpacing: 0.2,
  },
  spotlightTextActive: {
    color: '#F3F4F6',
    fontWeight: '600',
  },
  controlsWrap: {
    position: 'absolute',
    right: Spacing.md,
    bottom: Spacing.md,
    gap: Spacing.xs + 2,
  },
  controlButton: {
    width: 38,
    height: 38,
    borderRadius: Radius.full,
    backgroundColor: OBSIDIAN_HUD_BG,
    borderWidth: 1,
    borderColor: OBSIDIAN_HUD_BORDER,
    alignItems: 'center',
    justifyContent: 'center',
  },
  controlPressed: {
    borderColor: 'rgba(255, 255, 255, 0.22)',
    backgroundColor: 'rgba(20, 24, 38, 0.90)',
  },
  bottomLeftSlot: {
    position: 'absolute',
    left: Spacing.md,
    right: Spacing.md + 38 + Spacing.sm + 4,
    bottom: Spacing.md,
  },
  starInspectBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm + 2,
    backgroundColor: OBSIDIAN_HUD_BG,
    borderWidth: 1,
    borderColor: OBSIDIAN_HUD_BORDER,
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.md - 2,
    paddingVertical: 10,
  },
  starInspectLeft: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  starInspectTitle: {
    fontSize: FontSize.sm + 1,
    fontWeight: '600',
    color: Colors.text.primary,
  },
  starInspectMeta: {
    fontFamily: FontFamily.mono,
    fontSize: FontSize.xs,
    color: Colors.text.secondary,
  },
  starInspectRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    flexShrink: 0,
  },
  starInspectOpenText: {
    fontSize: FontSize.xs + 1,
    fontWeight: FontWeight.medium,
    color: Colors.text.primary,
  },
  coreHintPill: {
    alignSelf: 'center',
    backgroundColor: OBSIDIAN_HUD_BG,
    borderWidth: 1,
    borderColor: OBSIDIAN_HUD_BORDER,
    borderRadius: Radius.full,
    paddingHorizontal: Spacing.sm + 4,
    paddingVertical: Spacing.xs + 2,
  },
  coreHintText: {
    fontSize: FontSize.xs,
    color: Colors.text.secondary,
    letterSpacing: 0.15,
  },
  emptyOverlayWrap: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.xl,
  },
  emptyOverlayCard: {
    width: '100%',
    maxWidth: 280,
    alignItems: 'center',
    backgroundColor: Colors.bg.overlay,
    borderWidth: 1,
    borderColor: Colors.border.subtle,
    borderRadius: Radius.lg,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.lg,
    gap: Spacing.sm,
  },
  emptyOverlayRing: {
    width: 46,
    height: 46,
    borderRadius: Radius.full,
    borderWidth: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.03)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.xs,
  },
  emptyOverlayTitle: {
    fontSize: FontSize.md,
    fontWeight: FontWeight.bold,
    color: Colors.text.primary,
    textAlign: 'center',
  },
  emptyOverlaySubtitle: {
    fontSize: FontSize.xs + 1,
    color: Colors.text.secondary,
    textAlign: 'center',
    lineHeight: 18,
    marginBottom: Spacing.xs,
  },
  emptyFolderButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs + 2,
    backgroundColor: Colors.bg.elevated,
    borderWidth: 1,
    borderColor: Colors.border.subtle,
    borderRadius: Radius.full,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
  },
  emptyFolderButtonText: {
    fontSize: FontSize.xs + 1,
    fontWeight: FontWeight.medium,
    color: Colors.text.primary,
  },
});
