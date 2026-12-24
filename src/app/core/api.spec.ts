import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Api } from './api';
import { Auth } from './auth';

describe('conversations', () => {
  const answer = (status: number) => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(), { provide: Auth, useValue: { config: { api: '/api/v1' } } }] });
    const list = TestBed.inject(Api).conversations();
    TestBed.inject(HttpTestingController).expectOne('/api/v1/me/pms').flush({ data: null }, { status, statusText: 'x' });
    return list;
  };
  it('is empty for who has none, that the API answers with 400', async () => { expect(await answer(400)).toEqual([]); });
  it('fails for the other errors', async () => { await expect(answer(500)).rejects.toMatchObject({ status: 500 }); });
});
