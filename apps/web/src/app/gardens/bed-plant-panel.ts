import {
  Component,
  OnInit,
  computed,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  rootstockChoice,
  rootstockSupportNote,
  type RootstockOptionGroup,
} from '@hedgerow/garden-layout';
import { RouterLink } from '@angular/router';
import {
  allowsPlant,
  bedAreaKind,
  type AreaKind,
  plantName,
  ROOTSTOCK_LABELS,
  type BedStation,
  type FavoriteListItemDto,
  type PlantSummaryDto,
} from '@hedgerow/shared-types';
import { FavoritesApiService } from '../favorites/favorites-api.service';
import { PlantPicker } from '../plants/plant-picker';
import { EmptyState } from '../ui/empty-state';
import { PlantIcon } from '../ui/plant-icon';
import { NoticeService } from '../ui/notice.service';
import { errorMessage } from '../ui/error-message';

/**
 * Bed View's plant panel: favorites and catalog search, filtered to what the
 * bed's area accepts, each with a Place button. The page does the placing.
 */
@Component({
  selector: 'og-bed-plant-panel',
  standalone: true,
  imports: [FormsModule, RouterLink, PlantPicker, EmptyState, PlantIcon],
  template: `
    @if (canEdit()) {
      <h3>Add a plant</h3>
      @if (station() === 'tree') {
        <label>
          Rootstock
          <select
            name="rootstock"
            [ngModel]="rootstock()"
            (ngModelChange)="rootstockChange.emit($event)"
          >
            @if (unlisted(); as typed) {
              <option [value]="typed">{{ typed }} (as recorded)</option>
            }
            @for (group of rootstockGroups(); track group.sizeClass) {
              <optgroup [label]="group.label">
                @for (o of group.options; track o.value) {
                  <option [value]="o.value">{{ o.label }}</option>
                }
              </optgroup>
            }
          </select>
        </label>
        <p class="muted">The tree's bed takes its spacing on this rootstock.</p>
        @if (supportNote(); as note) {
          <p>{{ note }}</p>
        }
        @if (choice()?.named?.notes; as notes) {
          <p class="muted">{{ notes }}</p>
        }
      }
      @if (!armedId()) {
        <p class="muted">Drag Place onto the bed, or tap Place then tap the bed.</p>
      }
      @if (bedEmpty()) {
        <div class="empty-actions">
          <button type="button" class="btn btn-secondary" (click)="picker()?.focus()">
            Direct seed
          </button>
          <a class="btn btn-secondary" [routerLink]="['/gardens', gardenId(), 'transplants']">
            Transplants
          </a>
        </div>
      }
      @if (shownFavorites().length) {
        <h3>Favorites</h3>
        <ul class="card-list">
          @for (p of shownFavorites(); track p.id) {
            <li class="row">
              <span>
                <strong>{{ plantName(p) }}</strong>
                <span class="muted"> · {{ p.plantType }}</span>
              </span>
              <button
                type="button"
                class="btn btn-primary"
                [attr.aria-label]="'Place ' + plantName(p)"
                [attr.aria-pressed]="armedId() === p.id"
                (pointerdown)="armDown.emit({ event: $event, plant: p })"
                (click)="onPlaceClick($event, p)"
              >
                Place
              </button>
            </li>
          }
        </ul>
      }
      <og-plant-picker
        [filters]="true"
        [live]="true"
        [zone]="zone()"
        [area]="area()"
        (results)="onCatalog($event)"
        (searched)="searched.set(true)"
        (zoneChange)="activeZone.set($event)"
        (failed)="onSearchFailed($event)"
      />
      @if (searched() && catalogHits().length === 0) {
        <og-empty-state title="No plants match" body="Try another name or clear filters." />
      }
      @if (catalogHits().length) {
        <ul class="card-list plant-panel-list">
          @for (p of catalogHits(); track p.id) {
            <li class="row">
              @if (p.illustrationUrl) {
                <img [src]="p.illustrationUrl" alt="" width="32" height="32" decoding="async" />
              } @else {
                <og-plant-icon [plantType]="p.plantType" [cropId]="p.cropId" />
              }
              <span>
                <strong>{{ plantName(p) }}</strong>
                <span class="muted"> · {{ p.plantType }}</span>
                @if (activeZone() !== undefined) {
                  <span class="muted"> · Fits zone {{ activeZone() }}</span>
                }
              </span>
              <button
                type="button"
                class="btn btn-primary"
                [attr.aria-label]="'Place ' + plantName(p)"
                [attr.aria-pressed]="armedId() === p.id"
                (pointerdown)="armDown.emit({ event: $event, plant: p })"
                (click)="onPlaceClick($event, p)"
              >
                Place
              </button>
            </li>
          }
        </ul>
      }
    } @else if (bedEmpty()) {
      <og-empty-state title="This bed is empty" [body]="emptyBody()" />
    }
  `,
})
export class BedPlantPanel implements OnInit {
  readonly plantName = plantName;
  private readonly favoritesApi = inject(FavoritesApiService);
  private readonly notices = inject(NoticeService);
  readonly picker = viewChild(PlantPicker);

