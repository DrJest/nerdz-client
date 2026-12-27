import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Api } from './api';
import { Auth } from './auth';
import { Post } from './models';

describe('conversations', () => {
  const answer = (status: number) => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(), { provide: Auth, useValue: { config: { api: '/api/v1' } } }] });
    const list = TestBed.inject(Api).conversations();
    TestBed.inject(HttpTestingController).expectOne('/api/v1/me/pms').flush({ data: null }, { status, statusText: 'x' });
    return list;
  };
  it('is empty for who has none, that the API answers with 400', async () => { expect(await answer(400)).toEqual([]); });
  it('gives the comments oldest first, whatever the order of the API', async () => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(), { provide: Auth, useValue: { config: { api: '/api/v1' } } }] });
    const list = TestBed.inject(Api).comments({ type: 'user', pid: 2, to: { type: 'user', id: 1 } } as Post);
    TestBed.inject(HttpTestingController).expectOne('/api/v1/users/1/posts/2/comments?n=10').flush({ data: [{ hcid: 3 }, { hcid: 1 }, { hcid: 2 }] });
    expect((await list).map((c) => c.hcid)).toEqual([1, 2, 3]);
  });
  it('fails for the other errors', async () => { await expect(answer(500)).rejects.toMatchObject({ status: 500 }); });
});
