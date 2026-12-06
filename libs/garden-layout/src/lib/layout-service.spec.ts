import { describe, expect, it, onTestFinished, vi } from 'vitest';
import { plantingFootprintRadius } from './footprint';
import { createLayoutMemory } from './test-memory';

describe('LayoutService beds', () => {
  it('lists unsized beds with null geometry and persists a beds-only PUT', async () => {
    const mem = createLayoutMemory();
    const a = mem.addBed('Raised bed 1');
    mem.addBed('Patio pots');
    const empty = await mem.service.get(mem.ownerId, mem.gardenId);
    expect(empty.beds).toHaveLength(2);
    expect(empty.beds.every((b) => b.geometry === null)).toBe(true);

    const saved = await mem.service.put(mem.ownerId, mem.gardenId, {
      beds: [
        {
          id: a.id,
          originXInches: 0,
          originYInches: 0,
          lengthInches: 96,
          widthInches: 48,
          orientation: 0,
        },
      ],
      areas: [],
      placements: [],
    });
    expect(saved.beds.find((b) => b.id === a.id)?.geometry?.lengthInches).toBe(96);
    expect(saved.beds.find((b) => b.name === 'Patio pots')?.geometry).toBeNull();
  });

  it('plans this season or the next, and says which (ADR 0040)', async () => {
    const mem = createLayoutMemory();
    const year = new Date().getUTCFullYear();
    expect(await mem.service.get(mem.ownerId, mem.gardenId)).toMatchObject({
      seasonYear: year,
      currentSeasonYear: year,
    });
    expect(await mem.service.get(mem.ownerId, mem.gardenId, year + 1)).toMatchObject({
      seasonYear: year + 1,
      currentSeasonYear: year,
    });
    for (const bad of [year - 1, year + 2]) {
      await expect(mem.service.get(mem.ownerId, mem.gardenId, bad)).rejects.toMatchObject({
        message: 'Plan this season or the next one',
      });
      await expect(
        mem.service.put(mem.ownerId, mem.gardenId, { beds: [], areas: [], placements: [] }, bad),
      ).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });
    }
  });

  it('omitting a bed from PUT keeps geometry (unsized beds are not recreated)', async () => {
    const mem = createLayoutMemory();
    const a = mem.addBed('East');
    await mem.service.put(mem.ownerId, mem.gardenId, {
      beds: [
        {
          id: a.id,
          originXInches: 0,
          originYInches: 0,
          lengthInches: 48,
          widthInches: 24,
          orientation: 90,
        },
      ],
      areas: [],
      placements: [],
    });
    const kept = await mem.service.put(mem.ownerId, mem.gardenId, {
      beds: [],
      areas: [],
      placements: [],
    });
    expect(kept.beds[0]?.name).toBe('East');
    expect(kept.beds[0]?.geometry?.lengthInches).toBe(48);
  });

  it('last PUT wins and refuses viewers and non-members', async () => {
    const mem = createLayoutMemory();
    const a = mem.addBed('East');
    const body = {
      beds: [
        {
          id: a.id,
          originXInches: 0,
          originYInches: 0,
          lengthInches: 40,
          widthInches: 20,
          orientation: 0 as const,
        },
      ],
      areas: [],
      placements: [],
    };
    await mem.service.put(mem.ownerId, mem.gardenId, body);
    const later = await mem.service.put(mem.ownerId, mem.gardenId, {
      beds: [{ ...body.beds[0]!, lengthInches: 80 }],
      areas: [],
      placements: [],
    });
    expect(later.beds[0]?.geometry?.lengthInches).toBe(80);
    await expect(mem.service.put(mem.viewerId, mem.gardenId, body)).rejects.toMatchObject({
      message: 'Viewers cannot update layout',
    });
    await expect(mem.service.get(mem.strangerId, mem.gardenId)).rejects.toMatchObject({
      message: 'Garden not found',
    });
  });
});

