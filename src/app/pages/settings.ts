import { Component, inject, resource, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Api, errorText } from '../core/api';
import { Auth } from '../core/auth';
import { I18n } from '../core/i18n';
import { Settings as Values } from '../core/models';
import { Session } from '../core/session';
import { Avatar } from '../ui/bits';
import { AvatarButtons } from '../ui/media';
import { Option, THEMES, Theme, Ui } from '../core/theme';

const TEXT = ['name', 'surname', 'website', 'github', 'telegram', 'jabber', 'skype', 'facebook', 'twitter', 'steam'];

/** the options of the theme in use: also in the menu of Metro */
@Component({ selector: 'nz-theme-options', imports: [FormsModule], host: { class: 'form-grid' }, template: `
  @for (o of options(); track o.attr) {
    <span class="label">{{ t(o.label) }}</span>
    @switch (o.kind) {
      @case ('check') { <label class="check"><input type="checkbox" [name]="o.attr" [ngModel]="!!theme.get(o.attr)" (ngModelChange)="theme.set(o.attr, $event ? o.values[1] : '')" [attr.aria-label]="t(o.label)" /></label> }
      @case ('select') { <div class="picker segmented" role="group" [attr.aria-label]="t(o.label)">@for (v of o.values; track v) { <button type="button" class="choice" [class.selected]="theme.get(o.attr) === v" [attr.aria-pressed]="theme.get(o.attr) === v" [attr.data-value]="theme.valueName(o, v)" (click)="theme.set(o.attr, v)">{{ theme.valueName(o, v) }}</button> }</div> }
      @default { <div class="tile-picker picker" role="group" [attr.aria-label]="t(o.label)">@for (v of o.values; track v) {
        <button type="button" [class]="cls(o)" [class.selected]="theme.get(o.attr) === v" [attr.aria-pressed]="theme.get(o.attr) === v" [title]="theme.valueName(o, v)" [attr.aria-label]="theme.valueName(o, v)"
          [attr.data-value]="theme.valueName(o, v)" [attr.data-theme]="o.attr === 'data-theme' ? theme.valueName(o, v) : null" [attr.data-accent]="o.attr === 'data-accent' ? theme.valueName(o, v) : null" [attr.data-tint]="o.attr === 'data-tint' ? theme.valueName(o, v) : null" (click)="theme.set(o.attr, v)"></button> }</div> }
    }
  }` })
export class ThemeOptions {
  readonly theme = inject(Theme); readonly t = inject(I18n).t;
  options = () => THEMES[this.theme.ui()].options;
  cls = (o: Option) => (o.attr === 'data-tint' ? 'choice choice-tint' : 'tile tile-' + o.attr.slice(5));
}

