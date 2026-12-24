import { Injectable, signal } from '@angular/core';

export type Ui = 'metro' | 'xp' | 'glass';
/** a setting is an attribute of <html> the stylesheet reads: '' is its default, no attribute */
export interface Option { attr: string; label: string; values: string[]; kind: 'theme' | 'swatch' | 'select' | 'check'; }
const compact: Option = { attr: 'data-density', label: 'compact', values: ['', 'compact'], kind: 'check' };
export const THEMES: Record<Ui, { name: string; options: Option[] }> = {
  metro: { name: 'Metro', options: [
    { attr: 'data-theme', label: 'theme', values: ['', 'light', 'black', 'pure'], kind: 'theme' },
    { attr: 'data-accent', label: 'color', values: ['', 'cobalt', 'teal', 'emerald', 'lime', 'amber', 'orange', 'red', 'magenta', 'violet', 'steel'], kind: 'swatch' },
    { attr: 'data-header', label: 'fixedBar', values: ['', 'fixed'], kind: 'check' }, compact] },
  xp: { name: 'XP', options: [
    { attr: 'data-scheme', label: 'scheme', values: ['', 'olive', 'silver', 'classic'], kind: 'select' }, compact] },
  glass: { name: 'Glass', options: [
    { attr: 'data-theme', label: 'appearance', values: ['', 'light', 'dark'], kind: 'select' },
    { attr: 'data-tint', label: 'tint', values: ['', 'purple', 'pink', 'orange', 'green', 'teal', 'graphite'], kind: 'swatch' },
    { attr: 'data-transparency', label: 'reduceTransparency', values: ['', 'reduced'], kind: 'check' }, compact] },
};
const DEFAULT_NAMES: Record<string, string> = { 'metro data-theme': 'dark', 'metro data-accent': 'cyan', 'xp data-scheme': 'blue', 'glass data-theme': 'auto', 'glass data-tint': 'blue' };
const KEY = 'nerdz-theme';
type Saved = { ui: Ui; options: Partial<Record<Ui, Record<string, string>>> };

@Injectable({ providedIn: 'root' })
export class Theme {
  private state = signal<Saved>(this.read());
  readonly ui = signal<Ui>(this.state().ui);
  constructor() { this.apply(); }

  valueName = (o: Option, v: string) => v || DEFAULT_NAMES[`${this.ui()} ${o.attr}`] || '';
  get(attr: string) { return this.state().options[this.ui()]?.[attr] ?? ''; }

  use(ui: Ui) { this.save({ ...this.state(), ui }); }
  set(attr: string, value: string) {
    const s = this.state(), ui = this.ui();
    this.save({ ...s, options: { ...s.options, [ui]: { ...s.options[ui], [attr]: value } } });
  }

  private save(s: Saved) {
    this.state.set(s);
    this.ui.set(s.ui);
    try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* it won't be remembered */ }
    this.apply();
  }

  private apply() {
    const root = document.documentElement, ui = this.ui();
    for (const t of Object.values(THEMES)) for (const o of t.options) root.removeAttribute(o.attr);
    root.setAttribute('data-ui', ui);
    for (const o of THEMES[ui].options) {
      const v = this.get(o.attr);
      if (v && o.values.includes(v)) root.setAttribute(o.attr, v);
    }
    const link = document.getElementById('theme-css') as HTMLLinkElement | null, href = `themes/${ui}.css?v=${root.dataset['build']}`;
    if (link && link.getAttribute('href') !== href) link.setAttribute('href', href);
  }

  private read(): Saved {
    try {
      const s = JSON.parse(localStorage.getItem(KEY) || '{}');
      return { ui: s.ui in THEMES ? s.ui : 'metro', options: s.options ?? {} };
    } catch { return { ui: 'metro', options: {} }; }
  }
}
