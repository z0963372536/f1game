import * as THREE from 'three';
import type { TrackId, WeatherMode } from '../types';

export interface GameTextures {
  asphaltMap: THREE.Texture;
  asphaltRoughness: THREE.CanvasTexture;
  asphaltBump: THREE.CanvasTexture;
  carbonMap: THREE.CanvasTexture;
  carbonBump: THREE.CanvasTexture;
  curbMap: THREE.Texture;
  tireSidewallMap: THREE.CanvasTexture;
  tireTreadMap: THREE.CanvasTexture;
  grassMap: THREE.Texture;
  gravelMap: THREE.Texture;
  gravelBump: THREE.CanvasTexture;
  startLineMap: THREE.CanvasTexture;
  barrierMap: THREE.CanvasTexture;
  barrierBump: THREE.CanvasTexture;
  pitBuildingMap: THREE.Texture;
  grandstandMap: THREE.Texture;
  sponsorBoardMap: THREE.Texture;
  cityBuildingMap: THREE.Texture;
}

function makeCanvas(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function configureTexture(
  canvas: HTMLCanvasElement,
  repeatX = 1,
  repeatY = 1,
  srgb = true,
  anisotropy = 8
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

export function createGameTextures(maxAnisotropy = 8): GameTextures {
  // 1. Asphalt Roughness + Bump (512x512; Albedo loaded from Nano Banana HD texture)
  const [roughCanvas, rctx] = makeCanvas(512, 512);
  const [bumpCanvas, bctx] = makeCanvas(512, 512);

  rctx.fillStyle = '#dcdcdc';
  rctx.fillRect(0, 0, 512, 512);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 24000; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const size = Math.random() < 0.85 ? 1.5 : 2.5;

    const rv = 195 + Math.floor(Math.random() * 50);
    rctx.fillStyle = `rgb(${rv},${rv},${rv})`;
    rctx.fillRect(x, y, size, size);

    const bv = 95 + Math.floor(Math.random() * 65);
    bctx.fillStyle = `rgb(${bv},${bv},${bv})`;
    bctx.fillRect(x, y, size, size);
  }

  const asphaltRoughness = configureTexture(roughCanvas, 1, 1, false, maxAnisotropy);
  const asphaltBump = configureTexture(bumpCanvas, 1, 1, false, maxAnisotropy);

  // 2. Carbon Fiber 2x2 Twill Weave (128x128)
  const [carbonCanvas, cctx] = makeCanvas(128, 128);
  const [carbonBumpCanvas, cbctx] = makeCanvas(128, 128);
  cctx.fillStyle = '#14161a';
  cctx.fillRect(0, 0, 128, 128);
  cbctx.fillStyle = '#707070';
  cbctx.fillRect(0, 0, 128, 128);

  const cell = 8;
  for (let y = 0; y < 128; y += cell) {
    for (let x = 0; x < 128; x += cell) {
      const diag = ((x / cell) + (y / cell)) % 2 === 0;
      cctx.fillStyle = diag ? '#232730' : '#121418';
      cctx.fillRect(x + 0.5, y + 0.5, cell - 1, cell - 1);
      cbctx.fillStyle = diag ? '#c8c8c8' : '#585858';
      cbctx.fillRect(x + 0.5, y + 0.5, cell - 1, cell - 1);
    }
  }
  const carbonMap = configureTexture(carbonCanvas, 10, 10, true, maxAnisotropy);
  const carbonBump = configureTexture(carbonBumpCanvas, 10, 10, false, maxAnisotropy);

  // 3. FIA Red & White Curbs (loaded from Nano Banana HD texture below)

  // 4. Pirelli Soft Tire Sidewall (512x512)
  const [sideCanvas, sctx] = makeCanvas(512, 512);
  sctx.fillStyle = '#181a1e';
  sctx.fillRect(0, 0, 512, 512);
  sctx.translate(256, 256);

  // Concentric rubber rings
  sctx.strokeStyle = '#24272d';
  sctx.lineWidth = 6;
  sctx.beginPath();
  sctx.arc(0, 0, 210, 0, Math.PI * 2);
  sctx.stroke();

  // Iconic Red Soft Compound Stripe
  sctx.strokeStyle = '#e11d1d';
  sctx.lineWidth = 14;
  sctx.beginPath();
  sctx.arc(0, 0, 178, 0.25, Math.PI - 0.25);
  sctx.stroke();
  sctx.beginPath();
  sctx.arc(0, 0, 178, Math.PI + 0.25, Math.PI * 2 - 0.25);
  sctx.stroke();

  // White tire lettering arcs
  sctx.fillStyle = '#e2e8f0';
  sctx.font = 'bold 26px sans-serif';
  sctx.textAlign = 'center';
  sctx.textBaseline = 'middle';
  sctx.fillText('P ZERO', 0, -178);
  sctx.save();
  sctx.rotate(Math.PI);
  sctx.fillText('PIRELLI', 0, -178);
  sctx.restore();

  const tireSidewallMap = configureTexture(sideCanvas, 1, 1, true, maxAnisotropy);

  // 5. Tire Tread (128x128)
  const [treadCanvas, tctx] = makeCanvas(128, 128);
  tctx.fillStyle = '#17191d';
  tctx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 4000; i++) {
    const v = 18 + Math.floor(Math.random() * 14);
    tctx.fillStyle = `rgb(${v},${v + 1},${v + 3})`;
    tctx.fillRect(Math.random() * 128, Math.random() * 128, 2, 2);
  }
  const tireTreadMap = configureTexture(treadCanvas, 4, 1, true, maxAnisotropy);

  // 6. Grass Texture (loaded from Nano Banana HD texture below)

  // 7. High-Detail Raked F1 Gravel Bump Map (512x512)
  const [gravelBumpCanvas, gbctx] = makeCanvas(512, 512);
  gbctx.fillStyle = '#808080';
  gbctx.fillRect(0, 0, 512, 512);

  for (let x = 0; x < 512; x++) {
    const wave = Math.sin((x / 512) * Math.PI * 2 * 14);
    const bv = Math.max(0, Math.min(255, 128 + Math.round(wave * 34)));
    gbctx.fillStyle = `rgb(${bv},${bv},${bv})`;
    gbctx.fillRect(x, 0, 1, 512);
  }

  for (let i = 0; i < 26000; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const r = Math.random() < 0.78 ? 1.4 : 2.6 + Math.random() * 1.4;
    const bv = 90 + Math.floor(Math.random() * 140);
    gbctx.fillStyle = `rgb(${bv},${bv},${bv})`;
    gbctx.beginPath();
    gbctx.arc(x, y, r, 0, Math.PI * 2);
    gbctx.fill();
  }
  const gravelBump = configureTexture(gravelBumpCanvas, 2, 1, false, maxAnisotropy);

  // 8. Start/Finish Checkered Line (256x128)
  const [startCanvas, slctx] = makeCanvas(256, 128);
  const sq = 32;
  for (let y = 0; y < 128; y += sq) {
    for (let x = 0; x < 256; x += sq) {
      const white = ((x / sq) + (y / sq)) % 2 === 0;
      slctx.fillStyle = white ? '#f1f5f9' : '#15181e';
      slctx.fillRect(x, y, sq, sq);
    }
  }
  const startLineMap = configureTexture(startCanvas, 2, 1, true, maxAnisotropy);

  const loader = new THREE.TextureLoader();
  const loadExternal = (url: string, repX: number, repY: number, repeatBoth = false) => {
    const t = loader.load(url);
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = repeatBoth ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
    t.repeat.set(repX, repY);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = maxAnisotropy;
    return t;
  };

  // Override surface albedos with Nano Banana HD photorealistic textures
  const hdAsphaltMap = loadExternal('./textures/asphalt.jpg', 2, 1, true);
  const hdCurbMap = loadExternal('./textures/curb.jpg', 1, 1, true);
  const hdGrassMap = loadExternal('./textures/grass.jpg', 110, 110, true);
  const hdGravelMap = loadExternal('./textures/gravel.jpg', 3, 1, true);

  const pitBuildingMap = loadExternal('./textures/pit_building.jpg', 3, 1);
  const grandstandMap = loadExternal('./textures/grandstand.jpg', 2, 1);
  const sponsorBoardMap = loadExternal('./textures/sponsor_board.jpg', 2, 1);
  const cityBuildingMap = loadExternal('./textures/city_building.jpg', 2, 3, true);

  // 9. F1 Tecpro / Armco Safety Barrier Texture + Bump (512x256)
  const [barCanvas, barCtx] = makeCanvas(512, 256);
  const [barBumpCanvas, barBCtx] = makeCanvas(512, 256);

  // Alternating vertical red/white Tecpro blocks (2 blocks per 512px)
  barCtx.fillStyle = '#c81e1e';
  barCtx.fillRect(0, 0, 256, 256);
  barCtx.fillStyle = '#dce2ea';
  barCtx.fillRect(256, 0, 256, 256);

  barBCtx.fillStyle = '#909090';
  barBCtx.fillRect(0, 0, 512, 256);

  // Horizontal Armco corrugated ribs across height
  for (const ry of [44, 118, 192]) {
    barCtx.fillStyle = 'rgba(0, 0, 0, 0.22)';
    barCtx.fillRect(0, ry, 512, 16);
    barCtx.fillStyle = 'rgba(255, 255, 255, 0.14)';
    barCtx.fillRect(0, ry - 6, 512, 6);

    barBCtx.fillStyle = '#404040';
    barBCtx.fillRect(0, ry, 512, 16);
    barBCtx.fillStyle = '#d8d8d8';
    barBCtx.fillRect(0, ry - 6, 512, 6);
  }

  // Dark vertical block seams & base ground AO shadow
  for (const sx of [0, 254, 508]) {
    barCtx.fillStyle = 'rgba(12, 14, 18, 0.72)';
    barCtx.fillRect(sx, 0, 5, 256);
    barBCtx.fillStyle = '#202020';
    barBCtx.fillRect(sx, 0, 5, 256);
  }
  const aoGrad = barCtx.createLinearGradient(0, 190, 0, 256);
  aoGrad.addColorStop(0, 'rgba(10, 12, 15, 0)');
  aoGrad.addColorStop(1, 'rgba(10, 12, 15, 0.65)');
  barCtx.fillStyle = aoGrad;
  barCtx.fillRect(0, 190, 512, 66);

  const barrierMap = configureTexture(barCanvas, 1, 1, true, maxAnisotropy);
  const barrierBump = configureTexture(barBumpCanvas, 1, 1, false, maxAnisotropy);

  return {
    asphaltMap: hdAsphaltMap,
    asphaltRoughness,
    asphaltBump,
    carbonMap,
    carbonBump,
    curbMap: hdCurbMap,
    tireSidewallMap,
    tireTreadMap,
    grassMap: hdGrassMap,
    gravelMap: hdGravelMap,
    gravelBump,
    startLineMap,
    barrierMap,
    barrierBump,
    pitBuildingMap,
    grandstandMap,
    sponsorBoardMap,
    cityBuildingMap
  };
}

