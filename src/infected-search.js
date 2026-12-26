import {add,clamp,dist,dist2,dot,facing,hash,heading,lerp,nearest,normal,roll,sub,TAU,turn,unit} from './geo.js'
import {streetGoal} from './floor-path.js'

// An upstairs report or an impact inside a shop can survive its source
// leaving the room. Keep the objective's entrance and floor independent
// of the current occupant. Door changes still invalidate the route.
const addresses=new WeakMap(),outside={room:null,building:null}
export function clueRoute(g,z){
  if(z.metro)return
  const p=z.memory||z.rally,y=z.memoryY??z.rallyY
  if(z.force&&!p||p&&p[0]===g.p[0]&&p[1]===g.p[1]&&Math.abs(y-g.y)<.36)return
  if(!p||y==null||!z.force&&z.alert<=0)return outside
  const previous=addresses.get(z)
  if(previous?.p===p&&previous.y===y&&previous.version===g.navVersion&&previous.space===g.space)return previous
  const room=g.space.room(p,y)
  const building=room?.stairs||room?.pockets?g.space.room(p):null
  const route={p,y,room,building,waypoint:building?streetGoal({room,p,y}):null,version:g.navVersion,space:g.space}
  addresses.set(z,route)
  return route
}

// Keep the existing wave, storey, station and traversal controllers.
// Street searches never need to borrow a survivor's current position.
export function canSweep(g,z,ground){
  return g.mode==='survival'&&!z.force&&!z.metro&&z.floorY==null&&!z.missing&&
    !z.support&&!z.flight&&!z.vault&&!z.descent&&!z.ingress&&
    z.memoryY!=null&&Math.abs(ground-z.memoryY)<=.66
}

// If a door closes across a just-witnessed path, try that leaf before
// making a long trip around the block. Trace back to the observation,
// never to the person now hiding behind the door. Boarded exits, water
// and changes of storey remain the responsibility of the route field.
export function lostAtDoor(g,z,ground,flow){
  if(z.observedAt==null||!z.memory||z.metro||z.force||z.support||z.flight||
    Math.abs(ground-z.memoryY)>.6||dist2(z.p,z.memory)>20**2)return
  const probe={nearest:true}
  const hit=g.space.cast(z.p,ground+1.18,z.memory,z.memoryY+1.12,.069,null,false,false,null,null,probe)
  const wall=probe.wall
  if(!wall?.door||wall.pocket||g.space.blocked.has(wall.door)||flow.crossesWater(z.p,z.memory))return
  const p=nearest(lerp(z.p,z.memory,hit),wall.a,wall.b)
  // A visible neighbouring gap is better than battering a door. Both
  // legs must be open to the actual body, with room to turn at the jamb.
  if(g.space.open.size)for(const d of g.space.nearby(p,'doors',4.6)){
    if(!g.space.open.has(d.id)||g.space.blocked.has(d.id)||d.w<.75||d.metro||
       Math.abs(ground-d.y)>.4||dist2(p,d.p)>4.6**2)continue
    if(g.space.cast(z.p,ground+.82,d.p,d.y+.82,.294)>=.999&&
       g.space.cast(d.p,d.y+.82,z.memory,z.memoryY+.82,.294)>=.999&&
       !flow.crossesWater(z.p,d.p)&&!flow.crossesWater(d.p,z.memory))return
  }
  return {id:wall.door,p}
}

// Look for neighbours already fanning out from this same clue. A warning
// still conveys just one point. Don't recruit sleepers or copy another
// searcher's memory or observed velocity.
function neighbours(space,z,y,bins,key){
  const points=[]
  let count=0
  for(let i=z.i-3;i<=z.i+3;i++)for(let j=z.j-3;j<=z.j+3;j++){
    const bucket=bins[key(i,j)]
    if(!bucket)continue
    for(const a of bucket){
      if(a===z||a.i!==i||a.j!==j||!a.memory||a.hp<=0||a.alert<=0||a.force||
         a.metro||a.floorY!=null||a.support||Math.abs(a.memoryY-y)>.66||
         dist2(a.memory,z.memory)>1||dist2(a.p,z.p)>4.5**2)continue
      if(space.cast(z.p,y+1.2,a.p,y+1.2,.05)<.999)continue
      if(a.search)points.push(a.search)
      if(++count===8)return {points,count}
    }
  }
  return {points,count}
}

