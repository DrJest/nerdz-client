import { HttpBackend, HttpClient, HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { firstValueFrom, from, switchMap, catchError, throwError } from 'rxjs';

export interface Config { clientId: string; api: string; authorizeUrl: string; streamUrl: string; siteUrl: string; }
interface Tokens { access: string; refresh: string; expires: number; }

const KEY = 'nerdz-session';
const PENDING = 'nerdz-login';
// the API reads profile_messages, project_comments & co. as messages: it is the one to ask for
const SCOPES = ['following', 'messages', 'notifications', 'pms', 'profile', 'projects'].map((s) => s + ':read,write').join(' ') + ' media:write';

const b64url = (b: Uint8Array) => btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const random = (n: number) => b64url(crypto.getRandomValues(new Uint8Array(n)));

/** OAuth2 with PKCE: this is a public client, it has no secret. */
@Injectable({ providedIn: 'root' })
export class Auth {
  // without the interceptor: these requests carry no access token
  private http = new HttpClient(inject(HttpBackend));
  private tokens = signal<Tokens | null>(this.read());
  private refreshing: Promise<string> | null = null;
  config!: Config;
  readonly loggedIn = computed(() => !!this.tokens());

  async init() {
    // an application of NERDZ has one redirect address: config.json has a client id per origin
    const c = await firstValueFrom(this.http.get<Omit<Config, 'clientId'> & { clientId: Record<string, string> }>('config.json'));
    this.config = { ...c, clientId: c.clientId[location.origin] ?? '' };
  }

  private get redirect() { return location.origin + '/callback'; }

  async login(back = '/') {
    const verifier = random(48), state = random(16);
    const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
    sessionStorage.setItem(PENDING, JSON.stringify({ verifier, state, back }));
    location.assign(this.config.authorizeUrl + '?' + new URLSearchParams({
      client_id: this.config.clientId, response_type: 'code', redirect_uri: this.redirect, scope: SCOPES,
      state, code_challenge: b64url(new Uint8Array(hash)), code_challenge_method: 'S256',
    }));
  }

  /** the end of the login: exchanges the code for the tokens, returns the page to go back to */
  async finish(code: string, state: string): Promise<string> {
    const pending = JSON.parse(sessionStorage.getItem(PENDING) || 'null');
    sessionStorage.removeItem(PENDING);
    if (!pending || !state || pending.state !== state) throw new Error('state');
    await this.token({ grant_type: 'authorization_code', code, redirect_uri: this.redirect, code_verifier: pending.verifier });
    return pending.back;
  }

  /** the user leaves: the tokens end on the server too */
  logout() {
    const t = this.read();
    this.forget();
    // the refresh token takes the access token with it (RFC 7009); offline, they expire on their own
    if (t) this.post('/oauth2/revoke', { token: t.refresh || t.access }).catch(() => undefined);
  }
  private forget() { localStorage.removeItem(KEY); this.tokens.set(null); }

  /** a valid access token: refreshed when it is about to expire, once for many requests */
  async access(force = false): Promise<string> {
    const t = this.read();
    if (!t) { this.forget(); throw new Error('logged out'); }
    if (!force && t.expires > Date.now() + 30_000) return t.access;
    return (this.refreshing ??= this.refresh(t).finally(() => (this.refreshing = null)));
  }

  private async refresh(old: Tokens): Promise<string> {
    const run = async () => {
      const now = this.read(); // another tab may have refreshed it while this one waited
      if (now && now.access !== old.access) { this.tokens.set(now); return now.access; }
      try {
        return await this.token({ grant_type: 'refresh_token', refresh_token: old.refresh });
      } catch (e) {
        // the server refused the token: a network error, or one of the server, is not a reason to log out
        const status = e instanceof HttpErrorResponse ? e.status : 400;
        if (status >= 400 && status < 500 && status !== 429) this.forget();
        throw e;
      }
    };
    return navigator.locks ? navigator.locks.request('nerdz-refresh', run) : run();
  }

  private post = <T>(path: string, params: Record<string, string>) => firstValueFrom(this.http.post<T>(
    this.config.api + path, new URLSearchParams(params).toString(), { headers: { 'Content-Type': 'application/x-www-form-urlencoded' } }));

  private async token(params: Record<string, string>): Promise<string> {
    // the empty secret is how the API recognises a public client
    const r = await this.post<{ access_token?: string; refresh_token?: string; expires_in: number; error_description?: string }>(
      '/oauth2/token', { ...params, client_id: this.config.clientId, client_secret: '' });
    if (!r.access_token) throw new Error(r.error_description || 'token'); // the errors came with status 200
    const t = { access: r.access_token, refresh: r.refresh_token || '', expires: Date.now() + r.expires_in * 1000 };
    localStorage.setItem(KEY, JSON.stringify(t));
    this.tokens.set(t);
    return t.access;
  }

  private read(): Tokens | null {
    try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { return null; }
  }
}

/** adds the access token to the requests to the API, and only to those */
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const auth = inject(Auth);
  if (!auth.config || !req.url.startsWith(auth.config.api + '/')) return next(req);
  const send = (t: string) => next(req.clone({ setHeaders: { Authorization: 'Bearer ' + t } }));
  return from(auth.access()).pipe(
    switchMap((t) => send(t).pipe(catchError((e: HttpErrorResponse) =>
      // the token expired or was revoked: one refresh, one retry. A 401 with a JSON answer is
      // a permission the application does not have: a new token would not have it either
      e.status === 401 && !e.error?.message ? from(auth.access(true)).pipe(switchMap(send)) : throwError(() => e)))),
  );
};

export const loggedIn: CanActivateFn = (_r, state) =>
  inject(Auth).loggedIn() || inject(Router).createUrlTree(['/login'], { queryParams: { back: state.url } });
