import {
  ROOTSTOCK_LABELS,
  ROOTSTOCKS,
  type BedGeometryDto,
  type GardenLayoutDto,
  type LayoutPlantingDto,
  type NamedRootstockDto,
  type Rootstock,
  type RootstockSpacingDto,
} from '@hedgerow/shared-types';
import { INCHES_PER_FOOT } from './display-units';
import { bedPlanSize } from './rotate';

/** A tree's rootstocks as the catalog gives them. */
interface TreeRootstocks {
  spacingInches: number | null;
  rootstockSpacingInches?: RootstockSpacingDto | null;
  namedRootstocks?: NamedRootstockDto[] | null;
}

/**
 * A tree's rootstock: a size class, and the named rootstock within it when
 * the household picked one. A planting records it by `name` (ADR 0021).
 */
export interface RootstockChoice {
  sizeClass: Rootstock;
  named: NamedRootstockDto | null;
  /** What the planting records: the named rootstock's name, or the class's label. */
  name: string;
}

/** One group of rootstocks to pick from: a size class, then its named rootstocks. */
export interface RootstockOptionGroup {
  sizeClass: Rootstock;
  label: string;
  options: Array<{ value: string; label: string }>;
}

/**
 * The rootstock a planting's recorded name stands for: a named rootstock of
 * the crop, else a size class by its label. Null for a name that is neither,
 * such as one typed before rootstocks had names.
 */
export function rootstockChoice(
  plant: Pick<TreeRootstocks, 'namedRootstocks'>,
  name: string | null | undefined,
): RootstockChoice | null {
  const wanted = name?.trim().toLowerCase();
  if (!wanted) return null;
  const named = plant.namedRootstocks?.find((r) => r.name.toLowerCase() === wanted);
  if (named) return { sizeClass: named.sizeClass, named, name: named.name };
  const sizeClass = ROOTSTOCKS.find((r) => ROOTSTOCK_LABELS[r].toLowerCase() === wanted);
  return sizeClass ? { sizeClass, named: null, name: ROOTSTOCK_LABELS[sizeClass] } : null;
}

/**
 * Every rootstock a tree can be planted on, grouped by size class from dwarf
 * to standard: the class itself first, for a rootstock not known by name,
 * then the crop's named ones with their size where the catalog gives it.
 */
export function rootstockOptions(
  plant: Pick<TreeRootstocks, 'namedRootstocks'>,
): RootstockOptionGroup[] {
  return ROOTSTOCKS.map((sizeClass) => ({
    sizeClass,
    label: ROOTSTOCK_LABELS[sizeClass],
    options: [
      { value: ROOTSTOCK_LABELS[sizeClass], label: `${ROOTSTOCK_LABELS[sizeClass]}, name unknown` },
      ...(plant.namedRootstocks ?? [])
        .filter((r) => r.sizeClass === sizeClass)
        .map((r) => ({ value: r.name, label: namedLabel(r) })),
    ],
  }));
}

function namedLabel(r: NamedRootstockDto): string {
  if (!r.sizePercent) return r.name;
  const { min, max } = r.sizePercent;
  return `${r.name} (${min === max ? min : `${min}–${max}`}% of standard)`;
}

/** What a rootstock asks of the household for staking, or null if nothing. */
export function rootstockSupportNote(choice: RootstockChoice | null): string | null {
  switch (choice?.named?.support) {
    case 'always':
      return 'Stake or trellis it for life.';
    case 'young':
      return 'Stake it while it is young.';
    default:
      return null;
  }
}

/**
 * A tree's spacing on a rootstock: the named rootstock's own, else its size
 * class's, else the crop's catalog spacing.
 */
export function treeSpacingInches(plant: TreeRootstocks, choice: RootstockChoice): number | null {
  return (
    choice.named?.spacingInches ??
    plant.rootstockSpacingInches?.[choice.sizeClass] ??
    plant.spacingInches
  );
}

/**
 * A one-tree bed sized to the tree's spacing, in whole feet as a planting's
 * spacing is stored, around the same center. `shiftX`/`shiftY` move plantings
 * already in the bed (bed coordinates) so they keep their place on the plan.
 */
export function sizeTreeBed(geometry: BedGeometryDto, spacingInches: number) {
  const spacingFeet = Math.max(1, Math.round(spacingInches / INCHES_PER_FOOT));
  const size = spacingFeet * INCHES_PER_FOOT;
  const before = bedPlanSize(geometry);
  return {
    spacingFeet,
    geometry: {
      ...geometry,
      originXInches: Math.round(geometry.originXInches + (before.width - size) / 2),
      originYInches: Math.round(geometry.originYInches + (before.height - size) / 2),
      lengthInches: size,
      widthInches: size,
    },
    shiftX: Math.round((size - geometry.lengthInches) / 2),
    shiftY: Math.round((size - geometry.widthInches) / 2),
  };
}

/**
 * The layout with `tree` in the middle of bed `bedId`, the bed sized to
 * `spacingInches` (in whole feet, around the same center), and everything
 * else in the bed kept in its place on the plan. The tree is added if the
 * layout does not have it yet, else replaced. The layout as it was if the bed
 * has no shape.
 */
export function plantTreeInBed(
  layout: GardenLayoutDto,
  bedId: string,
  tree: LayoutPlantingDto,
  spacingInches: number,
): GardenLayoutDto {
  const geometry = layout.beds.find((b) => b.id === bedId)?.geometry;
  if (!geometry) return layout;
  const sized = sizeTreeBed(geometry, spacingInches);
  const middle = sized.geometry.lengthInches / 2;
  const placed: LayoutPlantingDto = {
    ...tree,
    bedId,
    spacingFeet: sized.spacingFeet,
    spacingInches: sized.spacingFeet * INCHES_PER_FOOT,
    placement: { plantingId: tree.id, bedId, xInches: middle, yInches: middle },
  };
  const others = layout.plantings
    .filter((p) => p.id !== tree.id)
    .map((p) =>
      p.placement?.bedId === bedId
        ? {
            ...p,
            placement: {
              ...p.placement,
              xInches: p.placement.xInches + sized.shiftX,
              yInches: p.placement.yInches + sized.shiftY,
            },
          }
        : p,
    );
  return {
    ...layout,
    beds: layout.beds.map((b) => (b.id === bedId ? { ...b, geometry: sized.geometry } : b)),
    plantings: [placed, ...others],
  };
}
