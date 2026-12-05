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
import type { ParsedNode } from '@/types';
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
import { hapticLight } from '@/utils/haptics';
import { ScreenContainer } from '@/components/layout/ScreenContainer';
import { EmptyState } from '@/components/common/EmptyState';
import {
  buildCosmosHtml,
  type CosmosEngineNode,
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
  | { type: 'SET_DATA'; nodes: CosmosEngineNode[] }
  | { type: 'ZOOM_IN' }
  | { type: 'ZOOM_OUT' }
  | { type: 'RESET_CAMERA' }
  | { type: 'CLEAR_SELECTION' }
  | { type: 'NAVIGATE_TO_LEVEL'; parentId: string | null }
  | { type: 'SET_ACTIVE'; active: boolean };

interface IncomingWebViewMessage {
  type?: string;
  nodeId?: string;
  stage?: CosmosStage;
  activeParentId?: string | null;
}

export default function CosmosScreen() {
  const { nodes, loading, error, refresh } = useAllNodes();
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [cosmosStage, setCosmosStage] = useState<CosmosStage>('core');
  const [activeParentId, setActiveParentId] = useState<string | null>(null);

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
    () => nodes.find((n) => n.parentId === null && n.depth === 0) ?? null,
    [nodes]
  );

  const breadcrumbs = useMemo(() => {
    if (cosmosStage === 'core' || !activeParentId) {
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
    if (cosmosStage === 'core') {
      return rootNode ? [rootNode] : [];
    }
    if (!activeParentId) return [];
    return nodes.filter((n) => n.parentId === activeParentId);
  }, [cosmosStage, activeParentId, nodes, rootNode]);

  const levelCountLabel = useMemo(() => {
    const count = currentLevelChildren.length;
    if (cosmosStage === 'core') {
      return rootNode ? '1 core' : '0 items';
    }
    if (cosmosStage === 'galaxies') {
      return `${count} ${count === 1 ? 'galaxy' : 'galaxies'}`;
    }
    if (cosmosStage === 'system') {
      const hasSubfolders = currentLevelChildren.some(
        (child) => child.nodeType === 'folder'
      );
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
  }, [cosmosStage, currentLevelChildren, rootNode]);

  const latestEngineNodesRef = useRef<CosmosEngineNode[]>(graph.engineNodes);
  const selectedNodeIdRef = useRef<string | null>(selectedNodeId);
  const cosmosStageRef = useRef<CosmosStage>(cosmosStage);
  const activeParentIdRef = useRef<string | null>(activeParentId);
  const breadcrumbsRef = useRef<ParsedNode[]>(breadcrumbs);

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
      postCommand({ type: 'SET_DATA', nodes: graph.engineNodes });
    }
  }, [graph.engineNodes, postCommand]);

  // Recover gracefully if active folder was deleted while away in Explorer/Detail
  useEffect(() => {
    if (!loading && cosmosStage !== 'core' && activeParentId) {
      const stillExists = nodeMap.has(activeParentId);
      if (!stillExists) {
        setCosmosStage('core');
        setActiveParentId(null);
        setSelectedNodeId(null);
        if (webViewReadyRef.current) {
          postCommand({ type: 'NAVIGATE_TO_LEVEL', parentId: null });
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
    (parentId: string | null) => {
      hapticLight();
      setSelectedNodeId(null);
      postCommand({ type: 'NAVIGATE_TO_LEVEL', parentId });
    },
    [postCommand]
  );

  const handleStepBack = useCallback(() => {
    const stage = cosmosStageRef.current;
    if (stage === 'core') return;
    const crumbs = breadcrumbsRef.current;
    const targetParentId =
      stage === 'galaxies' || crumbs.length <= 1
        ? null
        : (crumbs[crumbs.length - 2]?.id ?? null);
    handleWarpToLevel(targetParentId);
  }, [handleWarpToLevel]);

  // Refresh data, resume WebGL loop, reset camera on active level, and handle Android Back
  useFocusEffect(
    useCallback(() => {
      isFocusedRef.current = true;
      refresh();
      setSelectedNodeId(null);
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
          if (cosmosStageRef.current !== 'core') {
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
          if (
            cosmosStageRef.current !== 'core' &&
            activeParentIdRef.current !== null
          ) {
            postCommand({
              type: 'NAVIGATE_TO_LEVEL',
              parentId: activeParentIdRef.current,
            });
          }
          postCommand({
            type: 'SET_ACTIVE',
            active: isFocusedRef.current,
          });
        } else if (parsed.type === 'LEVEL_CHANGED' && parsed.stage) {
          const nextStage = parsed.stage;
          const nextParentId = parsed.activeParentId ?? null;
          if (
            cosmosStageRef.current !== nextStage ||
            activeParentIdRef.current !== nextParentId
          ) {
            hapticLight();
          }
          setSelectedNodeId(null);
          setCosmosStage(nextStage);
          setActiveParentId(nextParentId);
        } else if (parsed.type === 'SELECT_ENTRY' && parsed.nodeId) {
          hapticLight();
          setSelectedNodeId(parsed.nodeId);
        } else if (parsed.type === 'CLEAR_SELECTION') {
          setSelectedNodeId(null);
        }
      } catch {
        // Ignore malformed messages
      }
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
    postCommand({ type: 'RESET_CAMERA' });
  }, [postCommand]);

  const handleCloseInspector = useCallback(() => {
    setSelectedNodeId(null);
    postCommand({ type: 'CLEAR_SELECTION' });
  }, [postCommand]);

  const handleOpenSelected = useCallback((item: CosmosNode) => {
    if (item.node.nodeType === 'entry') {
      router.push(`/node/${item.node.id}` as any);
    }
  }, []);

  const handleOpenActiveFolderInExplorer = useCallback(() => {
    if (!activeParentId) return;
    hapticLight();
    router.navigate({
      pathname: '/(tabs)/explorer',
      params: { nodeId: activeParentId },
    } as any);
  }, [activeParentId]);

  const isEmptyFolderView =
    !loading &&
    !error &&
    cosmosStage !== 'core' &&
    currentLevelChildren.length === 0;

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
        <View pointerEvents="box-none" style={styles.topHud}>
          {cosmosStage === 'core' ? (
            <>
              <View style={styles.hudPill}>
                <Text style={styles.hudTitle}>Cosmos</Text>
              </View>

              <View style={styles.hudPill}>
                <Text style={styles.hudCount}>{levelCountLabel}</Text>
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
                            accessibilityLabel={`Jump to ${crumb.title}`}>
                            <Text
                              numberOfLines={1}
                              style={[
                                styles.breadcrumbText,
                                isCurrent
                                  ? styles.breadcrumbTextActive
                                  : styles.breadcrumbTextAncestor,
                              ]}>
                              {crumb.title}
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
                      color={Colors.tier.galaxy}
                    />
                  </Pressable>
                ) : null}
              </View>
            </>
          )}
        </View>

        {/* Bottom Controls, Contextual Hints & Selected Entry Card */}
        <View pointerEvents="box-none" style={styles.bottomHud}>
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
                color={Colors.tier.core}
              />
            </Pressable>
          </View>

          {selectedItem ? (
            <CosmosInspectorCard
              item={selectedItem}
              onOpen={handleOpenSelected}
              onClose={handleCloseInspector}
            />
          ) : isEmptyFolderView ? (
            <View style={styles.emptyFolderPill}>
              <Text style={styles.emptyFolderText}>No items here yet</Text>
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
                  color={Colors.tier.galaxy}
                />
                <Text style={styles.emptyFolderButtonText}>
                  Open in Explorer
                </Text>
              </Pressable>
            </View>
          ) : cosmosStage === 'core' && !loading && !error && rootNode ? (
            <View pointerEvents="none" style={styles.coreHintPill}>
              <Text style={styles.coreHintText}>
                Pinch in or tap Me to enter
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
  topHud: {
    position: 'absolute',
    top: Spacing.sm,
    left: Spacing.md,
    right: Spacing.md,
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
    backgroundColor: Colors.bg.overlay,
    borderWidth: 1,
    borderColor: Colors.border.subtle,
    borderRadius: Radius.full,
    paddingHorizontal: Spacing.md - 2,
    paddingVertical: Spacing.xs + 2,
  },
  iconPillButton: {
    width: 34,
    height: 34,
    borderRadius: Radius.full,
    backgroundColor: Colors.bg.overlay,
    borderWidth: 1,
    borderColor: Colors.border.subtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  breadcrumbPill: {
    flexShrink: 1,
    backgroundColor: Colors.bg.overlay,
    borderWidth: 1,
    borderColor: Colors.border.subtle,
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
  bottomHud: {
    position: 'absolute',
    left: Spacing.md,
    right: Spacing.md,
    bottom: Spacing.md,
    gap: Spacing.sm,
  },
  controlsWrap: {
    alignSelf: 'flex-end',
    gap: Spacing.xs + 2,
  },
  controlButton: {
    width: 38,
    height: 38,
    borderRadius: Radius.full,
    backgroundColor: Colors.bg.surface,
    borderWidth: 1,
    borderColor: Colors.border.subtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  controlPressed: {
    borderColor: Colors.border.active,
    backgroundColor: Colors.bg.elevated,
  },
  coreHintPill: {
    alignSelf: 'center',
    backgroundColor: Colors.bg.overlay,
    borderWidth: 1,
    borderColor: Colors.border.subtle,
    borderRadius: Radius.full,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs + 2,
  },
  coreHintText: {
    fontSize: FontSize.xs,
    color: Colors.text.secondary,
    fontFamily: FontFamily.mono,
  },
  emptyFolderPill: {
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm + 2,
    backgroundColor: Colors.bg.overlay,
    borderWidth: 1,
    borderColor: Colors.border.subtle,
    borderRadius: Radius.full,
    paddingLeft: Spacing.md,
    paddingRight: Spacing.xs + 2,
    paddingVertical: Spacing.xs + 1,
  },
  emptyFolderText: {
    fontSize: FontSize.xs,
    color: Colors.text.secondary,
  },
  emptyFolderButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    backgroundColor: Colors.bg.elevated,
    borderWidth: 1,
    borderColor: Colors.border.subtle,
    borderRadius: Radius.full,
    paddingHorizontal: Spacing.sm + 2,
    paddingVertical: Spacing.xs,
  },
  emptyFolderButtonText: {
    fontSize: FontSize.xs,
    fontWeight: FontWeight.bold,
    color: Colors.tier.galaxy,
  },
});
