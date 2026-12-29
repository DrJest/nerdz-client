// The whole client against a real API, with the login of the website: see README.md, "Tests".
//   APP (http://localhost:4200), HOSTS (Chrome's --host-resolver-rules), SPKI (the certificate
//   of the local stack), NO_MEDIA (without a media host), VIDEO (a file to upload), OTHER_TOKEN (of another user, that the first one follows), API (http://127.0.0.1:58081, for the stream of that user), USERNAME, PASSWORD, CLIENT_ID, OUT (screenshots), ONLY (a regular expression: some steps)
import fs from 'node:fs';
import puppeteer from 'puppeteer-core';
const E = process.env, APP = E.APP || 'http://localhost:4200', OUT = E.OUT || 'e2e/out';
fs.mkdirSync(OUT, { recursive: true });
const chrome = [E.CHROME_PATH, '/usr/bin/google-chrome', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find((p) => p && fs.existsSync(p));
const browser = await puppeteer.launch({ executablePath: chrome, args: ['--no-first-run', '--blink-settings=preferredColorScheme=1',
  `--host-resolver-rules=${E.HOSTS || 'MAP *.local.nerdz.eu 127.0.0.1:58443'}`, ...(E.SPKI ? [`--ignore-certificate-errors-spki-list=${E.SPKI}`] : []), ...(E.CI ? ['--no-sandbox'] : [])] });
const page = await browser.newPage();
page.setDefaultTimeout(8000);
await page.setViewport({ width: 1440, height: 900 });
let where = '', failed = 0, expected = null;
const problem = (m) => { failed++; console.log('  FAIL', where, '-', m); };
const mine = () => page.url().startsWith(APP);
page.on('pageerror', (e) => mine() && problem('JS: ' + e.message));
page.on('console', (m) => mine() && m.type() === 'error' && !expected?.test(m.text()) && !/gravatar|favicon/.test(m.location()?.url || '') && problem('console: ' + m.text() + ' ' + (m.location()?.url || '')));
page.on('dialog', (d) => d.accept());
await page.setRequestInterception(true);
page.on('request', (r) => r.url() === APP + '/config.json' ? r.respond({ contentType: 'application/json', body: JSON.stringify({
  clientId: { [APP]: E.CLIENT_ID || '100' }, api: '/api/v1', authorizeUrl: 'https://api.local.nerdz.eu/v1/oauth2/authorize',
  streamUrl: 'wss://api.local.nerdz.eu/v1/stream/me/notifications', siteUrl: 'https://www.local.nerdz.eu' }) }) : r.continue());
// ONLY: the steps to run, after the login: parts can run at the same time
const step = async (name, fn) => { if (E.ONLY && !/login|^logout/.test(name) && !new RegExp(E.ONLY).test(name)) return; where = name; const n = failed; try { await fn(); } catch (e) { problem(e.message.split('\n')[0]); await page.screenshot({ path: `${OUT}/fail-${name.replace(/\W+/g, '_')}.png` }); } if (n === failed) console.log('  ok  ', name); };
const quiet = () => new Promise((ok) => setTimeout(ok, 600));
// Chrome drops the keys and the clicks that come before the page is painted
const painted = () => page.evaluate(() => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(ok, 100)))));
const go = async (p) => { await page.goto(APP + p, { waitUntil: 'networkidle2' }); await painted(); };
const has = (sel, text) => page.waitForFunction((s, t) => [...document.querySelectorAll(s)].some((e) => e.textContent.includes(t)), {}, sel, text);
const click = (sel, text) => page.evaluate((s, t) => { const e = [...document.querySelectorAll(s)].find((x) => !t || x.textContent.includes(t)); if (!e) throw new Error('no ' + s + ' ' + (t || '')); e.click(); }, sel, text);
const type = async (sel, text) => { await page.waitForSelector(sel); await page.type(sel, text); };
const text = 'e2e ' + Date.now(), POST = '#postlist > div[id^=post]:first-child';

