import * as THREE from 'three';
import { artRandom, finishForRoom, type WallPattern } from '../domain/room-art.ts';
import { canvasContext } from './canvas-context.ts';
import { RENDER_QUALITY } from './render-quality.ts';

function canvas(size:number) {
  const c=document.createElement('canvas');c.width=c.height=size;return c;
}
export function surfaceTexture(c:HTMLCanvasElement,anisotropy:number,color:boolean) {
  const t=new THREE.CanvasTexture(c);
  t.wrapS=t.wrapT=THREE.RepeatWrapping;
  t.minFilter=THREE.LinearMipmapLinearFilter;t.magFilter=THREE.LinearFilter;
  t.generateMipmaps=true;t.anisotropy=anisotropy;
  t.colorSpace=color?THREE.SRGBColorSpace:THREE.NoColorSpace;
  return t;
}

/** Seam-wrapped central differences from the painted height field. */
export function normalFromCanvas(source:HTMLCanvasElement,anisotropy:number,strength:number) {
  const size=source.width;
  const data=canvasContext(source).getImageData(0,0,size,size).data;
  const output=canvas(size),ctx=canvasContext(output),image=ctx.createImageData(size,size);
  const sample=(x:number,y:number)=>data[4*((y+size)%size*size+(x+size)%size)]/255;
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const dx=(sample(x-1,y)-sample(x+1,y))*strength;
    const dy=(sample(x,y+1)-sample(x,y-1))*strength;
    const len=Math.hypot(dx,dy,1),i=4*(y*size+x);
    image.data[i]=(dx/len*.5+.5)*255;
    image.data[i+1]=(dy/len*.5+.5)*255;
    image.data[i+2]=(1/len*.5+.5)*255;image.data[i+3]=255;
  }
  ctx.putImageData(image,0,0);
  return surfaceTexture(output,anisotropy,false);
}

function paintPattern(pattern:WallPattern) {
  const c=canvas(RENDER_QUALITY.wallpaperSize),g=canvasContext(c);
  g.scale(c.width/512,c.height/512);
  g.fillStyle='#c3c3c3';g.fillRect(0,0,512,512);
  if(pattern==='tile'||pattern==='brick'){
    const width=pattern==='tile'?64:128,height=pattern==='tile'?64:48;
    g.fillStyle='#666666';g.fillRect(0,0,512,512);
    for(let row=-1;row<=Math.ceil(512/height);row++)for(let col=-1;col<=512/width;col++){
      const x=col*width+(pattern==='brick'&&row%2!==0?width/2:0),y=row*height;
      g.fillStyle='#b7b7b7';g.fillRect(x+2,y+2,width-4,height-4);
      g.fillStyle='#dddddd';g.fillRect(x+3,y+3,width-6,2);
      g.fillStyle='#999999';g.fillRect(x+3,y+height-4,width-6,2);
    }
  }else if(pattern==='stripe'||pattern==='damask'){
    for(let x=0;x<512;x+=64){
      g.fillStyle='#ababab';g.fillRect(x,0,5,512);
      g.fillStyle='#d3d3d3';g.fillRect(x+8,0,2,512);
    }
    if(pattern==='damask')for(let y=32;y<512;y+=64)for(let x=32;x<512;x+=64){
      g.save();g.translate(x,y);
      g.strokeStyle='#e4e4e4';g.lineWidth=2;
      for(let i=-2;i<=2;i++){
        g.beginPath();g.moveTo(0,22);g.bezierCurveTo(i*11,6,i*11,-12,0,-24);g.stroke();
      }
      g.beginPath();g.ellipse(0,0,17,27,0,0,Math.PI*2);g.stroke();g.restore();
    }
  }
  const random=artRandom(712+pattern.length*31);
  // Small imperfections are part of the texture, not transparent geometry.
  for(let i=0;i<2400;i++){
    const x=random()*512,y=random()*512;
    g.fillStyle=i%3?'rgba(25,25,25,.09)':'rgba(245,245,245,.11)';
    g.fillRect(x,y,1+random()*3,1+random()*4);
  }
  for(let i=0;i<24;i++){
    const x=random()*512,y=random()*512;
    g.fillStyle='rgba(35,35,35,.055)';g.beginPath();
    g.ellipse(x,y,8+random()*18,5+random()*13,random()*Math.PI,0,Math.PI*2);g.fill();
  }
  return c;
}

export function createWallMaterials(anisotropy:number) {
  const textures=new Map<WallPattern,{map:THREE.Texture;normalMap:THREE.Texture}>();
  const materials=new Map<number,THREE.MeshStandardMaterial>();
  const neutral=new THREE.MeshStandardMaterial({color:0x51483d,roughness:.98});
  return (id:number|undefined)=>{
    if(id===undefined)return neutral;
    const existing=materials.get(id);if(existing)return existing;
    const finish=finishForRoom(id);
    let pair=textures.get(finish.pattern);
    if(!pair){
      const source=paintPattern(finish.pattern);
      pair={map:surfaceTexture(source,anisotropy,true),normalMap:normalFromCanvas(source,anisotropy,2.5)};
      textures.set(finish.pattern,pair);
    }
    const material=new THREE.MeshStandardMaterial({...pair,color:finish.color,roughness:finish.roughness,
      normalScale:new THREE.Vector2(.65,.65),metalness:0});
    materials.set(id,material);return material;
  };
}
