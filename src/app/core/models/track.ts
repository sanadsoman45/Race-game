import { CatmullRomCurve3, Vector3 } from 'three';

export interface TrackData {
  name: string;
  trackWidth: number;
  closed: boolean;
  sectors: number[];
  points: [number, number][];
}
