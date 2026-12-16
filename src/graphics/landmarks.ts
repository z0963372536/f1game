import * as THREE from 'three';

export interface SuzukaFerrisWheelResult {
  group: THREE.Group;
  wheel: THREE.Group;
}

/**
 * Builds Suzuka's iconic illuminated Circuit Wheel (Ferris Wheel) behind Casio Triangle.
 */
export function buildSuzukaFerrisWheel(position: THREE.Vector3): SuzukaFerrisWheelResult {
  const group = new THREE.Group();
  group.position.copy(position);
  group.rotation.y = -0.45;

  const steelMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    metalness: 0.72,
    roughness: 0.28
  });
  const hubMat = new THREE.MeshStandardMaterial({
    color: 0xdc2626,
    metalness: 0.5,
    roughness: 0.35
  });
  const rimMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    emissive: new THREE.Color(0x93c5fd),
    emissiveIntensity: 0.45,
    metalness: 0.4,
    roughness: 0.3
  });

  const radius = 26;
  const hubY = 31;

  // A-frame support legs (front & back pairs)
  const legGeo = new THREE.CylinderGeometry(0.45, 0.72, 35, 8);
  for (const zSign of [-1, 1]) {
    for (const xSign of [-1, 1]) {
      const leg = new THREE.Mesh(legGeo, steelMat);
      leg.position.set(xSign * 9.5, hubY * 0.48, zSign * 4.5);
      leg.rotation.z = xSign * 0.28;
      leg.rotation.x = zSign * 0.08;
      leg.castShadow = true;
      group.add(leg);
    }
  }

  // Central axle
  const axle = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.1, 11, 16), hubMat);
  axle.rotation.x = Math.PI / 2;
  axle.position.y = hubY;
  group.add(axle);

  // Rotating wheel assembly
  const wheel = new THREE.Group();
  wheel.position.y = hubY;
  group.add(wheel);

  for (const zOff of [-2.4, 2.4]) {
    const outerRim = new THREE.Mesh(new THREE.TorusGeometry(radius, 0.42, 8, 48), rimMat);
    outerRim.position.z = zOff;
    wheel.add(outerRim);

    const innerRim = new THREE.Mesh(new THREE.TorusGeometry(radius * 0.65, 0.28, 6, 36), steelMat);
    innerRim.position.z = zOff;
    wheel.add(innerRim);
  }

  // Spokes & colorful gondolas
  const spokeCount = 20;
  const spokeGeo = new THREE.CylinderGeometry(0.14, 0.14, radius * 2, 6);
  const gondolaGeo = new THREE.BoxGeometry(2.1, 2.3, 2.6);
  const gondolaColors = [0xef4444, 0x3b82f6, 0xf59e0b, 0x10b981, 0xf8fafc];
  const gondolaMats = gondolaColors.map(
    (c) =>
      new THREE.MeshStandardMaterial({
        color: c,
        emissive: new THREE.Color(c),
        emissiveIntensity: 0.22,
        roughness: 0.35
      })
  );

  for (let i = 0; i < spokeCount; i++) {
    const theta = (i / spokeCount) * Math.PI * 2;
    if (i < spokeCount / 2) {
      for (const zOff of [-2.2, 2.2]) {
        const spoke = new THREE.Mesh(spokeGeo, steelMat);
        spoke.rotation.z = theta;
        spoke.position.z = zOff;
        wheel.add(spoke);
      }
    }

    const gx = Math.cos(theta) * radius;
    const gy = Math.sin(theta) * radius;
    const gondola = new THREE.Mesh(gondolaGeo, gondolaMats[i % gondolaMats.length]);
    gondola.position.set(gx, gy, 0);
    gondola.rotation.z = -theta; // keep upright relative to wheel
    wheel.add(gondola);
  }

  return { group, wheel };
}

/**
 * Builds Hanoi's iconic My Dinh National Stadium beside the main straight.
 */
