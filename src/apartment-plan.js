import {apartmentBlock,flatBrief} from '../Elsewhere/src/installation.js'
import {byPlacementScore} from './room-runs.js'
import {add,normal,sub,dot,dist2} from './geo.js'
import {floorSpace,item,overlap} from './interior-space.js'
import {framedOpening} from './pocket-doors.js'
import {flatFittings} from './apartment-fittings.js'

// Work from real glazing. Project every level into the same inward-facing
// wall frame so that a different sill height cannot move a vertical pipe.
// Use the full width of a solid pier before proposing a narrower flat.
const wall=.105,lining=.135
function piers(site,edge){
  const {room}=site
  const {a,u,len,wall:index}=edge,blockers=[]
  const forward=dot(room.walls[index].u,u)>0
  function keep(cuts,reverse){
    for(const c of cuts){
      const x=reverse?len-c.x:c.x
      blockers.push({lo:x-c.w/2-.17,hi:x+c.w/2+.17,door:c.door})
    }
  }
  keep(edge.cuts,false)
  for(const level of room.stairs.windows||[])if(level?.[index])keep(level[index],!forward)
  // On upper floors reserve the vertical line of the street entry as
  // well, where the ground floor cut may replace an entire shop window.
  const street=sub(site.origin,a)
  if(Math.abs(dot(street,normal(u)))<.12){
    const x=dot(street,u)
    blockers.push({lo:x-.97,hi:x+.97,door:true})
  }
  const spans=[],doors=[]
  let stop=lining
  for(const c of blockers.sort((a,b)=>a.lo-b.lo)){
    if(c.door)doors.push(c)
    if(c.lo>stop+.018)spans.push([stop,c.lo])
    stop=Math.max(stop,c.hi)
  }
  if(stop<len-lining)spans.push([stop,len-lining])
  const marks=spans.map(([l,h],i)=>i===0&&l<.14?l:h>len-.14?h:(l+h)/2)
  return {marks,doors}
}

function availableBay(site,edge,start,end,d,params){
  const {a,u}=edge,v=normal(u),w=end-start
  const inset=site.room.holes?.length?.031:lining
  const p=add(add(a,u,(start+end)/2),v,inset+d/2)
  const foot=item('flat',p,u,w,d,site.ceiling)
  if(!site.fits(foot,.026))return
  const door=add(add(a,u,end-wall-framedOpening/2),v,inset+d-wall/2)
  const passage={p:door,u,w:1.16,d:2.031,entrance:door}
  if(!site.fits(passage))return
  // Keep a full landing clear beyond the leaf. Do not count a gap in
  // the stair or the next apartment as part of its public approach.
  let porch
  for(const width of [params.clear,1.315,1.045]){
    const f={p:add(door,v,width/2+wall/2),u,w:1.24,d:width}
    if(site.fits(f,.035)){porch=f;break}
  }
  if(!porch)return
  return {foot,door,passage,porch}
}

// A course is a set of adjacent bays along a real wall. Weighted interval
// scheduling compares e.g. a studio and a family home against two medium
// homes. Retain a shallower alternative where a stair cuts into the row.
function courses(site,params){
  const result=[]
  for(const edge of site.walls){
    if(edge.court||edge.inner||!edge.cuts.length||edge.len<6)continue
    const {marks,doors}=piers(site,edge),bays=[]
    const parallel=Math.abs(dot(site.front,edge.u))>.71
    const roomSpan=parallel?site.depth:site.width
    const ideal=(roomSpan-params.clear)/2-lining
    const max=Math.min(10.6,Math.max(params.depth,ideal))
    for(let j=1;j<marks.length;j++)for(let i=j-1;i>=0;i--){
      const start=marks[i]+(i?.02:0),end=marks[j]-(j<marks.length-1?.02:0)
      const w=end-start
      if(w<5.72)continue
      if(w>13.65)break
      if(doors.some(c=>c.lo<end&&c.hi>start))break
      const windows=edge.cuts.filter(c=>!c.door&&c.x-c.w/2>start+.153&&c.x+c.w/2<end-.153)
      if(!windows.length)continue
      const slot=edge.wall+'/'+Math.round(start*100)+'-'+Math.round(end*100)
      const splits=marks.slice(i+1,j).map(a=>a-start)
      const depths=[max,ideal,params.depth,params.depth-.86,6.65,6.13,5.69]
        .filter(x=>x>=5.68&&x<=max).sort((a,b)=>b-a)
      let last=Infinity
      for(const d of depths){
        if(last-d<.29)continue
        const bay=availableBay(site,edge,start,end,d,params)
        if(!bay)continue
        last=d
        const value=w*d*(1-Math.abs(w-params.facade)*.039)*(parallel?.971:1)
        bays.push({...bay,i,j,slot,splits,wall:edge.wall,glazing:windows.length,points:Math.round(value*100)})
      }
    }
    if(bays.length)result.push({n:marks.length,bays})
  }
  return result
}

