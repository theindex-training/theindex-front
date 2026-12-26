import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { environment } from '@environments/environment';
import { Observable } from 'rxjs';
import { buildHttpParams } from '../utils/http-params.util';

export interface TrainerProfile {
  id: string;
  name: string;
  nickname: string | null;
  accountId: string | null;
  /** The gym the trainer mainly leads trainings in: the default gym of their pages. */
  primaryGymId?: string | null;
  phone?: string | null;
  /** Social network profiles: a handle or a link, as typed. */
  instagram?: string | null;
  facebook?: string | null;
  tiktok?: string | null;
  /** False once deleted. */
  isActive: boolean;
  createdAt?: string;
  /**
   * Their profile photo's thumbnail, or null (theindex-api gives it on `GET /api/trainers` and
   * `GET /api/trainers/:id`; other answers leave it out).
   */
  photoUrl?: string | null;
}

/** What a trainer still leads (theindex-api `GET /api/trainers/:id/assignments`). */
export interface TrainerAssignments {
  /** Trainings that haven't started, drafts included, soonest first. */
  trainings: {
    id: string;
    /** 'YYYY-MM-DD' */
    date: string;
    startTime: string;
    endTime: string;
    gym: { id: string; name: string };
    weekStart: string;
    /** False for today's trainings: nobody else can take them over any more. */
    editable: boolean;
  }[];
  /** Their places in the gyms' weekly templates. */
  template: {
    id: string;
    /** 1 (Monday) to 7 (Sunday) */
    weekday: number;
    startTime: string;
    endTime: string;
    gym: { id: string; name: string };
  }[];
}

export interface CreateTrainerPayload {
  name: string;
  nickname?: string | null;
  primaryGymId?: string | null;
}

export interface UpdateTrainerPayload {
  name?: string;
  nickname?: string | null;
  primaryGymId?: string | null;
}

@Injectable({
  providedIn: 'root',
})
export class TrainersService {
  private readonly baseUrl = `${environment.apiUrl}/trainers`;

  constructor(private readonly http: HttpClient) {}

  list(active?: boolean): Observable<TrainerProfile[]> {
    const params = buildHttpParams({ active });
    return this.http.get<TrainerProfile[]>(this.baseUrl, { params });
  }

  getById(id: string): Observable<TrainerProfile> {
    return this.http.get<TrainerProfile>(`${this.baseUrl}/${id}`);
  }

  create(payload: CreateTrainerPayload): Observable<TrainerProfile> {
    return this.http.post<TrainerProfile>(this.baseUrl, payload);
  }

  update(
    id: string,
    payload: UpdateTrainerPayload,
  ): Observable<TrainerProfile> {
    return this.http.patch<TrainerProfile>(`${this.baseUrl}/${id}`, payload);
  }

  /**
   * Deletes the trainer (ADMIN): hidden from every list, with everything recorded for them kept, and
   * their account can't sign in. `restore` brings both back.
   */
  delete(id: string): Observable<TrainerProfile> {
    return this.http.delete<TrainerProfile>(`${this.baseUrl}/${id}`);
  }

  restore(id: string): Observable<TrainerProfile> {
    return this.http.post<TrainerProfile>(`${this.baseUrl}/${id}/restore`, {});
  }

  /** What someone else must take over before the trainer can be deleted (ADMIN). */
  assignments(id: string): Observable<TrainerAssignments> {
    return this.http.get<TrainerAssignments>(
      `${this.baseUrl}/${id}/assignments`,
    );
  }
}
