import * as THREE from 'three';
import { getTrackOutlinePoints } from './track';
import {
  formatMedalBadge,
  getMedalForTime,
  getTrophyTierForTrack,
  loadTrackRecord,
  type MedalTier
} from '../records/trackRecords';
import type { TrackId, WeatherMode } from '../types';

export type GalleryMode = 'trophies' | 'medals';

export interface TrophyTrackMeta {
  id: TrackId;
  name: string;
  subtitle: string;
}

export const TROPHY_TRACKS: TrophyTrackMeta[] = [
  { id: 'classic', name: 'Autodromo Corsa', subtitle: 'Monza Style · Italy' },
  { id: 'night', name: 'Marina Night GP', subtitle: 'Singapore Style · Night' },
  { id: 'alpine', name: 'Alpine Valley GP', subtitle: 'Spa Style · Ardennes' },
  { id: 'suzuka', name: 'Suzuka Fig-8 GP', subtitle: 'Japan · Figure-8' },
  { id: 'hanoi', name: 'Hanoi Street GP', subtitle: 'Vietnam · Street Circuit' },
  { id: 'cota', name: 'COTA Americas GP', subtitle: 'Austin, Texas · USA' }
];

function createStudioEnvMap(renderer: THREE.WebGLRenderer): THREE.Texture {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0x0b0f17);

  const panels: {
    pos: [number, number, number];
    rot: [number, number, number];
    size: [number, number];
    color: number;
  }[] = [
    { pos: [6, 4, 6], rot: [0, -Math.PI / 4, 0], size: [5, 10], color: 0xfff7e6 },
    { pos: [-7, 3, 5], rot: [0, Math.PI / 3, 0], size: [4, 9], color: 0xe0f2fe },
    { pos: [0, 9, 2], rot: [Math.PI / 2, 0, 0], size: [10, 6], color: 0xffffff },
    { pos: [0, 3, -8], rot: [0, 0, 0], size: [12, 6], color: 0x93c5fd },
    { pos: [3, 1.5, 8], rot: [0, Math.PI, 0], size: [2.5, 8], color: 0xffedd5 }
  ];

  for (const p of panels) {
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(p.size[0], p.size[1]),
      new THREE.MeshBasicMaterial({ color: p.color, side: THREE.DoubleSide })
    );
    mesh.position.set(...p.pos);
    mesh.rotation.set(...p.rot);
    envScene.add(mesh);
  }

  const rt = pmrem.fromScene(envScene, 0.035);
  pmrem.dispose();
  return rt.texture;
}

function createCheckeredTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const cells = 8;
  const s = 128 / cells;
  for (let y = 0; y < cells; y++) {
    for (let x = 0; x < cells; x++) {
      ctx.fillStyle = (x + y) % 2 === 0 ? '#f8fafc' : '#0f172a';
      ctx.fillRect(x * s, y * s, s, s);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 1);
  return tex;
}

function drawCheckeredFlagIcon(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  flip = false
) {
  ctx.save();
  ctx.translate(cx, cy);
  if (flip) ctx.scale(-1, 1);
  ctx.rotate(-0.22);
  ctx.fillStyle = '#1f2937';
  ctx.fillRect(-14, -12, 3, 28);
  const s = 4.5;
  for (let r = 0; r < 3; r++) {
    for (let col = 0; col < 4; col++) {
      ctx.fillStyle = (r + col) % 2 === 0 ? '#111827' : '#f8fafc';
      ctx.fillRect(-11 + col * s, -12 + r * s, s, s);
    }
  }
  ctx.restore();
}

