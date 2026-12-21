import Phaser from 'phaser';
import { DUSK, INTI } from './characters';
import './style.css';

type Side = 'blue'|'red';
type Kind = 'hero'|'minion'|'tower'|'core';
type Point = { x:number; y:number };
type Unit = Point & { id:number; side:Side; kind:Kind; hp:number; max:number; atk:number; range:number; speed:number; next:number; deadAt:number; stun:number; markedUntil?:number; dest?:Point };
type Bolt = Point & { vx:number; vy:number; life:number; dmg:number; side:Side; color:number; source:Unit; target?:Unit; radius:number; pierce?:boolean; hit?:Set<number>; lift?:number; spell?:number };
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
const assetKeys=['althea-bridge','dusk','inti-v2','blue-minion','red-minion','blue-tower','red-tower'] as const;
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
 private ambient!:Phaser.GameObjects.Graphics;
 private dust: (Point & {life:number; max:number})[]=[];
 private steps=new Map<number,number>();
 private labels = new Map<number,Phaser.GameObjects.Text>();
 private units:Unit[]=[];
 private bolts:Bolt[]=[];
 private fx:Fx[]=[];
 private floating:{t:Phaser.GameObjects.Text,life:number}[]=[];
 private player!:Unit; private rival!:Unit;
 private target?:Unit; private cursor:Point={x:720,y:370};
 private id=0; private now=0; private spawnAt=8;
 private mana=DUSK.mana as number; private level=1; private xp=0; private gold=350; private items=0;
 private score={blue:0,red:0}; private cd=[0,0,0,0]; private shotParity=0; private salvo:{a:number; next:number; remaining:number}|undefined;
 private intiMana=INTI.mana as number;
 private intiCd=[0,0,0,8];
 private intiShield=0; private intiShieldUntil=0;
 private intiRetreat=false;
 private intiCast?:{i:0|1|3; target:Point; start:number; end:number};
 private intiCasts=[0,0,0,0];
 private intiHits=[0,0,0,0];
 private paused=false; private ended=false; private messageUntil=0;
 private clicked?:Point; private clickTime=0;
 constructor(){super('arena')}
 preload(){for(const key of assetKeys)this.load.image(key,'/art/'+key+'.webp')}
 create(){
  this.add.image(0,0,'althea-bridge').setOrigin(0).setDisplaySize(W,H).setDepth(0);
  this.ambient=this.add.graphics().setDepth(1);this.marker=this.add.graphics().setDepth(2);this.art=this.add.graphics().setDepth(1000);this.effects=this.add.graphics().setDepth(1100);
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
   const index=DUSK.skills.findIndex(s=>s.key===key);if(index>=0){e.preventDefault();const p=this.input.activePointer;if(p.x>=0&&p.x<=W&&p.y>=0&&p.y<=H)this.cursor=this.cameras.main.getWorldPoint(p.x,p.y);this.cast(index);}
  });
  el('skills').innerHTML=DUSK.skills.map((s,i)=>'<button class="skill" id="skill'+i+'" title="'+s.name+' — '+s.desc+'" style="--glow:'+s.color+'"><kbd>'+s.key+'</kbd><strong>'+s.icon+'</strong><small>'+s.mana+'</small><span class="cd" id="cd'+i+'" hidden></span></button>').join('');
  DUSK.skills.forEach((_,i)=>el('skill'+i).onclick=()=>this.cast(i));
  this.input.on('wheel',(_p:Phaser.Input.Pointer,_go:unknown[],_dx:number,dy:number)=>{this.zoom=clamp(this.zoom+(dy<0?.12:-.12),1,1.65);camera.setZoom(this.zoom);});
  el('camera-lock').onclick=()=>this.setCameraLock(!this.cameraLocked);
  el<HTMLCanvasElement>('minimap').addEventListener('pointerdown',e=>{const box=el('minimap').getBoundingClientRect();this.setCameraLock(false);camera.centerOn((e.clientX-box.left)/box.width*W,(e.clientY-box.top)/box.height*H);});
  el('shop').onclick=()=>this.buy();
  el('help').onclick=()=>this.showHelp();
  this.renderHud();this.notify('Clic destro per muoverti · Rotella: zoom · Y: telecamera libera');
  // Useful self-contained smoke-test hook; no network or external state.
  Object.assign(window,{aurandor:{snapshot:()=>({time:this.now,champion:DUSK.name,opponent:{name:INTI.name,hp:this.rival.hp,mana:this.intiMana,x:this.rival.x,y:this.rival.y,cooldowns:this.intiCd.map(t=>Math.max(0,t-this.now)),casts:[...this.intiCasts],hits:[...this.intiHits],shield:this.intiShield,retreat:this.intiRetreat,casting:this.intiCast?.i??null},player:{hp:this.player.hp,mana:this.mana,x:this.player.x,y:this.player.y},units:this.units.filter(u=>u.hp>0).map(u=>({id:u.id,side:u.side,kind:u.kind,hp:u.hp,x:u.x,y:u.y,marked:(u.markedUntil??0)>this.now})),cooldowns:this.cd.slice(),score:{...this.score},camera:{zoom:this.zoom,locked:this.cameraLocked,scrollX:camera.scrollX,scrollY:camera.scrollY}})}});
 }
 private setCameraLock(locked:boolean){this.cameraLocked=locked;el('camera-lock').textContent=locked?'◎ Segui Dusk':'⊕ Telecamera libera';}
 private bound(p:Point){
  const t=clamp(((p.x-A.x)*along.x+(p.y-A.y)*along.y)/len,-.025,1.025);
  const maxOff=102-24*t;
  const off=clamp((p.x-A.x)*normal.x+(p.y-A.y)*normal.y,-maxOff,maxOff);
  return at(t,off);
 }
 private spawnUnit(side:Side,kind:Kind,p:Point):Unit {
  const values=kind==='hero'?(side==='blue'?[DUSK.hp,DUSK.attack,DUSK.range,DUSK.speed]:[INTI.hp,INTI.attack,INTI.range,INTI.speed]):kind==='minion'?[175,17,50,82]:kind==='tower'?[950,70,185,0]:[1600,48,150,0];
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
  const dusk=u===this.player,alt=dusk&&(this.shotParity++%2===1),color=dusk?(alt?0xf9cb79:0x79f5e1):u===this.rival?0xc2a2ff:col(u.side);
  this.bolts.push({x:u.x,y:u.y,vx:Math.cos(a)*570,vy:Math.sin(a)*570,life:1.9,dmg:u.atk+(alt?8:0),side:u.side,color,source:u,target:v,radius:dusk?4:5,lift:dusk||u===this.rival?28:u.kind==='tower'||u.kind==='core'?54:16});
  if(dusk)this.fx.push({x:u.x+Math.cos(a)*19,y:u.y-28+Math.sin(a)*9,max:.12,life:.12,radius:11,color});
 }
 private hurt(v:Unit,dmg:number,source:Unit){
  if(v.hp<=0||this.ended)return;
  if(v.kind==='core'&&this.units.some(t=>t.side===v.side&&t.kind==='tower'&&t.hp>0)){
   if(source===this.player)this.notify('Il cuore è protetto: distruggi entrambe le torri.');return;
  }
  if(source===this.player&&(v.markedUntil??0)>this.now)dmg*=1.25;
  if(v===this.rival&&this.intiShieldUntil>this.now&&this.intiShield>0){
   const absorbed=Math.min(dmg,this.intiShield);this.intiShield-=absorbed;dmg-=absorbed;
   if(dmg<=0){this.fx.push({x:v.x,y:v.y-28,max:.3,life:.3,radius:29,color:0xbba0ff});return;}
  }
  v.hp=Math.max(0,v.hp-dmg);
  this.fx.push({x:v.x,y:v.y-8,max:.24,life:.24,radius:20,color:col(source.side)});
  if(source===this.player||v===this.player){const t=this.add.text(v.x,v.y-54,String(Math.round(dmg)),{fontSize:'16px',fontStyle:'bold',color:source===this.player?'#f7d8aa':'#ffb19c',stroke:'#182121',strokeThickness:3}).setOrigin(.5).setDepth(1300);this.floating.push({t,life:.7})}
  if(v.hp>0)return;
  v.deadAt=this.now;v.dest=undefined;
  if(v.kind==='hero'){this.score[source.side]++;if(v===this.player){this.target=undefined;this.salvo=undefined;this.notify('Dusk è caduto. Rinascita tra 5 secondi.');}else {this.intiCast=undefined;this.intiShield=0;this.notify('Inti è stato sconfitto!')}}
  if(source.side==='blue'&&distance(this.player,v)<390){this.xp+=v.kind==='hero'?100:v.kind==='tower'?85:25;this.gold+=source===this.player?(v.kind==='hero'?160:v.kind==='tower'?130:32):10;
   while(this.xp>=100){this.xp-=100;this.level++;this.player.max+=65;this.player.hp=Math.min(this.player.max,this.player.hp+65);this.player.atk+=5;this.notify('Dusk è salito al livello '+this.level+'!')}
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
  const p=this.player,s=DUSK.skills[i];if(this.paused||this.ended||p.hp<=0||!s)return;
  if(p.stun>this.now){this.notify('Stordito dall’Eclissi!');return;}
  if(this.cd[i]>this.now){this.notify('Abilità in ricarica.');return}
  if(this.mana<s.mana){this.notify('Mana insufficiente.');return}
  this.mana-=s.mana;this.cd[i]=this.now+s.cooldown;
  const a=Math.atan2(this.cursor.y-p.y,this.cursor.x-p.x);
  if(i===0){this.fireRound(a,96+this.level*4,true,0x92ffe9);}
  else if(i===1){
   const d=Math.min(340,distance(p,this.cursor)),q={x:p.x+Math.cos(a)*d,y:p.y+Math.sin(a)*d};
   const v=this.units.filter(u=>u.side==='red'&&u.hp>0&&distance(u,q)<90).sort((a,b)=>distance(a,q)-distance(b,q))[0];
   this.fx.push({...q,life:.65,max:.65,radius:68,color:0xffcb72});
   if(v){v.markedUntil=this.now+4;this.notify('Bersaglio marchiato!');}
  }else if(i===2){
   const d=Math.min(160,distance(p,this.cursor)),old={x:p.x,y:p.y};
   Object.assign(p,this.bound({x:p.x+Math.cos(a)*d,y:p.y+Math.sin(a)*d}));
   for(let j=0;j<=8;j++){const f=j/8;this.dust.push({x:Phaser.Math.Linear(old.x,p.x,f),y:Phaser.Math.Linear(old.y,p.y,f),life:.42,max:.42});}
   p.dest=undefined;p.next=this.now;this.fx.push({x:p.x,y:p.y,life:.38,max:.38,radius:40,color:0x79f5e1});
  }else{this.salvo={a,next:this.now,remaining:7};}
 }
 private fireRound(a:number,dmg:number,pierce:boolean,color:number){
  const p=this.player;const speed=pierce?690:730;
  this.bolts.push({x:p.x,y:p.y,vx:Math.cos(a)*speed,vy:Math.sin(a)*speed,life:pierce?.65:.68,dmg,side:'blue',color,source:p,radius:pierce?10:7,pierce,hit:new Set(),lift:28});
  this.fx.push({x:p.x+Math.cos(a)*20,y:p.y-28+Math.sin(a)*8,life:.16,max:.16,radius:13,color});

 }
 // Inti's spells use finite mana and individual cooldowns. Delayed areas
 // are fixed at cast start and visibly telegraphed, so Dusk can evade.
 private canInti(i:number){return this.intiCd[i]<=this.now&&this.intiMana>=INTI.skills[i].mana;}
 private spendInti(i:number){
  this.intiMana-=INTI.skills[i].mana;this.intiCd[i]=this.now+INTI.skills[i].cooldown;this.intiCasts[i]++;
 }
 private startInti(i:0|1|3,target:Unit){
  this.spendInti(i);
  const skill=INTI.skills[i];
  this.intiCast={i,target:{x:target.x,y:target.y},start:this.now,end:this.now+skill.windup};
  if(i===3)this.notify('Inti prepara Eclissi ancestrale — esci dalla zona!');
 }
 private resolveInti(){
  const cast=this.intiCast;if(!cast||this.now<cast.end)return;
  this.intiCast=undefined;
  const u=this.rival;if(u.hp<=0)return;
  if(cast.i===0){
   const skill=INTI.skills[0],a=Math.atan2(cast.target.y-u.y,cast.target.x-u.x),speed=460;
   this.bolts.push({x:u.x,y:u.y,vx:Math.cos(a)*speed,vy:Math.sin(a)*speed,life:.88,dmg:skill.damage,side:'red',color:0xc2a0ff,source:u,radius:12,lift:27,spell:0});
   this.fx.push({x:u.x+Math.cos(a)*12,y:u.y-34,life:.28,max:.28,radius:19,color:0xcaa7ff});
   return;
  }
  const skill=INTI.skills[cast.i],q=cast.target,r=skill.radius;
  this.fx.push({...q,life:.75,max:.75,radius:r,color:cast.i===3?0xf4a0de:0xb58af8});
  for(const v of this.units){
   if(v.side!=='blue'||v.hp<=0||v.kind==='tower'||v.kind==='core')continue;
   if(Math.hypot(v.x-q.x,(v.y-q.y)/.65)>r)continue;
   this.hurt(v,skill.damage,u);this.intiHits[cast.i]++;
   if(cast.i===3&&v.hp>0)v.stun=this.now+INTI.skills[3].stun;
  }
 }
 private intiAI(u:Unit,dt:number){
  const p=this.player,d=distance(u,p),nearPlayer=p.hp>0;
  this.intiMana=Math.min(INTI.mana,this.intiMana+10*dt);
  if(this.intiShieldUntil<=this.now)this.intiShield=0;
  if(u.hp<u.max*.3)this.intiRetreat=true;
  if(this.intiRetreat&&u.hp>=u.max*.82)this.intiRetreat=false;
  if(this.intiRetreat&&distance(u,B)<140){u.hp=Math.min(u.max,u.hp+85*dt);this.intiMana=Math.min(INTI.mana,this.intiMana+55*dt);}
  if(this.intiCast){this.resolveInti();return;}
  if(nearPlayer&&(d<135||this.intiRetreat&&d<245||((u.markedUntil??0)>this.now&&d<220))&&this.canInti(2)){
   this.spendInti(2);this.intiShield=INTI.skills[2].shield;this.intiShieldUntil=this.now+INTI.skills[2].duration;
   const dest=this.intiRetreat?B:p;
   const a=this.intiRetreat?Math.atan2(dest.y-u.y,dest.x-u.x):Math.atan2(u.y-p.y,u.x-p.x);
   const old={x:u.x,y:u.y};Object.assign(u,this.bound({x:u.x+Math.cos(a)*115,y:u.y+Math.sin(a)*115}));
   for(let j=0;j<=5;j++){const f=j/5;this.fx.push({x:Phaser.Math.Linear(old.x,u.x,f),y:Phaser.Math.Linear(old.y,u.y,f),life:.4,max:.4,radius:19,color:0xa47add});}
   return;
  }
  if(this.intiRetreat){this.move(u,B,dt,45);return;}
  const minion=this.nearest(u,INTI.skills[0].range,v=>v.kind==='minion');
  const target=nearPlayer&&d<INTI.skills[0].range?p:minion;
  if(nearPlayer&&d<INTI.skills[3].range&&this.canInti(3)&&(p.hp<p.max*.8||this.now>17)){this.startInti(3,p);return;}
  if(nearPlayer&&d<INTI.skills[1].range&&this.canInti(1)){this.startInti(1,p);return;}
  if(target&&this.canInti(0)){this.startInti(0,target);return;}
  if(nearPlayer&&d<165){
   // Keep a little distance from the marksman; do not fight inside allied towers.
   const a=Math.atan2(u.y-p.y,u.x-p.x);
   this.move(u,{x:u.x+Math.cos(a)*100,y:u.y+Math.sin(a)*100},dt,8);
   if(d<u.range)this.shoot(u,p);
  }else if(target){
   this.move(u,target,dt,u.range-12);if(distance(u,target)<=u.range)this.shoot(u,target);
  }else this.move(u,at(.59,-34),dt,5);
 }
 private notify(text:string){el('notice').textContent=text;el('notice').classList.add('show');this.messageUntil=this.now+3.1;}
 private showHelp(){
  if(this.ended)return;if(this.paused){this.paused=false;el('overlay').hidden=true;return}
  this.paused=true;el('modal-title').textContent='Comandi di battaglia';
  el('modal-body').textContent='Tasto destro sul terreno: movimento. Sul nemico: attacco automatico.\nQ: proiettile perforante • W: marchio amplifica danni • E: scatto e ricarica • R: raffica.\nLe abilità seguono il cursore. S: fermati. Rotella: zoom. Y: telecamera libera, frecce per spostarla; Spazio: segui Dusk.\nInti lancia incantesimi: esci dalle zone viola prima che esplodano. Elimina le due torri e il cuore nemico; combatti con i minion.\nCompra amuleti vicino al tuo cuore. Esc: pausa / riprendi.';
  el('modal-action').textContent='Riprendi';el('modal-action').onclick=()=>this.showHelp();el('overlay').hidden=false;
 }
 private finish(win:boolean){this.ended=true;el('modal-title').textContent=win?'Vittoria — Il cuore resiste':'Sconfitta — Il santuario è caduto';el('modal-body').textContent=win?'L’esercito di Dusk ha spezzato le difese dell’Eclissi.':'Riprova avanzando insieme ai minion e proteggendo le tue torri.';el('modal-action').textContent='Nuova partita';el('modal-action').onclick=()=>location.reload();el('overlay').hidden=false;}
 update(_time:number,delta:number){
  if(this.paused||this.ended)return;const dt=Math.min(delta/1000,.05);this.now+=dt;
  if(this.salvo&&this.now>=this.salvo.next){const shot=7-this.salvo.remaining;this.fireRound(this.salvo.a+(shot-3)*.035,55,false,shot%2?0xf9cb79:0x8cf9ef);this.salvo.remaining--;this.salvo.next=this.now+.11;if(!this.salvo.remaining)this.salvo=undefined;}
  if(this.now>=this.spawnAt){this.wave();this.spawnAt=this.now+10;}
  if(this.messageUntil<this.now)el('notice').classList.remove('show');
  const p=this.player;
  for(const u of this.units){
   if(u.hp<=0){
    if(u.kind==='hero'&&this.now-u.deadAt>=5){Object.assign(u,at(u.side==='blue'?.07:.93));u.hp=u.max;u.next=0;u.stun=0;if(u===p)this.mana=DUSK.mana;else{this.intiMana=INTI.mana;this.intiRetreat=false;this.intiShield=0;this.intiCast=undefined;}}
    continue;
   }
   if(u.stun>this.now)continue;
   if(u===p){
    this.mana=Math.min(DUSK.mana,this.mana+12*dt);
    if(distance(p,A)<140){p.hp=Math.min(p.max,p.hp+85*dt);this.mana=Math.min(DUSK.mana,this.mana+55*dt)}
    if(this.target?.hp){const t=this.target;this.move(p,t,dt,p.range-12);if(distance(p,t)<=p.range)this.shoot(p,t);}
    else if(p.dest){this.move(p,p.dest,dt);if(distance(p,p.dest)<3)p.dest=undefined;}
    continue;
   }
   if(u.kind==='tower'||u.kind==='core'){const v=this.nearest(u,u.range,v=>v.kind==='minion')??this.nearest(u,u.range);if(v)this.shoot(u,v);continue;}
   if(u===this.rival){this.intiAI(u,dt);continue;}
   const v=this.nearest(u,112);
   if(v){this.move(u,v,dt,u.range-5);if(distance(u,v)<=u.range)this.shoot(u,v)}
   else {const dest=u.side==='blue'?B:A;this.move(u,dest,dt,35);}
  }
  for(const b of this.bolts){
   if(b.target){if(b.target.hp<=0){b.life=0;continue}const a=Math.atan2(b.target.y-b.y,b.target.x-b.x);b.vx=Math.cos(a)*570;b.vy=Math.sin(a)*570;}
   b.x+=b.vx*dt;b.y+=b.vy*dt;b.life-=dt;
   const hits=b.target?(distance(b,b.target)<20?[b.target]:[]):this.units.filter(v=>v.side!==b.side&&v.hp>0&&!b.hit?.has(v.id)&&distance(b,v)<b.radius+(v.kind==='tower'||v.kind==='core'?24:14));
   for(const v of hits){this.hurt(v,b.dmg,b.source);if(b.spell!==undefined)this.intiHits[b.spell]++;b.hit?.add(v.id);if(!b.pierce){b.life=0;break;}}
  }
  this.dust=this.dust.filter(d=>(d.life-=dt)>0);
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
   const h=u.kind==='core'?145:u.kind==='tower'?119:isHero?(u.side==='red'?106:92):58;
   const key=structure?u.side+'-tower':isHero?(u.side==='blue'?'dusk':'inti-v2'):u.side+'-minion';
   // Anchor on the visible footprint, not the transparent texture rectangle.
   const origin=structure?{x:.5,y:.83}:isHero?(u.side==='blue'?{x:.47,y:.94}:{x:.48,y:.94}):u.side==='blue'?{x:.48,y:.82}:{x:.51,y:.79};
   let sprite=this.sprites.get(u.id);
   if(!sprite){sprite=this.add.image(x,y,key).setOrigin(origin.x,origin.y);this.sprites.set(u.id,sprite);if(u===this.rival)sprite.setFlipX(true);}
   const moved=distance(sprite,{x,y})>.5,dx=x-sprite.x;
   if(!structure&&Math.abs(dx)>.12)sprite.setFlipX(isHero?dx<0:u.side==='blue'?dx<0:dx>0);
   if(u===this.rival&&this.intiCast)sprite.setFlipX(this.intiCast.target.x<u.x);
   sprite.setOrigin(sprite.flipX?1-origin.x:origin.x,origin.y);
   const scale=h/sprite.height;
   // Animate with a tiny horizontal squash, never vertical displacement or rotation.
   sprite.setPosition(x,y).setScale(scale*(moved?1+Math.sin(this.now*12+u.id)*.018:1),scale).setAngle(0).setDepth(100+y).setVisible(true);
   const sw=structure?(u.kind==='core'?105:85):isHero?47:32;
   const sh=structure?sw*.48:sw*.43;
   // Layered soft ambient shadow plus dark footprint contact shadow.
   this.marker.fillStyle(0x15201d,.13).fillEllipse(x+4,y+3,sw*1.35,sh*1.35);
   this.marker.fillStyle(0x111a17,.20).fillEllipse(x+2,y+2,sw*1.08,sh*1.1);
   this.marker.fillStyle(0x101715,.35).fillEllipse(x,y,sw*.82,sh*.8);
   if(!structure){
    this.marker.fillStyle(0x101715,.34).fillEllipse(x-8,y+3,isHero?17:11,isHero?7:5);
    this.marker.fillStyle(0x101715,.29).fillEllipse(x+8,y-3,isHero?17:11,isHero?7:5);
    if(moved&&(this.steps.get(u.id)??-1)<this.now){
     this.steps.set(u.id,this.now+.19);this.dust.push({x:x-3,y:y+2,life:.35,max:.35});
    }
   }
   if(u===this.player){
    this.marker.lineStyle(2,0xa8f4dc,.78).strokeEllipse(x,y,50,24);
    this.marker.lineStyle(1,0x1b4e46,.75).strokeEllipse(x,y,54,27);
   }
   if(u===this.rival){
    this.marker.lineStyle(2,0xd398ff,.85).strokeEllipse(x,y,48,23);
    if(this.intiShield>0&&this.intiShieldUntil>this.now){
     this.effects.fillStyle(0xab72f5,.12).fillEllipse(x,y-38,53,76);
     this.effects.lineStyle(2,0xcba5fd,.8).strokeEllipse(x,y-38,53,76);
    }
   }
   if((u.markedUntil??0)>this.now){this.marker.lineStyle(2,0xffd17e,.95).strokeEllipse(x,y,sw+8,sh+8);this.effects.lineStyle(2,0xffd17e,.9).strokeCircle(x,y-h*origin.y-25,5);}
   if(structure&&u.kind==='core'){this.marker.lineStyle(3,c,.75).strokeEllipse(x,y,126,56);this.marker.lineStyle(1,c,.45).strokeEllipse(x,y,143,65);}
   const bw=u.kind==='core'?90:u.kind==='tower'?74:isHero?69:33, yy=y-h*origin.y-9;
   g.fillStyle(0x0c181f,.9).fillRoundedRect(x-bw/2-1,yy-1,bw+2,8,2);
   g.fillStyle(c).fillRect(x-bw/2,yy,bw*u.hp/u.max,5);
   g.fillStyle(0xffffff,.17).fillRect(x-bw/2,yy,bw*u.hp/u.max,1);
   if(isHero||structure){g.lineStyle(1,0x15232b,.65);for(let z=1;z<5;z++)g.lineBetween(x-bw/2+bw*z/5,yy,x-bw/2+bw*z/5,yy+5);}
   if(u===this.rival){g.fillStyle(0x161624,.95).fillRect(x-bw/2,yy+7,bw,4);g.fillStyle(0xa58bee).fillRect(x-bw/2,yy+7,bw*this.intiMana/INTI.mana,3);}
   if(structure){const pulse=.4+Math.sin(this.now*2+u.id)*.1;this.effects.fillStyle(c,pulse*.20).fillEllipse(x,y-h*.68,30,40);this.effects.lineStyle(1,c,pulse).strokeEllipse(x,y-h*.68,22,32);}
   if(isHero||u.kind==='tower'||u.kind==='core'){
    let label=this.labels.get(u.id);
    if(!label){label=this.add.text(x,yy-4,u===this.player?'DUSK':u===this.rival?'INTI':u.kind==='core'?'CUORE':'TORRE',{fontFamily:'Segoe UI',fontSize:isHero?'13px':'10px',fontStyle:'bold',color:'#e4e9dc',stroke:'#102020',strokeThickness:3}).setOrigin(.5,1).setDepth(1200);this.labels.set(u.id,label)}
    label.setPosition(x,yy-4).setVisible(true);
   }
  }
  for(const [id,sprite] of this.sprites)if(!living.some(u=>u.id===id)){this.steps.delete(id);if(this.units.some(u=>u.id===id)){sprite.setVisible(false)}else{sprite.destroy();this.sprites.delete(id)}}
  for(const [id,label] of this.labels)if(!living.some(u=>u.id===id))label.setVisible(false);
  if(this.intiCast){
   const cast=this.intiCast,u=this.rival,progress=clamp((this.now-cast.start)/(cast.end-cast.start),0,1);
   const q=cast.target;
   if(cast.i===0){
    const a=Math.atan2(q.y-u.y,q.x-u.x);
    this.marker.lineStyle(3,0xba86fb,.35+progress*.45).lineBetween(u.x,u.y,u.x+Math.cos(a)*365,u.y+Math.sin(a)*365);
   }else{
    const r=INTI.skills[cast.i].radius;
    const c=cast.i===3?0xf6a0da:0xc193ff;
    this.marker.fillStyle(0x3f204b,.25+progress*.20).fillEllipse(q.x,q.y,r*2,r*1.3);
    this.marker.lineStyle(3,c,.95).strokeEllipse(q.x,q.y,r*2,r*1.3);
    this.marker.lineStyle(2,c,.7).strokeEllipse(q.x,q.y,2*r*progress,1.3*r*progress);
    this.marker.lineStyle(1,c,.45).strokeEllipse(q.x,q.y,r*1.65,r*1.07);
   }
   this.effects.fillStyle(0xd4a5ff,.12+progress*.15).fillCircle(u.x,u.y-55,23);
   this.effects.lineStyle(2,0xe5c2ff,.8).strokeCircle(u.x,u.y-55,11+progress*8);
  }
  for(const d of this.dust){const q=d.life/d.max;this.marker.fillStyle(0xdac6a0,q*.18).fillEllipse(d.x,d.y,8+(1-q)*12,4+(1-q)*7);}
  for(const b of this.bolts){const lift=b.lift??16, y=b.y-lift;
   this.effects.lineStyle(b.radius*2.0,b.color,.12).lineBetween(b.x,y,b.x-b.vx*.085,y-b.vy*.085);
   this.effects.lineStyle(b.radius*.8,b.color,.85).lineBetween(b.x,y,b.x-b.vx*.045,y-b.vy*.045);
   this.effects.fillStyle(b.color,.22).fillCircle(b.x,y,b.radius*2.1);this.effects.fillStyle(0xfff9df,1).fillCircle(b.x,y,b.radius*.48);
  }
  // Restrained drifting motes over the painted environment, without affecting terrain.
  this.ambient.clear();
  for(let i=0;i<38;i++){const t=((i*43.91+this.now*(4+i%4))%W), y=(i*91.7)%H+Math.sin(this.now*.7+i)*13;const a=.08+(.09*(1+Math.sin(this.now*1.4+i)));this.ambient.fillStyle(i%3===0?0xcfffe1:0xffe6a5,a).fillCircle(t,y,1+(i%3)*.38);}

  for(const f of this.fx){let a=f.life/f.max;this.effects.fillStyle(f.color,a*.19).fillEllipse(f.x,f.y,f.radius*2,f.radius*1.25);this.effects.lineStyle(2+3*a,f.color,a).strokeEllipse(f.x,f.y,f.radius*2,f.radius*1.25);this.effects.lineStyle(1,f.color,a*.65).strokeEllipse(f.x,f.y,f.radius*(1.3+(1-a)*.7),f.radius*(.75+(1-a)*.5));}
 }
 private renderHud(){
  const p=this.player,sec=Math.floor(this.now);
  el('timer').textContent=String(Math.floor(sec/60)).padStart(2,'0')+':'+String(sec%60).padStart(2,'0');
  el('inti-hp').style.width=(this.rival.hp/this.rival.max*100)+'%';
  el('inti-mana').style.width=(this.intiMana/INTI.mana*100)+'%';
  el('inti-state').textContent=this.rival.hp<=0?'Rinascita':this.intiCast?INTI.skills[this.intiCast.i].name:this.intiRetreat?'Ritirata':this.intiShield>0?'Scudo attivo':'Mago nero · IA';
  el('blue-score').textContent=String(this.score.blue);el('red-score').textContent=String(this.score.red);
  el('level').textContent=String(this.level);el('gold').textContent=String(this.gold);el('damage').textContent=String(p.atk);el('xp').style.width=this.xp+'%';
  el('hp-fill').style.width=(p.hp/p.max*100)+'%';el('mp-fill').style.width=(this.mana/DUSK.mana*100)+'%';
  el('hp-text').textContent=Math.ceil(p.hp)+' / '+p.max;el('mp-text').textContent=Math.floor(this.mana)+' / '+DUSK.mana;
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
