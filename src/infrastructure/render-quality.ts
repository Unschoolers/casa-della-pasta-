import * as THREE from 'three';
import { portalVisibleRegions, lightCanReachRoom, clipRegion, regionIntersectsRange } from '../domain/portal-visibility.ts';
import { WALL_HEIGHT } from '../domain/room-layout.ts';
import type { Point } from '../domain/collision-world.ts';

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
  const roomReach = new WeakMap<THREE.PointLight,{x:number;z:number;distance:number;regions:ReadonlyMap<number,readonly Point[][]>}>();
  let portalRegions:ReadonlyMap<number,readonly Point[][]>=new Map();
  const visibleRegions=new Map<number,Point[][]>();
  let lastX=Infinity,lastZ=Infinity;
  const position=new THREE.Vector3();
  const counters={portalRebuilt:false,portalPolygons:0,visiblePolygons:0,lightTests:0,cacheMisses:0,intersectionClips:0};
  return {
    stats(){return {...counters};},
    update() {
      counters.portalRebuilt=false;counters.visiblePolygons=0;counters.lightTests=0;counters.cacheMisses=0;counters.intersectionClips=0;
      camera.updateMatrixWorld(true);
      camera.getWorldPosition(position);
      if(position.x!==lastX||position.z!==lastZ){
        portalRegions=portalVisibleRegions(position);
        counters.portalRebuilt=true;counters.portalPolygons=0;
        for(const regions of portalRegions.values())counters.portalPolygons+=regions.length;
        lastX=position.x;lastZ=position.z;
      }
      frustum.setFromProjectionMatrix(projectionView.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      visibleRegions.clear();
      for(const [id,regions] of portalRegions){
        const clipped:Point[][]=[];
        for(const region of regions){
          let polygon=region;
          // Project each frustum half-plane onto the full floor-to-ceiling volume.
          // Using the best possible height per plane overestimates visibility.
          for(const plane of frustum.planes){
            const {x,y,z}=plane.normal;
            polygon=clipRegion(polygon,x,z,plane.constant+Math.max(0,y*WALL_HEIGHT));
            if(!polygon.length)break;
          }
          if(polygon.length)clipped.push(polygon);
        }
        if(clipped.length){visibleRegions.set(id,clipped);counters.visiblePolygons+=clipped.length;}
      }
    },
    contributes(light: THREE.PointLight): boolean {
      counters.lightTests++;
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
        counters.cacheMisses++;
        const reachable=portalVisibleRegions({x,z});
        cached={x,z,distance:light.distance,regions:new Map([...reachable].filter(([id])=>lightCanReachRoom({x,z},light.distance,id)))};
        roomReach.set(light,cached);
      }
      for(const [id,regions] of visibleRegions){
        const reachable=cached.regions.get(id);
        if(!reachable)continue;
        for(const region of regions){
          if(!regionIntersectsRange(region,influence.center,light.distance))continue;
          // Intersect actual visible wedges rather than treating an entire room
          // as lit/visible if a single narrow slit is reachable.
          for(const lit of reachable){
            let shared=region;
            for(let i=0;i<lit.length;i++){
              const a=lit[i],b=lit[(i+1)%lit.length],dx=b.x-a.x,dz=b.z-a.z;
              counters.intersectionClips++;
              shared=clipRegion(shared,-dz,dx,dz*a.x-dx*a.z);
              if(!shared.length)break;
            }
            if(regionIntersectsRange(shared,influence.center,light.distance))return true;
          }
        }
      }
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
