import { Component, ElementRef, computed, inject, input, model, signal, viewChild } from '@angular/core';
import { Api, errorText } from '../core/api';
import { I18n } from '../core/i18n';
import { MAX_MB, Media } from '../core/media';
import { Reaction, ReactionImage } from '../core/models';
import { Session } from '../core/session';

const calm = matchMedia('(prefers-reduced-motion: reduce)');
const NAME = /^[a-z0-9_]{2,32}$/;
/** a name for a new reaction, from the one of its file */
export const reactionName = (file: string) =>
  file.replace(/\.[^.]*$/, '').toLowerCase().replace(/[^a-z0-9_]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 32);

/** the reactions to a message after the user added or removed theirs */
export function toggled(list: Reaction[], image: ReactionImage, on: boolean): Reaction[] {
  const old = list.find((r) => r.name === image.name);
  if (!old) return on ? [...list, { ...image, count: 1, reacted: true }] : list;
  if (old.reacted === on) return list;
  return list.map((r) => (r === old ? { ...r, reacted: on, count: r.count + (on ? 1 : -1) } : r)).filter((r) => r.count > 0);
}

/** The reactions to a post, a comment or a private message, with the picker to add one. */
@Component({
  selector: 'nz-reactions', host: { class: 'reactions' },
  template: `
    @for (r of list(); track r.name) {
      <button type="button" class="reaction" [class.mine]="r.reacted" [attr.aria-pressed]="r.reacted" [title]="who()[r.name] || ':' + r.name + ':'"
        (mouseenter)="names()" (focus)="names()" (click)="set(r, !r.reacted)"><img [src]="calm ? r.still : r.url" [alt]="':' + r.name + ':'" height="16" loading="lazy" /><b>{{ r.count }}</b></button>
    }
    <button #add type="button" class="reaction-add" [title]="t('react')" [attr.aria-label]="t('react')" [attr.aria-expanded]="open()" (click)="show()">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M20 12.5A8.5 8.5 0 1 1 11.500 4M8.500 14.500a4 4 0 0 0 6 0M9 10h.01M14 10h.01M19 2v6M16 5h6" /></svg></button>
    @if (error() && !open()) { <span class="error" role="alert">{{ error() }}</span> }
    <!-- a popover is above everything, and closes with Esc or a click elsewhere -->
    <div #picker popover class="reaction-picker" role="dialog" [attr.aria-label]="t('react')" (toggle)="toggle($event)">
      @if (open()) {
        <input #box type="search" class="reaction-search" autocomplete="off" [value]="query()" [placeholder]="t('reactionSearch')" [attr.aria-label]="t('reactionSearch')" (input)="query.set(box.value)" />
        <div class="reaction-grid">
          @for (r of found(); track r.name) {
            <div class="reaction-item">
              <button type="button" class="reaction-choose" [title]="':' + r.name + ':'" (click)="choose(r)" (mouseenter)="moving.set(r.name)" (mouseleave)="moving.set('')" (focus)="moving.set(r.name)" (blur)="moving.set('')">
                <img [src]="moving() === r.name && !calm ? r.url : r.still" [alt]="':' + r.name + ':'" height="22" loading="lazy" /></button>
              @if (r.from && r.from.id === session.me()?.info?.id) { <button type="button" class="reaction-delete" [attr.aria-label]="t('remove') + ' :' + r.name + ':'" (click)="remove(r)">×</button> }
            </div>
          } @empty { <p class="reaction-none">{{ t(api.reactionImages() ? 'reactionNone' : 'loading') }}</p> }
        </div>
        @if (file(); as f) {
          <form class="reaction-new" (submit)="$event.preventDefault(); upload(f, name.value)">
            <input #name type="text" maxlength="32" autocomplete="off" [value]="proposed()" [attr.aria-label]="t('reactionName')" [title]="t('reactionName')" />
            <button type="submit" [disabled]="busy()">{{ t('save') }}</button>
          </form>
        } @else { <button type="button" class="reaction-upload" (click)="input.click()">{{ t('reactionUpload') }}</button> }
        <input #input type="file" accept="image/*" hidden (change)="file.set(input.files?.[0] ?? null); input.value = ''; error.set('')" />
        <p class="reaction-status" role="status" [class.error]="error()">{{ error() || (busy() ? t('uploading') + '…' : file() ? t('reactionName') : '') }}</p>
      }
    </div>`,
})
export class Reactions {
  readonly reactions = model.required<Reaction[] | undefined>();
  /** the address of the message in the API */
  readonly path = input.required<string>();
  readonly list = computed(() => this.reactions() ?? []);
  readonly open = signal(false); readonly query = signal(''); readonly error = signal(''); readonly moving = signal('');
  readonly file = signal<File | null>(null); readonly busy = signal(false);
  /** who reacted, by the name of the reaction: asked when the user points at one */
  readonly who = signal<Record<string, string>>({});
  readonly proposed = computed(() => reactionName(this.file()?.name ?? ''));
  readonly found = computed(() => { const q = this.query().trim().toLowerCase().replace(/^:|:$/g, ''); return (this.api.reactionImages() ?? []).filter((r) => r.name.includes(q)); });
  readonly api = inject(Api); readonly session = inject(Session); readonly t = inject(I18n).t;
  readonly calm = calm.matches;
  private media = inject(Media);
  private picker = viewChild.required<ElementRef<HTMLElement>>('picker');
  private add = viewChild.required<ElementRef<HTMLElement>>('add');
  private asked = false;

