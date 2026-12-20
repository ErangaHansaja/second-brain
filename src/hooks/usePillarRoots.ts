import { useCallback, useEffect, useState } from 'react';
import { ensurePillarRoots } from '@/db/repository';
import type { NodePillar, ParsedNode } from '@/types';

export interface UsePillarRootsResult {
  roots: Record<NodePillar, ParsedNode> | null;
  loading: boolean;
  error: Error | null;
  refresh: () => void;
}

export function usePillarRoots(): UsePillarRootsResult {
  const [roots, setRoots] = useState<Record<NodePillar, ParsedNode> | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<Error | null>(null);
  const [refreshTick, setRefreshTick] = useState<number>(0);

  const refresh = useCallback(() => {
    setRefreshTick((prev) => prev + 1);
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      setLoading(true);
      setError(null);
      try {
        const result = await ensurePillarRoots();
        if (!cancelled) {
          setRoots(result);
          setLoading(false);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err : new Error(String(err)));
          setLoading(false);
        }
      }
    }

    load();

    return () => {
      cancelled = true;
    };
  }, [refreshTick]);

  return { roots, loading, error, refresh };
}
