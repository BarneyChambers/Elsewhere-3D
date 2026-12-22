import {add,at,basis,dot,normal,sub,TAU} from '../geo.js'
import {T} from '../mesh.js'
import {prayerVault} from './prayer-vaults.js'

const oak=0x71412a,honey=0xb7834c,walnut=0x45251c,pine=0x27614f
const brass=0xd6a050,gold=0xffcd70,ivory=0xf6e2bd,sandstone=0xb8a583
const crimson=0xa43235,ink=0x202d4a,turquoise=0x329fa0,sapphire=0x34589a

function frame(m,p,u,y){
  const q=basis(p,u),pt=(x,z,h)=>at(q(x,z),y+h)
  const box=(x,z,h,w,d,H,c,t=T.wood)=>m.box(q(x,z),y+h,w,H,d,c,t,u,true)
  const bar=(a,b,r,c,t=T.wood)=>m.beam(pt(...a),pt(...b),r,c,t,6)
  return {m,q,pt,box,bar,u,y}
}

function cross({box},x,z,h,size,c){
  box(x,z,h,size*.117,size*.066,size,c,T.brass)
  box(x,z-.013,h+size*.624,size*.61,size*.072,size*.106,c,T.brass)
}

// The tiny chapel keeps both floors. A shallow pine ceiling follows the
// same long axis as its lectern. Stop short of the stair at the other end.
export function chapelRoof(m,room){
  const lectern=room.fittings.find(f=>f.type==='lectern')
  if(!lectern)return
  const p=lectern.p,u=room.fittings.find(f=>f.type==='pew')?.u
  if(!u)return
  const v=normal(u)
  const r=Math.min(...room.p.map(a=>Math.abs(dot(sub(a,p),u))))-.086
  if(r>3.4||r<1.53)return
  const k=frame(m,p,u,room.y),{box,bar,pt}=k
  const roof=(room.stairs?.ceiling??2.92)-.024
  const end=Math.min(4.82,dot(sub(p,room.door),v)-.16)
  if(end<3.4)return
  const eaves=roof-.434
  for(const s of [-1,1]){
    m.quad(pt(s*r,-end,eaves),pt(0,-end,roof),pt(0,.711,roof),pt(s*r,.711,eaves),honey,T.fir,r/1.5,2)
    for(const z of [-end,-3.21,-1.587,.53]){
      bar([s*(r-.045),z,eaves-.083],[0,z,roof-.088],.108,oak)
      bar([s*(r-.076),z,2.278],[s*r*.625,z,roof-.339],.076,oak)
    }
    box(s*(r-.044),(.7-end)*.5,eaves-.146,.153,end+.72,.169,walnut)
  }
  box(0,(.68-end)*.5,roof-.132,.203,end+.72,.136,oak)
  for(const s of [-1,1]){
    const x=s*r*.652
    box(x,.647,1.619,.159,.123,.523,walnut)
    box(x,.549,1.697,.086,.225,.076,brass,T.brass)
    const p=k.q(x,.456)
    for(const h of [1.742,2.016])m.pole(p,room.y+h,.049,.121,brass,T.brass,8)
    m.pole(p,room.y+1.788,.223,.084,gold,T.light,8)
  }
  // Carved and gilded rood suspended in front of the chancel window.
  box(0,.525,1.342,.119,.098,roof-1.367,walnut)
  box(0,.525,2.116,.912,.111,.117,walnut)
  cross(k,0,.461,1.39,1.21,brass)
  bar([-.416,.473,2.169],[0,.473,1.713],.023,brass,T.brass)
  bar([.416,.473,2.169],[0,.473,1.713],.023,brass,T.brass)
}

