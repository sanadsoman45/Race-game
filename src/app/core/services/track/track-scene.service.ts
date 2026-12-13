import { Injectable } from '@angular/core';
import * as THREE from 'three';
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js';

/** Builds the static road, kerbs, runoff and trackside boundary. */
@Injectable({ providedIn: 'root' })
export class TrackSceneService {
  createTracksideChunk(
    centre: THREE.Vector3[],
    startIndex: number,
    segmentCount: number,
    halfWidth: number,
  ): THREE.Group {
    const chunk = new THREE.Group();
    const chunkIndex = Math.floor(startIndex / 32);
    const barrierGeometry = new THREE.BoxGeometry(1, 0.9, 0.8);
    const barrierMaterial = new THREE.MeshStandardMaterial({
      color: 0x999999,
      roughness: 0.9,
    });
    const barriers = new THREE.InstancedMesh(
      barrierGeometry,
      barrierMaterial,
      segmentCount * 2,
    );
    const kerbGeometry = new THREE.BoxGeometry(1, 0.12, 0.72);
    const kerbMaterial = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.78,
    });
    const kerbs = new THREE.InstancedMesh(
      kerbGeometry,
      kerbMaterial,
      segmentCount * 2,
    );
    const netGeometry = new THREE.PlaneGeometry(1, 6, 12, 24);
    const netMaterial = new THREE.MeshStandardMaterial({
      color: 0x333333,
      roughness: 0.85,
      wireframe: true,
      side: THREE.DoubleSide,
    });
    const nets = new THREE.InstancedMesh(
      netGeometry,
      netMaterial,
      segmentCount * 2,
    );
    const treeGeometry = new THREE.ConeGeometry(2.2, 8, 6);
    const treeMaterial = new THREE.MeshStandardMaterial({
      color: 0x456b35,
      roughness: 0.9,
    });
    const trees = new THREE.InstancedMesh(
      treeGeometry,
      treeMaterial,
      Math.ceil(segmentCount / 4) * 2,
    );
    const trunkGeometry = new THREE.CylinderGeometry(0.35, 0.5, 3, 6);
    const trunkMaterial = new THREE.MeshStandardMaterial({
      color: 0x60452f,
      roughness: 1,
    });
    const trunks = new THREE.InstancedMesh(
      trunkGeometry,
      trunkMaterial,
      Math.ceil(segmentCount / 4) * 2,
    );
    const poleGeometry = new THREE.CylinderGeometry(0.12, 0.2, 18, 8);
    const poleMaterial = new THREE.MeshStandardMaterial({
      color: 0xb7bdc2,
      metalness: 0.65,
      roughness: 0.45,
    });
    const poles = new THREE.InstancedMesh(
      poleGeometry,
      poleMaterial,
      Math.ceil(segmentCount / 8) * 2,
    );
    const lampGeometry = new THREE.BoxGeometry(2, 0.4, 1);
    const lampMaterial = new THREE.MeshStandardMaterial({
      color: 0xf4f0d4,
      emissive: 0xffe7a3,
      emissiveIntensity: 1.5,
    });
    const lamps = new THREE.InstancedMesh(
      lampGeometry,
      lampMaterial,
      Math.ceil(segmentCount / 8) * 2,
    );
    const treeDummy = new THREE.Object3D();
    const dummy = new THREE.Object3D();
    const direction = new THREE.Vector3();
    const normal = new THREE.Vector3();
    const xAxis = new THREE.Vector3(1, 0, 0);
    let barrierIndex = 0;
    let kerbIndex = 0;
    let netIndex = 0;
    let treeIndex = 0;
    let poleIndex = 0;
    const treeScale = 1;

    for (let offset = 0; offset < segmentCount; offset++) {
      const index = (startIndex + offset) % centre.length;
      const next = (index + 1) % centre.length;
      direction.subVectors(centre[next], centre[index]);
      direction.y = 0;
      const length = direction.length();
      if (length < 0.01) continue;

      direction.normalize();
      normal.set(-direction.z, 0, direction.x);
      const midpoint = centre[index].clone().add(centre[next]).multiplyScalar(0.5);
      dummy.quaternion.setFromUnitVectors(xAxis, direction);
      const sampleNumber = startIndex + offset;

      for (const side of [-1, 1]) {
        dummy.position
          .copy(midpoint)
          .addScaledVector(normal, side * (halfWidth + 0.22));
        dummy.position.y += 0.11;
        dummy.scale.set(length * 1.01, 1, 1);
        dummy.updateMatrix();
        kerbs.setMatrixAt(kerbIndex, dummy.matrix);
        kerbs.setColorAt(
          kerbIndex++,
          new THREE.Color(Math.floor(index / 2) % 2 === 0 ? 0xd8443f : 0xf0eee8),
        );

        dummy.position
          .copy(midpoint)
          .addScaledVector(normal, side * (halfWidth + 3));
        dummy.position.y = midpoint.y + 0.45;
        dummy.scale.set(length * 0.92, 1, 1);
        dummy.updateMatrix();
        barriers.setMatrixAt(barrierIndex++, dummy.matrix);

        dummy.position
          .copy(midpoint)
          .addScaledVector(normal, side * (halfWidth + 5.4));
        dummy.position.y = midpoint.y + 3.5;
        dummy.scale.set(length, 1, 1);
        dummy.updateMatrix();
        nets.setMatrixAt(netIndex++, dummy.matrix);

        if (sampleNumber % 4 === 0) {
          const treeOffset = halfWidth + 35 + (sampleNumber % 3) * 8;
          treeDummy.position
            .copy(midpoint)
            .addScaledVector(normal, side * treeOffset);
          treeDummy.position.y = midpoint.y + 4;
          treeDummy.scale.setScalar(treeScale);
          treeDummy.rotation.y = (sampleNumber * 2.399) % (Math.PI * 2);
          treeDummy.updateMatrix();
          trees.setMatrixAt(treeIndex, treeDummy.matrix);

          treeDummy.position.y = midpoint.y + 1.5;
          trunks.setMatrixAt(treeIndex++, treeDummy.matrix);
        }

        if (sampleNumber % 8 === 0) {
          const lightPosition = midpoint
            .clone()
            .addScaledVector(normal, side * (halfWidth + 14));
          dummy.position.set(lightPosition.x, midpoint.y + 9, lightPosition.z);
          dummy.rotation.set(0, 0, 0);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          poles.setMatrixAt(poleIndex, dummy.matrix);
          dummy.position.y = midpoint.y + 18;
          dummy.updateMatrix();
          lamps.setMatrixAt(poleIndex++, dummy.matrix);
        }
      }
    }

    kerbs.count = kerbIndex;
    kerbs.instanceMatrix.needsUpdate = true;
    if (kerbs.instanceColor) kerbs.instanceColor.needsUpdate = true;
    barriers.count = barrierIndex;
    barriers.instanceMatrix.needsUpdate = true;
    nets.count = netIndex;
    nets.instanceMatrix.needsUpdate = true;
    trees.count = treeIndex;
    trees.instanceMatrix.needsUpdate = true;
    trunks.count = treeIndex;
    trunks.instanceMatrix.needsUpdate = true;
    poles.count = poleIndex;
    poles.instanceMatrix.needsUpdate = true;
    lamps.count = poleIndex;
    lamps.instanceMatrix.needsUpdate = true;
    chunk.add(kerbs, barriers, nets, trees, trunks, poles, lamps);

    if (chunkIndex % 5 === 0) {
      const index = startIndex % centre.length;
      const next = (index + Math.min(segmentCount, 8)) % centre.length;
      direction.subVectors(centre[next], centre[index]);
      direction.y = 0;
      if (direction.lengthSq() > 0) {
        direction.normalize();
        normal.set(-direction.z, 0, direction.x);
        const stand = this.createGrandstand();
        stand.position
          .copy(centre[index])
          .addScaledVector(normal, halfWidth + 13);
        stand.rotation.y = Math.atan2(-direction.z, direction.x);
        chunk.add(stand);
      }
    }

    return chunk;
  }

  private createGrandstand(): THREE.Group {
    const stand = new THREE.Group();
    const concrete = new THREE.MeshStandardMaterial({
      color: 0x999da2,
      roughness: 0.85,
    });
    const roofMaterial = new THREE.MeshStandardMaterial({
      color: 0xd5d9dd,
      roughness: 0.4,
      metalness: 0.65,
      side: THREE.DoubleSide,
    });
    const seatMaterial = new THREE.MeshStandardMaterial({
      color: 0xb71924,
      roughness: 0.65,
    });
    const darkSeatMaterial = new THREE.MeshStandardMaterial({
      color: 0x34383d,
      roughness: 0.75,
    });
    const platform = new THREE.Mesh(new THREE.BoxGeometry(24, 0.45, 9), concrete);
    platform.position.set(0, 0.225, 4.5);
    stand.add(platform);

    const rowGeometry = new THREE.BoxGeometry(24, 0.32, 0.85);
    const rows = new THREE.InstancedMesh(rowGeometry, concrete, 8);
    const seatGeometry = new THREE.BoxGeometry(0.72, 0.42, 0.42);
    const seats = new THREE.InstancedMesh(seatGeometry, seatMaterial, 8 * 28);
    const darkSeats = new THREE.InstancedMesh(
      seatGeometry,
      darkSeatMaterial,
      8 * 4,
    );
    const dummy = new THREE.Object3D();
    let seatIndex = 0;
    let darkSeatIndex = 0;

    for (let row = 0; row < 8; row++) {
      const rowY = 0.61 + row * 0.48;
      const rowZ = 1 + row * 0.85;
      dummy.position.set(0, 0.45 + row * 0.48, rowZ);
      dummy.updateMatrix();
      rows.setMatrixAt(row, dummy.matrix);

      for (let seat = 0; seat < 28; seat++) {
        const x = -12 + (seat + 0.5) * (24 / 28);
        dummy.position.set(x, rowY + 0.24, rowZ);
        dummy.updateMatrix();
        if ((seat + row) % 7 === 0) {
          darkSeats.setMatrixAt(darkSeatIndex++, dummy.matrix);
        } else {
          seats.setMatrixAt(seatIndex++, dummy.matrix);
        }
      }
    }

    seats.count = seatIndex;
    darkSeats.count = darkSeatIndex;
    rows.instanceMatrix.needsUpdate = true;
    seats.instanceMatrix.needsUpdate = true;
    darkSeats.instanceMatrix.needsUpdate = true;
    stand.add(rows, seats, darkSeats);

    const roof = new THREE.Mesh(
      new THREE.BoxGeometry(26, 0.25, 10.5),
      roofMaterial,
    );
    roof.position.set(0, 9.15, 4.5);
    roof.rotation.x = -0.08;
    stand.add(roof);

    const supportGeometry = new THREE.CylinderGeometry(0.12, 0.12, 9, 8);
    const supportMaterial = new THREE.MeshStandardMaterial({
      color: 0xb5bec6,
      metalness: 0.8,
      roughness: 0.35,
    });
    const supports = new THREE.InstancedMesh(supportGeometry, supportMaterial, 6);
    for (let i = 0; i < 6; i++) {
      dummy.position.set(-11 + i * 4.4, 4.5, 8.5);
      dummy.updateMatrix();
      supports.setMatrixAt(i, dummy.matrix);
    }
    supports.instanceMatrix.needsUpdate = true;
    stand.add(supports);
    return stand;
  }

  extractAsphaltMaterial(gltf: GLTF): THREE.MeshStandardMaterial {
    let asphaltMaterial: THREE.MeshStandardMaterial | undefined;

    gltf.scene.traverse((object) => {
      if (!(object instanceof THREE.Mesh) || asphaltMaterial) return;
      const materials = Array.isArray(object.material) ? object.material : [object.material];
      const material = materials.find(
        (mat) => mat instanceof THREE.MeshStandardMaterial && !!mat.map,
      );
      if (material instanceof THREE.MeshStandardMaterial) asphaltMaterial = material;
    });

    if (!asphaltMaterial) {
      gltf.scene.traverse((object) => {
        if (!(object instanceof THREE.Mesh) || asphaltMaterial) return;
        const materials = Array.isArray(object.material) ? object.material : [object.material];
        const material = materials.find((mat) => mat instanceof THREE.MeshStandardMaterial);
        if (material instanceof THREE.MeshStandardMaterial) asphaltMaterial = material;
      });
    }

    if (!asphaltMaterial) throw new Error('No MeshStandardMaterial found in asphalt GLB');

    const material = asphaltMaterial.clone();
    if (material.map) {
      material.map = material.map.clone();
      material.map.wrapS = THREE.RepeatWrapping;
      material.map.wrapT = THREE.RepeatWrapping;
      material.map.colorSpace = THREE.SRGBColorSpace;
      material.map.needsUpdate = true;
      material.color.set(0xffffff);
    }
    material.side = THREE.DoubleSide;
    return material;
  }

  /**
   * Places the concrete boundary asset along the LEFT side of the circuit only.
   * The GLB source transform is baked into geometry; each clone is aligned to
   * the local centerline tangent and spaced by the measured segment length.
   */

  private filterBoundaryAsset(assetRoot: THREE.Group): void {
    const unwantedObjects = [
      // Unwanted concrete wall / block
      'barrier_concrete_barrier_concrete_0',

      // Advertising banners
      'barrier_concrete_fanatec_banner_0',
      'barrier_concrete001_pirreli_banner_0',
      'barrier_concrete002_rolex_banner_0',
    ];

    unwantedObjects.forEach((name) => {
      const object = assetRoot.getObjectByName(name);

      if (object?.parent) {
        object.parent.remove(object);

        console.log(`[Boundary] Removed: ${name}`);
      }
    });
  }

  addProceduralTrackSafetyBarrier(
    scene: THREE.Scene,
    centre: THREE.Vector3[],
    halfWidth: number,
  ): void {
    if (centre.length < 3) return;

    // ---------------------------------------------
    // CONFIGURATION
    // ---------------------------------------------

    const blockLength = 3.5;
    const blockHeight = 1.2;
    const blockDepth = 0.8;
    const blockGap = 0.05;

    const kerbWidth = 0.72;
    const safetyGap = 1.0;

    const fenceHeight = 6.0;
    const fencePostSpacing = 4.0;
    const fencePostRadius = 0.08;
    const fenceThickness = 0.04;

    const sides: (-1 | 1)[] = [-1, 1];

    // ---------------------------------------------
    // MATERIALS
    // ---------------------------------------------

    const concreteMaterial = new THREE.MeshStandardMaterial({
      color: 0x999999,
      roughness: 0.9,
      metalness: 0.0,
    });

    const fencePostMaterial = new THREE.MeshStandardMaterial({
      color: 0x444444,
      roughness: 0.65,
      metalness: 0.6,
    });

    const netMaterial = new THREE.MeshStandardMaterial({
      color: 0x333333,
      roughness: 0.85,
      metalness: 0.2,
      wireframe: true,
      side: THREE.DoubleSide,
    });

    // ---------------------------------------------
    // CUMULATIVE CENTERLINE DISTANCES
    // ---------------------------------------------

    const cumulativeDistances: number[] = [0];

    let totalLength = 0;

    for (let i = 1; i <= centre.length; i++) {
      const current = i % centre.length;
      const previous = (i - 1) % centre.length;

      totalLength += centre[current].distanceTo(centre[previous]);

      cumulativeDistances.push(totalLength);
    }

    if (totalLength <= 0) return;

    // ---------------------------------------------
    // SAMPLE POINT ALONG CLOSED CIRCUIT
    // ---------------------------------------------

    const getPointAtDistance = (distance: number): THREE.Vector3 => {
      const wrappedDistance = THREE.MathUtils.euclideanModulo(distance, totalLength);

      let index = 0;

      while (index < centre.length - 1 && cumulativeDistances[index + 1] < wrappedDistance) {
        index++;
      }

      const startDistance = cumulativeDistances[index];

      const endDistance = cumulativeDistances[index + 1];

      const segmentLength = endDistance - startDistance;

      const alpha = segmentLength > 0 ? (wrappedDistance - startDistance) / segmentLength : 0;

      return centre[index].clone().lerp(centre[(index + 1) % centre.length], alpha);
    };

    // ---------------------------------------------
    // LOCAL TANGENT
    // ---------------------------------------------

    const getTangentAtDistance = (distance: number): THREE.Vector3 => {
      const sampleDistance = 1.0;

      const before = getPointAtDistance(distance - sampleDistance);

      const after = getPointAtDistance(distance + sampleDistance);

      const tangent = after.sub(before);

      tangent.y = 0;

      return tangent.normalize();
    };

    // ---------------------------------------------
    // CREATE BARRIER AND NET ON BOTH SIDES
    // ---------------------------------------------

    for (const side of sides) {
      const outwardNormal = (tangent: THREE.Vector3): THREE.Vector3 => {
        return new THREE.Vector3(-tangent.z, 0, tangent.x).multiplyScalar(side);
      };

      const barrierOffset = halfWidth + kerbWidth + safetyGap + blockDepth / 2;

      const fenceOffset = barrierOffset + blockDepth / 2 + fenceThickness / 2;

      // -------------------------------------------
      // CONCRETE BARRIER BLOCKS
      // -------------------------------------------

      const barrierGeometry = new THREE.BoxGeometry(
        blockLength - blockGap,
        blockHeight,
        blockDepth,
      );

      for (let distance = 0; distance < totalLength; distance += blockLength) {
        const point = getPointAtDistance(distance);

        const tangent = getTangentAtDistance(distance);

        const normal = outwardNormal(tangent);

        const block = new THREE.Mesh(barrierGeometry, concreteMaterial);

        const yaw = Math.atan2(-tangent.z, tangent.x);

        block.rotation.y = yaw;

        block.position.copy(point).addScaledVector(normal, barrierOffset);

        block.position.y = point.y + blockHeight / 2;

        block.castShadow = true;
        block.receiveShadow = true;

        scene.add(block);
      }

      // -------------------------------------------
      // CATCH FENCE NETTING
      // -------------------------------------------

      const netSegmentLength = fencePostSpacing;

      const netGeometry = new THREE.PlaneGeometry(netSegmentLength, fenceHeight, 12, 24);

      for (let distance = 0; distance < totalLength; distance += netSegmentLength) {
        const point = getPointAtDistance(distance);

        const tangent = getTangentAtDistance(distance);

        const normal = outwardNormal(tangent);

        const net = new THREE.Mesh(netGeometry, netMaterial);

        const yaw = Math.atan2(-tangent.z, tangent.x);

        net.rotation.y = yaw;

        net.position.copy(point).addScaledVector(normal, fenceOffset);

        net.position.y = point.y + blockHeight + fenceHeight / 2;

        scene.add(net);
      }

      // -------------------------------------------
      // STACKED TYRE SAFETY BARRIER
      // -------------------------------------------

      const tyreOuterRadius = 0.42;
      const tyreTubeRadius = 0.12;

      // Approximate width of a tyre lying flat.
      const tyreWidth = 0.24;

      const tyreRows = 2;
      const tyreLayers = 4;

      const tyreLongitudinalSpacing = 0.78;
      const tyreLateralSpacing = 0.76;

      const tyreGeometry = new THREE.TorusGeometry(
        tyreOuterRadius - tyreTubeRadius,
        tyreTubeRadius,
        8,
        16,
      );

      // Rotate the torus so it lies horizontally.
      tyreGeometry.rotateX(Math.PI / 2);

      const tyreMaterial = new THREE.MeshStandardMaterial({
        color: 0x171717,
        roughness: 0.95,
        metalness: 0.0,
      });

      const tyreCountPerSide =
        Math.ceil(totalLength / tyreLongitudinalSpacing) * tyreRows * tyreLayers;

      const tyreInstances = new THREE.InstancedMesh(tyreGeometry, tyreMaterial, tyreCountPerSide);

      tyreInstances.name = side === 1 ? 'left-track-tyre-barrier' : 'right-track-tyre-barrier';

      const dummy = new THREE.Object3D();

      let tyreInstanceIndex = 0;

      for (let distance = 0; distance < totalLength; distance += tyreLongitudinalSpacing) {
        const point = getPointAtDistance(distance);

        const tangent = getTangentAtDistance(distance);

        const normal = outwardNormal(tangent);

        const yaw = Math.atan2(-tangent.z, tangent.x);

        for (let row = 0; row < tyreRows; row++) {
          // Position tyres behind the concrete block.
          const tyreLateralOffset =
            barrierOffset + blockDepth / 2 + tyreOuterRadius + 0.05 + row * tyreLateralSpacing;

          for (let layer = 0; layer < tyreLayers; layer++) {
            dummy.position.copy(point).addScaledVector(normal, tyreLateralOffset);

            // Tyres stacked vertically from ground level.
            dummy.position.y = point.y + tyreWidth / 2 + layer * tyreWidth;

            dummy.rotation.set(Math.PI / 2, yaw, 0);

            dummy.scale.set(1, 1, 1);

            dummy.updateMatrix();

            tyreInstances.setMatrixAt(tyreInstanceIndex++, dummy.matrix);
          }
        }
      }

      tyreInstances.count = tyreInstanceIndex;

      tyreInstances.instanceMatrix.needsUpdate = true;

      tyreInstances.castShadow = true;
      tyreInstances.receiveShadow = true;

      scene.add(tyreInstances);

      // -------------------------------------------
      // VERTICAL FENCE POSTS
      // -------------------------------------------

      const postGeometry = new THREE.CylinderGeometry(
        fencePostRadius,
        fencePostRadius,
        fenceHeight + blockHeight,
        6,
      );

      for (let distance = 0; distance < totalLength; distance += fencePostSpacing) {
        const point = getPointAtDistance(distance);

        const tangent = getTangentAtDistance(distance);

        const normal = outwardNormal(tangent);

        const post = new THREE.Mesh(postGeometry, fencePostMaterial);

        post.position.copy(point).addScaledVector(normal, fenceOffset);

        post.position.y = point.y + (blockHeight + fenceHeight) / 2;

        post.castShadow = true;
        post.receiveShadow = true;

        scene.add(post);
      }
    }

    console.log('[TrackSafetyBarrier] Procedural barriers created', {
      totalLength,
      blockLength,
      blockHeight,
      fenceHeight,
      fencePostSpacing,
      sides,
    });
  }

  addTrackKerbs(
    scene: THREE.Scene,
    centre: THREE.Vector3[],
    tangentAt: (u: number) => THREE.Vector3,
    halfWidth: number,
  ): void {
    const count = centre.length;
    const geometry = new THREE.BoxGeometry(1, 0.12, 0.72);
    const material = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.78 });
    const kerbs = [0, 1].map(() => new THREE.InstancedMesh(geometry, material, count));
    const dummy = new THREE.Object3D();
    const xAxis = new THREE.Vector3(1, 0, 0);
    const direction = new THREE.Vector3();
    const normal = new THREE.Vector3();
    const counts = [0, 0];

    for (let i = 0; i < count; i++) {
      const next = (i + 1) % count;
      direction.subVectors(centre[next], centre[i]);
      direction.y = 0;
      const length = direction.length();
      if (length < 0.01) continue;
      direction.normalize();
      const tangent = tangentAt(i / count).clone();
      tangent.y = 0;
      tangent.normalize();
      normal.set(-tangent.z, 0, tangent.x);

      for (let side = 0; side < 2; side++) {
        dummy.position
          .copy(centre[i])
          .add(centre[next])
          .multiplyScalar(0.5)
          .addScaledVector(normal, (side === 0 ? 1 : -1) * (halfWidth + 0.22));
        dummy.position.y += 0.11;
        dummy.quaternion.setFromUnitVectors(xAxis, direction);
        dummy.scale.set(length * 1.01, 1, 1);
        dummy.updateMatrix();
        const index = counts[side]++;
        kerbs[side].setMatrixAt(index, dummy.matrix);
        kerbs[side].setColorAt(
          index,
          new THREE.Color(Math.floor(i / 2) % 2 === 0 ? 0xd8443f : 0xf0eee8),
        );
      }
    }
    kerbs.forEach((mesh, side) => {
      mesh.count = counts[side];
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      scene.add(mesh);
    });
  }

  addCornerTireStacks(
    scene: THREE.Scene,
    centre: THREE.Vector3[],
    tangentAt: (u: number) => THREE.Vector3,
    halfWidth: number,
  ): void {
    const count = centre.length;
    const tireGeometry = new THREE.TorusGeometry(0.42, 0.16, 8, 16);
    const tireMaterial = new THREE.MeshStandardMaterial({ color: 0x202124, roughness: 0.92 });
    const stacks = new THREE.InstancedMesh(tireGeometry, tireMaterial, 48);
    const dummy = new THREE.Object3D();
    const normal = new THREE.Vector3();
    let instanceCount = 0;
    let lastPlaced = -100;

    for (let i = 0; i < count; i++) {
      const before = tangentAt(THREE.MathUtils.euclideanModulo(i - 8, count) / count).clone();
      const after = tangentAt(THREE.MathUtils.euclideanModulo(i + 8, count) / count).clone();
      before.y = 0;
      after.y = 0;
      before.normalize();
      after.normalize();
      if (before.angleTo(after) < 0.22 || i - lastPlaced < 70) continue;
      const tangent = tangentAt(i / count).clone();
      tangent.y = 0;
      tangent.normalize();
      normal.set(-tangent.z, 0, tangent.x);
      const sideSign = before.clone().cross(after).y >= 0 ? -1 : 1;
      const base = centre[i].clone().addScaledVector(normal, sideSign * (halfWidth + 2.4));
      for (let layer = 0; layer < 3; layer++) {
        if (instanceCount >= 48) break;
        dummy.position.copy(base);
        dummy.position.y += 0.42 + layer * 0.28;
        dummy.rotation.set(Math.PI / 2, 0, 0);
        dummy.scale.setScalar(layer === 1 ? 0.96 : 1);
        dummy.updateMatrix();
        stacks.setMatrixAt(instanceCount++, dummy.matrix);
      }
      lastPlaced = i;
    }
    stacks.count = instanceCount;
    stacks.instanceMatrix.needsUpdate = true;
    scene.add(stacks);
  }

  addCornerRunoff(
    scene: THREE.Scene,
    centre: THREE.Vector3[],
    tangentAt: (u: number) => THREE.Vector3,
    halfWidth: number,
  ): void {
    const count = centre.length;
    const geometry = new THREE.BoxGeometry(1, 0.025, 3.4);
    const material = new THREE.MeshStandardMaterial({ color: 0x9d9a80, roughness: 1 });
    const runoff = new THREE.InstancedMesh(geometry, material, count * 2);
    const dummy = new THREE.Object3D();
    const xAxis = new THREE.Vector3(1, 0, 0);
    const normal = new THREE.Vector3();
    const direction = new THREE.Vector3();
    let instanceCount = 0;

    for (let i = 0; i < count; i++) {
      const before = tangentAt(THREE.MathUtils.euclideanModulo(i - 8, count) / count).clone();
      const after = tangentAt(THREE.MathUtils.euclideanModulo(i + 8, count) / count).clone();
      before.y = 0;
      after.y = 0;
      before.normalize();
      after.normalize();
      if (before.angleTo(after) < 0.18) continue;
      const next = (i + 1) % count;
      direction.subVectors(centre[next], centre[i]);
      direction.y = 0;
      const length = direction.length();
      if (length < 0.01) continue;
      direction.normalize();
      const tangent = tangentAt(i / count).clone();
      tangent.y = 0;
      tangent.normalize();
      normal.set(-tangent.z, 0, tangent.x);
      for (let side = 0; side < 2; side++) {
        dummy.position
          .copy(centre[i])
          .add(centre[next])
          .multiplyScalar(0.5)
          .addScaledVector(normal, (side === 0 ? 1 : -1) * (halfWidth + 2.1));
        dummy.position.y += 0.015;
        dummy.quaternion.setFromUnitVectors(xAxis, direction);
        dummy.scale.set(length * 1.01, 1, 1);
        dummy.updateMatrix();
        runoff.setMatrixAt(instanceCount++, dummy.matrix);
      }
    }
    runoff.count = instanceCount;
    runoff.instanceMatrix.needsUpdate = true;
    scene.add(runoff);
  }

  createRoadMesh(
    left: THREE.Vector3[],
    right: THREE.Vector3[],
    trackLength: number,
    material: THREE.MeshStandardMaterial,
  ): THREE.Mesh {
    const count = left.length;
    const positions: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];
    const textureRepeatLength = 12;

    for (let i = 0; i < count; i++) {
      const l = left[i];
      const r = right[i];
      positions.push(l.x, l.y + 0.05, l.z, r.x, r.y + 0.05, r.z);
      const u = i / count;
      const v = (u * trackLength) / textureRepeatLength;
      uvs.push(0, v, 1, v);
    }

    for (let i = 0; i < count; i++) {
      const next = (i + 1) % count;
      const leftCurrent = i * 2;
      const rightCurrent = i * 2 + 1;
      const leftNext = next * 2;
      const rightNext = next * 2 + 1;
      indices.push(leftCurrent, rightCurrent, leftNext, rightCurrent, rightNext, leftNext);
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    return new THREE.Mesh(geometry, material);
  }

  
}
