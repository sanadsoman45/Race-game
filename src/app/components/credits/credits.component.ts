import { Component, computed, inject, signal, Signal } from '@angular/core';
import { MatButton } from '@angular/material/button';
import {
  MatDialogActions,
  MatDialogClose,
  MatDialogContent,
  MatDialogTitle,
} from '@angular/material/dialog';
import { CarsService } from '../../core/services/cars/cars.service';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { CarOption } from '../../core/models/caroption';

export interface Credit {
  title: string;
  author: string;
  sourceUrl: string;
  license: string;
  licenseUrl: string;
  changes?: string;
}

@Component({
  selector: 'app-credits',
  imports: [MatDialogTitle, MatDialogContent, MatDialogActions, MatDialogClose, MatButton],
  templateUrl: './credits.component.html',
  styleUrl: './credits.component.scss',
})
export class Credits {
  private readonly carsSelectionService = inject(CarsService);

  private readonly cars = signal<CarOption[]>([]);

  readonly credits: Signal<Credit[]> = computed(() =>
    this.cars()
      .map((car) => car.credit)
      .filter((credit): credit is Credit => credit !== undefined),
  );

  constructor() {
    this.carsSelectionService
      .getCars()
      .pipe(takeUntilDestroyed())
      .subscribe((cars) => this.cars.set(cars));
  }
}