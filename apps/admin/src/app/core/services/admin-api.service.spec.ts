import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { AdminApiService } from './admin-api.service';
import { environment } from '../../../environments/environment';

const api = environment.apiUrl;
const meta = { page: 2, limit: 10, total: 25, totalPages: 3 };

describe('AdminApiService', () => {
  let service: AdminApiService;
  let backend: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()]
    });
    service = TestBed.inject(AdminApiService);
    backend = TestBed.inject(HttpTestingController);
  });

  afterEach(() => backend.verify());

  it('reads the flat /orders list and sends filters', () => {
    let result: unknown;
    service.listOrders({ status: 'PAID', search: ' STZ-1 ', page: 2, limit: 10 }).subscribe((r) => (result = r));

    const call = backend.expectOne((req) => req.url === `${api}/orders`);
    expect(call.request.params.get('status')).toBe('PAID');
    expect(call.request.params.get('search')).toBe('STZ-1');
    expect(call.request.params.get('page')).toBe('2');
    call.flush({ success: true, data: [{ id: 'o1' }], meta, message: 'ok' });

    expect(result).toEqual({ data: [{ id: 'o1' }], meta });
  });

  it('narrows orders to one designer or customer', () => {
    service.listOrders({ designerId: 'd1', limit: 8 }).subscribe();
    const call = backend.expectOne((req) => req.url === `${api}/orders`);
    expect(call.request.params.get('designerId')).toBe('d1');
    expect(call.request.params.has('customerId')).toBeFalse();
    expect(call.request.params.get('limit')).toBe('8');
    call.flush({ success: true, data: [], meta });
  });

  it('reads one designer from the nested admin envelope', () => {
    let designer: unknown;
    service.getDesigner('d1').subscribe((d) => (designer = d));
    backend
      .expectOne(`${api}/admin/designers/d1`)
      .flush({ success: true, data: { id: 'd1', designs: [], accountNumberMasked: '••••6789' } });
    expect(designer).toEqual({ id: 'd1', designs: [], accountNumberMasked: '••••6789' });
  });

  it('reads the flat moderation list of ratings with filters', () => {
    let result: unknown;
    service.listRatings({ maxScore: 2, search: ' rude ' }).subscribe((r) => (result = r));
    const call = backend.expectOne((req) => req.url === `${api}/ratings`);
    expect(call.request.params.get('maxScore')).toBe('2');
    expect(call.request.params.get('search')).toBe('rude');
    call.flush({ success: true, data: [{ id: 'r1' }], meta });
    expect(result).toEqual({ data: [{ id: 'r1' }], meta });
  });

  it('removes a rating with an optional reason in the DELETE body', () => {
    service.removeRating('r1', 'Personal details').subscribe();
    service.removeRating('r2').subscribe();

    const withReason = backend.expectOne(`${api}/ratings/r1`);
    expect(withReason.request.method).toBe('DELETE');
    expect(withReason.request.body).toEqual({ reason: 'Personal details' });
    withReason.flush({ success: true, message: 'Rating removed' });

    const without = backend.expectOne(`${api}/ratings/r2`);
    expect(without.request.body).toEqual({});
    without.flush({ success: true, message: 'Rating removed' });
  });

  it('leaves empty filters out of the query', () => {
    service.listReturns({ status: '' }).subscribe();
    const call = backend.expectOne((req) => req.url === `${api}/returns`);
    expect(call.request.params.has('status')).toBeFalse();
    call.flush({ success: true, data: [], meta });
  });

  it('reads the flat /returns and /payouts/withdrawals lists', () => {
    let returns: unknown;
    let withdrawals: unknown;
    service.listReturns().subscribe((r) => (returns = r));
    service.listWithdrawals({ status: 'PENDING' }).subscribe((r) => (withdrawals = r));

    backend.expectOne((req) => req.url === `${api}/returns`).flush({ success: true, data: [{ id: 'r1' }], meta });
    backend
      .expectOne((req) => req.url === `${api}/payouts/withdrawals`)
      .flush({ success: true, data: [{ id: 'w1' }], meta });

    expect(returns).toEqual({ data: [{ id: 'r1' }], meta });
    expect(withdrawals).toEqual({ data: [{ id: 'w1' }], meta });
  });

  it('reads the nested /admin lists', () => {
    let users: unknown;
    let payments: unknown;
    service.listUsers({ search: 'ada', role: 'DESIGNER' }).subscribe((r) => (users = r));
    service.listRefundsDue().subscribe((r) => (payments = r));

    const usersCall = backend.expectOne((req) => req.url === `${api}/admin/users`);
    expect(usersCall.request.params.get('role')).toBe('DESIGNER');
    usersCall.flush({ success: true, data: { data: [{ id: 'u1' }], meta } });
    backend
      .expectOne((req) => req.url === `${api}/admin/payments/refunds-due`)
      .flush({ success: true, data: { data: [{ id: 'p1' }], meta } });

    expect(users).toEqual({ data: [{ id: 'u1' }], meta });
    expect(payments).toEqual({ data: [{ id: 'p1' }], meta });
  });

  it('sends an order note only when there is one', () => {
    service.updateOrderStatus('o1', 'picked-up', '  ').subscribe();
    service.updateOrderStatus('o1', 'reject', 'Out of fabric').subscribe();

    const calls = backend.match((req) => req.url.startsWith(`${api}/orders/o1/`));
    expect(calls[0].request.method).toBe('PATCH');
    expect(calls[0].request.url).toBe(`${api}/orders/o1/picked-up`);
    expect(calls[0].request.body).toEqual({});
    expect(calls[1].request.body).toEqual({ note: 'Out of fabric' });
    calls.forEach((call) => call.flush({ success: true, data: { id: 'o1', status: 'PICKED_UP' } }));
  });

  it('sends waiveCourierFee only when completing a return', () => {
    service.updateReturnStatus('r1', 'approve', { adminNotes: 'ok', waiveCourierFee: true }).subscribe();
    service.updateReturnStatus('r1', 'returned', { waiveCourierFee: true }).subscribe();

    const approve = backend.expectOne(`${api}/returns/r1/approve`);
    expect(approve.request.body).toEqual({ adminNotes: 'ok' });
    approve.flush({ success: true, data: {} });

    const returned = backend.expectOne(`${api}/returns/r1/returned`);
    expect(returned.request.body).toEqual({ waiveCourierFee: true });
    returned.flush({ success: true, data: {} });
  });

  it('sends designer verification with notes', () => {
    service.updateDesignerVerification('d1', false, 'Shop photos missing').subscribe();
    const call = backend.expectOne(`${api}/admin/designers/d1/verify`);
    expect(call.request.body).toEqual({ isVerified: false, notes: 'Shop photos missing' });
    call.flush({ success: true, data: {} });
  });
});
