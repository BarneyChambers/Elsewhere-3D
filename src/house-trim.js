import {at,hash,random,scale} from './geo.js'
import {T} from './mesh.js'

// Cut from the same material as the mapped house. The street determines
// which details tend to recur. House-specific work is a separate stream
// from the one that chooses the window and door openings.
const details={
  plaster:['villa','timber','villa','coast','plain'],
  brick:['terrace','terrace','plain','villa','timber'],
  stone:['cottage','villa','cottage','timber','plain'],
  wood:['porch','coast','timber','porch','plain'],
  concrete:['plain','terrace','villa','plain','coast']
}
export function joinery(f,seed,decor){
  const t=f.tags
  const r=random(hash(f.id+'/house',seed))
  const book=details[t['building:material']]||details.wood
  const street=hash((t['addr:city']||'')+'/'+(t['addr:street']||f.id),seed)
  const kind=r()<.31?book[street%book.length]:r.pick(book)
  const paint=decor.paint
  const stain=kind==='timber'?r.pick([0x422c22,0x354942,0x653e2a,0x4a3528]):decor.stain
  const trim=kind==='villa'?0xe6cb9c:kind==='cottage'?0xbda886:kind==='terrace'?0xdac49f:paint
  const stripe=r.pick([0xb1472a,0x106270,0x2d5954,0xbc732b,0x8c3827])
  return {kind,stain,trim,stripe}
}
export function houseWall(tile,o,q,u,y,top,len,cols,levels,dy,street){
  if(len<2.31)return
  const m=tile.base,n=tile.near,{kind,stain,trim}=o
  const wall=top-y
  // The lower edge of the fascia drains into the existing rainwater pipe.
  const metal=scale(stain,.64)
  n.beam(at(q(-.052,.231),top-.14),at(q(len+.052,.231),top-.14),.072,metal,T.metal,5)
  if(kind==='plain'||len<3.65)return
  if(kind==='terrace'||kind==='villa'||kind==='cottage'){
    // A pair of alternating long and short stones turn the corner.
    const h=wall-.525
    for(const s of [-1,1]){
      const x=s<0?0:len
      const stop=q(x-s*.346,.068),start=q(x,.068)
      n.wall(start,stop,y+.374,h,trim,T.quoin,1,Math.ceil(h/.683))
      n.wall(start,q(x,0),y+.374,h,trim,T.slab,.028,h/2.55)
    }
    if(street){
      const width=kind==='villa'?.22:.138
      m.panel(q(len*.5,.076),u,top-.211-width,len,width,trim,T.concrete,len/3,.14)
      n.panel(q(len*.5,.095),u,top-.242-width,len,.07,metal,T.wood,len/3,.025)
    }
  }else if(kind==='timber'){
    // Exposed timbers cross only the piers and the header above the
    // windows. A narrow wall still gets a return at both ends.
    for(let j=1;j<Math.min(4,levels);j++){
      m.panel(q(len*.5,.068),u,y+j*dy-.069,len,.193,stain,T.wood,len/2.41,.08)
      if(street&&len>5)for(let i=0;i<cols;i++){
        const w=len/cols
        n.panel(q(w*(i+.5),.048),u,y+j*dy+.128,w-.113,.416,stain,T.truss)
      }
    }
    if(street){
      for(let i=0;i<=cols;i++){
        const x=i===cols?len-.087:i===0?.087:i*len/cols
        const base=levels===1?2.58:dy
        if(wall>base+.23)m.panel(q(x,.098),u,y+base,.159,wall-base-.175,stain,T.wood,.063,wall/2.55)
      }
    }
  }else if(street&&kind==='porch'){
    const runs=Math.ceil(len/.61)
    n.panel(q(len*.5,.191),u,top-.373,len,.219,trim,T.lace,runs,1)
    n.panel(q(len*.5,.198),u,top-.241,len,.067,stain,T.wood,len/3,.031)
  }
}

function canopy(m,n,c,q,u,x,w,y){
  const p=(s,z,h)=>at(q(x+s*w*.5,z),y+h)
  const count=Math.max(3,Math.floor(w/.399)+1)
  const close=.041,end=.751
  m.quad(p(-1,end,-.28),p(1,end,-.28),p(1,close,0),p(-1,close,0),c,T.awning,count,2)
  m.quad(p(-1,end,-.422),p(1,end,-.422),p(1,end,-.28),p(-1,end,-.28),c,T.awning,count,.61)
  for(const s of [-1,1]){
    n.tri(p(s,end,-.28),p(s,close,0),p(s,close,-.28),scale(c,.83),T.cloth)
    n.beam(p(s*.936,.11,-.594),p(s*.936,.733,-.32),.018,0x473838,T.metal,4)
  }
  n.beam(p(-1.01,.734,-.277),p(1.01,.734,-.277),.031,0x513529,T.metal,5)
}

function rail(m,n,o,q,u,x,w,y){
  const h=.886,b=0x363832,d=.418,half=w*.5
  m.box(q(x,d*.5),y-.132,w+.208,.136,d+.117,o.trim,T.slab,u,true)
  n.wall(q(x-half,d),q(x+half,d),y,h,b,T.iron,Math.floor(w/.131),1)
  for(const s of [-1,1]){
    const l=x+s*half
    n.wall(q(l,.055),q(l,d),y,h,b,T.iron,3,1)
    n.pole(q(l,d),y-.061,h+.11,.032,b,T.metal,5)
    n.beam(at(q(l,d),y+h-.05),at(q(l,.012),y+h-.05),.032,b,T.metal,4)
  }
  m.panel(q(x,d+.028),u,y+h-.069,w+.094,.067,b,T.metal,w,.05)
}

export function houseWindow(tile,o,q,u,x,dx,w,h,base,level,dy,street,apartment){
  if(!street||level>3||w<1)return
  const {kind,trim,stain}=o,m=tile.base,n=tile.near
  const width=Math.min(w+.474,dx-.105),y=base+h
  if(kind==='coast'&&level>0){
    canopy(m,n,o.stripe,q,u,x,width,y+.136)
  }else if(kind==='villa'&&level>0&&!apartment&&w>1.21){
    rail(m,n,o,q,u,x,width-.079,base-.574)
  }else if((kind==='cottage'||kind==='terrace')&&dy-h>.992){
    // Canted lintel in three voussoirs with a heavier central key.
    const b=y+.086,rise=Math.min(dy-h-.978,.185)
    if(rise<.084)return
    const p=(a,z,k)=>at(q(x+width*.5*a,z),b+rise*k)
    for(const s of [-1,1]){
      m.quad(p(s*.136,.175,0),p(s*.914,.175,0),p(s,.175,1),p(s*.18,.175,1),trim,T.concrete,.41,.12)
      n.quad(p(s,.175,1),p(s,.016,1),p(s*.914,.016,0),p(s*.914,.175,0),scale(trim,.82),T.slab,.09,.137)
    }
    n.quad(p(-.131,.194,-.36),p(.131,.194,-.36),p(.182,.194,1.28),p(-.182,.194,1.28),scale(trim,1.091),T.slab,.107,.102)
  }else if(kind==='porch'&&dx>w+.39){
    m.panel(q(x,.154),u,y+.037,width,.142,trim,T.wood,width/2.73,.062)
    n.panel(q(x,.16),u,y+.109,width+.075,.05,stain,T.wood,width/2.73,.021)
    n.panel(q(x,.171),u,y-.093,width,.167,trim,T.lace,Math.round(width/.396),1)
  }
}