function createBasePlaqueTexture(title: string, tier: MedalTier | null): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 176;
  const ctx = c.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 512, 176);
  if (tier === 'gold') {
    grad.addColorStop(0, '#c79a2b');
    grad.addColorStop(0.5, '#f5d76e');
    grad.addColorStop(1, '#b8860b');
  } else if (tier === 'silver') {
    grad.addColorStop(0, '#94a3b8');
    grad.addColorStop(0.5, '#e2e8f0');
    grad.addColorStop(1, '#64748b');
  } else if (tier === 'bronze') {
    grad.addColorStop(0, '#9a5b25');
    grad.addColorStop(0.5, '#d98a47');
    grad.addColorStop(1, '#7c3f12');
  } else {
    grad.addColorStop(0, '#1e2430');
    grad.addColorStop(1, '#11161f');
  }

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 176);

  ctx.strokeStyle = tier ? '#292524' : '#334155';
  ctx.lineWidth = 6;
  ctx.strokeRect(8, 8, 496, 160);

  const textCol = tier ? '#1c1917' : '#94a3b8';
  ctx.fillStyle = textCol;
  ctx.font = 'bold 20px "Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('FORMULA 1 GRAND PRIX', 256, 38);

  ctx.font = 'bold 34px "Segoe UI", sans-serif';
  ctx.fillText(title.toUpperCase(), 256, 86);

  ctx.font = 'bold 22px "Segoe UI", sans-serif';
  const sub = tier ? formatMedalBadge(tier) : 'LOCKED · 未解鎖';
  ctx.fillText(sub, 256, 134);

  if (tier) {
    drawCheckeredFlagIcon(ctx, 48, 88, false);
    drawCheckeredFlagIcon(ctx, 464, 88, true);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createChampionsCupGeometry(): THREE.LatheGeometry {
  // Taller, sleeker U-shaped chalice cup matching reference photo 2
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.21, 0.0),
    new THREE.Vector2(0.21, 0.025),
    new THREE.Vector2(0.175, 0.05),
    new THREE.Vector2(0.125, 0.09),
    new THREE.Vector2(0.075, 0.14),
    new THREE.Vector2(0.055, 0.22),
    new THREE.Vector2(0.082, 0.26),
    new THREE.Vector2(0.05, 0.295),
    new THREE.Vector2(0.086, 0.325),
    new THREE.Vector2(0.06, 0.36),
    new THREE.Vector2(0.115, 0.41),
    new THREE.Vector2(0.205, 0.50),
    new THREE.Vector2(0.245, 0.63),
    new THREE.Vector2(0.265, 0.78),
    new THREE.Vector2(0.278, 0.96),
    new THREE.Vector2(0.295, 1.05),
    new THREE.Vector2(0.312, 1.08),
    new THREE.Vector2(0.285, 1.095),
    new THREE.Vector2(0.258, 1.05),
    new THREE.Vector2(0.24, 0.78),
    new THREE.Vector2(0.14, 0.50),
    new THREE.Vector2(0.0, 0.47)
  ];
  return new THREE.LatheGeometry(pts, 64);
}

function createMedalPlaqueTexture(
  title: string,
  weather: WeatherMode,
  tier: MedalTier | null,
  bestLapMs: number | null
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 480;
  c.height = 560;
  const ctx = c.getContext('2d')!;

  // Brushed metallic award plaque background (matching YouTube Creator Award style)
  const bg = ctx.createLinearGradient(0, 0, 480, 560);
  if (tier === 'gold') {
    bg.addColorStop(0, '#a87e22');
    bg.addColorStop(0.5, '#e8c45e');
    bg.addColorStop(1, '#8c6614');
  } else if (tier === 'silver') {
    bg.addColorStop(0, '#64748b');
    bg.addColorStop(0.5, '#cbd5e1');
    bg.addColorStop(1, '#475569');
  } else if (tier === 'bronze') {
    bg.addColorStop(0, '#7c4418');
    bg.addColorStop(0.5, '#c77c42');
    bg.addColorStop(1, '#5e310e');
  } else {
    bg.addColorStop(0, '#1e2430');
    bg.addColorStop(0.5, '#2b3342');
    bg.addColorStop(1, '#161b24');
  }
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 480, 560);

  // Subtle metallic bevel border
  ctx.strokeStyle = tier ? 'rgba(255,255,255,0.42)' : 'rgba(148,163,184,0.22)';
  ctx.lineWidth = 8;
  ctx.strokeRect(10, 10, 460, 540);

  // Weather tag at top
  ctx.fillStyle = tier ? '#111827' : '#94a3b8';
  ctx.font = 'bold 20px "Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(weather === 'wet' ? '🌧 WET TIME TRIAL' : '☀ DRY TIME TRIAL', 240, 36);

  // Lower engraved award text area (below the 3D circuit window)
  ctx.fillStyle = tier ? '#111827' : '#cbd5e1';
  ctx.font = 'bold 28px "Segoe UI", sans-serif';
  ctx.fillText(title.toUpperCase(), 240, 382);

  let timeStr = '--:--.---';
  if (bestLapMs !== null && Number.isFinite(bestLapMs)) {
    const totalMs = Math.max(0, Math.round(bestLapMs));
    const mins = Math.floor(totalMs / 60000);
    const secs = Math.floor((totalMs % 60000) / 1000);
    const millis = totalMs % 1000;
    timeStr = `${mins}:${String(secs).padStart(2, '0')}.${String(millis).padStart(3, '0')}`;
  }

  ctx.font = 'bold 44px monospace';
  ctx.fillText(timeStr, 240, 442);

  ctx.font = 'bold 22px "Segoe UI", sans-serif';
  ctx.fillStyle = tier ? '#292524' : '#64748b';
  ctx.fillText(tier ? formatMedalBadge(tier) : '尚未達標', 240, 494);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export interface TrophyRoomController {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  refreshTrophies: () => void;
  setGalleryMode: (mode: GalleryMode) => void;
  getGalleryMode: () => GalleryMode;
  setMedalWeather: (w: WeatherMode) => void;
  getMedalWeather: () => WeatherMode;
  setFocusIndex: (idx: number) => void;
  getFocusIndex: () => number;
  addOrbitDelta: (dx: number, dy: number) => void;
  update: (dt: number, elapsed: number) => void;
  resize: (w: number, h: number) => void;
}

