import type { GardenRole } from './garden';
import type {
  NamedRootstockDto,
  PlantStatus,
  PlantType,
  RootstockSpacingDto,
  SoilPhDto,
} from './plant';
import type { AreaKind, BedSite, BedStation, Mulch } from './placement';
import type { IsoDate, SoilTestDto, StartMethod } from './planting';
import type { ReminderItemDto } from './reminders';

export type { StartMethod } from './planting';

/** 90-degree steps only. */
export type BedOrientation = 0 | 90 | 180 | 270;

export interface BedGeometryDto {
  originXInches: number;
  originYInches: number;
  lengthInches: number;
  widthInches: number;
  orientation: BedOrientation;
}

export interface LayoutBedDto {
  id: string;
  name: string;
  geometry: BedGeometryDto | null;
  sun?: 'full' | 'part' | 'shade' | null;
  site?: BedSite;
  station?: BedStation | null;
  mulch?: Mulch;
  /** The typed area the bed belongs to. */
  areaId?: string | null;
  /** That area's type, which decides what the bed takes (principle VIII). */
  areaKind?: AreaKind;
  /** The bed's own latest soil test; without one, its area's applies. */
  soilTest?: SoilTestDto | null;
}

export interface LayoutPlacementDto {
  plantingId: string;
  bedId: string;
  xInches: number;
  yInches: number;
}

export interface LayoutPlantingDto {
  id: string;
  plantId: string;
  commonName: string;
  species: string;
  cultivar: string | null;
  plantType: PlantType;
  status: PlantStatus;
  bedId: string | null;
  spacingInches: number | null;
  startMethod: StartMethod;
  indoorStartedOn: IsoDate | null;
  /** The planned sow or planting-out day; drawn as an outline until planted (ADR 0040). */
  plannedOn?: IsoDate | null;
  /** The day it was really sown or planted out; absent or null while planned. */
  plantedOn?: IsoDate | null;
  placement: LayoutPlacementDto | null;
  /** A seedling growing in a greenhouse tray; still a waiting transplant until placed. */
  trayId?: string | null;
  sunRequirements?: string | null;
  family?: string | null;
  /** The dataset crop it belongs to; null outside the dataset. */
  cropId?: string | null;
  life?: 'annual' | 'perennial' | 'tree';
  spacingFeet?: number | null;
  /** A tree's rootstock by name: a size class ("Standard") or a named one ("M.9"). */
  rootstock?: string | null;
  /** Trees only: the crop's spacing on each size class, which sizes its bed. */
  rootstockSpacingInches?: RootstockSpacingDto | null;
  /** Trees only: the crop's rootstocks sold under a name. */
  namedRootstocks?: NamedRootstockDto[] | null;
  /** The crop's soil pH range from the dataset, for soil test advice. */
  soilPh?: SoilPhDto | null;
}

export type LayoutFlagKind =
  'spacing' | 'fit' | 'unavailable' | 'sun' | 'repeat' | 'companion' | 'area' | 'soil' | 'pest';

export interface LayoutFlagDto {
  kind: LayoutFlagKind;
  plantingIds: string[];
  blocking: boolean;
  message?: string;
}

export interface LayoutAreaDto {
  id: string;
  name: string;
  originXInches: number;
  originYInches: number;
  lengthInches: number;
  widthInches: number;
}

export interface LayoutAreaPutDto {
  id: string;
  name: string;
  originXInches: number;
  originYInches: number;
  lengthInches: number;
  widthInches: number;
}

export interface GardenLayoutDto {
  gardenId: string;
  myRole: GardenRole;
  /** The season this plan shows (ADR 0040): the current one or the next. */
  seasonYear?: number;
  /** The property's current season; the next one can be planned while it grows. */
  currentSeasonYear?: number;
  beds: LayoutBedDto[];
  areas: LayoutAreaDto[];
  plantings: LayoutPlantingDto[];
  flags: LayoutFlagDto[];
  priorCrops?: PriorCropDto[];
  /** Pests seen on each bed the season before, for next season's advice (ADR 0051). */
  pestHistory?: BedPestDto[];
  pairs?: CompanionPairDto[];
  /** Each area's latest soil test. */
  areaSoilTests?: SoilTestDto[];
}

/** A pest seen on a bed: the latest day it was seen that season, and the crops it attacks. */
export interface BedPestDto {
  bedId: string;
  pestName: string;
  crops: string[];
  seenOn: string;
}

export interface PriorCropDto {
  bedId: string;
  plantId: string;
  commonName: string;
  /** For rotation advice: a crop of the same family in the same bed. */
  family?: string | null;
}

export type CompanionKind = 'helps' | 'hinders' | 'pollinates';

export interface CompanionPairDto {
  id: string;
  plantId: string;
  otherPlantId: string;
  plantName: string;
  otherName: string;
  kind: CompanionKind;
  reason: string;
}

export interface LayoutBedPutDto {
  id: string;
  originXInches: number;
  originYInches: number;
  lengthInches: number;
  widthInches: number;
  orientation: BedOrientation;
}

export interface LayoutPutDto {
  beds: LayoutBedPutDto[];
  areas: LayoutAreaPutDto[];
  placements: LayoutPlacementDto[];
}

export interface TransplantListDto {
  gardenId: string;
  myRole: GardenRole;
  plantings: LayoutPlantingDto[];
  indoorReminders: ReminderItemDto[];
}
