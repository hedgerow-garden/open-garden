import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { BUNDLED_CATALOG, DatasetReleaseProvider } from './dataset-release-provider';

const dirs: string[] = [];
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

const tomato = {
  id: 'tomato',
  names: { en: 'Tomato' },
  scientificName: 'Solanum lycopersicum',
  family: 'solanaceae',
  habit: 'herbaceous',
  use: 'vegetable',
  lifeCycle: 'annual',
  sun: 'full',
  water: 'moderate',
  feeding: 'heavy',
  spacingCm: { inRow: 50, betweenRows: 90 },
  windows: {
    indoorStart: { frost: 'last', weeksEarliest: -8, weeksLatest: -6 },
    transplant: { frost: 'last', weeksEarliest: 1, weeksLatest: 3 },
  },
  daysToMaturity: { min: 55, max: 85 },
  varieties: [
    {
      id: 'tomato-cherry',
      name: 'Cherry',
      daysToMaturity: { min: 55, max: 65 },
      spacingCm: { inRow: 45 },
    },
  ],
  sources: [{ source: 'hand-curation' }],
};

function catalog(crops: unknown[], extra: Record<string, unknown> = {}) {
  return {
    version: '0.1.0',
    license: 'CC0-1.0',
    units: { length: 'cm', temperature: 'C' },
    crops,
    ...extra,
  };
}

const sha = (json: string | Buffer) => createHash('sha256').update(json).digest('hex');

function tempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'og-catalog-'));
  dirs.push(dir);
  return dir;
}

/** Writes the catalog; its SHA-256 is returned so a test can pin it. */
function write(content: unknown): { file: string; sha256: string } {
  const file = join(tempDir(), 'open-garden-catalog-0.1.0.json');
  const json = JSON.stringify(content);
  writeFileSync(file, json);
  return { file, sha256: sha(json) };
}

/** A provider for a test catalog, trusted by pinning its hash. */
function pinned(content: unknown): DatasetReleaseProvider {
  const { file, sha256 } = write(content);
  return new DatasetReleaseProvider(file, [sha256]);
}