function aisle(m,room){
  if(!room.runner)return
  const {p,u,length:l}=room.runner,q=basis(p,u),y=room.y
  const basilica=room.venue==='basilica',wood=room.venue==='stave'
  const c=room.finish.runner,t=basilica?T.terrazzo:T.cloth
  const band=(x,h,w,d,c,t)=>m.flat(q(x,0),u,y+h,w,d,c,t)
  band(0,.012,1.872,l,wood?walnut:ink,t)
  band(0,.015,1.807,l-.059,brass,t)
  band(0,.018,1.717,l-.147,c,t)
  for(const sign of [-1,1]){
    band(sign*.721,.021,.074,l-.18,wood?honey:ivory,t)
    band(sign*.632,.021,.035,l-.18,brass,t)
  }
  if(m.coarse)return
  const diagonal=add(u.map(x=>x*Math.SQRT1_2),normal(u),Math.SQRT1_2)
  for(let z=-l/2+.524;z<l/2-.384;z+=basilica?.968:.665){
    if(basilica){
      m.flat(q(0,z),diagonal,y+.022,.593,.593,ivory,T.ceramic)
      m.flat(q(0,z),diagonal,y+.025,.448,.448,sapphire,T.ceramic)
      m.flat(q(0,z),u,y+.027,.218,.218,gold,T.ceramic)
    }else for(const s of [-1,1]){
      m.flat(q(s*.72,z),diagonal,y+.023,.193,.193,brass,T.cloth)
      m.flat(q(s*.72,z),diagonal,y+.026,.122,.122,wood?pine:crimson,T.cloth)
    }
  }
}

function wheel({m,pt,bar},x,h,top,r){
  const n=8
  const edge=(i,rad,height)=>[x+rad*Math.cos(i*TAU/n),rad*Math.sin(i*TAU/n),height]
  for(let i=0;i<n;i++){
    bar(edge(i,r,h),edge(i+1,r,h),.049,brass,T.brass)
    if(i%2===0)bar(edge(i,r,h),[x,0,top-.06],.018,walnut,T.metal)
    const wick=(a,b,R,c,t,end=R)=>m.beam(pt(...edge(i,r,h+a)),pt(...edge(i,r,h+b)),R,c,t,6,end,true)
    wick(-.06,.085,.082,brass,T.brass,.131)
    wick(.085,.296,.046,ivory,T.solid)
    wick(.297,.435,.061,gold,T.light,.021)
  }
  bar([x,0,h-.082],[x,0,top],.037,oak,T.metal)
  bar([x-r,0,h],[x+r,0,h],.027,brass,T.brass)
}

// A tall timber frame with pegged braces and a king post to the ridge.
// The boarding stops inside the handrail so the choir walk has headroom.
function stave(k,r,d,top){
  const {m,pt,box,bar}=k
  for(const s of [-1,1]){
    m.quad(pt(0,-d,top),pt(s*r,-d,top-1.04),pt(s*r,d,top-1.04),pt(0,d,top),honey,T.fir,2,2)
    box(s*r,0,top-1.112,.23,2*d,.179,walnut)
    for(const z of [-d,0,d]){
      bar([s*r,z,3.04],[s*r,z,top-1.04],.121,walnut)
      bar([s*r,z,3.22],[s*r*.528,z,top-.694],.137,oak)
      bar([s*r,z,top-1.112],[0,z,top-.121],.177,walnut)
      bar([s*r,z,top-1.19],[0,z,top-1.19],.116,oak)
      bar([s*r*.63,z,top-1.161],[s*r*.33,z,top-.437],.092,walnut)
      if(!m.coarse)bar([s*r*.49,z,top-1.157],[s*r*.685,z,top-.775],.076,walnut)
    }
  }
  for(const z of [-d,0,d]){
    box(0,z,top-1.297,.184,.174,1.296,oak)
    box(0,z,top-1.324,.208,.21,.122,brass,T.brass)
  }
  box(0,0,top-.107,.202,d*2,.11,oak)
  for(const s of [-1,1])wheel(k,s*2.242,3.367,top-1.198,.637)
  // A long green dorsal and a central cross mark the reading desk.
  box(0,d-.032,2.295,1.553,.106,2.671,walnut)
  box(0,d-.098,2.311,1.446,.042,2.611,pine,T.cloth)
  for(const s of [-1,1])box(s*.654,d-.125,2.321,.053,.021,2.564,brass,T.brass)
  cross(k,0,d-.154,2.626,1.828,brass)
}

