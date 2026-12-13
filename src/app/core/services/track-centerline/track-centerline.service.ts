import { CatmullRomCurve3, Vector3 } from "three";
import { TrackData } from "../../models/track";

export class TrackCenterline {
  readonly curve: CatmullRomCurve3;
  readonly length: number;

  constructor(readonly data: TrackData) {
    this.curve = new CatmullRomCurve3(
      data.points.map(([x, z]) => new Vector3(x, 0, z)),
      data.closed,
      'centripetal',
    );
    this.curve.arcLengthDivisions = 2000;
    this.length = this.curve.getLength();
  }

  pointAt(u: number): Vector3 {
    return this.curve.getPointAt(((u % 1) + 1) % 1);
  }

  tangentAt(u: number): Vector3 {
    return this.curve.getTangentAt(((u % 1) + 1) % 1);
  }

  samples(count: number): Vector3[] {
    return this.curve.getSpacedPoints(count);
  }
}