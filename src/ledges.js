import {terrainField} from './habitat.js'
import {SIZE,HALF,dist2,gridHash,roll,random,scale,add,at,dir,normal,basis,noise,prevailingWind,inShape,inside,segDist2,width,pad,hits} from './geo.js'
import {T} from './mesh.js'
import {slab} from './talus.js'

// A contact span follows the strike of a resistant bed. A lower broken toe
// grows from the same strike. Reject the entire group at a reservation,
// including the fan of loose fragments on the downhill edge.
const open=new Set(['sand','bare_rock','scree','heath','scrub','grassland','grass','desert','dunes','steppe','savanna','tundra','upland','alpine','taiga'])
const source=['sand','bare_rock','scree','heath','scrub','grassland']
const blocked=f=>f.kind!=='area'||!source.includes(f.tags.natural)||f.fringe||f.formation||f.hydro||f.ghost||f.polder||f.shire
function clear(tile,areas,p,r){
  for(const f of areas){
    const gap=r+(f.kind==='line'?Math.max(width(f.tags)*.5,1)+(f.tags.highway?3.3:1):1.3)
    if(!inside(p,pad(f.box,gap)))continue
    const polygon=f.kind==='area'
    if(f.kind==='point'||polygon&&inShape(p,f))return false
    for(let i=polygon?0:1;i<f.p.length;i++)if(segDist2(p,f.p.at(i-1),f.p[i])<gap*gap)return false
    if(f.holes)for(const ring of f.holes)for(let i=0;i<ring.length;i++)
      if(segDist2(p,ring.at(i-1),ring[i])<gap*gap)return false
  }
  if(tile.solids)for(const s of tile.solids){
    if(segDist2(p,s.a,s.b)<(r+(s.r||0))**2)return false
  }
  return true
}
const corners=[[-.95,-.21],[-.5,-.84],[.57,-.86],[1,.04],[.51,.87],[-.71,.65]]
function block(p,u,length,depth,h,colour,rng){
  const local=basis(p,u)
  const rim=corners.map(([x,z])=>local(x*length*rng(.86,1.03),z*depth*rng(.82,1.04)))
  return {p,rim,h,colour,lean:rng(-.12,.13),cut:rng(.51,.87),seam:rng(.28,.59)}
}
export function ledges(tile){
  const {env,seed,origin:[x,z],box}=tile
  const plan=[]
  if(!open.has(env.biome)||tile.isles||tile.formations?.length||tile.canyons?.some(f=>hits(box,f.box))||
    tile.waterscapes?.some(f=>hits(box,f.box)))return plan
  const dry=env.biome==='desert'||env.biome==='dunes'
  const high=env.biome==='alpine'||env.biome==='upland'
  const select=dry?.53:high?.59:env.biome==='tundra'?.26:.15
  let areas
  const step=32,q={},gradient={}
  const field=tile.habitat??=terrainField(seed,tile.origin)
  for(let j=z-HALF;j<z+HALF;j+=step)for(let i=x-HALF;i<x+HALF;i+=step){
    const hash=gridHash(seed+96263,i/step,j/step)
    if(roll(hash,117)>select)continue
    const rng=random(hash),size=rng(.55,1),r=size*7.5
    const p=[i+r+(step-2*r)*rng(),j+r+(step-2*r)*rng()]
    const [a,b]=p
    field(a,b,q)
    if(q.stone<.28+roll(hash,118)*.57||q.wash>.39)continue
    areas??=tile.fs.filter(blocked)
    if(!clear(tile,areas,p,r))continue
    const dx=field(a+4,b,gradient).stone-field(a-4,b,gradient).stone
    const dz=field(a,b+4,gradient).stone-field(a,b-4,gradient).stone
    const strike=dx*dx+dz*dz>.001?Math.atan2(-dx,dz):prevailingWind(seed)+noise(seed+9575,a/166,b/190)
    const u=dir(strike+rng(-.31,.31)),local=basis(p,u)
    const tone=dry?rng.pick([0x945c42,0x90634a,0xb07650,0x956643]):rng.pick([0x747270,0x716e6b,0x675e56,0x6d6866])
    const h=size*(1.06+q.stone*rng(1.4,high?7.8:5.7))
    const blocks=[block(p,u,size*rng(2.63,4.27),size*rng(1.67,2.87),h,tone,rng)]
    const side=rng()<.5?-1:1
    for(let k=0;k<2;k++){
      const flank=local((k?1:-1)*size*rng(2.25,3.95),side*size*rng(.37,2.07))
      blocks.push(block(flank,u,size*rng(1.54,2.41),size*rng(1.05,1.92),h*rng(.33,.81),scale(tone,rng(.79,1.17)),rng))
    }
    plan.push({p,r,u,blocks,hash})
  }
  return plan
}

