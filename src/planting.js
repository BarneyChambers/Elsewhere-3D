import {T,plus,minus} from './mesh.js'
import {at,add,TAU,clamp,dir,normal,gridHash,scale} from './geo.js'

// Only trees explicitly surveyed in the English village use these forms.
// A genus elsewhere on the map keeps its ordinary regional planting.
export function shireTreeMode(f){
  if(f.shire?.kind!=='tree')return
  return f.tags.genus==='Malus'?'shireApple':f.tags.genus==='Salix'?'shireWillow':'shireOak'
}

// Seed the species at the trunk so detailed trees and the horizon use
// the same plan even when a tile streams in from the other side of town.
export function planting(env,city,p,seed,mode){
  const k=gridHash(seed+1063,Math.round(p[0]*4),Math.round(p[1]*4))>>>0
  if(mode==='snag')return 'bare'
  if(mode==='thorn')return 'umbrella'
  const b=env.biome,g=city?.family
  const hot=(b==='rainforest'||b==='savanna'||env.temperature>.595)&&!city?.frozen
  const frozen=city?.frozen||['taiga','ice','alpine','tundra','glacier'].includes(b)
  if(mode==='shireOak'||mode==='shireApple'||mode==='shireWillow')return mode
  if(mode==='pine')return 'pine'
  // The warm edge of an Atlantic valley can also meet the more
  // general humid-climate rule. Keep its mapped crowns deciduous.
  if(mode==='shireBroad'||city?.shire)return mode==='bare'?'bare':k%5?'green':'shireOak'
  if(frozen)return mode==='garden'||k%5<4?'pine':mode
  if(g==='tile'&&k%3===0)return 'cypress'
  if((g==='glass'||g==='court')&&(city.arid||hot)&&mode!=='bare')return k%5?'date':'umbrella'
  if(b==='savanna'||b==='steppe'&&hot){
    if(g&&k%4===0&&mode!=='bare')return 'date'
    return k%6?'umbrella':'green'
  }
  if(b==='rainforest'||g==='veranda'||env.moisture>.62&&hot){
    return k%6<=1?'palm':'green'
  }
  if((g==='gallery'||g==='lantern')&&hot)return k%5===0?'palm':'green'
  if(mode==='bare')return mode
  if((b==='dunes'||b==='desert')&&hot)return k%4?'date':'umbrella'
  if(g==='stone'||g==='brick'||g==='tile')return k%4===1?mode:'green'
  if(g==='timber'&&k%5<=2)return 'pine'
  return mode
}

export const leaves={
  shireOak:[0x566b30,0x4d6a31,0x5b7125,0x627c38,0x43602f,0x627336],
  shireApple:[0x6d8439,0x5d822f,0x628448,0x6c8344],
  shireWillow:[0x899644,0x799651,0x839561,0x969e4e,0x748b52,0x889950],
  date:[0x777c37,0x879147,0x727e48,0x838e49],
  palm:[0x537b3a,0x658b39,0x537335,0x64814a],
  umbrella:[0x989238,0x718239,0x788241,0x9f8e44],
  green:[0x7d8b3d,0x5b752e,0x889844,0x5c7836,0x4b6c3d,0x8c9947],
  cypress:[0x375439,0x516137,0x53633a,0x3d552d]
}

