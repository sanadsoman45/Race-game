
import { Injectable } from '@angular/core';
import * as THREE from 'three';

@Injectable({
  providedIn: 'root',
})
export class CircuitEnvironmentService {
  private readonly environmentGroup = new THREE.Group();

  private readonly grassVariationMaterial =
    new THREE.MeshStandardMaterial({
      color: 0x96966d,
      roughness: 1,
    });

  private readonly gravelMaterial =
    new THREE.MeshStandardMaterial({
      color: 0xb8b3a4,
      roughness: 1,
    });

  private readonly concreteMaterial =
    new THREE.MeshStandardMaterial({
      color: 0x888888,
      roughness: 0.9,
    });

  private readonly steelMaterial =
    new THREE.MeshStandardMaterial({
      color: 0xb7bdc2,
      metalness: 0.65,
      roughness: 0.45,
    });

  private readonly darkMaterial =
    new THREE.MeshStandardMaterial({
      color: 0x252525,
      roughness: 0.8,
    });

  private readonly treeMaterial =
    new THREE.MeshStandardMaterial({
      color: 0x456b35,
      roughness: 0.9,
    });

  private readonly trunkMaterial =
    new THREE.MeshStandardMaterial({
      color: 0x60452f,
      roughness: 1,
    });

  private getPoint(
    centre: THREE.Vector3[],
    u: number,
  ): THREE.Vector3 {
    const index = THREE.MathUtils.clamp(
      Math.round(u * (centre.length - 1)),
      0,
      centre.length - 1,
    );

    return centre[index].clone();
  }

  private getNormal(
    tangentAt: (u: number) => THREE.Vector3,
    u: number,
  ): THREE.Vector3 {
    const tangent = tangentAt(u).clone();

    tangent.y = 0;

    if (tangent.lengthSq() < 0.0001) {
      return new THREE.Vector3(1, 0, 0);
    }

    tangent.normalize();

    return new THREE.Vector3(
      -tangent.z,
      0,
      tangent.x,
    );
  }

  private createRoadsideGroup(
    centre: THREE.Vector3[],
    tangentAt: (u: number) => THREE.Vector3,
    u: number,
    side: number,
    lateralOffset: number,
  ): THREE.Group {
    const point = this.getPoint(centre, u);

    const normal = this.getNormal(tangentAt, u);

    const group = new THREE.Group();

    group.position
      .copy(point)
      .addScaledVector(normal, side * lateralOffset);

    const tangent = tangentAt(u).clone();

    tangent.y = 0;
    tangent.normalize();

    group.rotation.y = Math.atan2(
      -tangent.x,
      -tangent.z,
    );

    return group;
  }

  private addBox(
    parent: THREE.Object3D,
    width: number,
    height: number,
    depth: number,
    material: THREE.Material,
    position: THREE.Vector3,
  ): THREE.Mesh {
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(width, height, depth),
      material,
    );

    mesh.position.copy(position);

    mesh.castShadow = true;
    mesh.receiveShadow = true;

    parent.add(mesh);

