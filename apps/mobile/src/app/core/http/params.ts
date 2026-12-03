import { HttpParams } from '@angular/common/http';

/**
 * Builds query params, leaving out empty values: the API rejects unknown
 * keys, and an empty filter should mean "no filter".
 */
export function toParams(
  values: object
): HttpParams {
  let params = new HttpParams();
  for (const [key, value] of Object.entries(values)) {
    if (value !== undefined && value !== null && value !== '') {
      params = params.set(key, String(value));
    }
  }
  return params;
}
