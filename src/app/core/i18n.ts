import { Injectable, signal } from '@angular/core';

const S = {
  login: ['Accedi con NERDZ', 'Log in with NERDZ'],
  loginText: ['Un client alternativo per NERDZ. Accedi sul sito ufficiale: qui la tua password non passa mai.', 'An alternative client for NERDZ. You log in on the official website: your password never comes here.'],
  loginFailed: ['Accesso non riuscito', 'Login failed'], loggingIn: ['Accesso in corso', 'Logging in'],
  noClient: ['Manca il clientId in config.json: registra l’applicazione su NERDZ.', 'clientId is missing in config.json: register the application on NERDZ.'],
  logout: ['Esci', 'Log out'], welcome: ['Benvenuto', 'Welcome'], menu: ['Menu', 'Menu'], search: ['Cerca', 'Search'],
  notifications: ['Notifiche', 'Notifications'], pm: ['Messaggi privati', 'Private messages'], profile: ['Profilo', 'Profile'],
  settings: ['Impostazioni', 'Settings'], home: ['Home', 'Home'], everybody: ['Tutti', 'Everybody'], followed: ['Seguiti', 'Following'],
  language: ['Lingua', 'Language'], users: ['Utenti', 'Users'], projects: ['Progetti', 'Projects'], bookmarks: ['Segnalibri', 'Bookmarks'],
  newest: ['Tendenze recenti', 'Newest trends'], trending: ['Di tendenza', 'Trending'], popular: ['Più popolari', 'Most popular trends'], hashtags: ['Hashtag', 'Hashtags'],
  youFollow: ['Stai seguendo', 'You are following'], message: ['Messaggio', 'Message'], send: ['Nerdz!', 'Nerdz it!'],
  preview: ['Anteprima', 'Preview'], write: ['Scrivi', 'Write'], formatting: ['Formattazione', 'Formatting'], news: ['News', 'News'],
  comments: ['Commenti', 'Comments'], comment: ['Commenta', 'Comment'], older: ['Commenti precedenti', 'Older comments'],
  edit: ['Modifica', 'Edit'], remove: ['Elimina', 'Delete'], cancel: ['Annulla', 'Cancel'], sure: ['Vuoi davvero eliminarlo?', 'Do you really want to delete it?'],
  close: ['Chiudi il post', 'Close the post'], open: ['Riapri il post', 'Reopen the post'], closed: ['Post chiuso', 'Closed post'],
  hideNotify: ['Non notificarmi', 'Mute'], showNotify: ['Notificami', 'Unmute'], bookmark: ['Segnalibro', 'Bookmark'], lurk: ['Lurka', 'Lurk'],
  expand: ['Espandi', 'Expand'], loading: ['Caricamento…', 'Loading…'], more: ['Carica altro', 'Load more'], nothing: ['Niente da mostrare', 'Nothing to show'], retry: ['Riprova', 'Try again'],
  notFound: ['Pagina non trovata', 'Page not found'], follow: ['Segui', 'Follow'], unfollow: ['Smetti di seguire', 'Unfollow'],
  blacklist: ['Blocca', 'Block'], unblacklist: ['Sblocca', 'Unblock'], sendPm: ['Scrivi un messaggio', 'Send a message'],
  followers: ['Follower', 'Followers'], following: ['Seguiti', 'Following'], friends: ['Amici', 'Friends'], members: ['Membri', 'Members'], posts: ['Post', 'Posts'],
  online: ['Online', 'Online'], offline: ['Offline', 'Offline'], about: ['Informazioni', 'About'], biography: ['Biografia', 'Biography'],
  quotes: ['Citazioni', 'Quotes'], interests: ['Interessi', 'Interests'], contacts: ['Contatti', 'Contacts'], description: ['Descrizione', 'Description'], goal: ['Obiettivo', 'Goal'],
  birthday: ['Data di nascita', 'Birthday'], created: ['Creato', 'Created'], owner: ['Proprietario', 'Owner'], website: ['Sito web', 'Website'],
  results: ['Risultati per', 'Results for'], readAll: ['Segna tutte come lette', 'Mark all as read'], noNotifications: ['Ancora nessuna notifica', 'No notifications yet'],
  to: ['A', 'To'], newPm: ['Nuovo messaggio', 'New message'], inbox: ['Conversazioni', 'Conversations'], olderPms: ['Messaggi precedenti', 'Older messages'],
  look: ['Aspetto', 'Look'], account: ['Privacy e lingua', 'Privacy and language'], save: ['Salva', 'Save'], saved: ['Salvato', 'Saved'],
  ui: ['Tema', 'Theme'], theme: ['Variante', 'Variant'], color: ['Colore', 'Accent colour'], scheme: ['Combinazione colori', 'Colour scheme'], appearance: ['Aspetto', 'Appearance'],
  tint: ['Tinta', 'Tint'], fixedBar: ['Barra di navigazione fissa', 'Fixed navigation bar'], compact: ['Modalità compatta', 'Compact mode'], reduceTransparency: ['Riduci trasparenza', 'Reduce transparency'],
  name: ['Nome', 'Name'], surname: ['Cognome', 'Surname'], onePerLine: ['uno per riga', 'one per line'], clientLang: ['Lingua di questo client', 'Language of this client'],
  boardLang: ['Lingua dei tuoi post', 'Language of your posts'], timezone: ['Fuso orario', 'Timezone'], private: ['Profilo nascosto a chi non è registrato', 'Profile hidden from visitors'],
  closedBoard: ['Bacheca chiusa: scrive solo chi è in whitelist', 'Closed board: only the whitelist can write'], viewonline: ['Mostra quando sono online', 'Show when I am online'],
  onSite: ['Username, password, email ed eliminazione dell’account si gestiscono sul sito:', 'Username, password, email and account deletion are managed on the website:'],
  media: ['Media', 'Media'], upload: ['Carica file', 'Upload'], uploading: ['Caricamento', 'Uploading'], processing: ['Conversione del video', 'Processing the video'],
  dropHere: ['Trascina qui immagini e video, oppure', 'Drop images and videos here, or'], mediaLimits: ['Immagini fino a 20 MB, video fino a 100 MB e 60 secondi. I file sono pubblici.', 'Images up to 20 MB, videos up to 100 MB and 60 seconds. The files are public.'],
  inPost: ['Vai al post', 'See the post'], copyLink: ['Copia link', 'Copy link'], copied: ['Copiato', 'Copied'], image: ['Immagine', 'Image'], video: ['Video', 'Video'],
  picture: ['Foto profilo', 'Profile picture'], changePicture: ['Cambia foto', 'Change picture'], removePicture: ['Rimuovi foto', 'Remove picture'],
  react: ['Aggiungi una reazione', 'Add a reaction'], reactionSearch: ['Cerca una reazione', 'Search a reaction'], reactionNone: ['Nessuna reazione con questo nome', 'No reaction with this name'],
  reactionUpload: ['Carica una tua immagine', 'Upload your own image'], reactionName: ['Nome: da 2 a 32 lettere minuscole, cifre o _', 'Name: 2 to 32 lowercase letters, digits or _'],
  reactionDelete: ['Eliminare questa reazione? Sparirà anche dai messaggi in cui è stata usata:', 'Delete this reaction? It leaves the messages it was used in too:'],
  newPosts: ['Nuovi post', 'New posts'], votesWho: ['Chi ha votato', 'Who voted'], votesNone: ['Ancora nessun voto', 'No votes yet'], dismiss: ['Chiudi', 'Close'],
  onDesktop: ['Online dal computer', 'Online on a computer'], onMobile: ['Online dal telefono', 'Online on a phone'],
  byName: ['Nome', 'Name'], byLast: ['Ultima visita', 'Last visit'], byNewest: ['Più recenti', 'Newest'], sort: ['Ordina', 'Sort'], reactions: ['Reazioni', 'Reactions'],
  n_user_votes: ['Il tuo post ha ricevuto {votes} voti', 'Your post got {votes} votes'], n_project_votes: ['Il tuo post in {board} ha ricevuto {votes} voti', 'Your post in {board} got {votes} votes'],
  n_user_votes_comment: ['Il tuo commento ha ricevuto {votes} voti', 'Your comment got {votes} votes'], n_project_votes_comment: ['Il tuo commento in {board} ha ricevuto {votes} voti', 'Your comment in {board} got {votes} votes'],
  n_user_reaction: ['{from} ha reagito al tuo post', '{from} reacted to your post'], n_project_reaction: ['{from} ha reagito al tuo post in {board}', '{from} reacted to your post in {board}'],
  n_user_reaction_comment: ['{from} ha reagito al tuo commento', '{from} reacted to your comment'], n_project_reaction_comment: ['{from} ha reagito al tuo commento in {board}', '{from} reacted to your comment in {board}'],
  n_pm_reaction: ['{from} ha reagito al tuo messaggio', '{from} reacted to your message'],
  n_follower: ['{from} ti segue', '{from} is following you'], n_project_follower: ['{from} segue {board}', '{from} is following {board}'],
  n_user_comment: ['Nuovi commenti su {board} [{pid}]', 'New comments on {board} [{pid}]'], n_project_comment: ['Nuovi commenti su {board} [{pid}]', 'New comments on {board} [{pid}]'],
  n_user_post: ['{from} ha scritto sulla tua bacheca', '{from} posted on your board'], n_project_post: ['Novità in {board} [{pid}]', 'News in {board} [{pid}]'],
  n_project_member: ['Ora sei membro di {board}', 'You are now a member of {board}'], n_project_owner: ['Ora sei il proprietario di {board}', 'You are now the owner of {board}'],
  n_user_mention: ['{from} ti ha menzionato in {board} [{pid}]', '{from} mentioned you in {board} [{pid}]'], n_project_mention: ['{from} ti ha menzionato in {board} [{pid}]', '{from} mentioned you in {board} [{pid}]'],
} as const satisfies Record<string, readonly [string, string]>;
export type Key = keyof typeof S;
const KEY = 'nerdz-lang';

@Injectable({ providedIn: 'root' })
export class I18n {
  readonly lang = signal<'it' | 'en'>((localStorage.getItem(KEY) ?? navigator.language).startsWith('it') ? 'it' : 'en');
  /** in a template it follows the language: it reads the signal */
  readonly t = (key: Key | string): string => (S as Record<string, readonly [string, string]>)[key]?.[this.lang() === 'it' ? 0 : 1] ?? key;
  constructor() { document.documentElement.lang = this.lang(); }
  use(l: 'it' | 'en') { localStorage.setItem(KEY, l); document.documentElement.lang = l; this.lang.set(l); }
  date(ts: number) {
    const d = new Date(ts * 1000), today = d.toDateString() === new Date().toDateString();
    return new Intl.DateTimeFormat(this.lang(), today ? { timeStyle: 'short' } : { dateStyle: 'short', timeStyle: 'short' }).format(d);
  }
  day = (iso: string) => new Intl.DateTimeFormat(this.lang(), { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(iso));
}