  show() {
    this.query.set(''); this.error.set(''); this.file.set(null);
    this.open.set(true);
    this.api.loadReactionImages().catch((e) => this.error.set(errorText(e)));
    // once it has its content: under the button, or above it when there is no room
    setTimeout(() => {
      const el = this.picker().nativeElement, b = this.add().nativeElement.getBoundingClientRect();
      el.showPopover();
      const below = b.bottom + 6 + el.offsetHeight <= innerHeight || b.top < 6 + el.offsetHeight;
      el.style.top = (below ? b.bottom + 6 : b.top - 6 - el.offsetHeight) + scrollY + 'px';
      el.style.left = Math.max(8, Math.min(b.left, document.documentElement.clientWidth - el.offsetWidth - 8)) + scrollX + 'px';
      el.querySelector<HTMLInputElement>('.reaction-search')?.focus({ preventScroll: true });
    });
  }
  toggle(e: Event) { if ((e as ToggleEvent).newState === 'closed') this.open.set(false); }
  choose(r: ReactionImage) { this.picker().nativeElement.hidePopover(); this.set(r, true); }

  /** shown at once, undone if the API refuses */
  async set(image: ReactionImage, on: boolean) {
    const old = this.list(), next = toggled(old, image, on);
    if (next === old) return;
    this.error.set(''); this.asked = false; this.who.set({});
    this.reactions.set(next);
    try { await this.api.react(this.path(), image.name, on); } catch (e) { this.reactions.set(old); this.error.set(errorText(e)); }
  }
  async names() {
    if (this.asked) return;
    this.asked = true;
    try {
      const all: Record<string, string[]> = {};
      for (const r of await this.api.reacted(this.path())) (all[r.reaction] ??= []).push(r.from?.username ?? '?');
      this.who.set(Object.fromEntries(Object.entries(all).map(([k, v]) => [k, `:${k}: ${v.slice(0, 20).join(', ')}${v.length > 20 ? ` +${v.length - 20}` : ''}`])));
    } catch { this.asked = false; }
  }

  async upload(file: File, typed: string) {
    const name = typed.trim().toLowerCase();
    if (!NAME.test(name)) { this.error.set(this.t('reactionName')); return; }
    this.error.set(''); this.busy.set(true);
    try {
      await this.media.addReaction(name, file);
      await this.api.loadReactionImages(true);
      this.file.set(null); this.query.set(name);
    } catch (e) { this.error.set(errorText(e)); } finally { this.busy.set(false); }
  }
  async remove(r: ReactionImage) {
    if (!confirm(this.t('reactionDelete') + ` :${r.name}:`)) return;
    try { await this.media.removeReaction(r.name); await this.api.loadReactionImages(true); this.reactions.set(this.list().filter((x) => x.name !== r.name)); }
    catch (e) { this.error.set(errorText(e)); }
  }
}
