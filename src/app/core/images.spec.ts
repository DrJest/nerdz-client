import { TestBed } from '@angular/core/testing';
import { Api } from './api';
import { Images, foreign } from './images';

describe('Images', () => {
  const setup = (proxied: (u: string) => Promise<{ url: string }>) => {
    TestBed.configureTestingModule({ providers: [{ provide: Api, useValue: { proxied } }] });
    return TestBed.inject(Images);
  };
  it('tells the images of the other sites', () => {
    for (const s of ['https://i.nerdz.eu/a.webp', 'https://www.gravatar.com/avatar/x', '/images/a.png', 'data:image/png,x', 'https://']) expect(foreign(s)).toBeNull();
    expect(foreign('Https://example.com/a.png')).toBe('https://example.com/a.png');
    expect(foreign('//example.com/a.png')).toBe('https://example.com/a.png');
    expect(foreign('https://nerdz.eu.example.com/a.png')).toBe('https://nerdz.eu.example.com/a.png');
    expect(foreign('https://citt%C3%A0.it/a.png')).toBe('https://xn--citt-3na.it/a.png');
  });
  it('asks once for the address of the proxy', async () => {
    const asked: string[] = [];
    const images = setup(async (u) => { asked.push(u); return { url: 'https://media.nerdz.eu/camo/1' }; });
    expect(images.src('http://example.com/a.png')).toBeUndefined();
    await Promise.all([images.load('http://example.com/a.png'), images.load('http://example.com/a.png'), images.load('https://i.nerdz.eu/a.webp')]);
    expect(images.src('http://example.com/a.png')).toBe('https://media.nerdz.eu/camo/1');
    expect(asked).toEqual(['http://example.com/a.png']);
  });
  it('keeps the image when there is no proxy', async () => {
    const images = setup(() => Promise.reject(new Error('503')));
    await images.load('https://example.com/a.png');
    expect(images.src('https://example.com/a.png')).toBe('https://example.com/a.png');
  });
});
