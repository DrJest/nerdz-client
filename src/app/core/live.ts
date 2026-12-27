import { BoardType, Comment, Post } from './models';

/** What the stream of the API says of the messages (nerdz.feed): never their text. */
export interface FeedEvent {
  what: 'post' | 'post_edit' | 'post_delete' | 'comment' | 'comment_delete';
  kind: BoardType; hpid: number; hcid?: number; board: number;
}

export const postKey = (p: { type: BoardType; hpid: number }) => p.type + p.hpid;

/** The posts of page, the first one of a list, that are not shown and are newer than one that is:
    the ones after them were not loaded yet. All of them, when nothing of the page is shown. */
export function newPosts(page: Post[], shown: Post[]): Post[] {
  const known = new Set(shown.map(postKey)), last = page.findLastIndex((p) => known.has(postKey(p)));
  return page.filter((p, i) => !known.has(postKey(p)) && (last < 0 || i < last));
}

/** shown, with the new posts of page in their place */
export function withNew(page: Post[], shown: Post[]): Post[] {
  const fresh = newPosts(page, shown);
  if (!fresh.length) return shown;
  if (fresh.length === page.length) return page; // others may be missing in between: the list starts again
  const list = [...shown];
  let next = -1;
  for (const p of [...page].reverse()) {
    const at = list.findIndex((x) => postKey(x) === postKey(p));
    if (at >= 0) next = at;
    else if (next >= 0) list.splice(next, 0, p);
  }
  return list;
}

/** the posts shown among the ones of page, its first page, that are not in it: they were deleted */
export function missingPosts(page: Post[], shown: Post[]): Post[] {
  const there = new Set(page.map(postKey)), first = shown.findIndex((p) => there.has(postKey(p))), last = shown.findLastIndex((p) => there.has(postKey(p)));
  return shown.filter((p, i) => i > first && i < last && !there.has(postKey(p)));
}

/** The comments shown after asking for the last ones (last, oldest first, at most size). busy: the
    user is changing or deleting it. older: whether there are others before, when last tells it. */
export function mergeComments(last: Comment[], shown: Comment[], size: number, busy: (c: Comment) => boolean = () => false): { comments: Comment[]; older?: boolean } {
  if (last.length < size) return { comments: keep(last, shown, busy), older: false };
  const ids = new Set(shown.map((c) => c.hcid));
  // nothing in common: some may be missing in between
  if (!last.some((c) => ids.has(c.hcid))) return { comments: last, older: true };
  return { comments: [...shown.filter((c) => c.hcid < last[0].hcid), ...keep(last, shown, busy)] };
}
const keep = (last: Comment[], shown: Comment[], busy: (c: Comment) => boolean) => last.map((c) => { const old = shown.find((x) => x.hcid === c.hcid); return old && busy(old) ? old : c; });