export function buildHanoiStadium(position: THREE.Vector3): THREE.Group {
  const group = new THREE.Group();
  group.position.copy(position);
  group.rotation.y = 0.08;

  const bowlMat = new THREE.MeshStandardMaterial({
    color: 0xdbe2ea,
    roughness: 0.65,
    metalness: 0.15
  });
  const roofMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    roughness: 0.4,
    metalness: 0.25,
    side: THREE.DoubleSide
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: 0xb91c1c,
    roughness: 0.45
  });
  const pitchMat = new THREE.MeshStandardMaterial({
    color: 0x2d6a36,
    roughness: 0.9
  });

  // Outer stadium bowl (stretched into an oval)
  const bowl = new THREE.Mesh(new THREE.CylinderGeometry(48, 43, 18, 36, 1, true), bowlMat);
  bowl.position.y = 9;
  bowl.scale.set(1.0, 1.0, 1.38);
  bowl.castShadow = true;
  bowl.receiveShadow = true;
  group.add(bowl);

  // Red fascia ring
  const trim = new THREE.Mesh(new THREE.TorusGeometry(48.2, 0.8, 8, 36), accentMat);
  trim.rotation.x = Math.PI / 2;
  trim.position.y = 17.5;
  trim.scale.set(1.0, 1.38, 1.0);
  group.add(trim);

  // Cantilevered white stadium roof ring
  const roof = new THREE.Mesh(new THREE.RingGeometry(28, 52, 36), roofMat);
  roof.rotation.x = -Math.PI / 2;
  roof.position.y = 19.2;
  roof.scale.set(1.0, 1.38, 1.0);
  roof.castShadow = true;
  group.add(roof);

  // Signature arched roof trusses on the two long sides
  const archGeo = new THREE.TorusGeometry(42, 0.9, 8, 28, Math.PI);
  for (const xSign of [-1, 1]) {
    const arch = new THREE.Mesh(archGeo, roofMat);
    arch.rotation.y = Math.PI / 2;
    arch.position.set(xSign * 36, 19, 0);
    arch.scale.set(1.45, 0.42, 1.0);
    group.add(arch);
  }

  // Green inner pitch
  const pitch = new THREE.Mesh(new THREE.CircleGeometry(34, 32), pitchMat);
  pitch.rotation.x = -Math.PI / 2;
  pitch.position.y = 0.5;
  pitch.scale.set(1.0, 1.38, 1.0);
  group.add(pitch);

  return group;
}

/**
 * Builds COTA's iconic 77m red-and-white Observation Tower in the stadium infield.
 */
export function buildCotaTower(position: THREE.Vector3): THREE.Group {
  const group = new THREE.Group();
  group.position.copy(position);

  const whiteMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    roughness: 0.35,
    metalness: 0.3
  });
  const redTubeMat = new THREE.MeshStandardMaterial({
    color: 0xdc2626,
    emissive: new THREE.Color(0x7f1d1d),
    emissiveIntensity: 0.15,
    roughness: 0.35,
    metalness: 0.45
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x1e3a5f,
    roughness: 0.15,
    metalness: 0.85
  });

  // Base amphitheater plaza
  const plaza = new THREE.Mesh(new THREE.CylinderGeometry(18, 22, 3, 24), whiteMat);
  plaza.position.y = 1.5;
  plaza.receiveShadow = true;
  group.add(plaza);

  // Central white elevator shaft
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 3.4, 72, 16), whiteMat);
  shaft.position.y = 36;
  shaft.castShadow = true;
  group.add(shaft);

  // Observation deck near the top (y = 66m)
  const deck = new THREE.Mesh(new THREE.CylinderGeometry(11.5, 8.2, 4.5, 24), glassMat);
  deck.position.y = 66;
  deck.castShadow = true;
  group.add(deck);

  const deckRoof = new THREE.Mesh(new THREE.CylinderGeometry(12.2, 12.2, 1.0, 24), whiteMat);
  deckRoof.position.y = 68.7;
  group.add(deckRoof);

  // Signature sweeping red steel-tube veil rising over the observation deck
  const tubeCount = 9;
  for (let i = 0; i < tubeCount; i++) {
    const spread = (i - (tubeCount - 1) / 2) * 0.13;
    const pts: THREE.Vector3[] = [];
    for (let t = 0; t <= 16; t++) {
      const u = t / 16;
      const y = 3 + u * 75;
      // Sweeps outward from base, arches over deck, and tapers to a spire tip
      const arch = Math.sin(u * Math.PI) * 9.5 + 3.2;
      const angle = spread + u * 0.45;
      pts.push(new THREE.Vector3(Math.cos(angle) * arch, y, Math.sin(angle) * arch));
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    const tubeGeo = new THREE.TubeGeometry(curve, 24, 0.32, 6, false);
    const tube = new THREE.Mesh(tubeGeo, redTubeMat);
    tube.castShadow = true;
    group.add(tube);
  }

  return group;
}

/**
 * Builds a tall US/Texas-inspired flagpole near COTA Turn 1 crest.
 */
export function buildCotaTurn1Flag(position: THREE.Vector3): THREE.Group {
  const group = new THREE.Group();
  group.position.copy(position);

  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.18, 0.3, 28, 8),
    new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.75, roughness: 0.3 })
  );
  pole.position.y = 14;
  pole.castShadow = true;
  group.add(pole);

  // Flag panel (Red/White/Blue stripes + blue canton)
  const flagGroup = new THREE.Group();
  flagGroup.position.set(4.5, 25.2, 0);
  const redMat = new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.7, side: THREE.DoubleSide });
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.7, side: THREE.DoubleSide });
  const blueMat = new THREE.MeshStandardMaterial({ color: 0x1e3a8a, roughness: 0.7, side: THREE.DoubleSide });

  for (let s = 0; s < 5; s++) {
    const stripe = new THREE.Mesh(new THREE.PlaneGeometry(9, 1.0), s % 2 === 0 ? redMat : whiteMat);
    stripe.position.y = (2 - s) * 1.0;
    flagGroup.add(stripe);
  }
  const canton = new THREE.Mesh(new THREE.PlaneGeometry(3.8, 3.0), blueMat);
  canton.position.set(-2.6, 1.0, 0.02);
  flagGroup.add(canton);

  group.add(flagGroup);
  return group;
}
