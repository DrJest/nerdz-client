import { mergeComments, missingPosts, newPosts, withNew } from './live';
import { Comment, Post } from './models';

const posts = (...ids: number[]) => ids.map((hpid) => ({ hpid, type: 'user' }) as Post);
const comments = (...ids: number[]) => ids.map((hcid) => ({ hcid }) as Comment);
const ids = (l: { hpid?: number; hcid?: number }[]) => l.map((x) => x.hpid ?? x.hcid);

describe('new posts', () => {
  it('are the ones before a post that is shown', () => {
    expect(ids(newPosts(posts(9, 8, 7, 6), posts(8, 7)))).toEqual([9]); // 6 was not loaded yet
    expect(ids(withNew(posts(9, 8, 7, 6), posts(8, 7)))).toEqual([9, 8, 7]);
  });
  it('take their place, in the middle too', () => expect(ids(withNew(posts(9, 8, 7, 6), posts(8, 6, 5)))).toEqual([9, 8, 7, 6, 5]));
  it('tell a post of a user from one of a project with the same id', () => {
    const project = [{ hpid: 8, type: 'project' } as Post];
    expect(ids(newPosts([...project, ...posts(8)], posts(8)))).toEqual([8]);
  });
  it('replace the list when they have nothing in common with it', () => expect(ids(withNew(posts(9, 8), posts(3, 2)))).toEqual([9, 8]));
  it('are none on the same page', () => { const shown = posts(3, 2, 1); expect(withNew(posts(3, 2), shown)).toBe(shown); });
});
it('a post missing among the ones of the page was deleted', () => {
  expect(ids(missingPosts(posts(9, 7, 6), posts(9, 8, 7, 6, 5)))).toEqual([8]);
  expect(missingPosts(posts(9, 8), posts(3, 2))).toEqual([]);
});

describe('comments', () => {
  it('are added after the ones shown', () => expect(ids(mergeComments(comments(3, 4), comments(1, 2, 3), 2).comments)).toEqual([1, 2, 3, 4]));
  it('leave when they were deleted', () => {
    expect(ids(mergeComments(comments(2, 4), comments(1, 2, 3, 4), 2).comments)).toEqual([1, 2, 4]);
    expect(mergeComments([], comments(1), 2)).toEqual({ comments: [], older: false });
  });
  it('start again when some may be missing', () => expect(mergeComments(comments(8, 9), comments(1, 2), 2)).toEqual({ comments: comments(8, 9), older: true }));
  it('are not replaced while the user edits them', () => {
    const old = { hcid: 1, message: 'old' } as Comment, now = { hcid: 1, message: 'now' } as Comment;
    expect(mergeComments([now], [old], 10, () => true).comments[0].message).toBe('old');
    expect(mergeComments([now], [old], 10).comments[0].message).toBe('now');
  });
});
