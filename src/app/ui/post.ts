import { Component, DestroyRef, ElementRef, OnInit, afterRenderEffect, computed, effect, inject, input, model, output, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { Api, PAGE, errorText, postPath } from '../core/api';
import { I18n } from '../core/i18n';
import { FeedEvent, mergeComments } from '../core/live';
import { Comment, Post, boardLink, boardName } from '../core/models';
import { Session } from '../core/session';
import { Avatar, Message } from './bits';
import { Editor } from './editor';
import { Reactions } from './reactions';
import { Votes } from './votes';

@Component({
  selector: 'div[nzComment]', imports: [RouterLink, Avatar, Message, Editor, Votes, Reactions],
  host: { class: 'singlecomment', '[id]': '"c" + comment().hcid' },
  template: `
    <a [routerLink]="link(comment().from)" [attr.aria-label]="comment().from.username"><img [nzAvatar]="comment().from.image" class="avatar" width="32" height="32" /></a>
    <div class="nerdz_from">
      <a [routerLink]="link(comment().from)">{{ comment().from.username }}</a>
      <span class="nerdz_date">
        <time>{{ i18n.date(comment().timestamp) }}</time>
        <nz-votes [rate]="comment().rate" [vote]="comment().vote" [path]="path() + '/comments/' + comment().hcid" (voted)="vote($event)" />
        <button type="button" class="linkbtn" title="Quote" (click)="quoted.emit('[quote=' + comment().hcid + '|' + (post().type === 'project' ? 'p' : 'u') + ']')">❝</button>
        @if (comment().canEdit) { <button type="button" class="linkbtn edit" (click)="editing.set(true)">{{ t('edit') }}</button> }
        @if (comment().canDelete) { <button type="button" class="linkbtn delcomment" [attr.aria-label]="t('remove')" (click)="asking.set(true)">✕</button> }
      </span>
    </div>
    <div class="nerdz_comments">
      @if (asking()) {
        <div class="delete-confirm">{{ t('sure') }}<div class="form-actions"><button type="button" class="yes" (click)="remove()">{{ t('remove') }}</button><button type="button" (click)="asking.set(false)">{{ t('cancel') }}</button></div></div>
      } @else if (editing()) {
        <nz-editor [text]="comment().message" [label]="t('save')" [cancellable]="true" [submit]="save" (cancelled)="editing.set(false)" />
      } @else { <div [nzMessage]="comment().message"></div> }
      @if (error()) { <div class="error" role="alert">{{ error() }}</div> }
    </div>
    <nz-reactions [reactions]="comment().reactions" (reactionsChange)="comment.set({ ...comment(), reactions: $event })" [path]="path() + '/comments/' + comment().hcid" />`,
})
export class CommentView {
  readonly comment = model.required<Comment>();
  readonly post = input.required<Post>();
  readonly path = computed(() => postPath(this.post()));
  readonly removed = output();
  readonly quoted = output<string>();
  readonly editing = signal(false);
  readonly asking = signal(false);
  readonly error = signal('');
  readonly link = boardLink;
  private api = inject(Api);
  readonly i18n = inject(I18n);
  readonly t = this.i18n.t;

  async vote(v: number) {
    const c = this.comment();
    this.comment.set({ ...c, vote: v, rate: c.rate - c.vote + v });
    try { await this.api.voteComment(this.post(), c, v); } catch (e) { this.comment.set(c); this.error.set(errorText(e)); }
  }
  save = async (text: string) => {
    await this.api.editComment(this.post(), this.comment(), text);
    this.comment.set(await this.api.comment(this.post(), this.comment()));
    this.editing.set(false);
  };
  async remove() {
    try { await this.api.deleteComment(this.post(), this.comment()); this.removed.emit(); }
    catch (e) { this.error.set(errorText(e)); this.asking.set(false); }
  }
}

@Component({
  selector: 'div[nzPost]', imports: [RouterLink, Avatar, Message, Editor, Votes, CommentView, Reactions],
  // the ids of the templates of NERDZ, that the stylesheets of the themes read
  host: { '[id]': '"post" + post().hpid + (post().type === "project" ? "p" : "")' },
  template: `
    @let p = post();
    <div class="nerdz_from">
      <a [routerLink]="link(p.from)" class="post-avatar" tabindex="-1" aria-hidden="true"><img [nzAvatar]="p.from.image" class="avatar" width="32" height="32" /></a>
      <a [routerLink]="link(p.from)">{{ p.from.username }}</a>
      @if (p.type === 'project' || p.from.id !== p.to.id) { <span class="arrow">→</span><a [routerLink]="link(p.to)">{{ name(p.to) }}</a> }
      <div class="nerdz_date">
        <time>{{ i18n.date(p.timestamp) }}</time><span class="sep">·</span>
        <nz-votes [rate]="p.rate" [vote]="p.vote" [path]="path()" (voted)="vote($event)" />
        <a [routerLink]="permalink()" class="post_link" [class.closed]="p.closed" [title]="p.closed ? t('closed') : ''">#{{ p.pid }}@if (p.closed) { 🔒 }</a>
      </div>
    </div>
    <div [class]="p.news ? 'news' : 'nerdz_message'">
      @if (asking()) {
        <div class="delete-confirm">{{ t('sure') }}<div class="form-actions"><button type="button" class="yes" (click)="remove()">{{ t('remove') }}</button><button type="button" (click)="asking.set(false)">{{ t('cancel') }}</button></div></div>
      } @else if (editing()) {
        <nz-editor [text]="p.message" [rows]="6" [label]="t('save')" [cancellable]="true" [submit]="save" (cancelled)="editing.set(false)" />
      } @else {
        <div #body [class.compressed]="long() && !expanded()">
          @if (p.canEdit || p.canDelete) {
            <div class="postmenu"><ul class="topnav"><li>
              <button type="button" class="downarrow topright" [attr.aria-label]="t('menu')" [attr.aria-expanded]="menu()" (click)="menu.set(!menu())"></button>
              <ul class="subnav" [style.display]="menu() ? 'block' : 'none'" (click)="menu.set(false)">
                @if (p.canEdit) { <li><a tabindex="0" class="edit" (click)="editing.set(true)" (keydown.enter)="editing.set(true)">{{ t('edit') }}</a></li>
                  <li><a tabindex="0" (click)="toggle('close')" (keydown.enter)="toggle('close')">{{ t(p.closed ? 'open' : 'close') }}</a></li> }
                @if (p.canDelete) { <li><a tabindex="0" class="delpost" (click)="asking.set(true)" (keydown.enter)="asking.set(true)">{{ t('remove') }}</a></li> }
              </ul></li></ul></div>
          }
          <div [nzMessage]="p.message"></div>
        </div>
      }
      <nz-reactions [reactions]="p.reactions" (reactionsChange)="post.set({ ...p, reactions: $event })" [path]="path()" />
      <div class="post-actions">
        @if (long() && !expanded()) { <a class="more" tabindex="0" (click)="expanded.set(true)" (keydown.enter)="expanded.set(true)">&gt;&gt; {{ t('expand') }} &lt;&lt;</a> }
        <button type="button" class="linkbtn showcomments" [attr.aria-expanded]="!!comments()" (click)="comments() ? comments.set(null) : load()">{{ t('comments') }} ({{ p.comments }})</button>
        <button type="button" class="linkbtn act" [title]="t(p.locked ? 'showNotify' : 'hideNotify')" [attr.aria-label]="t(p.locked ? 'showNotify' : 'hideNotify')" (click)="toggle('locks')"><img [src]="'images/' + (p.locked ? 'lock' : 'unlock') + '.svg'" alt="" /></button>
        <button type="button" class="linkbtn act" [title]="t('lurk')" [attr.aria-label]="t('lurk')" [attr.aria-pressed]="!p.canLurk" (click)="toggle('lurks')"><img [src]="'images/' + (p.canLurk ? 'lurk' : 'unlurk') + '.svg'" alt="" /></button>
        <button type="button" class="linkbtn act bookmark-btn" [title]="t('bookmark')" [attr.aria-label]="t('bookmark')" [attr.aria-pressed]="!p.canBookmark" (click)="toggle('bookmarks')"><img [src]="'images/' + (p.canBookmark ? 'bookmark' : 'unbookmark') + '.svg'" alt="" /></button>
      </div>
      @if (error()) { <div class="error" role="alert">{{ error() }}</div> }
    </div>
    @if (p.matchedComments?.length && !comments()) {
      <ul class="matched-comments">@for (c of p.matchedComments; track c.hcid) {
        <li class="matched-comment"><div class="nerdz_from"><a [routerLink]="link(c.from)">{{ c.from.username }}</a><span class="nerdz_date">{{ i18n.date(c.timestamp) }}</span></div>
          <div class="nerdz_comments"><div [nzMessage]="c.message"></div></div></li> }</ul>
    }
    @if (comments(); as list) {
      <div [id]="'commentlist' + p.hpid">
        @if (hasOlder()) { <div class="comments-nav"><button type="button" class="linkbtn" (click)="older()">{{ t('older') }}</button></div> }
        @for (c of list; track c.hcid) { <div nzComment [comment]="c" (commentChange)="replace($event)" [post]="p" (removed)="drop(c)" (quoted)="editor.insert($event + '\\n')"></div> }
        <div class="comment-form" [hidden]="p.closed || !p.canComment">
          <img [nzAvatar]="session.me()?.info?.image" class="avatar" width="32" height="32" />
          <nz-editor #editor class="frmcomment" [placeholder]="t('comment')" [submit]="reply" />
        </div>
      </div>
    }`,
})
export class PostView implements OnInit {
  readonly post = model.required<Post>();
  /** the page of the post: its comments are open and it is not shortened */
  readonly single = input(false);
  readonly removed = output();
  readonly comments = signal<Comment[] | null>(null);
  readonly hasOlder = signal(false);
  readonly editing = signal(false);
  readonly asking = signal(false);
  readonly menu = signal(false);
  readonly expanded = signal(false);
  readonly long = signal(false);
  readonly error = signal('');
  readonly link = boardLink;
  readonly name = boardName;
  readonly path = computed(() => postPath(this.post()));
  readonly permalink = computed(() => [...boardLink(this.post().to), String(this.post().pid)]);
  private host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private hpid = computed(() => this.post().hpid);
  private type = computed(() => this.post().type);
  private opened = computed(() => !!this.comments());
  private run = 0;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private body = viewChild<ElementRef<HTMLElement>>('body');
  private api = inject(Api);
  readonly session = inject(Session);
  readonly i18n = inject(I18n);
  readonly t = this.i18n.t;

  constructor() {
    afterRenderEffect(() => {
      this.post();
      const el = this.body()?.nativeElement;
      if (el && !this.single() && !this.long()) this.long.set(el.scrollHeight > 320);
    });
    // the stream tells of the comments of the posts that have them open
    effect((done) => { if (this.opened()) done(this.session.watch(this.type(), this.hpid())); });
    this.session.feed.pipe(takeUntilDestroyed()).subscribe((e) => this.event(e));
    inject(DestroyRef).onDestroy(() => clearTimeout(this.timer));
  }
  ngOnInit() { if (this.single()) this.load(); }

  private async try(fn: () => Promise<unknown>) { this.error.set(''); try { await fn(); } catch (e) { this.error.set(errorText(e)); } }

  load = () => this.try(async () => {
    const list = await this.api.comments(this.post());
    this.hasOlder.set(list.length === PAGE);
    this.comments.set(list);
  });
  older = () => this.try(async () => {
    const now = this.comments() ?? [], list = await this.api.comments(this.post(), { older: now[0]?.hcid });
    this.hasOlder.set(list.length === PAGE);
    this.comments.set([...list, ...now]);
  });
  reply = async (text: string) => {
    await this.api.newComment(this.post(), text, this.session.lang());
    await this.sync();
  };
  replace(c: Comment) { this.comments.update((l) => l!.map((x) => (x.hcid === c.hcid ? c : x))); }

  /** the last comments again: the new ones, the ones a next comment of their author was joined to,
      without the deleted ones */
  private async sync() {
    const run = ++this.run, p = this.post();
    const [last, now] = await Promise.all([this.api.comments(p), this.api.post(p.type, String(p.to.id), p.pid)]);
    if (run !== this.run) return; // asked again meanwhile
    if (this.comments()) {
      const m = mergeComments(last, this.comments()!, PAGE, (c) => this.busy(c.hcid));
      this.comments.set(m.comments);
      if (m.older !== undefined) this.hasOlder.set(m.older);
    }
    this.post.update((x) => ({ ...x, comments: now.comments, closed: now.closed, canComment: now.canComment }));
  }
  /** the user is changing or deleting it */
  private busy(hcid: number) { return !!this.host.querySelector(`#c${hcid} :is(textarea, .delete-confirm)`); }

  private event(e: FeedEvent | null) {
    if (e && (e.kind !== this.type() || e.hpid !== this.hpid())) return;
    if (e?.what === 'post_edit') { this.reread(); return; }
    if ((e && !e.what.startsWith('comment')) || !this.opened()) return;
    const list = this.comments()!, at = list.findIndex((c) => c.hcid === e?.hcid);
    if (at >= 0 && !this.busy(e!.hcid!)) {
      if (e!.what === 'comment_delete') this.comments.set(list.filter((c) => c.hcid !== e!.hcid));
      // one of the last is in what sync asks for
      else if (at < list.length - PAGE) this.api.comment(this.post(), list[at]).then((c) => this.replace(c), () => undefined);
    }
    this.timer ??= setTimeout(() => { this.timer = undefined; this.sync().catch(() => undefined); }, 300);
  }
  private async reread() {
    const p = this.post(), now = await this.api.post(p.type, String(p.to.id), p.pid).catch(() => null);
    if (now && !this.editing() && !this.asking()) this.post.set({ ...now, matchedComments: p.matchedComments });
  }
  drop(c: Comment) {
    this.comments.update((l) => l!.filter((x) => x.hcid !== c.hcid));
    this.post.update((p) => ({ ...p, comments: p.comments - 1 }));
  }
  save = async (text: string) => {
    const p = this.post();
    await this.api.editPost(p, text);
    this.post.set(await this.api.post(p.type, String(p.to.id), p.pid));
    this.editing.set(false);
  };
  remove = () => this.try(async () => { await this.api.deletePost(this.post()); this.removed.emit(); }).then(() => this.asking.set(false));

  /** shown at once, undone if the API refuses */
  private optimistic(next: Post, fn: () => Promise<unknown>) {
    const old = this.post();
    this.post.set(next);
    return this.try(() => fn().catch((e) => { this.post.set(old); throw e; }));
  }
  vote(v: number) { const p = this.post(); this.optimistic({ ...p, vote: v, rate: p.rate - p.vote + v }, () => this.api.votePost(p, v)); }
  toggle(what: 'bookmarks' | 'lurks' | 'locks' | 'close') {
    const p = this.post();
    const [on, next] = {
      bookmarks: [p.canBookmark, { canBookmark: !p.canBookmark }], lurks: [p.canLurk, { canLurk: !p.canLurk }],
      locks: [!p.locked, { locked: !p.locked }], close: [!p.closed, { closed: !p.closed }],
    }[what] as [boolean, Partial<Post>];
    this.optimistic({ ...p, ...next }, () => this.api.toggle(p, what, on));
  }
}
