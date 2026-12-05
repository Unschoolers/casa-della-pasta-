import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { CollisionWorld, type Collider } from '../../src/domain/collision-world.ts';
import { NavigationGrid } from '../../src/domain/navigation-grid.ts';
import { buildRoomWalls, roomAt, rooms, roomOpenings, OPENING_WIDTH, OPENING_HEIGHT, WALL_HEIGHT } from '../../src/domain/room-layout.ts';
import { restaurantDecor, decorFootprints } from '../../src/domain/room-decor.ts';
import { ENEMY_SPAWN } from '../../src/domain/enemy.ts';
import { PAGES, EXIT } from '../../src/domain/mission.ts';
import { batchStaticWorld } from '../../src/infrastructure/static-world-batching.ts';
import { RENDER_QUALITY } from '../../src/infrastructure/render-quality.ts';
import { createEnvironmentView, type WorldLight } from '../../src/infrastructure/environment-view.ts';

test('every shared wall has a single narrow opening and a ceiling-height lintel', () => {
  const walls = buildRoomWalls();
  assert.equal(rooms.length, 30);
  assert.equal(roomOpenings.length, 49);
  const world = new CollisionWorld(walls.filter(wall => wall.blocksMovement));
  for (const opening of roomOpenings) {
    const horizontal = opening.axis === 'horizontal';
    const point = (across: number, along = 0) => ({
      x: opening.x + (horizontal ? along : across),
      z: opening.z + (horizontal ? across : along),
    });
    assert.ok(world.clearLine(point(-2), point(2), true));
    assert.equal(world.clearLine(point(-2, 2), point(2, 2), true), false);
    const lintel = walls.find(wall => !wall.blocksMovement && wall.x === opening.x && wall.z === opening.z);
    assert.ok(lintel);
    assert.ok(Math.abs((horizontal ? lintel.halfW : lintel.halfD) * 2 - OPENING_WIDTH) < 1e-9);
    assert.ok(Math.abs(lintel.y - lintel.height / 2 - OPENING_HEIGHT) < 1e-9);
    assert.ok(Math.abs(lintel.y + lintel.height / 2 - WALL_HEIGHT) < 1e-9);
    for (const radius of [.45, .43]) {
      const body = point(-2);
      world.moveBody(body, horizontal ? 0 : 4, horizontal ? 4 : 0, radius);
      assert.ok(Math.hypot(body.x - point(2).x, body.z - point(2).z) < 1e-8);
    }
  }
  assert.ok(walls.filter(w => w.blocksMovement).every(w => w.height === WALL_HEIGHT));
});

