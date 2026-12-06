import { plantName } from '@hedgerow/shared-types';
import {
  ChangeDetectionStrategy,
  Component,
  HostListener,
  OnInit,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import {
  catalogDropOutcome,
  fitsInBed,
  formatLength,
  formatSpacing,
  plantingDropOutcome,
  remainingGridCount,
  rootstockChoice,
  rootstockOptions,
  plantTreeInBed,
  treeSpacingInches,
  type RootstockOptionGroup,
} from '@hedgerow/garden-layout';
import { applyPlantingDrop, type DropTarget } from '@hedgerow/garden-layout/drop';
import { dropTargetAt } from '@hedgerow/garden-layout/plan-drawing';
import { hitTestPlan } from '@hedgerow/garden-layout/hit-test';
import { planToLocal } from '@hedgerow/garden-layout/plan-coords';
import type {
  LayoutPlantingDto,
  PlantSummaryDto,
  PropertyAreaDto,
  SoilTestDto,
} from '@hedgerow/shared-types';
import { ROOTSTOCK_LABELS, ROOTSTOCKS } from '@hedgerow/shared-types';
import { GardenPlanCanvas } from './garden-plan-canvas';
import { PlantingTray } from './planting-tray';
import { PlannerDraftService } from './planner-draft.service';
import { BedPlantPanel } from './bed-plant-panel';
import { BedPlantingsList } from './bed-plantings-list';
import { PlanSaveStatus } from './plan-save-status';
import { SeasonPicker } from './season-picker';
import { SoilTestPanel } from './soil-test-panel';
import { PestSightingsPanel } from './pest-sightings-panel';
import { OnlineRequiredError, GardensApiService } from './gardens-api.service';
import { NoticeService } from '../ui/notice.service';
import { AuthApiService } from '../auth/auth-api.service';
import { PlaceMarker } from '../ui/place-marker';
import { localIso } from '../today/today-groups';
import { errorMessage } from '../ui/error-message';

@Component({
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    GardenPlanCanvas,
    PlantingTray,
    PlaceMarker,
    BedPlantPanel,
    BedPlantingsList,
    PlanSaveStatus,
    SeasonPicker,
    SoilTestPanel,
    PestSightingsPanel,
  ],
  template: `
    <p class="back-link"><a [routerLink]="['/gardens', gardenId, 'layout']">Back to overview</a></p>
    <div class="planner">
      <header class="page-head">
        <div>
          <og-place-marker
            [gardenId]="gardenId"
            [gardenName]="gardenName()"
            [current]="bed()?.name ?? 'Bed'"
          />
          <h2>Bed View</h2>
          @if (!loading() && draft()?.currentSeasonYear; as current) {
            <og-season-picker
              [current]="current"
              [shown]="draft()!.seasonYear ?? current"
              (picked)="pickSeason($event)"
            />
          }
        </div>
        @if (!loading() && draft() && bed()) {
          <div class="planner-toolbar">
            <button type="button" class="btn btn-secondary" (click)="zoomIn()">Zoom in</button>
            <button type="button" class="btn btn-secondary" (click)="zoomOut()">Zoom out</button>
            <button type="button" class="btn btn-secondary" (click)="fit()">Fit</button>
            @if (canEdit()) {
              <og-plan-save-status />
            }
          </div>
        }
      </header>
      @if (status()) {
        <p role="status">{{ status() }}</p>
      }
      @if (selectedPlantingName()) {
        <p role="status">{{ selectedPlantingName() }}</p>
      }
      @if (loading()) {
        <p class="muted">Loading…</p>
      } @else if (!draft() || !bed()) {
        <p class="muted">Bed unavailable or not found.</p>
      } @else {
        <div class="planner-alerts">
          @if (armedPlant(); as picked) {
            <p class="place-hint" role="status">
              @if (slotsLeft(picked) === 0) {
                No room left for {{ plantName(picked) }} ({{ spacing(picked.spacingInches) }}).
              } @else {
                Click the bed to place {{ plantName(picked) }}. About {{ slotsLeft(picked) }} more
                fit at {{ spacing(picked.spacingInches) }}.
              }
            </p>
          }
          @for (flag of flags(); track $index) {
            <p class="needs-attention" role="status">
              @if (flag.message) {
                {{ flag.message }}
              } @else if (flag.kind === 'spacing') {
                Too close
              } @else if (flag.kind === 'fit') {
                Past the bed edge
              } @else {
                Spacing unavailable
              }
            </p>
          }
        </div>
        <div class="planner-stage">
          <og-garden-plan-canvas
            [beds]="[bed()!]"
            [plantings]="draft()!.plantings"
            [priorCrops]="draft()!.priorCrops ?? []"
            [canEdit]="canEdit()"
            [online]="online()"
            [allowBedGeometry]="false"
            [allowPlantingDrag]="true"
            [showPlantingMarks]="true"
            [showBedCaption]="false"
            [probeSpacing]="armedPlant()?.spacingInches ?? null"
            [planLabel]="
              armedPlant()
                ? 'Bed plan: press Enter to place ' + plantName(armedPlant()!) + ' in the middle'
                : 'Bed plan'
            "
            (plantingDrop)="onPlantingDrop($event)"
            (gestureEnd)="refreshFlags()"
            (missedBed)="onMissedBed()"
            (offlineRequired)="onOfflineRequired()"
            (planActivate)="onPlanActivate()"
            (planPointer)="onPlanPointer($event)"
            (selectPlanting)="onSelectPlanting($event)"
          />
          <aside class="planner-rail bed-rail">
            <section id="plant-panel" class="plant-panel" aria-label="Plant panel">
              <og-bed-plant-panel
                [gardenId]="gardenId"
                [station]="bed()?.station"
                [areaKind]="bed()?.areaKind"
                [canEdit]="canEdit()"
                [armedId]="armedPlant()?.id ?? null"
                [zone]="gardenZone()"
                [bedEmpty]="!inBed().length"
                [emptyBody]="emptyPlantingBody()"
                [rootstock]="shownRootstock()"
                [rootstockGroups]="rootstockGroups()"
                [rootstockSource]="rootstockSource()"
                (rootstockChange)="onRootstock($event)"
                (armDown)="onArmPointerDown($event.event, $event.plant)"
                (armKey)="onArmKey($event)"
              />
            </section>
            <og-bed-plantings-list
              [plantings]="inBed()"
              [canEdit]="canEdit()"
              (remove)="removeFromBed($event)"
              (markPlanted)="markPlanted($event)"
            />
            @if (plannedPlantings().length) {
              <!-- Crops picked for the season, ready to place (ADR 0040). -->
              <og-planting-tray
                title="Planned, not in a bed"
                [plantings]="plannedPlantings()"
                [canEdit]="canEdit()"
                [online]="online()"
                (startDrag)="onTrayStart($event)"
                (offlineRequired)="onOfflineRequired()"
              />
            }
            <og-planting-tray
              [plantings]="trayPlantings()"
              [canEdit]="canEdit()"
              [online]="online()"
              (startDrag)="onTrayStart($event)"
              (offlineRequired)="onOfflineRequired()"
            />
            <og-soil-test-panel
              [ownerId]="bedId"
              [name]="bed()!.name"
              [test]="bed()!.soilTest ?? null"
              [inherited]="areaSoilTest()"
              emptyText="No soil test of this bed or its area yet. Record one from the overview."
            />
            <og-pest-sightings-panel
              [gardenId]="gardenId"
              [bedId]="bedId"
              [plantings]="pestPlantings()"
              [canEdit]="canEdit()"
              [online]="online()"
              [pestId]="scoutPest"
            />
          </aside>
        </div>
      }
    </div>
  `,
})
export class GardenBedViewPage implements OnInit {
  readonly plantName = plantName;
  private readonly planner = inject(PlannerDraftService);
  private readonly gardensApi = inject(GardensApiService);
  readonly notices = inject(NoticeService);
  readonly units = inject(AuthApiService).units;
  private readonly route = inject(ActivatedRoute);
  private readonly canvas = viewChild(GardenPlanCanvas);