// Check the short walk itself. A clear destination on the other side of
// a pond or a low divider is no use. Shorten a sweep at a wall, leaving
// space for the capsule to pivot at the next stop.
function clearLeg(space,z,y,p,roam=false){
  const length=dist(z.p,p)
  if(length<1.2||length>9)return
  const hit=space.cast(z.p,y+.82,p,y+.82,.29)
  if(hit<.999){
    if(length*hit<1.45)return
    p=lerp(z.p,p,hit-.17/length)
    if(!roam&&dist2(p,z.memory)<1.32**2)return
  }
  const steps=Math.ceil(dist(z.p,p)/.45)
  for(let i=1;i<=steps;i++){
    const q=i===steps?p:lerp(z.p,p,i/steps)
    if(!space.get(q)||space.water(q))return
    const floor=space.height(q)
    if(Math.abs(floor-y)>.55||space.solid(q,floor,.3,1.6))return
  }
  return p
}

// A quiet walker has no live target. Let them continue a few metres on
// their own bearing, favouring their old neighbourhood near its edge.
// Use the same measured clearance as a search, only at a new stop. A
// blocked-in actor can wait for a sound instead of grinding into a wall.
export function wanderStreet(space,z,ground,r){
  const radius=z.radius||9
  const gap=dist2(z.p,z.home)
  const yaw=gap>(radius*.73)**2?heading(sub(z.home,z.p)):z.yaw
  const start=yaw+r(-.9,.9),hand=r()<.5?-1:1
  const stride=Math.min(radius,r(2.35,3.91)+.37*(z.wander-4))
  for(let i=0;i<6;i++){
    const arc=i%2?(i+1)/2:-i/2
    const point=add(z.p,facing(start+hand*arc*1.04),i<3?stride:stride*.74)
    if(dist2(point,z.home)>Math.max(radius*radius,gap))continue
    const p=clearLeg(space,z,ground,point,true)
    if(p)return p
  }
  return z.p.slice()
}

// The ordinary field and climbing controller get first choice. If the
// clue is sealed behind permanent masonry, look along our own face of
// the wall. Leave breakable doors, windows and camp defences to bash().
function wallFace(space,z,y,sliding){
  const probe={nearest:true}
  space.cast(z.p,y+.86,z.memory,y+.86,.264,null,false,false,null,null,probe)
  const s=probe.wall
  if(!s||s.door||s.entity||s.glazing||s.fence||s.h<1.8||dist2(s.a,s.b)<2.25)return
  const foot=nearest(z.p,s.a,s.b)
  if(dist2(foot,z.p)>(s.r+1.32)**2)return
  // A short diversion may be rounding a corner or finding a door.
  // Only interrupt a moving listener on a long uninterrupted face.
  if(sliding&&(dist2(foot,s.a)<5**2||dist2(foot,s.b)<5**2))return
  if(space.nearby(z.p,'doors',sliding?5:1.85).length)return
  const out=unit(sub(z.p,foot)),along=normal(out)
  const centre=add(nearest(z.memory,s.a,s.b),out,s.r+.81)
  if(dist2(centre,z.p)>4.5**2)return
  return {centre,along,offset:dot(sub(z.p,centre),along)}
}

