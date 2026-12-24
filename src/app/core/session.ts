import { Injectable, effect, inject, signal, untracked } from '@angular/core';
import { Api } from './api';
import { Auth } from './auth';
import { UserInfo } from './models';

/** The user, and the counters kept up to date by the stream of the API (or by polling). */
@Injectable({ providedIn: 'root' })
export class Session {
  private api = inject(Api);
  private auth = inject(Auth);
  readonly me = signal<UserInfo | null>(null);
  readonly lang = signal('en');
  readonly notifications = signal(0);
  readonly pms = signal(0);
  /** changes at every event of the stream */
  readonly tick = signal(0);
  private socket: WebSocket | null = null;
  private retry = 0;
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    effect(() => { const on = this.auth.loggedIn(); untracked(() => (on ? this.start() : this.stop())); });
    setInterval(() => { if (this.auth.loggedIn() && !document.hidden && this.socket?.readyState !== WebSocket.OPEN) this.refresh(); }, 60_000);
  }

  private async start() {
    try {
      const me = await this.api.me();
      this.me.set(me);
      this.api.settings().then((s) => this.lang.set(String(s['boardLang'] || 'en'))).catch(() => undefined);
      this.refresh();
      this.connect();
    } catch { if (this.auth.loggedIn()) this.timer = setTimeout(() => this.start(), 10_000); }
  }

  /** the user changed their picture */
  reload() { this.api.me().then((m) => this.me.set(m), () => undefined); }

  private stop() {
    clearTimeout(this.timer);
    this.socket?.close();
    this.socket = null;
    this.me.set(null); this.notifications.set(0); this.pms.set(0);
  }

  async refresh() {
    const c = await this.api.counts().catch(() => null);
    if (c) { this.notifications.set(c.notifications); this.pms.set(c.pms); }
  }

  private async connect() {
    if (!this.auth.config.streamUrl) return;
    let ws: WebSocket;
    try {
      // the token goes in a subprotocol: in the address it would end up in the logs
      ws = new WebSocket(this.auth.config.streamUrl, ['nerdz', 'nerdz.read', 'access_token.' + (await this.auth.access())]);
    } catch { return; } // polling
    this.socket = ws;
    ws.onopen = () => (this.retry = 0);
    ws.onmessage = (m) => {
      try { if (JSON.parse(m.data).data?.type === 'ping') return; } catch { return; }
      this.refresh();
      this.tick.update((n) => n + 1);
    };
    ws.onclose = () => {
      if (this.socket !== ws) return;
      this.timer = setTimeout(() => this.connect(), Math.min(60_000, 2000 * 2 ** this.retry++));
    };
  }
}
