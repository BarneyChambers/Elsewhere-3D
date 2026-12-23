import {add,at,clip,dist,dot,hash,lerp,mix,normal,pad,bounds,roll,scale,sub,unit} from './geo.js'
import {T} from './mesh.js'
import {stationKit} from './underworld-station.js'
import {buildBranch} from './underworld-branch.js'
import {rollingStock} from './underworld-train.js'
import {boreSection} from '../Elsewhere/src/railway-survey.js'

// A stopped works or rescue car fits clear of both bends, at least one
// section beyond either portal. Grade is constrained across the whole car
// so the flat door sills stay within one step of the running line.
export function strandedCar(t,path){
  const seed=hash(t.id+'/relief'),count=path.length-3
  if(count<1||roll(seed)>.32)return
  const first=Math.floor(roll(seed,1)*count)
  for(let n=0;n<count;n++){
    const i=2+(first+n)%count
    const a=path[i-1],b=path[i],span=dist(a,b)
    if(t.branch?.i===i&&t.branch.portals.some(g=>Math.abs(g.t-.5)*span<13))continue
    if(span<23||Math.abs(t.heights[i]-t.heights[i-1])>span*.011)continue
    const u=unit(sub(b,a)),y=(t.heights[i]+t.heights[i-1])/2
    const level={u,y,line:t.line,open:[true,true],next:[null,null]}
    const history=roll(seed,2)<.48?'checkpoint':roll(seed,3)<.56?'fire':'evacuation'
    const station={id:t.id+'/relief',centre:lerp(a,b,.5),lines:[t.line],platforms:[level],
      history,name:'OUT OF SERVICE',style:'steel',capacity:650}
    return {i,station,level}
  }
}

// The track bed is the zero of every section. At a bend both adjoining
// runs end on the same bisector, including the rails and cable racks.
function joint(path,i,v){
  if(!i||i===path.length-1)return v
  const left=normal(unit(sub(path[i],path[i-1])))
  const right=normal(unit(sub(path[i+1],path[i])))
  const n=unit(add(left,right)),d=Math.max(.6,dot(n,v))
  return [n[0]/d,n[1]/d]
}
const materials={brick:[0x985943,T.brick],rock:[0x76716b,T.stone],bored:[0x676968,T.precast],
  concrete:[0x918e83,T.concrete],box:[0xa79b87,T.slab]}

