import * as THREE from 'three';
import { rooms, roomBounds } from '../domain/room-layout.ts';
import { artRandom } from '../domain/room-art.ts';

/** A single GPU point cloud. Motion and flashlight response are shader-driven. */
export function createDustField(scene:THREE.Scene) {
  const positions:number[]=[],phases:number[]=[];
  for(const room of rooms){
    const bounds=roomBounds(room),random=artRandom(8923+room.id*83);
    for(let i=0;i<180;i++){
      positions.push(bounds.minX+.3+random()*(bounds.maxX-bounds.minX-.6),
        .25+random()*5.1,bounds.minZ+.3+random()*(bounds.maxZ-bounds.minZ-.6));
      phases.push(random()*Math.PI*2);
    }
  }
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geometry.setAttribute('phase',new THREE.Float32BufferAttribute(phases,1));
  geometry.computeBoundingSphere();
  if(geometry.boundingSphere)geometry.boundingSphere.radius+=1;
  const material=new THREE.ShaderMaterial({
    transparent:true,depthWrite:false,depthTest:true,
    uniforms:{time:{value:0},torchPosition:{value:new THREE.Vector3()},torchDirection:{value:new THREE.Vector3()},
      torchPower:{value:0},pixelRatio:{value:1}},
    vertexShader:`
      uniform float time,torchPower,pixelRatio;
      uniform vec3 torchPosition,torchDirection;
      attribute float phase;
      varying float alpha;
      void main(){
        vec3 p=position+vec3(.17*sin(time*.31+phase),.12*sin(time*.23+phase*2.),.15*cos(time*.27+phase));
        vec3 ray=p-torchPosition;
        float distanceToTorch=length(ray);
        float cone=smoothstep(.865,.97,dot(ray/max(distanceToTorch,.001),torchDirection));
        float nearFade=smoothstep(.35,1.2,distanceToTorch);
        float falloff=1.-smoothstep(3.,13.,distanceToTorch);
        alpha=(.022+cone*falloff*torchPower*.48)*nearFade;
        vec4 view=modelViewMatrix*vec4(p,1.);
        gl_Position=projectionMatrix*view;
        gl_PointSize=clamp(7.0/max(1.,-view.z),.7,2.5)*pixelRatio;
      }`,
    fragmentShader:`
      varying float alpha;
      void main(){
        float d=length(gl_PointCoord-vec2(.5))*2.;
        float coverage=1.-smoothstep(.15,1.,d);
        gl_FragColor=vec4(.86,.76,.61,coverage*alpha);
      }`,
  });
  scene.add(new THREE.Points(geometry,material));
  return {
    update(time:number,camera:THREE.PerspectiveCamera,torch:THREE.SpotLight,pixelRatio:number){
      material.uniforms.time.value=time;
      camera.getWorldPosition(material.uniforms.torchPosition.value);
      camera.getWorldDirection(material.uniforms.torchDirection.value);
      material.uniforms.torchPower.value=Math.min(1,Math.max(0,torch.intensity/72));
      material.uniforms.pixelRatio.value=pixelRatio;
    },
  };
}
