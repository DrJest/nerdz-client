import { Component, DestroyRef, ElementRef, afterNextRender, computed, effect, inject, input, signal, untracked, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { PAGE, errorText } from '../core/api';
import { I18n } from '../core/i18n';
import { FeedEvent, missingPosts, newPosts, postKey, withNew } from '../core/live';
import { BoardType, Post } from '../core/models';
import { Session } from '../core/session';
import { PostView } from './post';

/** last: the last post shown, count: how many are shown */
export type Loader = (last: Post | undefined, count: number) => Promise<Post[]>;

/** Posts loaded as the page scrolls. A new loader starts the list again. With live the new ones
    arrive on their own: at once to who is at the top, with a button to who reads further down. */
@Component({
  selector: 'nz-post-list', imports: [PostView],
  template: `
    @if (fresh(); as n) { <div class="feed-new" role="status"><button type="button" (click)="showNew(true)">{{ t('newPosts') }}{{ n < waiting().length ? ' (' + n + ')' : '' }}</button></div> }
    <div id="postlist">
      @for (p of posts(); track p.type + p.hpid) { <div nzPost [post]="p" (postChange)="replace($event)" (removed)="drop(p)"></div> }
      @if (error()) { <p class="card error" role="alert">{{ error() }} <button type="button" (click)="more()">{{ t('retry') }}</button></p> }
      @else if (loading()) { <h3 id="scrtxt" aria-live="polite">{{ t('loading') }}</h3> }
      @else if (!posts().length) { <p class="card">{{ t('nothing') }}</p> }
    </div>
    <div #end class="list-end"></div>`,
})
export class PostList {
  readonly loader = input.required<Loader>();
  /** the list is the home, or a board: null when it has no new posts to wait for */
  readonly live = input<'home' | { kind: BoardType; board: number } | null>(null);
  readonly posts = signal<Post[]>([]);
  readonly loading = signal(false);
  readonly error = signal('');
  /** the first page of the list, when it has posts that are not shown */
  readonly waiting = signal<Post[]>([]);
  readonly fresh = computed(() => newPosts(this.waiting(), this.posts()).length);
  readonly t = inject(I18n).t;
  private host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private done = false;
  private run = 0;
  private end = viewChild.required<ElementRef<HTMLElement>>('end');
  private near = false;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private checking = false;
  private again = false;

  constructor() {
    const destroy = inject(DestroyRef);
    effect(() => { this.loader(); untracked(() => this.reload()); });
    afterNextRender(() => {
      const o = new IntersectionObserver(([e]) => { this.near = e.isIntersecting; if (this.near && !this.error()) this.more(); }, { rootMargin: '600px' });
      o.observe(this.end().nativeElement);
      destroy.onDestroy(() => o.disconnect());
    });
    inject(Session).feed.pipe(takeUntilDestroyed()).subscribe((e) => this.event(e));
    destroy.onDestroy(() => { this.run++; clearTimeout(this.timer); });
  }
  reload() { this.run++; this.done = false; this.loading.set(false); this.posts.set([]); this.waiting.set([]); return this.more(); }

  async more(): Promise<void> {
    if (this.loading() || this.done) return;
    const run = this.run;
    this.loading.set(true); this.error.set('');
    try {
      const last = this.posts().at(-1), list = await this.loader()(last, this.posts().length);
      if (run !== this.run) return; // another list was asked meanwhile
      const seen = new Set(this.posts().map(postKey)), older = list.filter((p) => !seen.has(postKey(p)));
      this.done = list.length < PAGE || !older.length;
      this.posts.update((l) => [...l, ...older]);
    } catch (e) { if (run === this.run) this.error.set(errorText(e)); return; }
    finally { if (run === this.run) this.loading.set(false); }
    // still at the end after the new posts: the observer reports only changes
    setTimeout(() => { if (run === this.run && this.near) this.more(); }, 100);
  }
  replace(p: Post) { this.posts.update((l) => l.map((x) => (postKey(x) === postKey(p) ? p : x))); }
  drop(p: { type: BoardType; hpid: number }) {
    const others = (l: Post[]) => l.filter((x) => postKey(x) !== postKey(p));
    this.posts.update(others); this.waiting.update(others);
  }

  private event(e: FeedEvent | null) {
    const live = this.live();
    if (e?.what === 'post_delete') this.dropLive({ type: e.kind, hpid: e.hpid });
    else if (live && (!e || (e.what === 'post' && (live === 'home' || (live.kind === e.kind && live.board === e.board))))) {
      // several at once are one request
      this.timer ??= setTimeout(() => { this.timer = undefined; this.check(); }, 300);
    }
  }
  /** not from under who writes a comment to it, or edits it */
  private dropLive(p: { type: BoardType; hpid: number }) {
    const el = this.host.querySelector(`#post${p.hpid}${p.type === 'project' ? 'p' : ''}`);
    const written = [...(el?.querySelectorAll('textarea') ?? [])].some((a) => a.value.trim());
    if (!written && !el?.contains(document.activeElement)) this.drop(p);
  }
  private async check() {
    if (this.checking) { this.again = true; return; }
    const run = this.run;
    this.checking = true;
    try {
      const page = await this.loader()(undefined, 0);
      if (run === this.run && !this.loading()) {
        missingPosts(page, this.posts()).forEach((p) => this.dropLive(p));
        this.waiting.set(newPosts(page, this.posts()).length ? page : []);
        const at = document.activeElement, writing = !!at && /^(TEXTAREA|INPUT|SELECT)$/.test(at.tagName) && this.host.contains(at);
        if (scrollY <= 8 && !writing) this.showNew();
      } else if (run === this.run) this.again = true;
    } catch { /* the next event, or the next time the page is shown */ } finally {
      this.checking = false;
      if (this.again) { this.again = false; this.timer ??= setTimeout(() => { this.timer = undefined; this.check(); }, 1000); }
    }
  }
  showNew(up = false) {
    const page = this.waiting(), shown = this.posts(), next = withNew(page, shown);
    this.waiting.set([]);
    if (next === page) { this.run++; this.loading.set(false); this.done = page.length < PAGE; } // it starts again
    this.posts.set(next);
    if (up) scrollTo({ top: 0, behavior: 'smooth' });
  }
}
