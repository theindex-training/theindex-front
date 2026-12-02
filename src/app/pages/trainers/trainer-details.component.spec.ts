import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { PageDriver, driver } from '../../../testing/dom';
import { signInAs } from '../../../testing/jwt';
import { TrainerProfile } from '../../services/trainers.service';
import { TrainerDetailsComponent } from './trainer-details.component';

const TRAINER: TrainerProfile = {
  id: 'tn1',
  name: 'Petar Petrov',
  nickname: null,
  accountId: null,
  isActive: true,
};

describe('TrainerDetailsComponent: photo', () => {
  let http: HttpTestingController;
  let harness: RouterTestingHarness;
  let page: PageDriver;

  beforeEach(async () => {
    localStorage.clear();
    signInAs('ADMIN');
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([
          { path: 'trainers/:id', component: TrainerDetailsComponent },
          { path: '**', children: [] },
        ]),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    harness = await RouterTestingHarness.create();
  });

  afterEach(() => http.verify());

  async function open(trainer: TrainerProfile) {
    await harness.navigateByUrl('/trainers/tn1', TrainerDetailsComponent);
    page = driver(
      () => harness.routeNativeElement!,
      () => harness.fixture.whenStable(),
    );
    http.expectOne('/api/trainers/tn1').flush(trainer);
    await page.settle();
  }

  it("shows the trainer's photo when they have one", async () => {
    const photo = 'https://media.test/profile-photos/p2/s128.webp';
    await open({ ...TRAINER, photoUrl: photo });

    const avatar = page.query('.profile__avatar')!;
    expect(avatar.querySelector('img')?.getAttribute('src')).toBe(photo);
  });

  it('shows their initials without a photo', async () => {
    await open(TRAINER);

    const avatar = page.query('.profile__avatar')!;
    expect(avatar.querySelector('img')).toBeNull();
    expect(avatar.textContent?.trim()).toBe('PP');
  });
});
