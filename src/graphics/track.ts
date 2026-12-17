import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { GameTextures } from './textures';
import type { TrackId, TrackSample, WeatherMode } from '../types';
import {
  buildCotaTower,
  buildCotaTurn1Flag,
  buildHanoiStadium,
  buildSuzukaFerrisWheel
} from './landmarks';

export interface TrackData {
  group: THREE.Group;
  samples: TrackSample[];
  totalLength: number;
  trackWidth: number;
  gantryLights: THREE.MeshStandardMaterial[];
  drsZoneMask: boolean[];
  setRacingLineVisible: (visible: boolean) => void;
  update?: (dt: number) => void;
  getClosestSample: (x: number, z: number, hintIdx?: number) => {
    index: number;
    sample: TrackSample;
    lateralOffset: number; // +right, -left
    distanceSq: number;
  };
}

function buildRibbonGeometry(
  samples: TrackSample[],
  leftOffsetFn: (s: TrackSample) => number,
  rightOffsetFn: (s: TrackSample) => number,
  yOffset: number,
  uvScaleLength: number
): THREE.BufferGeometry {
  const n = samples.length;
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= n; i++) {
    const s = samples[i % n];
    const dist = i === n ? samples[n - 1].distance + samples[0].position.distanceTo(samples[n - 1].position) : s.distance;
    const lOff = leftOffsetFn(s);
    const rOff = rightOffsetFn(s);

    const pLeft = s.position.clone().addScaledVector(s.right, lOff);
    const pRight = s.position.clone().addScaledVector(s.right, rOff);

    positions.push(pLeft.x, pLeft.y + yOffset, pLeft.z);
    positions.push(pRight.x, pRight.y + yOffset, pRight.z);

    normals.push(s.normal.x, s.normal.y, s.normal.z);
    normals.push(s.normal.x, s.normal.y, s.normal.z);

    const v = dist / uvScaleLength;
    uvs.push(0, v);
    uvs.push(1, v);
  }

  for (let i = 0; i < n; i++) {
    const a = i * 2;
    const b = a + 1;
    const c = a + 2;
    const d = a + 3;
    indices.push(a, b, c);
    indices.push(b, d, c);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function buildWallGeometry(
  samples: TrackSample[],
  offset: number,
  height: number,
  thickness: number,
  yBaseOffset = 0
): THREE.BufferGeometry {
  const n = samples.length;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const halfT = thickness / 2;
  for (let i = 0; i <= n; i++) {
    const s = samples[i % n];
    const dist = i === n ? samples[n - 1].distance + 5 : s.distance;
    const center = s.position.clone().addScaledVector(s.right, offset);
    const inner = center.clone().addScaledVector(s.right, offset > 0 ? -halfT : halfT);
    const outer = center.clone().addScaledVector(s.right, offset > 0 ? halfT : -halfT);

    // 4 vertices per slice: inner-bottom, inner-top, outer-top, outer-bottom
    positions.push(inner.x, inner.y + yBaseOffset, inner.z);
    positions.push(inner.x, inner.y + yBaseOffset + height, inner.z);
    positions.push(outer.x, outer.y + yBaseOffset + height, outer.z);
    positions.push(outer.x, outer.y + yBaseOffset, outer.z);

    const u = dist / 4;
    uvs.push(u, 0, u, 1, u, 1, u, 0);
  }

  for (let i = 0; i < n; i++) {
    const base = i * 4;
    const next = (i + 1) * 4;
    // Inner face
    indices.push(base + 0, base + 1, next + 0);
    indices.push(base + 1, next + 1, next + 0);
    // Top face
    indices.push(base + 1, base + 2, next + 1);
    indices.push(base + 2, next + 2, next + 1);
    // Outer face
    indices.push(base + 2, base + 3, next + 2);
    indices.push(base + 3, next + 3, next + 2);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function getTrackControlPoints(trackId: TrackId): THREE.Vector3[] {
  if (trackId === 'night') {
    // Marina Night GP (~3.9km, Hard): Singapore-inspired technical street circuit
    return [
      new THREE.Vector3(0, 0, -240),
      new THREE.Vector3(0, 0, 210),
      new THREE.Vector3(28, 0, 310),
      new THREE.Vector3(115, 0, 325),
      new THREE.Vector3(155, 0, 250),
      new THREE.Vector3(260, 0, 240),
      new THREE.Vector3(385, 0, 255),
      new THREE.Vector3(445, 0, 190),
      new THREE.Vector3(425, 0, 95),
      new THREE.Vector3(515, 0, 55),
      new THREE.Vector3(545, 0, -45),
      new THREE.Vector3(485, 0, -155),
      new THREE.Vector3(525, 0, -275),
      new THREE.Vector3(420, 0, -385),
      new THREE.Vector3(305, 0, -340),
      new THREE.Vector3(250, 0, -250),
      new THREE.Vector3(175, 0, -305),
      new THREE.Vector3(145, 0, -405),
      new THREE.Vector3(50, 0, -440),
      new THREE.Vector3(-12, 0, -345)
    ];
  }

  if (trackId === 'alpine') {
    // Alpine Valley GP (~4.4km, Medium-Hard): Spa-inspired elevation climbs & fast sweepers
    return [
      new THREE.Vector3(0, 0, -240),
      new THREE.Vector3(0, 0.5, 155),
      new THREE.Vector3(38, 1.5, 240),
      new THREE.Vector3(115, 0.5, 220),
      new THREE.Vector3(195, 6.5, 265),
      new THREE.Vector3(280, 15.5, 335),
      new THREE.Vector3(380, 22.5, 395),
      new THREE.Vector3(525, 24.0, 420),
      new THREE.Vector3(645, 22.0, 370),
      new THREE.Vector3(705, 18.5, 265),
      new THREE.Vector3(655, 15.0, 165),
      new THREE.Vector3(725, 11.5, 65),
      new THREE.Vector3(685, 8.5, -85),
      new THREE.Vector3(565, 6.5, -110),
      new THREE.Vector3(530, 5.0, -20),
      new THREE.Vector3(470, 3.0, -155),
      new THREE.Vector3(510, 1.5, -295),
      new THREE.Vector3(405, 1.0, -425),
      new THREE.Vector3(235, 2.0, -460),
      new THREE.Vector3(85, 1.0, -410),
      new THREE.Vector3(42, 0.5, -320),
      new THREE.Vector3(-10, 0.0, -340)
    ];
  }

  if (trackId === 'suzuka') {
    // Suzuka Figure-8 GP (~5.2km, Hard): Iconic Figure-8 Overpass, S-Curves, Degner, Spoon & 130R
    return [
      new THREE.Vector3(0, 0, -240),
      new THREE.Vector3(0, 0, 235),
      new THREE.Vector3(55, 0.5, 340),
      new THREE.Vector3(125, 0.5, 305),
      new THREE.Vector3(135, 0.5, 220),
      new THREE.Vector3(195, 0.5, 195),
      new THREE.Vector3(210, 0.5, 125),
      new THREE.Vector3(265, 0.5, 95),
      new THREE.Vector3(285, 0.2, 35),
      new THREE.Vector3(375, 0.0, -35),
      new THREE.Vector3(470, 0.0, -105), // Underpass
      new THREE.Vector3(555, 1.5, -180), // Degner 1
      new THREE.Vector3(625, 3.0, -135), // Degner 2
      new THREE.Vector3(695, 4.5, -225), // Hairpin entry
      new THREE.Vector3(650, 5.5, -310), // Hairpin exit
      new THREE.Vector3(775, 8.5, -450), // 200R
      new THREE.Vector3(880, 10.5, -515), // Spoon entry
      new THREE.Vector3(835, 11.5, -605), // Spoon exit
      new THREE.Vector3(745, 11.8, -485), // Smooth transition out of Spoon
      new THREE.Vector3(660, 12.0, -370), // Back straight
      new THREE.Vector3(470, 12.0, -105), // Overpass bridge (12m above underpass)
      new THREE.Vector3(375, 7.0, -15),  // 130R
      new THREE.Vector3(235, 2.5, -175), // Casio Triangle entry
      new THREE.Vector3(145, 1.0, -235),
      new THREE.Vector3(55, 0.5, -310),
      new THREE.Vector3(-14, 0.0, -350)
    ];
  }

  if (trackId === 'hanoi') {
    // Hanoi Street Circuit (~4.5km, Medium-Hard): T1-T2 Roundabout, Twin Long Straights, T11 Hairpin & T12-T22 Street Esses
    return [
      new THREE.Vector3(0, 0.2, -220),
      new THREE.Vector3(0, 0.2, 180),
      new THREE.Vector3(24, 0.2, 225),      // T1 sharp left
      new THREE.Vector3(85, 0.2, 200),      // T2 roundabout entry
      new THREE.Vector3(128, 0.2, 245),
      new THREE.Vector3(96, 0.2, 295),      // T2 exit
      new THREE.Vector3(35, 0.2, 290),
      new THREE.Vector3(-18, 0.2, 305),     // T3-T4
      new THREE.Vector3(-70, 0.2, 325),     // T5 onto back straight
      new THREE.Vector3(-240, 0.2, 355),
      new THREE.Vector3(-440, 0.2, 390),
      new THREE.Vector3(-610, 0.2, 398),    // T6
      new THREE.Vector3(-658, 0.2, 428),    // T7 roundabout hairpin
      new THREE.Vector3(-662, 0.2, 472),
      new THREE.Vector3(-612, 0.2, 492),    // T8-T9
      new THREE.Vector3(-555, 0.2, 462),
      new THREE.Vector3(-360, 0.2, 422),
      new THREE.Vector3(-160, 0.2, 382),
      new THREE.Vector3(0, 0.2, 355),       // T10
      new THREE.Vector3(175, 0.2, 388),
      new THREE.Vector3(355, 0.2, 438),
      new THREE.Vector3(498, 0.2, 496),     // T11 tight hairpin
      new THREE.Vector3(528, 0.2, 480),
      new THREE.Vector3(506, 0.2, 438),
      new THREE.Vector3(355, 0.2, 368),
      new THREE.Vector3(210, 0.2, 315),
      new THREE.Vector3(165, 0.2, 295),     // T12
      new THREE.Vector3(186, 0.2, 242),
      new THREE.Vector3(216, 0.2, 192),     // T13-T14
      new THREE.Vector3(236, 0.2, 128),     // T15
      new THREE.Vector3(195, 0.2, 68),      // T16-T17
      new THREE.Vector3(142, 0.2, 15),      // T18
      new THREE.Vector3(156, 0.2, -65),     // T19
      new THREE.Vector3(112, 0.2, -135),    // T20
      new THREE.Vector3(76, 0.2, -225),     // T21
      new THREE.Vector3(36, 0.2, -310),     // T22 final hairpin
      new THREE.Vector3(-10, 0.2, -315),
      new THREE.Vector3(-24, 0.2, -270)
    ];
  }

  if (trackId === 'cota') {
    // Circuit of the Americas (~5.5km, Medium-Hard): Uphill Turn 1, Esses, Long Back Straight & Stadium
    return [
      new THREE.Vector3(0, 0.2, -220),
      new THREE.Vector3(0, 0.2, -50),
      new THREE.Vector3(0, 11.0, 150),
      new THREE.Vector3(0, 20.0, 250),     // Iconic steep uphill Turn 1
      new THREE.Vector3(-42, 18.5, 310),
      new THREE.Vector3(-92, 13.5, 240),   // Turn 2 downhill
      new THREE.Vector3(-135, 9.5, 180),   // Esses 3-6
      new THREE.Vector3(-195, 7.0, 175),
      new THREE.Vector3(-215, 5.0, 110),
      new THREE.Vector3(-280, 4.0, 95),
      new THREE.Vector3(-300, 3.0, 25),
      new THREE.Vector3(-370, 2.0, -25),   // Turns 7-10
      new THREE.Vector3(-400, 2.0, -100),
      new THREE.Vector3(-470, 3.0, -135),
      new THREE.Vector3(-525, 4.0, -225),
      new THREE.Vector3(-575, 5.0, -355),
      new THREE.Vector3(-605, 4.0, -435),  // Turn 11 Hairpin
      new THREE.Vector3(-530, 3.0, -430),
      new THREE.Vector3(-360, 2.0, -305),  // Long Back Straight
      new THREE.Vector3(-185, 1.0, -185),
      new THREE.Vector3(-125, 1.0, -140),  // Turn 12 braking
      new THREE.Vector3(-185, 2.0, -80),   // Stadium 13-16
      new THREE.Vector3(-245, 3.0, -105),
      new THREE.Vector3(-205, 3.0, -175),
      new THREE.Vector3(-165, 2.0, -235),
      new THREE.Vector3(-235, 1.0, -275),
      new THREE.Vector3(-245, 0.5, -365),  // Turns 17-18 sweeper
      new THREE.Vector3(-175, 0.5, -435),
      new THREE.Vector3(-85, 0.0, -455),   // Turns 19-20
      new THREE.Vector3(-25, 0.0, -370),
      new THREE.Vector3(-8, 0.0, -310)
    ];
  }

  // Autodromo Corsa (~3.4km, Easy-Medium): Monza-inspired Temple of Speed
  return [
    new THREE.Vector3(0, 0, -240),
    new THREE.Vector3(0, 0, 245),
    new THREE.Vector3(22, 0.5, 345),
    new THREE.Vector3(-12, 1.0, 388),
    new THREE.Vector3(52, 1.5, 448),
    new THREE.Vector3(190, 3.0, 475),
    new THREE.Vector3(345, 4.5, 415),
    new THREE.Vector3(425, 5.0, 315),
    new THREE.Vector3(395, 4.0, 235),
    new THREE.Vector3(495, 3.0, 155),
    new THREE.Vector3(540, 2.0, 35),
    new THREE.Vector3(505, 1.0, -145),
    new THREE.Vector3(435, 0.5, -320),
    new THREE.Vector3(305, 0.0, -395),
    new THREE.Vector3(235, 0.5, -335),
    new THREE.Vector3(190, 1.0, -425),
    new THREE.Vector3(75, 0.5, -475),
    new THREE.Vector3(-14, 0.0, -370)
  ];
}

export function getTrackOutlinePoints(trackId: TrackId): THREE.Vector2[] {
  const controlPoints = getTrackControlPoints(trackId);
  const curve = new THREE.CatmullRomCurve3(controlPoints, true, 'catmullrom', 0.45);
  const pts = curve.getSpacedPoints(180);
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const p of pts) {
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.z < minZ) minZ = p.z;
    if (p.z > maxZ) maxZ = p.z;
  }
  const cx = (minX + maxX) * 0.5;
  const cz = (minZ + maxZ) * 0.5;
  const span = Math.max(1, maxX - minX, maxZ - minZ);
  return pts.map((p) => new THREE.Vector2((p.x - cx) / span, (p.z - cz) / span));
}

export function createF1Track(
  textures: GameTextures,
  trackId: TrackId = 'classic',
  weather: WeatherMode = 'dry'
): TrackData {
  const group = new THREE.Group();
  const trackWidth = 15.0;
  const halfW = trackWidth / 2;

  const controlPoints = getTrackControlPoints(trackId);

  const curve = new THREE.CatmullRomCurve3(controlPoints, true, 'catmullrom', 0.45);
  const sampleCount =
    trackId === 'suzuka' || trackId === 'cota' || trackId === 'hanoi' ? 1240 : 1080;
  const totalLength = curve.getLength();
  const rawPoints = curve.getSpacedPoints(sampleCount);
  for (const pt of rawPoints) {
    if (pt.y < 0.05) pt.y = 0.05;
  }

  const samples: TrackSample[] = [];
  let accumDist = 0;

  for (let i = 0; i < sampleCount; i++) {
    const p = rawPoints[i];
    const pPrev = rawPoints[(i - 1 + sampleCount) % sampleCount];
    const pNext = rawPoints[(i + 1) % sampleCount];

    if (i > 0) {
      accumDist += p.distanceTo(pPrev);
    }

    const tangent = new THREE.Vector3().subVectors(pNext, pPrev).normalize();
    const up = new THREE.Vector3(0, 1, 0);
    const right = new THREE.Vector3().crossVectors(tangent, up).normalize();
    const normal = new THREE.Vector3().crossVectors(right, tangent).normalize();

    // Curvature estimate
    const tPrev = new THREE.Vector3().subVectors(p, pPrev).normalize();
    const tNext = new THREE.Vector3().subVectors(pNext, p).normalize();
    const curvature = tPrev.angleTo(tNext);

    samples.push({
      position: p,
      tangent,
      normal,
      right,
      width: trackWidth,
      distance: accumDist,
      curvature
    });
  }

  // 1. Ground Terrain Plane (Grass for Classic/Alpine, Dark Urban Tarmac for Night GP)
  const groundGeo = new THREE.PlaneGeometry(3600, 3600);
  groundGeo.rotateX(-Math.PI / 2);
  const groundMat =
    trackId === 'night'
      ? new THREE.MeshStandardMaterial({ color: 0x161a24, roughness: 0.9, metalness: 0.08 })
      : new THREE.MeshStandardMaterial({
          map: textures.grassMap,
          color: trackId === 'cota' ? 0xc2af72 : 0xffffff,
          roughness: 0.94,
          metalness: 0.02
        });
  const ground = new THREE.Mesh(groundGeo, groundMat);
  ground.position.set(320, -0.35, 0);
  ground.receiveShadow = true;
  group.add(ground);

  // 2. Gravel / Runoff Apron outside track
  const runoffGeo = buildRibbonGeometry(
    samples,
    () => -(halfW + 7.5),
    () => halfW + 7.5,
    -0.06,
    8
  );
  const runoffMat =
    trackId === 'night' || trackId === 'hanoi'
      ? new THREE.MeshStandardMaterial({
          color: trackId === 'night' ? 0x242936 : 0x3b4252,
          roughness: 0.85,
          metalness: 0.06,
          side: THREE.DoubleSide
        })
      : new THREE.MeshStandardMaterial({
          map: textures.gravelMap,
          bumpMap: textures.gravelBump,
          bumpScale: 0.09,
          color: trackId === 'cota' ? 0xd8bfa6 : 0xffffff,
          roughness: 0.94,
          metalness: 0.02,
          side: THREE.DoubleSide
        });
  const runoff = new THREE.Mesh(runoffGeo, runoffMat);
  runoff.receiveShadow = true;
  group.add(runoff);

  // 3. Main Asphalt Track Ribbon
  const isWet = weather === 'wet';
  const asphaltGeo = buildRibbonGeometry(samples, () => -halfW, () => halfW, 0.0, 16);
  const asphaltMat = new THREE.MeshStandardMaterial({
    map: textures.asphaltMap,
    roughnessMap: isWet ? undefined : textures.asphaltRoughness,
    bumpMap: textures.asphaltBump,
    bumpScale: isWet ? 0.018 : 0.035,
    roughness: isWet ? 0.18 : 0.94,
    metalness: isWet ? 0.30 : 0.02,
    envMapIntensity: isWet ? 1.7 : 0.55,
    side: THREE.DoubleSide
  });
  const asphalt = new THREE.Mesh(asphaltGeo, asphaltMat);
  asphalt.receiveShadow = true;
  group.add(asphalt);

  // 3b. Dynamic Racing / Braking Line (Green = Flat-out, Yellow = Lift, Red = Heavy Braking)
  const lineHalfW = 0.44;
  const linePos: number[] = [];
  const lineCol: number[] = [];
  const lineIdx: number[] = [];
  const cGreen = new THREE.Color(0x22c55e);
  const cYellow = new THREE.Color(0xfacc15);
  const cRed = new THREE.Color(0xef4444);
  const tmpCol = new THREE.Color();

  for (let i = 0; i <= sampleCount; i++) {
    const s = samples[i % sampleCount];
    let weightedCurv = 0;
    for (let look = 1; look <= 28; look++) {
      const nxt = samples[(i + look) % sampleCount];
      const weight = 1 - (look - 1) / 28;
      weightedCurv = Math.max(weightedCurv, nxt.curvature * (0.45 + 0.55 * weight));
    }
    const tBrake = THREE.MathUtils.clamp((weightedCurv - 0.011) / 0.028, 0, 1);
    if (tBrake < 0.45) {
      tmpCol.lerpColors(cGreen, cYellow, tBrake / 0.45);
    } else {
      tmpCol.lerpColors(cYellow, cRed, (tBrake - 0.45) / 0.55);
    }

    const pL = s.position.clone().addScaledVector(s.right, -lineHalfW);
    const pR = s.position.clone().addScaledVector(s.right, lineHalfW);
    linePos.push(pL.x, pL.y + 0.024, pL.z, pR.x, pR.y + 0.024, pR.z);
    lineCol.push(tmpCol.r, tmpCol.g, tmpCol.b, tmpCol.r, tmpCol.g, tmpCol.b);
    if (i < sampleCount) {
      const b = i * 2;
      lineIdx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
    }
  }
  const racingLineGeo = new THREE.BufferGeometry();
  racingLineGeo.setAttribute('position', new THREE.Float32BufferAttribute(linePos, 3));
  racingLineGeo.setAttribute('color', new THREE.Float32BufferAttribute(lineCol, 3));
  racingLineGeo.setIndex(lineIdx);
  const racingLineMat = new THREE.MeshBasicMaterial({
    vertexColors: true,
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2
  });
  const racingLineMesh = new THREE.Mesh(racingLineGeo, racingLineMat);
  racingLineMesh.renderOrder = 1;
  group.add(racingLineMesh);

  // 3c. Auto-Detect Straightaway DRS Zones & Draw Green DRS Activation Lines
  const drsZoneMask = new Array<boolean>(sampleCount).fill(false);
  let runStart = -1;
  const drsLineMat = new THREE.MeshBasicMaterial({ color: 0x22c55e });
  const markDrsRun = (startIdx: number, endIdx: number) => {
    const len = endIdx - startIdx;
    if (len < 42) return;
    const activeStart = startIdx + 6;
    const activeEnd = endIdx - 12;
    if (activeEnd <= activeStart) return;
    for (let k = activeStart; k <= activeEnd; k++) {
      drsZoneMask[k % sampleCount] = true;
    }
    for (const markerIdx of [activeStart, activeEnd]) {
      const ms = samples[markerIdx % sampleCount];
      const strip = new THREE.Mesh(new THREE.BoxGeometry(trackWidth, 0.02, 0.55), drsLineMat);
      strip.position.set(ms.position.x, ms.position.y + 0.022, ms.position.z);
      strip.rotation.y = Math.atan2(ms.tangent.x, ms.tangent.z);
      group.add(strip);
    }
  };
  for (let i = 0; i < sampleCount; i++) {
    if (samples[i].curvature < 0.0115) {
      if (runStart === -1) runStart = i;
    } else if (runStart !== -1) {
      markDrsRun(runStart, i - 1);
      runStart = -1;
    }
  }
  if (runStart !== -1) {
    markDrsRun(runStart, sampleCount - 1);
  }

  // Crisp White F1 Track Boundary Lines
  const edgeLineMat = new THREE.MeshStandardMaterial({ color: 0xedf2f7, roughness: 0.75 });
  const leftLineGeo = buildRibbonGeometry(samples, () => -halfW + 0.08, () => -halfW + 0.34, 0.012, 16);
  const rightLineGeo = buildRibbonGeometry(samples, () => halfW - 0.34, () => halfW - 0.08, 0.012, 16);
  const leftLine = new THREE.Mesh(leftLineGeo, edgeLineMat);
  const rightLine = new THREE.Mesh(rightLineGeo, edgeLineMat);
  leftLine.receiveShadow = true;
  rightLine.receiveShadow = true;
  group.add(leftLine, rightLine);

  // 4. Red & White FIA Curbs (Left & Right shoulders)
  const curbMat = new THREE.MeshStandardMaterial({
    map: textures.curbMap,
    roughness: 0.7,
    metalness: 0.05,
    side: THREE.DoubleSide
  });
  const leftCurbGeo = buildRibbonGeometry(samples, () => -(halfW + 1.3), () => -halfW + 0.05, 0.02, 2.5);
  const rightCurbGeo = buildRibbonGeometry(samples, () => halfW - 0.05, () => halfW + 1.3, 0.02, 2.5);
  const leftCurb = new THREE.Mesh(leftCurbGeo, curbMat);
  const rightCurb = new THREE.Mesh(rightCurbGeo, curbMat);
  leftCurb.receiveShadow = true;
  rightCurb.receiveShadow = true;
  group.add(leftCurb, rightCurb);

  // 5. Outer & Inner Safety Barriers (Tecpro red/white blocks + Armco corrugated steel)
  const barrierMat = new THREE.MeshStandardMaterial({
    map: textures.barrierMap,
    bumpMap: textures.barrierBump,
    bumpScale: 0.045,
    roughness: 0.52,
    metalness: 0.32,
    side: THREE.DoubleSide
  });
  const leftWallGeo = buildWallGeometry(samples, -(halfW + 7.8), 1.15, 0.45, -0.05);
  const rightWallGeo = buildWallGeometry(samples, halfW + 7.8, 1.15, 0.45, -0.05);
  const leftWall = new THREE.Mesh(leftWallGeo, barrierMat);
  const rightWall = new THREE.Mesh(rightWallGeo, barrierMat);
  leftWall.castShadow = true;
  leftWall.receiveShadow = true;
  rightWall.castShadow = true;
  rightWall.receiveShadow = true;
  group.add(leftWall, rightWall);

  // 6. Start / Finish Line & Gantry with 5 Red Lights
  const startSample = samples[0];
  const startAngle = Math.atan2(startSample.tangent.x, startSample.tangent.z);

  const startLineMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(trackWidth - 0.6, 3.2),
    new THREE.MeshStandardMaterial({ map: textures.startLineMap, roughness: 0.75 })
  );
  startLineMesh.rotation.x = -Math.PI / 2;
  startLineMesh.rotation.z = -startAngle;
  startLineMesh.position.copy(startSample.position).add(new THREE.Vector3(0, 0.025, 0));
  startLineMesh.receiveShadow = true;
  group.add(startLineMesh);

  // Starting Grid Boxes (P1-P10 staggered slots behind start line)
  const gridLineMat = new THREE.MeshBasicMaterial({ color: 0xe2e8f0 });
  for (let slot = 0; slot < 10; slot++) {
    const isLeftSlot = slot % 2 === 0;
    const zBack = -8 - slot * 8;
    const xSlot = isLeftSlot ? -2.8 : 2.8;
    const frontBar = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 0.16), gridLineMat);
    frontBar.rotation.x = -Math.PI / 2;
    frontBar.rotation.z = -startAngle;
    frontBar.position
      .copy(startSample.position)
      .addScaledVector(startSample.tangent, zBack + 2.2)
      .addScaledVector(startSample.right, xSlot);
    frontBar.position.y += 0.022;
    group.add(frontBar);

    for (const sSide of [-1, 1]) {
      const sideBar = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 1.3), gridLineMat);
      sideBar.rotation.x = -Math.PI / 2;
      sideBar.rotation.z = -startAngle;
      sideBar.position
        .copy(startSample.position)
        .addScaledVector(startSample.tangent, zBack + 1.55)
        .addScaledVector(startSample.right, xSlot + sSide * 1.07);
      sideBar.position.y += 0.022;
      group.add(sideBar);
    }
  }

  // Detailed FIA F1 Starting Gantry Bridge (open steel lattice truss + dual-lens 5-pod lights)
  const gantryGroup = new THREE.Group();
  gantryGroup.position.copy(startSample.position);
  gantryGroup.rotation.y = startAngle;

  const trussMat = new THREE.MeshStandardMaterial({ color: 0x262b35, metalness: 0.82, roughness: 0.28 });
  const redBannerMat = new THREE.MeshStandardMaterial({ color: 0xcc0000, roughness: 0.35, metalness: 0.25 });
  const carbonHousingMat = new THREE.MeshStandardMaterial({ color: 0x111318, roughness: 0.4, metalness: 0.3 });
  const concretePlinthMat = new THREE.MeshStandardMaterial({ color: 0x646b75, roughness: 0.85 });

  // Open steel lattice pillars on left & right
  for (const side of [-1, 1]) {
    const legX = side * (halfW + 1.6);
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.7, 1.3), concretePlinthMat);
    plinth.position.set(legX, 0.35, 0);
    plinth.castShadow = true;
    gantryGroup.add(plinth);

    for (const cx of [-0.36, 0.36]) {
      for (const cz of [-0.36, 0.36]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.11, 6.4, 0.11), trussMat);
        post.position.set(legX + cx, 3.5, cz);
        post.castShadow = true;
        gantryGroup.add(post);
      }
    }
    for (let h = 1.1; h <= 6.0; h += 1.2) {
      const collar = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.09, 0.84), trussMat);
      collar.position.set(legX, h, 0);
      gantryGroup.add(collar);
    }
  }

  // Overhead open lattice span + sponsor fascia
  const bridgeSpan = trackWidth + 4.0;
  for (const ty of [5.45, 6.65]) {
    for (const tz of [-0.45, 0.45]) {
      const chord = new THREE.Mesh(new THREE.BoxGeometry(bridgeSpan, 0.12, 0.12), trussMat);
      chord.position.set(0, ty, tz);
      chord.castShadow = true;
      gantryGroup.add(chord);
    }
  }
  for (let bx = -halfW - 1.2; bx <= halfW + 1.2; bx += 1.6) {
    for (const tz of [-0.45, 0.45]) {
      const strut = new THREE.Mesh(new THREE.BoxGeometry(0.09, 1.2, 0.09), trussMat);
      strut.position.set(bx, 6.05, tz);
      gantryGroup.add(strut);
    }
  }

  // Sleek front/rear sponsor fascia mounted to gantry
  const fascia = new THREE.Mesh(new THREE.BoxGeometry(trackWidth + 1.8, 0.92, 0.14), redBannerMat);
  fascia.position.set(0, 6.1, -0.52);
  fascia.castShadow = true;
  gantryGroup.add(fascia);

  const fasciaTrim = new THREE.Mesh(new THREE.BoxGeometry(trackWidth + 1.82, 0.12, 0.16), carbonHousingMat);
  fasciaTrim.position.set(0, 5.6, -0.52);
  gantryGroup.add(fasciaTrim);

  // Suspended FIA 5-Pod Starting Light Bar (dual vertical lenses + sun visor hoods)
  const lightBarMount = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.16, 0.35), carbonHousingMat);
  lightBarMount.position.set(0, 5.32, -0.55);
  gantryGroup.add(lightBarMount);

  const gantryLights: THREE.MeshStandardMaterial[] = [];
  for (let i = 0; i < 5; i++) {
    // Flip X so i=0 is on the LEFT when viewed from the starting grid facing +Z
    const px = (2 - i) * 1.18;
    const pod = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.96, 0.32), carbonHousingMat);
    pod.position.set(px, 4.82, -0.58);
    pod.castShadow = true;
    gantryGroup.add(pod);

    // Sun visor hood above & sides of each pod
    const hood = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.08, 0.24), carbonHousingMat);
    hood.position.set(px, 5.28, -0.78);
    gantryGroup.add(hood);

    const lampMat = new THREE.MeshStandardMaterial({
      color: 0x240606,
      emissive: new THREE.Color(0xff1414),
      emissiveIntensity: 0
    });
    gantryLights.push(lampMat);

    // Dual vertical FIA LED lenses per pod
    for (const ly of [5.02, 4.62]) {
      const bezel = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.06, 18), trussMat);
      bezel.rotation.x = Math.PI / 2;
      bezel.position.set(px, ly, -0.74);
      gantryGroup.add(bezel);

      const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.08, 18), lampMat);
      lamp.rotation.x = Math.PI / 2;
      lamp.position.set(px, ly, -0.76);
      gantryGroup.add(lamp);
    }
  }
  group.add(gantryGroup);

  // 7. Pit Building & Grandstands along Main Straight (with Nano Banana textures)
  const pitSideDark = new THREE.MeshStandardMaterial({ color: 0x20242c, metalness: 0.35, roughness: 0.55 });
  const pitFacadeMat = new THREE.MeshStandardMaterial({
    map: textures.pitBuildingMap,
    roughness: 0.42,
    metalness: 0.25
  });
  const pitBuilding = new THREE.Mesh(
    new THREE.BoxGeometry(12, 8.2, 118),
    [pitFacadeMat, pitSideDark, pitSideDark, pitSideDark, pitSideDark, pitSideDark]
  );
  pitBuilding.position.set(-(halfW + 18), 4.1, -35);
  pitBuilding.castShadow = true;
  pitBuilding.receiveShadow = true;
  group.add(pitBuilding);

  // Red Pit Roof Fascia
  const pitRoof = new THREE.Mesh(
    new THREE.BoxGeometry(13.2, 1.1, 119),
    redBannerMat
  );
  pitRoof.position.set(-(halfW + 18), 8.6, -35);
  group.add(pitRoof);

  // Main Grandstands on opposite side (real 3D tiered stadium seating facing the track)
  const standConcreteMat = new THREE.MeshStandardMaterial({ color: 0x3b414d, roughness: 0.8 });
  const standCrowdMat = new THREE.MeshStandardMaterial({
    map: textures.grandstandMap,
    roughness: 0.78,
    metalness: 0.04
  });
  const standRoofMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.4, roughness: 0.4 });
  const standRailMat = new THREE.MeshStandardMaterial({ color: 0xdc0000, metalness: 0.5, roughness: 0.35 });

  for (let g = 0; g < 3; g++) {
    const standGroup = new THREE.Group();
    const zCenter = -75 + g * 58;
    const xBase = halfW + 13.5;
    standGroup.position.set(xBase, 0, zCenter);

    // Front concrete retaining wall
    const frontWall = new THREE.Mesh(new THREE.BoxGeometry(0.9, 2.2, 48), standConcreteMat);
    frontWall.position.set(0, 1.1, 0);
    frontWall.castShadow = true;
    frontWall.receiveShadow = true;
    standGroup.add(frontWall);

    // Front red safety railing
    const frontRail = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 48), standRailMat);
    frontRail.position.set(-0.2, 2.55, 0);
    standGroup.add(frontRail);

    // 6 Stepped concrete tiers rising away from the track
    for (let t = 0; t < 6; t++) {
      const tierH = 2.2 + t * 1.15;
      const tier = new THREE.Mesh(new THREE.BoxGeometry(2.3, tierH, 47.6), standConcreteMat);
      tier.position.set(1.4 + t * 2.1, tierH * 0.5, 0);
      tier.castShadow = true;
      tier.receiveShadow = true;
      standGroup.add(tier);
    }

    // Sloped spectator seating surface resting on top of the stepped tiers
    const crowdSlope = new THREE.Mesh(new THREE.PlaneGeometry(47.4, 13.4), standCrowdMat);
    crowdSlope.position.set(6.8, 5.45, 0);
    crowdSlope.rotation.order = 'YXZ';
    crowdSlope.rotation.y = -Math.PI / 2;
    crowdSlope.rotation.x = -1.04; // ~29 deg stadium rake facing track and sky
    crowdSlope.receiveShadow = true;
    standGroup.add(crowdSlope);

    // Side concrete retaining walls
    for (const sEnd of [-1, 1]) {
      const endWall = new THREE.Mesh(new THREE.BoxGeometry(13.6, 8.6, 0.6), standConcreteMat);
      endWall.position.set(6.8, 4.3, sEnd * 24.0);
      endWall.castShadow = true;
      standGroup.add(endWall);
    }

    // Rear steel support columns
    for (let p = -2; p <= 2; p++) {
      const col = new THREE.Mesh(new THREE.BoxGeometry(0.55, 11.8, 0.55), trussMat);
      col.position.set(13.2, 5.9, p * 11);
      col.castShadow = true;
      standGroup.add(col);
    }

    // Cantilevered stadium roof
    const roof = new THREE.Mesh(new THREE.BoxGeometry(16.8, 0.5, 49), standRoofMat);
    roof.position.set(6.2, 11.6, 0);
    roof.rotation.z = 0.11;
    roof.castShadow = true;
    standGroup.add(roof);

    // Red roof trim fascia
    const roofTrim = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.65, 49.1), standRailMat);
    roofTrim.position.set(-2.1, 10.65, 0);
    standGroup.add(roofTrim);

    group.add(standGroup);
  }

  // 8. Trackside Sponsor Boards, Braking Markers (150/100/50m) & Floodlight Poles
  const boardGeo = new THREE.BoxGeometry(0.28, 1.9, 7.2);
  const legGeo = new THREE.CylinderGeometry(0.08, 0.1, 1.4, 6);
  const sponsorMat = new THREE.MeshStandardMaterial({
    map: textures.sponsorBoardMap,
    roughness: 0.38,
    metalness: 0.12
  });
  const boardMatDark = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.45 });
  const boardLegMat = new THREE.MeshStandardMaterial({ color: 0x374151, metalness: 0.7, roughness: 0.35 });

  for (let i = 0; i < sampleCount; i += 24) {
    const s = samples[i];
    if (s.curvature > 0.035) continue;
    const angle = Math.atan2(s.tangent.x, s.tangent.z);
    const side = (i / 24) % 2 === 0 ? 1 : -1;
    const pos = s.position.clone().addScaledVector(s.right, side * (halfW + 9.4));
    if (pos.z > -105 && pos.z < 85 && Math.abs(pos.x) < 42) continue;

    const boardGroup = new THREE.Group();
    boardGroup.position.copy(pos);
    boardGroup.rotation.y = angle;

    const board = new THREE.Mesh(boardGeo, [
      sponsorMat,
      sponsorMat,
      boardMatDark,
      boardMatDark,
      boardMatDark,
      boardMatDark
    ]);
    board.position.y = 2.1;
    board.castShadow = true;
    boardGroup.add(board);

    for (const lz of [-2.4, 2.4]) {
      const leg = new THREE.Mesh(legGeo, boardLegMat);
      leg.position.set(0, 0.65, lz);
      leg.castShadow = true;
      boardGroup.add(leg);
    }

    group.add(boardGroup);
  }

  // Floodlight Poles along the circuit (denser & brighter on Night GP)
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x3b4252, metalness: 0.7, roughness: 0.35 });
  const floodLampMat = new THREE.MeshStandardMaterial({
    color: 0xfff8e7,
    emissive: new THREE.Color(trackId === 'night' ? 0xdbeafe : 0xffe8b8),
    emissiveIntensity: trackId === 'night' ? 3.2 : 1.8
  });
  const poleStep = trackId === 'night' ? 24 : 45;
  for (let i = 0; i < sampleCount; i += poleStep) {
    const s = samples[i];
    const side = (i / poleStep) % 2 === 0 ? -1 : 1;
    const polePos = s.position.clone().addScaledVector(s.right, side * (halfW + 10.5));

    // Skip poles that would pierce an overpass bridge or encroach on an adjacent track segment
    let blocked = false;
    for (let j = 0; j < sampleCount; j += 3) {
      const distIdx = Math.min(Math.abs(j - i), sampleCount - Math.abs(j - i));
      if (distIdx < 10) continue;
      const dx = polePos.x - samples[j].position.x;
      const dz = polePos.z - samples[j].position.z;
      if (dx * dx + dz * dz < (halfW + 11.5) * (halfW + 11.5)) {
        blocked = true;
        break;
      }
    }
    if (blocked) continue;

    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.22, 11, 8), poleMat);
    pole.position.set(polePos.x, polePos.y + 5.5, polePos.z);
    pole.castShadow = true;
    group.add(pole);

    const head = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.5, 0.75), floodLampMat);
    head.position.set(polePos.x, polePos.y + 11.1, polePos.z);
    head.rotation.y = Math.atan2(s.tangent.x, s.tangent.z);
    group.add(head);
  }

  // Braking Zone Marker Boards (150m, 100m, 50m) & Rubber Skidmarks
  const makeBrakeBoardMat = (label: string) => {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#111827';
    ctx.fillRect(0, 0, 128, 128);
    ctx.strokeStyle = '#ef4444';
    ctx.lineWidth = 8;
    ctx.strokeRect(4, 4, 120, 120);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 66px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, 64, 66);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return new THREE.MeshStandardMaterial({ map: tex, roughness: 0.4 });
  };
  const brakeMats = [
    { offsetIdx: 38, mat: makeBrakeBoardMat('150') },
    { offsetIdx: 25, mat: makeBrakeBoardMat('100') },
    { offsetIdx: 12, mat: makeBrakeBoardMat('50') }
  ];
  const skidMat = new THREE.MeshBasicMaterial({
    color: 0x0b0c0e,
    transparent: true,
    opacity: 0.36,
    depthWrite: false
  });

  // Detect major corner entries where curvature rises after a straight
  let lastCornerIdx = -80;
  for (let i = 45; i < sampleCount - 10; i++) {
    if (samples[i].curvature > 0.032 && samples[i - 15].curvature < 0.015 && i - lastCornerIdx > 70) {
      lastCornerIdx = i;
      for (const bm of brakeMats) {
        const idx = (i - bm.offsetIdx + sampleCount) % sampleCount;
        const s = samples[idx];
        const angle = Math.atan2(s.tangent.x, s.tangent.z);
        for (const side of [-1, 1]) {
          const boardPos = s.position.clone().addScaledVector(s.right, side * (halfW + 6.7));
          let onRoad = false;
          for (let j = 0; j < sampleCount; j += 2) {
            const dx = boardPos.x - samples[j].position.x;
            const dz = boardPos.z - samples[j].position.z;
            if (dx * dx + dz * dz < (halfW + 5.8) * (halfW + 5.8)) {
              onRoad = true;
              break;
            }
          }
          if (onRoad) continue;
          const marker = new THREE.Mesh(new THREE.BoxGeometry(1.85, 1.55, 0.16), bm.mat);
          marker.position.set(boardPos.x, boardPos.y + 1.48, boardPos.z);
          marker.rotation.y = angle;
          marker.castShadow = true;
          group.add(marker);

          // Steel support post anchoring the braking board into the ground
          const post = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.25, 0.16), trussMat);
          post.position.set(boardPos.x, boardPos.y + 0.45, boardPos.z);
          post.rotation.y = angle;
          post.castShadow = true;
          group.add(post);
        }
      }
      // Paint dual tire skidmarks into braking zone
      for (let k = i - 24; k <= i; k += 2) {
        const s = samples[(k + sampleCount) % sampleCount];
        const angle = Math.atan2(s.tangent.x, s.tangent.z);
        for (const tireOff of [-0.82, 0.82]) {
          const skid = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 6.2), skidMat);
          skid.position.copy(s.position).addScaledVector(s.right, tireOff);
          skid.position.y += 0.018;
          skid.rotation.x = -Math.PI / 2;
          skid.rotation.z = -angle;
          group.add(skid);
        }
      }
    }
  }

  // 9. Scenery & Track-Specific Landmarks
  let ferrisWheelRef: THREE.Group | null = null;

  if (trackId === 'suzuka') {
    const { group: wheelGroup, wheel } = buildSuzukaFerrisWheel(new THREE.Vector3(165, 0, -340));
    ferrisWheelRef = wheel;
    group.add(wheelGroup);

    // Concrete overpass bridge piers (twin columns + crossbeam) scanned outward until clear of lower road
    const pierMat = new THREE.MeshStandardMaterial({ color: 0x9ca3af, roughness: 0.85 });
    let overIdx = -1;
    let bestOverDist = Infinity;
    for (let i = 0; i < sampleCount; i++) {
      const sp = samples[i].position;
      if (sp.y > 8.0) {
        const d = (sp.x - 470) * (sp.x - 470) + (sp.z + 105) * (sp.z + 105);
        if (d < bestOverDist) {
          bestOverDist = d;
          overIdx = i;
        }
      }
    }
    if (overIdx >= 0) {
      const isClearOfLower = (px: number, pz: number) => {
        for (let j = 0; j < sampleCount; j += 2) {
          if (samples[j].position.y < 5.0) {
            const dx = px - samples[j].position.x;
            const dz = pz - samples[j].position.z;
            if (dx * dx + dz * dz < (halfW + 8.8) * (halfW + 8.8)) {
              return false;
            }
          }
        }
        return true;
      };

      for (const dir of [-1, 1]) {
        for (let step = 4; step <= 45; step++) {
          const pIdx = (overIdx + dir * step + sampleCount) % sampleCount;
          const s = samples[pIdx];
          if (s.position.y < 3.5) break;

          const colL = s.position.clone().addScaledVector(s.right, -(halfW + 1.2));
          const colR = s.position.clone().addScaledVector(s.right, halfW + 1.2);
          if (!isClearOfLower(colL.x, colL.z) || !isClearOfLower(colR.x, colR.z)) {
            continue;
          }

          const pierH = s.position.y - 0.15;
          const colGeo = new THREE.CylinderGeometry(0.85, 1.05, pierH, 10);
          for (const cp of [colL, colR]) {
            const col = new THREE.Mesh(colGeo, pierMat);
            col.position.set(cp.x, pierH * 0.5, cp.z);
            col.castShadow = true;
            col.receiveShadow = true;
            group.add(col);
          }

          const beam = new THREE.Mesh(
            new THREE.BoxGeometry(trackWidth + 3.6, 1.1, 2.1),
            pierMat
          );
          beam.position.set(s.position.x, s.position.y - 0.62, s.position.z);
          beam.rotation.y = Math.atan2(s.tangent.x, s.tangent.z);
          beam.castShadow = true;
          beam.receiveShadow = true;
          group.add(beam);
          break;
        }
      }
    }
  } else if (trackId === 'hanoi') {
    group.add(buildHanoiStadium(new THREE.Vector3(-140, 0, 50)));
  } else if (trackId === 'cota') {
    group.add(buildCotaTower(new THREE.Vector3(-135, 0, -345)));
    group.add(buildCotaTurn1Flag(new THREE.Vector3(38, 19.5, 275)));
  }

  if (trackId === 'night' || trackId === 'hanoi') {
    const isNight = trackId === 'night';
    const cityMat = new THREE.MeshStandardMaterial({
      map: textures.cityBuildingMap,
      emissiveMap: textures.cityBuildingMap,
      emissive: new THREE.Color(isNight ? 0xdbeafe : 0x94a3b8),
      emissiveIntensity: isNight ? 0.82 : 0.08,
      roughness: isNight ? 0.35 : 0.45,
      metalness: isNight ? 0.55 : 0.35
    });
    const roofMat = new THREE.MeshStandardMaterial({
      color: isNight ? 0x111827 : 0x475569,
      roughness: 0.7
    });
    const bldgCount = isNight ? 58 : 42;
    const bDummy = new THREE.Object3D();
    const bMesh = new THREE.InstancedMesh(
      new THREE.BoxGeometry(1, 1, 1),
      [cityMat, cityMat, roofMat, roofMat, cityMat, cityMat],
      bldgCount
    );
    bMesh.castShadow = true;
    bMesh.receiveShadow = true;

    let bPlaced = 0;
    let bTries = 0;
    while (bPlaced < bldgCount && bTries < 900) {
      bTries++;
      const idx = Math.floor(Math.random() * sampleCount);
      const s = samples[idx];
      const side = Math.random() > 0.5 ? 1 : -1;
      const dist = halfW + (isNight ? 24 : 30) + Math.random() * 55;
      const pos = s.position.clone().addScaledVector(s.right, side * dist);
      if (pos.z > -120 && pos.z < 90 && Math.abs(pos.x) < 50) continue;
      if (!isNight && pos.x > -220 && pos.x < -55 && pos.z > -35 && pos.z < 135) continue;

      let tooClose = false;
      for (let j = 0; j < sampleCount; j += 10) {
        const dx = pos.x - samples[j].position.x;
        const dz = pos.z - samples[j].position.z;
        if (dx * dx + dz * dz < (halfW + 18) * (halfW + 18)) {
          tooClose = true;
          break;
        }
      }
      if (tooClose) continue;

      const bw = 16 + Math.random() * 18;
      const bd = 16 + Math.random() * 18;
      const bh = isNight ? 32 + Math.random() * 78 : 22 + Math.random() * 54;
      bDummy.position.set(pos.x, bh * 0.5 - 0.5, pos.z);
      bDummy.rotation.set(0, Math.atan2(s.tangent.x, s.tangent.z), 0);
      bDummy.scale.set(bw, bh, bd);
      bDummy.updateMatrix();
      bMesh.setMatrixAt(bPlaced, bDummy.matrix);
      bPlaced++;
    }
    bMesh.count = bPlaced;
    bMesh.instanceMatrix.needsUpdate = true;
    group.add(bMesh);
  }

  if (trackId !== 'night') {
  const treeCount = trackId === 'cota' ? 130 : trackId === 'hanoi' ? 160 : 360;
  const trunkGeo = new THREE.CylinderGeometry(0.24, 0.44, 3.6, 8);
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x4e3a2b, roughness: 0.92 });
  const crownGeo = new THREE.IcosahedronGeometry(2.1, 1);
  const crownMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.88, metalness: 0.02 });

  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCount);
  const crowns = new THREE.InstancedMesh(crownGeo, crownMat, treeCount * 3);
  trunks.castShadow = true;
  crowns.castShadow = true;
  crowns.receiveShadow = true;

  const foliagePalette = [
    new THREE.Color(0x284e27),
    new THREE.Color(0x325e2b),
    new THREE.Color(0x3d6b30),
    new THREE.Color(0x244624)
  ];

  const dummy = new THREE.Object3D();
  const treePlacements: { pos: THREE.Vector3; rotY: number; scale: number }[] = [];
  let placed = 0;
  let attempts = 0;
  while (placed < treeCount && attempts < 2000) {
    attempts++;
    const idx = Math.floor(Math.random() * sampleCount);
    const s = samples[idx];
    const side = Math.random() > 0.5 ? 1 : -1;
    const distFromTrack = halfW + 16 + Math.random() * 65;
    const pos = s.position.clone().addScaledVector(s.right, side * distFromTrack);

    // Exclude trees from Pit Building & Grandstand zones along Main Straight
    if (pos.z > -115 && pos.z < 85 && Math.abs(pos.x) < 48) {
      continue;
    }

    // Ensure tree is not too close to another segment of the track
    let tooClose = false;
    for (let j = 0; j < sampleCount; j += 10) {
      const dx = pos.x - samples[j].position.x;
      const dz = pos.z - samples[j].position.z;
      if (dx * dx + dz * dz < (halfW + 12) * (halfW + 12)) {
        tooClose = true;
        break;
      }
    }
    if (tooClose) continue;

    // Ground trees firmly onto the grass terrain plane (y = -0.35)
    pos.y = -0.38;

    const scale = 0.8 + Math.random() * 0.9;
    const rotY = Math.random() * Math.PI * 2;
    treePlacements.push({ pos, rotY, scale });

    dummy.position.set(pos.x, pos.y + 1.7 * scale, pos.z);
    dummy.rotation.set(0, rotY, 0);
    dummy.scale.setScalar(scale);
    dummy.updateMatrix();
    trunks.setMatrixAt(placed, dummy.matrix);

    // 3 overlapping organic foliage clusters per tree
    const baseColor = foliagePalette[placed % foliagePalette.length];
    const clusterOffsets = [
      { x: 0, y: 4.9, z: 0, s: 1.15 },
      { x: 0.95, y: 4.1, z: 0.5, s: 0.88 },
      { x: -0.9, y: 4.3, z: -0.5, s: 0.92 }
    ];
    for (let c = 0; c < 3; c++) {
      const co = clusterOffsets[c];
      dummy.position.set(pos.x + co.x * scale, pos.y + co.y * scale, pos.z + co.z * scale);
      dummy.rotation.set(Math.random() * 0.4, Math.random() * Math.PI * 2, Math.random() * 0.4);
      dummy.scale.set(scale * co.s, scale * co.s * 0.88, scale * co.s);
      dummy.updateMatrix();
      const cIdx = placed * 3 + c;
      crowns.setMatrixAt(cIdx, dummy.matrix);
      crowns.setColorAt(cIdx, baseColor);
    }
    placed++;
  }
  trunks.count = placed;
  crowns.count = placed * 3;
  if (crowns.instanceColor) crowns.instanceColor.needsUpdate = true;
  group.add(trunks, crowns);

  // Add low bushes/shrubs near trees and track perimeter for rich ground depth
  const bushCount = Math.min(240, placed);
  const bushGeo = new THREE.IcosahedronGeometry(1.1, 1);
  const bushMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92, metalness: 0.0 });
  const bushes = new THREE.InstancedMesh(bushGeo, bushMat, bushCount);
  bushes.castShadow = true;
  bushes.receiveShadow = true;
  for (let b = 0; b < bushCount; b++) {
    const pl = treePlacements[(b * 3) % treePlacements.length];
    const bScale = 0.7 + (b % 5) * 0.22;
    dummy.position.set(
      pl.pos.x + Math.sin(b * 2.1) * 3.8,
      -0.15,
      pl.pos.z + Math.cos(b * 1.7) * 3.8
    );
    dummy.rotation.set(0, b * 1.3, 0);
    dummy.scale.set(bScale * 1.4, bScale * 0.72, bScale * 1.2);
    dummy.updateMatrix();
    bushes.setMatrixAt(b, dummy.matrix);
    bushes.setColorAt(b, foliagePalette[b % foliagePalette.length]);
  }
  if (bushes.instanceColor) bushes.instanceColor.needsUpdate = true;
  group.add(bushes);

  // Load realistic external GLB tree models & instance them cleanly
  const buildInstancedTree = (
    targetObj: THREE.Object3D,
    targetHeight: number,
    placements: { pos: THREE.Vector3; rotY: number; scale: number }[]
  ) => {
    if (placements.length === 0) return;
    targetObj.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(targetObj);
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);

    const normScale = targetHeight / Math.max(0.1, size.y);
    const normMat = new THREE.Matrix4()
      .makeScale(normScale, normScale, normScale)
      .multiply(new THREE.Matrix4().makeTranslation(-center.x, -box.min.y, -center.z));

    const instDummy = new THREE.Object3D();

    targetObj.traverse((child) => {
      if (!(child as THREE.Mesh).isMesh) return;
      const srcMesh = child as THREE.Mesh;
      const geo = srcMesh.geometry.clone();
      // Remove any corrupted/dark vertex color attribute from Sketchfab FBX conversions
      if (geo.getAttribute('color')) {
        geo.deleteAttribute('color');
      }
      const bakeMat = new THREE.Matrix4().multiplyMatrices(normMat, srcMesh.matrixWorld);
      geo.applyMatrix4(bakeMat);

      const rawMats = Array.isArray(srcMesh.material) ? srcMesh.material : [srcMesh.material];
      const fixedMats = rawMats.map((m) => {
        const mat = m.clone() as THREE.MeshStandardMaterial;
        mat.metalness = 0.0;
        mat.roughness = 0.9;
        mat.envMapIntensity = 0.35;
        mat.vertexColors = false;
        if (srcMesh.name.toLowerCase().includes('leaves')) {
          mat.color.setHex(0x4a6f3a);
        }
        if (!mat.map && mat.color.r + mat.color.g + mat.color.b < 0.25) {
          mat.color.setHex(0x3a5a32);
        }
        if (mat.transparent || mat.alphaMap || (mat.map && mat.alphaTest > 0)) {
          mat.alphaTest = 0.42;
          mat.transparent = false;
          mat.depthWrite = true;
          mat.side = THREE.DoubleSide;
        }
        return mat;
      });

      const inst = new THREE.InstancedMesh(
        geo,
        fixedMats.length === 1 ? fixedMats[0] : fixedMats,
        placements.length
      );
      inst.castShadow = true;
      inst.receiveShadow = true;

      for (let i = 0; i < placements.length; i++) {
        const pl = placements[i];
        instDummy.position.set(pl.pos.x, pl.pos.y, pl.pos.z);
        instDummy.rotation.set(0, pl.rotY, 0);
        instDummy.scale.setScalar(pl.scale);
        instDummy.updateMatrix();
        inst.setMatrixAt(i, instDummy.matrix);
      }
      inst.instanceMatrix.needsUpdate = true;
      group.add(inst);
    });
  };

  const treeLoader = new GLTFLoader();
  const evenPlacements = treePlacements.filter((_, i) => i % 2 === 0);
  const oddPlacements = treePlacements.filter((_, i) => i % 2 === 1);

  treeLoader.load(
    './models/realistic_tree_1.glb',
    (gltf) => {
      buildInstancedTree(gltf.scene, 10.5, evenPlacements);
      trunks.visible = false;
      crowns.visible = false;
    },
    undefined,
    () => {}
  );

  treeLoader.load(
    './models/realistic_tree_2.glb',
    (gltf) => {
      gltf.scene.updateMatrixWorld(true);
      // Extract only the lush green pine node ('5') from the forest pack (skip white-foliage '1','2','12')
      const treeNodeNames = ['5'];
      const extracted: THREE.Object3D[] = [];
      for (const name of treeNodeNames) {
        const found = gltf.scene.getObjectByName(name);
        if (found) extracted.push(found);
      }
      if (extracted.length > 0) {
        const perSpecies = Math.ceil(oddPlacements.length / extracted.length);
        extracted.forEach((node, idx) => {
          const slice = oddPlacements.slice(idx * perSpecies, (idx + 1) * perSpecies);
          buildInstancedTree(node, 11.2, slice);
        });
        trunks.visible = false;
        crowns.visible = false;
      }
    },
    undefined,
    () => {}
  );
  }

  const getClosestSample = (x: number, z: number, hintIdx?: number) => {
    let bestIdx = 0;
    let bestDistSq = Infinity;

    if (hintIdx !== undefined) {
      // Search local window first
      const window = 36;
      for (let offset = -window; offset <= window; offset++) {
        const idx = (hintIdx + offset + sampleCount) % sampleCount;
        const p = samples[idx].position;
        const dx = x - p.x;
        const dz = z - p.z;
        const d2 = dx * dx + dz * dz;
        if (d2 < bestDistSq) {
          bestDistSq = d2;
          bestIdx = idx;
        }
      }
      // Fallback full scan if car jumped far
      if (bestDistSq > 900) {
        for (let i = 0; i < sampleCount; i++) {
          const p = samples[i].position;
          const dx = x - p.x;
          const dz = z - p.z;
          const d2 = dx * dx + dz * dz;
          if (d2 < bestDistSq) {
            bestDistSq = d2;
            bestIdx = i;
          }
        }
      }
    } else {
      for (let i = 0; i < sampleCount; i++) {
        const p = samples[i].position;
        const dx = x - p.x;
        const dz = z - p.z;
        const d2 = dx * dx + dz * dz;
        if (d2 < bestDistSq) {
          bestDistSq = d2;
          bestIdx = i;
        }
      }
    }

    const s = samples[bestIdx];
    const relX = x - s.position.x;
    const relZ = z - s.position.z;
    const lateralOffset = relX * s.right.x + relZ * s.right.z;

    return {
      index: bestIdx,
      sample: s,
      lateralOffset,
      distanceSq: bestDistSq
    };
  };

  const update = (dt: number) => {
    if (ferrisWheelRef) {
      ferrisWheelRef.rotation.z += dt * 0.14;
    }
  };

  return {
    group,
    samples,
    totalLength,
    trackWidth,
    gantryLights,
    drsZoneMask,
    setRacingLineVisible: (visible: boolean) => {
      racingLineMesh.visible = visible;
    },
    update,
    getClosestSample
  };
}