// A person who stepped behind a wall may be just around its end. When
// the sighting supplied no usable heading, try the nearest visible edge
// of real cover. One stride past the end opens a new sight line. The
// second point is a direction to check, never a new observation.
function blindCorner(space,z,y){
  let edge,far,best=2.65**2
  space.each(z.memory,2.65,s=>{
    if(s.door||s.entity||s.fence||s.y>y+.3||s.y+s.h<y+1.54||dist2(s.a,s.b)<1.86**2)return
    const a=dist2(z.memory,s.a),b=dist2(z.memory,s.b)
    if(Math.min(a,b)>=best)return
    edge=a<b?s.a:s.b
    far=a<b?s.b:s.a
    best=Math.min(a,b)
  })
  if(!edge)return
  const out=unit(sub(edge,far)),across=normal(out)
  const offset=dot(sub(z.p,edge),across)
  if(Math.abs(offset)<.24)return
  const side=Math.sign(offset)
  const look=add(add(edge,out,-1.34),across,-1.22*side)
  if(space.cast(z.p,y+1.2,look,y+1.2,.045)>.998)return
  const next=add(add(edge,out,1.36),across,-.56*side)
  if(clearLeg(space,z,y,next)!==next)return
  return {next,look}
}

// In a tight pocket, scan back and forth around the clue instead of
// spinning on the spot for the whole alert. A listener already standing
// at its own door has no approach bearing, so give it an individual one.
function scan(z,seed,side){
  if(!z.search)return z.yaw+side*1.25
  const centre=dist2(z.p,z.memory)>.04?heading(sub(z.memory,z.p)):
    dist2(z.p,z.home)>.04?heading(sub(z.p,z.home)):TAU*roll(seed,26)
  return centre+(turn(z.yaw,centre)<0?-1.06:1.06)
}

// A footstep bending through an open door ends at its threshold. From
// just outside, turning sideways can leave the room completely unseen.
// Check one short leg beyond that same opening, whichever side we came
// from. Recheck the leaf and footing on arrival, even after a reload.
function pastThreshold(space,z,ground){
  if(!space.open?.size)return
  for(const f of space.nearby(z.memory,'doors',.08)){
    if(!f.out||!space.open.has(f.id)||space.blocked.has(f.id)||Math.abs(f.y-ground)>.66)continue
    const side=dot(sub(z.p,f.p),f.out)
    if(Math.abs(side)<.18)continue
    const next=clearLeg(space,z,ground,add(f.p,f.out,-Math.sign(side)*1.5))
    if(next)return next
  }
}

