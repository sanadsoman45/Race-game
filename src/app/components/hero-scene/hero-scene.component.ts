import {
  afterNextRender,
  Component,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';

import { UpperCasePipe } from '@angular/common';
import { firstValueFrom } from 'rxjs';

import { CarOption } from '../../core/models/caroption';
import { CarsService } from '../../core/services/cars/cars.service';
import { ThreeSceneService } from '../../core/services/three/three.service';

type CameraView = 'default' | 'front' | 'rear' | 'left' | 'right' | 'top';

@Component({
  selector: 'app-hero-scene',
  styleUrl: './hero-scene.component.scss',
  templateUrl: './hero-scene.component.html',
  imports: [UpperCasePipe],
})
export class HeroScene {
  readonly car = input.required<CarOption>();

  readonly cameraPanelOpen = signal(false);
  readonly activeCamera = signal<CameraView>('default');

  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');

  private readonly carsService = inject(CarsService);
  private readonly threeSceneService = inject(ThreeSceneService);

  private readonly initialized = signal(false);

  private latestRequest = 0;

  readonly cameraViews: CameraView[] = ['front', 'rear', 'left', 'right', 'top'];

  constructor() {
    const destroyRef = inject(DestroyRef);

    afterNextRender(() => {
      void this.start().catch((error) => {
        console.error('Failed to initialize Three.js scene', error);
      });
    });

    destroyRef.onDestroy(() => {
      this.threeSceneService.dispose();
    });

    effect(() => {
      const initialized = this.initialized();
      const car = this.car();

      if (initialized) {
        void this.showCar(car).catch((error) => {
          console.error('Failed to load car model', error);
        });
      }
    });
  }

  setCamera(view: CameraView): void {
    this.activeCamera.set(view);
    this.threeSceneService.setCameraView(view);
  }

  resetCamera(): void {
    this.activeCamera.set('default');
    this.threeSceneService.resetCamera();
  }

  toggleCameraPanel(): void {
    this.cameraPanelOpen.update((open) => !open);
  }

  private async start(): Promise<void> {
    await this.threeSceneService.initialize(this.canvas().nativeElement);

    this.initialized.set(true);
  }

  private async showCar(car: CarOption): Promise<void> {
    const request = ++this.latestRequest;

    const gltf = await firstValueFrom(this.carsService.loadModel(car.file));

    // Ignore stale requests when the selected car changes.
    if (request !== this.latestRequest) {
      return;
    }

    this.threeSceneService.setModel(gltf.scene, {
      rotationY: car.rotationY,
    });
  }
}
