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
  isActive: boolean;
  createdAt?: string;
  /**
   * Their profile photo's thumbnail, or null (theindex-api gives it on `GET /api/trainers` and
   * `GET /api/trainers/:id`; other answers leave it out).
   */
  photoUrl?: string | null;
}

export interface CreateTrainerPayload {
  name: string;
  nickname?: string | null;
  primaryGymId?: string | null;
  isActive?: boolean;
}

export interface UpdateTrainerPayload {
  name?: string;
  nickname?: string | null;
  primaryGymId?: string | null;
  isActive?: boolean;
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

  deactivate(id: string): Observable<TrainerProfile> {
    return this.http.delete<TrainerProfile>(`${this.baseUrl}/${id}`);
  }

  /** Makes an inactive profile active again. The API's PATCH refuses a body without the name. */
  activate(trainer: TrainerProfile): Observable<TrainerProfile> {
    return this.update(trainer.id, { name: trainer.name, isActive: true });
  }
}
