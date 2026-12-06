import Phaser from 'phaser';
import * as THREE from 'three';
import { CollisionWorld, type Collider } from './domain/collision-world.ts';
import { NavigationGrid } from './domain/navigation-grid.ts';
import { zoneAt } from './domain/zones.ts';
import { electricalSound } from './domain/lamp-fault.ts';
import { Enemy } from './domain/enemy.ts';
import { PAGES, EXIT, nearestInteraction, interactWith, nextPage, type Interaction } from './domain/mission.ts';
import { GameSession } from './domain/game-session.ts';
import { createEnvironmentView, type WorldLight } from './infrastructure/environment-view.ts';
import { RENDER_QUALITY, nativePixelRatio, createLightVisibility, createTorchShadowCache } from './infrastructure/render-quality.ts';
import { batchStaticWorld } from './infrastructure/static-world-batching.ts';
import { warmupRenderer } from './infrastructure/render-warmup.ts';
import { createStableLighting } from './infrastructure/stable-lighting.ts';
import { createRenderDiagnostics } from './infrastructure/render-diagnostics.ts';
import { createDustField } from './infrastructure/dust-field.ts';
import { createMissionView } from './infrastructure/mission-view.ts';
import { bindInput } from './infrastructure/input-controller.ts';
import { HorrorDirector, type HudState } from './infrastructure/horror-director.ts';

function element(id: string): HTMLElement {
  const value = document.getElementById(id);
  if (!value) throw new Error('Missing element: ' + id);
  return value;
}

function button(id: string): HTMLButtonElement {
  const value = element(id);
  if (!(value instanceof HTMLButtonElement)) throw new Error('Expected button: ' + id);
  return value;
}

