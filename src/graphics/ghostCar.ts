import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

export interface GhostCarMesh {
  root: THREE.Group;
  setPose: (x: number, y: number, z: number, heading: number) => void;
  setVisible: (visible: boolean) => void;
}

/**
 * Loads the actual F1 GLB model and renders it as a translucent holographic cyan Ghost Car.
 */
export function createGhostCar(): GhostCarMesh {
  const root = new THREE.Group();
  root.visible = false;

  const holoBodyMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: new THREE.Color(0x0284c7),
    emissiveIntensity: 0.55,
    transparent: true,
    opacity: 0.36,
    roughness: 0.28,
    metalness: 0.45,
    depthWrite: false
  });

  const holoWheelMat = new THREE.MeshStandardMaterial({
    color: 0x7dd3fc,
    emissive: new THREE.Color(0x0369a1),
    emissiveIntensity: 0.4,
    transparent: true,
    opacity: 0.32,
    roughness: 0.4,
    metalness: 0.2,
    depthWrite: false
  });

  const gltfLoader = new GLTFLoader();
  gltfLoader.load(
    './models/f1_car.glb',
    (gltf) => {
      const model = gltf.scene;
      // Match player F1 car orientation & scale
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

      model.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const m = obj as THREE.Mesh;
          m.castShadow = false;
          m.receiveShadow = false;
          m.renderOrder = 2;
          m.material = m.name === 'Object_5' ? holoWheelMat : holoBodyMat;
        }
      });

      root.add(model);
    },
    undefined,
    () => {}
  );

  return {
    root,
    setPose: (x, y, z, heading) => {
      root.position.set(x, y, z);
      root.rotation.set(0, heading, 0);
    },
    setVisible: (visible) => {
      root.visible = visible;
    }
  };
}