// The spandrels are fitted between the existing columns, with a visible
// intrados instead of a painted arch. Use the same curve for gilt ribs.
function arch(k,x,z,r,bottom,apex,trim){
  const {m,bar,pt}=k
  const n=m.coarse?8:16
  const point=(i,back,h)=>{
    const a=(i/n-.5)*Math.PI
    return [x+r*Math.sin(a),z+back,bottom+(apex-bottom)*Math.cos(a)+h]
  }
  for(let i=0;i<n;i++){
    const a=point(i,-.112,0),b=point(i+1,-.112,0)
    const c=point(i+1,.112,0),d=point(i,.112,0)
    m.quad(pt(...a),pt(...b),pt(...c),pt(...d),sandstone,T.slab)
    for(const side of [-.112,.112]){
      const h=side<0?-.132:.132
      m.quad(pt(...point(i,side,0)),pt(...point(i+1,side,0)),
        pt(...point(i+1,side,.256)),pt(...point(i,side,.256)),i%2?ivory:0xe2cea5,T.ashlar)
      if(!m.coarse)bar(point(i,h,.022),point(i+1,h,.022),.035,trim,T.brass)
    }
    m.quad(pt(...point(i,-.112,.256)),pt(...point(i+1,-.112,.256)),
      pt(...point(i+1,.112,.256)),pt(...point(i,.112,.256)),sandstone,T.slab)
  }
}

function parish(k,r,d,top){
  const {m,pt,bar,box}=k
  // A transverse timber roof meets a carved stone arch over the crossing.
  for(const s of [-1,1]){
    m.quad(pt(-r,0,top),pt(-r,s*d,top-.957),pt(r,s*d,top-.957),pt(r,0,top),0xd4b583,T.fir,3,1)
    box(0,s*(d-.03),top-1.126,r*2,.178,.178,oak)
    for(const x of [-r,-5.14,-2.57,0,2.57,5.14,r]){
      bar([x,0,top-.044],[x,s*d,top-1.043],.118,oak)
      bar([x,s*d,top-1.043],[x,0,top-1.043],.074,walnut)
      bar([x,s*d,top-1.048],[x,0,top-1.628],.099,oak)
    }
    arch(k,0,s*(d-.125),5.14,2.984,top-1.524,sandstone)
  }
  box(0,0,top-.161,.15+r*2,.171,.161,walnut)
  for(const s of [-1,1]){
    const x=2.19*s
    box(x,d-.211,2.286,1.05,.043,2.088,crimson,T.cloth)
    box(x,d-.211,4.364,1.286,.098,.083,brass,T.brass)
    box(x,d-.241,2.336,1.056,.026,.097,brass,T.cloth)
    for(const edge of [-1,1])box(x+edge*.491,d-.241,2.292,.033,.027,2.06,brass,T.cloth)
    cross(k,x,d-.284,2.683,1.246,ivory)
    bar([x,d-.21,4.4],[x,d-.171,top-1.103],.022,brass,T.brass)
  }
  wheel(k,0,3.519,top-1.56,.558)
}

function roseWindow(k,z,h,r){
  const {m,pt,bar}=k
  const colours=[turquoise,sapphire,crimson,brass],count=16
  const at=(i,radius,offset=0)=>[r*radius*Math.sin(i*TAU/count),z+offset,h+r*radius*Math.cos(i*TAU/count)]
  const disc=(depth,R,c,t)=>m.beam(pt(0,z-depth,h),pt(0,z+depth,h),r*R,c,t,24,r*R,true)
  disc(.077,1.088,ivory,T.ashlar)
  disc(.098,1.027,ink,T.enamel)
  for(const face of [-1,1]){
    const pane=(i,r)=>pt(...at(i,r,.102*face))
    for(let i=0;i<count;i++){
      const color=colours[i%4]
      m.quad(pane(i,.201),pane(i-.425,.58),pane(i,.88),pane(i+.425,.58),color,T.light)
      m.tri(pane(i+.5,.36),pane(i+.108,.968),pane(i+.892,.968),i%2?sapphire:crimson,T.enamel)
      bar(at(i,.977,.119*face),at(i+1,.977,.119*face),.032,brass,T.brass)
      if(!m.coarse)bar(at(i+.5,.168,.107*face),at(i+.5,.992,.107*face),.017,ivory,T.slab)
    }
  }
  disc(.13,.185,brass,T.brass)
  disc(.134,.123,ivory,T.light)
}