    return mesh;
  }

  // -------------------------------------------------------
  // 1. GRASS VARIATION
  // -------------------------------------------------------

  addGrassVariation(
    scene: THREE.Scene,
    centre: THREE.Vector3[],
    tangentAt: (u: number) => THREE.Vector3,
    trackWidth: number,
  ): void {
    if (centre.length < 3) return;

    const patchGeometry = new THREE.PlaneGeometry(
      3.5,
      3.5,
    );

    patchGeometry.rotateX(-Math.PI / 2);

    const patchCount = centre.length * 8;

    const patches = new THREE.InstancedMesh(
      patchGeometry,
      this.grassVariationMaterial,
      patchCount,
    );

    const dummy = new THREE.Object3D();

    let index = 0;

    for (let i = 0; i < centre.length; i++) {
      const u = i / (centre.length - 1);

      const point = this.getPoint(centre, u);

      const normal = this.getNormal(tangentAt, u);

      for (let j = 0; j < 8; j++) {
        const side = j % 2 === 0 ? -1 : 1;

        const distance =
          trackWidth / 2 +
          10 +
          Math.random() * 65;

        dummy.position
          .copy(point)
          .addScaledVector(
            normal,
            side * distance,
          );

        dummy.position.x +=
          (Math.random() - 0.5) * 18;

        dummy.position.z +=
          (Math.random() - 0.5) * 18;

        dummy.position.y = point.y + 0.02;

        dummy.rotation.y =
          Math.random() * Math.PI;

        const scale =
          0.5 + Math.random() * 1.5;

        dummy.scale.set(
          scale,
          1,
          scale,
        );

        dummy.updateMatrix();

        patches.setMatrixAt(index++, dummy.matrix);
      }
    }

    patches.instanceMatrix.needsUpdate = true;

    patches.receiveShadow = true;

    patches.name = 'grass-variation';

    this.environmentGroup.add(patches);

    scene.add(this.environmentGroup);
  }

  // -------------------------------------------------------
  // 2. GRAVEL RUNOFF
  // -------------------------------------------------------

  addGravelRunoff(
    scene: THREE.Scene,
    centre: THREE.Vector3[],
    tangentAt: (u: number) => THREE.Vector3,
    trackWidth: number,
    runoffWidth = 6,
  ): void {
    if (centre.length < 3) return;

    const geometry = new THREE.BufferGeometry();

    const positions: number[] = [];
    const indices: number[] = [];

    const halfTrack = trackWidth / 2;

    for (let side of [-1, 1]) {
      const sideStart = positions.length / 3;

      for (let i = 0; i < centre.length; i++) {
        const u = i / (centre.length - 1);

        const point = this.getPoint(centre, u);

        const normal = this.getNormal(tangentAt, u);

        const inner = point.clone().addScaledVector(
          normal,
          side * (halfTrack + 1.2),
        );

        const outer = point.clone().addScaledVector(
          normal,
          side * (halfTrack + runoffWidth),
        );

        positions.push(
          inner.x,
          inner.y + 0.015,
          inner.z,
        );

        positions.push(
          outer.x,
          outer.y + 0.015,
          outer.z,
        );
      }

      const segmentCount = centre.length - 1;

      for (let i = 0; i < segmentCount; i++) {
        const a = sideStart + i * 2;
        const b = a + 1;
        const c = a + 2;
        const d = a + 3;

        indices.push(
          a, c, b,
          b, c, d,
        );
      }
    }

    geometry.setAttribute(
      'position',
      new THREE.Float32BufferAttribute(
        positions,
        3,
      ),
    );

    geometry.setIndex(indices);

    geometry.computeVertexNormals();

    const gravel = new THREE.Mesh(
      geometry,
      this.gravelMaterial,
    );

    gravel.name = 'circuit-gravel-runoff';

    gravel.receiveShadow = true;

    this.environmentGroup.add(gravel);

    scene.add(this.environmentGroup);
  }

  // -------------------------------------------------------
  // 3. GRANDSTANDS
  // -------------------------------------------------------

 
