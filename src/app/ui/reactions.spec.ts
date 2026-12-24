import { Reaction, ReactionImage } from '../core/models';
import { reactionName, toggled } from './reactions';

const image = (name: string): ReactionImage => ({ name, url: name, still: name, width: 96, height: 96, from: null });
const reaction = (name: string, count: number, reacted: boolean): Reaction => ({ ...image(name), count, reacted });

describe('reactions', () => {
  it('adds and removes the one of the user', () => {
    const list = [reaction('fire', 2, false), reaction('joy', 1, true)];
    expect(toggled(list, image('fire'), true).map((r) => [r.name, r.count, r.reacted])).toEqual([['fire', 3, true], ['joy', 1, true]]);
    expect(toggled(list, image('joy'), false).map((r) => r.name)).toEqual(['fire']);
    expect(toggled(list, image('heart'), true).at(-1)).toMatchObject({ name: 'heart', count: 1, reacted: true });
    expect(toggled(list, image('joy'), true)).toBe(list);
  });
  it('proposes a valid name', () => {
    expect(reactionName('Gatto Felice (2).GIF')).toBe('gatto_felice_2');
    expect(reactionName('')).toBe('');
  });
});
