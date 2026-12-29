import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Api } from '../core/api';
import { I18n } from '../core/i18n';
import { TrendsView } from './pages';

describe('TrendsView', () => {
  const text = async (trends: object) => {
    TestBed.configureTestingModule({ providers: [provideRouter([]), { provide: Api, useValue: { trends: async () => trends } }, { provide: I18n, useValue: { t: (k: string) => k } }] });
    const f = TestBed.createComponent(TrendsView);
    await f.whenStable();
    return [...(f.nativeElement as HTMLElement).querySelectorAll('.title, li')].map((e) => e.textContent!.trim());
  };
  const popular = [{ tag: '#old' }], newest = [{ tag: '#new' }];
  it('shows the trends of the moment', async () => expect(await text({ trending: [{ tag: '#now' }], popular, newest })).toEqual(['trending', '#now', 'newest', '#new']));
  it('shows no title when there are none', async () => expect(await text({ trending: [], popular, newest })).toEqual(['newest', '#new']));
  it('shows the most used ones with an API that has not the others', async () => expect(await text({ popular, newest })).toEqual(['popular', '#old', 'newest', '#new']));
});
