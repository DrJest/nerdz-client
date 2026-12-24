import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { ApplicationConfig, inject, provideAppInitializer, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideRouter, withComponentInputBinding, withInMemoryScrolling } from '@angular/router';
import { routes } from './app.routes';
import { Auth, authInterceptor } from './core/auth';

export const appConfig: ApplicationConfig = { providers: [
  provideBrowserGlobalErrorListeners(),
  provideHttpClient(withInterceptors([authInterceptor])),
  provideAppInitializer(() => inject(Auth).init()),
  provideRouter(routes, withComponentInputBinding(), withInMemoryScrolling({ scrollPositionRestoration: 'enabled' })),
] };
