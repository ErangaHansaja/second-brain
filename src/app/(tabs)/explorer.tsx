import { useLocalSearchParams } from 'expo-router';
import ExplorerScreen from '@/screens/explorer/ExplorerScreen';
import type { NodePillar } from '@/types';

function parsePillarParam(raw?: string): NodePillar | undefined {
  if (raw === 'core' || raw === 'soul' || raw === 'gear') {
    return raw;
  }
  return undefined;
}

export default function ExplorerRoute() {
  const { nodeId, folderId, pillar } = useLocalSearchParams<{
    nodeId?: string;
    folderId?: string;
    pillar?: string;
  }>();
  return (
    <ExplorerScreen
      initialNodeId={folderId ?? nodeId}
      initialPillar={parsePillarParam(pillar)}
    />
  );
}