  gardenId = input.required<string>();
  /** Whether the bed is a tree bed (asks for a rootstock) or a row. */
  station = input<BedStation | null | undefined>(null);
  /** The type of the bed's area, which decides what it takes. */
  areaKind = input<AreaKind | undefined>(undefined);
  canEdit = input(false);
  /** The plant waiting to be placed, if any. */
  armedId = input<string | null>(null);
  zone = input<number | undefined>(undefined);
  bedEmpty = input(false);
  emptyBody = input('');
  /** The rootstock, by name, of the bed's tree or of the next one placed; it sets the bed's size. */
  rootstock = input(ROOTSTOCK_LABELS.semiDwarf);
  /** The rootstocks to offer, by size class. */
  rootstockGroups = input<RootstockOptionGroup[]>([]);
  /** The tree whose named rootstocks are offered, for their notes; null before one is picked. */
  rootstockSource = input<Pick<PlantSummaryDto, 'namedRootstocks'> | null>(null);
  rootstockChange = output<string>();
  readonly choice = computed(() => rootstockChoice(this.rootstockSource() ?? {}, this.rootstock()));
  readonly supportNote = computed(() => rootstockSupportNote(this.choice()));
  /** A rootstock recorded before it could be picked from a list, kept so it is not lost. */
  readonly unlisted = computed(() => {
    const value = this.rootstock();
    const listed = this.rootstockGroups().some((g) => g.options.some((o) => o.value === value));
    return listed ? null : value;
  });
  armDown = output<{ event: PointerEvent; plant: PlantSummaryDto }>();
  /** Place chosen from the keyboard (Enter or Space), which sends no pointer events. */
  armKey = output<PlantSummaryDto>();

  onPlaceClick(ev: MouseEvent, plant: PlantSummaryDto) {
    // A pointer press already armed it; a keyboard click has no pointer (detail 0).
    if (ev.detail === 0) this.armKey.emit(plant);
  }

  catalogHits = signal<PlantSummaryDto[]>([]);
  favorites = signal<FavoriteListItemDto[]>([]);
  searched = signal(false);
  activeZone = signal<number | undefined>(undefined);

  ngOnInit() {
    if (!this.canEdit()) return;
    this.favoritesApi
      .list()
      .then((page) => this.favorites.set(page.items))
      .catch(() => undefined);
  }

  /** What the bed takes: its area's type, or for an unsaved bed its station's. */
  readonly area = computed(() =>
    bedAreaKind({ areaKind: this.areaKind(), station: this.station() }),
  );

  private accepts(plant: Pick<PlantSummaryDto, 'plantType'>) {
    return allowsPlant(this.area(), plant.plantType);
  }

  onCatalog(items: PlantSummaryDto[]) {
    this.catalogHits.set(items.filter((plant) => this.accepts(plant)));
  }

  onSearchFailed(err: unknown) {
    this.catalogHits.set([]);
    this.notices.error(errorMessage(err, 'Could not search the catalog'));
  }

  /** Favorites the bed accepts, with known spacing, that are still in the catalog. */
  shownFavorites(): PlantSummaryDto[] {
    return this.favorites().flatMap((favorite) => {
      const spacingInches = favorite.plant.spacingInches;
      if (favorite.unavailable || spacingInches == null) return [];
      const plant = { ...favorite.plant, spacingInches };
      return this.accepts(plant) ? [plant] : [];
    });
  }
}
