import { Component, computed, inject, signal } from '@angular/core';
import { HeroScene } from '../hero-scene/hero-scene.component';
import { RouterLink } from '@angular/router';
import { MatDialog } from '@angular/material/dialog';
import { CarsService } from '../../core/services/cars/cars.service';
import { PlayerRegistrationComponent } from '../player-registration.component/player-registration.component';
import { PlayerService } from '../../core/services/player/player.service';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { CarOption } from '../../core/models/caroption';

@Component({
  imports: [HeroScene, RouterLink, PlayerRegistrationComponent],
  selector: 'app-landing',
  styleUrl: './landing.component.scss',
  templateUrl: './landing.component.html',
})
export class Landing {
  protected readonly playerService = inject(PlayerService);
  readonly controls = [
    { keys: ['W', '↑'], action: 'Throttle' },
    { keys: ['S', '↓'], action: 'Brake' },
    { keys: ['A', 'D', '←', '→'], action: 'Steer' },
    { keys: ['R'], action: 'Reset to track' },
  ];

  private readonly dialog = inject(MatDialog);
  private readonly carsSelectionService = inject(CarsService);

  readonly canPlay = computed(() => {
    const hasPlayerName = !!this.playerService.player()?.name.trim();
    const hasSelectedCar = !!this.selected()?.id;

    return hasPlayerName && hasSelectedCar;
  });

  async openCredits() {
    const { Credits } = await import('../credits/credits.component');
    this.dialog.open(Credits, { panelClass: 'credits-dialog', width: '480px', maxWidth: '90vw' });
  }

  readonly cars = signal<CarOption[]>([]);
  readonly selectedIndex = signal(0);
  readonly selected = computed(() => this.cars()[this.selectedIndex()]);

  constructor() {
    this.carsSelectionService
      .getCars()
      .pipe(takeUntilDestroyed())
      .subscribe((cars) => {
        this.cars.set(cars);

        if (cars.length) {
          this.carsSelectionService.preloadInitial(cars, this.selectedIndex()).subscribe();
        }
      });
  }

  step(delta: number) {
    this.selectedIndex.update((i) => (i + delta + this.cars().length) % this.cars().length);

    const cars = this.cars();
    const index = this.selectedIndex();

    if (cars.length) {
      this.carsSelectionService.preloadAhead(cars, index, 1);
    }
  }
}
