import {v} from '../infected-form.js'
import {tint} from './tailor.js'
import {bendSection} from './hands.js'

// A padded pocket carries all four fingers. The boxing pattern starts
// curled over the striking pad. Wool can open out at the fingertips.
const mitten={
  palm:[[10,2,2,35,29,27],[23,5,3,37,29,28],[39,9,4,40,28,27],
    [56,14,6,43,26,25],[71,18,7,45,25,23],[81,21,8,46,24,22],[89,23,8,47,22,21]],
  thumb:[[-18,56,55,22,23,.76],[-26,74,62,20,21,.59],[-31,86,65,18,19,.43],
    [-35,98,65,17,18,.29],[-38,109,64,16,17,.15],[-40,117,63,15,15,0],
    [-40,123,62,13,13,-.11],[-39,128,61,9,9,-.24],[-38,131,60,0,0,0]],
  origin:-32,radius:55,turn:1.36,
  cover:[[0,49,20,17],[.114,49,19,11],[.208,49,19,12],[.38,48,18,16],[.57,47,18,17],
    [.76,46,17,16],[.94,44,16,15],[1.08,40,15,14],[1.19,34,13,12],
    [1.28,26,10,9],[1.34,16,6.4,6],[1.37,0,0,0]]
}
const boxing={
  palm:[[10,3,3,54,43,42],[23,4,4,55,43,41],[39,7,5,57,42,40],
    [56,12,6,59,39,36],[71,17,7,61,35,30],[81,21,8,62,31,24],[89,24,8,63,29,20]],
  thumb:[[-25,54,58,30,27,.8],[-33,69,65,27,25,.67],[-38,84,68,26,24,.55],
    [-44,95,69,25,23,.38],[-50,106,69,22,21,.17],[-54,115,70,21,19,.02],
    [-57,124,70,18,17,-.12],[-55,131,68,13,13,-.29],[-51,137,66,0,0,0]],
  origin:-16,radius:42,turn:.27,
  cover:[[0,64,26,15],[.24,65,26,12],[.46,65,26,10],[.76,64,26,12],
    [1.09,63,26,17],[1.42,60,26,21],[1.73,56,25,23],[2,52,24,23],
    [2.24,47,21,21],[2.47,41,18,18],[2.66,33,14,13],[2.79,22,9,8],[2.86,0,0,0]]
}
export const pocketFor=id=>id==='mittens'?mitten:id==='boxingGloves'?boxing:null

// The three costume claws are fitted over this liner. A bare set of
// moving fingertips would push through their fixed pads during a grip.
export function clawLiner(hand,previous){
  const {b}=hand,n=previous.length
  for(const [d,x,z,r,w] of [[11,2,2,32,38],[28,7,3,31,41],[51,14,5,31,49],
    [72,21,7,32,56],[92,26,9,31,63],[113,29,11,26,64],[134,32,11,18,58],[145,34,11,11,43]]){
    const row=previous.map((_,k)=>{
      const t=k*Math.PI*2/n
      return hand.point(x+r*Math.sin(t),d,z+w*Math.cos(t))
    })
    b.join(previous,row)
    previous=row
  }
  const tip=hand.point(34,151,11)
  for(let k=0;k<n;k++)b.triangles.push(previous[(k+1)%n],previous[k],tip)
}

export function glovePocket(hand,previous){
  const {b,side,j,pocket}=hand
  const {origin,radius,turn,cover}=pocket
  const heavy=pocket===boxing,n=previous.length
  const wrist=heavy?97:103
  const pivot=b.fit(j,side*(362+origin),860-wrist,20)
  for(const [r,[angle,width,back,front]] of cover.entries()){
    const t=angle/cover.at(-1)[0]
    const row=Array.from({length:width?n:1},(_,k)=>{
      const u=k*2*Math.PI/n,f=Math.cos(u)*(1-.235*Math.sin(u)**2)
      const v=Math.sign(Math.sin(u))*Math.sqrt(1-f*f)
      const h=Math.sign(v)*Math.abs(v)**.78*(v<0?front:back)
      const x=origin+(radius+h)*Math.cos(angle)
      const d=wrist+(radius+h)*Math.sin(angle)
      const seam=k===0||k===n/2
      const inside=k>n/2
      const color=seam&&width?tint(hand.color,.63):inside?hand.pad:hand.color
      const light=heavy&&inside?.77:1
      return hand.point(x,d,8+width*f,color,seam?.80:light+.05*v)
    })
    if(width)b.join(previous,row)
    else for(let k=0;k<n;k++)b.triangles.push(previous[(k+1)%n],previous[k],row[0])
    if(r)bendSection(b,side,row,turn*t,pivot.x,pivot.y,0,0)
    previous=row
  }
}

