import { Component, OnInit, ChangeDetectionStrategy } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { environment } from '@environments/environment';
import { HolidayLayerComponent } from './holidays/holiday-layer.component';
import { InstallGuideComponent } from './install/install-guide.component';
import { InstallService } from './install/install.service';
import { ApiService } from './services/api.service';
import { ThemeService } from './services/theme.service';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, HolidayLayerComponent, InstallGuideComponent],
  templateUrl: './app.component.html',
  styleUrl: './app.component.scss',
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: true,
})
export class AppComponent implements OnInit {
  // ThemeService is injected here so it tracks OS theme changes on every route, including login.
  // InstallService too: the browser's install offer (`beforeinstallprompt`) comes once, early.
  constructor(
    private apiService: ApiService,
    private themeService: ThemeService,
    private installService: InstallService,
  ) {
    console.log(environment.production);
  }

  ngOnInit(): void {
    this.apiService.health().subscribe({
      next: (r) => console.log(r),
    });
  }
}