export function init() {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x020204);
  scene.fog = new THREE.FogExp2(0x080709, .047);
  const camera = new THREE.PerspectiveCamera(75, innerWidth / innerHeight, .1, 300);
  const playerHeight = 1.7, spawn = { x: 4, z: 0 };
  camera.position.set(spawn.x, playerHeight, spawn.z);
  const renderer = new THREE.WebGLRenderer({ antialias: RENDER_QUALITY.antialias, powerPreference: 'high-performance' });
  renderer.setSize(innerWidth, innerHeight);
  renderer.setPixelRatio(nativePixelRatio(window.devicePixelRatio));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.25;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  Object.assign(renderer.domElement.style, { position: 'fixed', inset: '0', zIndex: '0' });
  document.body.appendChild(renderer.domElement);
  scene.add(new THREE.HemisphereLight(0x68637a, 0x32241c, .22 * Math.PI));
  const flashlight = new THREE.SpotLight(0xffe4bd, 72, 27, Math.PI / 6, .65, 2);
  flashlight.castShadow = true;
  flashlight.shadow.mapSize.setScalar(RENDER_QUALITY.flashlightShadowSize);
  flashlight.shadow.camera.near = .1;
  flashlight.shadow.camera.far = 27;
  flashlight.shadow.bias = -.001;
  flashlight.shadow.normalBias = .04;
  flashlight.position.set(0, 0, 0);
  flashlight.target.position.set(0, 0, -10);
  camera.add(flashlight, flashlight.target);
  scene.add(camera);
  const colliders: Collider[] = [], lights: WorldLight[] = [];
  const existingRoots=new Set(scene.children);
  const environment = createEnvironmentView(scene, renderer, colliders, lights);
  environment.addContactShadows();
  const staticRoots=scene.children.filter(root=>!existingRoots.has(root));
  const dynamicMeshes=new Set<THREE.Object3D>();
  for(const entry of lights)if(entry.flame)dynamicMeshes.add(entry.flame.mesh);
  const batching=batchStaticWorld(scene,staticRoots,dynamicMeshes);
  const torchShadow=createTorchShadowCache(flashlight);
  const mission = createMissionView(scene);
  const dust = createDustField(scene);
  const stableLighting = createStableLighting(renderer,scene,lights);
  function invalidateShadows(){torchShadow.invalidate();}
  renderer.domElement.addEventListener('webglcontextrestored',()=>{
    invalidateShadows();stableLighting.invalidate();
  });
  const diagnostics = createRenderDiagnostics(renderer,lights,batching,scene,camera,invalidateShadows,flashlight,stableLighting.stats);
  const lightVisibility = createLightVisibility(camera);
  const collision = new CollisionWorld(colliders);
  const navigation = new NavigationGrid((x,z,radius) => collision.canMove(x,z,radius));
  const session = new GameSession(PAGES.length), enemy = new Enemy();
  const world = {
    clearLine: collision.clearLine.bind(collision),
    moveBody: collision.moveBody.bind(collision),
    findPath: navigation.findPath.bind(navigation),
  };
  const zone = element('zone-indicator'), torch = element('flashlight-btn'), interactButton = element('interact-btn');
  const startButton = button('start-btn');
  const screen = element('start-screen'), objective = element('objective');
  let nearby: Interaction | null = null, lastZone = '';
  const director = new HorrorDirector({ ready, tick, render });
  const input = bindInput({
    joystick: element('joystick'), stick: element('stick'), canvas: renderer.domElement,
    torch, run: element('run-btn'), interact: interactButton, start: startButton,
  }, {
    isPlaying: () => session.isPlaying, toggleTorch, interact, start: startGame,
    look: (yaw, pitch) => camera.rotation.set(pitch, yaw, 0, 'YXZ'),
  });
  function ready() {
    startButton.disabled=true;
    void warmupRenderer(renderer,scene,camera,lights,spawn,stableLighting,()=>{
      torchShadow.update();
      renderer.render(scene,camera);
    },message=>{startButton.textContent=message;}).then(stats=>{
      diagnostics.setWarmupStats(stats);
      torchShadow.invalidate();
      session.ready();startButton.disabled=false;startButton.textContent='ENTRER';
    }).catch((error:unknown)=>{
      console.error('THREE WebGL startup warmup failed',error);
      startButton.textContent='ERREUR DE RENDU';
      element('intro').textContent='Préparation graphique impossible. Recharge la page et exporte le diagnostic DEBUG.';
    });
  }
  function render() {
    diagnostics.stage('dust');
    dust.update(session.elapsed,camera,flashlight,renderer.getPixelRatio());
    diagnostics.stage('staticLightingPreparation');
    stableLighting.ensurePrepared();
    stableLighting.update();
    diagnostics.stage('torchShadowPreparation');
    torchShadow.update();
    diagnostics.beforeRender();
    try { renderer.render(scene, camera); }
    finally { diagnostics.afterRender(); }
    diagnostics.update(performance.now());
  }
  function resize() {
    camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
    renderer.setSize(innerWidth, innerHeight); renderer.setPixelRatio(nativePixelRatio(window.devicePixelRatio));
  }
  function updateZone() {
    const name = zoneAt(camera.position.x, camera.position.z);
    if (name !== lastZone) { lastZone = name; zone.textContent = name; }
  }
  function updateObjective() {
    const next = nextPage(session);
    objective.textContent = next ? `${session.collected}/${PAGES.length} pages · ${next.hint}` : '3/3 pages · Retourne à la sortie du hall';
  }
  function updateInteraction() {
    nearby = nearestInteraction(camera.position, session, (a,b) => collision.clearLine(a,b,true));
    interactButton.classList.toggle('ready', !!nearby);
    interactButton.textContent = nearby?.kind === 'exit' ? 'SORTIE' : 'FOUILLER';
  }
  function toggleTorch() {
    if (!session.toggleTorch()) return;
    torch.classList.toggle('off', !session.flashlightOn); director.play('click', .25);
  }
  function interact() {
    const target = nearby, result = interactWith(session, target);
    if (result === 'locked') director.message('La serrure résiste. Il manque des pages.');
    if (result === 'escaped') finish(true);
    if (result !== 'collected' || target?.kind !== 'page') return;
    const mesh = mission.pages.get(target.name);
    if (!mesh) throw new Error('Missing page view: ' + target.name);
    mesh.visible = false;
    director.play('paper', .55);
    director.message(session.canEscape ? 'La recette est complète. RETOURNE AU HALL.' : 'Page ' + session.collected + ' / 3. Quelque chose a entendu…');
    enemy.hearPage(camera.position); nearby = null; updateObjective(); updateInteraction();
  }
  function startGame() {
    if (!session.start()) return;
    input.clear(); input.resetLook();
    for (const mesh of mission.pages.values()) mesh.visible = true;
    camera.position.set(spawn.x, playerHeight, spawn.z);
    torch.classList.remove('off');
    enemy.reset(); mission.enemy.root.position.set(enemy.position.x,0,enemy.position.z); mission.enemy.root.visible = false;
    for (const l of lights) l.fault?.reset();
    nearby = null; updateObjective(); updateZone(); updateLighting(0); screen.style.display = 'none'; director.begin();
  }
  function finish(won: boolean) {
    if (!session.finish(won)) return;
    input.clear(); interactButton.classList.remove('ready'); director.end(won);
    element('subtitle').textContent = won ? 'TU AS SURVÉCU' : 'IL T’A TROUVÉ';
    element('intro').textContent = won ? `Tu as quitté la maison avec les trois pages. Temps : ${Math.floor(session.elapsed/60)} min ${Math.floor(session.elapsed%60)} s.` : `Tu n'aurais jamais dû entrer. Pages retrouvées : ${session.collected}/3.`;
    startButton.textContent = 'RECOMMENCER'; screen.style.display = 'flex';
  }
  function updateMovement(delta: number) {
    const { forward, sideways, magnitude, wantsRun } = input.movement(), yaw = input.yaw;
    const speed = session.movementSpeed(wantsRun,magnitude) * delta, {x,z} = camera.position;
    collision.moveBody(camera.position,(-Math.sin(yaw)*forward+Math.cos(yaw)*sideways)*speed,(-Math.cos(yaw)*forward-Math.sin(yaw)*sideways)*speed);
    const footstep = session.completeMovement(delta,Math.hypot(camera.position.x-x,camera.position.z-z));
    if (footstep !== null) director.play('step',footstep);
    flashlight.intensity = session.torchIntensity(); camera.position.y = playerHeight; updateZone();
  }
  function updateEnemy(delta: number) {
    const result = enemy.update(delta,{position:camera.position,elapsed:session.elapsed,flashlightOn:session.flashlightOn,moving:session.moving,running:session.running,collected:session.collected},world);
    const view = mission.enemy;
    view.root.visible = result.visible;
    view.root.position.set(enemy.position.x,0,enemy.position.z);
    if (result.animated) {
      view.root.rotation.y = enemy.yaw;
      for (let i=0;i<2;i++) {
        view.legs[i].rotation.x = Math.sin(enemy.phase+i*Math.PI)*.46;
        view.arms[i].rotation.x = -Math.sin(enemy.phase+i*Math.PI)*.33;
      }
      view.body.position.y = Math.abs(Math.sin(enemy.phase))*.025;
    }
    session.setThreat(result.threat); if (result.caught) finish(false);
  }
  function updateLighting(delta: number) {
    const p = camera.position;
    diagnostics.stage('portalVisibility');
    lightVisibility.update();
    diagnostics.stage('lightSelectionAndFaults');
    let loudest = { volume: 0, pan: 0 };
    for (const l of lights) {
      l.light.visible = lightVisibility.contributes(l.light);
      const fault = l.fault?.advance(delta);
      // Preserve normal exposure and independent electrical faults.
      l.light.intensity = l.base * .78 * (fault?.intensity ?? 1);
      if (fault?.crackle) {
        const source = l.light.position;
        const sound = electricalSound(p, source, input.yaw, collision.clearLine(p, source, true));
        if (sound.volume > loudest.volume) loudest = sound;
      }
    }
    diagnostics.setVisibilityStats(lightVisibility.stats);
    diagnostics.stage('practicalLightsAndAudio');
    environment.updatePracticals(session.elapsed);
    if (loudest.volume > .01) director.play('electric', loudest.volume, loudest.pan);
  }
  function tick(delta: number): HudState | null {
    if (!session.isPlaying) return null;
    diagnostics.beginFrame();
    diagnostics.stage('movement');
    session.advanceTime(delta); updateMovement(delta);
    diagnostics.stage('enemy');
    updateEnemy(delta);
    if (!session.isPlaying) return null;
    diagnostics.stage('interaction');
    updateInteraction(); updateLighting(delta);
    diagnostics.stage('hudPreparation');
    const target = nextPage(session) ?? EXIT;
    const direction = Math.atan2(-(target.x-camera.position.x),-(target.z-camera.position.z))-input.yaw;
    diagnostics.stage('phaserHudAndAudio');
    return { elapsed:session.elapsed,threat:session.threat,stamina:session.stamina,battery:session.battery,nearby:!!nearby,direction };
  }
  window.addEventListener('resize',resize);
  new Phaser.Game({type:Phaser.WEBGL,parent:'phaser-hud',transparent:true,width:innerWidth,height:innerHeight,scale:{mode:Phaser.Scale.RESIZE},input:{keyboard:false,mouse:false,touch:false},audio:{disableWebAudio:false},scene:director,render:{antialias:true},fps:{target:60,limit:0}});
}