function segment(tile,t,profile,seed,index,a,b,va,vb,y,z,u,occupied,open=0,split=false){
  const {base:m,near:n}=tile,len=dist(a,b)
  const start=(x,h)=>at(add(a,va,x),y+h),end=(x,h)=>at(add(b,vb,x),z+h)
  const [colour,material]=materials[t.lining]??materials.bored
  const grime=.82+.14*roll(seed,index)+.06*Math.sin(index*.421)
  const stripe=parseInt(t.line.colour.slice(1),16),bay=index%5
  const bed=t.lining==='brick'||t.lining==='rock'?T.gravel:T.slab
  m.quad(start(5,0),end(5,0),end(-5,0),start(-5,0),0x605850,bed,len/2,5,[0,1,0])
  for(let k=1;k<profile.length;k++){
    let from=profile[k-1],to=profile[k]
    // On the cut side retain the vault above the portal spring line.
    if(open&&from[0]*open>0&&to[0]*open>0){
      if(Math.max(from[1],to[1])<=2.54)continue
      if(from[1]<2.54)from=lerp(from,to,(2.54-from[1])/(to[1]-from[1]))
      if(to[1]<2.54)to=lerp(to,from,(2.54-to[1])/(from[1]-to[1]))
    }
    m.quad(start(...from),start(...to),end(...to),end(...from),scale(colour,grime),material,dist(from,to)/2,len/2)
    if(t.lining!=='rock'||!bay)n.beam(start(...from),start(...to),t.lining==='box'?.18:.076,0x554d47,T.metal,5)
  }
  const point=(offset,f=.5)=>lerp(add(a,va,offset),add(b,vb,offset),f)
  const altitude=f=>mix(y,z,f)
  for(const s of [-1,1]){
    const track=2.8*s
    for(const rail of [track-.718,track+.718]){
      m.beam(start(rail,.132),end(rail,.132),.063,0x928676,T.metal,5)
      n.beam(start(rail,.083),end(rail,.083),.072,0x61493a,T.rust,4)
    }
    // Far views keep the running rails. Sleepers belong to the near batch.
    const count=Math.ceil(len/.76)
    for(let i=0;i<count;i++){
      const f=(i+.5)/count
      n.flat(point(track,f),u,altitude(f)+.048,.225,2.45,bed===T.gravel?0x493c32:0x8b8272,bed===T.gravel?T.wood:T.concrete)
    }
    m.quad(start(4.14*s,.085),end(4.14*s,.085),end(4.97*s,.085),start(4.97*s,.085),0x82796b,T.treadPlate,len,1,[0,1,0])
    n.beam(start(4.08*s,.018),end(4.08*s,.018),.085,0x272627,T.drain,4)
    if(s===open)continue
    for(const h of [.61,.77,1.83])n.beam(start(4.82*s,h),end(4.82*s,h),h>1?.094:.041,
      h>1?0x8a604a:0x292e34,h>1?T.rust:T.metal,6)
    n.box(point(4.86*s,.14),altitude(.14)+.49,.11,1.52,.18,0x64625f,T.metal,u)
    if(t.lining==='bored'||t.lining==='brick'){
      // Curved enamel repairs on the spring line of the older cast rings.
      for(const edge of [.32,1.34]){
        const x=4.965*s
        m.quad(start(x,edge),start(x,edge+.105),end(x,edge+.105),end(x,edge),stripe,T.enamel,len/2,1)
      }
    }
    if(split)continue
    if(s===-1&&bay===2){
      const box=point(-4.67,.56),level=altitude(.56)
      n.box(box,level+1.1,.9,.69,.27,0x504e48,T.rust,u)
      n.box(point(-4.51,.56),level+1.21,.73,.43,.06,0x282c29,T.louver,u)
      for(let i=0;i<3;i++){
        const x=.47+i*.07
        n.beam(at(point(-4.65,x),altitude(x)+1.1),at(point(-4.65,x+.014),altitude(x+.014)+.61),.037,0x1d2528,T.metal,5)
      }
    }
    if(s===1&&roll(seed,index+206)<.44){
      const end=point(4.41,.73)
      n.beam(start(4.81,1.84),at(point(4.21,.49),altitude(.49)+1.21),.027,0x221e1d,T.metal,4)
      n.beam(at(point(4.21,.49),altitude(.49)+1.21),at(end,altitude(.73)+1.49),.027,0x221e1d,T.metal,4)
      n.beam(at(end,altitude(.73)+1.49),at(point(4.81,1),altitude(1)+1.84),.027,0x221e1d,T.metal,4)
    }
  }
  if(open||split)return
  const p=point(4.53),h=altitude(.5)
  if(!(index%2)){
    const off=roll(seed,index+351)<.19
    m.box(p,h+2.31,1.61,.138,.22,0x423e3c,T.metal,u,true)
    m.box(point(4.46),h+2.26,1.35,.099,.144,off?0x504d49:0xffde9f,off?T.grime:T.light,u,true)
    if(!off)tile.lights.push({p:point(4.18),y:h+2.28,kind:'strip',metro:true,flicker:bay===2,ink:0xffc383})
  }
  if(index%9===3){
    const label=t.line.ref+'   /   '+String(index).padStart(3,'0')
    m.box(point(-4.71),h+1.06,2.42,.61,.08,stripe,T.enamel,u)
    tile.label(point(-4.65),u,h+1.14,2.16,.39,label,stripe,1,{glow:true,ink:0xfff3b4})
  }
  if(!occupied&&index%11===4){
    const signal=point(-3.98)
    tile.lights.push({p:point(-3.8),y:h+2.13,metro:true,signal:true,kind:'beacon',ink:0xff1408})
    m.pole(signal,h,1.75,.054,0x4c5351,T.metal)
    m.box(signal,h+1.51,.24,.94,.39,0x222726,T.metal,u)
    for(const s of [-1,1])for(let k=0;k<3;k++){
      n.beam(at(signal,h+1.68+k*.277),at(add(signal,u,s*.151),h+1.68+k*.277),
        .114,k===2?0xe14524:0x343533,k===2?T.light:T.dark,8,.102,true)
    }
  }
  // Drainage failures run across several bays. Loose material stays
  // against one wall, leaving the middle service path open in both directions.
  if(roll(seed,Math.floor(index/4)+392)<.21||index%11===4){
    m.quad(start(3.86,.058),end(3.86,.058),end(-4,.058),start(-4,.058),0x466063,T.pool,len/3,3,[0,1,0])
    for(let i=0;i<6;i++){
      const f=roll(seed,index*11+i)
      n.box(point(-4.15+f*.56,f),altitude(f)+.04,.42,.11+.4*f,.49,0x706258,T.stone,normal(u))
    }
  }
  // Two separate groups between the existing luggage bays. Stagger them
  // along the grade, leaving the mouths of service passages unobstructed.
  if(!occupied&&len>3.6&&(index%13===1||index%13===10)){
    const id=t.id+'/pack'+index,spots=[],n=4+Math.floor(roll(seed,index+915)*4)
    for(let i=0;i<n;i++){
      const row=Math.floor(i/2),side=i%2?1:-1
      const f=.17+.21*row+.06*roll(seed,13*index+i)
      const offset=side*(.84+roll(seed,19*index+i)*2.31)
      spots.push({p:point(offset,f),y:altitude(f),kind:'pack'})
    }
    tile.metroSites.push({station:{id},spots})
  }
  if(!occupied&&index%13===6){
    const id=t.id+'/bay'+index
    tile.metroSites.push({station:{id,history:'disused',capacity:12,name:t.line.name,platforms:[]},
      spots:[{kind:'tunnel',p:point(-1.3),y:h},{kind:'tunnel',p:point(1.5),y:h}]})
  }
}

