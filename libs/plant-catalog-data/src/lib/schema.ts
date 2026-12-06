import { sql } from 'drizzle-orm';
import {
  pgTable,
  uuid,
  text,
  integer,
  real,
  smallint,
  doublePrecision,
  timestamp,
  date,
  jsonb,
  uniqueIndex,
  index,
  boolean,
  primaryKey,
  check,
} from 'drizzle-orm/pg-core';
import type { NamedRootstockDto, PestControlsDto, PestRegionDto } from '@hedgerow/shared-types';

export const users = pgTable('users', {
  id: uuid('id').defaultRandom().primaryKey(),
  email: text('email').notNull().unique(),
  passwordHash: text('password_hash').notNull(),
  displayName: text('display_name'),
  role: text('role').notNull().default('user'),
  /** The member asked for the daily reminder email. */
  emailDigest: boolean('email_digest').notNull().default(false),
  /** imperial or metric: how this member sees lengths (stored in inches either way). */
  units: text('units').notNull().default('imperial'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

/** A browser or phone a member turned push reminders on for. */
export const pushSubscriptions = pgTable(
  'push_subscriptions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    endpoint: text('endpoint').notNull(),
    p256dh: text('p256dh').notNull(),
    auth: text('auth').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('push_subscriptions_endpoint_uidx').on(t.endpoint),
    index('push_subscriptions_user_id_idx').on(t.userId),
  ],
);

/** One row per member, channel, and day sent, so a reminder goes out once a day. */
export const reminderDeliveries = pgTable(
  'reminder_deliveries',
  {
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    channel: text('channel').notNull(),
    sentOn: date('sent_on').notNull(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.channel, t.sentOn] })],
);

export const sessions = pgTable(
  'sessions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    tokenHash: text('token_hash').notNull().unique(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  // Every sign-in deletes expired sessions; a password change ends a member's others.
  (t) => [
    index('sessions_user_id_idx').on(t.userId),
    index('sessions_expires_at_idx').on(t.expiresAt),
  ],
);

/**
 * One-time password reset links. Only the token's SHA-256 is stored; a row is
 * deleted when its link is used, when a newer one is made, or with the user.
 */
export const passwordResets = pgTable(
  'password_resets',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    tokenHash: text('token_hash').notNull().unique(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('password_resets_user_id_idx').on(t.userId)],
);

