import { Component, ElementRef, Injectable, effect, inject, input, output, signal, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Api, errorText } from '../core/api';
import { I18n } from '../core/i18n';
import { Vote, boardLink } from '../core/models';
import { Avatar } from './bits';

/** the message whose votes are asked for, by its address in the API */
@Injectable({ providedIn: 'root' })
export class Voters { readonly of = signal(''); }

@Component({ selector: 'nz-votes', host: { class: 'thumbs' }, template: `
  @if (path()) { <button type="button" class="thumbs-counter" [class.nerdz_thumbsNumPos]="rate() > 0" [class.nerdz_thumbsNumNeg]="rate() < 0" [title]="t('votesWho')" (click)="voters.of.set(path())">{{ rate() > 0 ? '+' : '' }}{{ rate() }}</button> }
  @else { <span class="thumbs-counter" [class.nerdz_thumbsNumPos]="rate() > 0" [class.nerdz_thumbsNumNeg]="rate() < 0">{{ rate() > 0 ? '+' : '' }}{{ rate() }}</span> }
  <span class="nerdz_thumbs">
    <button type="button" class="vote up" [class.voted]="vote() === 1" [attr.aria-pressed]="vote() === 1" aria-label="+1" (click)="voted.emit(vote() === 1 ? 0 : 1)">▲</button>
    <button type="button" class="vote down" [class.voted]="vote() === -1" [attr.aria-pressed]="vote() === -1" aria-label="-1" (click)="voted.emit(vote() === -1 ? 0 : -1)">▼</button>
  </span>` })
export class Votes {
  readonly rate = input(0); readonly vote = input(0); readonly voted = output<number>();
  /** of the message, to show who voted: a private message has none */
  readonly path = input('');
  readonly voters = inject(Voters); readonly t = inject(I18n).t;
}

/** Who voted. One for the page, outside of the posts: the themes style what is in them. */
@Component({ selector: 'nz-votes-dialog', imports: [RouterLink, Avatar], host: { class: 'contents' }, template: `
  <dialog #dialog class="votes-dialog" aria-labelledby="votes-title" (close)="voters.of.set('')" (click)="$event.target === dialog && dialog.close()">
    @if (voters.of()) {
      <div class="votes-head"><strong id="votes-title">{{ t('votesWho') }}@if (list()?.length) { ({{ list()!.length }}) }</strong><button type="button" class="votes-close" [attr.aria-label]="t('dismiss')" (click)="dialog.close()">×</button></div>
      @if (error()) { <p class="error" role="alert">{{ error() }}</p> }
      @else if (list(); as l) {
        @if (l.length) { <ul>@for (v of l; track v.user.id) { <li><a [routerLink]="link(v.user)" (click)="dialog.close()"><img [nzAvatar]="v.user.image" width="24" height="24" />{{ v.user.username }}</a><b [class]="v.vote > 0 ? 'up' : 'down'">{{ v.vote > 0 ? '+1' : '-1' }}</b></li> }</ul> }
        @else { <p>{{ t('votesNone') }}</p> }
      } @else { <p>{{ t('loading') }}</p> }
    }
  </dialog>` })
export class VotesDialog {
  readonly voters = inject(Voters); readonly t = inject(I18n).t; readonly link = boardLink;
  readonly list = signal<Vote[] | null>(null); readonly error = signal('');
  private api = inject(Api);
  private dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  constructor() {
    effect(() => {
      const path = this.voters.of(), el = this.dialog().nativeElement;
      if (!path) { if (el.open) el.close(); return; }
      this.list.set(null); this.error.set('');
      if (!el.open) el.showModal();
      this.api.votes(path).then((l) => { if (this.voters.of() === path) this.list.set(l); }, (e) => { if (this.voters.of() === path) this.error.set(errorText(e)); });
    });
  }
}