const arcs=[0,.46,-.46,.92,-.92,Math.PI/2,-Math.PI/2,2.35,-2.35,Math.PI],ends=[0,Math.PI]
export function searchStreet(space,z,ground,time,bins,key){
  if(z.attack>0||z.stagger>0||z.press||z.reaction||z.notice)return
  const atEdge=z.peek&&z.search&&dist2(z.p,z.search)<.55**2
  if(!atEdge&&z.searchUntil>time&&z.stuck<.42)return
  const d2=dist2(z.p,z.memory)
  if(d2>8**2)return
  // Following masonry sideways still counts as making progress to the
  // locomotion controller. After a sound dies away, check the last
  // bearing before following that wall an entire block in the wrong
  // direction. A witnessed trail still gets its ordinary continuation.
  const listening=!z.search&&!z.seenVelocity&&!z.strideClue&&!z.decoy
  const fading=listening&&z.alert<1.8&&d2>(z.pace*Math.max(0,z.alert-.45))**2
  const sliding=listening&&z.stuck<.76&&d2>1.6**2&&
    (fading||dot(facing(z.yaw),sub(z.memory,z.p))<.18*Math.sqrt(d2))
  const wall=d2>.54**2&&(z.search||z.stuck>=.76||sliding)&&wallFace(space,z,ground,sliding)
  // If walking the last few metres would leave no time for the first
  // glance, check the clearing now. Never extend the deadline or start
  // through an obstacle just because the original sound was loud.
  if(!z.search&&!wall&&d2>(fading?4.2:1.6)**2)return
  const seed=hash(z.id),side=seed&1?1:-1
  const v=z.seenVelocity||z.strideClue,speed=v?Math.hypot(...v):0
  const {points,count}=neighbours(space,z,ground,bins,key)
  // The first searcher gets round the jamb before following the trail.
  // Later arrivals can peel off once they see the clue and the first
  // searcher, rather than fighting to occupy the same half metre.
  const arrival=speed>1?.54:.96
  if(!z.search&&!wall&&d2>arrival**2&&
     (!fading&&!points.length||space.cast(z.p,ground+.82,z.memory,ground+.82,.29)<.999))return
  // One short continuation of the last observed motion. After that,
  // turn across the trail. A noise alone starts a wider listening arc.
  let look=z.yaw+side*(.71+.46*roll(seed,21))
  // Leave wider gaps when a pack fans out in the open. In a confined
  // space the same leg still has to stop on this side of the obstacle.
  let radius=2.21+1.27*roll(seed,22)+(wall?0:Math.max(0,count-2)*.17)
  if(wall){
    look=heading(wall.along)
    radius*=Math.abs(wall.offset)>.9?-Math.sign(wall.offset):side
  }else if(!z.search&&speed>1&&!points.length){
    look=heading(v)
    radius=z.strideClue?clamp(speed*.47,1.65,2.6):clamp(speed*.84,2.14,4.16)
  }else if(z.search&&dist2(z.memory,z.search)>1)look=heading(sub(z.search,z.memory))+side*1.43
  else if(d2>.12){
    // A ring of listeners turns outwards, avoiding a crush through the
    // centre. A lone listener steps past the alarm when it falls silent.
    if(count)look=heading(sub(z.p,z.memory))+side*.22
    else if(z.decoy)look=heading(sub(z.memory,z.p))
  }
  let next,best=-1
  if(listening&&!wall&&!points.length&&z.observedAt==null&&d2<=.96**2)
    next=pastThreshold(space,z,ground)
  if(atEdge&&!points.length)next=clearLeg(space,z,ground,z.peek)
  z.peek=undefined
  if(!z.search&&!wall&&!points.length&&z.observedAt!=null&&
     (speed<=1||space.cast(z.p,ground+.82,add(z.memory,unit(v),2.1),ground+.82,.29)<.88)){
    const corner=blindCorner(space,z,ground)
    if(corner){next=corner.next;z.peek=corner.look}
  }
  if(next)best=Infinity
  // Check the gaps between the first bearings a couple of paces
  // farther out if a clutch of listeners fills the near arc. This
  // second row is only considered at a stop, on crowded open ground.
  const row=wall?ends:arcs,tries=row.length+(!wall&&points.length>=2?14:0)
  for(let i=0;i<tries&&best<2.05**2;i++){
    const j=i-row.length,arc=j<0?row[i]:(j%2?-1:1)*(1+2*(j>>1))*Math.PI/14
    const step=j<0?radius:Math.max(5.7,radius+1.84)
    const p=clearLeg(space,z,ground,add(wall?.centre||z.memory,facing(look+side*arc),step))
    if(!p)continue
    let gap=Infinity
    for(const q of points)gap=Math.min(gap,dist2(p,q))
    if(gap>best){next=p;best=gap}
  }
  // If the only destination is another listener's footprint, turn and
  // scan from here. Re-evaluate when the other shoulders have moved.
  if(best<.72**2)next=undefined
  // Let the existing directional glance lead each change of bearing.
  // Its age, the chosen leg and deadline already survive a checkpoint.
  const bearing=next?heading(sub(next,z.p)):scan(z,seed,side)
  const angle=turn(z.yaw,bearing)
  const duration=Math.max(.11+Math.abs(angle)/5.8,.39+.23*roll(seed,23))
  // A crowd may all hear the last pulse on the very same tick. Vary
  // the start even when everyone needs the full half-turn.
  const delay=count>1?.025+.19*roll(seed,25):.036+.12*roll(seed,24)
  z.notice={bearing,side:Math.abs(angle)<.1?side:Math.sign(angle),duration,age:-delay}
  z.search=next||z.p.slice()
  z.searchUntil=time+duration+delay+.37+dist(z.p,z.search)/clamp(z.pursuit,.5,1.45)
  z.seenVelocity=z.strideClue=undefined
}
