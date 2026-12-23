import {add,at,clamp,centroid,dist,dot,hash,normal,scale,sub,unit} from './geo.js'
import {T} from './mesh.js'
import {districtFor} from '../Elsewhere/src/districts.js'
import {cottageIntake} from './russian-roof-services.js'

// Keep the whole frontage on the existing pavement datum. Only release
// fill at the back of a raised floor. Both neighbours sample the same function.
export function undercroft(f,p,foundation){
  if(foundation!=='piers'&&foundation!=='posts')return 0
  const axis=normal(unit(sub(f.p[1],f.p[0])))
  const depth=dot(sub(p,f.p[0]),axis)
  const fraction=clamp((depth-2.4)/5)
  return (foundation==='posts'?.98:.64)*fraction*fraction*(3-2*fraction)
}

export function fabricFinish(style,d,seed){
  const palette={
    adobe:[0xbb8155,0xe5b280,0xb36748],cob:[0xcf9b67,0xb77d51,0xddae79],
    felt:[0xf4e9cd,0xd5c5a2,0xe7dfc7],bamboo:[0xb38a53,0x99824c,0xceb174],
    metal:[0x8d908d,0x728180,0x9f705e],glass:[0x4e7478,0x426373,0x638287]
  }[d.wall]
  if(palette)style.c=palette[seed%palette.length]
  style.c=scale(style.c,1.018-d.wear*.18)
}

// Pad, sill and shoe are measured separately. Never substitute the lowest
// vertex of the parcel for the bearing height at a particular pier.
export function footing(tile,d,q,u,len,y,low,front,mid,dw){
  const kind=d.foundation,m=tile.base,n=tile.near
  const piers=kind==='piers'||kind==='posts'
  if(piers){
    const span=kind==='posts'?2.15:2.65
    const count=Math.ceil(len/span),wood=0x674934
    m.box(q(len*.5,.013),y-.186,len,.186,.238,wood,T.wood,u)
    for(let i=0;i<count;i++){
      const x=i*len/count
      if(front&&Math.abs(x-mid)<dw*.5+.12)continue
      const p=q(x),bottom=Math.min(tile.h(p)-.22,y-.36)
      const h=y-.136-bottom
      if(kind==='posts')m.pole(p,bottom,h,.124,wood,T.wood,8,.102)
      else{
        m.box(p,bottom,.277,h,.277,0x86837a,T.concrete,u)
        n.box(p,bottom,.413,.286,.413,0x726e67,T.ashlar,u)
      }
      if(h>.62&&len/count>1.3){
        for(const dir of i?[-1,1]:[1])n.beam(at(p,y-.56),at(q(x+dir*.44),y-.138),.057,wood,T.wood,4)
      }
    }
    return
  }
  const bank=kind==='bank',raft=kind==='raft',mat=raft?T.slab:T.ashlar
  const top=raft?.12:bank?.48:.29
  const ranges=front?[[0,mid-dw*.5],[mid+dw*.5,len]]:[[0,len]]
  for(const [a,b] of ranges){
    if(b-a<.04)continue
    const bays=bank?Math.ceil((b-a)/2.64):1
    for(let j=0;j<bays;j++){
      const start=a+(b-a)*j/bays,w=(b-a)/bays,p=q(start+w/2,.042)
      const t=y+top+(bank?.079*(j%2):0)
      m.wall(q(start,.067),q(start+w,.067),low,t-low,bank?0x817467:raft?0x989389:0x857c6d,mat,w/1.58,(t-low)/1.19)
      n.box(p,t-.063,w,.085,bank?.238:.135,bank?0xa19883:0xb3a796,mat,u,true)
    }
  }
}

// The chimney must sit on the primary roof, even in an L or U. Flat roofs
// have no decomposed planes. The midpoint of the entrance bay is in the
// block of rooms ahead of the rear court on every accepted lot.
export function outletSurvey(f,plan,seed,entry){
  const code=hash(f.id+'/outlet',seed)
  const p=plan.rise?centroid(plan.ps):add(entry.p,entry.out,-1.16)
  const width=Math.min(.89,dist(plan.ps[0],plan.ps[1])*.27)
  return {p,width,code,height:.63+code%48*.01}
}

export function roofOutlet(tile,f,d,plan,y,entry){
  if(d.outlet==='none')return
  const m=tile.base,n=tile.near
  const u=plan.u,axis=normal(u)
  const site=outletSurvey(f,plan,tile.seed,entry)
  if((d.outlet==='stack'||d.outlet==='pots')&&plan.finish?.outlet)return plan.finish.outlet(tile,plan,y,site)
  const {p,width,code}=site,top=y+plan.rise
  if(d.outlet==='crown'){
    // Tension bands tie the felt to the lattice. Radial seams terminate at
    // a smoke ring supported on the high central roof collar.
    for(const z of [.28,1.68,3.12])for(let i=0;i<f.p.length;i++){
      const ends=[f.p[i],f.p[(i+1)%f.p.length]].map(q=>add(q,unit(sub(q,p)),.081))
      if(i||z>2.62)n.wall(...ends,y-3.42+z,.061,0x784b38,T.cloth)
    }
    m.pole(p,top-.115,.158,.347,0x9b5338,T.wood,16,.331)
    m.pole(p,top+.043,.012,.266,0x403933,T.dark,16)
    return
  }
  if(d.outlet==='vent'){
    m.pole(p,y,.71,.182,0x666967,T.metal,9)
    n.pole(p,y+.56,.235,.22,0x393a3b,T.louver,9)
    n.pole(p,y+.795,.113,.32,0x575c61,T.seam,9,.102)
    return
  }
  const wind=d.outlet==='wind',tall=wind?2.35+code%135*.01:site.height
  if(wind&&!plan.rise){
    const q=districtFor(f.tags)
    if(q?.region==='ru'&&q.district==='timber'&&q.form==='cottage')return cottageIntake(tile,p,u,y,tall,code)
  }
  const tex=wind?T.plaster:T.brick,c=wind?0xd7a770:0x8e5b47
  const size=wind?1.15:width
  m.box(p,y-.08,size,tall+plan.rise+.08,size,c,tex,u)
  m.box(p,top+tall-.108,size+.182,.143,size+.182,scale(c,1.21),wind?T.plaster:T.slab,u)
  if(wind){
    for(const side of [axis,u])for(const sign of [-1,1]){
      const q=add(p,side,sign*(size*.5+.018)),dir=normal(side)
      n.panel(q,dir,y+tall-1.38,.94,1.202,0x433223,T.dark)
      for(let i=-1;i<=1;i++)n.box(add(q,dir,i*.235),y+tall-1.38,.063,1.202,.15,c,T.plaster,dir)
    }
    m.box(p,y+tall-1.49,size+.15,.123,size+.15,c,T.plaster,u)
    for(const s of [-1,1])for(const k of [-1,1])n.box(add(add(p,u,s*.501),axis,k*.501),y+tall,.145,.27,.145,c,T.plaster,u)
  }else if(d.outlet==='pots'){
    for(const sign of [-1,1]){
      const q=add(p,u,sign*size*.234)
      n.pole(q,top+tall,.403,.127,0xaf6648,T.clay,9,.103)
      n.pole(q,top+tall+.34,.084,.143,0xc47a53,T.clay,9)
      n.pole(q,top+tall+.424,.01,.09,0x302a24,T.dark,9)
    }
  }else n.box(p,top+tall+.035,size*.73,.019,size*.73,0x282420,T.dark,u)
}