export const plants = pgTable(
  'plants',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    varietyKey: text('variety_key').notNull(),
    commonName: text('common_name').notNull(),
    species: text('species').notNull(),
    cultivar: text('cultivar'),
    plantType: text('plant_type').notNull(),
    zoneMin: integer('zone_min').notNull(),
    zoneMax: integer('zone_max').notNull(),
    sunRequirements: text('sun_requirements'),
    waterNeeds: text('water_needs'),
    daysToMaturity: integer('days_to_maturity'),
    spacingInches: integer('spacing_inches'),
    waterIntervalDays: integer('water_interval_days'),
    fertilizeIntervalDays: integer('fertilize_interval_days'),
    dwarfSpacingInches: integer('dwarf_spacing_inches'),
    semiDwarfSpacingInches: integer('semi_dwarf_spacing_inches'),
    standardSpacingInches: integer('standard_spacing_inches'),
    /** Trees only: rootstocks sold under a name, by size class; null if none. */
    namedRootstocks: jsonb('named_rootstocks').$type<NamedRootstockDto[]>(),
    /** Air temperature range for growth and soil temperature to sow, °C (ADR 0025). */
    growMinC: real('grow_min_c'),
    growMaxC: real('grow_max_c'),
    sowSoilMinC: real('sow_soil_min_c'),
    /** The soil pH the crop grows best in. */
    soilPhMin: real('soil_ph_min'),
    soilPhMax: real('soil_ph_max'),
    /** Crop coefficients (Kc) and days per growth stage, after FAO-56. */
    kcInitial: real('kc_initial'),
    kcMid: real('kc_mid'),
    kcEnd: real('kc_end'),
    stageDaysInitial: integer('stage_days_initial'),
    stageDaysDevelopment: integer('stage_days_development'),
    stageDaysMid: integer('stage_days_mid'),
    stageDaysLate: integer('stage_days_late'),
    family: text('family'),
    /** The dataset crop this plant or variety belongs to; companion pairs name crops. */
    cropId: text('crop_id'),
    /** How much frost the crop survives: tender, half-hardy, or hardy. */
    frostTolerance: text('frost_tolerance'),
    /** Lives for years, so a planting of it outlives a season by default. */
    perennial: boolean('perennial').notNull().default(false),
    indoorFrostAnchor: text('indoor_frost_anchor'),
    indoorWeeksEarliest: integer('indoor_weeks_earliest'),
    indoorWeeksLatest: integer('indoor_weeks_latest'),
    sowFrostAnchor: text('sow_frost_anchor'),
    sowWeeksEarliest: integer('sow_weeks_earliest'),
    sowWeeksLatest: integer('sow_weeks_latest'),
    transplantFrostAnchor: text('transplant_frost_anchor'),
    transplantWeeksEarliest: integer('transplant_weeks_earliest'),
    transplantWeeksLatest: integer('transplant_weeks_latest'),
    /** A fall sowing, in weeks from the first frost (always that anchor). */
    fallSowWeeksEarliest: integer('fall_sow_weeks_earliest'),
    fallSowWeeksLatest: integer('fall_sow_weeks_latest'),
    /** The coldest USDA zone where the fall sowing lives through winter; null where any zone will do. */
    fallSowMinZone: integer('fall_sow_min_zone'),
    provider: text('provider'),
    providerExternalId: text('provider_external_id'),
    status: text('status').notNull().default('active'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
    lastSyncedAt: timestamp('last_synced_at', { withTimezone: true }),
  },
  (t) => [
    uniqueIndex('plants_variety_key_uidx').on(t.varietyKey),
    index('plants_plant_type_idx').on(t.plantType),
    index('plants_zone_idx').on(t.zoneMin, t.zoneMax),
  ],
);

export const favorites = pgTable(
  'favorites',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    plantId: uuid('plant_id')
      .notNull()
      .references(() => plants.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    clientMutationId: text('client_mutation_id'),
  },
  (t) => [uniqueIndex('favorites_user_plant_uidx').on(t.userId, t.plantId)],
);

