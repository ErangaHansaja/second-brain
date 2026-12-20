import { File, Paths } from 'expo-file-system';
import { readAsStringAsync } from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import * as DocumentPicker from 'expo-document-picker';
import { exportDatabase } from '@/db/repository';
import { NODE_PILLARS, type ExportedDatabase, type Node, type NodePillar } from '@/types';

export interface BackupExportResult {
  filename: string;
  nodeCount: number;
}

/**
 * Exports all database nodes to a formatted JSON file in the cache directory
 * and presents the native OS share sheet when available.
 */
export async function exportBackupToFile(): Promise<BackupExportResult> {
  const data = await exportDatabase();
  const dateTag = new Date().toISOString().slice(0, 10);
  const filename = `second-brain-backup-${dateTag}.json`;

  const file = new File(Paths.cache, filename);
  file.create({ intermediates: true, overwrite: true });
  await file.write(JSON.stringify(data, null, 2), { encoding: 'utf8' });

  const canShare = await Sharing.isAvailableAsync();
  if (canShare) {
    await Sharing.shareAsync(file.uri, {
      mimeType: 'application/json',
      dialogTitle: 'Export Second Brain Backup',
      UTI: 'public.json',
    });
  }

  return {
    filename,
    nodeCount: data.nodes.length,
  };
}

function isValidNodeRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parsePillarField(rawPillar: unknown, entryLabel: string): NodePillar {
  if (rawPillar === undefined || rawPillar === null) {
    return 'core';
  }
  if (
    typeof rawPillar === 'string' &&
    (NODE_PILLARS as readonly string[]).includes(rawPillar)
  ) {
    return rawPillar as NodePillar;
  }
  throw new Error(
    `Backup entry "${entryLabel}" has invalid pillar (expected "core", "soul", or "gear").`
  );
}

function safeTransformUri(
  uri: string,
  transform: (u: string) => string
): string {
  try {
    return transform(uri);
  } catch {
    return uri;
  }
}

/**
 * Reads a backup URI into a UTF-8 string using a 3-stage fallback chain
 * to handle Android content:// URIs, cached files, and special characters like ().
 */
async function readBackupUriAsText(uri: string): Promise<string> {
  const errors: string[] = [];
  const uriCandidates = Array.from(
    new Set([
      uri,
      safeTransformUri(uri, encodeURI),
      safeTransformUri(uri, decodeURI),
    ])
  );

  // Attempt 1: Modern SDK 58 File.text()
  for (const candidate of uriCandidates) {
    try {
      const pickedFile = new File(candidate);
      return await pickedFile.text();
    } catch (err) {
      errors.push(
        `File.text(${candidate}): ${
          err instanceof Error ? err.message : String(err)
        }`
      );
    }
  }

  // Attempt 2: Legacy expo-file-system readAsStringAsync
  for (const candidate of uriCandidates) {
    try {
      return await readAsStringAsync(candidate, { encoding: 'utf8' });
    } catch (err) {
      errors.push(
        `readAsStringAsync: ${
          err instanceof Error ? err.message : String(err)
        }`
      );
    }
  }

  // Attempt 3: Native fetch fallback
  try {
    const response = await fetch(uri);
    if (response.status >= 400) {
      throw new Error(`HTTP ${response.status}`);
    }
    return await response.text();
  } catch (err) {
    const detail = err instanceof Error ? err.message : String(err);
    errors.push(`fetch: ${detail}`);
    if (__DEV__) {
      console.warn('[Backup] Import failed:', errors.join(' | '));
    }
    throw new Error(`Could not read the selected backup file (${detail}).`);
  }
}

/**
 * Opens the system document picker to select a backup JSON file, reads it as UTF-8,
 * and strictly validates structure and hierarchy invariants before returning.
 * Returns null if the user cancelled selection.
 */
