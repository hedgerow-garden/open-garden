import {
  and,
  asc,
  count,
  eq,
  gte,
  ilike,
  inArray,
  isNotNull,
  lte,
  or,
  sql,
  type SQL,
} from 'drizzle-orm';
import type {
  GrowingGuidanceDto,
  PlantType,
  CropCoefficientsDto,
  FrostTolerance,
  NamedRootstockDto,
  RootstockSpacingDto,
  SoilPhDto,
  SowingTemperatureDto,
} from '@hedgerow/shared-types';
import type { AppDatabase } from './db';
import { plants } from './schema';

export interface PlantUpsertInput {
  varietyKey: string;
  commonName: string;
  species: string;
  cultivar: string | null;
  plantType: PlantType;
  zoneMin: number;
  zoneMax: number;
  sunRequirements: string | null;
  waterNeeds: string | null;
  daysToMaturity: number | null;
  spacingInches: number | null;
  waterIntervalDays?: number | null;
  fertilizeIntervalDays?: number | null;
  provider: string | null;
  providerExternalId: string | null;
  growingGuidance?: GrowingGuidanceDto | null;
  rootstockSpacingInches?: RootstockSpacingDto | null;
  namedRootstocks?: NamedRootstockDto[] | null;
  sowingTemperature?: SowingTemperatureDto | null;
  soilPh?: SoilPhDto | null;
  cropCoefficients?: CropCoefficientsDto | null;
  family?: string | null;
  cropId?: string | null;
  frostTolerance?: FrostTolerance | null;
  perennial?: boolean | null;
}

export interface PlantListFilters {
  q?: string;
  zone?: number;
  plantType?: PlantType;
  /** Any of these types (an area's accepts list). */
  plantTypes?: readonly PlantType[];
  family?: string;
  page: number;
  pageSize: number;
  includeDeprecated?: boolean;
}

export class PlantRepository {
  constructor(private readonly db: AppDatabase) {}

  async upsertByVarietyKey(input: PlantUpsertInput) {
    const guidance = { ...flattenGuidance(input.growingGuidance), ...catalogColumns(input) };
    const [row] = await this.db
      .insert(plants)
      .values({
        varietyKey: input.varietyKey,
        commonName: input.commonName,
        species: input.species,
        cultivar: input.cultivar,
        plantType: input.plantType,
        zoneMin: input.zoneMin,
        zoneMax: input.zoneMax,
        sunRequirements: input.sunRequirements,
        waterNeeds: input.waterNeeds,
        daysToMaturity: input.daysToMaturity,
        spacingInches: input.spacingInches,
        waterIntervalDays: input.waterIntervalDays ?? null,
        fertilizeIntervalDays: input.fertilizeIntervalDays ?? null,
        provider: input.provider,
        providerExternalId: input.providerExternalId,
        status: 'active',
        updatedAt: new Date(),
        lastSyncedAt: new Date(),
        ...guidance,
      })
      .onConflictDoUpdate({
        target: plants.varietyKey,
        set: {
          commonName: input.commonName,
          species: input.species,
          cultivar: input.cultivar,
          plantType: input.plantType,
          zoneMin: input.zoneMin,
          zoneMax: input.zoneMax,
          sunRequirements: input.sunRequirements,
          waterNeeds: input.waterNeeds,
          daysToMaturity: input.daysToMaturity,
          spacingInches: input.spacingInches,
          waterIntervalDays: input.waterIntervalDays ?? null,
          fertilizeIntervalDays: input.fertilizeIntervalDays ?? null,
          provider: input.provider,
          providerExternalId: input.providerExternalId,
          status: 'active',
          updatedAt: new Date(),
          lastSyncedAt: new Date(),
          ...guidance,
        },
      })
      .returning();
    return row;
  }

