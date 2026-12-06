import type { GardenRole, LayoutPutDto, SoilTestDto } from '@hedgerow/shared-types';
import { LayoutService } from './layout-service';

const tomato = {
  id: 'plant-tomato',
  commonName: 'Cherry Tomato',
  species: 'Solanum lycopersicum',
  cultivar: 'Cherry',
  plantType: 'vegetable' as const,
  status: 'active' as const,
  spacingInches: 24,
  soilPhMin: 6.2,
  soilPhMax: 6.8,
};

const basil = {
  id: 'plant-basil',
  commonName: 'Sweet Basil',
  species: 'Ocimum basilicum',
  cultivar: null,
  plantType: 'herb' as const,
  status: 'active' as const,
  spacingInches: 12,
};

const unknown = {
  id: 'plant-unknown',
  commonName: 'Mystery',
  species: 'Unknown sp.',
  cultivar: null,
  plantType: 'herb' as const,
  status: 'active' as const,
  spacingInches: null as number | null,
};

const maple = {
  id: 'plant-maple',
  commonName: 'Red Maple',
  species: 'Acer rubrum',
  cultivar: null,
  plantType: 'tree' as const,
  status: 'deprecated' as const,
  spacingInches: 36,
  dwarfSpacingInches: 24,
  namedRootstocks: [
    {
      id: 'small',
      name: 'Small',
      sizeClass: 'dwarf' as const,
      sizePercent: null,
      spacingInches: null,
      support: 'young' as const,
      notes: null,
    },
  ],
};

