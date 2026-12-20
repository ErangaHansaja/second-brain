import { Colors } from '@/theme/tokens';
import type { NodePillar } from '@/types';

export interface PillarOption {
  key: NodePillar;
  label: string;
  rootTitle: string;
  accent: string;
}

export const PILLAR_OPTIONS: PillarOption[] = [
  {
    key: 'core',
    label: 'Brain',
    rootTitle: 'Me',
    accent: Colors.pillar.core,
  },
  {
    key: 'soul',
    label: 'Soul',
    rootTitle: 'Soul',
    accent: Colors.pillar.soul,
  },
  {
    key: 'gear',
    label: 'Gear',
    rootTitle: 'Gear',
    accent: Colors.pillar.gear,
  },
];

export function getPillarDisplayName(pillar: NodePillar): string {
  if (pillar === 'soul') return 'Soul';
  if (pillar === 'gear') return 'Gear';
  return 'Brain';
}

export const SOUL_KIND_OPTIONS = [
  'Identity',
  'Preference',
  'Rule',
  'Daily',
  'Weekly',
  'Ongoing',
] as const;

export type SoulKind = (typeof SOUL_KIND_OPTIONS)[number];

/**
 * Formats up to `maxValues` non-empty scalar metadata values for quiet Gear previews.
 */
export function getGearSpecPreview(
  metadata: Record<string, unknown> | undefined,
  maxValues = 2
): string | null {
  if (!metadata || typeof metadata !== 'object') {
    return null;
  }

  const values: string[] = [];
  for (const [, rawVal] of Object.entries(metadata)) {
    if (rawVal === null || rawVal === undefined) continue;
    let text = '';
    if (typeof rawVal === 'string') {
      text = rawVal.trim();
    } else if (typeof rawVal === 'number' || typeof rawVal === 'boolean') {
      text = String(rawVal);
    }
    if (!text) continue;
    values.push(text);
    if (values.length >= maxValues) break;
  }

  return values.length > 0 ? values.join(' · ') : null;
}

/**
 * Reads the optional `metadata.Kind` classification on Soul entries.
 */
export function getSoulKind(
  metadata: Record<string, unknown> | undefined
): string | null {
  if (!metadata || typeof metadata !== 'object') {
    return null;
  }

  const raw = metadata.Kind ?? metadata.kind;
  if (typeof raw !== 'string') {
    return null;
  }
  const trimmed = raw.trim();
  return trimmed.length > 0 ? trimmed : null;
}

/**
 * Returns a copy of `metadata` without `Kind`/`kind` so Soul entries do not
 * duplicate the Kind selector inside the generic Attributes table.
 */
export function stripSoulKindKey(
  metadata: Record<string, unknown> | undefined
): Record<string, unknown> {
  if (!metadata || typeof metadata !== 'object') {
    return {};
  }
  const copy: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(metadata)) {
    if (key === 'Kind' || key === 'kind') continue;
    copy[key] = val;
  }
  return copy;
}
