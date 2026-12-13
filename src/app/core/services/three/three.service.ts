import type { Object3D, Scene, WebGLRenderer, PerspectiveCamera, Group, Vector3 } from 'three';

import type { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { CameraPosition, ThreeSceneConfig, ModelOptions } from '../../models/three';
import { Injectable } from '@angular/core';

@Injectable({
  providedIn: 'root',
})
export class ThreeSceneService {
  private THREE?: typeof import('three');

  private scene?: Scene;
  private renderer?: WebGLRenderer;
  private camera?: PerspectiveCamera;
  private controls?: OrbitControls;

  private pivot?: Group;
  private currentModel?: Object3D;

  private resizeObserver?: ResizeObserver;

  private cameraViews: Record<string, CameraPosition> = {
    default: [5, 2, 7],
    front: [0, 1.5, 9],
    rear: [0, 1.5, -9],
    left: [-9, 1.5, 0],
    right: [9, 1.5, 0],
    top: [0, 10, 0.01],
  };

  private targetPosition?: Vector3;
  private transitioning = false;
  private reducedMotion = false;

  private readonly config: Required<ThreeSceneConfig> = {
    cameraViews: this.cameraViews,
    initialCameraPosition: [5, 2, 7],
    cameraTarget: [0, 0.3, 0],
    cameraFov: 32,
    minCameraDistance: 5,
    maxCameraDistance: 14,
    modelFitSize: 3.5,
  };

  private initialized = false;

  async initialize(canvas: HTMLCanvasElement, config: ThreeSceneConfig = {}): Promise<void> {
    if (this.initialized) {
      return;
    }

    Object.assign(this.config, config);

    this.cameraViews = this.config.cameraViews;

    const THREE = await import('three');

    const { OrbitControls } = await import('three/addons/controls/OrbitControls.js');

    this.THREE = THREE;

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: true,
    });

    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;

    this.scene = new THREE.Scene();

    this.camera = new THREE.PerspectiveCamera(this.config.cameraFov, 1, 0.1, 100);

    this.camera.position.set(...this.config.initialCameraPosition);

    this.targetPosition = new THREE.Vector3(...this.config.initialCameraPosition);

    const cameraTarget = new THREE.Vector3(...this.config.cameraTarget);

    this.controls = new OrbitControls(this.camera, canvas);

    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.06;

    this.controls.enableRotate = true;
    this.controls.enableZoom = true;
    this.controls.enablePan = false;

    this.controls.minDistance = this.config.minCameraDistance;
    this.controls.maxDistance = this.config.maxCameraDistance;

    this.controls.minPolarAngle = 0.1;
    this.controls.maxPolarAngle = Math.PI - 0.1;

    this.controls.target.copy(cameraTarget);
    this.controls.update();

    this.scene.add(new THREE.HemisphereLight(0xffffff, 0x1a1c22, 1.5));

    const sun = new THREE.DirectionalLight(0xffffff, 3);

    sun.position.set(4, 6, 3);

    this.scene.add(sun);

    this.pivot = new THREE.Group();

    this.scene.add(this.pivot);

    this.controls.addEventListener('start', this.onControlStart);

    this.resizeObserver = new ResizeObserver(() => {
      this.resize(canvas);
    });

    this.resizeObserver.observe(canvas);

    this.resize(canvas);

    this.reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    this.renderer.setAnimationLoop(this.animate);

    this.initialized = true;
  }

  setModel(object: Object3D, options: ModelOptions = {}): Object3D {
    if (!this.THREE || !this.pivot) {
      throw new Error('ThreeSceneService has not been initialized.');
    }

    const THREE = this.THREE;

    // Clone the model so the service owns its model instance.
    const model = object.clone(true);

    model.rotation.y = options.rotationY ?? 0;

    // Preserve the original HeroScene model-fitting approach.
    const holder = new THREE.Group();

    holder.add(model);

    const box = new THREE.Box3().setFromObject(holder);
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());

    model.position.sub(center);

    const fitSize = options.fitSize ?? this.config.modelFitSize;

    // Scale the outer group, not the model directly.
    holder.scale.setScalar(fitSize / Math.max(size.x, size.y, size.z));

    if (this.currentModel) {
      this.pivot.remove(this.currentModel);
    }

    this.pivot.add(holder);

    this.currentModel = holder;

    this.resetCamera();

    return holder;
  }

  setCameraView(view: string): void {
    const position = this.cameraViews[view];

    if (!position || !this.targetPosition) {
      return;
    }

    this.targetPosition.set(...position);

    this.transitioning = true;
  }

  resetCamera(): void {
    this.setCameraView('default');
  }

  setCameraTarget(target: CameraPosition): void {
    if (!this.controls || !this.THREE) {
      return;
    }

    this.controls.target.set(...target);

    this.controls.update();
  }

  setCameraPosition(position: CameraPosition): void {
    if (!this.camera || !this.targetPosition) {
      return;
    }

    this.targetPosition.set(...position);

    this.transitioning = true;
  }

  private readonly onControlStart = (): void => {
    this.transitioning = false;
  };

  private resize(canvas: HTMLCanvasElement): void {
    if (!this.renderer || !this.camera) {
      return;
    }

    const width = canvas.clientWidth;
    const height = canvas.clientHeight;

    if (!width || !height) {
      return;
    }

    this.renderer.setSize(width, height, false);

    this.camera.aspect = width / height;

    this.camera.updateProjectionMatrix();
  }

  private readonly animate = (): void => {
    if (!this.renderer || !this.scene || !this.camera || !this.controls || !this.targetPosition) {
      return;
    }

    if (this.transitioning) {
      if (this.reducedMotion) {
        this.camera.position.copy(this.targetPosition);

        this.transitioning = false;
      } else {
        this.camera.position.lerp(this.targetPosition, 0.08);

        if (this.camera.position.distanceTo(this.targetPosition) < 0.01) {
          this.camera.position.copy(this.targetPosition);

          this.transitioning = false;
        }
      }
    }

    this.controls.update();

    this.renderer.render(this.scene, this.camera);
  };

  dispose(): void {
    if (!this.initialized) {
      return;
    }

    this.renderer?.setAnimationLoop(null);

    this.controls?.removeEventListener('start', this.onControlStart);

    this.controls?.dispose();

    this.resizeObserver?.disconnect();

    if (this.currentModel && this.pivot) {
      this.pivot.remove(this.currentModel);
    }

    this.currentModel = undefined;

    this.renderer?.dispose();

    this.renderer = undefined;
    this.camera = undefined;
    this.controls = undefined;
    this.scene = undefined;
    this.pivot = undefined;
    this.targetPosition = undefined;
    this.THREE = undefined;

    this.initialized = false;
  }
}
