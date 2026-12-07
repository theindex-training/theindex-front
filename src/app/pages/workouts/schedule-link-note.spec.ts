import { WorkoutScheduleLink } from '../../services/workouts.service';
import { scheduleLinkFromState, scheduleLinkNote } from './schedule-link-note';

const training = (id: string, gym: string) => ({
  id,
  gym: { id: `g-${gym}`, name: gym },
  startTime: '07:10:00',
  endTime: '08:10:00',
});
const link = (
  status: WorkoutScheduleLink['status'],
  trainings: WorkoutScheduleLink['trainings'] = [],
): WorkoutScheduleLink => ({ date: '2026-11-12', status, trainings });

describe('scheduleLinkNote', () => {
  it('counts the trainings a workout went on and names each gym once, in order', () => {
    expect(
      scheduleLinkNote(
        link('LINKED', [
          training('s1', 'Center'),
          training('s2', 'Center'),
          training('s3', 'North'),
        ]),
      ),
    ).toEqual({
      kind: 'added',
      tone: 'success',
      date: '2026-11-12',
      count: 3,
      gyms: ['Center', 'North'],
    });
  });

  it('says when no week has trainings that day, and when the day has another workout', () => {
    expect(scheduleLinkNote(link('NO_TRAININGS'))).toMatchObject({
      kind: 'noTrainings',
      tone: 'info',
      date: '2026-11-12',
    });
    expect(scheduleLinkNote(link('OTHER_WORKOUTS'))).toMatchObject({
      kind: 'otherWorkouts',
      tone: 'warning',
      date: '2026-11-12',
    });
  });

  it('says nothing for an edit that did not move it, or when no training changed', () => {
    expect(scheduleLinkNote(null)).toBeNull();
    expect(scheduleLinkNote(undefined)).toBeNull();
    expect(scheduleLinkNote(link('LINKED'))).toBeNull();
  });
});

describe('scheduleLinkFromState', () => {
  it('reads the link the workout form passed, and ignores anything else', () => {
    const passed = link('LINKED', [training('s1', 'Center')]);
    expect(scheduleLinkFromState({ scheduleLink: passed })).toBe(passed);
    expect(scheduleLinkFromState(undefined)).toBeNull();
    expect(scheduleLinkFromState({ scheduleLink: null })).toBeNull();
    expect(scheduleLinkFromState({ navigationId: 3 })).toBeNull();
    expect(
      scheduleLinkFromState({ scheduleLink: { date: '2026-11-12' } }),
    ).toBeNull();
  });
});