@Component({ imports: [FormsModule, ThemeOptions, Avatar, AvatarButtons], host: { class: 'nz-page' }, template: `
  <div id="main" class="single"><main id="center_col">
    <div class="tabs" id="prefbar" role="tablist">@for (x of tabs; track x) { <button type="button" role="tab" [id]="'tab-' + x" [attr.aria-selected]="tab() === x" [class.active]="tab() === x" (click)="tab.set(x)">{{ t(x) }}</button> }</div>
    <div id="content" class="page card"><div class="window-title" aria-hidden="true">{{ t('settings') }}</div>
    @if (tab() === 'look') {
      <div class="form-grid"><span class="label">{{ t('ui') }}</span>
        <div class="picker segmented" role="group" [attr.aria-label]="t('ui')">@for (u of uis; track u) { <button type="button" class="choice" [id]="'ui-' + u" [class.selected]="theme.ui() === u" [attr.aria-pressed]="theme.ui() === u" (click)="theme.use(u)">{{ themes[u].name }}</button> }</div>
        <label for="client-lang">{{ t('clientLang') }}</label><select id="client-lang" [ngModel]="i18n.lang()" (ngModelChange)="i18n.use($event)"><option value="it">Italiano</option><option value="en">English</option></select></div>
      <hr /><nz-theme-options />
    } @else if (values.error()) { <p class="error" role="alert">{{ err(values.error()) }}</p> }
    @else if (values.value(); as v) {
      @if (tab() === 'profile') { <div class="avatar-settings"><img [nzAvatar]="session.me()?.info?.image" [size]="224" class="avatar-xl" width="112" height="112" /><div><div class="title">{{ t('picture') }}</div><nz-avatar-buttons (changed)="session.reload()" /></div></div> }
      <form class="form-grid" (ngSubmit)="save()">
      @if (tab() === 'profile') {
        @for (k of text; track k) { <label [for]="'s-' + k">{{ t(k) }}</label><input type="text" [id]="'s-' + k" [name]="k" [(ngModel)]="v[k]" /> }
        <label for="s-bio">{{ t('biography') }}</label><textarea id="s-bio" name="biography" rows="5" [(ngModel)]="v['biography']"></textarea>
        <label for="s-quotes">{{ t('quotes') }} ({{ t('onePerLine') }})</label><textarea id="s-quotes" name="quotes" [(ngModel)]="v['quotes']"></textarea>
        <label for="s-int">{{ t('interests') }} ({{ t('onePerLine') }})</label><textarea id="s-int" name="interests" [ngModel]="lines(v['interests'])" (ngModelChange)="v['interests'] = split($event)"></textarea>
      } @else {
        <label for="s-lang">{{ t('boardLang') }}</label><select id="s-lang" name="boardLang" [(ngModel)]="v['boardLang']">@for (l of v.languages; track l) { <option [value]="l">{{ l }}</option> }</select>
        <label for="s-tz">{{ t('timezone') }}</label><select id="s-tz" name="timezone" [(ngModel)]="v['timezone']">@for (z of v.timezones; track z) { <option [value]="z">{{ z }}</option> }</select>
        @for (k of flags; track k[0]) { <span class="label"></span><label class="check"><input type="checkbox" [name]="k[0]" [(ngModel)]="v[k[0]]" /> {{ t(k[1]) }}</label> }
      }
      <span></span><div class="inline"><input type="submit" [value]="t('save')" [disabled]="busy()" /> <span role="status" [class.error]="failed()">{{ result() }}</span></div></form>
      <p class="small light">{{ t('onSite') }} <a [href]="site + '/preferences.php'" target="_blank" rel="noopener">{{ site }}</a></p>
    } @else { {{ t('loading') }} }
    </div></main></div>` })
export class Settings {
  readonly tabs = ['look', 'profile', 'account']; readonly tab = signal('look');
  readonly themes = THEMES; readonly uis = Object.keys(THEMES) as Ui[];
  readonly text = TEXT; readonly flags = [['private', 'private'], ['closed', 'closedBoard'], ['viewonline', 'viewonline']];
  readonly theme = inject(Theme); readonly i18n = inject(I18n); readonly t = this.i18n.t; readonly err = errorText;
  readonly site = inject(Auth).config.siteUrl;
  private api = inject(Api); readonly session = inject(Session);
  readonly values = resource({ loader: () => this.api.settings() });
  readonly busy = signal(false); readonly failed = signal(false); readonly result = signal('');
  lines = (v: unknown) => ((v as string[]) ?? []).join('\n');
  split = (s: string) => s.split('\n').map((x) => x.trim()).filter(Boolean);
  async save() {
    const v = this.values.value()!, keys = this.tab() === 'profile' ? [...TEXT, 'biography', 'quotes', 'interests'] : ['boardLang', 'timezone', ...this.flags.map((f) => f[0])];
    this.busy.set(true); this.result.set('');
    try {
      await this.api.saveSettings(Object.fromEntries(keys.map((k) => [k, v[k]])) as Partial<Values>);
      this.session.lang.set(String(v['boardLang'])); this.failed.set(false); this.result.set(this.t('saved'));
    } catch (e) { this.failed.set(true); this.result.set(errorText(e)); } finally { this.busy.set(false); }
  }
}
