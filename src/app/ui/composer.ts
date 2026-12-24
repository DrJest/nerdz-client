import { Component, inject, input, linkedSignal, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Api } from '../core/api';
import { I18n } from '../core/i18n';
import { BoardType } from '../core/models';
import { Session } from '../core/session';
import { Editor } from './editor';

export const LANGS = ['de', 'en', 'hr', 'it', 'pt', 'ro'];

@Component({
  selector: 'nz-composer', imports: [Editor, FormsModule], host: { id: 'fast_nerdz', style: 'display:block' },
  template: `<div id="stdfrm">
    <div class="window-title" aria-hidden="true">{{ session.me()?.info?.username }} - NERDZ</div>
    <nz-editor [submit]="send">
      <select name="lang" [ngModel]="lang()" (ngModelChange)="lang.set($event)" [attr.aria-label]="t('language')">@for (l of langs; track l) { <option [value]="l">{{ l }}</option> }</select>
      @if (canNews()) { <label><input type="checkbox" name="news" [ngModel]="news()" (ngModelChange)="news.set($event)" /> {{ t('news') }}</label> }
    </nz-editor></div>`,
})
export class Composer {
  readonly type = input<BoardType>('user');
  readonly to = input.required<number>();
  readonly canNews = input(false);
  readonly sent = output();
  readonly langs = LANGS;
  readonly session = inject(Session);
  readonly lang = linkedSignal(() => this.session.lang());
  readonly news = signal(false);
  readonly t = inject(I18n).t;
  private api = inject(Api);
  send = async (text: string) => {
    await this.api.newPost(this.type(), this.to(), text, this.lang(), this.canNews() && this.news());
    this.news.set(false);
    this.sent.emit();
  };
}
