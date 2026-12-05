import * as THREE from 'three';
import type { Collider, Point } from '../domain/collision-world.ts';
import { DINING_TABLE_HEIGHT, SIDE_TABLE_HEIGHT, TABLEWARE_RADII, yawFacing } from '../domain/furniture-placement.ts';

interface TableMaterials { top: THREE.Material; legs: THREE.Material }
interface ChairMaterials { seat: THREE.Material; legs: THREE.Material }

function part(group: THREE.Group, geometry: THREE.BufferGeometry, material: THREE.Material, x: number, y: number, z: number) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(x,y,z);
  group.add(mesh);
  return mesh;
}

function box(group: THREE.Group, material: THREE.Material, w: number, h: number, d: number, x: number, y: number, z: number) {
  return part(group, new THREE.BoxGeometry(w,h,d), material,x,y,z);
}

function lathe(group: THREE.Group, material: THREE.Material, profile: readonly (readonly [number, number])[]) {
  return part(group,new THREE.LatheGeometry(profile.map(([r,y])=>new THREE.Vector2(r,y)),32),material,0,0,0);
}

function root(name: string, x: number, y: number, z: number) {
  const group = new THREE.Group();
  group.name = name;
  group.position.set(x,y,z);
  return group;
}

export function furnitureCollider(group: THREE.Group): Collider {
  const bounds = new THREE.Box3().setFromObject(group);
  return {
    x: (bounds.min.x+bounds.max.x)/2, z: (bounds.min.z+bounds.max.z)/2,
    halfW: (bounds.max.x-bounds.min.x)/2+.08, halfD: (bounds.max.z-bounds.min.z)/2+.08,
  };
}

function table(x: number, z: number, width: number, depth: number, height: number, thickness: number, legWidth: number, insetX: number, insetZ: number, materials: TableMaterials, name: string) {
  const group = root(name,x,0,z);
  const legHeight = height-thickness;
  box(group,materials.top,width,thickness,depth,0,height-thickness/2,0);
  for (const dx of [-insetX,insetX]) for (const dz of [-insetZ,insetZ]) {
    box(group,materials.legs,legWidth,legHeight,legWidth,dx,legHeight/2,dz);
  }
  return group;
}

export function createDiningTable(x: number, z: number, width: number, depth: number, materials: TableMaterials) {
  return table(x,z,width,depth,DINING_TABLE_HEIGHT,.22,.22,width*.38,depth*.36,materials,'dining-table');
}

export function createSideTable(x: number,z: number,materials: TableMaterials) {
  return table(x,z,.78,.72,SIDE_TABLE_HEIGHT,.12,.07,.29,.25,materials,'side-table');
}

export function createChair(x: number,z: number,target: Point,materials: ChairMaterials) {
  const group = root('chair',x,0,z);
  // The backrest is behind the seat (+Z); the occupant faces -Z.
  group.rotation.y = yawFacing({x,z},target);
  box(group,materials.seat,.85,.18,.8,0,.62,0);
  box(group,materials.seat,.85,.95,.16,0,.98,.34);
  for (const dx of [-.31,.31]) for (const dz of [-.27,.27]) {
    box(group,materials.legs,.095,.53,.095,dx,.265,dz);
  }
  return group;
}

export const PLATE_RADIUS = TABLEWARE_RADII.plate;
export const GLASS_RADIUS = TABLEWARE_RADII.glass;
export const BOTTLE_RADIUS = TABLEWARE_RADII.bottle;

// Tableware origins are the contact plane, not their geometric center.
// The continuous profile creates a real recessed upper surface and raised rim.
export function createPlate(x: number,y: number,z: number,porcelain: THREE.Material,rim: THREE.Material) {
  const group = root('plate',x,y,z);
  lathe(group,porcelain,[[0,0],[.22,0],[.24,.01],[PLATE_RADIUS,.044],[PLATE_RADIUS,.055],[.31,.055],[.23,.024],[0,.024]]);
  const ring = part(group,new THREE.TorusGeometry(.315,.004,8,32),rim,0,.055,0);
  ring.rotation.x=-Math.PI/2;
  return group;
}

export function createGlass(x: number,y: number,z: number,material: THREE.Material) {
  const group = root('glass',x,y,z);
  // Closed base, continuous stem and an open hollow bowl.
  lathe(group,material,[[0,0],[.09,0],[.09,.018],[.018,.025],[.018,.14],[.065,.15],
    [GLASS_RADIUS,.36],[.098,.36],[.058,.165],[0,.165]]);
  return group;
}

export function createBottle(x: number,y: number,z: number,body: THREE.Material,cap: THREE.Material) {
  const group = root('bottle',x,y,z);
  lathe(group,body,[[0,0],[BOTTLE_RADIUS,0],[.105,.42],[.07,.42],[.055,.545],[0,.545]]);
  part(group,new THREE.CylinderGeometry(.052,.052,.055,16),cap,0,.5725,0);
  return group;
}

/** Open vessel with dry pasta resting inside it, not a solid cone of metal. */
export function createPastaBasket(x:number,y:number,z:number,body:THREE.Material,pasta:THREE.Material){
  const group=root('pasta-basket',x,y,z);
  const scale=y===0?1:.44;
  const profile:readonly (readonly [number,number])[]=[
    [0,0],[.32,0],[.36,.035],[.47,.61],[.49,.64],[.46,.66],[.43,.63],
    [.32,.08],[0,.08],
  ];
  lathe(group,body,profile);
  const strandGeometry=new THREE.CylinderGeometry(.012,.012,1,6);
  for(let i=0;i<36;i++){
    const angle=i*2.399963229728653,radial=.26*Math.sqrt((i+.5)/36);
    const length=.95+.14*Math.sin(i*2.13);
    const sx=Math.cos(angle),sz=Math.sin(angle);
    const strand=part(group,strandGeometry,pasta,radial*sx,.09+length/2,radial*sz);
    strand.scale.y=length;
    // Tilt independently outward; the bundle does not converge at the top.
    strand.rotation.z=-sx*(.025+.065*(i%5)/4);
    strand.rotation.x=sz*(.025+.065*(i%5)/4);
  }
  group.scale.setScalar(scale);
  return group;
}