describe('DatasetReleaseProvider', () => {
  it('maps a crop and each variety to catalog plants keyed by dataset id', async () => {
    const { items } = await pinned(catalog([tomato])).listPage();
    expect(items.map((p) => [p.varietyKey, p.commonName, p.cultivar])).toEqual([
      ['dataset:tomato', 'Tomato', null],
      ['dataset:tomato-cherry', 'Tomato', 'Cherry'],
    ]);
    const [crop, cherry] = items;
    expect(crop).toMatchObject({
      externalId: 'tomato',
      species: 'Solanum lycopersicum',
      plantType: 'vegetable',
      // An annual needs no winter hardiness.
      zoneMin: 1,
      zoneMax: 13,
      sunRequirements: 'Full sun',
      waterNeeds: 'Moderate',
      waterIntervalDays: 7,
      fertilizeIntervalDays: 14,
      daysToMaturity: 55,
      spacingInches: 20, // 50 cm
      growingGuidance: {
        indoorStart: { frostAnchor: 'last', weeksEarliest: -8, weeksLatest: -6 },
        outdoorSow: null,
        transplant: { frostAnchor: 'last', weeksEarliest: 1, weeksLatest: 3 },
      },
    });
    expect(cherry).toMatchObject({ daysToMaturity: 55, spacingInches: 18 }); // 45 cm
  });

  it('leaves the fertilize interval unset when a release has no feeding class', async () => {
    const noFeeding = { ...tomato, feeding: undefined }; // dropped when written as JSON
    const { items } = await pinned(catalog([noFeeding])).listPage();
    expect(items[0]?.fertilizeIntervalDays).toBeNull();
  });

  it('reads the temperatures a crop grows and is sown in, when the release has them', async () => {
    const warm = {
      ...tomato,
      temperatureC: { min: 10, optimal: 24, max: 35 },
      minSoilTemperatureC: 16,
    };
    const { items } = await pinned(
      catalog([warm, { ...tomato, id: 'plain', varieties: [] }]),
    ).listPage();
    expect(items[0]?.sowingTemperature).toEqual({ minC: 10, maxC: 35, minSoilC: 16 });
    expect(items.find((p) => p.externalId === 'plain')?.sowingTemperature).toBeNull();
  });

  it('reads soil pH and a fall sowing, when the release has them', async () => {
    const lettuce = {
      ...tomato,
      id: 'lettuce',
      varieties: [],
      soilPh: { min: 6, max: 7 },
      windows: {
        directSow: { frost: 'last', weeksEarliest: -4, weeksLatest: 2 },
        fallSow: { frost: 'first', weeksEarliest: -8, weeksLatest: -4, minZone: 8 },
      },
    };
    const { items } = await pinned(catalog([lettuce, { ...tomato, varieties: [] }])).listPage();
    expect(items[0]).toMatchObject({
      soilPh: { min: 6, max: 7 },
      growingGuidance: {
        fallSow: { frostAnchor: 'first', weeksEarliest: -8, weeksLatest: -4, minZone: 8 },
      },
    });
    expect(items[1]).toMatchObject({ soilPh: null, growingGuidance: { fallSow: null } });
  });

  it('reads crop coefficients, with stage lengths when the release has them', async () => {
    const withStages = {
      ...tomato,
      varieties: [],
      cropCoefficients: {
        initial: 0.6,
        mid: 1.15,
        end: 0.8,
        stageDays: { initial: 35, development: 40, mid: 50, late: 30 },
      },
    };
    const kcOnly = {
      ...tomato,
      id: 'mint',
      varieties: [],
      cropCoefficients: { initial: 0.6, mid: 1.15, end: 1.1 },
    };
    const plain = { ...tomato, id: 'basil', varieties: [] };
    const { items } = await pinned(catalog([withStages, kcOnly, plain])).listPage();
    expect(items[0]?.cropCoefficients).toEqual(withStages.cropCoefficients);
    expect(items[1]?.cropCoefficients).toEqual({
      initial: 0.6,
      mid: 1.15,
      end: 1.1,
      stageDays: null,
    });
    expect(items[2]?.cropCoefficients).toBeNull();
  });

  it('reads companion pairs and each plant’s crop, skipping pairs it cannot read', async () => {
    const pair = {
      crops: ['tomato', 'basil'],
      kind: 'helps',
      benefits: ['deters-pests'],
      evidence: 'research',
      reason: 'Fewer thrips.',
      shownIn: [{ where: 'Iowa', zones: { min: 5, max: 5 } }, { where: 'Greenhouse' }],
      reference: 'A study',
      source: 'hand-curation',
    };
    const provider = pinned(
      catalog([tomato], { companions: [pair, { ...pair, kind: 'pollinates' }] }),
    );
    expect(await provider.companions()).toEqual([
      {
        crops: ['tomato', 'basil'],
        kind: 'helps',
        benefits: ['deters-pests'],
        evidence: 'research',
        reason: 'Fewer thrips.',
        reference: 'A study',
        shownIn: [
          { where: 'Iowa', zones: { min: 5, max: 5 } },
          { where: 'Greenhouse', zones: null },
        ],
      },
    ]);
    // A variety belongs to its crop.
    const { items } = await provider.listPage();
    expect(items.map((p) => [p.externalId, p.cropId])).toEqual([
      ['tomato', 'tomato'],
      ['tomato-cherry', 'tomato'],
    ]);
    expect(await pinned(catalog([tomato])).companions()).toEqual([]);
  });

  it('reads pests with their regions, keeping products out of the shared part', async () => {
    const pest = {
      id: 'aphids',
      names: { en: 'Aphids' },
      kind: 'insect',
      crops: ['tomato'],
      signs: 'Curled leaves.',
      scout: { stages: ['seedling'] },
      controls: { physical: ['Hose them off.'], organic: ['Not here.'] },
      occursIn: { countries: ['US'] },
      regions: [
        {
          where: 'Minnesota, USA',
          country: 'US',
          zones: { min: 3, max: 5 },
          when: 'Spring.',
          controls: { organic: ['Insecticidal soap.'] },
          reference: 'A guide',
        },
      ],
    };
    const provider = pinned(catalog([tomato], { pests: [pest, { ...pest, kind: 'virus' }] }));
    const pests = await provider.pests();
    expect(pests).toHaveLength(1);
    expect(pests[0]).toMatchObject({
      name: 'Aphids',
      aliases: [],
      scientificName: null,
      scoutStages: ['seedling'],
      controls: { physical: ['Hose them off.'], organic: [], conventional: [] },
      occursIn: ['US'],
      regions: [{ threshold: null, controls: { organic: ['Insecticidal soap.'], cultural: [] } }],
    });
    expect(await pinned(catalog([tomato])).pests()).toEqual([]);
  });

  it('uses hardiness zones for perennials and leaves them unset when missing', async () => {
    const apple = {
      ...tomato,
      id: 'apple',
      names: { en: 'Apple' },
      use: 'fruit',
      habit: 'tree',
      lifeCycle: 'perennial',
      varieties: [],
      hardinessZones: { min: 3, max: 8 },
      rootstocks: {
        dwarf: { spacingCm: { inRow: 240 } },
        standard: { spacingCm: { inRow: 750 } },
      },
    };
    const rhubarb = {
      ...tomato,
      id: 'rhubarb',
      names: { en: 'Rhubarb' },
      lifeCycle: 'perennial',
      varieties: [],
    };
    const raspberry = {
      ...tomato,
      id: 'raspberry',
      names: { en: 'Raspberry' },
      use: 'fruit',
      habit: 'cane',
      varieties: [],
    };
    const blueberry = {
      ...tomato,
      id: 'blueberry',
      names: { en: 'Blueberry' },
      use: 'fruit',
      habit: 'shrub',
      lifeCycle: 'perennial',
      varieties: [],
      hardinessZones: { min: 4, max: 7 },
    };
    const thyme = { ...tomato, id: 'thyme', use: 'herb', habit: 'shrub', varieties: [] };
    const melon = { ...tomato, id: 'melon', use: 'fruit', habit: 'vine', varieties: [] };
    const grape = {
      ...melon,
      id: 'grape',
      lifeCycle: 'perennial',
      hardinessZones: { min: 4, max: 9 },
    };
    const { items } = await pinned(
      catalog([apple, rhubarb, raspberry, blueberry, thyme, melon, grape]),
    ).listPage();
    expect(
      items.map((p) => [p.externalId, p.plantType, p.zoneMin, p.zoneMax, p.perennial]),
    ).toEqual([
      ['apple', 'tree', 3, 8, true],
      ['rhubarb', 'vegetable', null, null, true],
      ['raspberry', 'cane', 1, 13, false],
      ['blueberry', 'shrub', 4, 7, true],
      // Herbs of any habit are herbs; other fruit goes by habit, and a
      // perennial vine is woody where an annual one is not.
      ['thyme', 'herb', 1, 13, false],
      ['melon', 'fruit', 1, 13, false],
      ['grape', 'vine', 4, 9, true],
    ]);
    expect(items[0]?.rootstockSpacingInches).toEqual({ dwarf: 94, semiDwarf: null, standard: 295 });
    expect(items[1]?.rootstockSpacingInches).toBeNull();
  });

  it("names each plant's family by its common name", async () => {
    const kale = { ...tomato, id: 'kale', family: 'brassicaceae', varieties: [] };
    const families = [
      { id: 'brassicaceae', name: 'Brassicaceae', commonName: 'Cabbage family (kale, broccoli)' },
      { id: 'poaceae', name: 'Poaceae' },
    ];
    const corn = { ...tomato, id: 'corn', family: 'poaceae', varieties: [] };
    const unknown = { ...tomato, id: 'odd', family: 'nosuchfamily', varieties: [] };
    const { items } = await pinned(catalog([kale, corn, unknown], { families })).listPage();
    expect(items.map((p) => p.family)).toEqual(['Cabbage family', 'Poaceae', null]);
  });

  it('searches by name and variety', async () => {
    const provider = pinned(catalog([tomato]));
    expect((await provider.searchByName('cherry')).map((p) => p.externalId)).toEqual([
      'tomato-cherry',
    ]);
    expect(await provider.searchByName('tomato', { limit: 1 })).toHaveLength(1);
  });

  it('ignores fields it does not use, so newer minor releases still import', async () => {
    const provider = pinned(catalog([{ ...tomato, newField: 1 }], { companions: [] }));
    await expect(provider.listPage()).resolves.toBeTruthy();
  });

  it('refuses a file that is not pinned and has no attestation', async () => {
    const { file } = write(catalog([tomato]));
    await expect(new DatasetReleaseProvider(file).listPage()).rejects.toThrow(
      /not the bundled release and has no attestation/,
    );
  });

  it('refuses a file whose attestation is not a valid Sigstore bundle', async () => {
    const { file } = write(catalog([tomato]));
    writeFileSync(`${file}.sigstore.json`, JSON.stringify({ mediaType: 'nope' }));
    await expect(new DatasetReleaseProvider(file).listPage()).rejects.toThrow(
      /attestation does not verify/,
    );
  });

  it('refuses a file that is not a valid catalog', async () => {
    const inches = catalog([tomato], { units: { length: 'in', temperature: 'F' } });
    await expect(pinned(inches).listPage()).rejects.toThrow(/units.length/);
    const noCrops = catalog([], { crops: 'none' });
    await expect(pinned(noCrops).listPage()).rejects.toThrow(/crops/);
  });

  it('skips and counts crops it cannot read, and imports the rest', async () => {
    // A newer minor release may add a habit this app does not know yet.
    const shrubby = { ...tomato, id: 'shrubby', habit: 'subshrub' };
    const page = await pinned(catalog([shrubby, tomato])).listPage();
    expect(page.skipped).toBe(1);
    expect(page.items.map((p) => p.externalId)).toEqual(['tomato', 'tomato-cherry']);
  });

  it('picks up a replaced catalog file without a restart', async () => {
    const lettuce = { ...tomato, id: 'lettuce', names: { en: 'Lettuce' }, varieties: [] };
    const next = JSON.stringify(catalog([tomato, lettuce]));
    const { file, sha256 } = write(catalog([tomato]));
    const provider = new DatasetReleaseProvider(file, [sha256, sha(next)]);
    expect((await provider.listPage()).items).toHaveLength(2);
    writeFileSync(file, next);
    expect((await provider.listPage()).items.map((p) => p.externalId)).toContain('lettuce');
  });
});

