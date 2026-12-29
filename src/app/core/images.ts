import { Injectable, inject, signal } from '@angular/core';
import { Api } from './api';

/** the address of an image of another site, or null for the ones of NERDZ and of Gravatar, that are loaded as they are */
export function foreign(src: string): string | null {
  if (!/^(https?:)?\/\//i.test(src)) return null;
  try {
    const u = new URL(src, 'https://nerdz.eu');
    return u.origin === location.origin || /(^|\.)(nerdz\.eu|gravatar\.com)$/.test(u.hostname) ? null : u.href;
  } catch { return null; }
}

/** Where to load the images of the other sites from: the proxy of NERDZ, so that they do not see who looks at them. */
@Injectable({ providedIn: 'root' })
export class Images {
  private api = inject(Api);
  private known = signal<ReadonlyMap<string, string>>(new Map());
  private asked = new Set<string>();

  /** undefined: not known yet, load() asks for it */
  src(src: string): string | undefined { const u = foreign(src); return u ? this.known().get(u) : src; }

  /** the answer for an address does not change: asked once */
  async load(src: string) {
    const u = foreign(src);
    if (!u || this.asked.has(u)) return;
    this.asked.add(u);
    // without the proxy, its own address: an image is not lost
    const to = await this.api.proxied(u).then((r) => r.url, () => u);
    this.known.update((m) => new Map(m).set(u, to));
  }
}