describe('LayoutService placements', () => {
  it('checks a tree against its own spacing, set by its rootstock, not the crop’s', async () => {
    const mem = createLayoutMemory();
    const bed = mem.addBed('Tree');
    // The catalog says 36 in; on its dwarfing rootstock this tree needs 24.
    const tree = mem.addPlanting('plant-maple', null, {
      life: 'tree',
      rootstock: 'Small',
      spacingFeet: 2,
    });
    const put = {
      beds: [
        {
          id: bed.id,
          originXInches: 0,
          originYInches: 0,
          lengthInches: 24,
          widthInches: 24,
          orientation: 0 as const,
        },
      ],
      areas: [],
      placements: [{ plantingId: tree.id, bedId: bed.id, xInches: 12, yInches: 12 }],
    };
    const saved = await mem.service.put(mem.ownerId, mem.gardenId, put);
    expect(saved.plantings.find((p) => p.id === tree.id)?.spacingInches).toBe(24);
  });

  it('refuses a blocking spacing PUT and leaves the last valid snapshot', async () => {
    const mem = createLayoutMemory();
    const bed = mem.addBed('East');
    const a = mem.addPlanting(mem.tomato.id);
    const b = mem.addPlanting(mem.tomato.id);
    const valid = {
      beds: [
        {
          id: bed.id,
          originXInches: 0,
          originYInches: 0,
          lengthInches: 96,
          widthInches: 48,
          orientation: 0 as const,
        },
      ],
      areas: [],
      placements: [
        { plantingId: a.id, bedId: bed.id, xInches: 24, yInches: 24 },
        { plantingId: b.id, bedId: bed.id, xInches: 60, yInches: 24 },
      ],
    };
    await mem.service.put(mem.ownerId, mem.gardenId, valid);
    await expect(
      mem.service.put(mem.ownerId, mem.gardenId, {
        ...valid,
        areas: [],
        placements: [
          { plantingId: a.id, bedId: bed.id, xInches: 20, yInches: 20 },
          { plantingId: b.id, bedId: bed.id, xInches: 30, yInches: 20 },
        ],
      }),
    ).rejects.toMatchObject({ message: 'Layout has spacing or fit problems', httpStatus: 422 });
    const after = await mem.service.get(mem.ownerId, mem.gardenId);
    expect(after.plantings.find((p) => p.id === a.id)?.placement?.xInches).toBe(24);
    expect(after.plantings.find((p) => p.id === b.id)?.placement?.xInches).toBe(60);
  });

  it('never blocks a saved layout that a catalog update made too close', async () => {
    const mem = createLayoutMemory();
    const bed = mem.addBed('East');
    const a = mem.addPlanting(mem.tomato.id);
    const b = mem.addPlanting(mem.tomato.id);
    const layout = {
      beds: [
        {
          id: bed.id,
          originXInches: 0,
          originYInches: 0,
          lengthInches: 96,
          widthInches: 48,
          orientation: 0 as const,
        },
      ],
      areas: [],
      placements: [
        { plantingId: a.id, bedId: bed.id, xInches: 24, yInches: 24 },
        { plantingId: b.id, bedId: bed.id, xInches: 60, yInches: 24 },
      ],
    };
    await mem.service.put(mem.ownerId, mem.gardenId, layout);
    // A new catalog release widens tomato spacing from 24 to 40 inches.
    mem.tomato.spacingInches = 40;
    onTestFinished(() => {
      mem.tomato.spacingInches = 24;
    });

    const flags = (await mem.service.get(mem.ownerId, mem.gardenId)).flags;
    expect(flags).toContainEqual({
      kind: 'spacing',
      // Newest planting first, as the repository lists them.
      plantingIds: [b.id, a.id],
      blocking: false,
      message: 'Closer than recommended',
    });
    await expect(mem.service.put(mem.ownerId, mem.gardenId, layout)).resolves.toBeTruthy();
    // Moving one of them is a new placement: it follows the new spacing.
    await expect(
      mem.service.put(mem.ownerId, mem.gardenId, {
        ...layout,
        placements: [layout.placements[0]!, { ...layout.placements[1]!, xInches: 62 }],
      }),
    ).rejects.toMatchObject({ httpStatus: 422 });
  });

  it('sets bedId on place, keeps bedId when omitted (unplace coords only), and treats same variety as two placements', async () => {
    const mem = createLayoutMemory();
    const bed = mem.addBed('East');
    const a = mem.addPlanting(mem.tomato.id);
    const b = mem.addPlanting(mem.tomato.id);
    const body = {
      beds: [
        {
          id: bed.id,
          originXInches: 0,
          originYInches: 0,
          lengthInches: 96,
          widthInches: 48,
          orientation: 0 as const,
        },
      ],
      areas: [],
      placements: [
        { plantingId: a.id, bedId: bed.id, xInches: 24, yInches: 24 },
        { plantingId: b.id, bedId: bed.id, xInches: 60, yInches: 24 },
      ],
    };
    const placed = await mem.service.put(mem.ownerId, mem.gardenId, body);
    expect(placed.plantings.filter((p) => p.plantId === mem.tomato.id)).toHaveLength(2);
    expect(placed.plantings.every((p) => p.bedId === bed.id)).toBe(true);

    const unplaced = await mem.service.put(mem.ownerId, mem.gardenId, {
      beds: body.beds,
      areas: [],
      placements: [body.placements[0]!],
    });
    const stillA = unplaced.plantings.find((p) => p.id === a.id);
    const stillB = unplaced.plantings.find((p) => p.id === b.id);
    expect(stillA?.bedId).toBe(bed.id);
    expect(stillA?.placement?.xInches).toBe(24);
    expect(stillB?.bedId).toBe(bed.id);
    expect(stillB?.placement).toBeNull();
  });
});