export const gardens = pgTable(
  'gardens',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    ownerId: uuid('owner_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    nameNormalized: text('name_normalized').notNull(),
    notes: text('notes'),
    hardinessZone: integer('hardiness_zone'),
    lastFrostMonth: integer('last_frost_month'),
    lastFrostDay: integer('last_frost_day'),
    firstFrostMonth: integer('first_frost_month'),
    firstFrostDay: integer('first_frost_day'),
    /** Mean daily temperature per month, January first, °C (ADR 0025). */
    monthlyMeanC: real('monthly_mean_c').array(),
    /** 1-in-10 frost dates from the climate data (ADR 0027). */
    lateLastFrostMonth: integer('late_last_frost_month'),
    lateLastFrostDay: integer('late_last_frost_day'),
    earlyFirstFrostMonth: integer('early_first_frost_month'),
    earlyFirstFrostDay: integer('early_first_frost_day'),
    lengthInches: integer('length_inches').notNull().default(240),
    widthInches: integer('width_inches').notNull().default(120),
    formattedAddress: text('formatted_address'),
    latitude: doublePrecision('latitude'),
    longitude: doublePrecision('longitude'),
    placeId: text('place_id'),
    /** ISO 3166-1 alpha-2 from the confirmed address; null for properties saved before it was kept. */
    countryCode: text('country_code'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('gardens_owner_name_uidx').on(t.ownerId, t.nameNormalized),
    index('gardens_owner_id_idx').on(t.ownerId),
  ],
);

export const gardenMemberships = pgTable(
  'garden_memberships',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    gardenId: uuid('garden_id')
      .notNull()
      .references(() => gardens.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    role: text('role').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('garden_memberships_garden_user_uidx').on(t.gardenId, t.userId),
    uniqueIndex('garden_memberships_one_owner_uidx')
      .on(t.gardenId)
      .where(sql`${t.role} = 'owner'`),
    index('garden_memberships_user_id_idx').on(t.userId),
  ],
);

export const gardenAreas = pgTable(
  'garden_areas',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    gardenId: uuid('garden_id')
      .notNull()
      .references(() => gardens.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    nameNormalized: text('name_normalized').notNull(),
    kind: text('kind').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('garden_areas_garden_name_uidx').on(t.gardenId, t.nameNormalized),
    index('garden_areas_garden_id_idx').on(t.gardenId),
  ],
);

export const gardenTrays = pgTable(
  'garden_trays',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    gardenId: uuid('garden_id')
      .notNull()
      .references(() => gardens.id, { onDelete: 'cascade' }),
    areaId: uuid('area_id')
      .notNull()
      .references(() => gardenAreas.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    nameNormalized: text('name_normalized').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('garden_trays_area_name_uidx').on(t.areaId, t.nameNormalized),
    index('garden_trays_garden_id_idx').on(t.gardenId),
  ],
);

export const gardenBeds = pgTable(
  'garden_beds',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    gardenId: uuid('garden_id')
      .notNull()
      .references(() => gardens.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    nameNormalized: text('name_normalized').notNull(),
    originXInches: integer('origin_x_inches'),
    originYInches: integer('origin_y_inches'),
    lengthInches: integer('length_inches'),
    widthInches: integer('width_inches'),
    orientation: smallint('orientation').notNull().default(0),
    sun: text('sun'),
    /** Every bed is in an area, which decides what it takes (migration 0022). */
    areaId: uuid('area_id')
      .notNull()
      .references(() => gardenAreas.id, { onDelete: 'cascade' }),
    site: text('site').notNull().default('in_ground'),
    station: text('station'),
    mulch: text('mulch').notNull().default('none'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('garden_beds_garden_name_uidx').on(t.gardenId, t.nameNormalized),
    index('garden_beds_garden_id_idx').on(t.gardenId),
    // Moving or deleting an area finds its beds.
    index('garden_beds_area_id_idx').on(t.areaId),
  ],
);

export const gardenNonPlantingAreas = pgTable(
  'garden_non_planting_areas',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    gardenId: uuid('garden_id')
      .notNull()
      .references(() => gardens.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    nameNormalized: text('name_normalized').notNull(),
    originXInches: integer('origin_x_inches').notNull(),
    originYInches: integer('origin_y_inches').notNull(),
    lengthInches: integer('length_inches').notNull(),
    widthInches: integer('width_inches').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('garden_non_planting_areas_garden_name_uidx').on(t.gardenId, t.nameNormalized),
    index('garden_non_planting_areas_garden_id_idx').on(t.gardenId),
  ],
);

export const gardenPlantings = pgTable(
  'garden_plantings',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    gardenId: uuid('garden_id')
      .notNull()
      .references(() => gardens.id, { onDelete: 'cascade' }),
    plantId: uuid('plant_id')
      .notNull()
      .references(() => plants.id, { onDelete: 'restrict' }),
    bedId: uuid('bed_id').references(() => gardenBeds.id, { onDelete: 'set null' }),
    trayId: uuid('tray_id').references(() => gardenTrays.id, { onDelete: 'set null' }),
    /** The day the household means to sow or plant out (ADR 0040). */
    plannedOn: date('planned_on', { mode: 'string' }),
    /** The day it really happened; empty while the planting is planned. */
    plantedOn: date('planted_on', { mode: 'string' }),
    harvestedOn: date('harvested_on', { mode: 'string' }),
    layoutXInches: integer('layout_x_inches'),
    layoutYInches: integer('layout_y_inches'),
    startMethod: text('start_method').notNull().default('direct_seed'),
    indoorStartedOn: date('indoor_started_on', { mode: 'string' }),
    seasonYear: integer('season_year')
      .notNull()
      .default(sql`(EXTRACT(YEAR FROM CURRENT_DATE))::int`),
    life: text('life').notNull().default('annual'),
    note: text('note'),
    photo: text('photo'),
    plantedYear: integer('planted_year'),
    rootstock: text('rootstock'),
    yearsToFruit: integer('years_to_fruit'),
    spacingFeet: integer('spacing_feet'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
    clientMutationId: text('client_mutation_id'),
  },
  (t) => [
    index('garden_plantings_garden_created_idx').on(t.gardenId, t.createdAt),
    index('garden_plantings_bed_id_idx').on(t.bedId),
    index('garden_plantings_tray_id_idx').on(t.trayId),
    index('garden_plantings_plant_id_idx').on(t.plantId),
  ],
);

export const catalogSyncRuns = pgTable('catalog_sync_runs', {
  id: uuid('id').defaultRandom().primaryKey(),
  triggeredBy: text('triggered_by').notNull(),
  provider: text('provider').notNull(),
  startedAt: timestamp('started_at', { withTimezone: true }).notNull().defaultNow(),
  finishedAt: timestamp('finished_at', { withTimezone: true }),
  status: text('status').notNull().default('running'),
  plantsUpserted: integer('plants_upserted').notNull().default(0),
  errorMessage: text('error_message'),
});

export const catalogPipelineRuns = pgTable(
  'catalog_pipeline_runs',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    triggeredBy: text('triggered_by').notNull(),
    startedAt: timestamp('started_at', { withTimezone: true }).notNull().defaultNow(),
    finishedAt: timestamp('finished_at', { withTimezone: true }),
    status: text('status').notNull().default('running'),
    plantsUpserted: integer('plants_upserted').notNull().default(0),
    plantsDeprecated: integer('plants_deprecated').notNull().default(0),
    plantsReactivated: integer('plants_reactivated').notNull().default(0),
    recordsRejected: integer('records_rejected').notNull().default(0),
    errorMessage: text('error_message'),
    /** SHA-256 of what a successful run published; an identical next run writes nothing. */
    catalogHash: text('catalog_hash'),
  },
  (t) => [
    uniqueIndex('catalog_pipeline_runs_one_running_uidx')
      .on(t.status)
      .where(sql`${t.status} = 'running'`),
    index('catalog_pipeline_runs_started_at_idx').on(t.startedAt),
  ],
);

export const catalogPipelineRunSources = pgTable(
  'catalog_pipeline_run_sources',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    runId: uuid('run_id')
      .notNull()
      .references(() => catalogPipelineRuns.id, { onDelete: 'cascade' }),
    sourceId: text('source_id').notNull(),
    status: text('status').notNull(),
    recordsAccepted: integer('records_accepted').notNull().default(0),
    recordsRejected: integer('records_rejected').notNull().default(0),
    errorMessage: text('error_message'),
  },
  (t) => [uniqueIndex('catalog_pipeline_run_sources_run_source_uidx').on(t.runId, t.sourceId)],
);

