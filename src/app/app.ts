import { Component, DestroyRef, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { NavigationEnd, NavigationStart, Router, RouterLink, RouterOutlet } from '@angular/router';
import { filter, map } from 'rxjs';
import { Auth } from './core/auth';
import { I18n } from './core/i18n';
import { Session } from './core/session';
import { Theme } from './core/theme';
import { ThemeOptions } from './pages/settings';
import { Avatar, Icon } from './ui/bits';
import { Notifications } from './ui/notifications';
import { VotesDialog } from './ui/votes';

type Panel = 'menu' | 'notifications' | 'search' | 'drawer' | null;

/** the frame: one navigation, in the shape of the theme (the bar of Metro, the taskbar and the
    Start menu of XP, the capsule of Glass). The ids are the ones the stylesheets read. */
@Component({
  selector: 'nz-root', imports: [RouterOutlet, RouterLink, FormsModule, Icon, Avatar, Notifications, ThemeOptions, VotesDialog],
  host: { '(document:click)': 'outside($event)', '(document:keydown.escape)': 'panel.set(null)' },
  template: `
  @let me = session.me();
  <header id="site_title" [attr.data-me]="me?.info?.username" [class.search-open]="panel() === 'search'">
    <div class="topbar-inner">
      @if (me && hasDrawer()) { <button type="button" class="iconbtn menu-toggle" [attr.aria-label]="t('menu')" [attr.aria-expanded]="panel() === 'drawer'" (click)="toggle('drawer')"><svg nzIcon="menu"></svg></button> }
      <div id="title_left">
        @if (ui() === 'xp') {
          @if (me) { <button type="button" class="start-button" [class.pressed]="panel() === 'menu'" [attr.aria-expanded]="panel() === 'menu'" (click)="toggle('menu')"><span class="start-flag" aria-hidden="true"></span>NERDZ</button> }
          @else { <a routerLink="/" class="start-button"><span class="start-flag" aria-hidden="true"></span>NERDZ</a> }
        } @else { <a routerLink="/" class="brand">NERDZ</a> }
        @if (me && ui() === 'xp') {
          <nav id="startmenu" class="startmenu" aria-label="Start" [hidden]="panel() !== 'menu'">
            <div class="startmenu-head"><img [nzAvatar]="me.info.image" [size]="96" width="48" height="48" /><span>{{ me.info.username }}</span></div>
            <div class="startmenu-body"><div class="startmenu-left">
              <a routerLink="/" class="strong">NERDZ</a><a [routerLink]="['/u', me.info.username]" class="strong">{{ t('profile') }}</a><a routerLink="/pm">{{ t('pm') }}</a><a routerLink="/bookmarks">{{ t('bookmarks') }}</a></div>
              <div class="startmenu-right"><a routerLink="/settings" class="strong">{{ t('settings') }}</a><a routerLink="/users">{{ t('users') }}</a><a routerLink="/projects">{{ t('projects') }}</a></div></div>
            <div class="startmenu-foot"><a id="logout" href="/login" (click)="logout($event)"><span class="logoff-icon" aria-hidden="true"></span>{{ t('logout') }}</a></div>
          </nav>
        }
        @if (me && ui() === 'metro') {
          <div class="usermenu"><button type="button" class="usermenu-toggle" [attr.aria-expanded]="panel() === 'menu'" (click)="toggle('menu')"><svg nzIcon="user"></svg><span class="label">{{ t('welcome') }}, {{ me.info.username }}</span><span class="caret" aria-hidden="true"></span></button>
            <div id="usermenu" class="usermenu-panel" [hidden]="panel() !== 'menu'"><a [routerLink]="['/u', me.info.username]">{{ t('profile') }}</a><a routerLink="/settings">{{ t('settings') }}</a>
              <div class="usermenu-section">{{ t('ui') }}</div><nz-theme-options />
              <a id="logout" href="/login" (click)="logout($event)">{{ t('logout') }}</a></div></div>
        }
      </div>
      @if (me) {
        <form id="footersearch" class="topbar-search" role="search" (ngSubmit)="search()"><input type="search" name="q" [(ngModel)]="q" [placeholder]="t('search')" [attr.aria-label]="t('search')" /></form>
        <div id="title_right"><nav [attr.aria-label]="t('menu')">
          <button type="button" class="iconbtn search-toggle" [attr.aria-label]="t('search')" [attr.aria-expanded]="panel() === 'search'" (click)="toggle('search')"><svg nzIcon="search"></svg></button>
          <button type="button" class="iconbtn notifybtn" [title]="t('notifications')" [attr.aria-label]="t('notifications')" [attr.aria-expanded]="panel() === 'notifications'" (click)="toggle('notifications')"><svg nzIcon="bell"></svg>@if (session.notifications()) { <span class="badge">{{ session.notifications() }}</span> }</button>
          <a routerLink="/pm" class="iconbtn" [title]="t('pm')" [attr.aria-label]="t('pm')"><svg nzIcon="mail"></svg>@if (session.pms()) { <span class="badge">{{ session.pms() }}</span> }</a>
          @if (ui() === 'glass') {
            <a [routerLink]="['/u', me.info.username]" class="iconbtn" [title]="t('profile')" [attr.aria-label]="t('profile')"><svg nzIcon="user"></svg><span class="label">{{ me.info.username }}</span></a>
            <a routerLink="/settings" class="iconbtn" [title]="t('settings')" [attr.aria-label]="t('settings')"><svg nzIcon="settings"></svg></a>
            <a id="logout" href="/login" class="iconbtn" [title]="t('logout')" [attr.aria-label]="t('logout')" (click)="logout($event)"><svg nzIcon="logout"></svg></a>
          }
          @if (ui() === 'xp') { <span class="tray-clock" aria-hidden="true">{{ clock() }}</span> }
        </nav></div>
      }
    </div>
  </header>
  <router-outlet />
  <nz-votes-dialog />
  @if (panel() === 'notifications') { <div nzNotifications (done)="panel.set(null)"></div> }`,
})
export class App {
  readonly auth = inject(Auth); readonly session = inject(Session); readonly t = inject(I18n).t; readonly ui = inject(Theme).ui;
  private router = inject(Router);
  readonly panel = signal<Panel>(null);
  readonly q = signal('');
  readonly clock = signal('');
  /** home and search have the side menu that becomes a drawer on phones */
  readonly hasDrawer = toSignal(this.router.events.pipe(filter((e) => e instanceof NavigationEnd), map((e) => /^\/(search)?(\?|$)/.test(e.urlAfterRedirects))), { initialValue: false });

  constructor() {
    const tick = () => this.clock.set(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
    tick();
    const timer = setInterval(tick, 10_000);
    const sub = this.router.events.pipe(filter((e) => e instanceof NavigationStart)).subscribe(() => this.set(null));
    inject(DestroyRef).onDestroy(() => { clearInterval(timer); sub.unsubscribe(); });
  }
  private set(p: Panel) { this.panel.set(p); document.body.classList.toggle('drawer-open', p === 'drawer'); }
  toggle(p: Panel) { this.set(this.panel() === p ? null : p); }
  outside(e: Event) {
    const el = e.target as Element;
    // a click that re-rendered its own target is not a click outside
    if (this.panel() && el.isConnected && !el.closest('#startmenu, #usermenu, #notify_list, #left_col, .topbar-search, .start-button, .usermenu-toggle, .iconbtn')) this.set(null);
  }
  search() { const q = this.q().trim(); if (q) this.router.navigate(['/search'], { queryParams: { q } }); }
  logout(e: Event) { e.preventDefault(); this.set(null); this.auth.logout(); this.router.navigate(['/login']); }
}