export function createTrophyRoom(renderer: THREE.WebGLRenderer): TrophyRoomController {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x070a10);
  scene.fog = new THREE.FogExp2(0x070a10, 0.04);
  scene.environment = createStudioEnvMap(renderer);

  const camera = new THREE.PerspectiveCamera(42, window.innerWidth / window.innerHeight, 0.1, 100);

  const hemi = new THREE.HemisphereLight(0xf1f5f9, 0x1e293b, 0.95);
  scene.add(hemi);

  const keyLight = new THREE.DirectionalLight(0xfff5e0, 2.3);
  keyLight.position.set(3.5, 6.5, 7.5);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(1024, 1024);
  scene.add(keyLight);

  const fillLight = new THREE.DirectionalLight(0xdbeafe, 1.35);
  fillLight.position.set(-5.5, 4.0, 5.5);
  scene.add(fillLight);

  const rimLight = new THREE.DirectionalLight(0x93c5fd, 1.15);
  rimLight.position.set(0, 5.5, -7);
  scene.add(rimLight);

  const floor = new THREE.Mesh(
    new THREE.CircleGeometry(22, 64),
    new THREE.MeshStandardMaterial({
      color: 0x0d1118,
      roughness: 0.2,
      metalness: 0.62,
      envMapIntensity: 1.0
    })
  );
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  const floorRing = new THREE.Mesh(
    new THREE.RingGeometry(4.85, 4.94, 72),
    new THREE.MeshBasicMaterial({ color: 0xdc0000, side: THREE.DoubleSide })
  );
  floorRing.rotation.x = -Math.PI / 2;
  floorRing.position.y = 0.005;
  scene.add(floorRing);

  const obsidianMat = new THREE.MeshStandardMaterial({
    color: 0x141821,
    roughness: 0.24,
    metalness: 0.45,
    envMapIntensity: 0.9
  });
  const walnutBaseMat = new THREE.MeshStandardMaterial({
    color: 0x261a14,
    roughness: 0.28,
    metalness: 0.25,
    envMapIntensity: 0.8
  });
  const brushedSteelMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    roughness: 0.24,
    metalness: 0.88
  });
  const checkeredMat = new THREE.MeshStandardMaterial({
    map: createCheckeredTexture(),
    roughness: 0.55,
    metalness: 0.05,
    side: THREE.DoubleSide
  });

  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xffd55a,
    roughness: 0.16,
    metalness: 0.94,
    envMapIntensity: 1.65
  });
  const silverMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.18,
    metalness: 0.92,
    envMapIntensity: 1.55
  });
  const bronzeMat = new THREE.MeshStandardMaterial({
    color: 0xdc8840,
    roughness: 0.22,
    metalness: 0.88,
    envMapIntensity: 1.4
  });
  const lockedMat = new THREE.MeshStandardMaterial({
    color: 0x475569,
    roughness: 0.45,
    metalness: 0.2,
    transparent: true,
    opacity: 0.26
  });

  const cupGeo = createChampionsCupGeometry();

  interface PedestalEntry {
    meta: TrophyTrackMeta;
    pos: THREE.Vector3;
    trophyGroup: THREE.Group;
    metalMeshes: THREE.Mesh[];
    circuitMesh: THREE.Mesh;
    plateMesh: THREE.Mesh;
    bowGroup: THREE.Group;
    spotLight: THREE.SpotLight;
  }

  const entries: PedestalEntry[] = [];
  const arcRadius = 5.4;
  const arcSpan = Math.PI * 0.68;

  // Opposite Side: Luxury 3D Time-Trial Medal Wall (6 tracks x Dry & Wet = 12 Crystal Medals)
  const medalWallGroup = new THREE.Group();
  medalWallGroup.position.set(0, 0, 7.6);
  medalWallGroup.rotation.y = Math.PI; // face -Z toward center of room
  scene.add(medalWallGroup);

  const wallBacking = new THREE.Mesh(
    new THREE.BoxGeometry(11.6, 4.45, 0.24),
    new THREE.MeshStandardMaterial({
      color: 0x0f131c,
      roughness: 0.35,
      metalness: 0.45,
      envMapIntensity: 0.8
    })
  );
  wallBacking.position.set(0, 2.22, -0.15);
  wallBacking.receiveShadow = true;
  medalWallGroup.add(wallBacking);

  const wallTrimTop = new THREE.Mesh(new THREE.BoxGeometry(11.7, 0.08, 0.3), brushedSteelMat);
  wallTrimTop.position.set(0, 4.48, -0.14);
  medalWallGroup.add(wallTrimTop);

  const crystalUnlockedMat = new THREE.MeshPhysicalMaterial({
    color: 0xe0f2fe,
    roughness: 0.06,
    metalness: 0.12,
    transmission: 0.55,
    thickness: 0.2,
    ior: 1.52,
    transparent: true,
    opacity: 0.84,
    envMapIntensity: 2.2
  });
  const crystalLockedMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.5,
    metalness: 0.15,
    transparent: true,
    opacity: 0.28
  });

  const wallLight = new THREE.DirectionalLight(0xf8fafc, 1.45);
  wallLight.position.set(0, 5.2, 2.2);
  wallLight.target.position.set(0, 2.0, 7.6);
  scene.add(wallLight);
  scene.add(wallLight.target);

  interface MedalEntry {
    meta: TrophyTrackMeta;
    weather: WeatherMode;
    worldPos: THREE.Vector3;
    discMesh: THREE.Mesh;
    wreathMeshes: THREE.Mesh[];
    circuitMesh: THREE.Mesh;
    plaqueMesh: THREE.Mesh;
  }

  const medalEntries: MedalEntry[] = [];
  const medalDiscGeo = new THREE.CylinderGeometry(0.28, 0.28, 0.036, 42);
  medalDiscGeo.rotateX(Math.PI / 2);

  // Pointed laurel leaf geometry + waving checkered flag geometry
  const leafShape = new THREE.Shape();
  leafShape.moveTo(0, 0);
  leafShape.quadraticCurveTo(0.022, 0.028, 0, 0.064);
  leafShape.quadraticCurveTo(-0.022, 0.028, 0, 0);
  const leafGeo = new THREE.ExtrudeGeometry(leafShape, {
    depth: 0.006,
    bevelEnabled: true,
    bevelThickness: 0.002,
    bevelSize: 0.002,
    bevelSegments: 2
  });

  const flagGeo = new THREE.PlaneGeometry(0.145, 0.095, 8, 5);
  const fPos = flagGeo.getAttribute('position');
  for (let i = 0; i < fPos.count; i++) {
    const x = fPos.getX(i);
    const y = fPos.getY(i);
    const u = (x + 0.0725) / 0.145; // 0 at pole edge .. 1 at outer tip
    fPos.setZ(i, Math.sin(u * Math.PI * 1.6) * 0.016);
    fPos.setY(i, y - u * u * 0.022); // natural outward flag droop
  }
  flagGeo.computeVertexNormals();
  const poleGeo = new THREE.CylinderGeometry(0.0055, 0.0055, 0.22, 8);

  TROPHY_TRACKS.forEach((meta, idx) => {
    const colX = (idx - (TROPHY_TRACKS.length - 1) / 2) * 1.78;
    const outline = getTrackOutlinePoints(meta.id);
    const pts3d = outline.map((v) => new THREE.Vector3(v.x * 0.34, -v.y * 0.34, 0));
    const mCurve = new THREE.CatmullRomCurve3(pts3d, true, 'catmullrom', 0.45);
    const mCircuitGeo = new THREE.TubeGeometry(mCurve, 140, 0.012, 8, true);

    (['dry', 'wet'] as WeatherMode[]).forEach((weather, rowIdx) => {
      const rowY = rowIdx === 0 ? 3.22 : 1.44;

      const medalGroup = new THREE.Group();
      medalGroup.position.set(colX, rowY, 0.04);
      medalWallGroup.add(medalGroup);

      const plaqueMesh = new THREE.Mesh(
        new THREE.BoxGeometry(1.24, 1.45, 0.045),
        new THREE.MeshStandardMaterial({ roughness: 0.28, metalness: 0.62, envMapIntensity: 1.3 })
      );
      plaqueMesh.castShadow = true;
      medalGroup.add(plaqueMesh);

      const windowBack = new THREE.Mesh(
        new THREE.BoxGeometry(0.86, 0.72, 0.018),
        obsidianMat
      );
      windowBack.position.set(0, 0.22, 0.024);
      medalGroup.add(windowBack);

      const discMesh = new THREE.Mesh(medalDiscGeo, crystalUnlockedMat);
      discMesh.position.set(0, 0.21, 0.036);
      medalGroup.add(discMesh);

      // 3D Golden Laurel Wreath around the crystal disc (open at the top for flags)
      const wreathGroup = new THREE.Group();
      wreathGroup.position.set(0, 0.21, 0.056);
      medalGroup.add(wreathGroup);

      const wreathMeshes: THREE.Mesh[] = [];
      const wreathR = 0.285;
      for (const side of [-1, 1]) {
        const stemPts: THREE.Vector3[] = [];
        for (let s = 0; s <= 12; s++) {
          const frac = s / 12;
          const theta = -Math.PI * 0.52 + frac * Math.PI * 0.84; // bottom to upper-side
          stemPts.push(
            new THREE.Vector3(
              side * Math.cos(theta) * wreathR,
              Math.sin(theta) * wreathR,
              0
            )
          );
        }
        const stemMesh = new THREE.Mesh(
          new THREE.TubeGeometry(new THREE.CatmullRomCurve3(stemPts), 24, 0.007, 6, false),
          goldMat
        );
        wreathGroup.add(stemMesh);
        wreathMeshes.push(stemMesh);

        // Add mirror-symmetric alternating inner & outer laurel leaves along the stem
        for (let l = 1; l <= 10; l++) {
          const frac = l / 11;
          const theta = -Math.PI * 0.48 + frac * Math.PI * 0.78;
          const lx = side * Math.cos(theta) * wreathR;
          const ly = Math.sin(theta) * wreathR;
          const tx = -side * Math.sin(theta);
          const ty = Math.cos(theta);
          const stemAngle = Math.atan2(ty, tx) - Math.PI / 2;
          for (const leafSide of [-1, 1]) {
            const leaf = new THREE.Mesh(leafGeo, goldMat);
            leaf.position.set(lx, ly, 0.002);
            leaf.rotation.z = stemAngle + leafSide * 0.48;
            leaf.scale.setScalar(0.85 + (1 - frac) * 0.32);
            wreathGroup.add(leaf);
            wreathMeshes.push(leaf);
          }
        }
      }

      // Waving Crossed Checkered Flags crowning the top gap of the laurel wreath
      const topFlagsGroup = new THREE.Group();
      topFlagsGroup.position.set(0, 0.48, 0.064);
      medalGroup.add(topFlagsGroup);
      for (const dir of [-1, 1]) {
        const pole = new THREE.Mesh(poleGeo, brushedSteelMat);
        pole.rotation.z = dir * -0.52;
        topFlagsGroup.add(pole);

        const flag = new THREE.Mesh(flagGeo, checkeredMat);
        flag.position.set(dir * -0.072, 0.048, 0.006);
        flag.rotation.z = dir * -0.25;
        if (dir < 0) flag.scale.x = -1;
        topFlagsGroup.add(flag);
      }

      const circuitMesh = new THREE.Mesh(mCircuitGeo, goldMat);
      circuitMesh.position.set(0, 0.21, 0.068);
      medalGroup.add(circuitMesh);

      medalEntries.push({
        meta,
        weather,
        worldPos: new THREE.Vector3(-colX, 2.33, 7.5),
        discMesh,
        wreathMeshes,
        circuitMesh,
        plaqueMesh
      });
    });
  });

  TROPHY_TRACKS.forEach((meta, idx) => {
    const t = idx / (TROPHY_TRACKS.length - 1);
    const angle = (t - 0.5) * arcSpan;
    const px = Math.sin(angle) * arcRadius;
    const pz = -Math.cos(angle) * arcRadius + 1.8;

    const pedestal = new THREE.Group();
    pedestal.position.set(px, 0, pz);
    pedestal.rotation.y = -angle;
    scene.add(pedestal);

    // Clean gallery stand (plaque moved up onto the trophy base itself!)
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.76, 0.14, 32), obsidianMat);
    base.position.y = 0.07;
    base.receiveShadow = true;
    pedestal.add(base);

    const column = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.54, 0.82, 32), obsidianMat);
    column.position.y = 0.55;
    column.castShadow = true;
    column.receiveShadow = true;
    pedestal.add(column);

    const topCap = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.52, 0.06, 32), brushedSteelMat);
    topCap.position.y = 0.99;
    pedestal.add(topCap);

    const trophyGroup = new THREE.Group();
    trophyGroup.position.set(0, 1.02, 0);
    pedestal.add(trophyGroup);

    const metalMeshes: THREE.Mesh[] = [];

    // Tall octagonal walnut/dark-wood trophy base with front plaque (matching photo 2)
    const cupBaseBot = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.35, 0.04, 8), walnutBaseMat);
    cupBaseBot.position.y = 0.02;
    cupBaseBot.rotation.y = Math.PI / 8;
    cupBaseBot.castShadow = true;
    trophyGroup.add(cupBaseBot);

    const cupBaseMid = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.30, 0.22, 8), walnutBaseMat);
    cupBaseMid.position.y = 0.15;
    cupBaseMid.rotation.y = Math.PI / 8;
    cupBaseMid.castShadow = true;
    trophyGroup.add(cupBaseMid);

    const cupBaseTop = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.035, 8), goldMat);
    cupBaseTop.position.y = 0.275;
    cupBaseTop.rotation.y = Math.PI / 8;
    trophyGroup.add(cupBaseTop);
    metalMeshes.push(cupBaseTop);

    // Front engraved plaque right on the trophy base!
    const plateMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.34, 0.135, 0.018),
      new THREE.MeshStandardMaterial({ roughness: 0.28, metalness: 0.72 })
    );
    plateMesh.position.set(0, 0.145, 0.275);
    trophyGroup.add(plateMesh);

    // Taller lathed chalice cup sitting on the trophy base
    const cupMesh = new THREE.Mesh(cupGeo, goldMat);
    cupMesh.position.y = 0.29;
    cupMesh.castShadow = true;
    trophyGroup.add(cupMesh);
    metalMeshes.push(cupMesh);

    // Upper rim collar beads
    const rimBead = new THREE.Mesh(new THREE.TorusGeometry(0.302, 0.011, 10, 48), goldMat);
    rimBead.rotation.x = Math.PI / 2;
    rimBead.position.y = 1.345;
    trophyGroup.add(rimBead);
    metalMeshes.push(rimBead);

    const lowerLipRing = new THREE.Mesh(new THREE.TorusGeometry(0.278, 0.008, 8, 48), goldMat);
    lowerLipRing.rotation.x = Math.PI / 2;
    lowerLipRing.position.y = 1.29;
    trophyGroup.add(lowerLipRing);
    metalMeshes.push(lowerLipRing);

    // Ornate twin S-scroll handles spanning the taller cup body
    for (const side of [-1, 1]) {
      const handleCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(side * 0.28, 1.30, 0),
        new THREE.Vector3(side * 0.41, 1.38, 0),
        new THREE.Vector3(side * 0.46, 1.22, 0),
        new THREE.Vector3(side * 0.35, 0.96, 0),
        new THREE.Vector3(side * 0.21, 0.82, 0)
      ]);
      const handleMesh = new THREE.Mesh(
        new THREE.TubeGeometry(handleCurve, 32, 0.02, 10, false),
        goldMat
      );
      handleMesh.castShadow = true;
      trophyGroup.add(handleMesh);
      metalMeshes.push(handleMesh);

      const topCurl = new THREE.Mesh(new THREE.TorusGeometry(0.036, 0.012, 8, 20, Math.PI * 1.4), goldMat);
      topCurl.position.set(side * 0.37, 1.34, 0);
      topCurl.rotation.z = side * -0.4;
      trophyGroup.add(topCurl);
      metalMeshes.push(topCurl);

      const botCurl = new THREE.Mesh(new THREE.TorusGeometry(0.028, 0.01, 8, 18, Math.PI * 1.4), goldMat);
      botCurl.position.set(side * 0.23, 0.80, 0);
      botCurl.rotation.z = side * 2.4;
      trophyGroup.add(botCurl);
      metalMeshes.push(botCurl);
    }

    // Checkered Flag Bow & Ribbons tied around the cup neck (matching photo 2)
    const bowGroup = new THREE.Group();
    bowGroup.position.set(0, 0.62, 0);
    trophyGroup.add(bowGroup);

    const neckBand = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.045, 24), checkeredMat);
    bowGroup.add(neckBand);

    for (const side of [-1, 1]) {
      const loop = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.022, 8, 18), checkeredMat);
      loop.position.set(side * 0.095, 0.01, 0.04);
      loop.scale.set(1.3, 0.72, 0.6);
      loop.rotation.y = side * -0.35;
      bowGroup.add(loop);
    }
    const tailShape = new THREE.Shape();
    tailShape.moveTo(-0.025, 0);
    tailShape.lineTo(0.025, 0);
    tailShape.lineTo(0.048, -0.32);
    tailShape.lineTo(0, -0.27);
    tailShape.lineTo(-0.048, -0.32);
    tailShape.closePath();
    const tailGeo = new THREE.ShapeGeometry(tailShape, 6);
    for (const side of [-1, 1]) {
      const tail = new THREE.Mesh(tailGeo, checkeredMat);
      tail.position.set(side * 0.06, -0.01, 0.065);
      tail.rotation.z = side * 0.24;
      tail.rotation.x = -0.18;
      bowGroup.add(tail);
    }

    // Clean flat medallion & circuit relief mounted directly on the front cup surface
    const cupSlopeTilt = 0.08;
    const medGeo = new THREE.CylinderGeometry(0.132, 0.132, 0.024, 36);
    medGeo.rotateX(Math.PI / 2);
    const medallion = new THREE.Mesh(medGeo, obsidianMat);
    medallion.position.set(0, 1.04, 0.274);
    medallion.rotation.x = cupSlopeTilt;
    trophyGroup.add(medallion);

    const ringGeo = new THREE.TorusGeometry(0.135, 0.011, 10, 36);
    const medallionRing = new THREE.Mesh(ringGeo, goldMat);
    medallionRing.position.set(0, 1.04, 0.285);
    medallionRing.rotation.x = cupSlopeTilt;
    trophyGroup.add(medallionRing);
    metalMeshes.push(medallionRing);

    const outline = getTrackOutlinePoints(meta.id);
    const pts3d = outline.map((v) => new THREE.Vector3(v.x * 0.185, -v.y * 0.185, 0));
    const circuitCurve = new THREE.CatmullRomCurve3(pts3d, true, 'catmullrom', 0.45);
    const circuitGeo = new THREE.TubeGeometry(circuitCurve, 140, 0.0085, 8, true);
    const circuitMesh = new THREE.Mesh(circuitGeo, goldMat);
    circuitMesh.position.set(0, 1.04, 0.290);
    circuitMesh.rotation.x = cupSlopeTilt;
    trophyGroup.add(circuitMesh);

    const spot = new THREE.SpotLight(0xfff3d1, 6.0, 9, Math.PI / 5, 0.65, 1.1);
    spot.position.set(px * 0.85, 3.8, pz + 1.2);
    spot.target.position.set(px, 1.75, pz);
    scene.add(spot);
    scene.add(spot.target);

    entries.push({
      meta,
      pos: new THREE.Vector3(px, 1.74, pz),
      trophyGroup,
      metalMeshes,
      circuitMesh,
      plateMesh,
      bowGroup,
      spotLight: spot
    });
  });

  const refreshTrophies = () => {
    for (const e of entries) {
      const tier = getTrophyTierForTrack(e.meta.id);
      const mat =
        tier === 'gold'
          ? goldMat
          : tier === 'silver'
            ? silverMat
            : tier === 'bronze'
              ? bronzeMat
              : lockedMat;

      for (const m of e.metalMeshes) {
        m.material = mat;
      }
      e.circuitMesh.material = tier === 'silver' ? goldMat : tier ? mat : lockedMat;
      e.bowGroup.visible = tier !== null;
      e.spotLight.intensity = tier === 'gold' ? 7.2 : tier ? 5.0 : 1.4;

      const oldMat = e.plateMesh.material as THREE.MeshStandardMaterial;
      oldMat.map?.dispose();
      oldMat.map = createBasePlaqueTexture(e.meta.name, tier);
      oldMat.needsUpdate = true;
    }

    for (const m of medalEntries) {
      const rec = loadTrackRecord(m.meta.id);
      const bestMs = m.weather === 'wet' ? (rec.wetBestLapMs ?? null) : rec.bestLapMs;
      const tier = getMedalForTime(m.meta.id, bestMs, m.weather);
      const metal =
        tier === 'gold'
          ? goldMat
          : tier === 'silver'
            ? silverMat
            : tier === 'bronze'
              ? bronzeMat
              : lockedMat;

      m.discMesh.material = tier ? crystalUnlockedMat : crystalLockedMat;
      for (const wm of m.wreathMeshes) {
        wm.material = metal;
      }
      m.circuitMesh.material = metal;

      const oldMat = m.plaqueMesh.material as THREE.MeshStandardMaterial;
      oldMat.map?.dispose();
      oldMat.map = createMedalPlaqueTexture(m.meta.name, m.weather, tier, bestMs);
      oldMat.needsUpdate = true;
    }
  };

  refreshTrophies();

  let galleryMode: GalleryMode = 'trophies';
  let medalWeather: WeatherMode = 'dry';
  let focusIdx = 0;
  let orbitYaw = 0;
  let orbitPitch = 0.08;
  const currentLook = new THREE.Vector3().copy(entries[0].pos);
  const currentCamPos = new THREE.Vector3(entries[0].pos.x, 2.05, entries[0].pos.z + 2.45);

  return {
    scene,
    camera,
    refreshTrophies,
    setGalleryMode: (mode: GalleryMode) => {
      galleryMode = mode;
      orbitYaw = 0;
      orbitPitch = 0.04;
    },
    getGalleryMode: () => galleryMode,
    setMedalWeather: (w: WeatherMode) => {
      medalWeather = w;
      orbitYaw = 0;
    },
    getMedalWeather: () => medalWeather,
    setFocusIndex: (idx: number) => {
      focusIdx = ((idx % entries.length) + entries.length) % entries.length;
      orbitYaw = 0;
    },
    getFocusIndex: () => focusIdx,
    addOrbitDelta: (dx: number, dy: number) => {
      orbitYaw = THREE.MathUtils.clamp(orbitYaw - dx * 0.008, -1.35, 1.35);
      orbitPitch = THREE.MathUtils.clamp(orbitPitch + dy * 0.005, -0.05, 0.55);
    },
    update: (dt: number, elapsed: number) => {
      entries.forEach((e, i) => {
        const tier = getTrophyTierForTrack(e.meta.id);
        if (tier) {
          e.trophyGroup.rotation.y = Math.sin(elapsed * 0.6 + i) * 0.22;
        } else {
          e.trophyGroup.rotation.y = 0;
        }
      });

      let desiredLook: THREE.Vector3;
      let desiredCam: THREE.Vector3;

      if (galleryMode === 'medals') {
        const colX = -((focusIdx - (TROPHY_TRACKS.length - 1) / 2) * 1.78);
        const targetY = medalWeather === 'dry' ? 3.22 : 1.44;
        desiredLook = new THREE.Vector3(colX, targetY, 7.56);
        const camYaw = Math.PI + orbitYaw;
        const dist = 2.95;
        desiredCam = new THREE.Vector3(
          desiredLook.x + Math.sin(camYaw) * dist,
          desiredLook.y + orbitPitch * 0.8,
          desiredLook.z + Math.cos(camYaw) * dist
        );
      } else {
        const targetEntry = entries[focusIdx];
        const baseAngle = (focusIdx / (entries.length - 1) - 0.5) * arcSpan;
        const camYaw = -baseAngle + orbitYaw;
        const dist = 2.45;
        desiredLook = targetEntry.pos;
        desiredCam = new THREE.Vector3(
          targetEntry.pos.x + Math.sin(camYaw) * dist,
          targetEntry.pos.y + 0.14 + orbitPitch * 1.3,
          targetEntry.pos.z + Math.cos(camYaw) * dist
        );
      }

      const lerpAlpha = 1 - Math.exp(-7.5 * dt);
      currentLook.lerp(desiredLook, lerpAlpha);
      currentCamPos.lerp(desiredCam, lerpAlpha);
      camera.position.copy(currentCamPos);
      camera.lookAt(currentLook);
    },
    resize: (w: number, h: number) => {
      camera.aspect = w / Math.max(1, h);
      camera.updateProjectionMatrix();
    }
  };
}