// Keep the six contact corners and the plane of the cap in both meshes.
// Each support sinks to its own bed height. A sloping ledge never floats
// on its downhill side. The fine pass adds a recessed mineral seam.
function profile(s,ground){
  const {p,rim,h,lean,cut}=s
  const floor=ground(p),base=rim.map(ground)
  const y=Math.max(floor+h,Math.max(...base)+h*.31)
  const lip=rim.map(([x,z])=>at([p[0]+(x-p[0])*cut,p[1]+(z-p[1])*cut],y+(x-p[0])*lean))
  return {floor,base,lip,top:at(p,y+h*.08)}
}
export function buildLedges(tile,groups){
  const {base:m,near:n}=tile
  const ground=p=>tile.h(p)
  for(const {p,u,r,blocks,hash} of groups){
    const rng=random(hash+6182)
    tile.shadows.push([p,r*.81,r*.48,Math.atan2(u[1],u[0])])
    for(const block of blocks){
      const {rim,colour,h,seam}=block
      const {floor,base,lip,top}=profile(block,ground)
      const low=rim.map((p,i)=>at(p,Math.min(base[i],floor)-.18))
      const layer=(i,t,gap)=>{
        const a=rim[i],b=lip[i],y=Math.max(base[i]+.06,floor+(b[1]-floor)*t)
        return [a[0]+(b[0]-a[0])*gap,y,a[1]+(b[2]-a[1])*gap]
      }
      for(let i=0;i<rim.length;i++){
        const j=(i+1)%rim.length,tint=scale(colour,rng(.82,1.07))
        const s=layer(i,seam,.13),t=layer(j,seam,.13)
        const e=layer(i,seam+.066,.22),f=layer(j,seam+.066,.22)
        m.quad(low[i],s,t,low[j],scale(tint,.84),T.stone)
        m.quad(s,e,f,t,scale(tint,.55),T.stone)
        m.quad(e,lip[i],lip[j],f,tint,T.stone)
        m.tri(lip[i],top,lip[j],scale(tint,1.14),T.stone)
        const y=Math.min(low[i][1],low[j][1])
        tile.solid(rim[i],rim[j],y,Math.max(lip[i][1],lip[j][1])-y)
      }
      // Prevent save recovery, wildlife or a local drop deep inside an
      // otherwise hollow shell. The contact edges still own the outline.
      tile.solid(block.p,block.p,floor-.19,top[1]-floor+.19,null,Math.min(h*.38,.84))
    }
    const v=normal(u)
    for(let k=0;k<9;k++){
      const radius=rng(.09,.53),q=add(add(p,u,r*rng(-.54,.54)),v,r*rng(.35,.68)*(k%2?1:-1))
      const h=radius*rng(.31,.62)
      slab(n,q,ground(q),rng,u,radius,h,scale(blocks[0].colour,rng(.69,1.16)),true,ground)
    }
  }
}
export function skyLedges(plan,origin,ground,vertex,indices,fades){
  const draw=(p,y,c)=>vertex(p[0]-origin[0],y,p[1]-origin[1],c,4)
  for(const group of plan)for(const block of group.blocks){
    const {p,rim,colour}=block
    // Keep neighbouring surveys overlapped by the maximum diagonal
    // camera offset. Only tall, coherent silhouettes reach a kilometre.
    const limit=46+Math.round(Math.min(74,block.h*12))
    if(dist2(p,origin)>(limit*9+325)**2)continue
    const {floor,base,lip,top}=profile(block,ground)
    const cap=draw(p,top[1],scale(colour,1.04))
    if(fades)fades.push([cap,1+2*rim.length,limit])
    for(let i=0;i<rim.length;i++){
      draw(rim[i],Math.min(floor,base[i])-.24,scale(colour,.57))
      draw([lip[i][0],lip[i][2]],lip[i][1],colour)
    }
    for(let i=0;i<rim.length;i++){
      const a=cap+1+2*i,b=cap+1+2*((i+1)%rim.length)
      indices.push(a,a+1,b,b,a+1,b+1,a+1,cap,b+1)
    }
  }
}
