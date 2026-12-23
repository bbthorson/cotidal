import type { QuadrantId } from '@/lib/map/coordinates';
import { compareWith, type Comparison, type Side } from '@/lib/palate/compare';

/** Pure view model for a region open in the card (`RegionPanel`): where it sits on your map, once you have one. */
export const buildRegionView = ({ regionId, side }: { regionId: QuadrantId; side: Side | null }): { comparison: Comparison | null } => ({
  comparison: side ? compareWith(side, { kind: 'region', id: regionId }) : null,
});
