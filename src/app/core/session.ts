import { Injectable, effect, inject, signal, untracked } from '@angular/core';
import { Subject } from 'rxjs';
import { Api } from './api';
import { Auth } from './auth';
import { FeedEvent, postKey } from './live';
import { BoardType, Device, UserInfo } from './models';

/** The user, and what the stream of the API says live: the counters (polled without it), who is
    online, the messages that are new, edited or deleted. */
@Injectable({ providedIn: 'root' })
export class Session {
  private api = inject(Api);
  private auth = inject(Auth);
  readonly me = signal<UserInfo | null>(null);
  readonly lang = signal('en');
  readonly notifications = signal(0);
  readonly pms = signal(0);
  /** changes at every notification or private message */
  readonly tick = signal(0);
  /** the followed users that are online, with their devices: null until the stream says it */
  readonly online = signal<ReadonlyMap<number, Device[]> | null>(null);
  /** null: something may have been missed (hidden page, no connection), look again */
  readonly feed = new Subject<FeedEvent | null>();
  private missed = false;
  private watched = new Map<string, { kind: BoardType; hpid: number; times: number }>();
  private watchTimer: ReturnType<typeof setTimeout> | undefined;
  private socket: WebSocket | null = null;
  private connected = false;
  private retry = 0;
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    effect(() => { const on = this.auth.loggedIn(); untracked(() => (on ? this.start() : this.stop())); });
    setInterval(() => { if (this.auth.loggedIn() && !document.hidden && this.socket?.readyState !== WebSocket.OPEN) this.refresh(); }, 60_000);
    document.addEventListener('visibilitychange', () => { if (!document.hidden && this.missed) { this.missed = false; this.feed.next(null); } });
  }

  private async start() {
    try {
      const me = await this.api.me();
      this.me.set(me);
      // lang is the language of the posts, boardLang the one of the website
      this.api.settings().then((s) => this.lang.set(String(s['lang'] || 'en'))).catch(() => undefined);
      this.refresh();
      this.connect();
    } catch { if (this.auth.loggedIn()) this.timer = setTimeout(() => this.start(), 10_000); }
  }

  /** the user changed their picture */
  reload() { this.api.me().then((m) => this.me.set(m), () => undefined); }

  private stop() {
    clearTimeout(this.timer);
    const ws = this.socket;
    this.socket = null; this.connected = false;
    ws?.close();
    this.me.set(null); this.notifications.set(0); this.pms.set(0); this.online.set(null);
  }

  async refresh() {
    const c = await this.api.counts().catch(() => null);
    if (c) { this.notifications.set(c.notifications); this.pms.set(c.pms); }
  }

  /** asks for the events of the comments of a post, until the function returned is called */
  watch(kind: BoardType, hpid: number): () => void {
    const key = postKey({ type: kind, hpid }), w = this.watched.get(key) ?? { kind, hpid, times: 0 };
    w.times++;
    this.watched.set(key, w);
    this.sayWatched();
    return () => { if (!--w.times) { this.watched.delete(key); this.sayWatched(); } };
  }
  private sayWatched() {
    clearTimeout(this.watchTimer);
    this.watchTimer = setTimeout(() => {
      // the server takes 50: the last ones opened
      const watch = [...this.watched.values()].slice(-50).map(({ kind, hpid }) => ({ kind, hpid }));
      if (this.socket?.readyState === WebSocket.OPEN) this.socket.send(JSON.stringify({ watch }));
    }, 50);
  }

  private tell(e: FeedEvent | null) {
    // while the page is hidden nothing is asked: it catches up when it is shown
    if (document.hidden) this.missed = true; else this.feed.next(e);
  }

  private async connect() {
    if (!this.auth.config.streamUrl) return;
    let ws: WebSocket;
    try {
      const device: Device = matchMedia('(pointer: coarse)').matches ? 'mobile' : 'desktop';
      // the token goes in a subprotocol: in the address it would end up in the logs
      ws = new WebSocket(this.auth.config.streamUrl, ['nerdz', 'nerdz.online', 'nerdz.' + device, 'nerdz.read', 'nerdz.presence', 'nerdz.feed',
        'access_token.' + (await this.auth.access())]);
    } catch { return; } // polling
    this.socket = ws;
    ws.onopen = () => {
      this.retry = 0;
      if (this.watched.size) this.sayWatched();
      if (this.connected) this.tell(null);
      this.connected = true;
    };
    ws.onmessage = (m) => {
      let data: { type?: string; online?: { id: number; devices: Device[] | null }[] } & Partial<FeedEvent>;
      try { data = JSON.parse(m.data).data ?? {}; } catch { return; }
      if (data.type === 'ping') return;
      if (data.type === 'presence') { this.online.set(new Map((data.online ?? []).map((u) => [u.id, u.devices ?? []]))); return; }
      if (data.type === 'feed') { this.tell(data as FeedEvent); return; }
      this.refresh();
      this.tick.update((n) => n + 1);
    };
    ws.onclose = () => {
      if (this.socket !== ws) return;
      this.timer = setTimeout(() => this.connect(), Math.min(60_000, 2000 * 2 ** this.retry++));
    };
  }
}
