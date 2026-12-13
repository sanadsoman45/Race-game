export type CameraView = 'default' | 'front' | 'rear' | 'left' | 'right' | 'top';

export type CameraPosition = [number, number, number];

export interface ThreeSceneConfig {
  cameraViews?: Record<string, CameraPosition>;
  initialCameraPosition?: CameraPosition;
  cameraTarget?: CameraPosition;
  cameraFov?: number;
  minCameraDistance?: number;
  maxCameraDistance?: number;
  modelFitSize?: number;
}

export interface ModelOptions {
  rotationY?: number;
  fitSize?: number;
}
