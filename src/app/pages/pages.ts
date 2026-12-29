import { Component, computed, effect, inject, input, linkedSignal, resource, signal, untracked, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { Api, PAGE, errorText, postPath } from '../core/api';
import { Auth } from '../core/auth';
import { I18n } from '../core/i18n';
import { BoardType, Conversation, Hashtag, Pm, ProjectInfo, Trends, UserInfo, boardLink, boardName } from '../core/models';
import { Session } from '../core/session';
import { Avatar, Devices, Message } from '../ui/bits';
import { Composer, LANGS } from '../ui/composer';
import { Editor } from '../ui/editor';
import { AvatarButtons, MediaTab } from '../ui/media';
import { PostView } from '../ui/post';
import { Loader, PostList } from '../ui/post-list';
import { Reactions } from '../ui/reactions';
import { Voters, Votes } from '../ui/votes';

const page = { class: 'nz-page' };
const http = (u: string) => (/^https?:\/\//i.test(u) ? u : 'https://' + u);

@Component({ selector: 'nz-hashtags', imports: [RouterLink], host: { class: 'contents' }, template: `
  <ul class="trends">@for (x of tags(); track x.tag) { <li><a routerLink="/search" [queryParams]="{ q: x.tag }">{{ x.tag }}</a></li> }</ul>` })
export class Hashtags { readonly tags = input.required<Hashtag[]>(); }

@Component({ selector: 'nz-trends', imports: [Hashtags], host: { class: 'contents' }, template: `
  @if (trends.hasValue()) {
    @for (g of groups(trends.value()); track g.k) {
      @if (g.l.length) { <div class="title">{{ t(g.k) }}</div><nz-hashtags [tags]="g.l" /> }
    }
  }` })
export class TrendsView { private api = inject(Api); readonly t = inject(I18n).t; readonly trends = resource({ loader: () => this.api.trends() });
  groups = (x: Trends) => [x.trending ? { k: 'trending', l: x.trending } : { k: 'popular', l: x.popular }, { k: 'newest', l: x.newest }];
}

@Component({ imports: [RouterLink, PostList, Composer, TrendsView, Avatar, Devices], host: page, template: `
  <div id="main">
    <aside id="left_col" class="drawer sticky" [attr.aria-label]="t('menu')">
      <div class="title">NERDZ</div>
      <nav id="leftmenu">
        <div class="item"><a routerLink="/" [class.strong]="!following() && !lang()">{{ t('everybody') }}</a></div>
        <div class="item"><a routerLink="/" [queryParams]="{ following: 1 }" [class.strong]="following()">{{ t('followed') }}</a></div>
        <div class="item langs">@for (l of langs; track l) { <a routerLink="/" [queryParams]="{ lang: l }" [class.strong]="lang() === l" [attr.aria-label]="t('language') + ' ' + l">{{ l }}</a> }</div>
        <div class="item"><a routerLink="/users">{{ t('users') }}</a></div>
        <div class="item"><a routerLink="/projects">{{ t('projects') }}</a></div>
        <div class="item"><a routerLink="/bookmarks">{{ t('bookmarks') }}</a></div>
      </nav>
      <nz-trends class="contents" />
    </aside>
    <main id="center_col" class="page">
      @if (session.me(); as me) { <nz-composer [to]="me.info.id" [canNews]="true" (sent)="list().reload()" /> }
      <nz-post-list [loader]="loader()" live="home" />
    </main>
    <aside id="right_col" class="page aside-secondary sticky">
      @if (followed().length) {
        <div class="title">{{ t('youFollow') }} · <span class="presence-count">{{ onlineCount() }}</span>/{{ followed().length }}</div>
        <div id="rightmenu"><ul class="follow-list-home presence-list" (mouseenter)="over.set(true)" (mouseleave)="over.set(false)">@for (u of ordered(); track u.info.id) {
          <li class="follow-list-item-home" [class.online]="u.on" [class.mobile]="u.on?.includes('mobile')" [class.desktop]="u.on?.includes('desktop')"><a class="userrow" [routerLink]="link(u.info)"><img [nzAvatar]="u.info.image" class="gravatar-home" width="32" height="32" />
            <span class="name">{{ u.info.username }}</span><span class="presence"><nz-devices [on]="u.on" /><span class="dot"></span></span></a></li> }</ul></div>
      }
    </aside>
  </div>` })
export class Home {
  readonly following = input<string>();
  readonly lang = input<string>();
  readonly langs = LANGS;
  readonly link = boardLink;
  readonly t = inject(I18n).t;
  readonly session = inject(Session);
  private api = inject(Api);
  readonly list = viewChild.required(PostList);
  readonly loader = computed<Loader>(() => { const o = { following: !!this.following(), lang: this.lang() }; return (last) => this.api.home(last, o); });
  readonly people = resource({ params: () => this.session.me()?.info.id, loader: ({ params }) => this.api.people('user', String(params), 'following/users') });
  /** on: the devices of who is online, as the stream says; before it, as they were when the page opened */
  readonly followed = computed(() => {
    const online = this.session.online();
    return (this.people.hasValue() ? this.people.value() : []).map((u) => ({ info: u.info, on: online ? online.get(u.info.id) : u.personal.online ? u.personal.devices ?? [] : undefined }))
      .sort((a, b) => +!!b.on - +!!a.on || a.info.username.localeCompare(b.info.username));
  });
  readonly onlineCount = computed(() => this.followed().filter((u) => u.on).length);
  /** the mouse is on the list: nobody moves from under it */
  readonly over = signal(false);
  readonly ordered = linkedSignal<{ list: ReturnType<Home['followed']>; over: boolean }, ReturnType<Home['followed']>>({
    source: () => ({ list: this.followed(), over: this.over() }),
    computation: ({ list, over }, old) => {
      if (!over || !old || old.value.length !== list.length) return list;
      const at = new Map(old.value.map((u, i) => [u.info.id, i]));
      return [...list].sort((a, b) => (at.get(a.info.id) ?? 0) - (at.get(b.info.id) ?? 0));
    },
  });
}

@Component({ selector: 'nz-people', imports: [RouterLink, Avatar, Devices], template: `
  <ol class="follow-list">
    @for (x of items(); track x.info.type + x.info.id) {
      <li class="follow-list-item"><a [routerLink]="link(x.info)" tabindex="-1" aria-hidden="true"><img [nzAvatar]="x.info.image" [size]="104" class="gravatar" width="52" height="52" /></a>
        <div class="follow-list-container"><a [routerLink]="link(x.info)" class="follow-list-title">{{ name(x.info) }}</a>
          @if ('personal' in x && x.personal.online) { <span class="online-dot" role="img" [title]="t('online')" [attr.aria-label]="t('online')"></span><nz-devices [on]="x.personal.devices" /> }<div class="light">{{ sub(x) }}</div></div></li>
    } @empty { <li>{{ t('nothing') }}</li> }
  </ol>` })
export class People {
  readonly items = input.required<(UserInfo | ProjectInfo)[]>();
  readonly t = inject(I18n).t; readonly link = boardLink; readonly name = boardName;
  sub = (x: UserInfo | ProjectInfo) => ('personal' in x ? `${x.personal.name} ${x.personal.surname}` : x.info.owner?.username ?? '');
}

/** a board: the profile of a user or a project. tab is a list of people, pid a single post */
@Component({ imports: [RouterLink, Avatar, Devices, Hashtags, Message, PostList, Composer, People, PostView, MediaTab, AvatarButtons], host: page, template: `
  <div id="main" class="split" [class.project]="type() === 'project'" [class.show-extra]="extra()">
  @if (board.error(); as e) { <main id="center_col"><div class="card error" role="alert">{{ err(e) }}</div></main> }
  @else if (board.value(); as b) {
    <aside id="left_col" class="sticky">
      <div class="card profile-card">
        <div class="window-title" aria-hidden="true">{{ name(b.info) }}</div>
        <a [routerLink]="link(b.info)"><img [nzAvatar]="b.project?.details?.photo || b.info.image" [size]="224" class="avatar-xl" width="112" height="112" [alt]="name(b.info)" /></a>
        <h1 class="display-name">{{ name(b.info) }}</h1>
        @if (b.user; as u) {
          <div class="handle">{{ u.personal.name }} {{ u.personal.surname }}</div>
          <div class="presence-line"><span class="dot" [class.on]="devices()"></span>{{ t(devices() ? 'online' : 'offline') }} <nz-devices [on]="devices()" /></div>
          @if (mine()) { <div class="profile-actions"><nz-avatar-buttons (changed)="picture()" /></div> }
          @else { <div class="profile-actions">
            <button type="button" [class]="u.relation?.following ? 'unfollow' : 'follow'" (click)="follow(!u.relation?.following)">{{ t(u.relation?.following ? 'unfollow' : 'follow') }}</button>
            <a class="btn" [routerLink]="['/pm', u.info.username]">{{ t('sendPm') }}</a>
            <button type="button" (click)="block(!u.relation?.blacklisted)">{{ t(u.relation?.blacklisted ? 'unblacklist' : 'blacklist') }}</button></div> }
          <div class="profile-stats">
            <a [routerLink]="link(u.info)" [queryParams]="{ tab: 'following' }"><strong>{{ u.relation?.followings }}</strong>{{ t('following') }}</a>
            <a [routerLink]="link(u.info)" [queryParams]="{ tab: 'followers' }"><strong>{{ u.relation?.followers }}</strong>{{ t('followers') }}</a>
            <a [routerLink]="link(u.info)" [queryParams]="{ tab: 'friends' }"><strong>↔</strong>{{ t('friends') }}</a>
            <a [routerLink]="link(u.info)" [queryParams]="{ tab: 'projects' }"><strong>#</strong>{{ t('projects') }}</a>
            <a [routerLink]="link(u.info)" [queryParams]="{ tab: 'media' }"><strong>▣</strong>{{ t('media') }}</a>
          </div>
        }
        @if (b.project?.details; as d) {
          <div class="handle">{{ t('owner') }}: <a [routerLink]="link(b.info.owner!)">{{ b.info.owner!.username }}</a></div>
          @if (!d.owner) { <div class="profile-actions"><button type="button" [class]="d.following ? 'unfollow' : 'follow'" (click)="follow(!d.following)">{{ t(d.following ? 'unfollow' : 'follow') }}</button></div> }
          <div class="profile-stats">
            <a [routerLink]="link(b.info)" [queryParams]="{ tab: 'members' }"><strong>{{ d.members }}</strong>{{ t('members') }}</a>
            <a [routerLink]="link(b.info)" [queryParams]="{ tab: 'followers' }"><strong>{{ d.followers }}</strong>{{ t('followers') }}</a>
          </div>
        }
        <div class="profile-actions"><button type="button" class="extra-toggle" [attr.aria-expanded]="extra()" (click)="extra.set(!extra())">{{ t('about') }}</button></div>
        @if (error()) { <div class="error" role="alert">{{ error() }}</div> }
      </div>
      <div class="side-section profile-extra"><div class="card"><div class="title">{{ t('about') }}</div>
        <dl class="facts">
          @if (b.user) { <dt>{{ t('birthday') }}</dt><dd>{{ i18n.day(b.user.personal.birthday) }}</dd> }
          @if (b.project?.details; as d) { <dt>{{ t('created') }}</dt><dd>{{ i18n.day(d.creationTime) }}</dd> }
          <dt>ID</dt><dd>{{ b.info.id }}</dd>
          @if (site(); as w) { <dt>{{ t('website') }}</dt><dd><a [href]="w" target="_blank" rel="noopener nofollow">{{ w }}</a></dd> }
        </dl></div></div>
    </aside>
    <main id="center_col" class="page">
      @if (tab() === 'media' && b.user) { <div class="card media-tab"><div class="title">{{ t('media') }}</div><nz-media-tab [user]="name_()" [mine]="mine()" /></div> }
      @else if (tab()) { <div class="card"><div class="title">{{ t(tab()!) }}</div>
        @if (people.hasValue()) { <nz-people [items]="people.value()" /> } @else if (people.error()) { <p class="error">{{ err(people.error()) }}</p> } @else { {{ t('loading') }} }</div> }
      @else if (pid()) {
        @if (single.hasValue()) { <div id="postlist"><div nzPost [post]="single.value()" (postChange)="single.set($event)" [single]="true" (removed)="home(b.info)"></div></div> }
        @else if (single.error()) { <p class="card error" role="alert">{{ err(single.error()) }}</p> }
      } @else {
        @if (canWrite()) { <nz-composer [type]="type()" [to]="b.info.id" [canNews]="mine() || !!b.project?.details?.owner || !!b.project?.details?.member" (sent)="list()?.reload()" /> }
        <nz-post-list [loader]="loader()" [live]="live()" />
      }
    </main>
    <aside id="right_col" class="page sticky">
      @for (s of texts(); track s.k) { <div class="side-section"><div class="card"><div class="title">{{ t(s.k) }}</div><div class="biography" [nzMessage]="s.v"></div></div></div> }
      @if (b.user?.personal?.interests?.length) { <div class="side-section"><div class="card"><div class="title">{{ t('interests') }}</div><ul class="chips">@for (i of b.user!.personal.interests; track i) { <li>{{ i }}</li> }</ul></div></div> }
      @if (hashtags.hasValue() && hashtags.value().length) { <div class="side-section hashtags"><div class="card"><div class="title">{{ t('hashtags') }}</div><nz-hashtags [tags]="hashtags.value()" /></div></div> }
      @if (contacts().length) { <div class="side-section"><div class="card"><div class="title">{{ t('contacts') }}</div><dl class="facts">
        @for (c of contacts(); track c[0]) { <dt>{{ c[0] }}</dt><dd>@if (c[2]) { <a [href]="c[1]" target="_blank" rel="noopener nofollow">{{ c[1] }}</a> } @else { {{ c[1] }} }</dd> }</dl></div></div> }
    </aside>
  } @else { <main id="center_col"><div class="card">{{ t('loading') }}</div></main> }
  </div>` })
export class Board {
  readonly type = input.required<BoardType>();
  readonly name_ = input.required<string>({ alias: 'name' });
  readonly pid = input<string>();
  readonly tab = input<string>();
  /** post, or c and the id of a comment: opens who voted it */
  readonly votes = input<string>();
  readonly extra = signal(false);
  readonly error = signal('');
  readonly link = boardLink; readonly name = boardName; readonly err = errorText;
  readonly i18n = inject(I18n); readonly t = this.i18n.t;
  private api = inject(Api); private session = inject(Session); private router = inject(Router);
  readonly list = viewChild(PostList);

  readonly board = resource({ params: () => ({ type: this.type(), name: this.name_() }), loader: async ({ params: p }) => {
    if (p.type === 'user') { const user = await this.api.user(p.name); return { info: user.info, user, project: undefined }; }
    const project = await this.api.project(p.name); return { info: project.info, user: undefined, project };
  } });
  readonly single = resource({ params: () => (this.pid() ? { type: this.type(), name: this.name_(), pid: this.pid()! } : undefined), loader: ({ params: p }) => this.api.post(p.type, p.name, p.pid) });
  readonly people = resource({ params: () => (this.tab() && this.tab() !== 'media' ? { type: this.type(), name: this.name_(), tab: this.tab()! } : undefined),
    loader: async ({ params: p }): Promise<(UserInfo | ProjectInfo)[]> => {
      if (p.tab === 'projects') return this.api.followedProjects(p.name);
      return this.api.people(p.type, p.name, p.tab === 'following' ? 'following/users' : p.tab === 'friends' ? 'friends' : p.tab === 'members' ? 'members' : 'followers');
    } });
  readonly hashtags = resource({ params: () => (this.type() === 'user' ? this.name_() : undefined), loader: ({ params: name }) => this.api.hashtags(name) });
  readonly loader = computed<Loader>(() => { const type = this.type(), name = this.name_(); return (last) => this.api.posts(type, name, last); });
  readonly live = computed(() => { const b = this.board.hasValue() ? this.board.value() : undefined; return b ? { kind: this.type(), board: b.info.id } : null; });
  /** of a user that is online: live when it is followed, the stream tells only of them */
  readonly devices = computed(() => {
    const u = this.board.hasValue() ? this.board.value()?.user : undefined, online = this.session.online();
    return u?.relation?.following && online ? online.get(u.info.id) : u?.personal.online ? u.personal.devices ?? [] : undefined;
  });
  private voters = inject(Voters);
  constructor() {
    effect(() => {
      const votes = /^(?:post|c(\d+))$/.exec(this.votes() ?? ''), post = this.single.hasValue() ? this.single.value() : undefined;
      if (!votes || !post) return;
      untracked(() => {
        this.voters.of.set(postPath(post) + (votes[1] ? '/comments/' + votes[1] : ''));
        // once: not again when the page is reloaded
        this.router.navigate([], { queryParams: {}, replaceUrl: true });
      });
    });
  }
  readonly mine = computed(() => !!this.board.value()?.user && this.board.value()!.info.id === this.session.me()?.info.id);
  readonly canWrite = computed(() => { const b = this.board.value(); if (!b) return false; const d = b.project?.details;
    return !b.info.closed || this.mine() || !!d?.owner || !!d?.member || !!b.user?.relation?.whitelisted; });
  readonly site = computed(() => { const b = this.board.value(), w = b?.project?.details?.website || b?.info.website; return w ? http(w) : ''; });
  readonly texts = computed(() => { const b = this.board.value(); return [
    { k: 'biography', v: b?.user?.personal.biography }, { k: 'quotes', v: b?.user?.personal.quotes?.filter(Boolean).join('\n\n') },
    { k: 'description', v: b?.project?.details?.description }, { k: 'goal', v: b?.project?.details?.goal }].filter((x): x is { k: string; v: string } => !!x.v); });
  readonly contacts = computed(() => Object.entries(this.board.value()?.user?.contacts ?? {}).filter(([k, v]) => v && k !== 'website')
    .map(([k, v]) => [k, v, /^https?:\/\//i.test(v)] as [string, string, boolean]));

  private async act(fn: (id: number) => Promise<unknown>) {
    this.error.set('');
    try { await fn(this.board.value()!.info.id); this.board.reload(); } catch (e) { this.error.set(errorText(e)); }
  }
  follow = (on: boolean) => this.act((id) => this.api.follow(this.type(), id, on));
  block = (on: boolean) => this.act((id) => this.api.blacklist(id, on));
  picture() { this.board.reload(); this.session.reload(); }
  home(i: Parameters<typeof boardLink>[0]) { this.router.navigate(boardLink(i)); }
}

@Component({ imports: [PostList, TrendsView, People], host: page, template: `
  <div id="main"><aside id="left_col" class="drawer sticky"><nz-trends class="contents" /></aside>
    <main id="center_col" class="page"><div class="page-head card"><h1>{{ t('results') }}: <span id="searchterm">{{ q() }}</span></h1></div>
      @if (users.hasValue() && users.value().length) { <div class="card found"><div class="title">{{ t('users') }} · {{ t('projects') }}</div><nz-people [items]="users.value()" /></div> }
      @if (q()) { <nz-post-list [loader]="loader()" /> }
    </main></div>` })
export class Search {
  readonly q = input('');
  private api = inject(Api); readonly t = inject(I18n).t;
  readonly loader = computed<Loader>(() => { const q = this.q(); return (_l, n) => this.api.searchPosts(q, n); });
  readonly users = resource({ params: () => (this.q() && !this.q().startsWith('#') ? this.q() : undefined), loader: async ({ params }) =>
    (await Promise.all([this.api.searchUsers(params), this.api.searchProjects(params)])).flatMap((l) => (l as (UserInfo | ProjectInfo)[]).slice(0, 5)) });
}

@Component({ imports: [People, FormsModule], host: page, template: `
  <div id="main" class="wide"><main id="center_col"><div class="card">
    <h1>{{ t(kind()) }}</h1>
    <div class="list-tools">
      <div class="tabs" role="group" [attr.aria-label]="t('sort')">@for (o of orders(); track o[0]) { <button type="button" [class.active]="!q() && order() === o[0]" [attr.aria-pressed]="!q() && order() === o[0]" (click)="sort(o[0])">{{ t(o[1]) }}</button> }</div>
      <div class="list-search"><input type="search" name="q" [ngModel]="q()" (ngModelChange)="typed($event)" [placeholder]="t('search') + '…'" [attr.aria-label]="t('search')" /></div>
    </div>
    <nz-people [items]="items()" />
    @if (error()) { <p class="error" role="alert">{{ error() }}</p> }
    @if (more()) { <div class="pager"><button type="button" (click)="load()">{{ t('more') }}</button></div> }
  </div></main></div>` })
export class Directory {
  readonly kind = input.required<'users' | 'projects'>();
  readonly orders = computed(() => [...(this.kind() === 'users' ? [['last', 'byLast']] : []), ['newest', 'byNewest'], ['name', 'byName']]);
  readonly order = linkedSignal(() => this.orders()[0][0]);
  readonly q = signal(''); readonly items = signal<(UserInfo | ProjectInfo)[]>([]); readonly more = signal(false); readonly error = signal('');
  private api = inject(Api); readonly t = inject(I18n).t;
  private run = 0; private timer: ReturnType<typeof setTimeout> | undefined;
  constructor() { effect(() => { this.kind(); untracked(() => { this.q.set(''); this.load(true); }); }); }
  sort(order: string) { this.order.set(order); this.q.set(''); this.load(true); }
  typed(v: string) { this.q.set(v); clearTimeout(this.timer); this.timer = setTimeout(() => this.load(true), 300); }
  async load(reset = false) {
    const run = ++this.run, q = this.q().trim(), before = reset ? [] : this.items();
    try {
      const l: (UserInfo | ProjectInfo)[] = await (this.kind() === 'users' ? this.api.searchUsers(q, before.length, this.order()) : this.api.searchProjects(q, before.length, this.order()));
      if (run !== this.run) return;
      this.error.set(''); this.items.set([...before, ...l]);
      this.more.set(!q && l.length === 20); // a search has one page, the directory many
    } catch (e) { if (run === this.run) this.error.set(errorText(e)); }
  }
}

@Component({ imports: [PostList], host: page, template: `<div id="main" class="single"><main id="center_col" class="page"><div class="page-head card"><h1>{{ t('bookmarks') }}</h1></div><nz-post-list [loader]="loader" /></main></div>` })
export class Bookmarks {
  private api = inject(Api); readonly t = inject(I18n).t; private before: number | undefined;
  loader: Loader = async (last) => {
    const l = await this.api.bookmarks(last ? this.before : undefined);
    this.before = l.at(-1)?.timestamp;
    return l.map((b) => b.post);
  };
}

@Component({ imports: [RouterLink, FormsModule, Editor, Message, Avatar, Votes, Reactions], host: page, template: `
  <div id="main" class="single"><main id="center_col">
    <div class="tabs"><a routerLink="/pm" [class.active]="!other()">{{ t('inbox') }}</a>@if (other()) { <span class="active">{{ other() }}</span> }</div>
    <div id="content" class="page card"><div class="window-title" aria-hidden="true">{{ other() || t('pm') }}</div>
    @if (error()) { <p class="error" role="alert">{{ error() }}</p> }
    @if (!other()) {
      <form class="inline" (ngSubmit)="start()"><input type="text" name="to" [(ngModel)]="to" [placeholder]="t('to') + '…'" [attr.aria-label]="t('to')" /><input type="submit" [value]="t('newPm')" /></form>
      <ul class="follow-list-home conversations">@for (c of list(); track peer(c).id) {
        <li class="follow-list-item-home"><a class="userrow" [class.unread]="unread(c)" [routerLink]="['/pm', peer(c).username]"><img [nzAvatar]="peer(c).image" class="avatar" width="32" height="32" />
          <span><b>{{ peer(c).username }}</b><br /><span class="light last">{{ c.lastMessage }}</span></span><time class="small light">{{ i18n.date(c.timestamp) }}</time></a>
          <button type="button" class="linkbtn" [attr.aria-label]="t('remove')" (click)="remove(c)">✕</button></li>
      } @empty { <li>{{ t('nothing') }}</li> }</ul>
    } @else {
      <div id="conversation">
        @if (hasOlder()) { <div class="comments-nav"><button type="button" class="linkbtn" (click)="older()">{{ t('olderPms') }}</button></div> }
        @for (m of messages(); track m.pmid) { <div [id]="'pm' + m.pmid" [class.mine]="m.from.id === session.me()?.info?.id">
          <div class="pm-meta"><span class="nerdz_from"><a [routerLink]="link(m.from)">{{ m.from.username }}</a></span><span class="nerdz_date"><time>{{ i18n.date(m.timestamp) }}</time></span><nz-votes [rate]="m.rate" [vote]="m.vote" (voted)="vote(m, $event)" /></div>
          <div class="nerdz_message"><div [nzMessage]="m.message"></div></div>
          <nz-reactions [reactions]="m.reactions" (reactionsChange)="change(m, { reactions: $event })" [path]="'/me/pms/' + peer(m).id + '/' + m.pmid" /></div> }
      </div>
      <nz-editor id="convfrm" [submit]="send" />
    }</div></main></div>` })
export class Pms {
  readonly other = input<string>();
  readonly to = signal(''); readonly error = signal('');
  readonly list = signal<Conversation[]>([]); readonly messages = signal<Pm[]>([]); readonly hasOlder = signal(false);
  private api = inject(Api); private router = inject(Router); readonly session = inject(Session); readonly i18n = inject(I18n); readonly t = this.i18n.t; readonly link = boardLink;
  private shown = '';
  constructor() {
    // opened, or something arrived: the stream does not say from whom
    effect(() => { this.session.tick(); const o = this.other() ?? ''; if (o !== this.shown) { this.messages.set([]); this.shown = o; } untracked(() => this.load(o)); });
  }
  peer = (c: Conversation | Pm) => (c.from.id === this.session.me()?.info.id ? c.to : c.from);
  unread = (c: Conversation) => c.toRead && c.from.id !== this.session.me()?.info.id;
  private async load(o: string) {
    try {
      if (!o) { this.list.set(await this.api.conversations()); return; }
      const l = await this.api.pms(o);
      if (this.shown !== o) return;
      const first = l.at(-1)?.pmid ?? 0;
      if (!this.messages().length) this.hasOlder.set(l.length === PAGE);
      this.messages.update((m) => [...m.filter((x) => x.pmid < first), ...l.reverse()]);
      this.error.set('');
      this.session.refresh();
      setTimeout(() => document.querySelector('#convfrm')?.scrollIntoView({ block: 'end' }));
    } catch (e) { this.error.set(errorText(e)); }
  }
  async older() {
    try { const m = this.messages(), l = await this.api.pms(this.shown, { older: m[0]?.pmid }); this.hasOlder.set(l.length === PAGE); this.messages.set([...l.reverse(), ...m]); }
    catch (e) { this.error.set(errorText(e)); }
  }
  change(m: Pm, to: Partial<Pm>) { this.messages.update((l) => l.map((x) => (x.pmid === m.pmid ? { ...x, ...to } : x))); }
  async vote(m: Pm, vote: number) {
    this.change(m, { vote, rate: m.rate - m.vote + vote });
    try { await this.api.votePm(this.peer(m).id, m.pmid, vote); } catch (e) { this.change(m, { vote: m.vote, rate: m.rate }); this.error.set(errorText(e)); }
  }
  start() { if (this.to().trim()) this.router.navigate(['/pm', this.to().trim()]); }
  send = async (text: string) => { await this.api.sendPm(this.other()!, text, this.session.lang()); await this.load(this.other()!); };
  async remove(c: Conversation) {
    if (!confirm(this.t('sure'))) return;
    try { await this.api.deleteConversation(String(this.peer(c).id)); this.list.update((l) => l.filter((x) => x !== c)); } catch (e) { this.error.set(errorText(e)); }
  }
}

@Component({ host: page, template: `
  <div id="main" class="single"><main id="center_col"><div class="card login"><div class="window-title" aria-hidden="true">NERDZ</div>
    <h1>NERDZ</h1><p>{{ t('loginText') }}</p>
    @if (configured) { <button type="button" class="btn btn-primary" (click)="auth.login(back() || '/')">{{ t('login') }}</button> } @else { <p class="error">{{ t('noClient') }}</p> }
  </div></main></div>` })
export class Login { readonly back = input<string>(); readonly auth = inject(Auth); readonly t = inject(I18n).t; readonly configured = !!this.auth.config.clientId; }

@Component({ imports: [RouterLink], host: page, template: `
  <div id="main" class="single"><main id="center_col"><div class="card">@if (failed()) { <p class="error" role="alert">{{ t('loginFailed') }}: {{ failed() }}</p><a class="btn" routerLink="/login">{{ t('retry') }}</a> } @else { <p>{{ t('loggingIn') }}…</p> }</div></main></div>` })
export class Callback {
  readonly failed = signal(''); readonly t = inject(I18n).t;
  constructor() {
    const q = new URLSearchParams(location.search), auth = inject(Auth), router = inject(Router);
    if (!q.get('code')) this.failed.set(q.get('error_description') || q.get('error') || 'code');
    else auth.finish(q.get('code')!, q.get('state') || '').then((back) => router.navigateByUrl(back.startsWith('/') && !back.startsWith('//') ? back : '/', { replaceUrl: true }), (e) => this.failed.set(errorText(e)));
  }
}

@Component({ imports: [RouterLink], host: page, template: `<div id="main" class="single"><main id="center_col"><div class="card"><h1>{{ t('notFound') }}</h1><a routerLink="/">{{ t('home') }}</a></div></main></div>` })
export class NotFound { readonly t = inject(I18n).t; }
