import { ChangeDetectionStrategy, Component, PLATFORM_ID, inject, signal } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { RouterLink } from '@angular/router';
import { API_URL, ApiResponse } from '../core/api';
import { IconComponent } from './icon.component';

/** The fields of GET /designers that the cards use. */
interface DesignerSummary {
  id: string;
  businessName: string;
  shopCity?: string | null;
  shopState?: string | null;
  averageRating?: number | null;
  totalCompletedOrders?: number | null;
  user?: { avatarUrl?: string | null } | null;
  _count?: { designs?: number } | null;
}

interface DesignerCard {
  id: string;
  name: string;
  initials: string;
  place: string;
  avatarUrl: string;
  rating: string;
  orders: number;
  designs: number;
}

/**
 * Verified designers from the live API, on the home page. Loaded in the
 * browser only, so prerendered HTML never carries stale designer data, and
 * the whole section stays hidden while the list is empty or unavailable.
 * There is no web profile page yet, so cards point to the app download.
 */
@Component({
  selector: 'app-featured-designers',
  standalone: true,
  imports: [RouterLink, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (designers().length) {
      <section class="section bg-white" aria-labelledby="featured-designers-title">
        <div class="container-site">
          <div class="flex flex-wrap items-end justify-between gap-6">
            <div class="max-w-2xl">
              <p class="eyebrow">Featured designers</p>
              <h2 id="featured-designers-title">Designers taking orders on Steeze</h2>
              <p class="mt-4 text-ink-600">Every one is verified by the Steeze team. Browse their catalogues and order in the app.</p>
            </div>
            <a routerLink="/" fragment="download" class="btn-ghost">Get the app to order <app-icon name="arrow-right" [size]="18" /></a>
          </div>

          <ul class="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            @for (designer of designers(); track designer.id) {
              <li>
                <a
                  routerLink="/"
                  fragment="download"
                  class="card flex h-full items-center gap-4 no-underline transition hover:-translate-y-1 hover:border-indigo-200"
                  [attr.aria-label]="designer.name + ': get the Steeze app to see their designs'"
                >
                  @if (designer.avatarUrl) {
                    <img
                      [src]="designer.avatarUrl"
                      alt=""
                      width="64"
                      height="64"
                      loading="lazy"
                      class="h-16 w-16 shrink-0 rounded-full object-cover ring-2 ring-linen-200"
                    />
                  } @else {
                    <span
                      class="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-indigo-700 font-display text-xl font-semibold text-marigold-400"
                      aria-hidden="true"
                      >{{ designer.initials }}</span
                    >
                  }
                  <span class="min-w-0">
                    <span class="flex items-center gap-1.5 font-semibold text-indigo-900">
                      <span class="truncate">{{ designer.name }}</span>
                      <span class="shrink-0 text-indigo-600"><app-icon name="badge-check" [size]="16" label="Verified" /></span>
                    </span>
                    @if (designer.place) {
                      <span class="mt-0.5 flex items-center gap-1 text-sm text-ink-600">
                        <app-icon name="map-pin" [size]="14" /> {{ designer.place }}
                      </span>
                    }
                    <span class="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-ink-600">
                      @if (designer.rating) {
                        <span class="inline-flex items-center gap-1">
                          <span class="text-marigold-700"><app-icon name="star" [size]="14" /></span>
                          <span><span class="sr-only">Rated </span>{{ designer.rating }}<span class="sr-only"> out of 5</span></span>
                        </span>
                      } @else {
                        <span>New on Steeze</span>
                      }
                      @if (designer.orders) {
                        <span>{{ designer.orders }} {{ designer.orders === 1 ? 'order' : 'orders' }} completed</span>
                      }
                      @if (designer.designs) {
                        <span>{{ designer.designs }} {{ designer.designs === 1 ? 'design' : 'designs' }}</span>
                      }
                    </span>
                  </span>
                </a>
              </li>
            }
          </ul>
        </div>
      </section>
    }
  `
})
export class FeaturedDesignersComponent {
  readonly designers = signal<DesignerCard[]>([]);

  constructor() {
    if (!isPlatformBrowser(inject(PLATFORM_ID))) {
      return;
    }

    inject(HttpClient)
      .get<ApiResponse<DesignerSummary[]>>(`${API_URL}/designers`, { params: { limit: 6 } })
      .subscribe({
        next: (res) => this.designers.set(Array.isArray(res?.data) ? res.data.map(toCard) : []),
        // No designers to show: the section stays hidden.
        error: () => undefined
      });
  }
}

function toCard(designer: DesignerSummary): DesignerCard {
  const name = designer.businessName?.trim() || 'Steeze designer';
  const rating = Number(designer.averageRating ?? 0);
  const avatar = designer.user?.avatarUrl ?? '';

  return {
    id: designer.id,
    name,
    initials: name
      .split(/\s+/)
      .slice(0, 2)
      .map((word) => word.charAt(0).toUpperCase())
      .join(''),
    place: [designer.shopCity, designer.shopState]
      .map((part) => part?.trim())
      .filter((part, i, all) => part && all.indexOf(part) === i)
      .join(', '),
    avatarUrl: avatar.startsWith('https://') ? avatar : '',
    rating: rating > 0 ? rating.toFixed(1) : '',
    orders: Number(designer.totalCompletedOrders ?? 0),
    designs: Number(designer._count?.designs ?? 0)
  };
}