  async upsertManyByVarietyKey(inputs: PlantUpsertInput[]) {
    if (inputs.length === 0) return [];
    const values = inputs.map((input) => {
      const guidance = { ...flattenGuidance(input.growingGuidance), ...catalogColumns(input) };
      return {
        varietyKey: input.varietyKey,
        commonName: input.commonName,
        species: input.species,
        cultivar: input.cultivar,
        plantType: input.plantType,
        zoneMin: input.zoneMin,
        zoneMax: input.zoneMax,
        sunRequirements: input.sunRequirements,
        waterNeeds: input.waterNeeds,
        daysToMaturity: input.daysToMaturity,
        spacingInches: input.spacingInches,
        waterIntervalDays: input.waterIntervalDays ?? null,
        fertilizeIntervalDays: input.fertilizeIntervalDays ?? null,
        provider: input.provider,
        providerExternalId: input.providerExternalId,
        status: 'active' as const,
        updatedAt: new Date(),
        lastSyncedAt: new Date(),
        ...guidance,
      };
    });
    return this.db
      .insert(plants)
      .values(values)
      .onConflictDoUpdate({
        target: plants.varietyKey,
        set: {
          commonName: sql`excluded.common_name`,
          species: sql`excluded.species`,
          cultivar: sql`excluded.cultivar`,
          plantType: sql`excluded.plant_type`,
          zoneMin: sql`excluded.zone_min`,
          zoneMax: sql`excluded.zone_max`,
          sunRequirements: sql`excluded.sun_requirements`,
          waterNeeds: sql`excluded.water_needs`,
          daysToMaturity: sql`excluded.days_to_maturity`,
          spacingInches: sql`excluded.spacing_inches`,
          waterIntervalDays: sql`excluded.water_interval_days`,
          fertilizeIntervalDays: sql`excluded.fertilize_interval_days`,
          dwarfSpacingInches: sql`excluded.dwarf_spacing_inches`,
          semiDwarfSpacingInches: sql`excluded.semi_dwarf_spacing_inches`,
          standardSpacingInches: sql`excluded.standard_spacing_inches`,
          namedRootstocks: sql`excluded.named_rootstocks`,
          growMinC: sql`excluded.grow_min_c`,
          growMaxC: sql`excluded.grow_max_c`,
          sowSoilMinC: sql`excluded.sow_soil_min_c`,
          soilPhMin: sql`excluded.soil_ph_min`,
          soilPhMax: sql`excluded.soil_ph_max`,
          kcInitial: sql`excluded.kc_initial`,
          kcMid: sql`excluded.kc_mid`,
          kcEnd: sql`excluded.kc_end`,
          stageDaysInitial: sql`excluded.stage_days_initial`,
          stageDaysDevelopment: sql`excluded.stage_days_development`,
          stageDaysMid: sql`excluded.stage_days_mid`,
          stageDaysLate: sql`excluded.stage_days_late`,
          family: sql`excluded.family`,
          cropId: sql`excluded.crop_id`,
          frostTolerance: sql`excluded.frost_tolerance`,
          perennial: sql`excluded.perennial`,
          provider: sql`excluded.provider`,
          providerExternalId: sql`excluded.provider_external_id`,
          status: sql`excluded.status`,
          updatedAt: sql`excluded.updated_at`,
          lastSyncedAt: sql`excluded.last_synced_at`,
          indoorFrostAnchor: sql`excluded.indoor_frost_anchor`,
          indoorWeeksEarliest: sql`excluded.indoor_weeks_earliest`,
          indoorWeeksLatest: sql`excluded.indoor_weeks_latest`,
          sowFrostAnchor: sql`excluded.sow_frost_anchor`,
          sowWeeksEarliest: sql`excluded.sow_weeks_earliest`,
          sowWeeksLatest: sql`excluded.sow_weeks_latest`,
          transplantFrostAnchor: sql`excluded.transplant_frost_anchor`,
          transplantWeeksEarliest: sql`excluded.transplant_weeks_earliest`,
          transplantWeeksLatest: sql`excluded.transplant_weeks_latest`,
          fallSowWeeksEarliest: sql`excluded.fall_sow_weeks_earliest`,
          fallSowWeeksLatest: sql`excluded.fall_sow_weeks_latest`,
          fallSowMinZone: sql`excluded.fall_sow_min_zone`,
        },
      })
      .returning();
  }