/**
 * Generates a realistic golden-hour sky dome and corresponding PMREM environment map
 * for sharp metallic / clearcoat reflections on the F1 car.
 */
export function createSkyAndEnvironment(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  trackId: TrackId = 'classic',
  weather: WeatherMode = 'dry'
): { skyMesh: THREE.Mesh; dispose: () => void } {
  const theme =
    weather === 'wet' && trackId !== 'night'
      ? {
          sunDir: new THREE.Vector3(0.25, 0.55, -0.75).normalize(),
          topColor: 0x1e293b,
          midColor: 0x475569,
          horizonColor: 0x8e9baa,
          sunColor: 0xcbd5e1,
          sunGlow: 0.06,
          cloudOpacity: 0.96,
          envIntensity: 1.18
        }
      : trackId === 'night'
      ? {
          sunDir: new THREE.Vector3(-0.4, 0.55, -0.7).normalize(),
          topColor: 0x030612,
          midColor: 0x0a1428,
          horizonColor: 0x16233d,
          sunColor: 0x9ec5ff,
          sunGlow: 0.18,
          cloudOpacity: 0.25,
          envIntensity: 1.05
        }
      : trackId === 'alpine'
        ? {
            sunDir: new THREE.Vector3(0.45, 0.65, -0.58).normalize(),
            topColor: 0x12458a,
            midColor: 0x4287d6,
            horizonColor: 0xbfe0fa,
            sunColor: 0xfffbe8,
            sunGlow: 0.35,
            cloudOpacity: 0.78,
            envIntensity: 1.38
          }
        : trackId === 'suzuka'
          ? {
              sunDir: new THREE.Vector3(0.55, 0.36, -0.75).normalize(),
              topColor: 0x1c4578,
              midColor: 0x5c8dc2,
              horizonColor: 0xf2c8a2,
              sunColor: 0xffeacc,
              sunGlow: 0.40,
              cloudOpacity: 0.65,
              envIntensity: 1.32
            }
          : trackId === 'hanoi'
            ? {
                sunDir: new THREE.Vector3(0.45, 0.52, -0.72).normalize(),
                topColor: 0x1b4e8a,
                midColor: 0x5891c9,
                horizonColor: 0xecd2b0,
                sunColor: 0xfff5dc,
                sunGlow: 0.36,
                cloudOpacity: 0.68,
                envIntensity: 1.32
              }
            : trackId === 'cota'
              ? {
                  sunDir: new THREE.Vector3(-0.52, 0.44, -0.73).normalize(),
                  topColor: 0x1a4b8c,
                  midColor: 0x4f8ac9,
                  horizonColor: 0xf2cfa4,
                  sunColor: 0xfff4d6,
                  sunGlow: 0.38,
                  cloudOpacity: 0.62,
                  envIntensity: 1.34
                }
              : {
                sunDir: new THREE.Vector3(0.62, 0.28, -0.73).normalize(),
                topColor: 0x163868,
                midColor: 0x4c7eb5,
                horizonColor: 0xebb588,
                sunColor: 0xfff1d0,
                sunGlow: 0.42,
                cloudOpacity: 0.72,
                envIntensity: 1.35
              };

  const skyGeo = new THREE.SphereGeometry(3400, 48, 32);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      sunDir: { value: theme.sunDir },
      topColor: { value: new THREE.Color(theme.topColor) },
      midColor: { value: new THREE.Color(theme.midColor) },
      horizonColor: { value: new THREE.Color(theme.horizonColor) },
      sunColor: { value: new THREE.Color(theme.sunColor) },
      sunGlow: { value: theme.sunGlow },
      cloudOpacity: { value: theme.cloudOpacity }
    },
    vertexShader: `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 sunDir;
      uniform vec3 topColor;
      uniform vec3 midColor;
      uniform vec3 horizonColor;
      uniform vec3 sunColor;
      uniform float sunGlow;
      uniform float cloudOpacity;
      varying vec3 vWorldPos;

      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }

      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        float a = hash21(i);
        float b = hash21(i + vec2(1.0, 0.0));
        float c = hash21(i + vec2(0.0, 1.0));
        float d = hash21(i + vec2(1.0, 1.0));
        return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
      }

      float fbm(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        for (int i = 0; i < 4; i++) {
          v += a * noise(p);
          p *= 2.04;
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec3 dir = normalize(vWorldPos);
        float h = clamp(dir.y, 0.0, 1.0);
        vec3 col = mix(horizonColor, midColor, pow(h, 0.45));
        col = mix(col, topColor, pow(h, 1.15));

        float sunAmt = max(dot(dir, sunDir), 0.0);
        col += sunColor * pow(sunAmt, 24.0) * sunGlow;
        col += sunColor * pow(sunAmt, 320.0) * (sunGlow * 3.0);

        // Volumetric-feel sky clouds projected onto upper hemisphere
        if (dir.y > 0.03) {
          vec2 cloudUv = dir.xz / (dir.y + 0.18) * 1.35;
          float n = fbm(cloudUv + vec2(1.7, 3.2));
          float cloudMask = smoothstep(0.48, 0.82, n) * smoothstep(0.03, 0.22, dir.y);
          vec3 cloudCol = mix(vec3(0.92, 0.94, 0.98), sunColor * 1.08, pow(sunAmt, 4.0) * 0.65 + 0.2);
          col = mix(col, cloudCol, cloudMask * cloudOpacity);
        }

        gl_FragColor = vec4(col, 1.0);
      }
    `
  });

  const skyMesh = new THREE.Mesh(skyGeo, skyMat);
  scene.add(skyMesh);

  // Build PMREM environment map from a temporary scene containing the sky dome
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const envScene = new THREE.Scene();
  envScene.add(skyMesh.clone());
  const envRT = pmrem.fromScene(envScene, 0.02);
  scene.environment = envRT.texture;
  scene.environmentIntensity = theme.envIntensity;
  pmrem.dispose();

  return {
    skyMesh,
    dispose: () => {
      scene.remove(skyMesh);
      skyGeo.dispose();
      skyMat.dispose();
      envRT.dispose();
    }
  };
}

