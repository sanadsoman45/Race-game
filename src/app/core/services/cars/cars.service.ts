import { Injectable, inject } from '@angular/core';

import { ref, get } from 'firebase/database';
import { getDownloadURL, ref as storageRef } from 'firebase/storage';

import {
  from,
  Observable,
  forkJoin,
  map,
  switchMap,
  of,
  defer,
  catchError,
  finalize,
  shareReplay,
  tap,
  throwError,
} from 'rxjs';

import type { GLTF } from 'three/addons/loaders/GLTFLoader.js';

import { FirebaseService } from '../firebase/firebase.service';
import { CarOption } from '../../models/caroption';

@Injectable({
  providedIn: 'root',
})
export class CarsService {
  private readonly firebaseService = inject(FirebaseService);

  private readonly modelCache = new Map<string, GLTF>();

  private readonly loadingCache = new Map<string, Observable<GLTF>>();

  private carsCache$: Observable<CarOption[]> | null = null;

  // Fetch cars and credits from Firebase Realtime Database
  getCars(): Observable<CarOption[]> {
    // Reuse previously fetched cars, credits, and Storage URLs
    if (this.carsCache$) {
      return this.carsCache$;
    }

    const database = this.firebaseService.getDatabase();
    const storage = this.firebaseService.getStorage();

    if (!database || !storage) {
      return of([]);
    }

    const request$ = forkJoin({
      cars: from(get(ref(database, 'cars'))),
      credits: from(get(ref(database, 'credits'))),
    }).pipe(
      switchMap(({ cars, credits }) => {
        if (!cars.exists() || !credits.exists()) {
          return of([]);
        }

        const carRecords = Object.values(cars.val()) as (CarOption & { creditId: string })[];

        const creditRecords = credits.val();

        return forkJoin(
          carRecords.map((car) => {
            const { creditId, ...carOption } = car;

            return from(getDownloadURL(storageRef(storage, car.file))).pipe(
              map(
                (file) =>
                  ({
                    ...carOption,
                    file,
                    credit: creditRecords[creditId],
                  }) as CarOption,
              ),
            );
          }),
        );
      }),

      catchError((error) => {
        // Allow a future call to retry if the request fails
        this.carsCache$ = null;

        return throwError(() => error);
      }),

      shareReplay({
        bufferSize: 1,
        refCount: false,
      }),
    );

    this.carsCache$ = request$;

    return request$;
  }

  // Load GLTF model or reuse cached model
  loadModel(file: string): Observable<GLTF> {
    return defer(() => {
      const cachedModel = this.modelCache.get(file);

      if (cachedModel) {
        return of(cachedModel);
      }

      const existingRequest = this.loadingCache.get(file);

      if (existingRequest) {
        return existingRequest;
      }

      const request$ = from(
        Promise.all([
          import('three/addons/loaders/GLTFLoader.js'),
          import('three/addons/libs/meshopt_decoder.module.js'),
        ]),
      ).pipe(
        switchMap(([loaderModule, decoderModule]) => {
          const loader = new loaderModule.GLTFLoader();

          loader.setMeshoptDecoder(decoderModule.MeshoptDecoder);

          return new Observable<GLTF>((observer) => {
            loader.load(
              file,
              (gltf) => {
                observer.next(gltf);
                observer.complete();
              },
              undefined,
              (error) => observer.error(error),
            );
          });
        }),

        tap((gltf) => {
          this.modelCache.set(file, gltf);
        }),

        finalize(() => {
          this.loadingCache.delete(file);
        }),

        shareReplay({
          bufferSize: 1,
          refCount: false,
        }),
      );

      this.loadingCache.set(file, request$);

      return request$;
    });
  }

  // Preload selected car and next adjacent car
  preloadInitial(cars: CarOption[], selectedIndex = 0): Observable<GLTF | null> {
    const selectedCar = cars[selectedIndex];

    if (!selectedCar) {
      return of(null);
    }

    this.preloadAhead(cars, selectedIndex, 1);

    return this.loadModel(selectedCar.file);
  }

  // Preload adjacent models progressively in the background
  preloadAhead(cars: CarOption[], currentIndex: number, count = 1): void {
    for (let offset = 1; offset <= count; offset++) {
      const nextCar = cars[currentIndex + offset];

      if (!nextCar) {
        break;
      }

      this.loadModel(nextCar.file)
        .pipe(catchError(() => of(null)))
        .subscribe();
    }
  }

  // Retrieve cached GLTF model
  getCachedModel(file: string): GLTF | undefined {
    return this.modelCache.get(file);
  }

  // Check whether model is cached
  isCached(file: string): boolean {
    return this.modelCache.has(file);
  }
}