await step('a page asks for the login', async () => { await go('/bookmarks'); await has('.login button', 'NERDZ'); });
await step('login with OAuth2 and PKCE', async () => {
  await page.click('.login button');
  await page.waitForSelector('#loginfrm input[name=username], input[name=authorized]');
  const main = 'main #loginfrm';
  await type(main + ' input[name=username]', E.USERNAME || 'tester');
  await type(main + ' input[name=password]', E.PASSWORD || 'tester123');
  await page.click(main + ' input[type=submit]');
  await page.waitForSelector('form input[name=authorized_code]');
  await Promise.all([page.waitForFunction(() => location.pathname === '/bookmarks', { timeout: 15000 }), page.$eval('form input[name=authorized_code]', (i) => i.form.requestSubmit())]);
  await has('#title_left, #title_right', '');
});
await step('home, and the token refreshed when it expired', async () => {
  expected = /401/;
  await page.evaluate(() => { const s = JSON.parse(localStorage['nerdz-session']); s.access = 'expired'; localStorage['nerdz-session'] = JSON.stringify(s); });
  await go('/'); await page.waitForSelector(POST); expected = null;
});
await step('new post', async () => { await type('#stdfrm textarea', text + ' **bold** #e2e <img src=x>'); await page.click('#stdfrm .send'); await has(POST, text); await has(POST + ' strong', 'bold'); });
await step('vote, bookmark, lurk, mute, close and reopen', async () => {
  await click(POST + ' .vote.up'); await has(POST + ' .thumbs-counter', '+1');
  for (const i of [2, 3, 4]) await click(`${POST} .post-actions button:nth-of-type(${i})`);
  await page.waitForSelector(POST + ' .bookmark-btn[aria-pressed=true]');
  await click(POST + ' .subnav a', 'Ch'); await has(POST + ' .post_link', '🔒'); await quiet();
  await go('/bookmarks'); await has(POST, text); await page.waitForSelector(POST + ' .bookmark-btn[aria-pressed=true]');
  await click(POST + ' .subnav a', 'Ria'); await quiet();
});
await step('comment, edit it, delete it', async () => {
  await click(POST + ' .showcomments'); await type(POST + ' .frmcomment textarea', 'first *comment*'); await page.click(POST + ' .frmcomment .send');
  await has(POST + ' .singlecomment em', 'comment'); await has(POST + ' .showcomments', '(1)');
  await click(POST + ' .singlecomment .edit'); await type(POST + ' .nerdz_comments textarea', ' edited'); await click(POST + ' .nerdz_comments .send');
  await has(POST + ' .singlecomment .nerdz_comments', 'edited');
  await click(POST + ' .delcomment'); await page.waitForSelector(POST + ' .yes'); await click(POST + ' .yes');
  await page.waitForFunction((s) => !document.querySelector(s), {}, POST + ' .singlecomment');
});
await step('edit and delete the post', async () => {
  await go('/'); await page.waitForSelector(POST);
  await click(POST + ' .subnav .edit'); await type(POST + ' .nerdz_message textarea', ' changed'); await click(POST + ' .nerdz_message .send'); await has(POST, 'changed');
  await click(POST + ' .subnav .delpost'); await page.waitForSelector(POST + ' .yes'); await click(POST + ' .yes');
  await page.waitForFunction((t) => !document.querySelector('#postlist').textContent.includes(t), {}, text);
});
await step('profile: unfollow and follow', async () => { await go('/u/ada'); await click('.unfollow'); await page.waitForSelector('.follow'); await click('.follow'); await page.waitForSelector('.unfollow'); });
await step('lists of people', async () => { await go('/u/tester?tab=followers'); await has('.follow-list-title', 'ada'); await go('/p/compilers?tab=members'); await has('.follow-list-title', 'other'); });
await step('trends of the moment, and the hashtags of a user', async () => {
  await go('/'); await has('#left_col .title', 'tendenza'); await has('#left_col .trends a', '#css');
  await go('/u/tester'); await has('.hashtags .trends a', '#css'); await page.screenshot({ path: `${OUT}/hashtags.png`, fullPage: true });
  await click('.hashtags .trends a', '#css'); await page.waitForFunction(() => location.search === '?q=%23css'); await page.waitForSelector(POST);
  await go('/p/compilers'); if (await page.$('.hashtags')) throw new Error('hashtags of a project');
});
await step('images of other sites through the proxy', async () => {
  const seen = [], see = (r) => seen.push(r.url()); page.on('request', see);
  expected = /Failed to load resource/; // the local proxy is not there
  await go('/u/tester'); await type('#stdfrm textarea', text + ' ![cat](http://images.example.com/cat.png) [![](https://images.example.com/dog.png)](https://example.com/page)');
  await page.click('#stdfrm .send'); await has(POST, text);
  await page.waitForFunction((s) => [...document.querySelectorAll(s)].filter((i) => /^https:\/\/media\.local\.nerdz\.eu\/camo\/[0-9a-f]{40}\/[0-9a-f]+$/.test(i.src)).length === 2, {}, POST + ' .message-image');
  await page.waitForSelector(POST + ' a[href="https://example.com/page"] img'); await quiet();
  page.off('request', see); expected = null;
  const leaked = seen.filter((u) => new URL(u).hostname.endsWith('example.com')); if (leaked.length) throw new Error('asked to the other site: ' + leaked);
  await click(POST + ' .subnav .delpost'); await page.waitForSelector(POST + ' .yes'); await click(POST + ' .yes');
  await page.waitForFunction((t) => !document.querySelector('#postlist').textContent.includes(t), {}, text);
});
await step('project, single post with its comments', async () => { await go('/p/compilers'); await has('.display-name', 'compilers'); await click(POST + ' .post_link'); await has('.singlecomment', 'first!'); });
await step('a post that does not exist', async () => { expected = /404/; await go('/u/ada/999'); await page.waitForSelector('#center_col [role=alert]'); expected = null; });
await step('search', async () => { await go('/'); await type('#footersearch input', 'css'); await page.keyboard.press('Enter'); await has('#searchterm', 'css'); await has('.matched-comment', 'css'); await go('/search?q=' + encodeURIComponent('#math')); await has('#postlist', 'Analytical'); });
await step('directories', async () => { await go('/users'); await has('.follow-list-title', 'grace'); await type('main input[type=search]', 'lin'); await page.waitForFunction(() => document.querySelectorAll('.follow-list-item').length === 1); await go('/projects'); await has('.follow-list-title', 'compilers'); });
await step('private messages', async () => { await go('/pm'); await click('.conversations a', 'other'); await has('#conversation', 'cool, show me!'); await type('#convfrm textarea', text); await page.click('#convfrm .send'); await has('#conversation .mine', text); });
await step('a notification arrives while the page is open, opened and read', async () => { await go('/');
  const r = await fetch(APP + '/api/v1/users/1/posts/2/comments', { method: 'POST', headers: { Authorization: 'Bearer ' + (E.OTHER_TOKEN || 'othertoken'), 'Content-Type': 'application/json' }, body: JSON.stringify({ message: text, lang: 'en' }) }); if (!r.ok) throw new Error('comment: ' + r.status);
  await page.waitForSelector('.notifybtn .badge'); await page.click('.notifybtn'); await page.waitForSelector('.notification.unread'); await click('.notify-readall'); await page.waitForFunction(() => !document.querySelector('.notification.unread')); await page.waitForFunction(() => !document.querySelector('.notifybtn .badge')); });
