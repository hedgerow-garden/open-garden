import { describe, expect, it, vi } from 'vitest';
import type { GardenLayoutDto, LayoutPlantingDto } from '@hedgerow/shared-types';
import {
  freshLayoutApplies,
  mergeWaitingTransplants,
  savePlannerDraft,
  type PlannerSaveDeps,
} from './planner-save';

function layout(overrides: Partial<GardenLayoutDto> = {}): GardenLayoutDto {
  return {
    gardenId: 'g1',
    myRole: 'owner',
    beds: [
      {
        id: 'bed-new',
        name: 'East',
        geometry: {
          originXInches: 0,
          originYInches: 0,
          lengthInches: 96,
          widthInches: 48,
          orientation: 0,
        },
      },
    ],
    areas: [],
    plantings: [
      {
        id: 'seed-new',
        plantId: 'plant',
        commonName: 'Tomato',
        species: 'Solanum',
        cultivar: null,
        plantType: 'vegetable',
        status: 'active',
        bedId: 'bed-new',
        spacingInches: 24,
        startMethod: 'direct_seed',
        indoorStartedOn: null,
        placement: { plantingId: 'seed-new', bedId: 'bed-new', xInches: 24, yInches: 24 },
      },
    ],
    flags: [],
    ...overrides,
  };
}

/** The layout as last saved: no beds yet, and a sown plant the draft has removed. */
function before(): GardenLayoutDto {
  return layout({
    beds: [],
    plantings: [{ ...layout().plantings[0]!, id: 'old-seed', bedId: null, placement: null }],
  });
}

function deps(overrides: Partial<PlannerSaveDeps> = {}): PlannerSaveDeps & {
  createBed: ReturnType<typeof vi.fn>;
  deleteBed: ReturnType<typeof vi.fn>;
  createPlanting: ReturnType<typeof vi.fn>;
  deletePlanting: ReturnType<typeof vi.fn>;
  patchPlanting: ReturnType<typeof vi.fn>;
  putLayout: ReturnType<typeof vi.fn>;
} {
  const saved = layout({
    beds: [{ id: 'bed-new', name: 'East', geometry: layout().beds[0]!.geometry }],
  });
  return {
    createBed: vi.fn(async () => undefined),
    deleteBed: vi.fn(async () => undefined),
    createPlanting: vi.fn(async () => undefined),
    deletePlanting: vi.fn(async () => undefined),
    patchPlanting: vi.fn(async () => undefined),
    putLayout: vi.fn(async () => saved),
    ...overrides,
  } as never;
}

