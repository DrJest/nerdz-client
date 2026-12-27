import { HttpBackend, HttpErrorResponse, HttpRequest, HttpResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { Auth } from './auth';

describe('the session', () => {
  const asked: HttpRequest<unknown>[] = [];
  const open = (status: number) => {
    asked.length = 0;
    localStorage.setItem('nerdz-session', JSON.stringify({ access: 'a', refresh: 'r', expires: 0 }));
    TestBed.configureTestingModule({ providers: [{ provide: HttpBackend, useValue: { handle: (r: HttpRequest<unknown>) => {
      asked.push(r);
      return status >= 200 && status < 300 ? of(new HttpResponse({ status, body: null })) : throwError(() => new HttpErrorResponse({ status }));
    } } }] });
    const auth = TestBed.inject(Auth);
    auth.config = { api: '/api/v1', clientId: '1' } as Auth['config'];
    return auth;
  };
  afterEach(() => localStorage.clear());

  it('ends when the server refuses to renew it', async () => { const a = open(400); await expect(a.access()).rejects.toBeTruthy(); expect(a.loggedIn()).toBe(false); });
  it('stays when the server, or the network, does not work', async () => {
    for (const status of [500, 0]) { TestBed.resetTestingModule(); const a = open(status); await expect(a.access()).rejects.toBeTruthy(); expect(a.loggedIn()).toBe(true); }
  });
  it('is revoked when the user leaves', () => {
    const a = open(200); a.logout();
    expect(a.loggedIn()).toBe(false);
    expect([asked[0].url, asked[0].body]).toEqual(['/api/v1/oauth2/revoke', 'token=r']);
  });
});