function bestRow(site,rows){
  let best=0,winner
  for(const row of rows){
    const values=new Int32Array(row.n),choice=[]
    const {bays}=row
    let k=0
    for(let j=1;j<row.n;j++){
      values[j]=values[j-1]
      while(k<bays.length&&bays[k].j===j){
        const bay=bays[k++],value=values[bay.i]+bay.points
        if(bay.spent||value<=values[j])continue
        if(!site.free(bay.foot,.026)||!site.free(bay.passage)||!site.free(bay.porch,.035)){
          bay.spent=true
          continue
        }
        values[j]=value
        choice[j]=bay
      }
    }
    if(values[row.n-1]<=best)continue
    best=values[row.n-1]
    winner=[]
    for(let j=row.n-1;j;){
      if(choice[j]){winner.unshift(choice[j]);j=choice[j].i}
      else j--
    }
  }
  return winner
}

// Treat a flat as solid for the public flood. Exact private furniture and
// open pocket leaves are tested separately in the same reusable grid.
function atThreshold(grid,b){
  const {u}=b.foot
  return grid.approach({...b.porch,entrance:b.porch.p})&&
    grid.approach({...b.porch,entrance:add(b.door,normal(u),.78)})
}
function publicWay(site,flats,bay){
  const checks=bay?flats.concat(bay):flats
  if(!site.grid.walk(checks.map(b=>b.foot),[]))return false
  return checks.every(b=>atThreshold(site.grid,b))
}

function offer(site,params,flats,bay){
  const {foot,porch,passage,door,slot}=bay
  const {room}=site
  if(!site.free(foot,.026)||!site.free(passage)||!site.free(porch,.035)||
    flats.some(f=>overlap(f.porch,foot,.035))||!publicWay(site,flats,bay))return
  const {p,u,w,d}=foot
  const unit=room.id+'/flat/'+slot
  const brief=flatBrief(params,room.brief,slot,w,d)
  // In the principal flat keep the activity that the atlas already
  // assigned to this floor. Later occupants have their own pursuits.
  if(!flats.length)brief.activity=room.brief.activity
  const letter=String.fromCharCode(65+flats.length)
  // Solve the fixed part of every home first. All uses of household
  // randomness come later. The candidate contains a compact, playable
  // set of furniture, so a tenant fit-out can never erase a neighbour.
  for(const pass of [2,3]){
    const z={role:'apartment',unit,letter,wing:unit,wall:bay.wall,glazing:bay.glazing,opening:framedOpening,
      p,u,w,d,door,slot,brief:{...brief},first:site.pieces.length}
    const built=flatFittings(z,bay.splits,site.ceiling,pass)
    if(!built)continue
    const {parts,rooms}=built
    z.last=z.first+parts.length
    for(const f of parts)f.wing=unit
    if(!site.commit(foot,parts,z,passage))continue
    site.zones.push(...rooms)
    bay.home=z
    flats.push(bay)
    return
  }
}

function furnish(site,flats){
  const pieces=site.pieces
  // Only contents change. All doors, controls, service runs and sleep
  // partitions stay on their surveyed positions. Reuse the same flood.
  let first=0
  for(const {home:z,splits} of flats){
    const count=z.last-z.first
    z.first=first;z.last=first+count
    const passes=z.brief.rooms>1?[-1,-2,-3,0,1]:[-1,-2,0,1]
    for(const pass of passes){
      const result=flatFittings(z,splits,site.ceiling,pass)
      if(!result)continue
      const {parts}=result
      for(const f of parts)f.wing=z.unit
      const old=pieces.splice(first,count,...parts)
      if(site.walk()&&site.thresholds()&&parts.every(f=>{
        if(!f.seat)return true
        const entrance=add(f.p,normal(f.u),f.d/2+.438)
        return site.grid.approach({...f,entrance})&&!parts.some(b=>b!==f&&overlap({p:entrance,u:f.u,w:.797,d:.797},b))
      })){
        z.last=first+parts.length
        site.zones.push(...result.rooms.filter(r=>r.owner))
        break
      }
      pieces.splice(first,parts.length,...old)
    }
    first=z.last
  }
}

// The floor still has to work when all neighbours have locked their
// doors. Fit the bank of letterboxes on the public side of an actual
// partition. Never take a walkable route through a different flat.
function bank(site,flats){
  const letters=flats.map(f=>f.home.letter)
  const cols=Math.ceil(letters.length/4),w=cols*.355+.072
  const candidates=[]
  for(const {home:z} of flats){
    const v=normal(z.u)
    for(const x of [1.006,z.w*.48,z.w-2.697]){
      const p=add(add(z.p,z.u,x-z.w/2),v,z.d/2+.204)
      const f=item('mailboxes',p,z.u,w,.303,1.467,{letters,cols})
      if(site.fits(f,.031))candidates.push({f,score:dist2(site.entrance,p)})
    }
  }
  const sealed=flats.map(f=>f.foot)
  for(const {f} of candidates.sort(byPlacementScore)){
    if(!site.grid.walk([...sealed,f],[])||!site.grid.approach(f))continue
    if(!flats.every(b=>atThreshold(site.grid,b)))continue
    if(site.accept(f,null,.031))return f
  }
}

