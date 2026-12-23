import {add,at,dist,scale,sub,unit} from './geo.js'
import {T} from './surfaces.js'

// These three housing types have a raised stone yard already built into
// the atlas ring. A garden, public square or unpaved void keeps its grass.
export function pavedWell(f){
  if(f.holes?.[0]?.length!==4||!f.tags?.['elsewhere:fabric'])return false
  const id=f.tags['elsewhere:district']
  return id==='zh/lilong/court'||id==='zh/quay/court'||id==='zh/workUnits/court'
}

export function courtProfile(a){
  const work=a.quarter?.district==='workUnits'||a.quay==='walkup'
  const stone=a.lane==='shikumen'||a.quay==='brick'
  const river=a.quay==='timber'||a.quay==='lime'
  const wood=work?(a.seed&1?0x355e56:0x456570):stone?0x643327:river?0x522c1e:0x743829
  const shade=work?0x3e5350:scale(wood,.68)
  const trim=work?0xdcd4bc:stone?0xd9cab1:river?0xc3945a:0xd9ac6e
  const edge=work?0x829088:river?0x677675:0x606568
  const roof=work?0x9c9889:stone?0x494749:river?0x384749:0x515858
  const depth=work?.521:stone?.638:river?.89:.774
  return {work,stone,river,wood,shade,trim,edge,roof,depth,seed:a.seed}
}

// Four sloping returns drain into the well. Each corner moves along both
// incident walls by the same distance, so neighbouring tiles meet along
// a true mitre. Building coordinates may be tens of millions of metres.
function roofEdges(p,s,top,draw){
  const axes=p.map((a,i)=>unit(sub(p[(i+1)%4],a)))
  const d=Math.min(s.depth,dist(p[0],p[1])*.213,dist(p[1],p[2])*.213)
  const high=top+(s.work?.076:.188),low=top-(s.work?.013:s.stone?.189:.254)
  const point=(i,r)=>add(add(p[i],axes[i],r),axes[(i+3)%4],-r)
  for(let i=0;i<4;i++){
    const next=(i+1)%4
    draw(point(i,0),point(next,0),point(next,d),point(i,d),high,low,axes[i],d)
  }
}

export function courtEaves(tile,p,s,top){
  const m=tile.base,n=tile.near,skin=s.work?T.precast:T.greyTile
  const soffit=s.work?T.precast:T.boards,fascia=s.work?s.edge:s.shade
  roofEdges(p,s,top,(a,b,c,d,h,l,u,reach)=>{
    const len=dist(a,b),span=len-2*reach,drop=s.work?.122:.099
    const rise=h-l
    const front=(from,to,f,y)=>at(add(from,sub(to,from),f),y)
    const plane=(f,y,g,z,colour,t)=>{
      m.quad(front(a,d,f,y),front(b,c,f,y),front(b,c,g,z),front(a,d,g,z),colour,t,len/2.27,(g-f)*reach/1.86)
    }
    m.wall(a,b,top-.057,h-top+.057,s.edge,T.slab)
    if(s.work)plane(0,h,1,l,s.roof,skin)
    else{
      const bend=h-rise*.86
      plane(0,h,.69,bend,s.roof,skin)
      plane(.69,bend,1,l,s.roof,skin)
      const valley=front(a,d,.69,bend+.012),ridge=scale(s.roof,1.12)
      n.beam(at(a,h),valley,.061,ridge,skin,6,.048)
      n.beam(valley,at(d,l+.012),.048,ridge,skin,6,.042,true)
    }
    plane(0,h-drop,1,l-drop,fascia,soffit)
    m.wall(d,c,l-drop,drop,s.roof,skin,span/1.74,.072)
    n.wall(d,c,l-drop-.064,.064,fascia,s.work?T.slab:T.wood,span/2,.066)
    if(!s.work){
      const count=Math.max(2,Math.round(span/.328)),into=unit(sub(d,add(a,u,reach)))
      for(let i=0;i<count;i++){
        const pos=add(d,u,span*(i+.5)/count)
        n.panel(add(pos,into,.012),u,l-drop-.064,.086,.068,s.wood,T.woodwork)
        n.flat(add(pos,into,-.066),u,l-drop-.063,.086,.155,s.wood,T.wood)
      }
    }
  })
}

// One plane per side survives into the skyline above the flat terrace.
export function courtOutline(p,s,top,point,indices){
  roofEdges(p,s,top,(a,b,c,d,h,l)=>{
    const i=point(a,h,s.roof),j=point(b,h,s.roof),k=point(c,l,s.roof),v=point(d,l,s.roof)
    indices.push(i,j,k,k,v,i)
  })
}