  gardenId = '';
  bedId = '';
  /** A pest a Scout task's Found named; the sighting form opens with it. */
  scoutPest: string | null = null;
  gardenName = signal('Garden');
  readonly draft = this.planner.draft;
  readonly loading = this.planner.loading;
  readonly flags = this.planner.flags;
  status = signal('');
  selectedPlantingId = signal<string | null>(null);
  online = signal(typeof navigator === 'undefined' || navigator.onLine);
  gardenZone = signal<number | undefined>(undefined);
  /** The rootstock, by name, for the next tree placed in this bed; it sets the bed's size. */
  rootstock = signal(ROOTSTOCK_LABELS.semiDwarf);
  armedPlant = signal<PlantSummaryDto | null>(null);
  /** The property's areas, for the name of the area whose soil test applies. */
  areas = signal<PropertyAreaDto[]>([]);
  private trayDrag: { plantingId: string; before: LayoutPlantingDto } | null = null;
  private panelDrag: { plant: PlantSummaryDto; x: number; y: number } | null = null;

  /** The plantings in this bed, for a pest sighting to name one (ADR 0051). */
  readonly pestPlantings = computed(() =>
    this.inBed().map((p) => ({ id: p.id, name: plantName(p), cropId: p.cropId ?? null })),
  );

  ngOnInit() {
    this.gardenId = this.route.snapshot.paramMap.get('id') ?? '';
    this.bedId = this.route.snapshot.paramMap.get('bedId') ?? '';
    this.scoutPest = this.route.snapshot.queryParamMap.get('pest');
    if (this.gardenId) void this.load();
  }