// Only the wall left of the pocket can carry a hook or noticeboard.
// Test a piece with all dwellings sealed, then with the individual
// partitions in place. Retain the approach for every subsequent fit.
function reception(site,params,flats,stash){
  const sealed=flats.map(b=>b.foot),common=stash?[stash]:[]
  const {entrance,grid}=site
  function place(type,w,d,h,target,options={}){
    const choices=[]
    for(const {home:z} of flats){
      const {p,u}=z,v=normal(u),left=.18+w/2,end=z.w-3.071-w/2
      if(end<left)continue
      const steps=Math.max(1,Math.ceil((end-left)/.46))
      for(let k=0;k<=steps;k++){
        const x=left+(end-left)*k/steps
        const along=add(p,u,x-z.w/2)
        const foot=add(along,v,z.d/2+.058+d/2)
        const f=item(type,foot,u,w,d,h,options)
        const stand={p:add(foot,v,d/2+.438),u,w:.816,d:.816}
        if(!site.fits(f,.039)||!site.fits(stand,.012))continue
        const score=dist2(foot,target)
        choices.push({f,score,stand})
      }
    }
    for(const {f,stand} of choices.sort(byPlacementScore)){
      if(!grid.walk([...sealed,...common,f],[])||!grid.approach({...f,entrance:stand.p}))continue
      if(!grid.approach(f)||!common.every(b=>grid.approach(b))||!flats.every(b=>atThreshold(grid,b)))continue
      if(!site.accept(f,null,.039))continue
      common.push(f)
      site.reserve(stand)
      return f
    }
  }
  const target=stash?.p||entrance
  const size={hallStand:[.79,.37,1.9],umbrellaStand:[.442,.211,1.12],coatTree:[.683,.683,1.69]}
  const rack=place(params.reception,...size[params.reception],target,{outerwear:true})
  const seat=place('benchSeat',1.339,.457,.45,rack?.p||target,{seat:.45,shared:true})
  const options=[]
  for(const {home:z} of flats){
    const v=normal(z.u),u=z.u
    for(const w of [.9,.6]){
      for(let x=.242+w/2;x<z.w-3.038-w/2;x+=.402){
        const p=add(add(z.p,u,x-z.w/2),v,z.d/2+.028)
        const board={p,u,w,h:w*2/3,d:.052}
        const sight={p:add(p,v,.593),u,w:w+.061,d:1.159}
        if(!site.safe(board)||!site.safe(sight)||sealed.some(b=>overlap(b,sight)))continue
        if(common.some(f=>f.h>1.19&&overlap(f,sight)))continue
        const score=dist2(p,seat?.p||target)+(w<.8?1.8:0)
        options.push({board,score})
      }
    }
  }
  return {board:options.sort(byPlacementScore)[0]?.board,common}
}

function hall(site,params,flats){
  const {room,entrance,front}=site
  const lobby=room.level?null:{p:entrance,u:front,w:1.516,d:1.394}
  const corridors=[]
  const marks=flats.map(f=>f.foot)
  for(const {porch} of flats)site.reserve(porch)
  const stash=bank(site,flats)
  const {board,common}=reception(site,params,flats,stash)
  marks.push(...common)
  // Extend each doorstep along the inside of its frontage. The inlay
  // and the conduit end at a return, parking bay, court or shaft.
  for(const {home:z,porch} of flats){
    const {u}=z,v=normal(u),d=porch.d-.079
    const base=add(z.door,v,.0525+porch.d/2)
    const span=(a,b)=>({p:add(base,u,(b-a)/2),u,w:a+b,d})
    const fits=b=>site.safe(b)&&!marks.some(f=>overlap(b,f,.016))
    let left=.554,right=.554
    if(!fits(span(left,right)))continue
    while(left+.313<z.w-.831&&fits(span(left+.313,right)))left+=.313
    const f=span(left,right)
    if(corridors.some(c=>overlap(c,f)))continue
    corridors.push(f)
  }
  room.subdivision={...params,lobby,corridors,board}
  return {stash}
}

export function apartmentPlan(room,e,grid,overlook){
  if(!room.stairs||room.gallery||room.propertyId||room.hall||room.campus||room.abbey||overlook)return
  const params=apartmentBlock(room.installation,room.stairs.levels)
  if(!params)return
  const site=floorSpace(room,e,grid)
  if(site.available<88)return
  const rows=courses(site,params),flats=[]
  for(let row; (row=bestRow(site,rows));){
    for(const bay of row){
      // Once a width fails its public route or a private fit, test a
      // different depth before discarding the matching piers.
      bay.spent=true
      offer(site,params,flats,bay)
    }
  }
  if(flats.length<2){
    room.fittings.length=room.zones.length=0
    return
  }
  furnish(site,flats)
  room.layout='apartments'
  return hall(site,params,flats)
}