/**
 * Adds a 360-degree distant mountain range ring around the circuit
 * so the horizon has natural depth and scale.
 */
export function createMountainHorizon(
  scene: THREE.Scene,
  trackId: TrackId = 'classic'
): THREE.Mesh {
  const segs = 128;
  const innerR = 1480;
  const outerR = 2050;
  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];

  const lowColor = new THREE.Color(
    trackId === 'night' ? 0x090e18 : trackId === 'alpine' ? 0x254031 : 0x28352a
  );
  const midColor = new THREE.Color(
    trackId === 'night' ? 0x101828 : trackId === 'alpine' ? 0x4b5c6e : 0x3a4856
  );
  const peakColor = new THREE.Color(
    trackId === 'night' ? 0x1a263d : trackId === 'alpine' ? 0xdbe6f2 : 0x6c7585
  );
  const heightMult = trackId === 'alpine' ? 1.85 : trackId === 'night' ? 0.65 : 1.0;

  for (let i = 0; i <= segs; i++) {
    const a = (i / segs) * Math.PI * 2;
    const cosA = Math.cos(a);
    const sinA = Math.sin(a);

    const ridgeH =
      (38 +
        Math.sin(a * 5 + 0.4) * 26 +
        Math.cos(a * 11 - 1.1) * 18 +
        Math.sin(a * 23 + 2.0) * 9) *
      heightMult;

    // Base inner vertex
    positions.push(320 + cosA * innerR, -2, sinA * innerR);
    colors.push(lowColor.r, lowColor.g, lowColor.b);

    // Ridge peak vertex
    positions.push(320 + cosA * ((innerR + outerR) * 0.5), ridgeH, sinA * ((innerR + outerR) * 0.5));
    const c = ridgeH > 62 * heightMult ? peakColor : midColor;
    colors.push(c.r, c.g, c.b);
  }

  for (let i = 0; i < segs; i++) {
    const a = i * 2;
    const b = a + 1;
    const c = a + 2;
    const d = a + 3;
    indices.push(a, c, b);
    indices.push(b, c, d);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.95,
    metalness: 0.02
  });
  const mountains = new THREE.Mesh(geo, mat);
  scene.add(mountains);
  return mountains;
}