export function createLayoutMemory() {
  const ownerId = 'owner-1';
  const viewerId = 'viewer-1';
  const strangerId = 'stranger-1';
  const gardenId = 'garden-1';
  const plants = new Map<
    string,
    {
      id: string;
      commonName: string;
      species: string;
      cultivar: string | null;
      plantType: 'vegetable' | 'herb' | 'tree';
      status: 'active' | 'deprecated';
      spacingInches: number | null;
      soilPhMin?: number;
      soilPhMax?: number;
      dwarfSpacingInches?: number;
      namedRootstocks?: typeof maple.namedRootstocks;
    }
  >([
    [tomato.id, tomato],
    [basil.id, basil],
    [unknown.id, unknown],
    [maple.id, maple],
  ]);
  const memberships = new Map<string, { gardenId: string; userId: string; role: GardenRole }>([
    [`${gardenId}:${ownerId}`, { gardenId, userId: ownerId, role: 'owner' }],
    [`${gardenId}:${viewerId}`, { gardenId, userId: viewerId, role: 'viewer' }],
  ]);

  type BedRow = {
    id: string;
    gardenId: string;
    name: string;
    originXInches: number | null;
    originYInches: number | null;
    lengthInches: number | null;
    widthInches: number | null;
    orientation: number;
    createdAt: Date;
    updatedAt: Date;
  };
  type PlantingRow = {
    id: string;
    gardenId: string;
    plantId: string;
    bedId: string | null;
    layoutXInches: number | null;
    layoutYInches: number | null;
    startMethod: string;
    indoorStartedOn: string | null;
    life?: string;
    rootstock?: string | null;
    spacingFeet?: number | null;
    createdAt: Date;
    updatedAt: Date;
  };

  type AreaRow = {
    id: string;
    gardenId: string;
    name: string;
    nameNormalized: string;
    originXInches: number;
    originYInches: number;
    lengthInches: number;
    widthInches: number;
  };

  const bedRows = new Map<string, BedRow>();
  const plantingRows = new Map<string, PlantingRow>();
  const areaRows = new Map<string, AreaRow>();
  let seq = 0;

  function withPlant(row: PlantingRow) {
    const plant = plants.get(row.plantId)!;
    return { ...plant, ...row };
  }

  const membershipRepo = {
    async get(gId: string, userId: string) {
      return memberships.get(`${gId}:${userId}`) ?? null;
    },
  };

  const bedRepo = {
    async listByGarden(gId: string) {
      return [...bedRows.values()]
        .filter((b) => b.gardenId === gId)
        .sort((a, b) => a.name.localeCompare(b.name));
    },
    async setGeometry(gId: string, id: string, geo: LayoutPutDto['beds'][0]) {
      const row = bedRows.get(id);
      if (!row || row.gardenId !== gId) return null;
      row.originXInches = geo.originXInches;
      row.originYInches = geo.originYInches;
      row.lengthInches = geo.lengthInches;
      row.widthInches = geo.widthInches;
      row.orientation = geo.orientation;
      row.updatedAt = new Date();
      return row;
    },
    async clearGeometry(gId: string, id: string) {
      const row = bedRows.get(id);
      if (!row || row.gardenId !== gId) return null;
      row.originXInches = null;
      row.originYInches = null;
      row.lengthInches = null;
      row.widthInches = null;
      row.orientation = 0;
      row.updatedAt = new Date();
      return row;
    },
  };

  const plantingRepo = {
    async listAllForLayout(gId: string) {
      // Newest first, ties by id, as PlantingRepository orders them: plantings
      // added in the same millisecond must not come back in a different order.
      return [...plantingRows.values()]
        .filter((r) => r.gardenId === gId)
        .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime() || b.id.localeCompare(a.id))
        .map(withPlant);
    },
    async setPlacement(
      gId: string,
      id: string,
      placement: { bedId: string; xInches: number; yInches: number },
    ) {
      const row = plantingRows.get(id);
      if (!row || row.gardenId !== gId) return null;
      row.bedId = placement.bedId;
      row.layoutXInches = placement.xInches;
      row.layoutYInches = placement.yInches;
      row.updatedAt = new Date();
      return row;
    },
    async clearLayoutCoords(gId: string, id: string) {
      const row = plantingRows.get(id);
      if (!row || row.gardenId !== gId) return null;
      row.layoutXInches = null;
      row.layoutYInches = null;
      row.updatedAt = new Date();
      return row;
    },
    async clearPlacement(gId: string, id: string) {
      const row = plantingRows.get(id);
      if (!row || row.gardenId !== gId) return null;
      row.bedId = null;
      row.layoutXInches = null;
      row.layoutYInches = null;
      row.updatedAt = new Date();
      return row;
    },
  };

  const areaRepo = {
    async listByGarden(gId: string) {
      return [...areaRows.values()]
        .filter((a) => a.gardenId === gId)
        .sort((a, b) => a.name.localeCompare(b.name));
    },
    async getInGarden(gId: string, id: string) {
      const row = areaRows.get(id);
      return row && row.gardenId === gId ? row : null;
    },
    async findByNormalizedName(gId: string, nameNormalized: string) {
      return (
        [...areaRows.values()].find(
          (a) => a.gardenId === gId && a.nameNormalized === nameNormalized,
        ) ?? null
      );
    },
    async upsert(
      gId: string,
      input: {
        id: string;
        name: string;
        nameNormalized: string;
        originXInches: number;
        originYInches: number;
        lengthInches: number;
        widthInches: number;
      },
    ) {
      const row: AreaRow = { gardenId: gId, ...input };
      areaRows.set(row.id, row);
      return row;
    },
    async delete(gId: string, id: string) {
      const row = areaRows.get(id);
      if (!row || row.gardenId !== gId) return false;
      areaRows.delete(id);
      return true;
    },
  };

  const soilTests = { areas: new Map<string, SoilTestDto>(), beds: new Map<string, SoilTestDto>() };
  /** The property's typed areas; a bed in none of them counts as in a vegetable garden. */
  const plantingAreas: { id: string; kind: string }[] = [];
  const service = new LayoutService(
    membershipRepo as never,
    plantingRepo as never,
    bedRepo as never,
    areaRepo as never,
    {
      currentYear: async () => new Date().getUTCFullYear(),
      layoutAdvice: async () => ({ prior: [], pests: [], pairs: [] }),
    },
    { latestByGarden: async () => soilTests },
    { listByGarden: async () => plantingAreas },
    // In memory there is nothing to roll back; the db specs test that.
    (work) => work({ beds: bedRepo, plantings: plantingRepo, areas: areaRepo } as never),
  );

  function addBed(name: string, id?: string) {
    const now = new Date();
    const row: BedRow = {
      id: id ?? `bed-${++seq}`,
      gardenId,
      name,
      originXInches: null,
      originYInches: null,
      lengthInches: null,
      widthInches: null,
      orientation: 0,
      createdAt: now,
      updatedAt: now,
    };
    bedRows.set(row.id, row);
    return row;
  }

  function addPlanting(
    plantId: string,
    bedId: string | null = null,
    tree?: { life: string; rootstock: string | null; spacingFeet?: number },
  ) {
    const now = new Date();
    const row: PlantingRow = {
      id: `planting-${++seq}`,
      gardenId,
      plantId,
      bedId,
      layoutXInches: null,
      layoutYInches: null,
      startMethod: 'direct_seed',
      indoorStartedOn: null,
      ...tree,
      createdAt: now,
      updatedAt: now,
    };
    plantingRows.set(row.id, row);
    return row;
  }

  return {
    service,
    ownerId,
    viewerId,
    strangerId,
    gardenId,
    addBed,
    addPlanting,
    soilTests,
    plantingAreas,
    plantings: plantingRepo,
    tomato,
    basil,
    unknown,
    maple,
  };
}
