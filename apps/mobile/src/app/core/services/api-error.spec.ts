import { HttpErrorResponse } from '@angular/common/http';
import { readApiError } from './api-error';

describe('readApiError', () => {
  it('returns the message the API sent', () => {
    const error = new HttpErrorResponse({
      status: 400,
      error: { success: false, message: 'Choose a size: S, M, L', statusCode: 400 }
    });
    expect(readApiError(error, 'fallback')).toBe('Choose a size: S, M, L');
  });

  it('returns the first validation message from an array', () => {
    const error = new HttpErrorResponse({
      status: 400,
      error: { message: ['password must be longer than or equal to 8 characters'] }
    });
    expect(readApiError(error, 'fallback')).toBe(
      'password must be longer than or equal to 8 characters'
    );
  });

  it('says the device is offline when the request never arrived', () => {
    const error = new HttpErrorResponse({ status: 0, error: new ProgressEvent('error') });
    expect(readApiError(error, 'fallback')).toContain('offline');
  });

  it('falls back when there is no usable message', () => {
    expect(readApiError(new HttpErrorResponse({ status: 500, error: {} }), 'fallback')).toBe(
      'fallback'
    );
    expect(
      readApiError(new HttpErrorResponse({ status: 500, error: { message: '  ' } }), 'fallback')
    ).toBe('fallback');
    expect(readApiError(null, 'fallback')).toBe('fallback');
    expect(readApiError(new Error('boom'), 'fallback')).toBe('fallback');
  });
});
