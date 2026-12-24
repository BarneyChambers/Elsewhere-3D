import {add,at,dist,hash,lerp,middle,mix,nearest,normal,roll,scale,sub,unit} from './geo.js'
import {T} from './mesh.js'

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
  // Heavy string course, a shallow drip groove and a slightly hogged
  // coping. The capping stones project a little past both wall faces.
  strip(0,0,.046,.058,stone)
  strip(.046,.058,.046,.139,cap)
  strip(.046,.139,-.024,.153,scale(stone,.76))
  strip(-.024,.153,-.024,.831,stone,T.limestone)
  strip(inner,.831,inner,0,scale(stone,.94),T.limestone)
  strip(-.024,.831,.023,.855,scale(stone,.61))
  strip(.023,.855,.023,.936,cap)
  strip(.023,.936,-.017,.978,cap)
  strip(-.017,.978,-.265,.978,cap)
  strip(-.265,.978,-.293,.94,cap)
  strip(-.293,.94,-.293,.851,cap)
  strip(-.293,.851,inner,.831,scale(stone,.65))
  // Keep the joints in world metres, even if the atlas has split one
  // continuous lane into many short line segments.
  const pitch=.654+.181*roll(seed,side)
  for(let j=Math.ceil(distance/pitch);j*pitch<distance+length;j++){
    const t=(j*pitch-distance)/length,w=.008/length
    const tone=roll(seed,j*3+side)<.35?0x68614c:0x77705c
    n.quad(p(t-w,-.017,.981),p(t+w,-.017,.981),p(t+w,-.265,.981),p(t-w,-.265,.981),tone,T.slab)
    for(const d of [.026,-.296]){
      n.quad(p(t-w,d,.858),p(t+w,d,.858),p(t+w,d,.933),p(t-w,d,.933),tone,T.slab)
    }
    if(roll(seed,j*91+side)>.72&&length>.81&&t>.22&&t<.78){
      const l=.113/length
      n.quad(p(t-l,-.018,.831),p(t+l,-.018,.831),p(t+l,-.018,.578),p(t-l,-.018,.578),0x63654a,T.grime)
    }
  }

  // Close the courses at their terminals. The recessed end blocks are
  // independent of which sector draws the preceding or following span.
  const post=(t,h)=>{
    const q=atEdge(i-1+t,-.103)
    const u=unit(sub(b,a))
    m.box(q,h-.043,.372,1.026,.328,stone,T.limestone,u)
    m.box(q,h+.954,.437,.104,.384,cap,T.dressedStone,u)
    n.box(q,h+.911,.408,.044,.363,scale(stone,.79),T.dressedStone,u)
  }
  if(i===1&&!(plan.surface.openEnds&1))post(0,y)
  if(i===path.length-1&&!(plan.surface.openEnds&2))post(1,z)
  tile.solid(atEdge(i-1,-.111),atEdge(i,-.111),Math.min(y,z)-slab,1.07+slab+Math.abs(z-y),null,.145)
}