  @HostListener('window:online')
  onWindowOnline() {
    this.online.set(true);
  }

  @HostListener('window:offline')
  onWindowOffline() {
    this.online.set(false);
  }

  @HostListener('document:pointerup', ['$event'])
  onDocumentPointerUp(ev: PointerEvent) {
    const panel = this.panelDrag;
    if (panel) {
      this.panelDrag = null;
      const moved = Math.hypot(ev.clientX - panel.x, ev.clientY - panel.y) >= 8;
      if (!moved) {
        this.armedPlant.set(panel.plant);
        return;
      }
      this.tryCatalogPlace(ev.clientX, ev.clientY, panel.plant);
      return;
    }
    const drag = this.trayDrag;
    if (drag) {
      this.trayDrag = null;
      const d = this.draft();
      if (!d) return;
      const el = document.elementFromPoint(ev.clientX, ev.clientY);
      if (el?.closest('.unplaced-tray')) {
        this.applyDrop(drag.plantingId, drag.before, { kind: 'tray' });
        return;
      }
      const canvas = this.canvas();
      if (canvas?.containsPoint(ev.clientX, ev.clientY)) {
        const plan = canvas.clientToPlan(ev.clientX, ev.clientY);
        const hit = hitTestPlan([this.bed()!].filter(Boolean), d.plantings, plan.x, plan.y, 8);
        const target = dropTargetAt(hit, d.plantings, plan);
        if (target.kind === 'empty') this.onMissedBed();
        this.applyDrop(drag.plantingId, drag.before, target);
        return;
      }
      this.applyDrop(drag.plantingId, drag.before, { kind: 'empty' });
      this.onMissedBed();
    }
  }

  bed() {
    return this.draft()?.beds.find((b) => b.id === this.bedId) ?? null;
  }

  canEdit() {
    const role = this.draft()?.myRole;
    return role === 'owner' || role === 'collaborator';
  }

  /** Its area's latest soil test, which applies while the bed has none of its own. */
  areaSoilTest(): { name: string; test: SoilTestDto } | null {
    const areaId = this.bed()?.areaId;
    const area = this.areas().find((a) => a.id === areaId);
    const test = this.draft()?.areaSoilTests?.find((t) => t.areaId === areaId);
    return area && test ? { name: area.name, test } : null;
  }

  trayPlantings() {
    return (
      this.draft()?.plantings.filter(
        (p) => p.startMethod === 'transplant' && p.placement === null,
      ) ?? []
    );
  }

  /**
   * Planned direct seeds not on any bed's plan yet: crops picked for the
   * season (ADR 0040). One dragged off this bed's plan comes back here.
   */
  plannedPlantings() {
    return (
      this.draft()?.plantings.filter(
        (p) =>
          p.startMethod === 'direct_seed' &&
          p.placement === null &&
          !p.plantedOn &&
          !p.trayId &&
          (p.bedId === null || p.bedId === this.bedId),
      ) ?? []
    );
  }

