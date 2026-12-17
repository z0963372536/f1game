import * as THREE from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { GameTextures } from './textures';

export interface F1CarVisuals {
  root: THREE.Group;
  chassisGroup: THREE.Group;
  frontLeftSteer: THREE.Group;
  frontRightSteer: THREE.Group;
  wheelMeshes: THREE.Object3D[];
  brakeDiscMaterials: THREE.MeshStandardMaterial[];
  steeringWheel: THREE.Group;
  drsFlap: THREE.Mesh;
  rainLightMaterial: THREE.MeshStandardMaterial;
  cockpitCamAnchor: THREE.Object3D;
  tCamAnchor: THREE.Object3D;
  chaseCamAnchor: THREE.Object3D;
  setTeamColor: (colorHex: number) => void;
  updateVisuals: (params: {
    speedMs: number;
    steerAngle: number;
    brake: number;
    rpmRatio: number;
    gear: number;
    speedKmh: number;
    drsActive: boolean;
    rollAngle: number;
    pitchAngle: number;
    dt: number;
    elapsed: number;
  }) => void;
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 512);

  const grad = ctx.createRadialGradient(128, 256, 20, 128, 256, 125);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.85)');
  grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.55)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');

  ctx.save();
  ctx.scale(1, 2.0);
  ctx.translate(0, -128);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 512);
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Creates a smooth lofted mesh by interpolating cross-sectional superellipses
 * along the Z axis — giving a genuine sculpted GT-style aerodynamic body.
 */