export const catalogPipelineMergeDecisions = pgTable(
  'catalog_pipeline_merge_decisions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    runId: uuid('run_id')
      .notNull()
      .references(() => catalogPipelineRuns.id, { onDelete: 'cascade' }),
    varietyKey: text('variety_key').notNull(),
    contributingSources: text('contributing_sources').array().notNull(),
    fieldWinners: jsonb('field_winners').$type<Record<string, string>>().notNull(),
  },
  (t) => [uniqueIndex('catalog_pipeline_merge_decisions_run_key_uidx').on(t.runId, t.varietyKey)],
);

export const catalogPlantSources = pgTable(
  'catalog_plant_sources',
  {
    plantId: uuid('plant_id')
      .notNull()
      .references(() => plants.id, { onDelete: 'cascade' }),
    sourceId: text('source_id').notNull(),
    externalId: text('external_id').notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('catalog_plant_sources_plant_source_uidx').on(t.plantId, t.sourceId),
    index('catalog_plant_sources_source_id_idx').on(t.sourceId),
  ],
);

export const gardenSeasons = pgTable(
  'garden_seasons',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    gardenId: uuid('garden_id')
      .notNull()
      .references(() => gardens.id, { onDelete: 'cascade' }),
    year: integer('year').notNull(),
    status: text('status').notNull().default('open'),
    closedAt: timestamp('closed_at', { withTimezone: true }),
  },
  (t) => [uniqueIndex('garden_seasons_garden_year_uidx').on(t.gardenId, t.year)],
);

