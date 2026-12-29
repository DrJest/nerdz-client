import { Component, computed, effect, inject, input } from '@angular/core';
import { Router } from '@angular/router';
import { Api } from '../core/api';
import { Auth } from '../core/auth';
import { I18n } from '../core/i18n';
import { Images } from '../core/images';
import { embed, hasReactions, internalPath, markdown } from '../core/markdown';
import { Device } from '../core/models';

const ICONS = {
  menu: 'M4 7h16M4 12h16M4 17h16', search: 'M18 11a7 7 0 1 1-14 0 7 7 0 0 1 14 0ZM20 20l-3.5-3.5',
  user: 'M16 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM4 21a8 8 0 0 1 16 0', mail: 'M3 5h18v14H3zM3 6l9 7 9-7',
  bell: 'M6 8a6 6 0 1 1 12 0c0 7 3 8 3 8H3s3-1 3-8M10.3 21a1.9 1.9 0 0 0 3.4 0',
  settings: 'M4 7h9M17 7h3M4 17h3M11 17h9M17 7a2 2 0 1 1-4 0 2 2 0 0 1 4 0ZM11 17a2 2 0 1 1-4 0 2 2 0 0 1 4 0Z',
  logout: 'M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9',
};
@Component({ selector: 'svg[nzIcon]', template: '<svg:path [attr.d]="d()" />',
  host: { viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': '2', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' } })
export class Icon {
  readonly nzIcon = input.required<keyof typeof ICONS>();
  readonly d = computed(() => ICONS[this.nzIcon()]);
}

/** the devices a user is online with */
@Component({ selector: 'nz-devices', host: { class: 'contents' }, template: `
  @if (on()?.includes('desktop')) { <svg class="on-desktop" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" role="img" [attr.aria-label]="t('onDesktop')"><title>{{ t('onDesktop') }}</title><rect x="2.5" y="4" width="19" height="12.5" rx="2" /><path d="M8 20.5h8M12 16.5v4" /></svg> }
  @if (on()?.includes('mobile')) { <svg class="on-mobile" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" role="img" [attr.aria-label]="t('onMobile')"><title>{{ t('onMobile') }}</title><rect x="7" y="2.5" width="10" height="19" rx="2" /><path d="M11 18.5h2" /></svg> }` })
export class Devices { readonly on = input<Device[] | null | undefined>(null); readonly t = inject(I18n).t; }

@Component({ selector: 'img[nzAvatar]', template: '', host: { alt: '', loading: 'lazy', '[src]': 'src()', '(error)': 'failed($event)' } })
export class Avatar {
  private images = inject(Images);
  constructor() { effect(() => { this.images.load(this.nzAvatar() ?? ''); }); }
  readonly nzAvatar = input<string | undefined>('');
  readonly size = input(64);
  readonly src = computed(() => {
    const u = this.images.src(this.nzAvatar() ?? '');
    if (!u) return 'images/default-avatar.png';
    const own = /^(.*\/[0-9A-Za-z]+)\.256\.webp$/.exec(u);
    if (own) return `${own[1]}.${this.size() <= 64 ? 64 : this.size() <= 128 ? 128 : 256}.webp`;
    return /gravatar\.com\/avatar/.test(u) ? `${u.split('?')[0]}?d=mp&s=${this.size()}` : u;
  });
  failed(e: Event) { const i = e.target as HTMLImageElement; if (!i.src.endsWith('default-avatar.png')) i.src = 'images/default-avatar.png'; }
}

/** the player of a link the user clicked, built from its id only: nothing is asked to the site before */
function player(href: string): HTMLIFrameElement | null {
  const src = embed(href)?.src;
  if (!src) return null;
  const f = document.createElement('iframe');
  Object.assign(f, { src, width: '560', height: '315', allowFullscreen: true, title: 'Video', referrerPolicy: 'strict-origin-when-cross-origin' });
  f.allow = 'autoplay; fullscreen; picture-in-picture';
  return f;
}

const calm = matchMedia('(prefers-reduced-motion: reduce)');
/** a message: Markdown, sanitized by Angular. The links to NERDZ stay in the client. */
@Component({ selector: '[nzMessage]', template: '', host: { '[innerHTML]': 'html()', '(click)': 'click($event)' } })
export class Message {
  readonly nzMessage = input.required<string>();
  private proxy = inject(Images);
  private rendered = computed(() => {
    const unknown: string[] = [];
    const html = markdown(this.nzMessage(), hasReactions(this.nzMessage()) ? this.images() : undefined,
      (src) => { const to = this.proxy.src(src); if (to === undefined) unknown.push(src); return to; });
    return { html, unknown };
  });
  readonly html = computed(() => this.rendered().html);
  private api = inject(Api);
  private images = computed(() => new Map((this.api.reactionImages() ?? []).map((r) => [r.name, calm.matches ? r.still : r.url])));
  constructor() {
    effect(() => { if (hasReactions(this.nzMessage())) this.api.loadReactionImages().catch(() => undefined); });
    effect(() => this.rendered().unknown.forEach((src) => this.proxy.load(src)));
  }
  private router = inject(Router);
  private site = inject(Auth).config.siteUrl;
  click(e: MouseEvent) {
    const a = (e.target as Element).closest('a');
    const href = a?.getAttribute('href');
    const frame = player(href ?? '');
    if (a?.classList.contains('yt_frame') && frame) { e.preventDefault(); a.replaceWith(frame); return; }
    if (!a || !href) return;
    const path = internalPath(href, this.site);
    if (path && (e.ctrlKey || e.metaKey || e.shiftKey)) { e.preventDefault(); window.open(path, '_blank', 'noopener'); return; }
    e.preventDefault();
    if (path) this.router.navigateByUrl(path);
    else if (/^(https?|mailto):/i.test(a.href)) window.open(a.href, '_blank', 'noopener,noreferrer');
  }
}
