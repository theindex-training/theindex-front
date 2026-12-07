import { WorkoutScheduleLink } from '../../services/workouts.service';

/**
 * What the week list tells a trainer after saving a workout, from the API's `scheduleLink`
 * (theindex-api puts a day's only workout on that day's trainings without one):
 * - `added`: the trainings it went on, counted, with their gyms (each once, in the API's order).
 * - `noTrainings`: no week has trainings that day yet; a week created later takes it.
 * - `otherWorkouts`: the day has another workout too, so the trainer chooses on the Schedule.
 * Null when nothing is worth saying: an edit that didn't move it, or no training changed.
 */
export interface ScheduleLinkNote {
  kind: 'added' | 'noTrainings' | 'otherWorkouts';
  tone: 'success' | 'info' | 'warning';
  /** The workout's day, YYYY-MM-DD. */
  date: string;
  count: number;
  gyms: string[];
}

export function scheduleLinkNote(
  link: WorkoutScheduleLink | null | undefined,
): ScheduleLinkNote | null {
  if (!link) {
    return null;
  }
  const note = (
    kind: ScheduleLinkNote['kind'],
    tone: ScheduleLinkNote['tone'],
  ): ScheduleLinkNote => ({
    kind,
    tone,
    date: link.date,
    count: link.trainings.length,
    gyms: [...new Set(link.trainings.map((training) => training.gym.name))],
  });
  switch (link.status) {
    case 'LINKED':
      return link.trainings.length ? note('added', 'success') : null;
    case 'NO_TRAININGS':
      return note('noTrainings', 'info');
    case 'OTHER_WORKOUTS':
      return note('otherWorkouts', 'warning');
    default:
      return null;
  }
}

/** Reads the note's link from a navigation's `state` (anything else is ignored). */
export function scheduleLinkFromState(
  state: Record<string, unknown> | undefined,
): WorkoutScheduleLink | null {
  const link = state?.['scheduleLink'];
  if (!link || typeof link !== 'object') {
    return null;
  }
  const candidate = link as Partial<WorkoutScheduleLink>;
  return typeof candidate.date === 'string' &&
    typeof candidate.status === 'string' &&
    Array.isArray(candidate.trainings)
    ? (candidate as WorkoutScheduleLink)
    : null;
}
