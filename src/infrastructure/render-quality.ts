import * as THREE from 'three';
import { portalVisibleRooms, lightCanReachRoom } from '../domain/portal-visibility.ts';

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
  const roomReach = new WeakMap<THREE.PointLight,{x:number;z:number;distance:number;rooms:ReadonlySet<number>}>();
  let visibleRooms:ReadonlySet<number>=new Set();
  let lastX=Infinity,lastZ=Infinity;
  const position=new THREE.Vector3();
  return {
    update() {
      camera.updateMatrixWorld(true);
      camera.getWorldPosition(position);
      if(position.x!==lastX||position.z!==lastZ){
        visibleRooms=portalVisibleRooms(position);
        lastX=position.x;lastZ=position.z;
      }
      frustum.setFromProjectionMatrix(projectionView.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    },
    contributes(light: THREE.PointLight): boolean {
      // Zero distance means infinite range in Three.js. Never cull those lights.
      if (light.distance === 0) return true;
      light.getWorldPosition(influence.center);
      influence.radius = light.distance;
      // Cull only if the entire influence volume is outside the camera frustum.
      if(!frustum.intersectsSphere(influence))return false;
      // Keep only lights that can reach a potentially visible room. Static
      // light reachability is cached; no shadow resolution or count cap.
      const {x,z}=influence.center;
      let cached=roomReach.get(light);
      if(!cached||cached.x!==x||cached.z!==z||cached.distance!==light.distance){
        const reachable=portalVisibleRooms({x,z});
        cached={x,z,distance:light.distance,rooms:new Set([...reachable].filter(id=>lightCanReachRoom({x,z},light.distance,id)))};
        roomReach.set(light,cached);
      }
      for(const id of cached.rooms)if(visibleRooms.has(id))return true;
      return false;
    },
  };
}

/** Static world casters only: do not redraw the torch shadow if its pose
 * has not changed. No shadow resolution changes or frame throttling. */
export function createTorchShadowCache(light:THREE.SpotLight) {
  light.shadow.autoUpdate=false;
  const previousLight=new THREE.Matrix4(),previousTarget=new THREE.Matrix4();
  let valid=false;
  return {
    update(){
      if(light.intensity<=0)return;
      light.updateWorldMatrix(true,false);light.target.updateWorldMatrix(true,false);
      if(!valid||!previousLight.equals(light.matrixWorld)||!previousTarget.equals(light.target.matrixWorld)){
        light.shadow.needsUpdate=true;
        previousLight.copy(light.matrixWorld);previousTarget.copy(light.target.matrixWorld);valid=true;
      }
    },
    invalidate(){valid=false;light.shadow.needsUpdate=true;},
  };
}
