import {
  afterNextRender,
  Component,
  DestroyRef,
  ElementRef,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { forkJoin, map, Observable, of, switchMap, tap, throwError } from 'rxjs';
import * as THREE from 'three';
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js';

import { CarOption } from '../../core/models/caroption';
import { TrackCenterline } from '../../core/services/track-centerline/track-centerline.service';

import { CarsService } from '../../core/services/cars/cars.service';
import { TrackService } from '../../core/services/track/track.service';
import { TrackSceneService } from '../../core/services/track/track-scene.service';

interface LoadedOpponent {
  option: CarOption;
  gltf: GLTF;
}

interface MapPoint {
  x: number;
  y: number;
}

interface OpponentRacer extends LoadedOpponent {
  id: string;
  root: THREE.Group;
  distance: number;
  finishTime: number | null;
  targetSpeed: number;
  laneOffset: number;
  halfCarWidth: number;
  color: string;
}

@Component({
  imports: [],
  selector: 'app-track-preview',
  styleUrl: './track-preview.component.scss',
  templateUrl: './track-preview.component.html',
})
export class TrackPreviewComponent {
  readonly racePhase = signal<'loading' | 'countdown' | 'running' | 'finished'>('loading');
  readonly countdown = signal(3);
  readonly completedLaps = signal(0);
  readonly racePosition = signal(1);
  readonly trackMapPath = signal('');
  readonly trackStartFinishPoint = signal<MapPoint>({ x: 50, y: 50 });
  readonly playerMapPoint = signal<MapPoint>({ x: 50, y: 50 });
  readonly opponentMapPoints = signal<
    { id: string; name: string; point: MapPoint; color: string }[]
  >([]);
  readonly raceError = signal<string | null>(null);

  private readonly carsService = inject(CarsService);
  private readonly trackService = inject(TrackService);
  private readonly trackScene = inject(TrackSceneService);
  private readonly destroyRef = inject(DestroyRef);
  private cleanupThreeScene?: () => void;

  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');

  private getModel(path: string): Observable<GLTF> {
    const cachedModel = this.trackService.getCachedModel(path);

    // Return the cached GLTF directly; do not invoke loadModel when present.
    return cachedModel ? of(cachedModel) : this.trackService.loadModel(path);
  }

  private getCarModel(): Observable<GLTF> {
    return this.getModel('cars/lotus-49c.glb');
  }

  constructor() {
    this.destroyRef.onDestroy(() => {
      this.cleanupThreeScene?.();
      this.cleanupThreeScene = undefined;
    });

    afterNextRender(() => {
      this.trackService
        .load('tracks/circuit-01.json')
        .pipe(
          switchMap((track) =>
            this.trackService.loadModel('track/asphalt-track.glb').pipe(
              switchMap((asphaltGltf) =>
                this.trackService.loadTexture('textures/patchy-grass-and-dirt-1k.png').pipe(
                  switchMap((grassTexture) =>
                    this.getCarModel().pipe(
                      switchMap((carGltf) =>
                        this.carsService.getCars().pipe(
                          switchMap((cars) => {
                            const opponents = cars
                              .filter((car) => !car.file.toLowerCase().includes('lotus-49c'))
                              .slice(0, 3);

                            if (opponents.length !== 3) {
                              return throwError(
                                () =>
                                  new Error(
                                    `Expected 3 opponent cars in Firebase, found ${opponents.length}`,
                                  ),
                              );
                            }

                            return forkJoin(
                              opponents.map((option) =>
                                this.carsService
                                  .loadModel(option.file)
                                  .pipe(map((gltf) => ({ option, gltf }))),
                              ),
                            ).pipe(
                              tap((opponentCars) => {
                                this.cleanupThreeScene?.();
                                this.cleanupThreeScene = this.render(
                                  track,
                                  asphaltGltf,
                                  grassTexture,
                                  carGltf,
                                  opponentCars,
                                );
                              }),
                            );
                          }),
                        ),
                      ),
                    ),
                  ),
                ),
              ),
            ),
          ),
          takeUntilDestroyed(this.destroyRef),
        )
        .subscribe({
          error: (e: unknown) => {
            console.error('Track preview failed', e);
            this.raceError.set(e instanceof Error ? e.message : 'Unable to load the race.');
          },
        });
    });
  }

  private render(
    track: TrackCenterline,
    asphaltGltf: GLTF,
    grassTexture: THREE.Texture,
    carGltf: GLTF,
    opponentCars: LoadedOpponent[],
  ): () => void {
    this.racePhase.set('loading');
    this.raceError.set(null);
    this.countdown.set(3);
    this.completedLaps.set(0);

    const el = this.canvas().nativeElement;

    const renderer = new THREE.WebGLRenderer({
      canvas: el,
      antialias: true,
    });

    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.2;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x87ceeb);

    // Lighting
    const hemisphereLight = new THREE.HemisphereLight(0xffffff, 0x444444, 2);

    scene.add(hemisphereLight);

    const directionalLight = new THREE.DirectionalLight(0xffffff, 3);

    directionalLight.position.set(300, 500, 200);
    scene.add(directionalLight);

    // Minimum permanent-circuit asphalt width for this fictional track.
    const trackWidth = Math.max(track.data.trackWidth, 30);
    const halfWidth = trackWidth / 2;
    const count = 960;

    const centre: THREE.Vector3[] = [];
    const left: THREE.Vector3[] = [];
    const right: THREE.Vector3[] = [];

    for (let i = 0; i < count; i++) {
      const u = i / count;

      const p = track.pointAt(u);
      const t = track.tangentAt(u);

      const normal = new THREE.Vector3(-t.z, 0, t.x);

      centre.push(p);

      left.push(p.clone().addScaledVector(normal, halfWidth));

      right.push(p.clone().addScaledVector(normal, -halfWidth));
    }

    const mapBounds = new THREE.Box3().setFromPoints(centre);
    const mapSize = mapBounds.getSize(new THREE.Vector3());
    const mapScale = 90 / Math.max(mapSize.x, mapSize.z);
    const mapCenter = mapBounds.getCenter(new THREE.Vector3());
    const getMapPoint = (u: number): MapPoint => {
      const point = track.pointAt(THREE.MathUtils.euclideanModulo(u, 1));
      return {
        x: 50 + (point.x - mapCenter.x) * mapScale,
        y: 50 - (point.z - mapCenter.z) * mapScale,
      };
    };
    this.trackMapPath.set(
      centre
        .map((point) => {
          const mapPoint = {
            x: 50 + (point.x - mapCenter.x) * mapScale,
            y: 50 - (point.z - mapCenter.z) * mapScale,
          };
          return `${mapPoint.x.toFixed(2)},${mapPoint.y.toFixed(2)}`;
        })
        .join(' '),
    );
    this.trackStartFinishPoint.set(getMapPoint(0));

    // Track bounds
    const trackBox = new THREE.Box3().setFromPoints(centre);

    const trackSize = trackBox.getSize(new THREE.Vector3());
    const maxDimension = Math.max(trackSize.x, trackSize.z);
    const maxForwardSpeed = Math.max(28, maxDimension * 0.18);

    const trackCenter = trackBox.getCenter(new THREE.Vector3());

    const groundSize = Math.max(trackSize.x, trackSize.z) * 2.5;

    // Grass ground texture (already loaded by TrackService.loadTexture)
    grassTexture.colorSpace = THREE.SRGBColorSpace;

    grassTexture.wrapS = THREE.RepeatWrapping;
    grassTexture.wrapT = THREE.RepeatWrapping;

    // Repeat the texture based on the ground dimensions.
    const textureRepeat = groundSize / 25;

    grassTexture.repeat.set(textureRepeat, textureRepeat);

    grassTexture.anisotropy = renderer.capabilities.getMaxAnisotropy();

    grassTexture.needsUpdate = true;

    const grassMaterial = new THREE.MeshStandardMaterial({
      map: grassTexture,
      color: 0xffffff,
      roughness: 1,
      metalness: 0,
    });

    const grassGeometry = new THREE.PlaneGeometry(groundSize, groundSize);

    const grassGround = new THREE.Mesh(grassGeometry, grassMaterial);

    grassGround.rotation.x = -Math.PI / 2;

    grassGround.position.set(trackCenter.x, -0.1, trackCenter.z);

    grassGround.receiveShadow = true;

    scene.add(grassGround);

    // Extract asphalt material from GLB
    const asphaltMaterial = this.trackScene.extractAsphaltMaterial(asphaltGltf);

    // Generate road mesh
    const road = this.trackScene.createRoadMesh(left, right, track.length, asphaltMaterial);

    scene.add(road);

    // Place the cached Lotus 49C model on the start of the circuit.
    // Clone the scene graph so this preview does not mutate the cached GLTF scene.
    const carRoot = new THREE.Group();
    const carModel = carGltf.scene.clone(true);

    const initialCarBounds = new THREE.Box3().setFromObject(carModel);
    const initialCarSize = initialCarBounds.getSize(new THREE.Vector3());

    // Normalize the GLB longitudinal length to a sensible proportion of
    // the circuit width, since the source model may use a different scale.
    const targetCarLength = Math.max(3.5, Math.min(6.5, trackWidth * 0.3));
    const startGridOffset = targetCarLength * 2.5;
    const raceDistanceToFinish = track.length * 3 - startGridOffset;
    if (initialCarSize.z > 0) {
      carModel.scale.multiplyScalar(targetCarLength / initialCarSize.z);
    }

    const carBounds = new THREE.Box3().setFromObject(carModel);
    const carModelCenter = carBounds.getCenter(new THREE.Vector3());
    const carModelMin = carBounds.min.clone();
    const carModelSize = carBounds.getSize(new THREE.Vector3());

    // Center the model on its root and bring its lowest point to track height.
    carModel.position.x -= carModelCenter.x;
    carModel.position.z -= carModelCenter.z;
    carModel.position.y -= carModelMin.y;

    carRoot.add(carModel);

    let playerDistance = -startGridOffset;
    let carU = THREE.MathUtils.euclideanModulo(playerDistance / track.length, 1);

    const opponentSpeedMultipliers = [
      0.68 + Math.random() * 0.06,
      0.78 + Math.random() * 0.06,
      0.88 + Math.random() * 0.08,
    ];
    for (let index = opponentSpeedMultipliers.length - 1; index > 0; index--) {
      const swapIndex = Math.floor(Math.random() * (index + 1));
      const currentSpeed = opponentSpeedMultipliers[index];
      const swapSpeed = opponentSpeedMultipliers[swapIndex];
      if (currentSpeed !== undefined && swapSpeed !== undefined) {
        opponentSpeedMultipliers[index] = swapSpeed;
        opponentSpeedMultipliers[swapIndex] = currentSpeed;
      }
    }

    const opponentRacers: OpponentRacer[] = opponentCars.map(({ option, gltf }, index) => {
      const root = new THREE.Group();
      const model = gltf.scene.clone(true);
      const bounds = new THREE.Box3().setFromObject(model);
      const size = bounds.getSize(new THREE.Vector3());
      if (size.z > 0) model.scale.multiplyScalar(targetCarLength / size.z);

      const scaledBounds = new THREE.Box3().setFromObject(model);
      const scaledCenter = scaledBounds.getCenter(new THREE.Vector3());
      const scaledMin = scaledBounds.min.clone();
      const scaledSize = scaledBounds.getSize(new THREE.Vector3());
      model.position.x -= scaledCenter.x;
      model.position.z -= scaledCenter.z;
      model.position.y -= scaledMin.y;
      root.add(model);
      scene.add(root);

      return {
        id: option.id,
        name: option.name,
        option,
        gltf,
        root,
        distance: -startGridOffset,
        finishTime: null,
        targetSpeed: maxForwardSpeed * (opponentSpeedMultipliers[index] ?? 0.78),
        laneOffset: 0,
        halfCarWidth: scaledSize.x / 2,
        color: ['#ffb020', '#45d483', '#50a8ff'][index] ?? '#ffffff',
      };
    });

    const [firstOpponent, secondOpponent, thirdOpponent] = opponentRacers;
    if (!firstOpponent || !secondOpponent || !thirdOpponent) {
      throw new Error('Exactly three opponent racers are required.');
    }

    const createGrid = () => [
      { racer: firstOpponent, halfWidth: firstOpponent.halfCarWidth },
      { racer: null, halfWidth: carModelSize.x / 2 },
      { racer: secondOpponent, halfWidth: secondOpponent.halfCarWidth },
      { racer: thirdOpponent, halfWidth: thirdOpponent.halfCarWidth },
    ];
    let grid = createGrid();
    const availableGridWidth = trackWidth - 0.8;
    const totalCarWidth = grid.reduce((total, entry) => total + entry.halfWidth * 2, 0);
    const gridGap = Math.max(0.8, (availableGridWidth - totalCarWidth) / (grid.length - 1));
    const getGridWidth = () =>
      grid.reduce((total, entry) => total + entry.halfWidth * 2, 0) + gridGap * (grid.length - 1);
    let gridWidth = getGridWidth();

    if (gridWidth > availableGridWidth) {
      const bodyWidth = gridWidth - gridGap * (grid.length - 1);
      const fitScale = (availableGridWidth - gridGap * (grid.length - 1)) / bodyWidth;
      carModel.scale.multiplyScalar(fitScale);
      carModelSize.multiplyScalar(fitScale);
      opponentRacers.forEach((racer) => {
        racer.root.scale.multiplyScalar(fitScale);
        racer.halfCarWidth *= fitScale;
      });
      grid = createGrid();
      gridWidth = getGridWidth();
    }

    const gridStart = -gridWidth / 2;
    let gridCursor = gridStart;
    let lateralOffset = 0;
    grid.forEach((entry) => {
      const laneOffset = gridCursor + entry.halfWidth;
      if (entry.racer) entry.racer.laneOffset = laneOffset;
      else lateralOffset = laneOffset;
      gridCursor += entry.halfWidth * 2 + gridGap;
    });
    const cachedCarRoots = new Set<THREE.Object3D>([
      carRoot,
      ...opponentRacers.map((racer) => racer.root),
    ]);

    const carPosition = track.pointAt(carU);
    const carTangent = track.tangentAt(carU).clone();
    carTangent.y = 0;
    carTangent.normalize();
    const startNormal = new THREE.Vector3(-carTangent.z, 0, carTangent.x);

    // Lotus 49C model faces local -Z and requires the PI correction.
    const trackYaw = Math.atan2(carTangent.x, carTangent.z);
    carRoot.rotation.y = trackYaw + Math.PI;
    carRoot.position.copy(carPosition).addScaledVector(startNormal, lateralOffset);
    opponentRacers.forEach((racer) => {
      racer.root.rotation.y = trackYaw + (racer.option.rotationY ?? 0);
      racer.root.position.copy(carPosition).addScaledVector(startNormal, racer.laneOffset);
    });

    scene.add(carRoot);

    // Start / sector markers
    const bar = (u: number, color: number) => {
      const p = track.pointAt(u);
      const t = track.tangentAt(u);

      const normal = new THREE.Vector3(-t.z, 0, t.x).multiplyScalar(halfWidth + 4);

      const geometry = new THREE.BufferGeometry().setFromPoints([
        p.clone().add(normal),
        p.clone().sub(normal),
      ]);

      scene.add(new THREE.Line(geometry, new THREE.LineBasicMaterial({ color })));
    };

    const startFinish = new THREE.InstancedMesh(
      new THREE.BoxGeometry(trackWidth / 12, 0.04, 0.45),
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8 }),
      24,
    );
    const startFinishPosition = track.pointAt(0);
    const startFinishTangent = track.tangentAt(0).clone();
    startFinishTangent.y = 0;
    startFinishTangent.normalize();
    const startFinishYaw = Math.atan2(startFinishTangent.x, startFinishTangent.z);
    const marker = new THREE.Object3D();

    for (let row = 0; row < 2; row++) {
      for (let column = 0; column < 12; column++) {
        marker.position
          .copy(startFinishPosition)
          .addScaledVector(startFinishTangent, (row - 0.5) * 0.45)
          .addScaledVector(
            new THREE.Vector3(-startFinishTangent.z, 0, startFinishTangent.x),
            (column - 5.5) * (trackWidth / 12),
          );
        marker.position.y += 0.08;
        marker.rotation.y = startFinishYaw;
        marker.updateMatrix();
        startFinish.setMatrixAt(row * 12 + column, marker.matrix);
        startFinish.setColorAt(
          row * 12 + column,
          new THREE.Color((row + column) % 2 === 0 ? 0xf4f4f4 : 0x171717),
        );
      }
    }

    startFinish.name = 'start-finish-line';
    startFinish.instanceMatrix.needsUpdate = true;
    if (startFinish.instanceColor) startFinish.instanceColor.needsUpdate = true;
    scene.add(startFinish);

    const startGantry = new THREE.Group();
    const gantryPosition = track.pointAt(0.002);
    const gantryTangent = track.tangentAt(0.002).clone();
    gantryTangent.y = 0;
    gantryTangent.normalize();
    startGantry.position.copy(gantryPosition);
    startGantry.rotation.y = Math.atan2(gantryTangent.x, gantryTangent.z);

    const gantryWidth = trackWidth + 12;
    const gantryFrameMaterial = new THREE.MeshStandardMaterial({
      color: 0x292d32,
      metalness: 0.72,
      roughness: 0.38,
    });
    const crossbeam = new THREE.Mesh(
      new THREE.BoxGeometry(gantryWidth, 0.6, 0.75),
      gantryFrameMaterial,
    );
    crossbeam.position.y = 7;
    startGantry.add(crossbeam);

    const supportGeometry = new THREE.BoxGeometry(0.5, 7, 0.5);
    for (const side of [-1, 1]) {
      const support = new THREE.Mesh(supportGeometry, gantryFrameMaterial);
      support.position.set(side * (halfWidth + 5), 3.5, 0);
      startGantry.add(support);

      const foot = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.35, 1.2), gantryFrameMaterial);
      foot.position.set(side * (halfWidth + 5), 0.175, 0);
      startGantry.add(foot);
    }

    const signalHousingMaterial = new THREE.MeshStandardMaterial({
      color: 0x101216,
      metalness: 0.35,
      roughness: 0.55,
    });
    const redLampMaterials: THREE.MeshStandardMaterial[] = [];

    for (let podIndex = 0; podIndex < 5; podIndex++) {
      const pod = new THREE.Group();
      pod.position.set((podIndex - 2) * 1.25, 6, -0.58);

      const housing = new THREE.Mesh(new THREE.BoxGeometry(0.92, 1.8, 0.55), signalHousingMaterial);
      pod.add(housing);

      for (let lampIndex = 0; lampIndex < 2; lampIndex++) {
        const lampMaterial = new THREE.MeshStandardMaterial({
          color: 0x3a0808,
          emissive: 0xff1616,
          emissiveIntensity: 0.015,
          roughness: 0.28,
          metalness: 0.08,
        });
        const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.12, 24), lampMaterial);
        lamp.rotation.x = -Math.PI / 2;
        lamp.position.set(0, (0.5 - lampIndex) * 0.58, -0.34);
        pod.add(lamp);
        redLampMaterials.push(lampMaterial);
      }

      startGantry.add(pod);
    }

    scene.add(startGantry);

    const updateTrafficSignal = (litPods: number, green: boolean) => {
      redLampMaterials.forEach((material, index) => {
        const podIndex = Math.floor(index / 2);
        const isLit = green || podIndex < litPods;
        const color = green ? 0x20e85a : 0xff1616;
        material.color.setHex(isLit ? color : 0x3a0808);
        material.emissive.setHex(color);
        material.emissiveIntensity = isLit ? 2.8 : 0.015;
      });
    };
    updateTrafficSignal(0, false);

    track.data.sectors.forEach((u) => {
      bar(u, 0x378add);
    });

    // NFS-style chase camera. Derive forward from the final carRoot
    // rotation so the camera agrees with the model's Lotus-specific PI yaw.
    const camera = new THREE.PerspectiveCamera(
      48,
      el.clientWidth / el.clientHeight || 1,
      0.1,
      maxDimension * 10,
    );

    carRoot.updateMatrixWorld(true);

    const carForward = new THREE.Vector3(0, 0, -1).applyQuaternion(carRoot.quaternion);
    carForward.y = 0;
    carForward.normalize();

    // Frame the car visibly: camera behind it and slightly above.
    const chaseDistance = Math.max(2.5, carModelSize.z * 0.65);
    const chaseHeight = Math.max(1.4, carModelSize.y * 0.8);
    const lookAheadDistance = Math.max(1.5, carModelSize.z * 0.35);
    const lookAtHeight = Math.max(0.7, carModelSize.y * 0.35);
    const idleCameraDistance = Math.max(chaseDistance * 2.8, trackWidth * 1.2);
    const idleCameraHeight = Math.max(chaseHeight * 1.5, 4);
    const idleLookAheadDistance = lookAheadDistance * 1.5;

    const cameraPosition = carRoot.position
      .clone()
      .addScaledVector(carForward, -idleCameraDistance)
      .addScaledVector(startNormal, -lateralOffset);
    cameraPosition.y += idleCameraHeight;

    const cameraLookTarget = carRoot.position
      .clone()
      .addScaledVector(carForward, idleLookAheadDistance)
      .addScaledVector(startNormal, -lateralOffset);
    cameraLookTarget.y += Math.max(2.8, lookAtHeight);

    camera.position.copy(cameraPosition);
    camera.lookAt(cameraLookTarget);

    // Responsive camera
    const fit = () => {
      const { clientWidth: w, clientHeight: h } = el;

      if (!w || !h) return;

      renderer.setSize(w, h, false);

      camera.aspect = w / h;

      camera.updateProjectionMatrix();
    };

    const ro = new ResizeObserver(fit);

    ro.observe(el);

    fit();

    // Keyboard driving controls: W/S or ArrowUp/ArrowDown accelerate/brake;
    // A/D or ArrowLeft/ArrowRight steer.
    const pressedKeys = new Set<string>();
    const onKeyDown = (event: KeyboardEvent) => {
      const key = event.key.toLowerCase();

      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(key)) {
        event.preventDefault();
      }

      pressedKeys.add(key);
    };

    const onKeyUp = (event: KeyboardEvent) => {
      pressedKeys.delete(event.key.toLowerCase());
    };

    const onBlur = () => pressedKeys.clear();

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);

    const clock = new THREE.Clock();
    let speed = 0;
    let countdownStartedAt: number | undefined;
    let hudUpdateElapsed = 0;
    let raceElapsed = 0;
    let playerFinishTime: number | null = null;
    const acceleration = Math.max(16, maxDimension * 0.1);
    const brakeDeceleration = Math.max(28, maxDimension * 0.16);
    const drag = Math.max(5, maxDimension * 0.025);
    // Keep the car within the asphalt, accounting for car width and margin.
    const maxLateralOffset = Math.max(0, halfWidth - carModelSize.x * 0.5 - 0.75);
    const playerHalfWidth = carModelSize.x / 2;
    let lateralVelocity = 0;

    const cameraLocalOffset = new THREE.Vector3(0, chaseHeight, chaseDistance);
    const cameraLocalLookTarget = new THREE.Vector3(0, lookAtHeight, -lookAheadDistance);
    const desiredCameraPosition = new THREE.Vector3();
    const desiredCameraLookTarget = new THREE.Vector3();
    const activeCameraOffset = new THREE.Vector3();
    const activeCameraLookTarget = new THREE.Vector3();
    const idleCameraOffset = new THREE.Vector3(
      -lateralOffset,
      idleCameraHeight,
      idleCameraDistance,
    );
    const idleCameraLookTarget = new THREE.Vector3(
      -lateralOffset,
      Math.max(2.8, lookAtHeight),
      -idleLookAheadDistance,
    );
    const chunkSegments = 32;
    const chunkCount = Math.ceil(count / chunkSegments);
    const activeChunks = new Map<number, THREE.Group>();

    const updateTracksideChunks = () => {
      const currentChunk = Math.floor((carU * count) / chunkSegments);
      const desiredKeys = [currentChunk, currentChunk + 1, currentChunk + 2, currentChunk - 1].map(
        (key) => THREE.MathUtils.euclideanModulo(key, chunkCount),
      );
      const desired = new Set(desiredKeys);

      activeChunks.forEach((chunk, key) => {
        if (desired.has(key)) return;
        scene.remove(chunk);
        chunk.traverse((object) => {
          if (!(object instanceof THREE.Mesh)) return;
          object.geometry.dispose();
          const materials = Array.isArray(object.material) ? object.material : [object.material];
          materials.forEach((material) => material.dispose());
        });
        activeChunks.delete(key);
      });

      const nextChunkKey = desiredKeys.find((key) => !activeChunks.has(key));
      if (nextChunkKey === undefined) return;

      const startIndex = nextChunkKey * chunkSegments;
      const segmentCount = Math.min(chunkSegments, count - startIndex);
      const chunk = this.trackScene.createTracksideChunk(
        centre,
        startIndex,
        segmentCount,
        halfWidth,
      );
      activeChunks.set(nextChunkKey, chunk);
      scene.add(chunk);
    };

    const updateRaceHud = () => {
      this.playerMapPoint.set(getMapPoint(carU));
      this.opponentMapPoints.set(
        opponentRacers.map((racer) => ({
          id: racer.id,
          name: racer.option.name,
          color: racer.color,
          point: getMapPoint(racer.distance / track.length),
        })),
      );
      this.racePosition.set(
        1 +
          opponentRacers.filter((racer) =>
            racer.finishTime !== null
              ? playerFinishTime === null || racer.finishTime < playerFinishTime
              : racer.distance > playerDistance + 0.1,
          ).length,
      );
      this.completedLaps.set(
        Math.min(3, Math.max(0, Math.floor((playerDistance + startGridOffset) / track.length))),
      );
    };

    updateTracksideChunks();
    renderer.render(scene, camera);
    this.racePhase.set('countdown');
    countdownStartedAt = performance.now();
    updateRaceHud();

    // Continuous driving + chase-camera update loop.
    renderer.setAnimationLoop(() => {
      const delta = Math.min(clock.getDelta(), 0.05);

      if (this.racePhase() === 'countdown') {
        countdownStartedAt ??= performance.now();
        const countdownElapsed = (performance.now() - countdownStartedAt) / 1000;
        const secondsRemaining = Math.max(1, 3 - Math.floor(countdownElapsed));
        const litPods = Math.min(5, Math.floor(countdownElapsed / 0.55) + 1);
        updateTrafficSignal(litPods, false);
        if (secondsRemaining !== this.countdown()) {
          this.countdown.set(secondsRemaining);
        }
        if (countdownElapsed >= 3) {
          this.racePhase.set('running');
          updateTrafficSignal(5, true);
          pressedKeys.clear();
        }
      }

      const accelerating = pressedKeys.has('w') || pressedKeys.has('arrowup');
      const braking = pressedKeys.has('s') || pressedKeys.has('arrowdown');
      const steerLeft = pressedKeys.has('a') || pressedKeys.has('arrowleft');
      const steerRight = pressedKeys.has('d') || pressedKeys.has('arrowright');

      const raceRunning = this.racePhase() === 'running';
      if (!raceRunning) {
        speed = 0;
        lateralVelocity = 0;
      } else if (accelerating) {
        speed = Math.min(maxForwardSpeed, speed + acceleration * delta);
      } else if (braking) {
        if (speed > 0) {
          speed = Math.max(0, speed - brakeDeceleration * delta);
        }
      } else {
        if (speed > 0) {
          speed = Math.max(0, speed - drag * delta);
        }
      }

      // Positive input means the driver asks to turn right.
      const steeringInput = raceRunning ? Number(steerRight) - Number(steerLeft) : 0;

      if (raceRunning) {
        raceElapsed += delta;
        opponentRacers.forEach((racer) => {
          if (racer.distance >= raceDistanceToFinish) return;
          racer.distance = Math.min(
            raceDistanceToFinish,
            racer.distance + racer.targetSpeed * delta,
          );
          if (racer.distance >= raceDistanceToFinish) racer.finishTime = raceElapsed;
          const progress = THREE.MathUtils.euclideanModulo(racer.distance / track.length, 1);
          const racerPosition = track.pointAt(progress);
          const racerTangent = track.tangentAt(progress).clone();
          racerTangent.y = 0;
          racerTangent.normalize();
          const racerNormal = new THREE.Vector3(-racerTangent.z, 0, racerTangent.x);
          racer.root.position.copy(racerPosition).addScaledVector(racerNormal, racer.laneOffset);
          racer.root.rotation.y =
            Math.atan2(racerTangent.x, racerTangent.z) + (racer.option.rotationY ?? 0);
        });
      }

      const targetLateralVelocity = steeringInput * Math.min(2.2, Math.abs(speed) * 0.07);
      lateralVelocity = THREE.MathUtils.damp(lateralVelocity, targetLateralVelocity, 4, delta);
      let nextLateralOffset = THREE.MathUtils.clamp(
        lateralOffset + lateralVelocity * delta,
        -maxLateralOffset,
        maxLateralOffset,
      );

      if (raceRunning) {
        const proposedDistance = Math.min(raceDistanceToFinish, playerDistance + speed * delta);
        const proposedU = THREE.MathUtils.euclideanModulo(proposedDistance / track.length, 1);
        const nearbyRacers = opponentRacers.flatMap((racer) => {
          if (racer.finishTime !== null) return [];
          const racerProgress = THREE.MathUtils.euclideanModulo(racer.distance / track.length, 1);
          const alongDistance = Math.abs(proposedU - racerProgress) * track.length;
          const wrappedAlongDistance = Math.min(alongDistance, track.length - alongDistance);
          return wrappedAlongDistance <= targetCarLength + 1.5
            ? [{ racer, minimumGap: playerHalfWidth + racer.halfCarWidth + 0.35 }]
            : [];
        });
        const safeCandidates = [
          nextLateralOffset,
          ...nearbyRacers.flatMap(({ racer, minimumGap }) => [
            racer.laneOffset - minimumGap,
            racer.laneOffset + minimumGap,
          ]),
        ].map((candidate) => THREE.MathUtils.clamp(candidate, -maxLateralOffset, maxLateralOffset));
        const safeOffset = safeCandidates
          .filter((candidate) =>
            nearbyRacers.every(
              ({ racer, minimumGap }) => Math.abs(candidate - racer.laneOffset) >= minimumGap,
            ),
          )
          .sort(
            (left, right) =>
              Math.abs(left - nextLateralOffset) - Math.abs(right - nextLateralOffset),
          )[0];
        const safeLateralMove = safeOffset !== undefined;
        if (safeOffset !== undefined) nextLateralOffset = safeOffset;

        if (!safeLateralMove) {
          nextLateralOffset = lateralOffset;
          lateralVelocity = 0;
        }

        const playerStep = safeLateralMove ? proposedDistance - playerDistance : 0;
        if (safeLateralMove) playerDistance = proposedDistance;
        if (playerStep < speed * delta) speed = delta > 0 ? playerStep / delta : 0;
        carU = THREE.MathUtils.euclideanModulo(playerDistance / track.length, 1);
        if (playerDistance >= raceDistanceToFinish) {
          playerFinishTime = raceElapsed;
          this.racePhase.set('finished');
          speed = 0;
          updateRaceHud();
        }
      }

      if (
        raceRunning &&
        playerFinishTime === null &&
        opponentRacers.every((racer) => racer.finishTime !== null)
      ) {
        this.racePhase.set('finished');
        speed = 0;
        updateRaceHud();
      }

      if (nextLateralOffset !== lateralOffset + lateralVelocity * delta) {
        lateralVelocity = 0;
      }
      lateralOffset = nextLateralOffset;

      const roadPosition = track.pointAt(carU);
      const roadTangent = track.tangentAt(carU).clone();
      roadTangent.y = 0;
      roadTangent.normalize();

      const roadNormal = new THREE.Vector3(-roadTangent.z, 0, roadTangent.x);

      carRoot.position.copy(roadPosition).addScaledVector(roadNormal, lateralOffset);

      // Lotus asset's forward axis is local -Z, requiring PI correction.
      const heading = roadTangent
        .clone()
        .addScaledVector(roadNormal, lateralVelocity / Math.max(Math.abs(speed), 3))
        .normalize();
      carRoot.rotation.y = Math.atan2(heading.x, heading.z) + Math.PI;
      hudUpdateElapsed += delta;
      if (hudUpdateElapsed >= 0.1) {
        hudUpdateElapsed = 0;
        updateRaceHud();
      }

      // Keep the camera behind the car in its local space, and smooth it.
      carRoot.updateMatrixWorld(true);
      const drivingCameraBlend = THREE.MathUtils.smoothstep(Math.abs(speed), 0, 5);
      activeCameraOffset.copy(idleCameraOffset).lerp(cameraLocalOffset, drivingCameraBlend);
      activeCameraLookTarget
        .copy(idleCameraLookTarget)
        .lerp(cameraLocalLookTarget, drivingCameraBlend);

      desiredCameraPosition
        .copy(activeCameraOffset)
        .applyQuaternion(carRoot.quaternion)
        .add(carRoot.position);

      desiredCameraLookTarget
        .copy(activeCameraLookTarget)
        .applyQuaternion(carRoot.quaternion)
        .add(carRoot.position);

      const cameraSmoothing = 1 - Math.exp(-18 * delta);

      camera.position.lerp(desiredCameraPosition, cameraSmoothing);

      const smoothedLookTarget = cameraLookTarget;
      smoothedLookTarget.lerp(desiredCameraLookTarget, cameraSmoothing);

      camera.lookAt(smoothedLookTarget);

      updateTracksideChunks();
      renderer.render(scene, camera);
    });

    // Cleanup
    return () => {
      ro.disconnect();

      renderer.setAnimationLoop(null);

      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      pressedKeys.clear();
      this.racePhase.set('loading');
      this.countdown.set(3);
      this.completedLaps.set(0);
      this.racePosition.set(1);
      this.trackStartFinishPoint.set({ x: 50, y: 50 });
      this.opponentMapPoints.set([]);

      scene.traverse((object) => {
        // GLTF car assets are cached by TrackService; don't dispose shared resources.
        let isCachedCarAsset = false;
        let parent: THREE.Object3D | null = object;
        while (parent) {
          if (cachedCarRoots.has(parent)) {
            isCachedCarAsset = true;
            break;
          }
          parent = parent.parent;
        }

        if (!isCachedCarAsset && (object instanceof THREE.Mesh || object instanceof THREE.Line)) {
          object.geometry.dispose();

          const materials = Array.isArray(object.material) ? object.material : [object.material];

          materials.forEach((material) => {
            if (material instanceof THREE.Material) {
              material.dispose();
            }
          });
        }
      });

      // Dispose grass texture
      grassTexture.dispose();

      // Dispose cloned asphalt texture
      if (asphaltMaterial.map) {
        asphaltMaterial.map.dispose();
      }

      renderer.dispose();
    };
  }
}
