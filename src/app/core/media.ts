import { HttpClient, HttpEventType } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { filter, firstValueFrom, map, tap } from 'rxjs';
import { Auth } from './auth';
import { Envelope } from './models';

export interface MediaFile {
  id: string; type: 'image' | 'video'; status: 'ready' | 'processing' | 'failed'; url: string; thumbnail: string;
  width: number; height: number; size: number; duration?: number; error?: string; created_at: string;
}
/** a file of someone else, with the post it was last used in */
export interface PublicMedia extends Omit<MediaFile, 'status' | 'size'> { post: { project: boolean; board: string; pid: number }; }
export const MAX_MB = { image: 20, video: 100, reaction: 8 };
export type Progress = (state: 'uploading' | 'processing', percent: number) => void;

/** what a message says to show a file: an image in Markdown, a video as its link */
export const mediaMarkdown = (m: MediaFile) => (m.type === 'video' ? m.url : `![](${m.url})`);
/** the images and the videos of a drop, a paste or a file picker */
export const mediaFiles = (list: FileList | null | undefined) => [...(list ?? [])].filter((f) => /^(image|video)\//.test(f.type));

/** The media host of NERDZ, /v1/media: the files of the user and their profile picture. */
@Injectable({ providedIn: 'root' })
export class Media {
  private http = inject(HttpClient);
  private auth = inject(Auth);
  private get url() { return this.auth.config.api + '/media'; }

  private send<T>(method: string, path: string, body: Blob | FormData | null, progress?: (percent: number) => void): Promise<T> {
    return firstValueFrom(this.http.request<Envelope<T>>(method, this.url + path, { body, observe: 'events', reportProgress: !!progress }).pipe(
      tap((e) => { if (e.type === HttpEventType.UploadProgress && e.total) progress?.(Math.round((100 * e.loaded) / e.total)); }),
      filter((e) => e.type === HttpEventType.Response), map((e) => e.body!.data)));
  }

  list = async (older?: string) => (await this.send<MediaFile[] | null>('GET', '?n=24' + (older ? '&older=' + older : ''), null)) ?? [];
  remove = (id: string) => this.send('DELETE', '/' + id, null);

  /** resolves when the file can be shown: a video is converted first */
  async upload(file: File, progress: Progress): Promise<MediaFile> {
    this.check(file, file.type.startsWith('video/') ? MAX_MB.video : MAX_MB.image);
    const form = new FormData();
    form.append('file', file);
    const m = await this.send<MediaFile>('POST', '', form, (p) => progress('uploading', p));
    if (m.status !== 'processing') return m;
    progress('processing', 0);
    return this.ready(m.id);
  }
  async ready(id: string): Promise<MediaFile> {
    for (;;) {
      await new Promise((ok) => setTimeout(ok, 2500));
      const m = await this.send<MediaFile>('GET', '/' + id, null);
      if (m.status === 'ready') return m;
      if (m.status === 'failed') throw m.error || 'failed';
    }
  }
  setAvatar(file: File) { this.check(file, MAX_MB.image); return this.send('PUT', '/avatar', file); }
  removeAvatar = () => this.send('DELETE', '/avatar', null);
  addReaction(name: string, file: File) { this.check(file, MAX_MB.reaction); return this.send('PUT', '/reactions/' + name, file); }
  removeReaction = (name: string) => this.send('DELETE', '/reactions/' + name, null);
  private check(f: File, mb: number) { if (f.size > mb * 1048576) throw `${f.name}: max ${mb} MB`; }
}