await step('the stream of the notifications is connected', async () => { await page.reload({ waitUntil: 'networkidle2' }); const c = await page.createCDPSession(); await c.send('Network.enable'); const got = new Promise((ok) => c.on('Network.webSocketHandshakeResponseReceived', (e) => ok(e.response.status))); page.reload(); const s = await Promise.race([got, new Promise((_, no) => setTimeout(() => no(new Error('no websocket')), 8000))]); if (s !== 101) throw new Error('status ' + s); });
// what another user does while the page is open
const api = async (method, path, body, token = E.OTHER_TOKEN || 'othertoken') => {
  const r = await fetch(APP + '/api/v1' + path, { method, headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) });
  if (!r.ok) throw new Error(`${method} ${path}: ${r.status} ${await r.text()}`);
  return (await r.json().catch(() => ({}))).data;
};
const gone = (sel, t) => page.waitForFunction((s, x) => ![...document.querySelectorAll(s)].some((e) => e.textContent.includes(x)), {}, sel, t);
const other = async (message) => { await api('POST', '/me/posts', { message, lang: 'en' }); return (await api('GET', '/me/posts?n=1'))[0]; };
await step('live: new posts, edited, deleted, with a button further down', async () => {
  await go('/'); await page.waitForSelector(POST); await quiet();
  const a = await other(text + ' live A'); await has(POST, 'live A');
  await api('PUT', '/me/posts/' + a.pid, { message: text + ' live A changed', lang: 'en' }); await has(POST, 'live A changed');
  await page.evaluate(() => scrollTo(0, 400)); const b = await other(text + ' live B'); await page.waitForSelector('.feed-new button', { visible: true });
  if (await page.evaluate((t) => document.querySelector('#postlist').textContent.includes(t), text + ' live B')) throw new Error('shown while reading');
  await page.screenshot({ path: OUT + '/new-posts.png' }); await page.click('.feed-new button'); await has(POST, 'live B'); await page.waitForFunction(() => scrollY < 9 && !document.querySelector('.feed-new'));
  await api('DELETE', '/me/posts/' + b.pid); await gone('#postlist > div', text + ' live B'); await api('DELETE', '/me/posts/' + a.pid); await gone('#postlist > div', text + ' live A');
  await go('/p/compilers'); await page.waitForSelector(POST); await quiet(); const c = await other(text + ' elsewhere'); await quiet(); await quiet();
  if (await page.evaluate(() => document.querySelector('#postlist').textContent.includes('elsewhere'))) throw new Error('a post of another board'); await api('DELETE', '/me/posts/' + c.pid);
});
await step('live: comments, while the user writes one', async () => {
  await go('/u/tester/2'); await page.waitForSelector('.singlecomment'); await type('.frmcomment textarea', 'half a comment'); await quiet();
  const base = '/users/1/posts/2/comments'; await api('POST', base, { message: text + ' one', lang: 'en' }); await has('.singlecomment', text + ' one');
  // joined to the one before, of the same author
  await api('POST', base, { message: text + ' two', lang: 'en' }); await has('.singlecomment', text + ' two');
  const ids = await page.$$eval('.singlecomment', (l) => l.map((c) => Number(c.id.slice(1)))); if (ids.length < 3 || ids.some((x, i) => i && x < ids[i - 1])) throw new Error('order of the comments: ' + ids);
  for (const c of (await api('GET', base + '?n=10')).filter((x) => x.message.includes(text + ' one') || x.message.includes(text + ' two'))) await api('DELETE', `${base}/${c.hcid}`);
  await gone('.singlecomment', text + ' two');
  const now = await page.evaluate(() => [document.querySelector('.frmcomment textarea').value, document.activeElement.name]); if (now.join() !== 'half a comment,message') throw new Error('the comment became ' + now);
});
await step('live: who is online, and on what', async () => {
  const id = (await api('GET', '/me')).info.id, item = (await api('GET', '/me')).info.username; await go('/'); await has('.presence-list .name', item);
  const ws = new WebSocket((E.API || 'http://127.0.0.1:58081').replace('http', 'ws') + '/v1/stream/me/notifications', ['nerdz', 'nerdz.online', 'nerdz.mobile', 'access_token.' + (E.OTHER_TOKEN || 'othertoken')]);
  await page.waitForFunction((n) => [...document.querySelectorAll('.presence-list li.online.mobile')].some((l) => l.textContent.includes(n)), { timeout: 15000 }, item); ws.close();
  await has('.presence-count', ''); await go('/u/' + item); await page.waitForSelector('.presence-line .dot.on'); await page.waitForSelector('.presence-line .on-mobile');
  const me = await api('GET', '/users/1'); if (!me.personal.online || !me.personal.devices.includes('desktop')) throw new Error('the user of the client is not online: ' + id);
});
await step('who voted', async () => {
  await go('/u/tester/2'); await click('#postlist > div > .nerdz_from .thumbs-counter'); await page.waitForFunction(() => document.querySelectorAll('.votes-dialog[open] li').length > 1); await has('.votes-dialog .down', '-1'); await page.screenshot({ path: OUT + '/votes.png' });
  await click('.votes-close'); await page.waitForFunction(() => !document.querySelector('.votes-dialog[open]')); await page.waitForSelector('.singlecomment'); await click('.singlecomment .thumbs-counter'); await has('.votes-dialog[open] p, .votes-dialog[open] li', '');
});
await step('the notification of the votes leads to who voted', async () => {
  await go('/'); await page.click('.notifybtn'); await has('.notification', 'voti'); await page.screenshot({ path: OUT + '/notifications.png' }); await click('.notification', 'voti'); await page.waitForSelector('.votes-dialog[open] li');
  await page.waitForFunction(() => !location.search);
});
await step('reactions in the text, and their names completed', async () => {
  await go('/u/tester'); await type('#stdfrm textarea', text + ' wow :hear'); await page.waitForSelector('.suggest button'); await page.screenshot({ path: OUT + '/complete.png' }); await page.keyboard.press('Enter');
  await page.waitForFunction(() => /wow :heart: $/.test(document.querySelector('#stdfrm textarea').value)); await page.click('#stdfrm .send'); await page.waitForSelector(POST + ' img.reaction-inline[alt=":heart:"]');
  await click(POST + ' .subnav .delpost'); await page.waitForSelector(POST + ' .yes'); await click(POST + ' .yes'); await gone('#postlist', text + ' wow');
});
await step('the directory has its orders', async () => { await go('/users'); await page.waitForSelector('.follow-list-title'); await page.click('.list-tools .tabs button:last-child'); await page.waitForFunction(() => { const l = [...document.querySelectorAll('.follow-list-title')].map((e) => e.textContent); return l.length > 2 && l.join() === [...l].sort().join(); }); await page.waitForSelector('.online-dot'); });
await step('settings are saved', async () => { await go('/settings'); await page.click('#tab-profile'); await page.waitForSelector('#s-telegram'); await page.$eval('#s-telegram', (e) => { e.value = ''; e.dispatchEvent(new Event('input')); }); await type('#s-telegram', 'e2e'); await page.click('#content input[type=submit]'); await has('[role=status]', 'Salvato'); await go('/u/tester'); await has('#right_col', 'e2e'); });
const react = async (where, name) => {
  await page.waitForSelector(where + ' .reaction-add'); await click(where + ' .reaction-add'); await page.waitForSelector(where + ' .reaction-picker:popover-open .reaction-item');
  await type(where + ' .reaction-search', name); await page.waitForFunction((s) => document.querySelectorAll(s).length === 1, {}, where + ' .reaction-item'); await click(where + ' .reaction-choose');
  await page.waitForFunction((s) => !document.querySelector(s), {}, where + ' .reaction-picker:popover-open'); await page.waitForSelector(where + ' .reaction.mine'); await quiet();
};
await step('reactions to a post, a comment and a private message', async () => {
  for (const [path, at] of [['/u/tester/2', 'div[id^=post] > .nerdz_message'], ['/u/tester/2', '.singlecomment'], ['/pm/other', '#conversation > .mine:last-child']]) {
    const fire = at + ' .reaction:has(img[alt=":fire:"])';
    await go(path); await react(at, 'fire'); await go(path); await page.waitForSelector(fire + '.mine');
    await page.hover(fire); await page.waitForFunction((s) => document.querySelector(s).title.includes('tester'), {}, fire);
    await click(fire); await page.waitForFunction((s) => !document.querySelector(s), {}, fire + '.mine'); await quiet();
    await react(at, 'party'); // left there, for the pictures
  }
});
await step('vote a private message', async () => {
  const at = '#conversation > .mine:last-child'; await go('/pm/other'); await click(at + ' .vote.up'); await quiet(); await go('/pm/other'); await has(at + ' .thumbs-counter', '+1'); await click(at + ' .vote.up'); await has(at + ' .thumbs-counter', '0'); await quiet();
});
if (!E.NO_MEDIA) await step('a reaction of the user: upload it, use it, delete it', async () => {
  const at = '#postlist > div:first-child > .nerdz_message', name = 'e2e_' + (Date.now() % 1e6); await go('/u/tester'); await click(at + ' .reaction-add'); await page.waitForSelector(at + ' .reaction-upload');
  await (await page.$(at + ' .reaction-picker input[type=file]')).uploadFile('public/images/default-avatar.png'); await page.waitForSelector(at + ' .reaction-new input');
  await page.$eval(at + ' .reaction-new input', (e, n) => { e.value = n; }, name); await click(at + ' .reaction-new button'); await page.waitForSelector(at + ` .reaction-choose img[alt=":${name}:"]`);
  await page.screenshot({ path: OUT + '/reaction-picker.png' }); await click(at + ' .reaction-choose'); await page.waitForSelector(at + ` .reaction.mine img[alt=":${name}:"]`); await quiet();
  await click(at + ' .reaction-add'); await page.waitForSelector(at + ' .reaction-delete'); await click(at + ' .reaction-delete'); await page.waitForFunction((s) => !document.querySelector(s), {}, at + ` .reaction img[alt=":${name}:"]`);
});
const PAGES = ['/', '/u/tester', '/u/tester/2', '/p/compilers', '/pm/other', '/settings', '/users', '/search?q=css'];
for (const ui of ['metro', 'xp', 'glass']) {
  await step('theme ' + ui, async () => {
    await page.setViewport({ width: 1440, height: 900 }); await go('/settings'); await page.click('#ui-' + ui); await quiet();
    for (const width of [1440, 360]) { await page.setViewport({ width, height: 800 }); for (const p of PAGES) {
      await go(p); if ((await page.evaluate(() => document.documentElement.dataset.ui)) !== ui) throw new Error('theme lost on ' + p);
      const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth); if (over > 0) problem(`${p} ${width}: overflow ${over}px`);
      if (width === 1440 || p === '/' || p === '/u/tester') await page.screenshot({ path: `${OUT}/${ui}-${p.replace(/\W+/g, '_')}-${width}.png` });
    } }
    if (ui !== 'glass') { await page.setViewport({ width: 1440, height: 900 }); await go('/'); await page.click(ui === 'xp' ? '.start-button' : '.usermenu-toggle'); await page.waitForSelector('#logout', { visible: true }); await page.screenshot({ path: `${OUT}/${ui}-menu.png` }); await page.keyboard.press('Escape'); }
    await page.setViewport({ width: 360, height: 800 }); await go('/'); await page.click('.menu-toggle'); await page.waitForFunction(() => document.querySelector('#left_col').getBoundingClientRect().x >= 0);
  });
}
const png = E.IMAGE || 'public/images/default-avatar.png', mp4 = E.VIDEO;
const pick = async (sel, files) => { await page.waitForSelector(sel); const i = await page.evaluateHandle((s) => document.querySelector(s).parentElement.querySelector('input[type=file]'), sel); await i.uploadFile(...files); };
if (!E.NO_MEDIA) await step('media: upload in a post, the tab, the profile picture', async () => {
  await page.setViewport({ width: 1440, height: 900 }); await go('/'); await type('#stdfrm textarea', text + ' media');
  await pick('#stdfrm .media-upload', mp4 ? [png, mp4] : [png]);
  await page.waitForFunction((n) => (document.querySelector('#stdfrm textarea').value.match(/https?:/g) || []).length === n && !document.querySelector('#stdfrm .send').disabled, { timeout: 60000 }, mp4 ? 2 : 1);
  await page.click('#stdfrm .send'); await page.waitForSelector(POST + ' .message-image'); if (mp4) await page.waitForSelector(POST + ' video[poster]');
  await page.screenshot({ path: OUT + '/media-post.png' });
  await go('/u/ada?tab=media'); await has('nz-media-tab', ''); await go('/u/tester?tab=media'); await page.waitForSelector('.media-item img'); const n = (await page.$$('.media-item')).length;
  await page.screenshot({ path: OUT + '/media-tab.png' });
  const src = () => page.$eval('.profile-card .avatar-xl', (i) => i.src), before = await src();
  await pick('.avatar-upload', [png]); await page.waitForFunction((b) => document.querySelector('.profile-card .avatar-xl').src !== b, {}, before);
  await page.click('.avatar-remove'); await page.waitForFunction(() => /avatar\.256/.test(document.querySelector('.profile-card .avatar-xl').src));
  // the post first: with it there, its file would be missing from the page
  await go('/'); await page.waitForSelector(POST); await click(POST + ' .subnav .delpost'); await page.waitForSelector(POST + ' .yes'); await click(POST + ' .yes');
  await page.waitForFunction((t) => !document.querySelector('#postlist').textContent.includes(t), {}, text + ' media');
  await go('/u/tester?tab=media'); await page.waitForSelector('.media-item img');
  await click('.media-delete'); await page.waitForFunction((c) => document.querySelectorAll('.media-item').length === c - 1, {}, n);
});
await step('logout', async () => { await page.setViewport({ width: 1440, height: 900 }); await go('/'); const token = await page.evaluate(() => JSON.parse(localStorage['nerdz-session']).access); await api('GET', '/me', undefined, token);
  await click('#logout'); await has('.login button', 'NERDZ'); await quiet();
  const r = await fetch(APP + '/api/v1/me', { headers: { Authorization: 'Bearer ' + token } }); if (r.status !== 401) throw new Error('the token still works: ' + r.status); });
await browser.close();
console.log(failed ? `${failed} problem(s)` : 'all passed');
process.exit(failed ? 1 : 0);
