import Phaser from 'phaser';
import { clamp } from '../math.ts';
import { soundData, type SoundKind } from '../audio.ts';

export interface HudState {
  elapsed: number;
  threat: number;
  stamina: number;
  battery: number;
  nearby: boolean;
  direction: number;
}
export interface HudHooks {
  ready(): void;
  tick(delta: number): HudState | null;
  render(): void;
}

export class HorrorDirector extends Phaser.Scene{
 private g!: Phaser.GameObjects.Graphics;
 private notice!: Phaser.GameObjects.Text;
 private caption!: Phaser.GameObjects.Text;
 private vignette!: Phaser.GameObjects.Graphics;
 private heartAt=0;
 private ambientAt=9;
 private ambient: ReturnType<Phaser.Scene['sound']['add']> | null = null;
 private readonly hooks: HudHooks;
 constructor(hooks: HudHooks){super('horror');this.hooks=hooks;}
 preload(){for(const key of ['ambience','step','heart','clang','paper','click','sting','electric'] as const)this.load.audio(key,soundData(key));}
 create(){this.g=this.add.graphics();this.notice=this.add.text(0,0,'',{fontFamily:'Georgia',fontSize:'17px',color:'#f2d5b2',backgroundColor:'#100c0bd9',padding:{x:12,y:8},align:'center',wordWrap:{width:280}}).setOrigin(.5).setAlpha(0);this.caption=this.add.text(0,0,'',{fontFamily:'monospace',fontSize:'11px',color:'#e4c9ab',align:'center'}).setOrigin(.5);this.vignette=this.add.graphics();this.vignette.setDepth(-1);
  this.scale.on('resize',()=>this.layout());this.layout();this.hooks.ready();this.heartAt=0;this.ambient=null;
 }
 layout(){const w=this.scale.width,h=this.scale.height;this.notice.setPosition(w/2,h*.27);this.notice.setWordWrapWidth(Math.max(140,Math.min(420,w-56)));this.caption.setPosition(w/2,h*.76);this.vignette.clear();for(let i=0;i<11;i++){this.vignette.lineStyle(Math.max(w,h)*.014,0x090507,.055);this.vignette.strokeRect(i*9,i*9,w-i*18,h-i*18);}}
 play(k: SoundKind,volume=.3,pan=0){if(this.cache.audio.exists(k))this.sound.play(k,{volume,pan});}
 message(text: string){this.tweens.killTweensOf(this.notice);this.notice.setText(text).setAlpha(1);this.tweens.add({targets:this.notice,alpha:0,delay:3200,duration:650});}
 begin(){if(this.ambient){this.ambient.stop();this.ambient.destroy();this.ambient=null;}if(this.cache.audio.exists('ambience')){this.ambient=this.sound.add('ambience',{loop:true,volume:.38});this.ambient.play();}this.heartAt=0;this.ambientAt=9;this.message('Trouve les pages. Évite le bruit.');}
 end(won: boolean){if(this.ambient){this.ambient.stop();this.ambient.destroy();this.ambient=null;}if(!won)this.play('sting',.65);this.g.clear();this.notice.setAlpha(0);this.caption.setText('');}
 drawHUD(state: HudState){const w=this.scale.width,h=this.scale.height,g=this.g;g.clear();const x=w/2,y=h/2;
  g.lineStyle(1,0xe6c9a7,.55);g.strokeCircle(x,y,state.nearby?5:2);if(state.threat>.05){g.lineStyle(16,0x7c211a,state.threat*.4);g.strokeRect(7,7,w-14,h-14);}
  const bw=Math.min(112,w*.22),by=h-24;g.fillStyle(0x100c0b,.85);g.fillRoundedRect(x-bw-7,by-12,bw*2+14,26,5);g.fillStyle(0x54483f,1);g.fillRect(x-bw,by+3,bw-5,4);g.fillRect(x+5,by+3,bw-5,4);g.fillStyle(0xc2ad85,1);g.fillRect(x-bw,by+3,(bw-5)*state.stamina/100,4);g.fillStyle(0xe2b270,1);g.fillRect(x+5,by+3,(bw-5)*state.battery/100,4);
  this.caption.setPosition(x,by-3).setText('SOUFFLE      TORCHE');
  const angle=Phaser.Math.Angle.Wrap(state.direction);const cx=x-clamp(angle/Math.PI,-1,1)*Math.min(w*.22,90),cy=80;g.lineStyle(1,0xa18a6b,.45);g.lineBetween(x-16,cy,x+16,cy);g.fillStyle(0xc5ad86,.8);g.fillTriangle(cx,cy-4,cx-3,cy+3,cx+3,cy+3);
 }
 update(_time: number,ms: number){
 const state=this.hooks.tick(Math.min(ms/1000,.05));
 if(!state)return;
 if(state.elapsed>this.heartAt&&state.threat>.1){this.play('heart',.15+state.threat*.55);this.heartAt=state.elapsed+1.55-state.threat*.9;}
 if(state.elapsed>this.ambientAt){this.play('clang',.12+Math.random()*.15);this.ambientAt=state.elapsed+12+Math.random()*15;}
 this.drawHUD(state);this.hooks.render();
 }
}