describe('the bundled hedgerow-data release', () => {
  const bundled = readFileSync(BUNDLED_CATALOG.file);
  const attestation = readFileSync(`${BUNDLED_CATALOG.file}.sigstore.json`);

  it('is the pinned file and imports every crop', async () => {
    expect(sha(bundled)).toBe(BUNDLED_CATALOG.sha256);
    const { items, skipped } = await new DatasetReleaseProvider().listPage();
    expect(skipped).toBe(0);
    expect(items.map((p) => p.varietyKey)).toEqual(
      expect.arrayContaining([
        'dataset:tomato',
        'dataset:tomato-cherry',
        'dataset:apple',
        'dataset:hot-pepper-jalapeno',
      ]),
    );
    // Frost tolerance comes with each crop and its varieties.
    expect(items.find((p) => p.varietyKey === 'dataset:tomato-cherry')?.frostTolerance).toBe(
      'tender',
    );
    expect(items.find((p) => p.varietyKey === 'dataset:apple')?.frostTolerance).toBe('hardy');
    expect(items.find((p) => p.varietyKey === 'dataset:tomato')?.cropCoefficients).toMatchObject({
      mid: 1.1,
      stageDays: { initial: 35, development: 40, mid: 50, late: 30 },
    });
    const pairs = await new DatasetReleaseProvider().companions();
    expect(pairs.length).toBeGreaterThanOrEqual(31);
    expect(pairs).toContainEqual(
      expect.objectContaining({ crops: ['tomato', 'potato'], kind: 'hinders' }),
    );
    expect(items.find((p) => p.varietyKey === 'dataset:blueberry')?.soilPh).toEqual({
      min: 4.5,
      max: 5.5,
    });
    expect(items.find((p) => p.varietyKey === 'dataset:lettuce')?.growingGuidance?.fallSow).toEqual(
      { frostAnchor: 'first', weeksEarliest: -8, weeksLatest: -4 },
    );
    expect(items.find((p) => p.varietyKey === 'dataset:tomato')?.sowingTemperature).toEqual({
      minC: 10,
      maxC: 35,
      minSoilC: 16,
    });
    // v0.2.3: coefficients for herbs and kale, and borage's soil temperature.
    expect(items.find((p) => p.varietyKey === 'dataset:basil')?.cropCoefficients).toEqual({
      initial: 0.6,
      mid: 1.05,
      end: 1.0,
      stageDays: null,
    });
    expect(items.find((p) => p.varietyKey === 'dataset:borage')?.sowingTemperature?.minSoilC).toBe(
      10,
    );
    // v0.3.0: 32 more vegetables and herbs.
    expect(items.find((p) => p.varietyKey === 'dataset:kohlrabi')?.frostTolerance).toBe('hardy');
    expect(items.find((p) => p.varietyKey === 'dataset:rosemary')?.cropCoefficients?.mid).toBe(1);
    // v0.3.1: fruit and nuts; a perennial vine is woody, and perennials say so.
    expect(items.find((p) => p.varietyKey === 'dataset:grape')?.plantType).toBe('vine');
    expect(items.find((p) => p.varietyKey === 'dataset:hazelnut')?.plantType).toBe('shrub');
    expect(items.find((p) => p.varietyKey === 'dataset:asparagus')?.perennial).toBe(true);
    expect(items.find((p) => p.varietyKey === 'dataset:fig')?.soilPh).toEqual({ min: 6, max: 6.5 });
    // v0.3.2: pests, each with guidance by region and no products in the shared part.
    const pests = await new DatasetReleaseProvider().pests();
    expect(pests.length).toBeGreaterThanOrEqual(26);
    expect(pests.every((p) => p.regions.length > 0 && p.controls.organic.length === 0)).toBe(true);
    expect(pests.find((p) => p.id === 'colorado-potato-beetle')?.crops).toContain('potato');
    // v0.4.0: a fall sowing names the coldest zone it works in; quince and others join.
    expect(
      items.find((p) => p.varietyKey === 'dataset:fava-bean')?.growingGuidance?.fallSow,
    ).toEqual({ frostAnchor: 'first', weeksEarliest: -7, weeksLatest: -3, minZone: 8 });
    expect(items.find((p) => p.varietyKey === 'dataset:quince')?.plantType).toBe('tree');
    // Named rootstocks, by size class, with what each asks of the household.
    const apple = items.find((p) => p.varietyKey === 'dataset:apple');
    expect(apple?.namedRootstocks).toContainEqual(
      expect.objectContaining({ id: 'm9', name: 'M.9', sizeClass: 'dwarf', support: 'always' }),
    );
    expect(items.find((p) => p.varietyKey === 'dataset:fig')?.namedRootstocks).toBeNull();
  });

  it('is accepted on its provenance attestation alone', async () => {
    const file = join(tempDir(), 'open-garden-catalog-0.1.0.json');
    writeFileSync(file, bundled);
    writeFileSync(`${file}.sigstore.json`, attestation);
    expect((await new DatasetReleaseProvider(file, []).listPage()).items.length).toBeGreaterThan(
      50,
    );
  });

  it('refuses a changed file that carries the real attestation', async () => {
    const file = join(tempDir(), 'open-garden-catalog-0.1.0.json');
    writeFileSync(file, bundled.toString('utf8').replace('"Tomato"', '"Tamato"'));
    writeFileSync(`${file}.sigstore.json`, attestation);
    await expect(new DatasetReleaseProvider(file, []).listPage()).rejects.toThrow(
      /attestation does not verify: Catalog attestation is for a different file/,
    );
  });
});