describe('savePlannerDraft', () => {
  it('posts new beds, then new direct seeds, then PUT, then deletes removed seeds', async () => {
    const order: string[] = [];
    const d = deps({
      createBed: vi.fn(async () => {
        order.push('bed');
      }),
      createPlanting: vi.fn(async () => {
        order.push('seed');
      }),
      putLayout: vi.fn(async () => {
        order.push('put');
        return layout();
      }),
      deletePlanting: vi.fn(async () => {
        order.push('del');
      }),
    });
    await savePlannerDraft(layout(), before(), d);
    expect(order).toEqual(['bed', 'seed', 'put', 'del']);
    expect(d.deletePlanting).toHaveBeenCalledWith('old-seed');
  });

  it('saves a tree’s new rootstock and spacing before the bed resized for it', async () => {
    const tree = { ...layout().plantings[0]!, life: 'tree' as const, spacingInches: 300 };
    const saved = layout({ plantings: [{ ...tree, rootstock: 'Standard', spacingFeet: 25 }] });
    const draft = layout({ plantings: [{ ...tree, rootstock: 'M.9', spacingFeet: 8 }] });
    const order: string[] = [];
    const d = deps({
      patchPlanting: vi.fn(async () => {
        order.push('patch');
      }),
      putLayout: vi.fn(async () => {
        order.push('put');
        return draft;
      }),
    });
    await savePlannerDraft(draft, saved, d);
    expect(order).toEqual(['patch', 'put']);
    expect(d.patchPlanting).toHaveBeenCalledWith('seed-new', { rootstock: 'M.9', spacingFeet: 8 });
  });

  it('creates every new bed before any direct seed', async () => {
    let bedsStarted = 0;
    let releaseBed: () => void = () => undefined;
    const bedGate = new Promise<void>((resolve) => {
      releaseBed = resolve;
    });
    const d = deps({
      createBed: vi.fn(async () => {
        bedsStarted += 1;
        await bedGate;
      }),
    });
    const draft = layout({
      beds: [layout().beds[0]!, { ...layout().beds[0]!, id: 'bed-2', name: 'West' }],
    });
    const pending = savePlannerDraft(draft, before(), d);
    await vi.waitFor(() => {
      expect(bedsStarted).toBe(2);
    });
    expect(d.createPlanting).not.toHaveBeenCalled();
    expect(d.putLayout).not.toHaveBeenCalled();
    releaseBed();
    await pending;
    expect(d.createBed).toHaveBeenCalledTimes(2);
    expect(d.putLayout).toHaveBeenCalledTimes(1);
  });

  it('compensating-deletes posted beds and direct seeds when PUT fails', async () => {
    const d = deps({
      putLayout: vi.fn(async () => {
        throw new Error('PUT failed');
      }),
    });
    await expect(savePlannerDraft(layout(), before(), d)).rejects.toThrow('PUT failed');
    expect(d.deletePlanting).toHaveBeenCalledWith('seed-new');
    expect(d.deleteBed).toHaveBeenCalledWith('bed-new');
    expect(d.deletePlanting).not.toHaveBeenCalledWith('old-seed');
  });

  it('refuses a blocking layout before any POST', async () => {
    const crowded = layout({
      plantings: [
        layout().plantings[0]!,
        {
          ...layout().plantings[0]!,
          id: 'seed-2',
          placement: { plantingId: 'seed-2', bedId: 'bed-new', xInches: 26, yInches: 24 },
        },
      ],
    });
    const d = deps();
    await expect(savePlannerDraft(crowded, before(), d)).rejects.toMatchObject({
      message: 'Layout has spacing or fit problems',
    });
    expect(d.createBed).not.toHaveBeenCalled();
    expect(d.putLayout).not.toHaveBeenCalled();
  });

  it('saves a layout whose problems were already saved (a catalog update widened spacing)', async () => {
    const crowded = layout({
      plantings: [
        layout().plantings[0]!,
        {
          ...layout().plantings[0]!,
          id: 'seed-2',
          placement: { plantingId: 'seed-2', bedId: 'bed-new', xInches: 26, yInches: 24 },
        },
      ],
    });
    const d = deps();
    await savePlannerDraft(crowded, crowded, d);
    expect(d.putLayout).toHaveBeenCalledTimes(1);
  });
});

describe('freshLayoutApplies', () => {
  it('keeps a change made while the fresh layout loaded, and unsaved edits', () => {
    const cached = { beds: ['Raised bed 1'] };
    const renamed = { beds: ['North bed'] };
    expect(freshLayoutApplies(cached, cached, false)).toBe(true);
    expect(freshLayoutApplies(cached, renamed, false)).toBe(false);
    expect(freshLayoutApplies(cached, cached, true)).toBe(false);
  });
});

describe('mergeWaitingTransplants', () => {
  const waiting = (id: string): LayoutPlantingDto => ({
    id,
    plantId: 'plant',
    commonName: 'Tomato',
    species: 'Solanum',
    cultivar: 'Cherry',
    plantType: 'vegetable',
    status: 'active',
    bedId: null,
    spacingInches: 24,
    startMethod: 'transplant',
    indoorStartedOn: '2026-03-01',
    placement: null,
  });

  it('adds new waiting transplants and drops ones removed on the server', () => {
    const draft = [
      layout().plantings[0]!,
      waiting('old'),
      {
        ...waiting('placed'),
        bedId: 'bed-new',
        placement: { plantingId: 'placed', bedId: 'bed-new', xInches: 12, yInches: 12 },
      },
    ];
    const next = mergeWaitingTransplants(draft, [waiting('new')]);
    expect(next.map((p) => p.id)).toEqual(['new', 'seed-new', 'placed']);
  });

  it('keeps a seedling in a greenhouse tray, which the loose list leaves out', () => {
    const draft = [waiting('loose'), { ...waiting('in-tray'), trayId: 'tray-1' }];
    expect(mergeWaitingTransplants(draft, [waiting('loose')])).toBe(draft);
  });

  it('returns the same array when nothing changed', () => {
    const draft = [layout().plantings[0]!, waiting('t1')];
    expect(mergeWaitingTransplants(draft, [waiting('t1')])).toBe(draft);
  });
});
