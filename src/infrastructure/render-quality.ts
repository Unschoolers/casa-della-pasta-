import * as THREE from 'three';

// One quality profile: never reduce it based on user agent, FPS or battery.
export const RENDER_QUALITY = Object.freeze({
  antialias: true,
  pointShadowSize: 1024,
  flashlightShadowSize: 2048,
  wallpaperSize: 1024,
  floorSize: 1024,
});

export function nativePixelRatio(deviceRatio: number): number {
  if (!Number.isFinite(deviceRatio) || deviceRatio <= 0) throw new Error('Invalid display pixel ratio');
  return deviceRatio;
}

export function createLightVisibility(camera: THREE.PerspectiveCamera) {
  const frustum = new THREE.Frustum();
  const projectionView = new THREE.Matrix4();
  const influence = new THREE.Sphere();
  return {
    update() {
      camera.updateMatrixWorld(true);
      frustum.setFromProjectionMatrix(projectionView.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    },
    contributes(light: THREE.PointLight): boolean {
      // Zero distance means infinite range in Three.js. Never cull those lights.
      if (light.distance === 0) return true;
      light.getWorldPosition(influence.center);
      influence.radius = light.distance;
      // Cull only if the entire influence volume is outside the camera frustum.
      return frustum.intersectsSphere(influence);
    },
  };
}
