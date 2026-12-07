import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { environment } from '@environments/environment';
import { Observable } from 'rxjs';
import { AppPlatform } from '../install/install-platform';

/** The installed app's reports (theindex-api `POST /api/app-usage`, the token's own account). */
@Injectable({ providedIn: 'root' })
export class AppUsageService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiUrl}/app-usage`;

  /** The app runs installed (from the home screen) on this platform. */
  report(platform: AppPlatform): Observable<void> {
    return this.http.post<void>(this.baseUrl, { platform });
  }
}