// Each curved frond has a spine and two downward-folded leaf surfaces.
// The alpha cut follows individual leaflets on the sun and colour passes.
function frond(m,p,u,span,width,up,drop,tint,steps){
  const v=normal(u)
  let left,right,axis
  for(let i=0;i<=steps;i++){
    const t=i/steps
    const y=up*t-drop*t*t
    const c=plus(p,[u[0]*span*t,y,u[1]*span*t])
    const f=width*(.034+.966*Math.sin(Math.PI*(.023+t*.969))**.65)
    const a=plus(c,[v[0]*f,-f*.434,v[1]*f])
    const b=plus(c,[-v[0]*f,-f*.61,-v[1]*f])
    if(i){
      m.quad(left,axis,c,a,tint,T.frond,.5,1/steps,null,0,(i-1)/steps)
      m.quad(axis,right,b,c,tint,T.frond,.5,1/steps,null,.5,(i-1)/steps)
    }
    left=a;right=b;axis=c
  }
}
function palmTree(tile,trunk,h,rad,span,r,tint,date){
  const n=tile.near,m=tile.base
  const bark=date?0x836247:0x8b7153,base=date?.865:.811
  const radius=rad*(date?1.265:1.03)
  for(let i=0;i<4;i++){
    const a=trunk(i*base*.25-(i?0:.018)),b=trunk((i+1)*base*.25)
    m.beam(a,b,radius*(1.28-i*.116),bark,T.bark,7,radius*(1.194-i*.116),i===0&&'base')
    for(let j=0;j<5;j++){
      const u=minus(b,a),f=j*.2,d=radius*(1.327-(i+f)*.116)
      n.beam(plus(a,u,f),plus(a,u,f+.031),d,scale(bark,.71),T.bark,7,d*.93)
    }
  }
  const crown=trunk(base),count=date?23:17
  m.beam(trunk(base-.088),trunk(base+.025),radius*1.02,0x675231,T.bark,7,radius*1.83)
  for(let i=0;i<count;i++){
    const f=i/(count-1),u=dir(i*2.399+r(-.17,.17))
    const len=span*(.56+.44*Math.sin(.46+f*3.44))*r(.921,1.039)
    const lift=h*(.081+.403*f)*r(.81,1.08)
    const drop=h*(date?.269:.281)*r(.84,1.28)
    const h0=plus(crown,[0,(f-.55)*.069*h,0])
    frond(m,h0,u,len,Math.min(span*.147,h*(date?.033:.053)),lift,drop,scale(tint,.57+.61*f+r(-.11,.11)),date?5:6)
    if(i%2===0){
      const end=plus(h0,[u[0]*radius*2.61,-h*.06,u[1]*radius*2.61])
      n.beam(h0,end,radius*.41,date?0xab6831:0x635637,T.bark,5,.042)
    }
  }
}

function umbrella(m,trunk,h,rad,span,r,tint){
  const bark=0x625241
  const fork=trunk(.43)
  m.beam(trunk(-.017),fork,rad*1.43,bark,T.bark,7,rad*.893,'base')
  for(let i=0;i<10;i++){
    const u=dir(i*2.4+r(-.19,.19)),v=normal(u)
    const rise=i/9,d=span*(.304+.696*rise)
    const elbow=plus(fork,[d*u[0]*.36,r(.143,.264)*h,d*u[1]*.36])
    const tip=plus(fork,[d*u[0]*.78,h*(.48-.142*rise)+r(-.35,.25),d*u[1]*.78])
    m.beam(fork,elbow,rad*.64,bark,T.bark,5,rad*.403)
    m.beam(elbow,tip,rad*.411,bark,T.bark,4,.029)
    for(let j=-1;j<=1;j++){
      const e=plus(tip,[v[0]*span*.22*j,r(.06,.117)*h,v[1]*span*.22*j])
      const q=span*r(.22,.38),w=q*.69,d=q*.53
      const c=scale(tint,r(.74,1.11))
      for(const tilt of [-1,1]){
        const corner=(s,t)=>plus(e,[s*q*u[0]+t*w*v[0],s*d*tilt+.09*t*w,s*q*u[1]+t*w*v[1]])
        m.quad(corner(-1,-1),corner(-1,1),corner(1,1),corner(1,-1),c,T.leaf,1,1,[0,.94,.35])
      }
    }
  }
}

export function regionalTree(tile,mode,r,trunk,gap,h,rad,tint){
  if(!['date','palm','umbrella'].includes(mode))return false
  const span=clamp(gap*.78,rad*2.75,h*(mode==='umbrella'?.446:.312))
  if(mode==='umbrella')umbrella(tile.base,trunk,h,rad,span,r,tint)
  else palmTree(tile,trunk,h,rad,span,r,tint,mode==='date')
  const start=trunk(0),root=[start[0],start[2]]
  for(let i=0;i<5;i++){
    const q=add(root,dir(i*TAU/5+r(-.08,.08)),rad*2.7)
    tile.near.beam(trunk(.071),at(q,start[1]-.012),rad*.627,0x786246,T.bark,5,.042)
  }
  return true
}
