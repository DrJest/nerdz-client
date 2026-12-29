import { Marked, Tokens } from 'marked';

// The messages are Markdown with a few tags of NERDZ, as class/markdown of nerdz.eu reads them.
// The result still goes through Angular's sanitizer ([innerHTML]): this only decides the look.
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const unesc = (s: string) => s.replace(/&(amp|lt|gt|quot|#0?39);/g, (_m, e) => (({ amp: '&', lt: '<', gt: '>', quot: '"' }) as Record<string, string>)[e] ?? "'");
/** the only HTML a message can hold, without attributes: any other is text */
const html = (s: string) => esc(s).replace(/&lt;(\/?(?:small|big|u|b|i|del))&gt;/g, '<$1>');

type Lexing = { lexer: { state: { inLink: boolean } } };
const inline = (name: string, re: RegExp, hint: string, render: (m: string[], inLink: boolean) => string) => ({
  name, level: 'inline' as const,
  start: (src: string) => { const i = src.indexOf(hint); return i < 0 ? undefined : i; },
  tokenizer(this: Lexing, src: string) { const m = re.exec(src); return m ? { type: name, raw: m[0], m: [...m], inLink: this.lexer.state.inLink } : undefined; },
  renderer: (t: Tokens.Generic) => render(t['m'], t['inLink']),
});
/** [tag] or [tag=label] … [/tag] on lines of their own, nested */
const block = (tag: string, open: (label: string) => string, close: string) => ({
  name: tag, level: 'block' as const,
  start: (src: string) => { const m = new RegExp(`\\[${tag}[=\\]]`, 'i').exec(src); return m ? m.index : undefined; },
  tokenizer(this: { lexer: { blockTokens(s: string): unknown[]; inlineTokens(s: string): unknown[] } }, src: string) {
    const head = new RegExp(`^\\[${tag}(?:=(.*?))?\\][ \\t]*(?=\\n|[^\\]]*\\[/${tag}\\])`, 'i').exec(src);
    if (!head) return undefined;
    const re = new RegExp(`\\[(/?)${tag}(?:=.*?)?\\]`, 'gi');
    let depth = 0, m: RegExpExecArray | null;
    while ((m = re.exec(src))) {
      depth += m[1] ? -1 : 1;
      if (!depth) {
        return { type: tag, raw: src.slice(0, re.lastIndex), label: this.lexer.inlineTokens(head[1] ?? ''), tokens: this.lexer.blockTokens(src.slice(head[0].length, m.index).trim()) };
      }
    }
    return undefined;
  },
  renderer(this: { parser: { parse(t: unknown): string; parseInline(t: unknown): string } }, t: Tokens.Generic) {
    return open(this.parser.parseInline(t['label'])) + this.parser.parse(t.tokens) + close;
  },
});
/** in the text of a link it is only the name: a link can not hold another */
const link = (kind: 'u' | 'p') => (m: string[], inLink: boolean) => inLink ? esc(unesc(m[1])) : `<a href="/${kind}/${encodeURIComponent(unesc(m[1]))}">${esc(unesc(m[1]))}</a>`;

/** the player of a link to YouTube or Vimeo, from its id (Embeds.class.php of nerdz.eu) */
export function embed(url: string): { site: string; src: string } | null {
  let m = /^https?:\/\/(?:(?:www|m)\.)?(?:youtube\.com\/(?:watch\?(?:.*&)?v=|shorts\/|embed\/|live\/)|youtu\.be\/)([a-z0-9_-]{6,20})(?:[?&#].*)?$/i.exec(url);
  if (m) return { site: 'YouTube', src: `https://www.youtube-nocookie.com/embed/${m[1]}?autoplay=1` };
  m = /^https?:\/\/(?:www\.|player\.)?vimeo\.com\/(?:video\/)?(\d+)(?:[/?#].*)?$/i.exec(url);
  return m && { site: 'Vimeo', src: `https://player.vimeo.com/video/${m[1]}?autoplay=1` };
}
/** a link alone on its line to a video becomes its player: nothing is loaded until it is played */
function video(url: string): string | null {
  const own = /^(https:\/\/i\.(?:[a-z0-9-]+\.)*nerdz\.eu\/[0-9A-Za-z]{7})\.webm$/.exec(url);
  if (own || /^https:\/\/[a-z0-9.-]+(?::\d+)?\/[^\s"'<>\\?#]+\.(?:mp4|m4v|webm|mov)(?:[?#][^\s"'<>\\]*)?$/i.test(url)) {
    return `<video class="message-video" src="${esc(url)}"${own ? ` poster="${own[1]}.poster.webp"` : ''} controls playsinline preload="none"></video>`;
  }
  const e = embed(url);
  return e && `<a class="yt_frame" href="${esc(url)}">▶ ${e.site}</a>`;
}

let imageSrc: (src: string) => string | undefined = (s) => s;
const marked = new Marked({
  gfm: true, breaks: true,
  extensions: undefined,
  renderer: {
    html: ({ text }) => html(text),
    blockquote({ tokens }) { return `<blockquote class="quote">${this.parser.parse(tokens)}</blockquote>`; },
    code: ({ text, lang }) => `<div class="nerdz-code-wrapper"><div class="nerdz-code-title">${esc(lang || 'code')}</div><pre class="prettyprint"><code>${esc(text)}</code></pre></div>`,
    codespan: ({ text }) => `<span class="nerdz-code-wrapper"><code>${esc(text)}</code></span>`,
    image: ({ href, text }) => { const src = imageSrc(href); return `<img class="message-image"${src === undefined ? '' : ` src="${esc(src)}"`} alt="${esc(text)}" loading="lazy">`; },
  },
});
marked.use({ extensions: [
  {
    name: 'video', level: 'block',
    start: (src: string) => { const m = /(?:^|\n)(?=https?:\/\/\S+[ \t]*(?:\n|$))/.exec(src); return m ? m.index + m[0].length : undefined; },
    tokenizer: (src: string) => {
      const m = /^(https?:\/\/\S+)[ \t]*(?:\n+|$)/.exec(src), h = m && video(m[1]);
      return h ? { type: 'video', raw: m[0], html: h } : undefined;
    },
    renderer: (t: Tokens.Generic) => t['html'],
  },
  block('spoiler', (l) => `<details class="spoiler"><summary>${l || 'Spoiler'}</summary>`, '</details>'),
  block('commentquote', (l) => `<blockquote class="quote"><b>${l}</b>`, '</blockquote>'),
  inline('usertag', /^\[user\]([^\n[]+?)\[\/user\]/i, '[user]', link('u')),
  inline('projecttag', /^\[project\]([^\n[]+?)\[\/project\]/i, '[project]', link('p')),
  inline('math', /^\[(m|math)\]([\s\S]+?)\[\/\1\]/i, '[m', (m) => `<code class="math">${esc(m[2])}</code>`),
  inline('wat', /^\[wat\]/i, '[wat]', () => 'ಠ_ಠ'),
  {
    name: 'hashtag', level: 'inline',
    start: (src: string) => { const m = /(?<![\p{L}\p{N}_&/])#(?!\d+(?![\p{L}\p{N}_]))[\p{L}\p{N}_]/u.exec(src); return m ? m.index : undefined; },
    tokenizer(this: Lexing, src: string) { const m = /^#(?!\d+(?![\p{L}\p{N}_]))[\p{L}\p{N}_]{1,44}/u.exec(src); return m ? { type: 'hashtag', raw: m[0], inLink: this.lexer.state.inLink } : undefined; },
    renderer: (t: Tokens.Generic) => t['inLink'] ? esc(t.raw) : `<a href="/search?q=${encodeURIComponent(t.raw)}">${esc(t.raw)}</a>`,
  },
] });

marked.use({ extensions: [{
  // :name:, the image of a reaction, not in a word or in a time (10:30:45). An unknown name is text.
  name: 'reaction', level: 'inline',
  start: (src: string) => { const m = /(?<![\p{L}\p{N}_]):[a-z0-9_]{2,32}:/u.exec(src); return m ? m.index : undefined; },
  tokenizer: (src: string, before: Tokens.Generic[]) => {
    const m = /^:([a-z0-9_]{2,32}):(?![\p{L}\p{N}_])/u.exec(src), image = m && images?.get(m[1]);
    return image && !/[\p{L}\p{N}_]$/u.test(before.at(-1)?.raw ?? '') ? { type: 'reaction', raw: m[0], image } : undefined;
  },
  renderer: (t: Tokens.Generic) => `<img class="reaction-inline" src="${esc(t['image'])}" alt="${t.raw}" title="${t.raw}" loading="lazy">`,
}] });
/** the images of the reactions, by their name: of the message being read */
let images: ReadonlyMap<string, string> | undefined;

/** whether a message may have reactions in its text */
export const hasReactions = (source: string) => /:[a-z0-9_]{2,32}:/.test(source);
/** image: where to load an image from, undefined when it is not known yet */
export function markdown(source: string, reactions?: ReadonlyMap<string, string>, image: (src: string) => string | undefined = (s) => s): string {
  images = reactions; imageSrc = image;
  try { return marked.parse(source, { async: false }); } finally { images = undefined; }
}

/** The page of this client for an address of the website (/name.12, /project:3#c4), or null */
export function internalPath(href: string, site: string): string | null {
  let url: URL;
  try { url = new URL(href, location.origin); } catch { return null; }
  if (url.origin !== location.origin && url.origin !== new URL(site).origin) return null;
  const m = /^\/([^/]+?)([.:])(\d*)$/.exec(url.pathname);
  if (m) return `/${m[2] === '.' ? 'u' : 'p'}/${m[1]}${m[3] ? '/' + m[3] : ''}`;
  return url.origin === location.origin ? url.pathname + url.search : null;
}
