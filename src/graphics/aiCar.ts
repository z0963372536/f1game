import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

export interface AiCarVisual {
  root: THREE.Group;
  updateVisuals: (speedMs: number, steerAngle: number, dt: number) => void;
}

let cachedBaseModelPromise: Promise<THREE.Group> | null = null;

function loadBaseF1Model(): Promise<THREE.Group> {
  if (!cachedBaseModelPromise) {
    cachedBaseModelPromise = new Promise((resolve, reject) => {
      const loader = new GLTFLoader();
      loader.load(
        './models/f1_car.glb',
        (gltf) => {
          const container = new THREE.Group();
          const model = gltf.scene;
          model.rotation.y = Math.PI / 2;
          model.updateMatrixWorld(true);

          const box = new THREE.Box3().setFromObject(model);
          const size = new THREE.Vector3();
          box.getSize(size);
          const scale = 5.5 / Math.max(0.01, size.z);
          model.scale.setScalar(scale);
          model.updateMatrixWorld(true);

          const scaledBox = new THREE.Box3().setFromObject(model);
          const center = new THREE.Vector3();
          scaledBox.getCenter(center);
          model.position.x -= center.x;
          model.position.z -= center.z;
          model.position.y -= scaledBox.min.y + 0.015;

          container.add(model);
          container.updateMatrixWorld(true);

          // Split merged 4-wheel mesh (Object_5) once so each wheel spins around its own axle center
          let mergedWheelMesh: THREE.Mesh | null = null;
          model.traverse((obj) => {
            if ((obj as THREE.Mesh).isMesh && obj.name === 'Object_5') {
              mergedWheelMesh = obj as THREE.Mesh;
            }
          });

          if (mergedWheelMesh) {
            const wm = mergedWheelMesh as THREE.Mesh;
            const srcGeo = wm.geometry;
            const posAttr = srcGeo.getAttribute('position');
            const normAttr = srcGeo.getAttribute('normal');
            const uvAttr = srcGeo.getAttribute('uv');
            const indexAttr = srcGeo.getIndex();

            if (posAttr && indexAttr) {
              const containerInv = new THREE.Matrix4().copy(container.matrixWorld).invert();
              const toContainer = new THREE.Matrix4().multiplyMatrices(containerInv, wm.matrixWorld);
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

                subGeo.applyMatrix4(toContainer);
                subGeo.computeBoundingBox();
                const wCenter = new THREE.Vector3();
                subGeo.boundingBox!.getCenter(wCenter);
                subGeo.translate(-wCenter.x, -wCenter.y, -wCenter.z);

                const wheelMesh = new THREE.Mesh(subGeo, wm.material);
                wheelMesh.name = '__ai_wheel';
                wheelMesh.position.copy(wCenter);
                wheelMesh.castShadow = true;
                wheelMesh.receiveShadow = true;
                container.add(wheelMesh);
              }
            }
          }

          resolve(container);
        },
        undefined,
        reject
      );
    });
  }
  return cachedBaseModelPromise;
}

/**
 * Creates a cloned F1 GLB car visual with distinct team livery color & accents.
 */
export function createAiCarVisual(teamColorHex: number): AiCarVisual {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const teamMat = new THREE.MeshStandardMaterial({
    color: teamColorHex,
    roughness: 0.22,
    metalness: 0.55
  });

  // Sleek F1-style team-colored T-Cam pod on top of airbox
  const tCamPod = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.055, 0.12), teamMat);
  tCamPod.position.set(0, 1.12, -0.34);
  bodyGroup.add(tCamPod);

  const wheelMeshes: THREE.Object3D[] = [];
  const tintColor = new THREE.Color(teamColorHex)
    .lerp(new THREE.Color(0xffffff), 0.35)
    .multiplyScalar(1.65);

  void loadBaseF1Model()
    .then((base) => {
      const clone = base.clone(true);
      clone.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const m = obj as THREE.Mesh;
          if (!m.visible) return;
          m.castShadow = true;
          m.receiveShadow = true;
          if (m.name === '__ai_wheel') {
            wheelMeshes.push(m);
          } else {
            const origMats = Array.isArray(m.material) ? m.material : [m.material];
            const clonedMats = origMats.map((mat) => {
              const cMat = mat.clone() as THREE.MeshStandardMaterial;
              if ('color' in cMat && cMat.color) {
                cMat.color.multiply(tintColor);
              }
              cMat.roughness = Math.min(cMat.roughness ?? 0.3, 0.24);
              cMat.metalness = Math.max(cMat.metalness ?? 0.3, 0.45);
              cMat.envMapIntensity = 1.55;
              if ('emissive' in cMat && cMat.emissive) {
                cMat.emissiveIntensity = 0;
              }
              return cMat;
            });
            m.material = clonedMats.length === 1 ? clonedMats[0] : clonedMats;
          }
        }
      });
      bodyGroup.add(clone);
    })
    .catch(() => {
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.45, 4.4), teamMat);
      body.position.set(0, 0.42, 0);
      body.castShadow = true;
      bodyGroup.add(body);
    });

  return {
    root,
    updateVisuals: (speedMs, _steerAngle, dt) => {
      const spin = (speedMs / 0.345) * dt;
      for (const w of wheelMeshes) {
        w.rotation.x += spin;
      }
    }
  };
}
