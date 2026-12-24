import { Routes } from '@angular/router';
import { loggedIn } from './core/auth';
import { Board, Bookmarks, Callback, Directory, Home, Login, NotFound, Pms, Search } from './pages/pages';
import { Settings } from './pages/settings';

export const routes: Routes = [
  { path: 'login', component: Login, title: 'NERDZ' },
  { path: 'callback', component: Callback, title: 'NERDZ' },
  { path: '', canActivateChild: [loggedIn], children: [
    { path: '', pathMatch: 'full', component: Home, title: 'NERDZ' },
    { path: 'u/:name', component: Board, data: { type: 'user' } }, { path: 'u/:name/:pid', component: Board, data: { type: 'user' } },
    { path: 'p/:name', component: Board, data: { type: 'project' } }, { path: 'p/:name/:pid', component: Board, data: { type: 'project' } },
    { path: 'search', component: Search }, { path: 'bookmarks', component: Bookmarks },
    { path: 'users', component: Directory, data: { kind: 'users' } }, { path: 'projects', component: Directory, data: { kind: 'projects' } },
    { path: 'pm', component: Pms }, { path: 'pm/:other', component: Pms }, { path: 'settings', component: Settings },
    { path: '**', component: NotFound },
  ] },
];
