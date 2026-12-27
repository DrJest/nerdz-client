import { Component, ElementRef, computed, inject, input, model, output, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { I18n } from '../core/i18n';
import { Api, errorText } from '../core/api';
import { Media, mediaFiles, mediaMarkdown } from '../core/media';
import { Message } from './bits';
import { Pick } from './media';

/** the text of a post, a comment or a private message, with its preview. submit does the work. */
@Component({
  selector: 'nz-editor', imports: [FormsModule, Message, Pick],
  template: `
    @if (previewing()) { <div class="nerdz_message preview-box"><div [nzMessage]="text()"></div></div> }
    @else {
      <textarea #area [(ngModel)]="text" name="message" [rows]="rows()" [placeholder]="(placeholder() || t('message')) + '…'" [attr.aria-label]="placeholder() || t('message')"
        (paste)="dropped($event, $event.clipboardData)" (drop)="dropped($event, $event.dataTransfer)" (input)="complete()" (click)="complete()" (blur)="typed.set(null)" (keydown)="key($event)" (keydown.control.enter)="go()" (keydown.meta.enter)="go()"></textarea>
      @if (found().length) {
        <div class="suggest" role="listbox" [attr.aria-label]="t('reactions')">@for (r of found(); track r.name; let i = $index) {
          <!-- the pointer must not take the focus from the text -->
          <button type="button" role="option" tabindex="-1" [attr.aria-selected]="i === choice()" (mousedown)="$event.preventDefault()" (click)="put(r.name)"><img [src]="r.still" alt="" height="20" /> :{{ r.name }}:</button> }</div>
      }
    }
    <div class="composer-bar form-actions">
      <button type="button" class="linkbtn" [disabled]="!text().trim()" (click)="previewing.set(!previewing())">{{ t(previewing() ? 'write' : 'preview') }}</button>
      <nz-pick look="linkbtn media-upload" (picked)="upload($event)">{{ state() || t('upload') }}</nz-pick>
      <ng-content />
      <span class="spacer"></span>
      @if (cancellable()) { <button type="button" (click)="cancelled.emit()">{{ t('cancel') }}</button> }
      <button type="button" class="btn btn-primary send" [disabled]="busy() || uploads() > 0 || !text().trim()" (click)="go()">{{ label() || t('send') }}</button>
    </div>
    @if (error()) { <div class="error" role="alert">{{ error() }}</div> }`,
})
export class Editor {
  readonly text = model('');
  readonly rows = input(3);
  readonly label = input('');
  readonly placeholder = input('');
  readonly cancellable = input(false);
  readonly submit = input.required<(text: string) => Promise<unknown>>();
  readonly cancelled = output();
  readonly previewing = signal(false);
  readonly busy = signal(false);
  readonly error = signal('');
  readonly t = inject(I18n).t;
  /** files on their way: the message waits for them */
  readonly uploads = signal(0);
  readonly state = signal('');
  private media = inject(Media);
  private api = inject(Api);
  /** the name of a reaction being written, :na */
  readonly typed = signal<string | null>(null);
  readonly choice = signal(0);
  readonly found = computed(() => {
    const q = this.typed();
    if (!q) return [];
    const has = (this.api.reactionImages() ?? []).filter((r) => r.name.includes(q));
    return [...has.filter((r) => r.name.startsWith(q)), ...has.filter((r) => !r.name.startsWith(q))].slice(0, 5);
  });
  private static marks = 0;
  private area = viewChild<ElementRef<HTMLTextAreaElement>>('area');

  private before() { const el = this.area()?.nativeElement; return el && el.selectionStart === el.selectionEnd ? el.value.slice(0, el.selectionStart) : ''; }
  complete() {
    const m = /(?:^|[^\p{L}\p{N}_:]):([a-z0-9_]{1,32})$/u.exec(this.before());
    this.choice.set(0); this.typed.set(m?.[1] ?? null);
    if (m) this.api.loadReactionImages().catch(() => undefined);
  }
  key(e: KeyboardEvent) {
    const l = this.found(), step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (!l.length || e.ctrlKey || e.metaKey) return;
    if (step) this.choice.update((i) => (i + step + l.length) % l.length);
    else if (e.key === 'Enter' || e.key === 'Tab') this.put(l[this.choice()].name);
    else if (e.key === 'Escape') this.typed.set(null);
    else return;
    e.preventDefault(); e.stopPropagation();
  }
  put(name: string) {
    const el = this.area()!.nativeElement, at = el.selectionStart, start = this.before().lastIndexOf(':'), text = `:${name}: `;
    this.typed.set(null);
    this.text.set(el.value.slice(0, start) + text + el.value.slice(at).replace(/^ /, ''));
    setTimeout(() => { el.focus(); el.setSelectionRange(start + text.length, start + text.length); });
  }

  async go() {
    const text = this.text().trim();
    if (!text || this.busy() || this.uploads()) return;
    this.busy.set(true); this.error.set('');
    try { await this.submit()(text); this.text.set(''); this.previewing.set(false); }
    catch (e) { this.error.set(errorText(e)); } // the text stays
    finally { this.busy.set(false); }
  }
  dropped(e: Event, data: DataTransfer | null) {
    const files = mediaFiles(data?.files);
    if (files.length) { e.preventDefault(); this.upload(files); }
  }
  /** every file has a placeholder at once, that becomes its Markdown: one can keep writing */
  async upload(files: File[]) {
    this.error.set('');
    const list = files.map((file) => ({ file, mark: `![${file.name.replace(/[[\]()\r\n]/g, '').slice(0, 60)}… (${++Editor.marks})]()` }));
    this.uploads.update((n) => n + list.length);
    const el = this.area()?.nativeElement, at = el?.selectionStart ?? this.text().length, v = this.text();
    this.text.set([v.slice(0, at).trimEnd(), ...list.map((x) => x.mark), v.slice(at).trimStart()].filter(Boolean).join('\n\n'));
    for (const { file, mark } of list) {
      let s = '';
      try { s = mediaMarkdown(await this.media.upload(file, (w, p) => this.state.set(this.t(w) + (w === 'uploading' ? ` ${p}%` : '…')))); }
      catch (e) { this.error.set(errorText(e)); }
      // a function: the text of a replacement gives $ a meaning
      this.text.update((t) => t.replace(mark, () => s).replace(/\n{3,}/g, '\n\n'));
      this.uploads.update((n) => n - 1);
    }
    this.state.set('');
  }
  insert(s: string) { this.previewing.set(false); this.text.update((t) => t + s); setTimeout(() => this.area()?.nativeElement.focus()); }
}
