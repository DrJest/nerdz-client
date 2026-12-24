import { Component, effect, inject, input, output, signal, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Api, errorText } from '../core/api';
import { I18n } from '../core/i18n';
import { Media, MediaFile, PublicMedia, mediaFiles } from '../core/media';

const time = (s = 0) => `${Math.floor(s / 60)}:${String(Math.round(s) % 60).padStart(2, '0')}`;

/** the button that picks the files */
@Component({ selector: 'nz-pick', template: `<button type="button" [class]="look()" [disabled]="disabled()" (click)="input.click()"><ng-content /></button>
  <input #input type="file" hidden [accept]="accept()" [multiple]="multiple()" (change)="picked.emit(files(input.files)); input.value = ''" />` })
export class Pick {
  readonly look = input(''); readonly accept = input('image/*,video/*'); readonly multiple = input(true); readonly disabled = input(false);
  readonly picked = output<File[]>(); readonly files = mediaFiles;
}

/** the profile picture of the user: change it, or go back to the default one */
@Component({ selector: 'nz-avatar-buttons', imports: [Pick], host: { class: 'inline avatar-buttons' }, template: `
  <nz-pick look="avatar-upload" accept="image/*" [multiple]="false" [disabled]="busy()" (picked)="run(() => media.setAvatar($event[0]), $event.length)">{{ t('changePicture') }}</nz-pick>
  <button type="button" class="avatar-remove" [disabled]="busy()" (click)="run(media.removeAvatar)">{{ t('removePicture') }}</button>
  <span class="avatar-status small" role="status" [class.error]="!!error()">{{ busy() ? t('uploading') + '…' : error() }}</span>` })
export class AvatarButtons {
  readonly changed = output(); readonly busy = signal(false); readonly error = signal('');
  readonly media = inject(Media); readonly t = inject(I18n).t;
  async run(fn: () => Promise<unknown>, any = 1) {
    if (!any) return;
    this.busy.set(true); this.error.set('');
    try { await fn(); this.changed.emit(); } catch (e) { this.error.set(errorText(e)); } finally { this.busy.set(false); }
  }
}

/** the images and the videos of a user: one's own can be uploaded and deleted here */
@Component({ selector: 'nz-media-tab', imports: [RouterLink, Pick], template: `
  <div [id]="mine() ? 'media-manager' : 'media-of'" [class.media-dragging]="over()" (dragover)="drag($event)" (dragleave)="over.set(false)" (drop)="drop($event)">
    @if (mine()) { <div class="media-drop"><p>{{ t('dropHere') }} <nz-pick look="media-upload" [disabled]="!!status()" (picked)="add($event)">{{ t('upload') }}</nz-pick></p>
      <p class="small light">{{ t('mediaLimits') }}</p><p class="media-status" role="status">{{ status() }}</p></div> }
    @if (error()) { <p class="error" role="alert">{{ error() }}</p> }
    <ul class="media-grid">@for (m of items(); track m.id) {
      <li class="media-item" [class.media-failed]="state(m) === 'failed'">
        <a class="media-thumb" [attr.href]="m.url || null" target="_blank" rel="noopener" [attr.aria-label]="t(m.type) + ' ' + m.id">
          @if (state(m) === 'ready') { <img [src]="m.thumbnail" alt="" loading="lazy" width="200" height="200" />@if (m.type === 'video') { <span class="media-badge">{{ time(m.duration) }}</span> } }
          @else { <span class="media-state">{{ state(m) === 'processing' ? t('processing') + '…' : error_(m) }}</span> }</a>
        <div class="media-meta"><span>{{ m.width }}×{{ m.height }}</span><time>{{ i18n.date(date(m)) }}</time></div>
        <div class="media-actions">@if (post(m); as p) { <a [routerLink]="[p.project ? '/p' : '/u', p.board, p.pid]">{{ t('inPost') }}</a> }
          @else { <button type="button" class="linkbtn" (click)="copy(m)">{{ t(copied() === m.id ? 'copied' : 'copyLink') }}</button><button type="button" class="linkbtn media-delete" (click)="remove(m)">{{ t('remove') }}</button> }</div></li>
    }</ul>
    @if (loaded() && !items().length) { <p class="light">{{ t('nothing') }}</p> }
    @if (more()) { <p class="media-more-wrap"><button type="button" (click)="load()">{{ t('more') }}</button></p> }
  </div>` })
export class MediaTab {
  readonly user = input.required<string>(); readonly mine = input(false);
  readonly items = signal<(MediaFile | PublicMedia)[]>([]); readonly more = signal(false); readonly loaded = signal(false);
  readonly status = signal(''); readonly error = signal(''); readonly over = signal(false); readonly copied = signal('');
  private media = inject(Media); private api = inject(Api); readonly i18n = inject(I18n); readonly t = this.i18n.t; readonly time = time;
  private run = 0;
  constructor() { effect(() => { this.user(); this.mine(); untracked(() => { this.items.set([]); this.load(); }); }); }

  state = (m: MediaFile | PublicMedia) => ('status' in m ? m.status : 'ready');
  error_ = (m: MediaFile | PublicMedia) => ('error' in m && m.error) || 'failed';
  post = (m: MediaFile | PublicMedia) => ('post' in m ? m.post : null);
  date = (m: MediaFile | PublicMedia) => Date.parse(m.created_at) / 1000;

  async load() {
    const run = ++this.run, older = this.items().at(-1)?.id;
    try {
      const l = await (this.mine() ? this.media.list(older) : this.api.media(this.user(), older));
      if (run !== this.run) return;
      this.items.update((i) => [...i, ...l]); this.more.set(l.length === 24); this.loaded.set(true); this.error.set('');
      for (const m of l) if (this.state(m) === 'processing') this.wait(m.id);
    } catch (e) { if (run === this.run) this.error.set(errorText(e)); }
  }
  private wait(id: string) {
    const set = (x: Partial<MediaFile>) => this.items.update((l) => l.map((m) => (m.id === id ? { ...m, ...x } as MediaFile : m)));
    this.media.ready(id).then(set, (e) => set({ status: 'failed', error: errorText(e) }));
  }
  async add(files: File[]) {
    this.error.set('');
    for (const f of files) {
      try {
        const m = await this.media.upload(f, (s, p) => this.status.set(`${f.name}: ${this.t(s)}${s === 'uploading' ? ` ${p}%` : '…'}`));
        this.items.update((l) => [m, ...l]);
      } catch (e) { this.error.set(errorText(e)); }
    }
    this.status.set('');
  }
  drag(e: DragEvent) { if (this.mine() && e.dataTransfer?.types.includes('Files')) { e.preventDefault(); this.over.set(true); } }
  drop(e: DragEvent) { this.over.set(false); if (!this.mine()) return; e.preventDefault(); this.add(mediaFiles(e.dataTransfer?.files)); }
  async copy(m: MediaFile | PublicMedia) { try { await navigator.clipboard.writeText(m.url); this.copied.set(m.id); } catch (e) { this.error.set(errorText(e)); } }
  async remove(m: MediaFile | PublicMedia) {
    if (!confirm(this.t('sure'))) return;
    try { await this.media.remove(m.id); this.items.update((l) => l.filter((x) => x.id !== m.id)); } catch (e) { this.error.set(errorText(e)); }
  }
}
