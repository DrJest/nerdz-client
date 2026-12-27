import { Component, effect, inject, output, signal, untracked } from '@angular/core';
import { Router } from '@angular/router';
import { Api, errorText } from '../core/api';
import { I18n } from '../core/i18n';
import { Notification } from '../core/models';
import { Session } from '../core/session';

@Component({ selector: 'div[nzNotifications]', host: { id: 'notify_list', role: 'region', '[attr.aria-label]': "t('notifications')" }, template: `
  @if (error()) { <div class="error" role="alert">{{ error() }}</div> }
  @if (list(); as l) {
    @if (unread()) { <div class="notify-head"><button type="button" class="linkbtn notify-readall" (click)="readAll()">{{ t('readAll') }}</button></div> }
    @for (n of l; track $index) {
      <div class="notification" [class.unread]="!n.read" tabindex="0" role="link" (click)="go(n)" (keydown.enter)="go(n)"><span class="small">{{ i18n.date(n.timestamp) }}</span>{{ text(n) }}
        @if (n.preview) { <span class="notification-preview">@if (n.previewFrom) { <b>{{ n.previewFrom }}:</b> }{{ n.preview }}</span> }</div>
    } @empty { <div class="notification notification-empty">{{ t('noNotifications') }}</div> }
  } @else if (!error()) { {{ t('loading') }} }` })
export class Notifications {
  readonly done = output();
  readonly list = signal<Notification[] | null>(null); readonly error = signal('');
  private api = inject(Api); private router = inject(Router); private session = inject(Session); readonly i18n = inject(I18n); readonly t = this.i18n.t;
  constructor() { effect(() => { this.session.tick(); untracked(() => this.load()); }); }
  unread = () => this.list()?.some((n) => !n.read);
  private async load() { try { this.list.set(await this.api.notifications()); } catch (e) { this.error.set(errorText(e)); } }
  text = (n: Notification) => this.t('n_' + n.type + (n.hcid ? '_comment' : '')).replace('{from}', n.from?.username ?? '').replace('{votes}', String(n.votes ?? '')).replace('{board}', n.board?.name ?? '').replace('{pid}', String(n.pid ?? ''));
  async readAll() { try { await this.api.markRead(); this.list.update((l) => l!.map((n) => ({ ...n, read: true }))); this.session.refresh(); } catch (e) { this.error.set(errorText(e)); } }
  go(n: Notification) {
    if (!n.read) this.api.markRead(n).then(() => this.session.refresh(), () => undefined);
    const to = n.type === 'follower' ? ['/u', n.from!.username] : n.pmid ? ['/pm', n.from!.username] : [n.board.type === 'project' ? '/p' : '/u', n.board.name, ...(n.pid ? [String(n.pid)] : [])];
    // the votes lead to who voted
    this.router.navigate(to, { queryParams: n.votes ? { votes: n.hcid ? 'c' + n.hcid : 'post' } : {} }); this.done.emit();
  }
}
