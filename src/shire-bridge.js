import {add,at,dist,hash,lerp,middle,mix,nearest,normal,roll,scale,sub,unit} from './geo.js'
import {norm,T} from './mesh.js'

// The atlas selects real crossings of local streams. The ordinary channel
// survey supplies orientation, stage and width, including for oblique roads.
export function shireCrossing(f,channel){
  const t=f.tags
  if(t['elsewhere:village']!=='english'||t['bridge:material']!=='stone'||!t.bridge||!t.highway||t.railway)return
  const {row,width,level}=channel
  const start=f.p[0],end=f.p.at(-1),anchor=[row.x,row.z],river=[row.dx,row.dz]
  const p=nearest(middle(start,end),anchor,add(anchor,river))
  const seed=hash(f.id+'/parish bridge')
  const stone=[0xb7a589,0xafa18a,0xb9aa88,0xafa08a,0xa79c85][seed%5]
  return {seed,stone,cap:scale(stone,1.105),level,width,p,flow:unit(river),outward:normal(unit(sub(end,start))),stream:row.id}
}

// A continuous, lightly weathered coping. Cut the shallow mortar joints
// into the section itself. Thin strips on top of a continuous block
// shimmer when viewed from the far bank, particularly along the drip.
const coping=[
  [-.024,.831,.981,-.19],[.009,.852,.964,-.22],[.009,.933,.985,.16],
  [-.027,.978,.355,.935],[-.245,.978,-.355,.935],
  [-.278,.933,-.985,.16],[-.278,.852,-.964,-.22],[-.246,.831,-.981,-.19]
]

function copingCourse(m,p,u,v,grade,side,distance,length,seed,cap){
  const pitch=.654+.181*roll(seed,side)
  let previous
  const ring=x=>{
    const t=(x-distance)/length,start=m.n
    const j=Math.round(x/pitch),groove=Math.max(0,1-Math.abs(x-j*pitch)/.021)
    const age=roll(seed,Math.floor(x/pitch)*73+side)
    const colour=scale(cap,mix(.93+.09*age,.78,groove))
    for(const [d,h,out,up] of coping){
      const q=h===.831?p(t,d,h):p(t,d-.006*out*groove,h-.006*up*groove)
      const n=norm([side*out*v[0]-grade*up*u[0],up,side*out*v[1]-grade*up*u[1]])
      m.vertex(q,n,x,h+d,T.dressedStone,colour)
    }
    if(previous!==undefined){
      for(let k=0;k<coping.length-1;k++){
        const a=(side>0?previous:start)+k,b=(side>0?start:previous)+k
        m.indices.push(a,b,b+1,a,b+1,a+1)
      }
    }
    previous=start
  }
  ring(distance)
  for(let j=Math.floor(distance/pitch);j*pitch<distance+length+.021;j++){
    for(const gap of [-.021,0,.021]){
      const x=j*pitch+gap
      if(x>distance+.0001&&x<distance+length-.0001)ring(x)
    }
  }
  ring(distance+length)
}

// The public path, slope and lane width remain on the shared road mesh.
// Follow each mitre on both sides, from the flagstones to the sloping cap.
export function stoneParapet(tile,plan,sides,i,side,distance){
  const {surface:{r,slab,structure:{path,heights},vault},shire,sidewalk,half}=plan
  const {stone,cap,seed}=shire
  const m=tile.base,n=tile.near
  const a=path[i-1],b=path[i],y=heights[i-1],z=heights[i],length=dist(a,b)
  const atEdge=(j,d)=>add(path[j],sides[j],side*(r+d))
  const p=(t,d,h)=>at(lerp(atEdge(i-1,d),atEdge(i,d),t),mix(y,z,t)+h)
  const inner=-.246
  const strip=(d,h,e,k,c,tex=T.dressedStone,mesh=m)=>{
    const run=Math.hypot(e-d,k-h)
    const first=side>0?0:1
    mesh.quad(p(first,d,h),p(1-first,d,h),p(1-first,e,k),p(first,e,k),c,tex,length,run,null,
      side>0?distance:-distance-length,h)
  }
  if(!vault)strip(0,-slab,0,0,stone,T.limestone)
  if(sidewalk){
    strip(inner,.071,half-r,.071,scale(stone,.95),T.paving)
    strip(half-r,.071,half-r,0,stone)
  }
  // The weathered string course follows the same mitres as the road.
  strip(0,0,.029,.043,stone)
  strip(.029,.043,.029,.126,scale(cap,.971))
  strip(.029,.126,-.024,.161,stone)
  strip(-.024,.161,-.024,.831,stone,T.limestone)
  strip(inner,.831,inner,0,scale(stone,.94),T.limestone)
  const u=unit(sub(b,a))
  copingCourse(m,p,u,normal(u),(z-y)/length,side,distance,length,seed,cap)

  // Close the courses at their terminals. The recessed end blocks are
  // independent of which sector draws the preceding or following span.
  const post=(t,h)=>{
    const q=atEdge(i-1+t,-.103)
    m.box(q,h-.043,.372,1.026,.328,stone,T.limestone,u)
    m.box(q,h+.954,.437,.104,.384,cap,T.dressedStone,u)
    n.box(q,h+.911,.408,.044,.363,scale(stone,.79),T.dressedStone,u)
  }
  if(i===1&&!(plan.surface.openEnds&1))post(0,y)
  if(i===path.length-1&&!(plan.surface.openEnds&2))post(1,z)
  tile.solid(atEdge(i-1,-.111),atEdge(i,-.111),Math.min(y,z)-slab,1.07+slab+Math.abs(z-y),null,.145)
}