addGrandstands(
  scene: THREE.Scene,
  centre: THREE.Vector3[],
  halfWidth: number,
): void {
  if (centre.length < 3) return;

  // Remove previous grandstands if the scene is rebuilt.
  const previous = scene.getObjectByName('circuit-grandstands');

  if (previous) {
    scene.remove(previous);
  }

  const grandstandGroup = new THREE.Group();
  grandstandGroup.name = 'circuit-grandstands';

  // ---------------------------------------------
  // CONFIGURATION
  // ---------------------------------------------

  const standLength = 24;
  const standDepth = 9;
  const standHeight = 7;

  const standSpacing = 180;

  // Position stands beyond the trackside safety barrier.
  const tracksideOffset = halfWidth + 11.0;

  const seatingRows = 8;
  const seatWidth = 0.72;
  const seatDepth = 0.42;
  const rowRise = 0.48;
  const rowDepth = 0.85;

  // ---------------------------------------------
  // MATERIALS
  // ---------------------------------------------

  const concreteMaterial = new THREE.MeshStandardMaterial({
    color: 0x999da2,
    roughness: 0.85,
    metalness: 0.05,
  });

  const seatRedMaterial = new THREE.MeshStandardMaterial({
    color: 0xb71924,
    roughness: 0.65,
  });

  const seatDarkMaterial = new THREE.MeshStandardMaterial({
    color: 0x34383d,
    roughness: 0.75,
  });

  const steelMaterial = new THREE.MeshStandardMaterial({
    color: 0xb5bec6,
    roughness: 0.35,
    metalness: 0.8,
  });

  const roofMaterial = new THREE.MeshStandardMaterial({
    color: 0xd5d9dd,
    roughness: 0.4,
    metalness: 0.65,
    side: THREE.DoubleSide,
  });

  const railingMaterial = new THREE.MeshStandardMaterial({
    color: 0x737c85,
    roughness: 0.35,
    metalness: 0.8,
  });

  // ---------------------------------------------
  // REUSABLE BOX BUILDER
  // ---------------------------------------------

  const addBox = (
    parent: THREE.Object3D,
    width: number,
    height: number,
    depth: number,
    x: number,
    y: number,
    z: number,
    material: THREE.Material,
  ): THREE.Mesh => {
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(width, height, depth),
      material,
    );

    mesh.position.set(x, y, z);

    mesh.castShadow = true;
    mesh.receiveShadow = true;

    parent.add(mesh);

    return mesh;
  };

  // ---------------------------------------------
  // STEEL SUPPORT BUILDER
  // ---------------------------------------------

  const addBeam = (
    parent: THREE.Object3D,
    start: THREE.Vector3,
    end: THREE.Vector3,
    radius: number,
    material: THREE.Material,
  ): THREE.Mesh => {
    const direction = new THREE.Vector3()
      .subVectors(end, start);

    const length = direction.length();

    const mesh = new THREE.Mesh(
      new THREE.CylinderGeometry(
        radius,
        radius,
        length,
        8,
      ),
      material,
    );

    mesh.position
      .copy(start)
      .add(end)
      .multiplyScalar(0.5);

    mesh.quaternion.setFromUnitVectors(
      new THREE.Vector3(0, 1, 0),
      direction.normalize(),
    );

    mesh.castShadow = true;
    mesh.receiveShadow = true;

    parent.add(mesh);

    return mesh;
  };

  // ---------------------------------------------
  // BUILD ONE GRANDSTAND
  // ---------------------------------------------

  const buildGrandstand = (): THREE.Group => {
    const stand = new THREE.Group();
    stand.name = 'grandstand-module';

    // Concrete base.
    addBox(
      stand,
      standLength,
      0.45,
      standDepth,
      0,
      0.225,
      standDepth / 2,
      concreteMaterial,
    );

    // -------------------------------------------
    // TIERED SEATING
    // -------------------------------------------

    for (let row = 0; row < seatingRows; row++) {
      const rowY = 0.45 + row * rowRise;

      const rowZ = 1.0 + row * rowDepth;

      // Concrete stepped platform.
      addBox(
        stand,
        standLength,
        0.32,
        rowDepth,
        0,
        rowY + 0.16,
        rowZ,
        concreteMaterial,
      );

      // Seats distributed across the row.
      const seatsPerRow = 28;

      const seatSpacing =
        standLength / seatsPerRow;

      for (
        let seatIndex = 0;
        seatIndex < seatsPerRow;
        seatIndex++
      ) {
        const seatX =
          -standLength / 2 +
          seatSpacing * seatIndex +
          seatSpacing / 2;

        // Alternate seat colours.
        const seatMaterial =
          (seatIndex + row) % 7 === 0
            ? seatDarkMaterial
            : seatRedMaterial;

        // Seat base.
        addBox(
          stand,
          seatWidth,
          0.12,
          seatDepth,
          seatX,
          rowY + 0.40,
          rowZ - 0.12,
          seatMaterial,
        );

        // Seat backrest.
        addBox(
          stand,
          seatWidth,
          0.42,
          0.10,
          seatX,
          rowY + 0.64,
          rowZ + 0.10,
          seatMaterial,
        );
      }
    }

    // -------------------------------------------
    // REAR WALKWAY
    // -------------------------------------------

    addBox(
      stand,
      standLength,
      0.30,
      0.8,
      0,
      standHeight - 0.15,
      standDepth - 0.3,
      concreteMaterial,
    );

    // -------------------------------------------
    // ROOF SUPPORT COLUMNS
    // -------------------------------------------

    const columnPositions = [
      -standLength / 2 + 1.0,
      -standLength / 4,
      0,
      standLength / 4,
      standLength / 2 - 1.0,
    ];

    columnPositions.forEach((x) => {
      const frontStart = new THREE.Vector3(
        x,
        0.45,
        0.5,
      );

      const frontEnd = new THREE.Vector3(
        x,
        standHeight + 1.5,
        0.5,
      );

      addBeam(
        stand,
        frontStart,
        frontEnd,
        0.12,
        steelMaterial,
      );

      // Rear support column.
      const rearStart = new THREE.Vector3(
        x,
        0.45,
        standDepth - 0.5,
      );

      const rearEnd = new THREE.Vector3(
        x,
        standHeight + 1.5,
        standDepth - 0.5,
      );

      addBeam(
        stand,
        rearStart,
        rearEnd,
        0.12,
        steelMaterial,
      );

      // Diagonal roof support.
      addBeam(
        stand,
        new THREE.Vector3(
          x,
          standHeight * 0.55,
          0.5,
        ),
        new THREE.Vector3(
          x,
          standHeight + 1.5,
          standDepth - 0.5,
        ),
        0.075,
        steelMaterial,
      );
    });

    // -------------------------------------------
    // SLOPED METALLIC ROOF
    // -------------------------------------------

    const roof = new THREE.Mesh(
      new THREE.BoxGeometry(
        standLength + 2,
        0.25,
        standDepth + 1.5,
      ),
      roofMaterial,
    );

    roof.position.set(
      0,
      standHeight + 1.65,
      standDepth / 2,
    );

    // Slightly slope the canopy.
    roof.rotation.x = -0.08;

    roof.castShadow = true;
    roof.receiveShadow = true;

    stand.add(roof);

    // -------------------------------------------
    // FRONT RAILING
    // -------------------------------------------

    const railingHeight = 1.0;

    const railingY = 0.9;

    addBeam(
      stand,
      new THREE.Vector3(
        -standLength / 2,
        railingY,
        0.15,
      ),
      new THREE.Vector3(
        standLength / 2,
        railingY,
        0.15,
      ),
      0.035,
      railingMaterial,
    );

    // -------------------------------------------
    // SIDE RAILINGS
    // -------------------------------------------

    [-1, 1].forEach((side) => {
      const sideX =
        side * (standLength / 2 - 0.3);

      for (let row = 0; row < seatingRows; row++) {
        const rowY =
          0.45 + row * rowRise;

        const rowZ =
          1.0 + row * rowDepth;

        addBeam(
          stand,
          new THREE.Vector3(
            sideX,
            rowY + railingHeight,
            rowZ,
          ),
          new THREE.Vector3(
            sideX,
            rowY + railingHeight,
            rowZ + rowDepth,
          ),
          0.035,
          railingMaterial,
        );
      }
    });

    return stand;
  };

  // ---------------------------------------------
  // CENTERLINE DISTANCE SAMPLING
  // ---------------------------------------------

  const cumulativeDistances: number[] = [0];

  let totalLength = 0;

  for (let i = 1; i <= centre.length; i++) {
    const current = i % centre.length;
    const previous = (i - 1) % centre.length;

    totalLength += centre[current].distanceTo(
      centre[previous],
    );

    cumulativeDistances.push(totalLength);
  }

  if (totalLength <= 0) return;

  // Get a centerline point at a distance.
  const getPointAtDistance = (
    distance: number,
  ): THREE.Vector3 => {
    const wrappedDistance =
      THREE.MathUtils.euclideanModulo(
        distance,
        totalLength,
      );

    let index = 0;

    while (
      index < centre.length - 1 &&
      cumulativeDistances[index + 1] <
        wrappedDistance
    ) {
      index++;
    }

    const startDistance =
      cumulativeDistances[index];

    const endDistance =
      cumulativeDistances[index + 1];

    const segmentLength =
      endDistance - startDistance;

    const alpha =
      segmentLength > 0
        ? (wrappedDistance - startDistance) /
          segmentLength
        : 0;

    return centre[index].clone().lerp(
      centre[(index + 1) % centre.length],
      alpha,
    );
  };

  // ---------------------------------------------
  // PLACE GRANDSTANDS ON BOTH SIDES
  // ---------------------------------------------

  for (
    let distance = 90;
    distance < totalLength;
    distance += standSpacing
  ) {
    const point = getPointAtDistance(distance);

    // Calculate local tangent.
    const tangent = getPointAtDistance(
      distance + 2,
    ).sub(
      getPointAtDistance(distance - 2),
    );

    tangent.y = 0;

    if (tangent.lengthSq() < 0.0001) {
      continue;
    }

    tangent.normalize();

    // Left-side normal.
    const leftNormal = new THREE.Vector3(
      -tangent.z,
      0,
      tangent.x,
    );

    const rotationY = Math.atan2(
      -tangent.z,
      tangent.x,
    );

    // -------------------------------------------
    // LEFT AND RIGHT GRANDSTANDS
    // -------------------------------------------

    [-1, 1].forEach((side) => {
      const outwardNormal =
        leftNormal.clone().multiplyScalar(side);

      const stand = buildGrandstand();

      // Rotate stand to align with track tangent.
      stand.rotation.y =
        rotationY + (side === -1 ? Math.PI : 0);

      // Position outside the safety barrier.
      stand.position.copy(point).addScaledVector(
        outwardNormal,
        tracksideOffset + standDepth / 2,
      );

      stand.position.y = point.y;

      grandstandGroup.add(stand);
    });
  }

  scene.add(grandstandGroup);

  console.log('[Grandstands] Created:', {
    circuitLength: totalLength,
    spacing: standSpacing,
    standLength,
    standDepth,
    stands: grandstandGroup.children.length,
  });
}


  // -------------------------------------------------------
  // 4. PIT BUILDINGS
  // -------------------------------------------------------

  addPitBuildings(
    scene: THREE.Scene,
    centre: THREE.Vector3[],
    tangentAt: (u: number) => THREE.Vector3,
    trackWidth: number,
    u = 0.02,
  ): void {
    const building = this.createRoadsideGroup(
      centre,
      tangentAt,
      u,
      1,
      trackWidth / 2 + 32,
    );

    building.name = 'pit-building';

    const buildingWidth = 60;
    const buildingHeight = 12;
    const buildingDepth = 22;

    // Main structure
    this.addBox(
      building,
      buildingWidth,
      buildingHeight,
      buildingDepth,
      this.concreteMaterial,
      new THREE.Vector3(
        0,
        buildingHeight / 2,
        0,
      ),
    );

    // Roof
    this.addBox(
      building,
      buildingWidth + 2,
      0.8,
      buildingDepth + 2,
      this.steelMaterial,
      new THREE.Vector3(
        0,
        buildingHeight + 0.4,
        0,
      ),
    );

    // Garage doors
    const garageCount = 6;

    const garageWidth = 8;

    for (let i = 0; i < garageCount; i++) {
      const x =
        -buildingWidth / 2 +
        garageWidth / 2 +
        i * garageWidth + 1;

      this.addBox(
        building,
        garageWidth - 0.4,
        7,
        0.3,
        this.darkMaterial,
        new THREE.Vector3(
          x,
          4,
          buildingDepth / 2 + 0.2,
        ),
      );
    }

    // Glass upper floor
    const glassMaterial =
      new THREE.MeshStandardMaterial({
        color: 0x8bc7d9,
        metalness: 0.25,
        roughness: 0.15,
        transparent: true,
        opacity: 0.65,
      });

    this.addBox(
      building,
      buildingWidth - 2,
      3,
      0.25,
      glassMaterial,
      new THREE.Vector3(
        0,
        10,
        buildingDepth / 2 + 0.2,
      ),
    );

    this.environmentGroup.add(building);

    scene.add(this.environmentGroup);
  }

  // -------------------------------------------------------
  // 5. TRACKSIDE VEGETATION
  // -------------------------------------------------------

  addTracksideVegetation(
    scene: THREE.Scene,
    centre: THREE.Vector3[],
    tangentAt: (u: number) => THREE.Vector3,
    trackWidth: number,
  ): void {
    if (centre.length < 3) return;

    const treeGeometry =
      new THREE.ConeGeometry(2.2, 8, 6);

    const trunkGeometry =
      new THREE.CylinderGeometry(
        0.35,
        0.5,
        3,
        6,
      );

    const treeCount = centre.length * 2;

    const trees = new THREE.InstancedMesh(
      treeGeometry,
      this.treeMaterial,
      treeCount,
    );

    const trunks = new THREE.InstancedMesh(
      trunkGeometry,
      this.trunkMaterial,
      treeCount,
    );

    const dummy = new THREE.Object3D();

    let index = 0;

    for (let i = 0; i < centre.length; i += 2) {
      const u = i / (centre.length - 1);

      const point = this.getPoint(centre, u);

      const normal = this.getNormal(tangentAt, u);

      for (const side of [-1, 1]) {
        const distance =
          trackWidth / 2 +
          35 +
          Math.random() * 30;

        dummy.position
          .copy(point)
          .addScaledVector(normal, side * distance);

        dummy.position.y = point.y + 4;

        const scale =
          0.7 + Math.random() * 1.2;

        dummy.scale.set(
          scale,
          scale,
          scale,
        );

        dummy.rotation.y =
          Math.random() * Math.PI;

        dummy.updateMatrix();

        trees.setMatrixAt(index, dummy.matrix);

        dummy.position.y = point.y + 1.5;

        dummy.scale.set(
          scale,
          scale,
          scale,
        );

        dummy.updateMatrix();

        trunks.setMatrixAt(index, dummy.matrix);

        index++;
      }
    }

    trees.count = index;

    trunks.count = index;

    trees.instanceMatrix.needsUpdate = true;

    trunks.instanceMatrix.needsUpdate = true;

    trees.name = 'trackside-trees';

    trunks.name = 'trackside-tree-trunks';

    this.environmentGroup.add(trees);

    this.environmentGroup.add(trunks);

    scene.add(this.environmentGroup);
  }

  // -------------------------------------------------------
  // 6. CIRCUIT FLOODLIGHTS
  // -------------------------------------------------------

  addCircuitFloodlights(
    scene: THREE.Scene,
    centre: THREE.Vector3[],
    tangentAt: (u: number) => THREE.Vector3,
    trackWidth: number,
    interval = 8,
  ): void {
    if (centre.length < 3) return;

    const lightCount =
      Math.ceil(centre.length / interval) * 2;

    const poleGeometry =
      new THREE.CylinderGeometry(
        0.12,
        0.2,
        18,
        8,
      );

    const lampGeometry =
      new THREE.BoxGeometry(
        2,
        0.4,
        1,
      );

    const poles = new THREE.InstancedMesh(
      poleGeometry,
      this.steelMaterial,
      lightCount,
    );

    const lamps = new THREE.InstancedMesh(
      lampGeometry,
      new THREE.MeshStandardMaterial({
        color: 0xf4f0d4,
        emissive: 0xffe7a3,
        emissiveIntensity: 1.5,
      }),
      lightCount,
    );

    const dummy = new THREE.Object3D();

    let index = 0;

    for (
      let i = 0;
      i < centre.length;
      i += interval
    ) {
      const u = i / (centre.length - 1);

      const point = this.getPoint(centre, u);

      const normal = this.getNormal(tangentAt, u);

      for (const side of [-1, 1]) {
        const distance =
          trackWidth / 2 + 14;

        const position = point.clone().addScaledVector(
          normal,
          side * distance,
        );

        dummy.position.set(
          position.x,
          point.y + 9,
          position.z,
        );

        dummy.rotation.set(0, 0, 0);

        dummy.updateMatrix();

        poles.setMatrixAt(index, dummy.matrix);

        dummy.position.y = point.y + 18;

        dummy.scale.set(
          1,
          1,
          1,
        );

        dummy.updateMatrix();

        lamps.setMatrixAt(index, dummy.matrix);

        index++;
      }
    }

    poles.count = index;

    lamps.count = index;

    poles.instanceMatrix.needsUpdate = true;

    lamps.instanceMatrix.needsUpdate = true;

    poles.name = 'circuit-floodlight-poles';

    lamps.name = 'circuit-floodlight-lamps';

    this.environmentGroup.add(poles);

    this.environmentGroup.add(lamps);

    scene.add(this.environmentGroup);
  }

  // -------------------------------------------------------
  // CLEANUP
  // -------------------------------------------------------

  clearEnvironment(): void {
    this.environmentGroup.traverse((object) => {
      if (object instanceof THREE.Mesh) {
        object.geometry.dispose();
      }
    });

    this.environmentGroup.clear();
  }
}