  inBed() {
    return this.draft()?.plantings.filter((p) => p.placement?.bedId === this.bedId) ?? [];
  }

  /** The tree growing in this bed, if it has one. */
  bedTree(): LayoutPlantingDto | null {
    return this.inBed().find((p) => p.plantType === 'tree') ?? null;
  }

  /** Whose rootstocks the panel offers: the bed's tree, else a tree waiting to be placed. */
  rootstockSource(): LayoutPlantingDto | PlantSummaryDto | null {
    const picked = this.armedPlant();
    return this.bedTree() ?? (picked?.plantType === 'tree' ? picked : null);
  }

  /** The bed's tree's rootstock, or the one chosen for the next tree. */
  shownRootstock(): string {
    const tree = this.bedTree();
    if (tree) return tree.rootstock ?? ROOTSTOCK_LABELS.semiDwarf;
    // A named rootstock picked for another tree: the next one gets semi-dwarf, as placeTree does.
    return rootstockChoice(this.rootstockSource() ?? {}, this.rootstock())
      ? this.rootstock()
      : ROOTSTOCK_LABELS.semiDwarf;
  }

  rootstockGroups(): RootstockOptionGroup[] {
    const source = this.rootstockSource();
    if (source) return rootstockOptions(source);
    // No tree yet: only the size classes, which every tree has.
    return ROOTSTOCKS.map((sizeClass) => ({
      sizeClass,
      label: ROOTSTOCK_LABELS[sizeClass],
      options: [{ value: ROOTSTOCK_LABELS[sizeClass], label: ROOTSTOCK_LABELS[sizeClass] }],
    }));
  }

  /**
   * A rootstock picked in the panel: for the next tree, or for the bed's
   * tree, whose bed then takes its spacing around the same center.
   */
  onRootstock(name: string) {
    const tree = this.bedTree();
    if (!tree) {
      this.rootstock.set(name);
      return;
    }
    const choice = rootstockChoice(tree, name);
    const spacing = choice && treeSpacingInches(tree, choice);
    if (!choice || !spacing) return;
    const d = this.draft();
    if (!d) return;
    this.planner.edit(plantTreeInBed(d, this.bedId, { ...tree, rootstock: choice.name }, spacing));
    this.refreshFlags();
  }

  slotsLeft(plant: PlantSummaryDto): number {
    const geo = this.bed()?.geometry;
    if (!geo) return 0;
    return remainingGridCount(
      geo.lengthInches,
      geo.widthInches,
      plant.spacingInches,
      this.inBed().flatMap((planting) =>
        planting.placement
          ? [
              {
                xInches: planting.placement.xInches,
                yInches: planting.placement.yInches,
                spacingInches: planting.spacingInches,
              },
            ]
          : [],
      ),
    );
  }

  selectedPlantingName() {
    const id = this.selectedPlantingId();
    if (!id) return '';
    const planting = this.draft()?.plantings.find((p) => p.id === id);
    return planting ? plantName(planting) : '';
  }

  onSelectPlanting(id: string | null) {
    this.selectedPlantingId.set(id);
  }

  /** Plans the next season, or goes back to this one (ADR 0040). */
  async pickSeason(year: number) {
    try {
      await this.planner.setSeason(year);
    } catch (err) {
      this.notices.error(errorMessage(err, 'Something went wrong'));
    }
  }

  zoomIn() {
    this.canvas()?.zoomIn();
  }

  zoomOut() {
    this.canvas()?.zoomOut();
  }

  fit() {
    this.canvas()?.fit();
  }