export const gardenPlantingHarvests = pgTable(
  'garden_planting_harvests',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    plantingId: uuid('planting_id')
      .notNull()
      .references(() => gardenPlantings.id, { onDelete: 'cascade' }),
    harvestedOn: date('harvested_on', { mode: 'string' }).notNull(),
    /** How much was picked that day (ADR 0038): a weight, a count, both, or neither. */
    grams: integer('grams'),
    count: integer('count'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    check('garden_planting_harvests_amounts', sql`${t.grams} >= 0 AND ${t.count} >= 0`),
    uniqueIndex('garden_planting_harvests_uidx').on(t.plantingId, t.harvestedOn),
    index('garden_planting_harvests_planting_id_idx').on(t.plantingId),
  ],
);

/**
 * Companion pairs from the dataset, between crops (not varieties). Replaced
 * whenever a catalog import writes plants (ADR 0030). Household pairs stay in
 * companion_pairs and win for the same two plants.
 */
export const catalogCompanions = pgTable(
  'catalog_companions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    cropId: text('crop_id').notNull(),
    otherCropId: text('other_crop_id').notNull(),
    kind: text('kind').notNull(),
    benefits: text('benefits').array().notNull(),
    evidence: text('evidence').notNull(),
    reason: text('reason').notNull(),
    reference: text('reference'),
    shownIn: jsonb('shown_in')
      .$type<Array<{ where: string; zones: { min: number; max: number } | null }>>()
      .notNull(),
  },
  (t) => [
    index('catalog_companions_crop_id_idx').on(t.cropId),
    index('catalog_companions_other_crop_id_idx').on(t.otherCropId),
  ],
);

/**
 * Pests and diseases from the dataset, replaced whenever a catalog import
 * writes plants (ADR 0045). Regional guidance is kept whole: the plant page
 * picks a region per member.
 */
export const catalogPests = pgTable(
  'catalog_pests',
  {
    id: text('id').primaryKey(),
    name: text('name').notNull(),
    aliases: text('aliases').array().notNull(),
    scientificName: text('scientific_name'),
    kind: text('kind').notNull(),
    crops: text('crops').array().notNull(),
    signs: text('signs').notNull(),
    scoutStages: text('scout_stages').array().notNull(),
    controls: jsonb('controls').$type<PestControlsDto>().notNull(),
    occursIn: text('occurs_in').array(),
    regions: jsonb('regions').$type<PestRegionDto[]>().notNull(),
  },
  (t) => [index('catalog_pests_crops_idx').using('gin', t.crops)],
);

export const companionPairs = pgTable(
  'companion_pairs',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    gardenId: uuid('garden_id')
      .notNull()
      .references(() => gardens.id, { onDelete: 'cascade' }),
    plantId: uuid('plant_id')
      .notNull()
      .references(() => plants.id, { onDelete: 'cascade' }),
    otherPlantId: uuid('other_plant_id')
      .notNull()
      .references(() => plants.id, { onDelete: 'cascade' }),
    kind: text('kind').notNull(),
    reason: text('reason').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('companion_pairs_uidx').on(t.gardenId, t.plantId, t.otherPlantId, t.kind),
    index('companion_pairs_garden_id_idx').on(t.gardenId),
  ],
);

export const gardenCareEvents = pgTable(
  'garden_care_events',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    plantingId: uuid('planting_id')
      .notNull()
      .references(() => gardenPlantings.id, { onDelete: 'cascade' }),
    kind: text('kind').notNull(),
    occurrenceOn: date('occurrence_on', { mode: 'string' }).notNull(),
    action: text('action').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('garden_care_events_occurrence_uidx').on(t.plantingId, t.kind, t.occurrenceOn),
    index('garden_care_events_planting_id_idx').on(t.plantingId),
  ],
);

/**
 * A bed's weekly Scout task done or dismissed (ADR 0046). Scouting is per
 * bed, not per planting, so it has its own table beside the care events.
 */