describe('LayoutService areas', () => {
  const area = {
    id: '11111111-1111-4111-8111-111111111111',
    name: 'Path',
    originXInches: 0,
    originYInches: 0,
    lengthInches: 48,
    widthInches: 24,
  };

  it('upserts areas, refuses empty and duplicate names, and deletes immediately', async () => {
    const mem = createLayoutMemory();
    const saved = await mem.service.put(mem.ownerId, mem.gardenId, {
      beds: [],
      areas: [area],
      placements: [],
    });
    expect(saved.areas).toHaveLength(1);
    expect(saved.areas[0]?.name).toBe('Path');

    await expect(
      mem.service.put(mem.ownerId, mem.gardenId, {
        beds: [],
        areas: [{ ...area, name: '   ' }],
        placements: [],
      }),
    ).rejects.toMatchObject({ message: 'Area name is required' });

    await expect(
      mem.service.put(mem.ownerId, mem.gardenId, {
        beds: [],
        areas: [
          area,
          {
            ...area,
            id: '22222222-2222-4222-8222-222222222222',
            originYInches: 30,
          },
        ],
        placements: [],
      }),
    ).rejects.toMatchObject({
      message: 'That garden already has an area with that name',
      httpStatus: 409,
    });

    await mem.service.deleteArea(mem.ownerId, mem.gardenId, area.id);
    const after = await mem.service.get(mem.ownerId, mem.gardenId);
    expect(after.areas).toHaveLength(0);

    await expect(mem.service.deleteArea(mem.viewerId, mem.gardenId, area.id)).rejects.toMatchObject(
      {
        message: 'Viewers cannot update layout',
      },
    );
    await expect(
      mem.service.deleteArea(mem.strangerId, mem.gardenId, area.id),
    ).rejects.toMatchObject({
      message: 'Garden not found',
    });
  });
});

describe('LayoutService load path', () => {
  it('joins plantings once on GET and derives canopy from spacing', async () => {
    const mem = createLayoutMemory();
    const bed = mem.addBed('North bed');
    const planting = mem.addPlanting(mem.tomato.id);
    await mem.service.put(mem.ownerId, mem.gardenId, {
      beds: [
        {
          id: bed.id,
          originXInches: 0,
          originYInches: 0,
          lengthInches: 96,
          widthInches: 48,
          orientation: 0,
        },
      ],
      areas: [],
      placements: [{ plantingId: planting.id, bedId: bed.id, xInches: 12, yInches: 12 }],
    });
    const spy = vi.spyOn(mem.plantings, 'listAllForLayout');
    const getById = vi.fn();
    (mem.plantings as { getById?: () => Promise<unknown> }).getById = getById;
    const layout = await mem.service.get(mem.ownerId, mem.gardenId);
    expect(spy).toHaveBeenCalledTimes(1);
    expect(getById).not.toHaveBeenCalled();
    const row = layout.plantings.find((p) => p.id === planting.id);
    expect(row?.spacingInches).toBe(mem.tomato.spacingInches);
    expect(plantingFootprintRadius(row?.spacingInches ?? null)).toBe(
      plantingFootprintRadius(mem.tomato.spacingInches),
    );
  });
});

describe('LayoutService soil', () => {
  it('gives beds and areas their latest soil tests and plantings their crop pH range', async () => {
    const mem = createLayoutMemory();
    const north = mem.addBed('North bed');
    const south = mem.addBed('South bed');
    mem.addPlanting(mem.tomato.id, north.id);
    mem.addPlanting(mem.basil.id, north.id);
    const test = {
      id: 't1',
      areaId: null,
      bedId: north.id,
      testedOn: '2026-04-01',
      lab: null,
      ph: 7.4,
      organicMatterPct: null,
      nitrogen: null,
      phosphorus: null,
      potassium: null,
      recommendations: null,
    };
    const areaTest = { ...test, id: 't2', areaId: 'veg', bedId: null, ph: 6.4 };
    mem.soilTests.beds.set(north.id, test);
    mem.soilTests.areas.set('veg', areaTest);
    const layout = await mem.service.get(mem.ownerId, mem.gardenId);
    expect(layout.beds.find((b) => b.id === north.id)?.soilTest).toEqual(test);
    expect(layout.beds.find((b) => b.id === south.id)?.soilTest).toBeNull();
    expect(layout.areaSoilTests).toEqual([areaTest]);
    expect(layout.plantings.map((p) => [p.commonName, p.soilPh])).toEqual(
      expect.arrayContaining([
        ['Cherry Tomato', { min: 6.2, max: 6.8 }],
        ['Sweet Basil', null],
      ]),
    );
  });

  it('gives a tree its rootstock and the crop’s rootstocks to choose from, and other plantings none', async () => {
    const mem = createLayoutMemory();
    const tree = mem.addPlanting('plant-maple', null, { life: 'tree', rootstock: 'Small' });
    mem.addPlanting(mem.tomato.id);
    const layout = await mem.service.get(mem.ownerId, mem.gardenId);
    const maple = layout.plantings.find((p) => p.id === tree.id);
    expect(maple).toMatchObject({
      rootstock: 'Small',
      rootstockSpacingInches: { dwarf: 24, semiDwarf: null, standard: null },
      namedRootstocks: [expect.objectContaining({ name: 'Small', support: 'young' })],
    });
    const tomato = layout.plantings.find((p) => p.commonName === 'Cherry Tomato');
    expect(tomato).not.toHaveProperty('namedRootstocks');
  });
});