  emptyPlantingBody() {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      return new OnlineRequiredError().message;
    }
    return this.canEdit()
      ? 'Direct seed in this bed or add transplants, then place them here.'
      : 'Nothing is planted in this bed yet.';
  }

  async load() {
    const [, detail, areas] = await Promise.all([
      this.planner.load(this.gardenId, { reuseDirty: true }),
      this.gardensApi.detail(this.gardenId),
      // Offline or refused: the bed's own soil test still shows.
      this.gardensApi.areas(this.gardenId).catch(() => []),
    ]);
    this.areas.set(areas);
    await this.planner.syncWaitingTransplants();
    if (detail) {
      this.gardenName.set(detail.name);
      this.gardenZone.set(detail.hardinessZone ?? undefined);
    }
  }

  onArmPointerDown(ev: PointerEvent, plant: PlantSummaryDto) {
    if (!this.guardMutate()) return;
    if (ev.button !== 0 && ev.pointerType === 'mouse') return;
    ev.preventDefault();
    // Capture so drag-from-Place reaches the bed (same pattern as waiting transplants).
    (ev.currentTarget as HTMLElement).setPointerCapture(ev.pointerId);
    this.panelDrag = { plant, x: ev.clientX, y: ev.clientY };
  }

  /** Place from the keyboard: choose the plant, then Enter on the plan puts it in the middle. */
  onArmKey(plant: PlantSummaryDto) {
    if (!this.guardMutate()) return;
    this.armedPlant.set(plant);
    this.canvas()?.focusPlan();
  }

  onPlanActivate() {
    const plant = this.armedPlant();
    const canvas = this.canvas();
    if (!plant || !canvas) return;
    const center = canvas.viewportCenterPlan();
    this.placeCatalogAtPlan(center.x, center.y, plant);
  }

  onPlanPointer(ev: { clientX: number; clientY: number }) {
    const plant = this.armedPlant();
    if (!plant) return;
    this.tryCatalogPlace(ev.clientX, ev.clientY, plant);
  }

  @HostListener('document:keydown.escape')
  onEscape() {
    this.armedPlant.set(null);
  }

  private tryCatalogPlace(clientX: number, clientY: number, plant: PlantSummaryDto) {
    const canvas = this.canvas();
    if (!canvas?.containsPoint(clientX, clientY)) {
      this.rejectCatalog('miss', plant.spacingInches);
      return;
    }
    const plan = canvas.clientToPlan(clientX, clientY);
    this.placeCatalogAtPlan(plan.x, plan.y, plant);
  }

  private placeCatalogAtPlan(planX: number, planY: number, plant: PlantSummaryDto) {
    const d = this.draft();
    const bed = this.bed();
    if (!d || !bed?.geometry || !this.guardMutate()) return;
    if (plant.plantType === 'tree' && bed.station === 'tree') {
      this.placeTree(plant);
      return;
    }
    const outcome = catalogDropOutcome(bed, d.plantings, planX, planY, plant.spacingInches);
    if (outcome !== 'ok') {
      this.rejectCatalog(outcome, plant.spacingInches);
      return;
    }
    const local = planToLocal(bed.geometry, planX, planY);
    const id = crypto.randomUUID();
    const planting: LayoutPlantingDto = {
      id,
      plantId: plant.id,
      commonName: plant.commonName,
      species: plant.species,
      cultivar: plant.cultivar,
      plantType: plant.plantType,
      family: plant.family ?? null,
      status: 'active',
      bedId: bed.id,
      spacingInches: plant.spacingInches,
      startMethod: 'direct_seed',
      indoorStartedOn: null,
      placement: {
        plantingId: id,
        bedId: bed.id,
        xInches: local.x,
        yInches: local.y,
      },
    };
    this.planner.edit({ ...d, plantings: [planting, ...d.plantings] });
    this.armedPlant.set(null);
    this.refreshFlags();
  }

  /**
   * A tree goes in the middle of its bed, and the bed takes the tree's
   * spacing on the chosen rootstock. Underplanting keeps its place.
   */
  private placeTree(plant: PlantSummaryDto) {
    const d = this.draft();
    const bed = this.bed();
    if (!d || !bed?.geometry) return;
    if (d.plantings.some((p) => p.bedId === bed.id && p.plantType === 'tree')) {
      this.armedPlant.set(null);
      this.notices.error('A tree bed holds one tree');
      return;
    }
    const choice =
      rootstockChoice(plant, this.rootstock()) ??
      rootstockChoice(plant, ROOTSTOCK_LABELS.semiDwarf)!;
    const spacing = treeSpacingInches(plant, choice);
    if (spacing === null) return;
    const id = crypto.randomUUID();
    const tree: LayoutPlantingDto = {
      id,
      plantId: plant.id,
      commonName: plant.commonName,
      species: plant.species,
      cultivar: plant.cultivar,
      plantType: plant.plantType,
      family: plant.family ?? null,
      status: 'active',
      bedId: bed.id,
      spacingInches: spacing,
      spacingFeet: null,
      rootstock: choice.name,
      rootstockSpacingInches: plant.rootstockSpacingInches ?? null,
      namedRootstocks: plant.namedRootstocks ?? null,
      life: 'tree',
      startMethod: 'direct_seed',
      indoorStartedOn: null,
      placement: null,
    };
    this.planner.edit(plantTreeInBed(d, bed.id, tree, spacing));
    this.armedPlant.set(null);
    this.refreshFlags();
  }

  private rejectCatalog(outcome: 'miss' | 'spacing' | 'fit', spacingInches: number | null) {
    this.armedPlant.set(null);
    if (outcome === 'miss') this.notices.miss('Place it inside the bed');
    else if (outcome === 'spacing') this.notices.error('Too close to another plant');
    else this.notices.error(this.fitMessage(spacingInches));
  }

  /** A plant too big for the whole bed, or one placed too near its edge. */
  spacing(inches: number | null | undefined): string {
    return inches == null ? '' : formatSpacing(inches, this.units());
  }

  private fitMessage(spacingInches: number | null): string {
    const geo = this.bed()?.geometry;
    if (
      geo &&
      spacingInches !== null &&
      !fitsInBed(geo.lengthInches, geo.widthInches, spacingInches)
    ) {
      return `Too big for this bed: needs ${formatLength(spacingInches, this.units())} of space`;
    }
    return 'Too close to the bed edge. Move it further in';
  }

  async removeFromBed(planting: LayoutPlantingDto) {
    if (!this.guardMutate()) return;
    if (planting.startMethod === 'direct_seed' && this.planner.isSavedPlanting(planting.id)) {
      // A confirmed delete happens now; Undo does not bring it back.
      try {
        await this.planner.deletePlantingNow(planting.id);
      } catch (err) {
        this.notices.error(errorMessage(err, 'Something went wrong'));
      }
    } else if (planting.startMethod === 'direct_seed') {
      const d = this.draft();
      if (!d) return;
      this.planner.edit({ ...d, plantings: d.plantings.filter((p) => p.id !== planting.id) });
    } else {
      this.applyDrop(planting.id, planting, { kind: 'tray' });
    }
    this.refreshFlags();
  }

  /** Sown or planted out today (ADR 0040): its care starts from today. */
  async markPlanted(planting: LayoutPlantingDto) {
    if (!this.guardMutate()) return;
    try {
      await this.planner.markPlantedNow(planting.id, localIso());
      this.notices.success(`${plantName(planting)} planted`);
    } catch (err) {
      this.notices.error(errorMessage(err, 'Something went wrong'));
    }
  }

  onTrayStart(ev: { plantingId: string }) {
    const d = this.draft();
    const before = d?.plantings.find((p) => p.id === ev.plantingId);
    if (!before || !this.guardMutate()) return;
    this.trayDrag = { plantingId: before.id, before };
  }

  onPlantingDrop(ev: { plantingId: string; before: LayoutPlantingDto; target: DropTarget }) {
    if (!this.guardMutate()) return;
    this.applyDrop(ev.plantingId, ev.before, ev.target);
  }

  onMissedBed() {
    this.notices.miss('Drop missed a bed');
  }

  onOfflineRequired() {
    this.notices.error(new OnlineRequiredError().message);
  }

  refreshFlags() {
    this.planner.refreshFlags();
  }

  private applyDrop(plantingId: string, before: LayoutPlantingDto, target: DropTarget) {
    const d = this.draft();
    if (!d) return;
    const plantings = applyPlantingDrop(
      d.plantings,
      d.beds,
      plantingId,
      before,
      target,
      this.bedId,
    );
    if (target.kind === 'bed') {
      const outcome = plantingDropOutcome(d.beds, plantings, plantingId);
      if (outcome !== 'ok') {
        this.rejectCatalog(outcome, before.spacingInches);
        return;
      }
    }
    this.planner.edit({
      ...d,
      plantings,
    });
    this.refreshFlags();
  }

  private guardMutate(): boolean {
    if (!this.canEdit()) return false;
    if (!this.online() || (typeof navigator !== 'undefined' && navigator.onLine === false)) {
      this.onOfflineRequired();
      return false;
    }
    return true;
  }
}
