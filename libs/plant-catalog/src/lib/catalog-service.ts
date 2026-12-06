import type { PlantRepository } from '@hedgerow/plant-catalog-data';
import type {
  NamedRootstockDto,
  PageDto,
  PlantListQueryDto,
  PlantSummaryDto,
  PlantType,
} from '@hedgerow/shared-types';
import { AREA_TYPES, PLANT_TYPES, rootstockSpacing } from '@hedgerow/shared-types';

export class CatalogService {
  constructor(private readonly plants: PlantRepository) {}

  /**
   * A page of the catalog. `keep`, when given, narrows it further by a check
   * the database cannot run (a sowing window at one property).
   */
  families(): Promise<string[]> {
    return this.plants.families();
  }

  async list(
    query: PlantListQueryDto,
    keep?: (row: PlantRow) => boolean,
  ): Promise<PageDto<PlantSummaryDto>> {
    const page = Math.max(1, query.page ?? 1);
    const pageSize = Math.min(100, Math.max(1, query.pageSize ?? 20));
    const zone = query.zone;
    if (zone !== undefined && (zone < 1 || zone > 13)) {
      throw validationError('zone must be between 1 and 13');
    }
    if (query.plantType && !PLANT_TYPES.includes(query.plantType)) {
      throw validationError('invalid plantType');
    }
    if (query.area && !Object.hasOwn(AREA_TYPES, query.area)) {
      throw validationError('invalid area');
    }

    const q = query.q?.trim() ?? '';
    const filters = {
      q: q || undefined,
      zone,
      plantType: query.plantType,
      plantTypes: query.area ? AREA_TYPES[query.area].accepts : undefined,
      family: query.family?.trim() || undefined,
    };
    if (keep) {
      // ponytail: reads the whole filtered catalog to check each crop's window;
      // fine at a few hundred crops. Past that, store windows per property.
      const all = await this.plants.list({ ...filters, page: 1, pageSize: 100_000 });
      const kept = all.items.filter(keep);
      return {
        items: kept.slice((page - 1) * pageSize, page * pageSize).map(toSummary),
        page,
        pageSize,
        totalCount: kept.length,
      };
    }
    const result = await this.plants.list({ ...filters, page, pageSize });

    return {
      items: result.items.filter((row) => row.spacingInches != null).map(toSummary),
      page: result.page,
      pageSize: result.pageSize,
      totalCount: result.totalCount,
    };
  }
}

type PlantRow = Awaited<ReturnType<PlantRepository['list']>>['items'][number];

export function matchesZone(zoneMin: number, zoneMax: number, zone: number): boolean {
  return zoneMin <= zone && zone <= zoneMax;
}

export function matchesPlantType(plantType: string, filter: PlantType): boolean {
  return plantType === filter;
}

function toSummary(row: {
  id: string;
  commonName: string;
  species: string;
  cultivar: string | null;
  plantType: string;
  zoneMin: number;
  zoneMax: number;
  spacingInches: number | null;
  dwarfSpacingInches?: number | null;
  semiDwarfSpacingInches?: number | null;
  standardSpacingInches?: number | null;
  namedRootstocks?: NamedRootstockDto[] | null;
  family?: string | null;
  cropId?: string | null;
}): PlantSummaryDto {
  return {
    id: row.id,
    commonName: row.commonName,
    species: row.species,
    cultivar: row.cultivar,
    plantType: row.plantType as PlantType,
    zoneMin: row.zoneMin,
    zoneMax: row.zoneMax,
    spacingInches: row.spacingInches as number,
    illustrationUrl: null,
    rootstockSpacingInches: rootstockSpacing(row),
    namedRootstocks: row.namedRootstocks ?? null,
    family: row.family ?? null,
    cropId: row.cropId ?? null,
  };
}

function validationError(message: string): Error & { code: string } {
  const err = new Error(message) as Error & { code: string };
  err.code = 'VALIDATION_ERROR';
  return err;
}
