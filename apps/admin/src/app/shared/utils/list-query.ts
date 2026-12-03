import { ActivatedRoute, ParamMap, Router } from '@angular/router';
import { PageEvent } from '@angular/material/paginator';

/**
 * List pages keep their filters and page in the URL (`?status=PAID&page=2`),
 * so links from the dashboard and sidebar open a filtered list and the back
 * button restores it.
 */
export const PAGE_SIZES = [10, 20, 50, 100];
export const DEFAULT_PAGE_SIZE = 20;

export function readPage(params: ParamMap): number {
  const page = Number(params.get('page'));
  return Number.isInteger(page) && page > 0 ? page : 1;
}

export function readLimit(params: ParamMap): number {
  const limit = Number(params.get('limit'));
  return PAGE_SIZES.includes(limit) ? limit : DEFAULT_PAGE_SIZE;
}

/** The value of `key` when it is one of `allowed`, else ''. */
export function readOption<T extends string>(params: ParamMap, key: string, allowed: readonly T[]): T | '' {
  const value = params.get(key) ?? '';
  return (allowed as readonly string[]).includes(value) ? (value as T) : '';
}

export type QueryPatch = Record<string, string | number | null>;

export function patchQuery(router: Router, route: ActivatedRoute, patch: QueryPatch): void {
  router.navigate([], {
    relativeTo: route,
    queryParams: patch,
    queryParamsHandling: 'merge',
    replaceUrl: true
  });
}

/** Query params for a paginator event; defaults are left out of the URL. */
export function pagePatch(event: PageEvent): QueryPatch {
  return {
    page: event.pageIndex > 0 ? event.pageIndex + 1 : null,
    limit: event.pageSize !== DEFAULT_PAGE_SIZE ? event.pageSize : null
  };
}
