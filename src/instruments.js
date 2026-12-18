import {classics} from './classics.js'
import * as T from 'three'
import {recording,runTime} from './recordings.js'
import {handling} from './tuning.js'
import {shiftHint} from './gearbox.js'
import {blink} from './vehicle-electrics.js'
import {odometer} from './motor-record.js'
import {clamp,random} from './geo.js'

// A screen printed backplate is painted once per speed range and model. Only the needles,
// tell-tales and counters move. The lower third of the same 640 × 288
// texture drives the stereo so the cab needs no additional draw calls.
export const clusters=[
  {ink:'#eff0d5',lamp:'#7fffc7',needle:'#ff633b',face:'#172327',trim:0x68777b,mark:'SEABIRD',limit:180},
  {ink:'#fff0ce',lamp:'#ffcb6e',needle:'#e15023',face:'#241f1a',trim:0x895433,mark:'ADVENTURER',limit:160},
  {ink:'#eeebdb',lamp:'#bce56e',needle:'#eff551',face:'#171e1b',trim:0x546560,mark:'SERVICE',limit:140},
  {ink:'#eee8d0',lamp:'#ff9f51',needle:'#ff6a42',face:'#1e2326',trim:0x876446,mark:'RIDGELINE',limit:160},
  ...classics.map(v=>v.fascia)
]
const width=640,height=192
function canvas(extra=0){
  const c=document.createElement('canvas')
  c.width=width;c.height=height+extra
  const ctx=c.getContext('2d',{alpha:false})
  ctx.textAlign='center';ctx.textBaseline='middle'
  return ctx
}
function tick(c,angle,r1,r2,w,color){
  const x=Math.sin(angle),y=-Math.cos(angle)
  c.beginPath();c.moveTo(r1*x,r1*y);c.lineTo(r2*x,r2*y)
  c.strokeStyle=color;c.lineWidth=w;c.stroke()
}
function disc(c,r,col){
  c.beginPath();c.arc(0,0,r,0,Math.PI*2)
  c.fillStyle=col;c.fill()
}
function label(c,x,y,text,ink,px=12,font='Arial'){
  c.font='bold '+px+'px '+font
  c.fillStyle=ink;c.fillText(text,x,y)
}
const centres=[[90,2],[225,0],[415,1],[550,3]]
// Face and pointer must share the same scale, even after fitting a
// taller final drive or swapping between two trims of one model. Keep
// the scale fixed when condition, cargo or snow chains reduce the cap.
export function dialScale(v){
  const ceiling=Math.max(clusters[v.model||0].limit,handling(v).max*3.6)
  const step=ceiling<=200?20:ceiling<=300?30:40
  return Math.ceil(ceiling/step)*step
}
export function needles(v,speed,scale=dialScale(v)){
  return [clamp(speed*3.6/scale),clamp((v.rpm||0)/8000),clamp(v.fuel/100),clamp(v.hp/100)]
}
const arc=i=>i<2?2.347:1.434
function faces(c,k,lit,scale){
  const style=clusters[k],ink=lit?style.lamp:style.ink
  c.fillStyle='#131717';c.fillRect(0,0,width,height)
  for(const [x,i] of centres){
    const big=i<2,r=big?86:45
    c.save();c.translate(x,98)
    disc(c,r+4,'#030707')
    const ring=c.createLinearGradient(0,-r,0,r)
    ring.addColorStop(0,'#e6dcc2');ring.addColorStop(.42,'#665e51')
    ring.addColorStop(.55,'#2e3535');ring.addColorStop(1,'#a9aa98')
    disc(c,r+2,ring)
    disc(c,r,style.face)
    const shade=c.createRadialGradient(0,0,r*.4,0,0,r)
    shade.addColorStop(0,'#00000000');shade.addColorStop(.84,'#00000022');shade.addColorStop(1,'#000000ba')
    disc(c,r,shade)
    const interval=scale<=200?20:scale<=300?30:40
    const top=i===0?scale/interval:i===1?8:2
    const n=top*(big?5:4)
    for(let j=0;j<=n;j++){
      const angle=(j*2/n-1)*arc(i)
      const major=j%(big?5:4)===0
      const red=i===1&&j/n>.78||i>1&&j/n<.23
      tick(c,angle,r-(major?15:10),r-4,major?3.6:1.5,red?'#fa4c28':ink)
      if(!major)continue
      const number=i===0?j*interval/5:i===1?j/5:i===2?['E','½','F'][j/4]:['!','+','MAX'][j/4]
      label(c,Math.sin(angle)*(r-26),-Math.cos(angle)*(r-26),number,ink,i===0?14:big?16:10)
    }
    if(big)label(c,0,-25,i?'×1000':'km/h',ink,13)
    else label(c,0,24,i===2?'FUEL':'COND',ink,12)
    c.restore()
  }
  const r=random(712+k)
  for(let i=0;i<1950;i++){
    c.fillStyle=i%2?'#ece6d421':'#00000029'
    c.fillRect(r()*width,r()*height,1.3,1)
  }
  label(c,91,31,style.mark,ink,13)
  for(const x of [20,620])for(const y of [20,172]){
    c.save();c.translate(x,y);disc(c,9,'#040509');disc(c,6,'#757b78')
    tick(c,(y+x)*.71,-5,5,1.9,'#24251e')
    c.restore()
  }
}
export class Instruments{
  constructor(){
    this.layout=canvas();this.ctx=canvas(96)
    this.texture=new T.CanvasTexture(this.ctx.canvas)
    this.texture.minFilter=T.LinearFilter;this.texture.generateMipmaps=false
  }
  update(g,v,steady=false){
    const k=(v.model||0),lit=!!(v.headlights||g.dark)
    const scale=dialScale(v),pointer=needles(v,g.speed,scale)
    const shift=shiftHint(v),gear=v.gear===-1?'R':v.manual?'M'+v.manual:v.gear||'N'
    const lamp=!!(v.handbrake||v.brake)
    const code=k+'/'+scale+'/'+lit,trip=odometer(v)
    const signal=blink(v,g.time,steady)
    const tape=g.deck?.playing?recording(g.deck.id):null
    const key=[code,tape?.id,tape?Math.floor(g.deck.at):0,signal,v.highBeam,shift,gear,trip,g.date,lamp,v.fuel<15,v.hp<30,...pointer.map(n=>Math.round(n*345))].join('/')
    if(this.key===key||this.code===code&&this.last<=g.time&&g.time-this.last<.034)return
    const c=this.ctx
    if(this.code!==code)faces(this.layout,k,lit,scale)
    this.key=key;this.code=code;this.last=g.time
    const style=clusters[k]
    c.drawImage(this.layout.canvas,0,0)
    const tint=lit?style.lamp:style.ink
    c.fillStyle='#0a1013'
    c.fillRect(190,119,70,26);c.fillRect(395,119,40,30)
    if(signal){
      if(signal!==1)label(c,322,65,'◀','#66ff8a',25)
      if(signal>0)label(c,322,124,'▶','#66ff8a',25)
    }
    label(c,225,133,('00000'+trip).slice(-5),tint,20,'monospace')
    label(c,415,135,gear,shift?'#ffb13d':tint,v.manual?22:27)
    if(shift)label(c,322,94,shift==='Shift up'?'▲':'▼','#ffbb2e',29)
    label(c,550,34,g.date,tint,20,'monospace')
    label(c,87,165,v.fuel<15?'LOW':'',style.needle,17)
    label(c,550,165,v.hp<30?'SERVICE':lamp?'BRAKE':v.headlights?(v.highBeam?'HIGH':'LIGHTS'):'',v.hp<30||lamp?'#ff4e22':v.highBeam?'#81cfff':'#79dbbd',16)
    for(const [x,i] of centres){
      c.save();c.translate(x,98)
      const angle=(2*pointer[i]-1)*arc(i)
      tick(c,angle,-11,i<2?75:38,6,'#0a0504')
      tick(c,angle,-11,i<2?75:38,4,style.needle)
      disc(c,9,'#868274');disc(c,7,'#191e1c')
      c.restore()
    }
    const glare=c.createLinearGradient(0,0,24,180)
    glare.addColorStop(0,'#b9eaff1c');glare.addColorStop(.52,'#93938405');glare.addColorStop(1,'#00131b00')
    c.fillStyle=glare;c.fillRect(0,0,width,height)
    // Vacuum fluorescent stereo display in the centre console.
    c.fillStyle='#050e13';c.fillRect(0,height,width,96)
    const light=lit?style.lamp:'#ffcf7c'
    c.fillStyle=light+'24';c.fillRect(8,height+84,624,6)
    c.fillStyle=light
    c.fillRect(8,height+84,tape?624*g.deck.at/tape.duration:9,6)
    const title=tape?tape.name.toUpperCase():'STEREO'
    const mark=tape?'▶ '+tape.number:'FM'
    label(c,65,height+43,mark,light,40,'monospace')
    label(c,571,height+43,tape?runTime(g.deck.at):g.date,light,39,'monospace')
    c.font='bold 39px Arial';c.fillText(title,311,height+44,364)
    this.texture.needsUpdate=true
  }
}
