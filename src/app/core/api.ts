import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { Auth } from './auth';
import { PublicMedia } from './media';
import { BoardType, Comment, Conversation, Envelope, Info, Notification, Pm, Post, ProjectInfo, Settings, Trends, UserInfo } from './models';

type Query = Record<string, string | number | undefined>;
export const PAGE = 10;
export const errorText = (e: unknown) =>
  e instanceof HttpErrorResponse ? (e.error?.humanMessage || e.error?.message || (typeof e.error === 'string' && e.error) || `HTTP ${e.status}`) : String(e);

const seg = encodeURIComponent;
const postPath = (p: { to: Info; pid: number }) => `/${p.to.type}s/${p.to.id}/posts/${p.pid}`;

/** The API of NERDZ. A user or a project is named by its id or by its name. */
@Injectable({ providedIn: 'root' })
export class Api {
  private http = inject(HttpClient);
  private auth = inject(Auth);

  private async call<T>(method: string, path: string, body?: unknown, query: Query = {}): Promise<T> {
    const params = Object.fromEntries(Object.entries(query).filter(([, v]) => v !== undefined && v !== '')) as Record<string, string>;
    const r = await firstValueFrom(this.http.request<Envelope<T>>(method, this.auth.config.api + path, { body, params }));
    return r?.data;
  }
  private get = <T>(path: string, query?: Query) => this.call<T>('GET', path, undefined, query);
  private list = async <T>(path: string, query?: Query) => (await this.get<T[] | null>(path, query)) ?? [];

  me = () => this.get<UserInfo>('/me');
  user = (id: string) => this.get<UserInfo>(`/users/${seg(id)}`);
  project = (id: string) => this.get<ProjectInfo>(`/projects/${seg(id)}`);
  people = (type: BoardType, id: string, what: 'followers' | 'friends' | 'members' | 'following/users') =>
    this.list<UserInfo>(`/${type}s/${seg(id)}/${what}`);
  followedProjects = (id: string) => this.list<ProjectInfo>(`/users/${seg(id)}/following/projects`);

  home = (older?: Post, opt: { following?: boolean; lang?: string } = {}) => this.list<Post>('/me/home',
    { n: PAGE, older: older?.hpid, olderType: older?.type, following: opt.following ? 1 : undefined, lang: opt.lang });
  posts = (type: BoardType, id: string, older?: Post) => this.list<Post>(`/${type}s/${seg(id)}/posts`, { n: PAGE, older: older?.hpid, olderType: older?.type });
  post = (type: BoardType, id: string, pid: string | number) => this.get<Post>(`/${type}s/${seg(id)}/posts/${pid}`);
  bookmarks = async (before?: number) => this.list<{ post: Post; timestamp: number }>('/me/bookmarks', { n: PAGE, before });

  newPost = (type: BoardType, id: string | number, message: string, lang: string, news = false) =>
    this.call<Post>('POST', `/${type}s/${seg(id)}/posts`, { message, lang, news });
  editPost = (p: Post, message: string) => this.call('PUT', postPath(p), { message, lang: p.lang });
  deletePost = (p: Post) => this.call('DELETE', postPath(p));
  votePost = (p: Post, vote: number) => this.call('POST', postPath(p) + '/votes', { vote });
  toggle = (p: Post, what: 'bookmarks' | 'lurks' | 'locks' | 'close', on: boolean) => this.call(on ? 'POST' : 'DELETE', `${postPath(p)}/${what}`);

  /** newest first */
  comments = (p: Post, query: { older?: number; newer?: number } = {}) => this.list<Comment>(postPath(p) + '/comments', { n: PAGE, ...query });
  comment = (p: Post, c: Comment) => this.get<Comment>(`${postPath(p)}/comments/${c.hcid}`);
  newComment = (p: Post, message: string, lang: string) => this.call('POST', postPath(p) + '/comments', { message, lang });
  editComment = (p: Post, c: Comment, message: string) => this.call('PUT', `${postPath(p)}/comments/${c.hcid}`, { message, lang: c.lang });
  deleteComment = (p: Post, c: Comment) => this.call('DELETE', `${postPath(p)}/comments/${c.hcid}`);
  voteComment = (p: Post, c: Comment, vote: number) => this.call('POST', `${postPath(p)}/comments/${c.hcid}/votes`, { vote });

  follow = (type: BoardType, id: number, on: boolean) => this.call(on ? 'POST' : 'DELETE', `/me/following/${type}s/${id}`);
  blacklist = (id: number, on: boolean, motivation = '') =>
    this.call(on ? 'POST' : 'DELETE', `/me/blacklist/${id}`, on ? { message: motivation } : undefined);

  conversations = () => this.list<Conversation>('/me/pms');
  /** newest first */
  pms = (other: string, query: { older?: number; newer?: number } = {}) => this.list<Pm>(`/me/pms/${seg(other)}`, { n: PAGE, ...query });
  sendPm = (other: string, message: string, lang: string) => this.call('POST', `/me/pms/${seg(other)}`, { message, lang });
  deleteConversation = (other: string) => this.call('DELETE', `/me/pms/${seg(other)}`);

  notifications = (before?: number) => this.list<Notification>('/me/notifications', { n: 30, before });
  counts = () => this.get<{ notifications: number; pms: number }>('/me/notifications/count');
  /** without a notification: all of them */
  markRead = (n?: Notification) => this.call('POST', '/me/notifications/read',
    n ? (n.hpid ? { hpid: n.hpid, type: n.type } : { type: n.type, from: n.from.id, to: n.board.id }) : {});

  searchUsers = (q: string, offset = 0) => this.list<UserInfo>('/search/users', { q, n: 20, offset, order: q ? undefined : 'last' });
  searchProjects = (q: string, offset = 0) => this.list<ProjectInfo>('/search/projects', { q, n: 20, offset, order: q ? undefined : 'newest' });
  searchPosts = (q: string, offset: number) => this.list<Post>('/search/posts',
    { q, n: PAGE, offset, hashtag: /^#\w+$/u.test(q) ? 1 : undefined });
  media = (id: string, older?: string) => this.list<PublicMedia>(`/users/${seg(id)}/media`, { n: 24, older });
  trends = () => this.get<Trends>('/search/trends');

  settings = () => this.get<Settings>('/me/settings');
  saveSettings = (s: Partial<Settings>) => this.call<Settings>('PUT', '/me/settings', s);
}