  async getById(id: string) {
    const [row] = await this.db.select().from(plants).where(eq(plants.id, id)).limit(1);
    return row ?? null;
  }

  /** Active catalog entries of one crop, the crop itself first, then varieties A to Z. */
  async listByCrop(cropId: string) {
    return this.db
      .select({
        id: plants.id,
        commonName: plants.commonName,
        cultivar: plants.cultivar,
        daysToMaturity: plants.daysToMaturity,
        spacingInches: plants.spacingInches,
      })
      .from(plants)
      .where(and(eq(plants.cropId, cropId), eq(plants.status, 'active')))
      .orderBy(sql`${plants.cultivar} nulls first`, asc(plants.cultivar));
  }

  async list(filters: PlantListFilters) {
    const conditions: SQL[] = [];
    if (!filters.includeDeprecated) {
      conditions.push(eq(plants.status, 'active'));
    }
    conditions.push(isNotNull(plants.spacingInches));
    if (filters.plantType) {
      conditions.push(eq(plants.plantType, filters.plantType));
    }
    if (filters.plantTypes) {
      conditions.push(inArray(plants.plantType, [...filters.plantTypes]));
    }
    if (filters.family) {
      conditions.push(eq(plants.family, filters.family));
    }
    if (filters.zone !== undefined) {
      conditions.push(lte(plants.zoneMin, filters.zone));
      conditions.push(gte(plants.zoneMax, filters.zone));
    }
    if (filters.q && filters.q.trim().length > 0) {
      const pattern = `%${escapeLike(filters.q.trim())}%`;
      conditions.push(
        or(
          ilike(plants.commonName, pattern),
          ilike(plants.species, pattern),
          ilike(plants.cultivar, pattern),
        ) as SQL,
      );
    }

    const where = conditions.length ? and(...conditions) : undefined;
    const offset = (filters.page - 1) * filters.pageSize;

    const items = await this.db
      .select()
      .from(plants)
      .where(where)
      // The id breaks ties, so plants sharing a name keep their order from page to page.
      .orderBy(asc(plants.commonName), asc(plants.id))
      .limit(filters.pageSize)
      .offset(offset);

    const [total] = await this.db.select({ value: count() }).from(plants).where(where);

    return {
      items,
      totalCount: Number(total?.value ?? 0),
      page: filters.page,
      pageSize: filters.pageSize,
    };
  }

  /** Families of the active catalog, A to Z, for the catalog's family filter. */
  async families(): Promise<string[]> {
    const rows = await this.db
      .selectDistinct({ family: plants.family })
      .from(plants)
      .where(and(eq(plants.status, 'active'), isNotNull(plants.family)))
      .orderBy(asc(plants.family));
    return rows.map((r) => r.family).filter((f): f is string => !!f);
  }

  async listSnapshots() {
    return this.db
      .select({
        id: plants.id,
        varietyKey: plants.varietyKey,
        status: plants.status,
      })
      .from(plants);
  }

  async deprecateByVarietyKeys(keys: string[]) {
    if (keys.length === 0) return 0;
    const rows = await this.db
      .update(plants)
      .set({ status: 'deprecated', updatedAt: new Date() })
      .where(inArray(plants.varietyKey, keys))
      .returning({ id: plants.id });
    return rows.length;
  }
}

