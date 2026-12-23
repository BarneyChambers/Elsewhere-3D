import {T} from './mesh.js'
import {at,add,sub,unit,dir,dist,dist2,hash,scale,segDist2,TAU,clamp} from './geo.js'

const bronze=0x536c5d,light=0xd3c3a1,patina=0x42584d,ochre=0xb29461
function centerpiece(m,p,y,r,seed,artwork){
  const k=clamp(r*.25,.47,1.28)
  const tier=(h,d,a,b,c,t=T.slab,n=16)=>m.pole(p,y+k*h,k*d,k*a,c,t,n,k*b)
  tier(-.12,.39,1.56,1.45,light)
  tier(.27,.085,1.38,1.4,ochre,T.metal)
  tier(.35,.41,1.23,.81,0x9e9786)
  tier(.72,.16,.93,.93,light)
  tier(.88,.49,.79,.66,patina,T.metal,12)
  tier(1.34,.42,.76,1.43,bronze,T.metal,24)
  tier(1.735,.112,1.46,1.46,ochre,T.metal,24)
  tier(1.827,.044,1.347,1.347,0x477270,T.water,24)
  if(!artwork){
    tier(1.85,1.09,.33,.18,bronze,T.metal)
    tier(2.76,.29,.22,.79,bronze,T.metal)
    tier(3.02,.109,.794,.81,ochre,T.metal)
    tier(3.1,.44,.167,.04,bronze,T.metal)
    return
  }
  // The source includes a sculpture in the centre of the larger basins.
  // A dismantled armillary sphere on a turned bronze stem.
  tier(1.83,.97,.41,.23,bronze,T.metal)
  tier(2.646,.097,.43,.47,ochre,T.metal)
  const phi=(seed%73)*TAU/73
  for(let i=0;i<3;i++){
    const u=dir(phi+i*1.27),v=dir(phi+i*1.27+Math.PI/2)
    const theta=i===2?.36:1.07+.283*i
    const radius=k*(1.18-i*.128)
    const point=a=>at(add(add(p,u,Math.cos(a)*radius),v,Math.cos(theta)*Math.sin(a)*radius),
      y+3.709*k+Math.sin(theta)*Math.sin(a)*radius)
    for(let j=0;j<22;j++){
      if(i===1&&j>14&&j<17)continue
      m.beam(point(j*TAU/22),point((j+1)*TAU/22),k*(i===2?.062:.039),i===2?ochre:bronze,T.metal,4)
    }
  }
  tier(2.49,2.63,.043,.024,ochre,T.metal,6)
  tier(3.35,.25,.108,.382,ochre,T.metal,10)
  tier(3.59,.26,.382,.365,0x936b42,T.metal,10)
  tier(3.84,.237,.365,.082,ochre,T.metal,10)
}

export function fountain(tile,p,f,monument=null,basin=null){
  const seed=hash(f.id,tile.seed),point=f.kind==='point'
  const ring=point?Array.from({length:20},(_,i)=>add(p,dir(TAU*i/20),2.38)):f.p
  const m=tile.base,y=tile.h(p),top=y+.635
  const radius=Math.sqrt(Math.min(...ring.map((a,i)=>segDist2(p,a,ring[(i+1)%ring.length]))))
  if(radius<.5)return
  const inset=(q,d)=>add(q,unit(sub(p,q)),d)
  const reach=Math.min(.41,radius*.18)
  const wall=ring.map(q=>inset(q,reach))
  const simple=ring.every(q=>dist(p,q)-radius<.13)
  let last=0,ports=0
  for(let i=0;i<ring.length;i++){
    const j=(i+1)%ring.length,a=ring[i],b=ring[j],u=wall[i],v=wall[j]
    const w=dist(a,b)
    const c=scale(light,.88+.036*((i*13+seed)%5))
    m.wall(a,b,y-.21,.78,0x97917e,T.slab)
    m.wall(u,v,top-.24,.236,0x726856,T.slab)
    const outside=inset(a,-.076),other=inset(b,-.076)
    m.wall(outside,other,top-.153,.153,c,T.slab)
    m.quad(at(outside,top),at(other,top),at(v,top),at(u,top),c,T.slab,w/2,.29)
    m.beam(at(a,top-.214),at(b,top-.214),.048,0x615f51,T.slab,4)
    if(!simple)tile.solid(a,b,y-.18,.814,null,.063)
    // Leave the rim within the player's reach at any approach angle.
    if(i===0||last>=3.14){
      const id=ports===0?f.id:f.id+'/rim/'+ports
      tile.fixtures.push({id,p:a,y:top,type:'water',name:'Collect water'})
      last=0;ports++
    }
    last+=w
  }
  tile.solid(p,p,y-.19,.824,null,radius+(simple?.067:-.148))
  const art=!point&&tile.fs.some(q=>q.tags.tourism==='artwork'&&q.kind==='area'&&dist2(p,q.p[0])<radius*radius)
  m.poly(wall,top-.141,0x477873,T.pool)
  if(monument)monument(tile,p,top-.142)
  else{
    if(basin&&!art)basin(tile,p,top-.142,radius)
    else centerpiece(m,p,top-.142,radius,seed,art)
    tile.solid(p,p,y,art?5.14:2.22,null,Math.min(radius*.48,1.42))
  }
  tile.shadows.push([p,radius*1.12,radius*1.1,0])
}
