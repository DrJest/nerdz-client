import { Component, DestroyRef, ElementRef, afterNextRender, effect, inject, input, signal, untracked, viewChild } from '@angular/core';
import { PAGE, errorText } from '../core/api';
import { I18n } from '../core/i18n';
import { Post } from '../core/models';
import { PostView } from './post';

/** last: the last post shown, count: how many are shown */
export type Loader = (last: Post | undefined, count: number) => Promise<Post[]>;

/** posts loaded as the page scrolls. A new loader starts the list again. */
@Component({
  selector: 'nz-post-list', imports: [PostView],
  template: `
    <div id="postlist">
      @for (p of posts(); track p.type + p.hpid; let i = $index) { <div nzPost [post]="p" (postChange)="replace(i, $event)" (removed)="drop(p)"></div> }
      @if (error()) { <p class="card error" role="alert">{{ error() }} <button type="button" (click)="more()">{{ t('retry') }}</button></p> }
      @else if (loading()) { <h3 id="scrtxt" aria-live="polite">{{ t('loading') }}</h3> }
      @else if (!posts().length) { <p class="card">{{ t('nothing') }}</p> }
    </div>
    <div #end class="list-end"></div>`,
})
export class PostList {
  readonly loader = input.required<Loader>();
  readonly posts = signal<Post[]>([]);
  readonly loading = signal(false);
  readonly error = signal('');
  readonly t = inject(I18n).t;
  private done = false;
  private run = 0;
  private end = viewChild.required<ElementRef<HTMLElement>>('end');
  private near = false;

  constructor() {
    const destroy = inject(DestroyRef);
    effect(() => { this.loader(); untracked(() => this.reload()); });
    afterNextRender(() => {
      const o = new IntersectionObserver(([e]) => { this.near = e.isIntersecting; if (this.near && !this.error()) this.more(); }, { rootMargin: '600px' });
      o.observe(this.end().nativeElement);
      destroy.onDestroy(() => o.disconnect());
    });
    destroy.onDestroy(() => this.run++);
  }
  reload() { this.run++; this.done = false; this.loading.set(false); this.posts.set([]); return this.more(); }

  async more(): Promise<void> {
    if (this.loading() || this.done) return;
    const run = this.run;
    this.loading.set(true); this.error.set('');
    try {
      const shown = this.posts(), list = await this.loader()(shown.at(-1), shown.length);
      if (run !== this.run) return; // another list was asked meanwhile
      const seen = new Set(shown.map((p) => p.type + p.hpid));
      const fresh = list.filter((p) => !seen.has(p.type + p.hpid));
      this.done = list.length < PAGE || !fresh.length;
      this.posts.set([...shown, ...fresh]);
    } catch (e) { if (run === this.run) this.error.set(errorText(e)); return; }
    finally { if (run === this.run) this.loading.set(false); }
    // still at the end after the new posts: the observer reports only changes
    setTimeout(() => { if (run === this.run && this.near) this.more(); }, 100);
  }
  replace(i: number, p: Post) { this.posts.update((l) => l.map((x, j) => (j === i ? p : x))); }
  drop(p: Post) { this.posts.update((l) => l.filter((x) => x.hpid !== p.hpid || x.type !== p.type)); }
}