function flattenGuidance(guidance: GrowingGuidanceDto | null | undefined) {
  const indoor = sanitizeWindow(guidance?.indoorStart);
  const sow = sanitizeWindow(guidance?.outdoorSow);
  const transplant = sanitizeWindow(guidance?.transplant);
  const fall = sanitizeWindow(guidance?.fallSow);
  const fallSow = fall?.frostAnchor === 'first' ? fall : null;
  return {
    indoorFrostAnchor: indoor?.frostAnchor ?? null,
    indoorWeeksEarliest: indoor?.weeksEarliest ?? null,
    indoorWeeksLatest: indoor?.weeksLatest ?? null,
    sowFrostAnchor: sow?.frostAnchor ?? null,
    sowWeeksEarliest: sow?.weeksEarliest ?? null,
    sowWeeksLatest: sow?.weeksLatest ?? null,
    transplantFrostAnchor: transplant?.frostAnchor ?? null,
    transplantWeeksEarliest: transplant?.weeksEarliest ?? null,
    transplantWeeksLatest: transplant?.weeksLatest ?? null,
    fallSowWeeksEarliest: fallSow?.weeksEarliest ?? null,
    fallSowWeeksLatest: fallSow?.weeksLatest ?? null,
    fallSowMinZone: fallSow?.minZone ?? null,
  };
}

function sanitizeWindow(
  window: GrowingGuidanceDto['indoorStart'] | undefined,
): GrowingGuidanceDto['indoorStart'] {
  if (!window) return null;
  const { frostAnchor, weeksEarliest, weeksLatest, minZone } = window;
  if (frostAnchor !== 'last' && frostAnchor !== 'first') return null;
  if (!Number.isInteger(weeksEarliest) || !Number.isInteger(weeksLatest)) return null;
  if (Math.abs(weeksEarliest) > 52 || Math.abs(weeksLatest) > 52) return null;
  if (weeksEarliest > weeksLatest) return null;
  const weeks = { frostAnchor, weeksEarliest, weeksLatest };
  // A zone outside 1 to 13 is dropped, so the window shows everywhere rather than nowhere.
  return isZone(minZone) ? { ...weeks, minZone } : weeks;
}

function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, (ch) => `\\${ch}`);
}

function catalogColumns(input: {
  rootstockSpacingInches?: RootstockSpacingDto | null;
  namedRootstocks?: NamedRootstockDto[] | null;
  sowingTemperature?: SowingTemperatureDto | null;
  soilPh?: SoilPhDto | null;
  cropCoefficients?: CropCoefficientsDto | null;
  family?: string | null;
  cropId?: string | null;
  frostTolerance?: FrostTolerance | null;
  perennial?: boolean | null;
}) {
  const r = input.rootstockSpacingInches;
  const t = input.sowingTemperature;
  const kc = input.cropCoefficients;
  return {
    growMinC: t?.minC ?? null,
    growMaxC: t?.maxC ?? null,
    sowSoilMinC: t?.minSoilC ?? null,
    soilPhMin: input.soilPh?.min ?? null,
    soilPhMax: input.soilPh?.max ?? null,
    kcInitial: kc?.initial ?? null,
    kcMid: kc?.mid ?? null,
    kcEnd: kc?.end ?? null,
    stageDaysInitial: kc?.stageDays?.initial ?? null,
    stageDaysDevelopment: kc?.stageDays?.development ?? null,
    stageDaysMid: kc?.stageDays?.mid ?? null,
    stageDaysLate: kc?.stageDays?.late ?? null,
    family: input.family ?? null,
    cropId: input.cropId ?? null,
    frostTolerance: input.frostTolerance ?? null,
    perennial: input.perennial ?? false,
    dwarfSpacingInches: r?.dwarf ?? null,
    semiDwarfSpacingInches: r?.semiDwarf ?? null,
    standardSpacingInches: r?.standard ?? null,
    namedRootstocks: input.namedRootstocks?.length ? input.namedRootstocks : null,
  };
}

function isZone(zone: number | undefined): zone is number {
  return zone !== undefined && Number.isInteger(zone) && zone >= 1 && zone <= 13;
}