// Turn a patch of the surface itself over a snap or knuckle plate.
// The setting shares its whole perimeter and follows the wrist blend.
function mount(b,s,rim,bands){
  const p=b.points,n=rim.length,m=n/2,centre=v()
  const length=v().subVectors(p[rim.at(-1)],p[rim[0]])
  const width=v().subVectors(p[rim[2]],p[rim[0]])
  const normal=length.cross(width).normalize().multiplyScalar(s)
  let weight=0
  for(const i of rim){
    centre.add(p[i])
    weight+=b.rig[4*i+2]
  }
  centre.multiplyScalar(1/n)
  weight/=n
  let previous=rim
  for(const [size,height,color,shade] of bands){
    const ids=size?rim:[rim[0]]
    const row=ids.map((i,k)=>{
      const w=size*(k%m===1||m===4&&k%2===1?.954:.73)
      const point=v().lerpVectors(centre,p[i],w).addScaledVector(normal,height)
      const joints=b.rig.slice(4*i,4*i+4)
      joints[2]=weight+w*(joints[2]-weight)
      const j=b.pin(point,joints,0,1,0,b.offset)
      b.paint(color,shade)
      return j
    })
    if(size)b.join(previous,row)
    else for(let k=0;k<n;k++)b.triangles.push(previous[(k+1)%n],previous[k],row[0])
    previous=row
  }
}

export function knuckleGuards(b,s,grid){
  const steel=b.g.id==='gauntlets',c=b.g.color
  const plate=steel?tint(c,1.1):0x505861
  const bevel=steel?tint(c,.64):0x272e39
  const profile=[[.98,1.5,c,1.1],[.84,2.4,bevel,.7],
    [.78,5.1,plate,.85],[.58,7.6,plate,1.18],[0,8.2,plate,1]]
  const [a,d,e]=grid.slice(-3)
  for(let k=1;k<9;k+=2)mount(b,s,
    [a[k],a[k+1],a[k+2],d[k+2],e[k+2],e[k+1],e[k],d[k]],profile)
}

// The mouth of a glove follows the actual arm, not a fixed circle on
// the hand. The turned edge and wrist tab can then move with the joint.
export function gloveTurn(b,s,g){
  const {rim,hem}=b.glove,c=g.color,n=rim.length,h=hem-860
  const rubber=g.id==='medicalGloves'||g.id==='rubberGloves'
  const heavy=g.id==='boxingGloves'
  const cloth=g.id==='mittens'
  const snap=g.id==='workGloves'||g.id==='leatherGloves'||g.id==='tacticalGloves'||g.id==='gauntlets'
  const width=heavy?53:cloth?37:rubber?27:31
  const depth=heavy?59:cloth?42:rubber?32:36
  const fore=(s>0?'Left':'Right')+'ForeArm'
  const seam=rim.map((_,k)=>{
    const i=rim[(n+s*k)%n]
    const index=b.pin(b.points[i].clone(),b.rig.slice(4*i,4*i+4),0,1,0,b.offset)
    b.paint(c,.51)
    return index
  })
  const raw=seam.map(i=>b.points[i])
  const low=raw.map((_,k)=>{
    const a=k*2*Math.PI/n
    return b.fit(fore,s*(362+width*Math.sin(a)),860,20+depth*Math.cos(a))
  })
  const ribs=rubber?[[4,3,1.12],[8,1.4,.83],[h*.39,0,1],[h*.72,-1.4,.88],
    [h-6,.6,1.05],[h,0,.89]]:[[4,6,.92],[9,5,1.066],[h-32,-.7,.64],
    [h-28,3.4,1.09],[h-9,3.2,.91],[h-5,-.31,.66]]
  let row=seam
  for(const [r,[d,lift,light]] of ribs.entries()){
    const t=d/h,center=v()
    const points=raw.map((p,k)=>{
      const at=v().lerpVectors(p,low[k],t)
      center.add(at)
      return at
    })
    center.multiplyScalar(1/n)
    const ring=points.map((p,k)=>{
      const radial=v().subVectors(p,center).normalize()
      const wave=Math.sin((k*6/n+.074*r)*Math.PI)
      const gather=r<2?0:rubber?.74:cloth?1.2:.5
      p.addScaledVector(radial,lift+gather*wave)
      const weights=b.skin(fore,0,hem-d,0)
      if(r===5)weights[2]=.74
      const i=b.pin(p,weights,0,1,0,b.offset)
      const dark=!rubber&&(r===3||r===4)
      b.paint(dark?heavy?0xede1cb:tint(c,.72):c,light*(1+.034*wave))
      return i
    })
    if(snap&&r===4){
      const k=Math.floor(n/4)
      b.join(row,ring,false,i=>i===k||i===k-1)
      const metal=g.material==='leather'?0xab895b:0x8e928d
      mount(b,s,[row[k-1],row[k],row[k+1],ring[k+1],ring[k],ring[k-1]],
        [[.71,1.7,c,.95],[.55,2.5,c,.48],[.47,4.2,metal,1.04],[.32,4.6,metal,1.17],[0,4.5,metal,.84]])
    }else b.join(row,ring)
    row=ring
  }
  return row
}