test('furnished environment connects all rooms and mission targets and lights each room', (t) => {
  // Exercise the actual Three adapter without a GPU; only the texture canvas is stubbed.
  const gradient = { addColorStop() {} };
  const image = (_x:number,_y:number,width:number,height:number) => ({data:new Uint8ClampedArray(width*height*4)});
  const context = new Proxy({}, {
    get: (target, key) => Reflect.has(target, key) ? Reflect.get(target, key)
      : key === 'getImageData' ? image : key === 'createImageData' ? (width:number,height:number)=>image(0,0,width,height)
      : key === 'createLinearGradient' || key === 'createRadialGradient' ? () => gradient : () => {},
  });
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'document');
  Object.defineProperty(globalThis, 'document', {
    configurable: true, value: { createElement: () => ({ width: 0, height: 0, getContext: () => context }) },
  });
  const colliders: Collider[] = [], lights: WorldLight[] = [];
  const scene = new THREE.Scene();
  try {
    createEnvironmentView(scene, { capabilities: { getMaxAnisotropy: () => 1 } } as THREE.WebGLRenderer, colliders, lights);
  } finally {
    if (descriptor) Object.defineProperty(globalThis, 'document', descriptor);
    else Reflect.deleteProperty(globalThis, 'document');
  }
  const declared=restaurantDecor.flatMap(room=>room.items.flatMap(decorFootprints));
  const contains=(a:Collider,b:Collider)=>Math.abs(a.x-b.x)+b.halfW<=a.halfW+1e-6
    && Math.abs(a.z-b.z)+b.halfD<=a.halfD+1e-6;
  for(const solid of colliders.filter(c=>!c.wall)){
    assert.ok(declared.some(footprint=>contains(footprint,solid)),
      'Rendered collider outside declared footprint: '+JSON.stringify(solid));
  }
  const world = new CollisionWorld(colliders);
  const grid = new NavigationGrid((x,z,radius) => world.canMove(x,z,radius));
  const spawn = { x: 4, z: 0 };
  assert.ok(world.canMove(spawn.x, spawn.z));
  assert.ok(world.canMove(ENEMY_SPAWN.x, ENEMY_SPAWN.z, .43));
  assert.ok(grid.findPath(ENEMY_SPAWN, spawn).length > 0);
  for (const opening of roomOpenings) {
    const dx = opening.axis === 'vertical' ? 1.5 : 0, dz = opening.axis === 'horizontal' ? 1.5 : 0;
    const body = { x: opening.x - dx, z: opening.z - dz };
    assert.ok(world.canMove(body.x, body.z, .46), 'blocked doorway approach: ' + JSON.stringify(opening));
    world.moveBody(body, dx * 2, dz * 2, .46);
    assert.ok(Math.hypot(body.x - opening.x - dx, body.z - opening.z - dz) < 1e-8,
      'blocked doorway: ' + JSON.stringify(opening));
  }
  for (const room of rooms) {
    assert.equal(roomAt(room.x, room.z)?.id, room.id);
    assert.ok(lights.some(l => l.roomId === room.id && l.light.castShadow), 'unlit room ' + room.id);
    const candidates = [];
    for (let dz = -3; dz <= 3; dz++) for (let dx = -3; dx <= 3; dx++) {
      const point = { x: room.x + dx, z: room.z + dz };
      if (roomAt(point.x, point.z)?.id === room.id && world.canMove(point.x, point.z, .46)) candidates.push(point);
    }
    assert.ok(candidates.some(point => (point.x === spawn.x && point.z === spawn.z)
      || grid.findPath(spawn, point).length > 0), 'unreachable room ' + room.id);
  }
  for (const target of [...PAGES, EXIT]) {
    const candidates = [];
    for (let z = Math.floor(target.z) - 2; z <= Math.ceil(target.z) + 2; z++) {
      for (let x = Math.floor(target.x) - 2; x <= Math.ceil(target.x) + 2; x++) {
        if (Math.hypot(x - target.x, z - target.z) < 2.65 && world.canMove(x,z,.46)
          && world.clearLine({x,z},target,true)) candidates.push({x,z});
      }
    }
    assert.ok(candidates.some(point => grid.findPath(spawn,point).length > 0), 'unreachable mission target ' + target.kind);
  }
  // Check all actual chair and tableware instances, not just isolated examples.
  scene.updateMatrixWorld(true);
  const tables = scene.children.filter(child => child.name === 'dining-table');
  const chairs = scene.children.filter(child => child.name === 'chair');
  assert.ok(chairs.length > 0);
  for (const chair of chairs) {
    const nearest = tables.reduce((a,b) => a.position.distanceToSquared(chair.position) < b.position.distanceToSquared(chair.position) ? a : b);
    const direction = nearest.position.clone().sub(chair.position).normalize();
    const front = new THREE.Vector3(0,0,-1).transformDirection(chair.matrixWorld);
    assert.ok(front.dot(direction) > .999, 'misoriented chair at ' + chair.position.toArray());
  }
  // Every dining seat owns exactly one plate, and a glass on the guest's right.
  const plates = scene.children.filter(child => child.name === 'plate');
  const glasses = scene.children.filter(child => child.name === 'glass');
  const assigned = new Set<THREE.Object3D>();
  for (const chair of chairs) {
    const front = new THREE.Vector3(0,0,-1).transformDirection(chair.matrixWorld);
    const expected = chair.position.clone().addScaledVector(front,1.13);
    const plate = plates.find(item => Math.hypot(item.position.x-expected.x,item.position.z-expected.z)<1e-6);
    assert.ok(plate,'missing plate for chair at '+chair.position.toArray());
    assert.ok(!assigned.has(plate),'shared plate between two chairs');
    assigned.add(plate);
    const right = new THREE.Vector3(0,1,0).cross(front).negate();
    const glassPosition = plate.position.clone().addScaledVector(right,.48).addScaledVector(front,.15);
    assert.ok(glasses.some(item => item.position.distanceTo(glassPosition)<1e-6),'missing glass on guest right');
  }
  assert.equal(chairs.length,18);
  assert.equal(glasses.length,chairs.length);
  const tableware = scene.children.filter(child => ['plate','glass','bottle'].includes(child.name));
  assert.ok(tableware.length > 0);
  const supports = scene.children.filter(child => !tableware.includes(child));
  for (const item of tableware) {
    const radius = item.name === 'plate' ? .34 : item.name === 'glass' ? .105 : .14;
    for (const [dx,dz] of [[0,0],[radius*.9,0],[-radius*.9,0],[0,radius*.9],[0,-radius*.9]]) {
      const ray = new THREE.Raycaster(new THREE.Vector3(item.position.x+dx,item.position.y+.6,item.position.z+dz),new THREE.Vector3(0,-1,0));
      const hit = ray.intersectObjects(supports,true)[0];
      assert.ok(hit && Math.abs(hit.point.y-item.position.y)<1e-5,'unsupported or intersecting '+item.name+' at '+item.position.toArray());
    }
  }
  assert.equal(lights.filter(l => l.fault !== null).length, 6);
  assert.ok(lights.filter(l => l.fault === null).length > lights.length / 2);
  const shadowCasters = scene.children.filter(child => child instanceof THREE.Mesh && child.castShadow);
  assert.ok(shadowCasters.length > buildRoomWalls().length, 'furniture must cast real shadows');
  assert.ok(lights.filter(l=>l.light.castShadow).every(l=>l.light.shadow.mapSize.x === RENDER_QUALITY.pointShadowSize));
  assert.equal(lights.filter(l=>l.flame).length,9);
  assert.equal(lights.filter(l=>!l.light.castShadow).length,10);
  assert.ok(lights.filter(l=>!l.light.castShadow).every(l=>l.light.distance<=3.5));
  for(const table of tables)table.traverse(object=>{
    if(object instanceof THREE.Mesh)assert.ok(object.castShadow && object.receiveShadow);
  });
  // Compare exact triangle coverage per material/shadow policy in the real level.
  function triangleCoverage(){
    const counts=new Map<string,number>();
    scene.traverse(object=>{
      if(!(object instanceof THREE.Mesh))return;
      const geometry=object.geometry as THREE.BufferGeometry;
      const materials:THREE.Material[]=Array.isArray(object.material)?object.material:[object.material];
      const parts=Array.isArray(object.material)?geometry.groups:[{count:geometry.index?.count??geometry.attributes.position.count,materialIndex:0}];
      for(const part of parts){
        const key=materials[part.materialIndex??0].uuid+':'+object.castShadow+':'+object.receiveShadow;
        counts.set(key,(counts.get(key)??0)+part.count/3);
      }
    });
    return counts;
  }
  function rayDistances(){
    scene.updateMatrixWorld(true);
    return rooms.flatMap(room=>[[1,0],[-1,0],[0,1],[0,-1]].map(([dx,dz])=>{
      const ray=new THREE.Raycaster(new THREE.Vector3(room.x,1.7,room.z),new THREE.Vector3(dx,0,dz));
      return ray.intersectObjects(scene.children,true)[0]?.distance??Infinity;
    }));
  }
  const trianglesBefore=triangleCoverage(),distancesBefore=rayDistances();
  const dynamic=new Set<THREE.Object3D>();
  for(const entry of lights)if(entry.flame)dynamic.add(entry.flame.mesh);
  const stats=batchStaticWorld(scene,[...scene.children],dynamic);
  assert.ok(stats.batches<stats.sourceDraws*.6,JSON.stringify(stats));
  assert.deepEqual(triangleCoverage(),trianglesBefore);
  const distancesAfter=rayDistances();
  for(let i=0;i<distancesBefore.length;i++){
    assert.ok(distancesBefore[i]===distancesAfter[i]||Math.abs(distancesBefore[i]-distancesAfter[i])<1e-4,'Wall intersection changed at ray '+i);
  }
  for(const mesh of dynamic)assert.ok(mesh.parent,'Animated flame was removed from the scene');
  t.diagnostic('Static draw submissions (before/after): '+stats.sourceDraws+'/'+stats.batches);

});
