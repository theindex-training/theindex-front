import { bootstrapApplication } from '@angular/platform-browser';
import { environment } from '@environments/environment';
import { appConfig } from './app/app.config';
import { AppComponent } from './app/app.component';

bootstrapApplication(AppComponent, appConfig).catch((err) =>
  console.error(err),
);

// The installable app's service worker (public/sw.js): production only, so `ng serve` and the
// E2E journeys (whose API mocks a service worker would bypass) run without one.
if (environment.production && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => undefined);
  });
}
