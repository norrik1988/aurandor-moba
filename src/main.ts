import Phaser from 'phaser';
import { INTI } from './characters';
import './style.css';

type Side = 'blue'|'red';
type Kind = 'hero'|'minion'|'tower'|'core';
type Point = { x:number; y:number };
type Unit = Point & { id:number; side:Side; kind:Kind; hp:number; max:number; atk:number; range:number; speed:number; next:number; deadAt:number; stun:number; dest?:Point };
type Bolt = Point & { vx:number; vy:number; life:number; dmg:number; side:Side; color:number; source:Unit; target?:Unit; radius:number };
type Fx = Point & { life:number; max:number; radius:number; color:number };
const W=1440,H=750;
const A={x:169,y:584}, B={x:1279,y:148};
const V={x:B.x-A.x,y:B.y-A.y};
const len=Math.hypot(V.x,V.y), along={x:V.x/len,y:V.y/len}, normal={x:-along.y,y:along.x};
const at=(t:number,o=0):Point=>({x:A.x+V.x*t+normal.x*o,y:A.y+V.y*t+normal.y*o});
const distance=(a:Point,b:Point)=>Math.hypot(a.x-b.x,a.y-b.y);
const clamp=(v:number,a:number,b:number)=>Math.max(a,Math.min(b,v));
const col=(s:Side)=>s==='blue'?0x71d9c3:0xf28b7e;
const el=<T extends HTMLElement=HTMLElement>(id:string)=>document.getElementById(id) as T;
const assetKeys=['althea-bridge','inti','rival','blue-minion','red-minion','blue-tower','red-tower'] as const;
class Arena extends Phaser.Scene {
 private sprites=new Map<number,Phaser.GameObjects.Image>();
 private cameraLocked=true;
 private zoom=1.30;
 private panKeys!:Phaser.Types.Input.Keyboard.CursorKeys;
 private lastHud=0;
 private mapBackground?:HTMLImageElement;
 private art!:Phaser.GameObjects.Graphics;
 private effects!:Phaser.GameObjects.Graphics;
 private marker!:Phaser.GameObjects.Graphics;
 private labels = new Map<number,Phaser.GameObjects.Text>();
 private units:Unit[]=[];
 private bolts:Bolt[]=[];
 private fx:Fx[]=[];
 private floating:{t:Phaser.GameObjects.Text,life:number}[]=[];
 private player!:Unit; private rival!:Unit;
 private target?:Unit; private cursor:Point={x:720,y:370};
 private id=0; private now=0; private spawnAt=8;
 private mana=INTI.mana as number; private level=1; private xp=0; private gold=350; private items=0;
 private score={blue:0,red:0}; private cd=[0,0,0,0]; private shieldUntil=0;
 private paused=false; private ended=false; private messageUntil=0;
 private clicked?:Point; private clickTime=0;
 constructor(){super('arena')}
 preload(){for(const key of assetKeys)this.load.image(key,'/art/'+key+'.webp')}
 create(){
  this.add.image(0,0,'althea-bridge').setOrigin(0).setDisplaySize(W,H).setDepth(0);
  this.marker=this.add.graphics().setDepth(2);this.art=this.add.graphics().setDepth(1000);this.effects=this.add.graphics().setDepth(1100);
  this.mapBackground=new Image();this.mapBackground.src='/art/althea-bridge.webp';
  const camera=this.cameras.main;camera.setBounds(0,0,W,H).setZoom(this.zoom);
  this.panKeys=this.input.keyboard!.createCursorKeys();
  this.player=this.spawnUnit('blue','hero',at(.12,35));this.rival=this.spawnUnit('red','hero',at(.86,-25));
  for(const side of ['blue','red'] as Side[]){
   const left=side==='blue';
   this.spawnUnit(side,'core',at(left?0:1));
   this.spawnUnit(side,'tower',at(left?.22:.78));
   this.spawnUnit(side,'tower',at(left?.39:.61));
  }
  this.wave(true);camera.centerOn(this.player.x,this.player.y);this.renderUnits();
  this.input.mouse?.disableContextMenu();
  this.input.on('pointermove',(p:Phaser.Input.Pointer)=>{this.cursor=this.cameras.main.getWorldPoint(p.x,p.y)});
  this.input.on('pointerdown',(p:Phaser.Input.Pointer)=>{
   if(this.paused||this.ended||this.player.hp<=0)return;
   if(p.rightButtonDown()){this.cursor=this.cameras.main.getWorldPoint(p.x,p.y);const hitDistance=(u:Unit)=>distance({x:u.x,y:u.y-(u.kind==='tower'||u.kind==='core'?56:u.kind==='hero'?40:23)},this.cursor);const hit=this.units.filter(u=>u.side==='red'&&u.hp>0).sort((a,b)=>hitDistance(a)-hitDistance(b))[0];
    const hitRadius=hit?.kind==='tower'||hit?.kind==='core'?66:34;
    this.target=hit&&hitDistance(hit)<hitRadius?hit:undefined;
    this.player.dest=this.bound(this.cursor);this.clicked=this.player.dest;this.clickTime=this.now;
   }
  });
  this.input.keyboard?.on('keydown',(e:KeyboardEvent)=>{
   if(e.repeat)return;let key=e.key.toUpperCase();
   if(key==='ESCAPE'){this.showHelp();return;}
   if(key==='Y'){this.setCameraLock(!this.cameraLocked);return;}
   if(key===' '){e.preventDefault();this.setCameraLock(true);this.cameras.main.centerOn(this.player.x,this.player.y);return;}
   if(key==='S'){this.player.dest=undefined;this.target=undefined;return;}
   const index=INTI.skills.findIndex(s=>s.key===key);if(index>=0){e.preventDefault();const p=this.input.activePointer;if(p.x>=0&&p.x<=W&&p.y>=0&&p.y<=H)this.cursor=this.cameras.main.getWorldPoint(p.x,p.y);this.cast(index);}
  });
  el('skills').innerHTML=INTI.skills.map((s,i)=>'<button class="skill" id="skill'+i+'" title="'+s.name+' — '+s.desc+'" style="--glow:'+s.color+'"><kbd>'+s.key+'</kbd><strong>'+s.icon+'</strong><small>'+s.mana+'</small><span class="cd" id="cd'+i+'" hidden></span></button>').join('');
  INTI.skills.forEach((_,i)=>el('skill'+i).onclick=()=>this.cast(i));
  this.input.on('wheel',(_p:Phaser.Input.Pointer,_go:unknown[],_dx:number,dy:number)=>{this.zoom=clamp(this.zoom+(dy<0?.12:-.12),1,1.65);camera.setZoom(this.zoom);});
  el('camera-lock').onclick=()=>this.setCameraLock(!this.cameraLocked);
  el<HTMLCanvasElement>('minimap').addEventListener('pointerdown',e=>{const box=el('minimap').getBoundingClientRect();this.setCameraLock(false);camera.centerOn((e.clientX-box.left)/box.width*W,(e.clientY-box.top)/box.height*H);});
  el('shop').onclick=()=>this.buy();
  el('help').onclick=()=>this.showHelp();
  this.renderHud();this.notify('Clic destro per muoverti · Rotella: zoom · Y: telecamera libera');
  // Useful self-contained smoke-test hook; no network or external state.
  Object.assign(window,{aurandor:{snapshot:()=>({time:this.now,player:{hp:this.player.hp,mana:this.mana,x:this.player.x,y:this.player.y},units:this.units.filter(u=>u.hp>0).map(u=>({side:u.side,kind:u.kind,hp:u.hp})),cooldowns:this.cd.slice(),score:{...this.score},camera:{zoom:this.zoom,locked:this.cameraLocked,scrollX:camera.scrollX,scrollY:camera.scrollY}})}});
 }
 private setCameraLock(locked:boolean){this.cameraLocked=locked;el('camera-lock').textContent=locked?'◎ Segui Inti':'⊕ Telecamera libera';}
 private bound(p:Point){
  const t=clamp(((p.x-A.x)*along.x+(p.y-A.y)*along.y)/len,-.025,1.025);
  const maxOff=102-24*t;
  const off=clamp((p.x-A.x)*normal.x+(p.y-A.y)*normal.y,-maxOff,maxOff);
  return at(t,off);
 }
 private spawnUnit(side:Side,kind:Kind,p:Point):Unit {
  const values=kind==='hero'?(side==='blue'?[INTI.hp,INTI.attack,160,INTI.speed]:[690,45,158,174]):kind==='minion'?[175,17,50,82]:kind==='tower'?[950,70,185,0]:[1600,48,150,0];
  const u={...p,id:this.id++,side,kind,hp:values[0],max:values[0],atk:values[1],range:values[2],speed:values[3],next:0,deadAt:0,stun:0};
  this.units.push(u);return u;
 }
 private wave(initial=false){
  for(const side of ['blue','red'] as Side[])for(let i=0;i<4;i++){
   const t=side==='blue'?(initial?.29-i*.033:.045-i*.009):(initial?.71+i*.033:.955+i*.009);
   this.spawnUnit(side,'minion',at(t,(i%2===0?-1:1)*(17+Math.floor(i/2)*15)));
  }
 }
 private move(u:Unit,p:Point,dt:number,stop=0){
  const d=distance(u,p); if(d<=stop+1)return;const s=Math.min(u.speed*dt,d-stop);const q=this.bound({x:u.x+(p.x-u.x)/d*s,y:u.y+(p.y-u.y)/d*s});u.x=q.x;u.y=q.y;
 }
 private nearest(u:Unit,r:number,filter?:(v:Unit)=>boolean){
  let best:Unit|undefined;let d=r;
  for(const v of this.units){if(v.side===u.side||v.hp<=0||(filter&&!filter(v)))continue;let q=distance(u,v);if(q<d){best=v;d=q}}return best;
 }
 private shoot(u:Unit,v:Unit){
  if(u.next>this.now||u.hp<=0)return;
  u.next=this.now+(u.kind==='tower'?1.1:u.kind==='minion'?1.05:u.kind==='core'?1.2:.67);
  const a=Math.atan2(v.y-u.y,v.x-u.x);
  this.bolts.push({x:u.x,y:u.y-13,vx:Math.cos(a)*490,vy:Math.sin(a)*490,life:1.9,dmg:u.atk,side:u.side,color:col(u.side),source:u,target:v,radius:5});
 }
 private hurt(v:Unit,dmg:number,source:Unit){
  if(v.hp<=0||this.ended)return;
  if(v.kind==='core'&&this.units.some(t=>t.side===v.side&&t.kind==='tower'&&t.hp>0)){
   if(source===this.player)this.notify('Il cuore è protetto: distruggi entrambe le torri.');return;
  }
  if(v===this.player&&this.shieldUntil>this.now)dmg*=.35;
  v.hp=Math.max(0,v.hp-dmg);
  this.fx.push({x:v.x,y:v.y-8,max:.24,life:.24,radius:20,color:col(source.side)});
  if(source===this.player||v===this.player){const t=this.add.text(v.x,v.y-54,String(Math.round(dmg)),{fontSize:'16px',fontStyle:'bold',color:source===this.player?'#f7d8aa':'#ffb19c',stroke:'#182121',strokeThickness:3}).setOrigin(.5).setDepth(1300);this.floating.push({t,life:.7})}
  if(v.hp>0)return;
  v.deadAt=this.now;v.dest=undefined;
  if(v.kind==='hero'){this.score[source.side]++;if(v===this.player){this.target=undefined;this.notify('Inti è caduto. Rinascita tra 5 secondi.');}else this.notify('Campione nemico sconfitto!')}
  if(source.side==='blue'&&distance(this.player,v)<390){this.xp+=v.kind==='hero'?100:v.kind==='tower'?85:25;this.gold+=source===this.player?(v.kind==='hero'?160:v.kind==='tower'?130:32):10;
   while(this.xp>=100){this.xp-=100;this.level++;this.player.max+=65;this.player.hp=Math.min(this.player.max,this.player.hp+65);this.player.atk+=5;this.notify('Inti è salito al livello '+this.level+'!')}
  }
  if(v.kind==='tower')this.notify(v.side==='red'?'Torre nemica distrutta!':'Torre alleata distrutta.');
  if(v.kind==='core')this.finish(v.side==='red');
  if(this.target===v)this.target=undefined;
 }
 private buy(){
  if(this.paused||this.ended||this.player.hp<=0)return;
  if(distance(this.player,A)>155){this.notify('Torna vicino al cuore alleato per acquistare.');return}
  if(this.gold<150||this.items>=3)return;
  this.gold-=150;this.items++;this.player.atk+=12;this.notify('Amuleto astrale acquistato: +12 danni.');
 }
 private cast(i:number){
  const p=this.player,s=INTI.skills[i];if(this.paused||this.ended||p.hp<=0||!s)return;
  if(this.cd[i]>this.now){this.notify('Abilità in ricarica.');return}
  if(this.mana<s.mana){this.notify('Mana insufficiente.');return}
  this.mana-=s.mana;this.cd[i]=this.now+s.cooldown;
  const a=Math.atan2(this.cursor.y-p.y,this.cursor.x-p.x);
  if(i===0){this.bolts.push({x:p.x,y:p.y,vx:Math.cos(a)*540,vy:Math.sin(a)*540,life:.78,dmg:112+this.level*5,side:'blue',color:0xc9a3ff,source:p,radius:13});}
  else if(i===2){const d=Math.min(170,distance(p,this.cursor));Object.assign(p,this.bound({x:p.x+Math.cos(a)*d,y:p.y+Math.sin(a)*d}));p.dest=undefined;this.shieldUntil=this.now+2.5;this.fx.push({x:p.x,y:p.y,life:.65,max:.65,radius:58,color:0x82e0eb});}
  else {const range=i===1?320:420,r=i===1?88:145,d=Math.min(range,distance(p,this.cursor));const q={x:p.x+Math.cos(a)*d,y:p.y+Math.sin(a)*d};
   this.fx.push({...q,life:.85,max:.85,radius:r,color:i===1?0xb89af4:0xf4a4dc});
   for(const v of this.units)if(v.side==='red'&&v.hp>0&&distance(v,q)<r){this.hurt(v,i===1?145:290,p);if(i===3)v.stun=this.now+1.6;}
  }
 }
 private notify(text:string){el('notice').textContent=text;el('notice').classList.add('show');this.messageUntil=this.now+3.1;}
 private showHelp(){
  if(this.ended)return;if(this.paused){this.paused=false;el('overlay').hidden=true;return}
  this.paused=true;el('modal-title').textContent='Comandi di battaglia';
  el('modal-body').textContent='Tasto destro sul terreno: movimento. Sul nemico: attacco automatico.\nQ: proiettile • W: sigillo ad area • E: scatto e scudo • R: eclissi ad area.\nLe abilità seguono il cursore. S: fermati. Rotella: zoom. Y: telecamera libera, frecce per spostarla; Spazio: segui Inti.\nElimina le due torri e il cuore nemico; combatti con i minion.\nCompra amuleti vicino al tuo cuore. Esc: pausa / riprendi.';
  el('modal-action').textContent='Riprendi';el('modal-action').onclick=()=>this.showHelp();el('overlay').hidden=false;
 }
 private finish(win:boolean){this.ended=true;el('modal-title').textContent=win?'Vittoria — Il cuore resiste':'Sconfitta — Il santuario è caduto';el('modal-body').textContent=win?'L’esercito di Inti ha spezzato le difese dell’Eclissi.':'Riprova avanzando insieme ai minion e proteggendo le tue torri.';el('modal-action').textContent='Nuova partita';el('modal-action').onclick=()=>location.reload();el('overlay').hidden=false;}
 update(_time:number,delta:number){
  if(this.paused||this.ended)return;const dt=Math.min(delta/1000,.05);this.now+=dt;
  if(this.now>=this.spawnAt){this.wave();this.spawnAt=this.now+10;}
  if(this.messageUntil<this.now)el('notice').classList.remove('show');
  const p=this.player;
  for(const u of this.units){
   if(u.hp<=0){
    if(u.kind==='hero'&&this.now-u.deadAt>=5){Object.assign(u,at(u.side==='blue'?.07:.93));u.hp=u.max;u.next=0;u.stun=0;if(u===p)this.mana=INTI.mana}
    continue;
   }
   if(u.stun>this.now)continue;
   if(u===p){
    this.mana=Math.min(INTI.mana,this.mana+12*dt);
    if(distance(p,A)<140){p.hp=Math.min(p.max,p.hp+85*dt);this.mana=Math.min(INTI.mana,this.mana+55*dt)}
    if(this.target?.hp){const t=this.target;this.move(p,t,dt,p.range-12);if(distance(p,t)<=p.range)this.shoot(p,t);}
    else if(p.dest){this.move(p,p.dest,dt);if(distance(p,p.dest)<3)p.dest=undefined;}
    continue;
   }
   if(u.kind==='tower'||u.kind==='core'){const v=this.nearest(u,u.range,v=>v.kind==='minion')??this.nearest(u,u.range);if(v)this.shoot(u,v);continue;}
   if(u===this.rival){
    const threat=this.nearest(u,205,v=>v.kind==='minion')??this.nearest(u,205);
    if(u.hp<u.max*.3){this.move(u,B,dt,45);if(distance(u,B)<140)u.hp=Math.min(u.max,u.hp+85*dt);if(threat&&distance(u,threat)<u.range)this.shoot(u,threat);}
    else if(threat){this.move(u,threat,dt,u.range-12);if(distance(u,threat)<u.range)this.shoot(u,threat);}
    else this.move(u,at(.59,-34),dt,5);continue;
   }
   const v=this.nearest(u,112);
   if(v){this.move(u,v,dt,u.range-5);if(distance(u,v)<=u.range)this.shoot(u,v)}
   else {const dest=u.side==='blue'?B:A;this.move(u,dest,dt,35);}
  }
  for(const b of this.bolts){
   if(b.target){if(b.target.hp<=0){b.life=0;continue}const a=Math.atan2(b.target.y-7-b.y,b.target.x-b.x);b.vx=Math.cos(a)*500;b.vy=Math.sin(a)*500;}
   b.x+=b.vx*dt;b.y+=b.vy*dt;b.life-=dt;
   const v=b.target?distance(b,{x:b.target.x,y:b.target.y-7})<20?b.target:undefined:this.units.find(v=>v.side!==b.side&&v.hp>0&&distance(b,v)<b.radius+(v.kind==='tower'||v.kind==='core'?22:12));
   if(v){this.hurt(v,b.dmg,b.source);b.life=0;}
  }
  this.bolts=this.bolts.filter(b=>b.life>0);this.fx=this.fx.filter(f=>(f.life-=dt)>0);
  this.floating=this.floating.filter(f=>{f.life-=dt;f.t.y-=dt*35;f.t.setAlpha(f.life/.7);if(f.life<=0){f.t.destroy();return false}return true});
  this.units=this.units.filter(u=>u.kind!=='minion'||u.hp>0||this.now-u.deadAt<.5);
  const cam=this.cameras.main;
  if(this.cameraLocked){
   const mx=cam.midPoint.x,my=cam.midPoint.y;
   cam.centerOn(Phaser.Math.Linear(mx,p.x,Math.min(1,dt*9)),Phaser.Math.Linear(my,p.y,Math.min(1,dt*9)));
  }else{
   const speed=420*dt/this.zoom;
   cam.scrollX+=((this.panKeys.right.isDown?1:0)-(this.panKeys.left.isDown?1:0))*speed;
   cam.scrollY+=((this.panKeys.down.isDown?1:0)-(this.panKeys.up.isDown?1:0))*speed;
  }
  this.renderUnits();if(this.now-this.lastHud>.07){this.lastHud=this.now;this.renderHud();}
 }
 private renderUnits(){
  const g=this.art;g.clear();this.marker.clear();this.effects.clear();
  if(this.clicked&&this.now-this.clickTime<.8){const a=1-(this.now-this.clickTime)/.8;this.marker.lineStyle(2,0x99f4ce,a).strokeEllipse(this.clicked.x,this.clicked.y,27+15*(1-a),14+8*(1-a));}
  if(this.target?.hp)this.marker.lineStyle(2,0xffd0ad,.9).strokeEllipse(this.target.x,this.target.y,42,22);
  const living=this.units.filter(u=>u.hp>0).sort((a,b)=>a.y-b.y);
  for(const u of living){
   const {x,y}=u,c=col(u.side),isHero=u.kind==='hero',structure=u.kind==='tower'||u.kind==='core';
   const h=u.kind==='core'?145:u.kind==='tower'?119:isHero?86:49;
   const key=structure?u.side+'-tower':isHero?(u.side==='blue'?'inti':'rival'):u.side+'-minion';
   let sprite=this.sprites.get(u.id);
   if(!sprite){sprite=this.add.image(x,y,key).setOrigin(.5,.91);this.sprites.set(u.id,sprite);}
   const moved=distance(sprite,{x,y})>1.0,dx=x-sprite.x;
   if(!structure&&Math.abs(dx)>.25)sprite.setFlipX(u.side==='blue'?dx<0:dx>0);
   const bob=structure?0:Math.sin(this.now*(moved?13:3)+u.id)* (moved?1.7:.6);
   const scale=h/sprite.height;
   sprite.setPosition(x,y+bob).setScale(scale,scale*(moved?1+Math.sin(this.now*13+u.id)*.025:1)).setAngle(moved?Math.sin(this.now*12+u.id)*1.5:0).setDepth(100+y).setVisible(true);
   const sw=structure?(u.kind==='core'?105:85):isHero?47:28;
   this.marker.fillStyle(0x101715,.35).fillEllipse(x+2,y+3,sw,sw*.36);
   if(u===this.player){
    this.marker.lineStyle(3,0xe4c6ff,.95).strokeEllipse(x,y,49,22);
    this.marker.lineStyle(1,0x9a60ed,.7).strokeEllipse(x,y,56,28);
    if(this.shieldUntil>this.now)this.effects.lineStyle(3,0xa7fbff,.8).strokeEllipse(x,y-34,66,73);
   }
   if(structure&&u.kind==='core'){this.marker.lineStyle(3,c,.75).strokeEllipse(x,y,126,56);this.marker.lineStyle(1,c,.45).strokeEllipse(x,y,143,65);}
   const bw=u.kind==='core'?90:u.kind==='tower'?74:isHero?69:33, yy=y-h*.91-10;
   g.fillStyle(0x0c181f,.9).fillRoundedRect(x-bw/2-1,yy-1,bw+2,8,2);
   g.fillStyle(c).fillRect(x-bw/2,yy,bw*u.hp/u.max,5);
   if(isHero||u.kind==='tower'||u.kind==='core'){
    let label=this.labels.get(u.id);
    if(!label){label=this.add.text(x,yy-4,u===this.player?'INTI':u===this.rival?'SENTINELLA':u.kind==='core'?'CUORE':'TORRE',{fontFamily:'Segoe UI',fontSize:isHero?'13px':'10px',fontStyle:'bold',color:'#e4e9dc',stroke:'#102020',strokeThickness:3}).setOrigin(.5,1).setDepth(1200);this.labels.set(u.id,label)}
    label.setPosition(x,yy-4).setVisible(true);
   }
  }
  for(const [id,sprite] of this.sprites)if(!living.some(u=>u.id===id)){if(this.units.some(u=>u.id===id)){sprite.setVisible(false)}else{sprite.destroy();this.sprites.delete(id)}}
  for(const [id,label] of this.labels)if(!living.some(u=>u.id===id))label.setVisible(false);
  for(const b of this.bolts){this.effects.lineStyle(b.radius*1.85,b.color,.15).lineBetween(b.x,b.y-8,b.x-b.vx*.09,b.y-b.vy*.09-8);this.effects.lineStyle(b.radius*.8,b.color,.8).lineBetween(b.x,b.y-8,b.x-b.vx*.06,b.y-b.vy*.06-8);this.effects.fillStyle(b.color,.24).fillCircle(b.x,b.y-8,b.radius*2.7);this.effects.fillStyle(0xffffff,.95).fillCircle(b.x,b.y-8,b.radius*.52);}
  for(const f of this.fx){let a=f.life/f.max;this.effects.fillStyle(f.color,a*.19).fillEllipse(f.x,f.y,f.radius*2,f.radius*1.25);this.effects.lineStyle(2+3*a,f.color,a).strokeEllipse(f.x,f.y,f.radius*2,f.radius*1.25);this.effects.lineStyle(1,f.color,a*.65).strokeEllipse(f.x,f.y,f.radius*(1.3+(1-a)*.7),f.radius*(.75+(1-a)*.5));}
 }
 private renderHud(){
  const p=this.player,sec=Math.floor(this.now);
  el('timer').textContent=String(Math.floor(sec/60)).padStart(2,'0')+':'+String(sec%60).padStart(2,'0');
  el('blue-score').textContent=String(this.score.blue);el('red-score').textContent=String(this.score.red);
  el('level').textContent=String(this.level);el('gold').textContent=String(this.gold);el('damage').textContent=String(p.atk);el('xp').style.width=this.xp+'%';
  el('hp-fill').style.width=(p.hp/p.max*100)+'%';el('mp-fill').style.width=(this.mana/INTI.mana*100)+'%';
  el('hp-text').textContent=Math.ceil(p.hp)+' / '+p.max;el('mp-text').textContent=Math.floor(this.mana)+' / '+INTI.mana;
  if(p.hp<=0)el('hp-text').textContent='Rinascita: '+Math.max(1,Math.ceil(5-(this.now-p.deadAt)))+' s';
  for(let i=0;i<4;i++){const e=el('cd'+i);if(!e)continue;const d=Math.max(0,this.cd[i]-this.now);e.hidden=d===0;e.textContent=d.toFixed(1)}
  if(el('items-count').textContent!==this.items+'/3'||!el('items').children.length){el('items-count').textContent=this.items+'/3';el('items').innerHTML=Array.from({length:3},(_,i)=>'<div class="item">'+(i<this.items?'✧':'')+'</div>').join('')}
  el<HTMLButtonElement>('shop').disabled=this.gold<150||this.items>=3||p.hp<=0||distance(p,A)>155;
  const canvas=el<HTMLCanvasElement>('minimap'),c=canvas.getContext('2d')!;const sx=canvas.width/W,sy=canvas.height/H;
  c.fillStyle='#153530';c.fillRect(0,0,canvas.width,canvas.height);
  if(this.mapBackground?.complete&&this.mapBackground.naturalWidth)c.drawImage(this.mapBackground,0,0,canvas.width,canvas.height);
  c.fillStyle='#0c192644';c.fillRect(0,0,canvas.width,canvas.height);
  const view=this.cameras.main.worldView;c.strokeStyle='#e7d7ac';c.lineWidth=1;c.strokeRect(view.x*sx,view.y*sy,view.width*sx,view.height*sy);
  for(const u of this.units){if(u.hp<=0)continue;const r=u.kind==='core'?5:u.kind==='tower'?4:u.kind==='hero'?4:2;c.fillStyle=u===p?'#f6ffd4':u.side==='blue'?'#75e0cc':'#fe8c7d';c.beginPath();c.arc(u.x*sx,u.y*sy,r,0,Math.PI*2);c.fill();if(u===p){c.strokeStyle='#eefaaf';c.lineWidth=1;c.beginPath();c.arc(u.x*sx,u.y*sy,7,0,Math.PI*2);c.stroke()}}
 }
}
new Phaser.Game({type:Phaser.AUTO,parent:'game',width:W,height:H,backgroundColor:'#173b38',scene:Arena,scale:{mode:Phaser.Scale.FIT,autoCenter:Phaser.Scale.CENTER_BOTH},render:{antialias:true}});