// Supplement the original packs and luggage, leaving occasional clear bays
// between groups. Measure offsets perpendicular to the track
// so each resident on a bend still stands at the surveyed grade.
function trackPack(tile,t,index,a,b,va,vb,y,z,u,occupied){
  const bay=index%13
  // A rescue car suppresses the usual packs and luggage along the whole
  // run. Only the clearance around the car itself needs to stay empty.
  if(!occupied&&(bay===1||bay===6||bay===10||bay===4||bay===9))return
  const id=t.id+'/drift'+index,seed=hash(id),v=normal(u),len=dist(a,b)
  const first=1.1+3.1*Math.abs(dot(va,u)),last=len-1.1-3.1*Math.abs(dot(vb,u))
  const span=last-first
  if(span<.6)return
  const rows=Math.min(3,1+Math.floor((span-.6)/1.5))
  const count=2*rows-Math.floor(roll(seed)*rows)
  const side=roll(seed,1)<.5?1:-1,spots=[]
  for(let slot=0;slot<count;slot++){
    // Leave at least 1.15 m within a rail and vary the rest independently
    // on each side so the group doesn't stand in matching ranks.
    const n=Math.ceil((count-slot%2)/2),slack=(span-1.15*(n-1))/n
    const shift=Math.floor(slot/2)*(1.15+slack)+roll(seed,slot+2)*slack
    const along=roll(seed,14+slot%2)<.5?first+shift:last-shift
    const offset=side*(slot%2?1:-1)*(1.1+2*roll(seed,slot+8))
    const p=add(add(a,u,along),v,offset)
    // A group can straddle two sectors. Own each resident at their feet,
    // keeping the original slot even if their neighbours load later.
    if(tile.owns(p))spots.push({kind:'pack',slot,p,y:mix(y,z,along/len)})
  }
  if(spots.length)tile.metroSites.push({station:{id},spots})
}

export function buildTunnel(tile,f){
  const path=f.p,t=f.underworld,seed=hash(t.id),profile=boreSection(t)
  const box=pad(tile.box,7),wreck=strandedCar(t,path)
  const rail={line:t.line.id,from:t.from,to:t.to}
  if(t.branch)buildBranch(tile,f)
  let serial=0
  for(let i=1;i<path.length;i++){
    const a=path[i-1],b=path[i],len=dist(a,b)
    if(len<.001)continue
    const count=Math.ceil(len/8),offset=serial
    serial+=count
    const visible=clip(a,b,box)
    if(!visible)continue
    const u=unit(sub(b,a)),v=normal(u),va=joint(path,i-1,v),vb=joint(path,i,v)
    const y=t.heights[i-1],z=t.heights[i]
    const front=add(a,u,-.015),back=add(b,u,.015)
    const floor=[add(front,va,-5.05),add(back,vb,-5.05),add(back,vb,5.05),add(front,va,5.05)]
    const occupied=wreck?.i===i
    const holes=occupied?[]:undefined
    if(occupied){
      const kit=stationKit(tile,wreck.station)
      kit.destination=kit.guide.idle
      rollingStock(kit,wreck.level,holes,2.8)
    }
    tile.underground.push({id:t.id,kind:'metro',tunnel:true,rail,p:floor,box:bounds(floor),holes,
      stacked:true,structure:{a,b,start:y,end:z},clearance:t.lining==='box'?4.84:5})
    for(let j=Math.floor(visible[0]*count);j<Math.ceil(visible[1]*count);j++){
      const lo=j/count,hi=(j+1)/count,branch=t.branch?.i===i?t.branch:null
      const cuts=[lo,hi]
      if(branch)for(const {t} of branch.portals)for(const edge of [t-1.5/len,t+1.5/len])
        if(edge>lo&&edge<hi)cuts.push(edge)
      if(cuts.length>2)cuts.sort((a,b)=>a-b)
      for(let k=1;k<cuts.length;k++){
        const r=cuts[k-1],s=cuts[k],mid=(r+s)/2
        if((s-r)*len<.0001)continue
        const open=branch?.portals.some(g=>Math.abs(mid-g.t)*len<1.5)?branch.side:0
        const p=lerp(a,b,r),q=lerp(a,b,s),start=mix(y,z,r),end=mix(y,z,s)
        const left=r===0?va:v,right=s===1?vb:v
        for(const edge of [-1,1]){
          const h=edge===open?2.54:0
          tile.solid(add(p,left,5*edge),add(q,right,5*edge),Math.min(start,end)+h-.2,5.45-h)
        }
        // A relief carriage occupies the middle 16 m of a run.
        // Leave both ends and every side-passage mouth clear.
        if(!tile.explore&&!open&&cuts.length===2&&(!occupied||(Math.abs(mid-.5)-(s-r)/2)*len>=11))
          trackPack(tile,t,offset+j,p,q,left,right,start,end,u,occupied)
        // Never squeeze a sign, junction box or duplicate loot ID into a cut bay.
        if(tile.owns(lerp(p,q,.5)))segment(tile,t,profile,seed,offset+j,p,q,left,right,start,end,u,
          occupied,open,cuts.length>2)
      }
    }
  }
}