function createLoftedBody(
  sections: { z: number; rx: number; ry: number; yCenter: number; power?: number }[],
  radialSegments = 24
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let s = 0; s < sections.length; s++) {
    const sec = sections[s];
    const p = sec.power ?? 2.2;
    const v = s / (sections.length - 1);

    for (let r = 0; r <= radialSegments; r++) {
      const theta = (r / radialSegments) * Math.PI * 2;
      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);
      const x = Math.sign(cosT) * Math.pow(Math.abs(cosT), 2 / p) * sec.rx;
      const y = sec.yCenter + Math.sign(sinT) * Math.pow(Math.abs(sinT), 2 / p) * sec.ry;
      positions.push(x, y, sec.z);
      uvs.push(r / radialSegments, v);
    }
  }

  const ringStride = radialSegments + 1;
  for (let s = 0; s < sections.length - 1; s++) {
    for (let r = 0; r < radialSegments; r++) {
      const a = s * ringStride + r;
      const b = a + 1;
      const c = (s + 1) * ringStride + r;
      const d = c + 1;
      indices.push(a, b, c);
      indices.push(b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

export function createF1Car(textures: GameTextures): F1CarVisuals {
  const root = new THREE.Group();
  root.name = 'Ferrari_F1_Car';

  // Soft Ground Contact Shadow + 4 Tire Contact Patches (prevents floating look in sun glare)
  const contactTex = createContactShadowTexture();
  const contactShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(2.5, 5.8),
    new THREE.MeshBasicMaterial({
      map: contactTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.96
    })
  );
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.set(0, 0.022, 0.02);
  root.add(contactShadow);

  const tireShadowMat = new THREE.MeshBasicMaterial({
    map: contactTex,
    transparent: true,
    depthWrite: false,
    opacity: 0.95
  });
  for (const [tx, tz] of [
    [-0.86, 1.56],
    [0.86, 1.56],
    [-0.86, -1.84],
    [0.86, -1.84]
  ]) {
    const ts = new THREE.Mesh(new THREE.PlaneGeometry(0.76, 1.15), tireShadowMat);
    ts.rotation.x = -Math.PI / 2;
    ts.position.set(tx, 0.024, tz);
    root.add(ts);
  }

  const chassisGroup = new THREE.Group();
  root.add(chassisGroup);

  const ferrariRed = new THREE.MeshPhysicalMaterial({
    color: 0xd90404,
    metalness: 0.36,
    roughness: 0.14,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    envMapIntensity: 1.35
  });

  const carbonMat = new THREE.MeshStandardMaterial({
    map: textures.carbonMap,
    bumpMap: textures.carbonBump,
    bumpScale: 0.01,
    metalness: 0.3,
    roughness: 0.34
  });

  const blackMatte = new THREE.MeshStandardMaterial({
    color: 0x111318,
    metalness: 0.15,
    roughness: 0.72
  });

  const alloyMat = new THREE.MeshStandardMaterial({
    color: 0x2b303a,
    metalness: 0.88,
    roughness: 0.22
  });

  const caliperRedMat = new THREE.MeshStandardMaterial({
    color: 0xef1a1a,
    metalness: 0.45,
    roughness: 0.25
  });

  const yellowAccent = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    metalness: 0.25,
    roughness: 0.26
  });

  const whiteAccent = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    metalness: 0.12,
    roughness: 0.28
  });

  // 1. Sculpted Ground-Effect Floor & Diffuser Strakes
  const floorShape = new THREE.Shape();
  floorShape.moveTo(-0.42, 1.35);
  floorShape.quadraticCurveTo(-0.92, 0.95, -0.9, -1.65);
  floorShape.lineTo(-0.52, -2.08);
  floorShape.lineTo(0.52, -2.08);
  floorShape.lineTo(0.9, -1.65);
  floorShape.quadraticCurveTo(0.92, 0.95, 0.42, 1.35);
  floorShape.closePath();

  const floorGeo = new THREE.ExtrudeGeometry(floorShape, {
    depth: 0.035,
    bevelEnabled: true,
    bevelThickness: 0.012,
    bevelSize: 0.015,
    bevelSegments: 2
  });
  floorGeo.rotateX(Math.PI / 2);
  const floor = new THREE.Mesh(floorGeo, carbonMat);
  floor.position.set(0, 0.095, 0);
  floor.castShadow = true;
  floor.receiveShadow = true;
  chassisGroup.add(floor);

  for (const side of [-1, 1]) {
    const edgeTrim = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.045, 2.35), ferrariRed);
    edgeTrim.position.set(side * 0.9, 0.11, -0.35);
    edgeTrim.castShadow = true;
    chassisGroup.add(edgeTrim);
  }

  for (let i = -2; i <= 2; i++) {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.16, 0.36), carbonMat);
    fin.position.set(i * 0.17, 0.14, -2.02);
    chassisGroup.add(fin);
  }

  // 2. Sculpted Lofted Monocoque & Nose Cone
  const monoGeo = createLoftedBody(
    [
      { z: -2.05, rx: 0.14, ry: 0.16, yCenter: 0.32, power: 2.0 },
      { z: -1.45, rx: 0.28, ry: 0.29, yCenter: 0.41, power: 2.2 },
      { z: -0.75, rx: 0.36, ry: 0.36, yCenter: 0.44, power: 2.5 },
      { z: -0.15, rx: 0.35, ry: 0.29, yCenter: 0.36, power: 2.8 },
      { z: 0.45, rx: 0.33, ry: 0.25, yCenter: 0.34, power: 2.8 },
      { z: 1.05, rx: 0.27, ry: 0.19, yCenter: 0.32, power: 2.5 },
      { z: 1.75, rx: 0.19, ry: 0.13, yCenter: 0.26, power: 2.3 },
      { z: 2.42, rx: 0.12, ry: 0.08, yCenter: 0.19, power: 2.2 },
      { z: 2.74, rx: 0.06, ry: 0.04, yCenter: 0.16, power: 2.0 }
    ],
    28
  );
  const monocoque = new THREE.Mesh(monoGeo, ferrariRed);
  monocoque.castShadow = true;
  monocoque.receiveShadow = true;
  chassisGroup.add(monocoque);

  const noseBadge = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.015, 0.12), yellowAccent);
  noseBadge.position.set(0, 0.255, 2.36);
  noseBadge.rotation.x = 0.13;
  chassisGroup.add(noseBadge);

  // 3. Sculpted Undercut Sidepods
  for (const side of [-1, 1]) {
    const podGeo = createLoftedBody(
      [
        { z: -1.65, rx: 0.07, ry: 0.09, yCenter: 0.25, power: 2.0 },
        { z: -1.15, rx: 0.18, ry: 0.17, yCenter: 0.30, power: 2.4 },
        { z: -0.45, rx: 0.26, ry: 0.21, yCenter: 0.33, power: 2.6 },
        { z: 0.25, rx: 0.27, ry: 0.21, yCenter: 0.35, power: 2.8 },
        { z: 0.54, rx: 0.22, ry: 0.17, yCenter: 0.37, power: 3.0 }
      ],
      20
    );
    const pod = new THREE.Mesh(podGeo, ferrariRed);
    pod.position.x = side * 0.47;
    pod.castShadow = true;
    pod.receiveShadow = true;
    chassisGroup.add(pod);

    const intake = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.17, 0.06), blackMatte);
    intake.position.set(side * 0.47, 0.37, 0.54);
    chassisGroup.add(intake);

    for (let g = 0; g < 4; g++) {
      const gill = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.015, 0.05), blackMatte);
      gill.position.set(side * 0.43, 0.51 - g * 0.01, -0.1 - g * 0.14);
      gill.rotation.x = -0.08;
      chassisGroup.add(gill);
    }

    const mirrorStem = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.018, 0.045), carbonMat);
    mirrorStem.position.set(side * 0.42, 0.54, 0.42);
    chassisGroup.add(mirrorStem);

    const mirrorHousing = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.055, 0.085), ferrariRed);
    mirrorHousing.position.set(side * 0.55, 0.56, 0.42);
    mirrorHousing.castShadow = true;
    chassisGroup.add(mirrorHousing);
  }

  // 4. Airbox, Engine Cover & Shark Fin
  const airboxGeo = createLoftedBody(
    [
      { z: -1.75, rx: 0.04, ry: 0.12, yCenter: 0.55, power: 2.0 },
      { z: -1.1, rx: 0.14, ry: 0.22, yCenter: 0.66, power: 2.4 },
      { z: -0.45, rx: 0.18, ry: 0.24, yCenter: 0.72, power: 2.5 },
      { z: -0.14, rx: 0.16, ry: 0.19, yCenter: 0.75, power: 2.5 }
    ],
    18
  );
  const airbox = new THREE.Mesh(airboxGeo, ferrariRed);
  airbox.castShadow = true;
  chassisGroup.add(airbox);

  const airboxIntake = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.15, 0.08), blackMatte);
  airboxIntake.position.set(0, 0.80, -0.13);
  chassisGroup.add(airboxIntake);

  const tCamStem = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.14, 0.08), carbonMat);
  tCamStem.position.set(0, 0.94, -0.25);
  chassisGroup.add(tCamStem);

  const tCamBar = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.042, 0.075), carbonMat);
  tCamBar.position.set(0, 1.01, -0.25);
  chassisGroup.add(tCamBar);

  const finShape = new THREE.Shape();
  finShape.moveTo(0, 0);
  finShape.lineTo(-1.22, 0);
  finShape.lineTo(-1.32, 0.34);
  finShape.lineTo(-0.22, 0.39);
  finShape.closePath();
  const finGeo = new THREE.ExtrudeGeometry(finShape, { depth: 0.022, bevelEnabled: false });
  finGeo.rotateY(Math.PI / 2);
  const sharkFin = new THREE.Mesh(finGeo, ferrariRed);
  sharkFin.position.set(-0.011, 0.62, -0.62);
  sharkFin.castShadow = true;
  chassisGroup.add(sharkFin);

  const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.025, 0.92), yellowAccent);
  stripe.position.set(0, 0.89, -0.78);
  stripe.rotation.x = 0.09;
  chassisGroup.add(stripe);

  // 5. Cockpit Recess & Driver Helmet
  const cockpitRecess = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.14, 0.84), blackMatte);
  cockpitRecess.position.set(0, 0.49, 0.05);
  chassisGroup.add(cockpitRecess);

  const helmetGroup = new THREE.Group();
  helmetGroup.position.set(0, 0.65, -0.14);
  const helmetShell = new THREE.Mesh(
    new THREE.SphereGeometry(0.145, 24, 18),
    new THREE.MeshPhysicalMaterial({
      color: 0xe60000,
      metalness: 0.45,
      roughness: 0.1,
      clearcoat: 1.0
    })
  );
  helmetShell.scale.set(0.95, 0.98, 1.15);
  helmetShell.castShadow = true;
  helmetGroup.add(helmetShell);

  const visor = new THREE.Mesh(
    new THREE.SphereGeometry(0.144, 18, 14, 0, Math.PI, 0.32, 0.92),
    new THREE.MeshPhysicalMaterial({
      color: 0x050812,
      metalness: 0.95,
      roughness: 0.05,
      clearcoat: 1.0
    })
  );
  visor.rotation.y = Math.PI * 0.5;
  visor.position.z = 0.025;
  helmetGroup.add(visor);
  chassisGroup.add(helmetGroup);

  // 6. Halo Safety Hoop
  const haloCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.24, 0.53, -0.24),
    new THREE.Vector3(-0.23, 0.70, 0.12),
    new THREE.Vector3(0, 0.72, 0.45),
    new THREE.Vector3(0.23, 0.70, 0.12),
    new THREE.Vector3(0.24, 0.53, -0.24)
  ]);
  const haloTube = new THREE.Mesh(
    new THREE.TubeGeometry(haloCurve, 32, 0.032, 12, false),
    carbonMat
  );
  haloTube.castShadow = true;
  chassisGroup.add(haloTube);

  const pillarCurve = new THREE.LineCurve3(
    new THREE.Vector3(0, 0.49, 0.57),
    new THREE.Vector3(0, 0.71, 0.44)
  );
  const haloPillar = new THREE.Mesh(
    new THREE.TubeGeometry(pillarCurve, 6, 0.024, 10, false),
    carbonMat
  );
  haloPillar.castShadow = true;
  chassisGroup.add(haloPillar);

  // 7. Multi-Element Front Wing with Curved Endplates
  const frontWingGroup = new THREE.Group();
  frontWingGroup.position.set(0, 0.105, 2.54);

  const mainPlane = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.024, 0.34), carbonMat);
  mainPlane.castShadow = true;
  frontWingGroup.add(mainPlane);

  const flap1 = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.02, 0.16), ferrariRed);
  flap1.position.set(0, 0.045, -0.14);
  flap1.rotation.x = 0.24;
  flap1.castShadow = true;
  frontWingGroup.add(flap1);

  const flap2 = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.02, 0.14), whiteAccent);
  flap2.position.set(0, 0.09, -0.24);
  flap2.rotation.x = 0.38;
  flap2.castShadow = true;
  frontWingGroup.add(flap2);

  const fwEndShape = new THREE.Shape();
  fwEndShape.moveTo(0.24, 0);
  fwEndShape.lineTo(-0.26, 0);
  fwEndShape.lineTo(-0.26, 0.26);
  fwEndShape.quadraticCurveTo(-0.08, 0.24, 0.24, 0.08);
  fwEndShape.closePath();
  const fwEndGeo = new THREE.ExtrudeGeometry(fwEndShape, {
    depth: 0.024,
    bevelEnabled: true,
    bevelThickness: 0.004,
    bevelSize: 0.004,
    bevelSegments: 2
  });
  fwEndGeo.rotateY(Math.PI / 2);

  for (const side of [-1, 1]) {
    const endplate = new THREE.Mesh(fwEndGeo, ferrariRed);
    endplate.position.set(side * 1.0 - 0.012, -0.01, -0.02);
    endplate.castShadow = true;
    frontWingGroup.add(endplate);
  }
  chassisGroup.add(frontWingGroup);

  // 8. Swan-Neck Rear Wing + DRS Flap + Rain Light
  const rearWingGroup = new THREE.Group();
  rearWingGroup.position.set(0, 0.80, -2.18);

  for (const side of [-1, 1]) {
    const pylon = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.42, 0.22), carbonMat);
    pylon.position.set(side * 0.12, -0.22, 0.08);
    rearWingGroup.add(pylon);
  }

  const rearLower = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.03, 0.28), carbonMat);
  rearLower.position.set(0, 0, 0.02);
  rearLower.rotation.x = 0.16;
  rearLower.castShadow = true;
  rearWingGroup.add(rearLower);

  const drsFlap = new THREE.Mesh(new THREE.BoxGeometry(1.04, 0.025, 0.22), ferrariRed);
  drsFlap.position.set(0, 0.14, -0.09);
  drsFlap.rotation.x = 0.48;
  drsFlap.castShadow = true;
  rearWingGroup.add(drsFlap);

  for (const side of [-1, 1]) {
    const rwEnd = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.44, 0.44), ferrariRed);
    rwEnd.position.set(side * 0.54, 0.04, -0.02);
    rwEnd.castShadow = true;
    rearWingGroup.add(rwEnd);
  }
  chassisGroup.add(rearWingGroup);

  const rainLightMaterial = new THREE.MeshStandardMaterial({
    color: 0xff1111,
    emissive: new THREE.Color(0xff0000),
    emissiveIntensity: 2.5,
    roughness: 0.2
  });
  const rainLight = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.11, 0.04), rainLightMaterial);
  rainLight.position.set(0, 0.22, -2.20);
  chassisGroup.add(rainLight);

  const exhaust = new THREE.Mesh(
    new THREE.CylinderGeometry(0.055, 0.06, 0.22, 18),
    new THREE.MeshStandardMaterial({ color: 0x6b7280, metalness: 0.92, roughness: 0.22 })
  );
  exhaust.rotation.x = Math.PI / 2;
  exhaust.position.set(0, 0.34, -2.14);
  chassisGroup.add(exhaust);

  // 9. Cockpit Steering Wheel with Live Telemetry Canvas
  const steeringWheel = new THREE.Group();
  steeringWheel.position.set(0, 0.52, 0.34);
  steeringWheel.rotation.x = -0.35;

  const wheelCanvas = document.createElement('canvas');
  wheelCanvas.width = 256;
  wheelCanvas.height = 128;
  const wCtx = wheelCanvas.getContext('2d')!;
  const wheelScreenTex = new THREE.CanvasTexture(wheelCanvas);
  wheelScreenTex.colorSpace = THREE.SRGBColorSpace;

  const swBody = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.15, 0.03), carbonMat);
  steeringWheel.add(swBody);

  for (const side of [-1, 1]) {
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.16, 0.04), blackMatte);
    grip.position.set(side * 0.13, 0, 0.005);
    steeringWheel.add(grip);
  }

  const swScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.17, 0.095),
    new THREE.MeshBasicMaterial({ map: wheelScreenTex })
  );
  swScreen.position.set(0, 0.005, -0.017);
  swScreen.rotation.y = Math.PI;
  steeringWheel.add(swScreen);
  chassisGroup.add(steeringWheel);

  // 10. Suspension Wishbones + Detailed 10-Spoke Wheels & Red Calipers
  const wheelMeshes: THREE.Object3D[] = [];
  const brakeDiscMaterials: THREE.MeshStandardMaterial[] = [];

  const createWheelAssembly = (isFront: boolean, isLeft: boolean): THREE.Group => {
    const steerGroup = new THREE.Group();
    const radius = 0.345;
    const width = isFront ? 0.31 : 0.40;

    const tireMat = new THREE.MeshStandardMaterial({
      map: textures.tireTreadMap,
      roughness: 0.76,
      metalness: 0.06
    });
    const tireGeo = new THREE.CylinderGeometry(radius, radius, width, 36, 1, false);
    tireGeo.rotateZ(Math.PI / 2);

    const sideMat = new THREE.MeshStandardMaterial({
      map: textures.tireSidewallMap,
      roughness: 0.64,
      metalness: 0.08
    });

    const wheelBody = new THREE.Mesh(tireGeo, [tireMat, sideMat, sideMat]);
    wheelBody.castShadow = true;
    wheelBody.receiveShadow = true;

    const rimBarrelGeo = new THREE.CylinderGeometry(0.215, 0.215, width + 0.008, 24, 1, true);
    rimBarrelGeo.rotateZ(Math.PI / 2);
    const rimBarrel = new THREE.Mesh(rimBarrelGeo, alloyMat);
    wheelBody.add(rimBarrel);

    const hubGeo = new THREE.CylinderGeometry(0.075, 0.075, width + 0.015, 16);
    hubGeo.rotateZ(Math.PI / 2);
    const hub = new THREE.Mesh(hubGeo, alloyMat);
    wheelBody.add(hub);

    const spokeGeo = new THREE.BoxGeometry(0.018, 0.39, 0.022);
    for (let s = 0; s < 5; s++) {
      const spoke = new THREE.Mesh(spokeGeo, alloyMat);
      spoke.position.x = isLeft ? width * 0.44 : -width * 0.44;
      spoke.rotation.x = (s / 5) * Math.PI;
      wheelBody.add(spoke);
    }

    const nutGeo = new THREE.CylinderGeometry(0.042, 0.042, width + 0.032, 12);
    nutGeo.rotateZ(Math.PI / 2);
    const nut = new THREE.Mesh(
      nutGeo,
      new THREE.MeshStandardMaterial({
        color: isLeft ? 0xdc2626 : 0x2563eb,
        metalness: 0.75,
        roughness: 0.22
      })
    );
    wheelBody.add(nut);

    const discMat = new THREE.MeshStandardMaterial({
      color: 0x3b3f47,
      metalness: 0.72,
      roughness: 0.38,
      emissive: new THREE.Color(0xff3b00),
      emissiveIntensity: 0
    });
    brakeDiscMaterials.push(discMat);
    const discGeo = new THREE.CylinderGeometry(0.185, 0.185, 0.038, 24);
    discGeo.rotateZ(Math.PI / 2);
    const disc = new THREE.Mesh(discGeo, discMat);
    disc.position.x = isLeft ? -width * 0.18 : width * 0.18;
    steerGroup.add(disc);

    const caliper = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.13, 0.11), caliperRedMat);
    caliper.position.set(isLeft ? -width * 0.18 : width * 0.18, 0.06, -0.12);
    steerGroup.add(caliper);

    steerGroup.add(wheelBody);
    wheelMeshes.push(wheelBody);
    return steerGroup;
  };

  const frontZ = 1.72;
  const rearZ = -1.62;
  const frontX = 0.85;
  const rearX = 0.86;

  const frontLeftSteer = createWheelAssembly(true, true);
  frontLeftSteer.position.set(frontX, 0.345, frontZ);
  root.add(frontLeftSteer);

  const frontRightSteer = createWheelAssembly(true, false);
  frontRightSteer.position.set(-frontX, 0.345, frontZ);
  root.add(frontRightSteer);

  const rearLeft = createWheelAssembly(false, true);
  rearLeft.position.set(rearX, 0.345, rearZ);
  root.add(rearLeft);

  const rearRight = createWheelAssembly(false, false);
  rearRight.position.set(-rearX, 0.345, rearZ);
  root.add(rearRight);

  for (const side of [-1, 1]) {
    const fwUpper = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.022, 0.065), carbonMat);
    fwUpper.position.set(side * 0.48, 0.39, frontZ);
    fwUpper.rotation.y = side * 0.18;
    chassisGroup.add(fwUpper);

    const fwLower = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.022, 0.075), carbonMat);
    fwLower.position.set(side * 0.48, 0.25, frontZ);
    fwLower.rotation.y = side * 0.14;
    chassisGroup.add(fwLower);

    const rwUpper = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.026, 0.08), carbonMat);
    rwUpper.position.set(side * 0.46, 0.36, rearZ);
    rwUpper.rotation.y = side * -0.15;
    chassisGroup.add(rwUpper);

    const rwLower = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.026, 0.09), carbonMat);
    rwLower.position.set(side * 0.46, 0.23, rearZ);
    rwLower.rotation.y = side * -0.12;
    chassisGroup.add(rwLower);
  }

  const cockpitCamAnchor = new THREE.Object3D();
  cockpitCamAnchor.position.set(0, 0.74, 0.12);
  chassisGroup.add(cockpitCamAnchor);

  const tCamAnchor = new THREE.Object3D();
  tCamAnchor.position.set(0, 1.38, -0.32);
  chassisGroup.add(tCamAnchor);

  const chaseCamAnchor = new THREE.Object3D();
  chaseCamAnchor.position.set(0, 2.35, -5.85);
  root.add(chaseCamAnchor);

  // Track GLB front steer pivots & body materials for team livery tinting
  const glbSteerPivots: THREE.Group[] = [];
  const glbBodyMats: THREE.MeshStandardMaterial[] = [];
  let pendingTeamHex = 0xdc0000;

  const teamAccentMat = new THREE.MeshStandardMaterial({
    color: pendingTeamHex,
    emissive: new THREE.Color(pendingTeamHex),
    emissiveIntensity: 0.16,
    roughness: 0.28,
    metalness: 0.55
  });
  const playerTCamAccent = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.065, 0.14), teamAccentMat);
  playerTCamAccent.position.set(0, 1.12, -0.34);
  root.add(playerTCamAccent);

  const applyTeamTint = (hex: number) => {
    pendingTeamHex = hex;
    teamAccentMat.color.setHex(hex);
    teamAccentMat.emissiveIntensity = 0;
    const tint = new THREE.Color(hex).lerp(new THREE.Color(0xffffff), 0.25);
    for (const mat of glbBodyMats) {
      mat.color.copy(tint);
      mat.roughness = Math.min(mat.roughness ?? 0.3, 0.24);
      mat.metalness = Math.max(mat.metalness ?? 0.3, 0.45);
      mat.envMapIntensity = 1.55;
      if (mat.emissive) {
        mat.emissiveIntensity = 0;
      }
    }
  };

  // Load external Sketchfab / custom GLB F1 model if present in public/models/f1_car.glb
  const gltfLoader = new GLTFLoader();
  gltfLoader.load(
    './models/f1_car.glb',
    (gltf) => {
      const model = gltf.scene;
      // Orient model nose (-X in raw asset) toward +Z forward
      model.rotation.y = Math.PI / 2;
      model.updateMatrixWorld(true);

      const box = new THREE.Box3().setFromObject(model);
      const size = new THREE.Vector3();
      box.getSize(size);
      const targetLength = 5.5;
      const scale = targetLength / Math.max(0.01, size.z);
      model.scale.setScalar(scale);
      model.updateMatrixWorld(true);

      const scaledBox = new THREE.Box3().setFromObject(model);
      const center = new THREE.Vector3();
      scaledBox.getCenter(center);
      model.position.x -= center.x;
      model.position.z -= center.z;
      model.position.y -= scaledBox.min.y + 0.015;

      let mergedWheelMesh: THREE.Mesh | null = null;

      model.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const m = obj as THREE.Mesh;
          m.castShadow = true;
          m.receiveShadow = true;
          const mats = Array.isArray(m.material) ? m.material : [m.material];
          for (const mat of mats) {
            if (mat && 'envMapIntensity' in mat) {
              (mat as THREE.MeshStandardMaterial).envMapIntensity = 1.3;
            }
            if (m.name !== 'Object_5' && mat) {
              glbBodyMats.push(mat as THREE.MeshStandardMaterial);
            }
          }
          if (m.name === 'Object_5') {
            mergedWheelMesh = m;
          }
        }
      });
      applyTeamTint(pendingTeamHex);

      // Hide procedural fallback body & wheels, keep camera anchors & steering wheel
      for (const child of chassisGroup.children) {
        if (child !== cockpitCamAnchor && child !== tCamAnchor) {
          child.visible = false;
        }
      }
      frontLeftSteer.visible = false;
      frontRightSteer.visible = false;
      rearLeft.visible = false;
      rearRight.visible = false;

      chassisGroup.add(model);
      chassisGroup.updateMatrixWorld(true);

      // Split merged 4-wheel mesh into 4 independent spinning/steering wheels
      if (mergedWheelMesh) {
        const wm = mergedWheelMesh as THREE.Mesh;
        const srcGeo = wm.geometry;
        const posAttr = srcGeo.getAttribute('position');
        const normAttr = srcGeo.getAttribute('normal');
        const uvAttr = srcGeo.getAttribute('uv');
        const indexAttr = srcGeo.getIndex();

        if (posAttr && indexAttr) {
          // Compute transform from mergedWheelMesh local space -> chassisGroup local space
          const chassisInv = new THREE.Matrix4().copy(chassisGroup.matrixWorld).invert();
          const toChassis = new THREE.Matrix4().multiplyMatrices(chassisInv, wm.matrixWorld);

          const buckets: Record<'fl' | 'fr' | 'rl' | 'rr', number[]> = {
            fl: [],
            fr: [],
            rl: [],
            rr: []
          };

          for (let i = 0; i < indexAttr.count; i += 3) {
            const i0 = indexAttr.getX(i);
            const i1 = indexAttr.getX(i + 1);
            const i2 = indexAttr.getX(i + 2);
            const x = posAttr.getX(i0);
            const y = posAttr.getY(i0);
            const key = `${x < 0.1 ? 'f' : 'r'}${y > 0 ? 'l' : 'r'}` as keyof typeof buckets;
            buckets[key].push(i0, i1, i2);
          }

          wm.visible = false;

          for (const key of ['fl', 'fr', 'rl', 'rr'] as const) {
            const triIndices = buckets[key];
            if (triIndices.length === 0) continue;

            const subGeo = new THREE.BufferGeometry();
            const vCount = triIndices.length;
            const posArr = new Float32Array(vCount * 3);
            const normArr = normAttr ? new Float32Array(vCount * 3) : null;
            const uvArr = uvAttr ? new Float32Array(vCount * 2) : null;

            for (let k = 0; k < vCount; k++) {
              const idx = triIndices[k];
              posArr[k * 3] = posAttr.getX(idx);
              posArr[k * 3 + 1] = posAttr.getY(idx);
              posArr[k * 3 + 2] = posAttr.getZ(idx);
              if (normArr && normAttr) {
                normArr[k * 3] = normAttr.getX(idx);
                normArr[k * 3 + 1] = normAttr.getY(idx);
                normArr[k * 3 + 2] = normAttr.getZ(idx);
              }
              if (uvArr && uvAttr) {
                uvArr[k * 2] = uvAttr.getX(idx);
                uvArr[k * 2 + 1] = uvAttr.getY(idx);
              }
            }

            subGeo.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
            if (normArr) subGeo.setAttribute('normal', new THREE.BufferAttribute(normArr, 3));
            if (uvArr) subGeo.setAttribute('uv', new THREE.BufferAttribute(uvArr, 2));

            subGeo.applyMatrix4(toChassis);
            subGeo.computeBoundingBox();
            const wCenter = new THREE.Vector3();
            subGeo.boundingBox!.getCenter(wCenter);
            subGeo.translate(-wCenter.x, -wCenter.y, -wCenter.z);

            const wheelMesh = new THREE.Mesh(subGeo, wm.material);
            wheelMesh.castShadow = true;
            wheelMesh.receiveShadow = true;
            wheelMeshes.push(wheelMesh);

            if (key === 'fl' || key === 'fr') {
              const pivot = new THREE.Group();
              pivot.position.copy(wCenter);
              pivot.add(wheelMesh);
              chassisGroup.add(pivot);
              glbSteerPivots.push(pivot);
            } else {
              wheelMesh.position.copy(wCenter);
              chassisGroup.add(wheelMesh);
            }
          }
        }
      }
    },
    undefined,
    () => {
      // Keep procedural F1 car fallback silently if GLB is unavailable
    }
  );

  let brakeHeat = 0;
  let lastScreenDraw = 0;

  const updateSteeringScreen = (rpmRatio: number, gear: number, speedKmh: number) => {
    wCtx.fillStyle = '#0a0d12';
    wCtx.fillRect(0, 0, 256, 128);

    for (let i = 0; i < 10; i++) {
      const lit = rpmRatio > 0.45 + i * 0.052;
      if (lit) {
        wCtx.fillStyle = i < 4 ? '#22c55e' : i < 7 ? '#ef4444' : '#38bdf8';
      } else {
        wCtx.fillStyle = '#202632';
      }
      wCtx.fillRect(14 + i * 23, 10, 18, 12);
    }

    wCtx.fillStyle = '#fbbf24';
    wCtx.font = 'bold 58px monospace';
    wCtx.textAlign = 'center';
    wCtx.fillText(gear === 0 ? 'R' : String(gear), 75, 92);

    wCtx.fillStyle = '#f8fafc';
    wCtx.font = 'bold 38px monospace';
    wCtx.textAlign = 'right';
    wCtx.fillText(String(Math.round(speedKmh)), 238, 84);
    wCtx.fillStyle = '#94a3b8';
    wCtx.font = 'bold 14px sans-serif';
    wCtx.fillText('KM/H', 238, 104);

    wheelScreenTex.needsUpdate = true;
  };

  updateSteeringScreen(0, 1, 0);

  return {
    root,
    chassisGroup,
    frontLeftSteer,
    frontRightSteer,
    wheelMeshes,
    brakeDiscMaterials,
    steeringWheel,
    drsFlap,
    rainLightMaterial,
    cockpitCamAnchor,
    tCamAnchor,
    chaseCamAnchor,
    setTeamColor: applyTeamTint,
    updateVisuals: ({
      speedMs,
      steerAngle,
      brake,
      rpmRatio,
      gear,
      speedKmh,
      drsActive,
      rollAngle,
      pitchAngle,
      dt,
      elapsed
    }) => {
      const wheelSpin = (speedMs / 0.345) * dt;
      for (const w of wheelMeshes) {
        w.rotation.x += wheelSpin;
      }

      frontLeftSteer.rotation.y = steerAngle;
      frontRightSteer.rotation.y = steerAngle;
      for (const p of glbSteerPivots) {
        p.rotation.y = steerAngle;
      }
      steeringWheel.rotation.z = -steerAngle * 1.85;

      chassisGroup.rotation.z = THREE.MathUtils.lerp(chassisGroup.rotation.z, rollAngle, 0.22);
      chassisGroup.rotation.x = THREE.MathUtils.lerp(chassisGroup.rotation.x, pitchAngle, 0.22);

      const targetDrsRot = drsActive ? 0.08 : 0.48;
      drsFlap.rotation.x = THREE.MathUtils.lerp(drsFlap.rotation.x, targetDrsRot, 0.25);

      if (brake > 0.15 && speedKmh > 40) {
        brakeHeat = Math.min(1, brakeHeat + dt * 2.8 * brake);
      } else {
        brakeHeat = Math.max(0, brakeHeat - dt * 1.4);
      }
      for (const mat of brakeDiscMaterials) {
        mat.emissiveIntensity = brakeHeat * 3.4;
      }

      rainLightMaterial.emissiveIntensity = Math.sin(elapsed * 12) > 0 ? 2.6 : 0.4;

      if (elapsed - lastScreenDraw > 0.05) {
        lastScreenDraw = elapsed;
        updateSteeringScreen(rpmRatio, gear, speedKmh);
      }
    }
  };
}

export async function exportCarToGLB(carRoot: THREE.Object3D): Promise<void> {
  const exporter = new GLTFExporter();
  const glb = await exporter.parseAsync(carRoot, { binary: true });
  const blob = new Blob([glb as ArrayBuffer], { type: 'model/gltf-binary' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'ferrari_f1_car.glb';
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
