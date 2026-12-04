import { TraineeProfile } from '../../../services/trainees.service';
import { SpecialAward } from '../../../services/badges.service';
import {
  awardCandidates,
  awardPayload,
  cleanText,
  specialPayload,
  specialProblems,
} from './badge-admin';

const trainee = (
  id: string,
  name: string,
  over: Partial<TraineeProfile> = {},
): TraineeProfile =>
  ({
    id,
    name,
    nickname: null,
    isActive: true,
    photoUrl: null,
    ...over,
  }) as TraineeProfile;

const awardTo = (id: string): SpecialAward => ({
  id: `award-${id}`,
  trainee: { id, name: id, isActive: true, photoUrl: null },
  awardedAt: '2027-01-10T10:00:00Z',
  awardedBy: null,
  note: null,
  claimedAt: null,
  sharedAt: null,
});

describe('special badges (badge-admin)', () => {
  it('keeps line breaks inside the text and trims it, as the API stores it', () => {
    expect(cleanText('  Strong\r\nfor two \r\n')).toBe('Strong\nfor two');
  });

  it('needs a name of 1–60 characters and a description of 1–1000', () => {
    expect(specialProblems('Power for Two', 'Strong.')).toEqual({
      name: false,
      description: false,
    });
    expect(specialProblems('   ', ' \n ')).toEqual({
      name: true,
      description: true,
    });
    expect(specialProblems('x'.repeat(61), 'd'.repeat(1001))).toEqual({
      name: true,
      description: true,
    });
    expect(specialProblems('x'.repeat(60), ` ${'d'.repeat(1000)} `)).toEqual({
      name: false,
      description: false,
    });
  });

  it('sends the badge trimmed, line breaks kept', () => {
    expect(
      specialPayload('  Power for Two ', ' Strong\r\nfor two ', false),
    ).toEqual({
      name: 'Power for Two',
      description: 'Strong\nfor two',
      isActive: false,
    });
  });

  it('sends an empty note as null', () => {
    expect(awardPayload('t1', '  ')).toEqual({ traineeId: 't1', note: null });
    expect(awardPayload('t1', ' Proud! ')).toEqual({
      traineeId: 't1',
      note: 'Proud!',
    });
  });

  it('offers the active trainees by name, found by name or nickname, marking who has it', () => {
    const people = [
      trainee('t3', 'Vera'),
      trainee('t1', 'Ana', { nickname: 'Ani' }),
      trainee('t2', 'Maria'),
      trainee('t4', 'Boris', { isActive: false }),
    ];

    expect(
      awardCandidates(people, [awardTo('t2')], '').map((c) => [
        c.trainee.id,
        c.has,
      ]),
    ).toEqual([
      ['t1', false],
      ['t2', true],
      ['t3', false],
    ]);
    expect(
      awardCandidates(people, [], ' ANI ').map((c) => c.trainee.id),
    ).toEqual(['t1']);
    expect(awardCandidates(people, [], 'boris')).toEqual([]);
  });
});
