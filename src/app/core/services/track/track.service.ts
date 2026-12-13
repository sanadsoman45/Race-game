
import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';

import { getDownloadURL, ref as storageRef } from 'firebase/storage';

import {
  catchError,
  defer,
  finalize,
  from,
  map,
  Observable,
  shareReplay,
  switchMap,
  tap,
  throwError,
} from 'rxjs';

import type { GLTF } from 'three/addons/loaders/GLTFLoader.js';

import { TrackData } from '../../models/track';
import { FirebaseService } from '../firebase/firebase.service';
import { TrackCenterline } from '../track-centerline/track-centerline.service';
import * as THREE from 'three';

@Injectable({
  providedIn: 'root',
})
export class TrackService {
  private readonly http = inject(HttpClient);
  private readonly firebaseService = inject(FirebaseService);

  private readonly trackCache = new Map<string, Observable<TrackCenterline>>();

  private readonly modelCache = new Map<string, GLTF>();

  private readonly loadingCache = new Map<string, Observable<GLTF>>();

  // Load and cache track centerline JSON
  load(url: string): Observable<TrackCenterline> {
    let track$ = this.trackCache.get(url);

    if (!track$) {
      track$ = this.http.get<TrackData>(url).pipe(
        map((data) => new TrackCenterline(data)),

        catchError((error) => {
          this.trackCache.delete(url);
          return throwError(() => error);
        }),

        shareReplay({
          bufferSize: 1,
          refCount: false,
        }),
      );

      this.trackCache.set(url, track$);
    }

    return track$;
  }

  // Load GLTF/GLB from Firebase Storage with caching
  loadModel(path: string): Observable<GLTF> {
    return defer(() => {
      const cachedModel = this.modelCache.get(path);

      if (cachedModel) {
        return from(Promise.resolve(cachedModel));
      }

      const existingRequest = this.loadingCache.get(path);

      if (existingRequest) {
        return existingRequest;
      }

      const storage = this.firebaseService.getStorage();

      if (!storage) {
        return throwError(
          () => new Error('Firebase Storage is not initialized'),
        );
      }

      const request$ = from(
        Promise.all([
          import('three/addons/loaders/GLTFLoader.js'),
          import('three/addons/libs/meshopt_decoder.module.js'),
        ]),
      ).pipe(
        switchMap(([loaderModule, decoderModule]) =>
          from(getDownloadURL(storageRef(storage, path))).pipe(
            switchMap((url) => {
              const loader = new loaderModule.GLTFLoader();

              // Meshopt decoder support
              loader.setMeshoptDecoder(decoderModule.MeshoptDecoder);

              return from(loader.loadAsync(url));
            }),
          ),
        ),

        tap((gltf) => {
          this.modelCache.set(path, gltf);
        }),

        catchError((error) => {
          this.modelCache.delete(path);

          return throwError(() => error);
        }),

        finalize(() => {
          this.loadingCache.delete(path);
        }),

        shareReplay({
          bufferSize: 1,
          refCount: false,
        }),
      );

      this.loadingCache.set(path, request$);

      return request$;
    });
  }

  // Retrieve a cached GLTF model
  getCachedModel(path: string): GLTF | undefined {
    return this.modelCache.get(path);
  }

  // Check whether a GLTF model is cached
  isCached(path: string): boolean {
    return this.modelCache.has(path);
  }

  loadTexture(path: string): Observable<THREE.Texture> {
    return defer(() => {
      const storage = this.firebaseService.getStorage();

      if (!storage) {
        return throwError(
          () => new Error('Firebase Storage is not initialized'),
        );
      }

      return from(getDownloadURL(storageRef(storage, path))).pipe(
        switchMap((url) => from(new THREE.TextureLoader().loadAsync(url))),
        map((texture) => {
          texture.colorSpace = THREE.SRGBColorSpace;

          texture.wrapS = THREE.RepeatWrapping;
          texture.wrapT = THREE.RepeatWrapping;

          texture.repeat.set(20, 20);
          texture.anisotropy = 8;

          return texture;
        }),
      );
    });
  }


}
