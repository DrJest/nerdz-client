import { internalPath, markdown } from './markdown';

describe('markdown', () => {
  it('renders the tags of NERDZ', () => {
    expect(markdown('ciao [user]ada[/user] in [project]c++ & co[/project]')).toContain('<a href="/u/ada">ada</a> in <a href="/p/c%2B%2B%20%26%20co">c++ &amp; co</a>');
    expect(markdown('[wat]')).toContain('ಠ_ಠ');
    expect(markdown('[m]a<b[/m]')).toContain('<code class="math">a&lt;b</code>');
  });
  it('links the hashtags, not numbers, words, code nor addresses', () => {
    expect(markdown('#css #1 a#b `#no`').match(/<a /g)).toHaveLength(1);
    expect(markdown('https://x.org/a#frag')).not.toContain('/search');
  });
  it('escapes the HTML that is not allowed', () => {
    const h = markdown('<big>x</big> <img src=x onerror=alert(1)> <big onclick="a()">y</big>\n\n<script>alert(1)</script>');
    expect(h).toContain('<big>x</big>');
    expect(h).not.toMatch(/<img|<script|<big o/);
  });
  it('escapes the language of the code', () => expect(markdown('```"><img>\nx\n```')).not.toContain('<img'));
  it('nests spoilers and Markdown in them', () => {
    const h = markdown('prima\n[spoiler=che **cosa**]\nuna *falena*\n[spoiler]\ndentro\n[/spoiler]\n[/spoiler]\ndopo');
    expect(h.match(/<details/g)).toHaveLength(2);
    expect(h).toContain('<summary>che <strong>cosa</strong></summary>');
    expect(h).toContain('<em>falena</em>');
  });
  it('renders the quoted comments', () => expect(markdown('\n[commentquote=[user]bob[/user] <small>[→ c34](/bob.12#c34)</small>]\nciao\n[/commentquote]\nsì')).toMatch(/<blockquote class="quote"><b><a href="\/u\/bob">bob<\/a>.*ciao/s));
  it('plays the videos alone on their line', () => {
    const h = markdown('guarda\nhttps://i.nerdz.eu/aB3xK9q.webm\nhttps://example.com/v.mp4\nfine');
    expect(h).toContain('src="https://i.nerdz.eu/aB3xK9q.webm" poster="https://i.nerdz.eu/aB3xK9q.poster.webp"');
    expect(h.match(/<video/g)).toHaveLength(2);
    expect(markdown('https://youtu.be/dQw4w9WgXcQ?t=1')).toContain('class="yt_frame"');
    expect(markdown('vedi https://example.com/v.mp4 ora')).not.toContain('<video');
    expect(markdown('https://example.com/a"onplay="x.mp4')).not.toContain('<video');
  });
  it('shows the reactions named in the text', () => {
    const images = new Map([['heart', 'https://i.nerdz.eu/a.webp'], ['30', 'https://i.nerdz.eu/b.webp']]);
    expect(markdown('ciao :heart:, **:heart:**', images).match(/<img class="reaction-inline" src="https:\/\/i.nerdz.eu\/a.webp" alt=":heart:"/g)).toHaveLength(2);
    for (const s of ['alle 10:30:45', 'a:heart:', 'xa:heart:', ':heart:s', '`:heart:`', ':nobody:']) expect(markdown(s, images)).not.toContain('<img');
    expect(markdown(':heart:')).toContain(':heart:');
  });
  it('a mention or a hashtag in a link is only its text', () => {
    const h = markdown('[ask [user]admin[/user] in [project]NERDZilla[/project] #css](https://example.com/) [user]bob[/user]');
    expect(h).toContain('<a href="https://example.com/">ask admin in NERDZilla #css</a>');
    expect(h.match(/<a /g)).toHaveLength(2);
  });
  it('links the addresses with accents, or written Https://', () => {
    for (const s of ['https://it.wikipedia.org/wiki/Perché', '[x](https://it.wikipedia.org/wiki/Perché)']) expect(markdown('vedi ' + s + ' ok')).toContain('href="https://it.wikipedia.org/wiki/Perch%C3%A9"');
    expect(markdown('Https://example.com/a')).toContain('<a href="Https://example.com/a"');
    expect(markdown('[![](https://example.com/a.png)](https://example.com/page)')).toMatch(/<a href="https:\/\/example.com\/page"><img [^>]+><\/a>/);
  });
  it('loads the images from where it is told, when it is known', () => {
    expect(markdown('![a](https://example.com/a.png)', undefined, () => 'https://media.nerdz.eu/camo/1')).toContain('src="https://media.nerdz.eu/camo/1"');
    expect(markdown('![a](https://example.com/a.png)', undefined, () => undefined)).not.toContain('src=');
  });
  it('leaves an unclosed tag as text', () => expect(markdown('[spoiler]\nx')).toContain('[spoiler]'));
});

describe('internalPath', () => {
  const site = 'https://www.nerdz.eu';
  it('keeps the links to NERDZ in the client', () => {
    expect(internalPath('/bob.12#c34', site)).toBe('/u/bob/12');
    expect(internalPath('https://www.nerdz.eu/compilers:3', site)).toBe('/p/compilers/3');
    expect(internalPath('/search?q=%23css', site)).toBe('/search?q=%23css');
  });
  it('leaves the others', () => {
    expect(internalPath('https://example.com/a.1', site)).toBeNull();
    expect(internalPath('https://www.nerdz.eu/faq.php', site)).toBeNull();
    expect(internalPath('javascript:alert(1)', site)).toBeNull();
  });
});
