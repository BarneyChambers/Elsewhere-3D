import {add,at,dir,dot,gridHash,inShape,middle,normal,random,scale,sub,surface,TAU} from './geo.js'
import {T} from './mesh.js'
import {riverDepth,riverSample} from './riverbed.js'
import {roadSpace} from './roadside.js'

// Pitch the toe of the bank in metre-scale courses. Sample both ends on
// the actual slope. The centres alone can leave hanging rectangular blocks
// where a house apron lifts the grass just beyond the bridge.
function pitching(tile,p,u,v,r,stone,taper){
  const m=tile.base,width=.421
  const point=(x,z)=>add(add(p,u,x),v,z)
  const ground=(x,z)=>surface(tile.heights,tile.origin,...point(x,z))
  const tint=scale(stone,r(.724,.917)),lip=r(.087,.134)*taper
  const end=x=>{
    const toe=ground(x,-.284),land=ground(x,.163)
    const crown=Math.min(land+.137,ground(x,0)+lip)
    // A slightly battered face, ochre weathering at the cap and a
    // submerged foot. The visible lip remains low enough to step over.
    return [
      at(point(x,-.284),Math.min(toe-.172,crown-.395)),
      at(point(x,-.175),crown-.103),
      at(point(x,-.175),crown-.038),
      at(point(x,-.137),crown),
      at(point(x,.163),crown+.029),
      at(point(x,.163),Math.min(land-.142,crown-.395))
    ]
  }
  const a=end(-width),b=end(width)
  const colours=[scale(tint,.706),scale(tint,.884),tint,scale(tint,1.086),tint]
  for(let j=0;j<5;j++){
    const tex=j===0||j===4?T.limestone:T.dressedStone
    m.quad(a[j],b[j],b[j+1],a[j+1],colours[j],tex,width*2,
      Math.hypot(a[j+1][0]-a[j][0],a[j+1][1]-a[j][1],a[j+1][2]-a[j][2]))
  }
  for(const side of [a,b]){
    m.quad(side[0],side[1],side[4],side[5],scale(tint,.747),T.limestone)
    m.quad(side[1],side[2],side[3],side[4],tint,T.dressedStone)
  }
}

function flags(tile,p,y,flow,r,wet,flowers){
  const m=tile.base,n=tile.near
  const colour=r.pick(wet?[0x73833d,0x8e9445,0x647538]:[0x536a32,0x4e723e,0x749344])
  const h=r(wet?.54:.31,wet?1.11:.63),start=r(0,TAU)
  for(let i=0;i<3;i++){
    const side=dir(start+i*TAU/3)
    m.panel(add(p,side,.078),normal(side),y-.144,.727,h,scale(colour,.95+i*.053),T.weeds)
  }
  // Folded sword leaves. The reed tips lean downstream.
  for(let i=0;i<6;i++){
    const u=dir(start+2.4*i),v=normal(u),k=h*r(.69,1.12)
    const root=add(p,u,.057),bend=add(p,u,k*.142)
    const end=at(add(add(p,u,k*.345),flow,k*.105),y+k*.85)
    const w=r(.015,.031),c=scale(colour,r(.88,1.22))
    const left=at(add(bend,v,-w),y+k*.54),right=at(add(bend,v,w),y+k*.54)
    n.quad(at(add(root,v,-w),y-.098),at(add(root,v,w),y-.098),right,left,c,T.solid)
    n.tri(left,right,end,scale(c,1.17),T.solid)
  }
  if(!flowers)return
  const root=at(p,y-.047),tip=add(p,flow,.057),top=y+1.023*h
  n.beam(root,at(tip,top),.012,scale(colour,1.19),T.solid,3,.007)
  if(wet){
    // Yellow flag iris at the waterline, with three pendant falls.
    for(let j=0;j<3;j++){
      const u=dir(start+j*TAU/3),v=normal(u),centre=add(tip,u,.043)
      const a=at(add(centre,v,-.024),top+.016),b=at(add(centre,v,.024),top+.016)
      n.quad(at(tip,top),a,at(add(tip,u,.079),top-.048),b,0xe4b729,T.solid)
      n.tri(a,b,at(add(tip,u,.018),top+.069),0xfad44a,T.solid)
    }
  }else{
    // Purple loosestrife and pale spikes of meadowsweet on the higher lip.
    const bloom=r.pick([0xa25483,0xa15285,0xd8cfa6])
    n.beam(at(tip,top-.016),at(add(tip,flow,.016),top+.17),.044,bloom,T.solid,5,.009,true)
    n.beam(at(add(tip,flow,-.016),top-.07),at(add(tip,flow,-.089),top+.047),.032,scale(bloom,1.18),T.solid,5,.012,true)
  }
}

// Sample in the bridge frame, not at sector-local intervals. Each cluster
// has a single owner. The actual signed depth rejects dry gravel and deep
// water on meanders, a confluence can't borrow the adjoining stream's bed.
export function bridgeBanks(tile,{surface:{structure:{path},r},shire}){
  if(!tile.riverRows?.length)return
  const {p,seed,stream,flow,stone,outward}=shire
  const cross=dot(flow,outward)
  if(Math.abs(cross)<.52)return
  const clear=roadSpace(tile)
  for(const bank of [-1,1]){
    const v=normal(flow).map(a=>a*bank)
    const edge=add(p,v,shire.width*.5)
    const along=dot(sub(middle(path[0],path.at(-1)),edge),outward)/cross
    const start=add(edge,flow,along)
    const toe=add(add(start,v,.795),flow,-.795*dot(v,outward)/cross)
    const length=5+seed%4
    for(const sign of [-1,1])for(let i=0;i<14;i++){
      const line=add(start,flow,sign*((r+.84)/Math.abs(cross)+i*.848))
      for(let j=-1;j<=1;j++){
        const rnd=random(gridHash(seed,bank*(i+1),sign*(j+2)))
        const wall=j===0&&i<length
        if(!wall&&rnd()<(j===0?.46:.29))continue
        const q=wall?add(toe,flow,sign*((r+.643)/Math.abs(cross)+i*.848)):
          add(add(line,v,.61+1.09*j+rnd(-.43,.43)),flow,rnd(-.34,.34))
        if(!tile.owns(q))continue
        const rise=-riverDepth(tile,q)
        if(!rise||rise<-.212||rise>1.18||!clear(q,.515)||riverSample(tile.riverRows,...q)?.row.id!==stream)continue
        if(tile.blocks.some(f=>f.tags.building&&inShape(q,f)))continue
        const y=surface(tile.heights,tile.origin,...q)
        if(wall&&rise>.031&&rise<.76)pitching(tile,q,flow,v,rnd,stone,i===length-1?.34:i===length-2?.71:1)
        else flags(tile,q,y,flow,rnd,rise<.331,rnd()<.386)
      }
    }
  }
}
