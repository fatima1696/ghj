import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { getToonGradient, createInkHullMaterial } from './shaders.js';

const INK_LINE_MAT = new THREE.LineBasicMaterial({ color: 0x141821 });
const INK_HULL_THIN = createInkHullMaterial(0.018, '#141821');

const ASSET_PATHS = {
  'sedan': 'car/sedan.glb',
  'suv': 'car/suv.glb',
  'taxi': 'car/taxi.glb',
  'hatchback-sports': 'car/hatchback-sports.glb',
  'van': 'car/van.glb',
  'delivery': 'car/delivery.glb',
  'building-a': 'city-commercial/building-a.glb',
  'building-b': 'city-commercial/building-b.glb',
  'building-d': 'city-commercial/building-d.glb',
  'building-f': 'city-commercial/building-f.glb',
  'building-skyscraper-a': 'city-commercial/building-skyscraper-a.glb',
  'building-skyscraper-b': 'city-commercial/building-skyscraper-b.glb',
  'building-type-a': 'city-suburban/building-type-a.glb',
  'building-type-c': 'city-suburban/building-type-c.glb',
  'building-type-e': 'city-suburban/building-type-e.glb',
  'tree-large': 'city-suburban/tree-large.glb',
  'tree-small': 'city-suburban/tree-small.glb',
  'light-curved': 'city-roads/light-curved.glb',
  'character-male-a': 'mini-characters/character-male-a.glb',
  'cup-coffee': 'food/cup-coffee.glb',
  'satelliteDish_detailed': 'space/satelliteDish_detailed.glb',
};

const _cache = new Map();

export async function loadAllAssets() {
  const loader = new GLTFLoader();
  await Promise.all(
    Object.entries(ASSET_PATHS).map(
      ([name, relPath]) =>
        new Promise((resolve, reject) => {
          loader.load(
            `./assets/models/${relPath}`,
            (gltf) => {
              _cache.set(name, gltf.scene);
              resolve();
            },
            undefined,
            (err) => reject(new Error(`Failed to load ${relPath}: ${err}`))
          );
        })
    )
  );
}

/**
 * Clones a loaded Kenney GLB (with SkeletonUtils for skinned characters) and stylizes
 * every mesh with 3-step cel/toon shading + crisp dark-ink Grease-Pencil edges and shadows!
 */
export function spawnAsset(
  name,
  {
    targetHeight = null,
    targetLength = null,
    scale = 1.0,
    edgeThreshold = 24,
    addEdges = true,
    addHull = false,
    groundAlign = true,
  } = {}
) {
  const src = _cache.get(name);
  if (!src) throw new Error(`Asset not loaded: ${name}`);

  const clone = SkeletonUtils.clone(src);

  const meshes = [];
  clone.traverse((child) => {
    if (child.isMesh) {
      meshes.push(child);
    }
  });

  for (const m of meshes) {
    const oldMat = m.material;
    const toon = new THREE.MeshToonMaterial({
      color: oldMat && oldMat.color ? oldMat.color.clone() : new THREE.Color(0xffffff),
      map: oldMat && oldMat.map ? oldMat.map : null,
      gradientMap: getToonGradient(),
    });
    if (toon.map) {
      toon.map.colorSpace = THREE.SRGBColorSpace;
    }
    m.material = toon;
    m.castShadow = true;
    m.receiveShadow = true;

    // Only add static EdgesGeometry on non-skinned meshes (avoids bind-pose wireframe offset)
    if (addEdges && m.geometry && !m.isSkinnedMesh) {
      const edgeGeo = new THREE.EdgesGeometry(m.geometry, edgeThreshold);
      const lines = new THREE.LineSegments(edgeGeo, INK_LINE_MAT);
      m.add(lines);
    }
    if (addHull && m.geometry && !m.isSkinnedMesh) {
      const hull = new THREE.Mesh(m.geometry, INK_HULL_THIN);
      m.add(hull);
    }
  }

  const wrapper = new THREE.Group();
  wrapper.add(clone);

  clone.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(clone);
  const size = new THREE.Vector3();
  box.getSize(size);

  let s = scale;
  if (targetHeight && size.y > 0.001) {
    s = targetHeight / size.y;
  } else if (targetLength && Math.max(size.x, size.z) > 0.001) {
    s = targetLength / Math.max(size.x, size.z);
  }
  clone.scale.setScalar(s);

  clone.updateMatrixWorld(true);
  const box2 = new THREE.Box3().setFromObject(clone);
  const center2 = new THREE.Vector3();
  box2.getCenter(center2);
  clone.position.x -= center2.x;
  clone.position.z -= center2.z;
  if (groundAlign) {
    clone.position.y -= box2.min.y;
  }

  return wrapper;
}