function basilica(k,r,d,top){
  const {m,pt,box,bar}=k
  // A ribbed barrel vault, a side arcade on each choir walk and a
  // suspended rose at the chancel. Keep the window cuts and glass intact.
  const count=12
  const shell=(i,z)=>{
    const a=(i/count-.5)*Math.PI
    return pt(r*Math.sin(a),z,top-1.298+Math.cos(a)*1.298)
  }
  for(let i=0;i<count;i++){
    m.quad(shell(i,-d),shell(i+1,-d),shell(i+1,d),shell(i,d),i%2?0xd4cbb7:0xe3d4b4,T.plaster,1,3)
  }
  for(let i=0;i<4;i++){
    const z=(d-.116)*(i/1.5-1)
    arch(k,0,z,r-.116,2.939,top-.346,brass)
    for(const side of [-1,1]){
      const x=side*(r-.128)
      box(x,z,2.92,.297,.294,top-4.178,ivory,T.ashlar)
      if(i){
        const span=(d-.116)/3
        const other=frame(m,k.q(x,z-span),normal(k.u),k.y)
        arch(other,0,0,span,3.62,top-1.102,brass)
      }
    }
  }
  for(const s of [-1,1]){
    const x=2.1*s
    box(x,0,top-.317,.138,d*2,.226,ivory,T.ashlar)
    bar([x,-d,top-.34],[x,d,top-.34],.038,brass,T.brass)
  }
  box(0,0,top-.148,.236,d*2,.148,sapphire,T.azulejo)
  roseWindow(k,d-.349,4.521,1.212)
  for(const s of [-1,1])bar([s*.858,d-.352,5.364],[s*.858,d-.352,top-.098],.038,brass,T.brass)
}

export function choirVault(m,room){
  if(room.level)return
  const {gallery:g,venue,y,stairs}=room
  const k=frame(m,g.p,g.u,y),r=g.w*.5,d=g.d*.5,top=stairs.rise+stairs.ceiling-.047
  if(!g.choir)return prayerVault(k,room,top)
  const wood=venue==='stave'
  for(const s of [-1,1]){
    k.box(s*r,0,2.89,.341,g.d+.554,.194,wood?oak:ivory,wood?T.wood:T.ashlar)
    k.box(0,s*d,2.89,g.w,.346,.194,wood?oak:ivory,wood?T.wood:T.ashlar)
    k.box(0,s*(d-.085),3.067,g.w,.152,.326,wood?honey:sandstone,wood?T.fret:T.ashlar)
    k.box(0,s*(d-.15),3.33,g.w,.074,.074,brass,T.brass)
  }
  if(wood)stave(k,r-.146,d-.146,top)
  else if(venue==='parish')parish(k,r-.146,d-.146,top)
  else basilica(k,r-.146,d-.146,top)
  aisle(m,room)
  const font=room.fittings.find(f=>f.type==='font')
  if(font){
    const diagonal=add(g.u.map(v=>v*Math.SQRT1_2),normal(g.u),Math.SQRT1_2)
    m.flat(font.p,g.u,y+.012,2.155,2.155,sandstone,T.ceramic)
    m.flat(font.p,diagonal,y+.014,1.509,1.509,ink,T.azulejo)
    m.flat(font.p,g.u,y+.016,1.131,1.131,brass,T.slab)
  }
}