export const gardenScoutEvents = pgTable(
  'garden_scout_events',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    bedId: uuid('bed_id')
      .notNull()
      .references(() => gardenBeds.id, { onDelete: 'cascade' }),
    occurrenceOn: date('occurrence_on', { mode: 'string' }).notNull(),
    action: text('action').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex('garden_scout_events_occurrence_uidx').on(t.bedId, t.occurrenceOn)],
);

/**
 * Pests a household marked not a problem at its property (ADR 0047). Scout
 * tasks there leave them out. A pest id, not a reference: the catalog's pests
 * are replaced on each import, and a pest that leaves it is simply not named.
 */
export const gardenIgnoredPests = pgTable(
  'garden_ignored_pests',
  {
    gardenId: uuid('garden_id')
      .notNull()
      .references(() => gardens.id, { onDelete: 'cascade' }),
    pestId: text('pest_id').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.gardenId, t.pestId] })],
);

/**
 * Soil tests, as the lab reported them (ADR 0033). A test belongs to an area
 * (one sample of its ground) or to a bed whose soil differs, such as a raised
 * bed; the bed's own test wins. The latest one gives advice.
 */
export const gardenSoilTests = pgTable(
  'garden_soil_tests',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    areaId: uuid('area_id').references(() => gardenAreas.id, { onDelete: 'cascade' }),
    bedId: uuid('bed_id').references(() => gardenBeds.id, { onDelete: 'cascade' }),
    testedOn: date('tested_on', { mode: 'string' }).notNull(),
    lab: text('lab'),
    ph: real('ph'),
    organicMatterPct: real('organic_matter_pct'),
    nitrogen: text('nitrogen'),
    phosphorus: text('phosphorus'),
    potassium: text('potassium'),
    recommendations: text('recommendations'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('garden_soil_tests_area_id_idx').on(t.areaId),
    index('garden_soil_tests_bed_id_idx').on(t.bedId),
    check('garden_soil_tests_one_owner', sql`num_nonnulls(${t.areaId}, ${t.bedId}) = 1`),
  ],
);

/**
 * A property's own pests, for anything the shared catalog doesn't list
 * (ADR 0051): a name and the crops it attacks. The shared catalog is never
 * changed by a household. Names are unique in a property, ignoring case.
 */
export const gardenPests = pgTable(
  'garden_pests',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    gardenId: uuid('garden_id')
      .notNull()
      .references(() => gardens.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    crops: text('crops').array().notNull(),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex('garden_pests_name_uidx').on(t.gardenId, sql`lower(${t.name})`)],
);

/**
 * A pest seen on a bed on a day (ADR 0051). The pest is exactly one of a
 * shared catalog pest (its id as text, as garden_ignored_pests keeps it, since
 * the catalog is replaced on each import) or one of the property's own pests,
 * which cannot be deleted while it has sightings.
 */
export const gardenPestSightings = pgTable(
  'garden_pest_sightings',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    gardenId: uuid('garden_id')
      .notNull()
      .references(() => gardens.id, { onDelete: 'cascade' }),
    bedId: uuid('bed_id')
      .notNull()
      .references(() => gardenBeds.id, { onDelete: 'cascade' }),
    plantingId: uuid('planting_id').references(() => gardenPlantings.id, { onDelete: 'set null' }),
    catalogPestId: text('catalog_pest_id'),
    // No action, not restrict: deleting one of the property's pests with
    // sightings is refused, but deleting the whole property cascades to both
    // tables in one statement, which restrict would refuse.
    gardenPestId: uuid('garden_pest_id').references(() => gardenPests.id),
    seenOn: date('seen_on', { mode: 'string' }).notNull(),
    severity: text('severity').notNull(),
    note: text('note'),
    recordedBy: uuid('recorded_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('garden_pest_sightings_garden_id_idx').on(t.gardenId),
    index('garden_pest_sightings_bed_id_idx').on(t.bedId),
    index('garden_pest_sightings_garden_pest_id_idx').on(t.gardenPestId),
    check(
      'garden_pest_sightings_one_pest',
      sql`num_nonnulls(${t.catalogPestId}, ${t.gardenPestId}) = 1`,
    ),
    check('garden_pest_sightings_severity', sql`${t.severity} in ('few', 'spreading', 'damaging')`),
  ],
);