export async function pickAndParseBackupFile(): Promise<ExportedDatabase | null> {
  const pickerResult = await DocumentPicker.getDocumentAsync({
    type: ['application/json', 'text/plain', '*/*'],
    copyToCacheDirectory: true,
  });

  if (
    pickerResult.canceled ||
    !pickerResult.assets ||
    pickerResult.assets.length === 0
  ) {
    return null;
  }

  const asset = pickerResult.assets[0];
  if (!asset?.uri) {
    return null;
  }

  let rawText: string;
  if (asset.file && typeof asset.file.text === 'function') {
    try {
      rawText = await asset.file.text();
    } catch (err) {
      if (__DEV__) {
        console.warn('[Backup] Import failed:', err);
      }
      const detail = err instanceof Error ? err.message : String(err);
      throw new Error(`Could not read the selected backup file (${detail}).`);
    }
  } else {
    rawText = await readBackupUriAsText(asset.uri);
  }

  const cleanText = rawText.replace(/^\uFEFF/, '');

  let parsed: unknown;
  try {
    parsed = JSON.parse(cleanText);
  } catch (err) {
    if (__DEV__) {
      console.warn('[Backup] Import failed:', err);
    }
    const detail = err instanceof Error ? err.message : String(err);
    throw new Error(
      `Selected file does not contain valid JSON (${detail}).`
    );
  }

  if (!isValidNodeRecord(parsed) || parsed.version !== 1) {
    throw new Error(
      'Unsupported backup format: expected Second Brain backup version 1.'
    );
  }

  if (!Array.isArray(parsed.nodes) || parsed.nodes.length === 0) {
    throw new Error('Invalid backup: file contains no items to restore.');
  }

  const now = new Date().toISOString();
  const validatedNodes: Node[] = [];
  const seenIds = new Set<string>();
  const rootsByPillar = new Map<NodePillar, string>();

  for (let i = 0; i < parsed.nodes.length; i++) {
    const raw = parsed.nodes[i];
    if (!isValidNodeRecord(raw)) {
      throw new Error(`Invalid backup entry at position ${i + 1}.`);
    }

    if (typeof raw.id !== 'string' || !raw.id.trim()) {
      throw new Error(`Backup entry ${i + 1} is missing a valid string ID.`);
    }
    if (seenIds.has(raw.id)) {
      throw new Error(`Invalid backup: duplicate entry ID "${raw.id}".`);
    }
    seenIds.add(raw.id);

    if (typeof raw.title !== 'string' || !raw.title.trim()) {
      throw new Error(`Backup entry "${raw.id}" is missing a valid title.`);
    }
    if (raw.nodeType !== 'folder' && raw.nodeType !== 'entry') {
      throw new Error(
        `Backup entry "${raw.title}" has invalid nodeType (expected "folder" or "entry").`
      );
    }
    if (
      typeof raw.depth !== 'number' ||
      !Number.isFinite(raw.depth) ||
      !Number.isInteger(raw.depth) ||
      raw.depth < 0
    ) {
      throw new Error(
        `Backup entry "${raw.title}" has an invalid numeric depth.`
      );
    }

    if (
      raw.parentId !== undefined &&
      raw.parentId !== null &&
      typeof raw.parentId !== 'string'
    ) {
      throw new Error(
        `Backup entry "${raw.title}" has an invalid parentId.`
      );
    }

    const parentId =
      raw.parentId === undefined || raw.parentId === null
        ? null
        : raw.parentId;

    const pillar = parsePillarField(raw.pillar, raw.title);

    const isRoot = parentId === null && raw.depth === 0;
    if (raw.depth === 0 && parentId !== null) {
      throw new Error(
        `Invalid backup: root entry "${raw.title}" (depth 0) cannot have a parentId.`
      );
    }
    if (raw.depth > 0 && parentId === null) {
      throw new Error(
        `Invalid backup: non-root entry "${raw.title}" (depth ${raw.depth}) is missing parentId.`
      );
    }
    if (isRoot) {
      if (raw.nodeType !== 'folder') {
        throw new Error('Invalid backup: root node must be a folder.');
      }
      if (rootsByPillar.has(pillar)) {
        throw new Error(
          `Invalid backup: multiple root nodes found for "${pillar}" pillar.`
        );
      }
      rootsByPillar.set(pillar, raw.id);
    }

    validatedNodes.push({
      id: raw.id,
      parentId,
      pillar,
      title: raw.title,
      nodeType: raw.nodeType,
      depth: raw.depth,
      icon: typeof raw.icon === 'string' ? raw.icon : null,
      color: typeof raw.color === 'string' ? raw.color : null,
      status: typeof raw.status === 'string' ? raw.status : null,
      rating: typeof raw.rating === 'number' ? raw.rating : null,
      tags: typeof raw.tags === 'string' ? raw.tags : '[]',
      metadata: typeof raw.metadata === 'string' ? raw.metadata : '{}',
      notes: typeof raw.notes === 'string' ? raw.notes : null,
      description: typeof raw.description === 'string' ? raw.description : null,
      createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : now,
      updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : now,
    });
  }

  if (!rootsByPillar.has('core')) {
    throw new Error(
      'Invalid backup: missing required "core" root node (depth 0, parentId null).'
    );
  }

  const nodeById = new Map<string, Node>();
  for (const node of validatedNodes) {
    nodeById.set(node.id, node);
  }

  for (const node of validatedNodes) {
    if (node.depth === 0) continue;

    if (!node.parentId) {
      throw new Error(
        `Invalid backup: non-root entry "${node.title}" is missing parentId.`
      );
    }

    const parent = nodeById.get(node.parentId);
    if (!parent) {
      throw new Error(
        `Invalid backup: entry "${node.title}" references missing parent "${node.parentId}".`
      );
    }
    if (parent.nodeType !== 'folder') {
      throw new Error(
        `Invalid backup: entry "${node.title}" has non-folder parent "${parent.title}".`
      );
    }
    if (parent.depth >= node.depth) {
      throw new Error(
        `Invalid backup: entry "${node.title}" (depth ${node.depth}) must be deeper than parent "${parent.title}" (depth ${parent.depth}).`
      );
    }

    const visited = new Set<string>([node.id]);
    let curr: Node | undefined = parent;
    while (curr) {
      if (visited.has(curr.id)) {
        throw new Error(
          `Invalid backup: circular parent reference detected at "${node.title}".`
        );
      }
      visited.add(curr.id);
      curr = curr.parentId ? nodeById.get(curr.parentId) : undefined;
    }
  }

  return {
    version: 1,
    exportedAt:
      typeof parsed.exportedAt === 'string' ? parsed.exportedAt : now,
    nodes: validatedNodes,
  };
}
