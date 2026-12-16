import {add,basis,clamp,dist2,dot,hash,normal,random,sub} from './geo.js'
import {placeKind} from './places.js'
import {needsApproach} from './floor-space.js'
import {chordPlacement} from './aat-layouts.js'

// Width along the wall, depth into the room and height, in metres.
// The two larger bathrooms reserve the walking space inside their walls
// until planning is complete. Only their real fixtures get collision.
export const planSizes={
  cot:[1.956,.881,.615],kitchenette:[1.463,.649,1.03],sinkUnit:[.984,.544,1.019],
  cloakroom:[.952,.845,1.989],
  hallstand:[1.29,.49,1.94],console:[1.34,.49,.87],trunk:[1.04,.54,.59],
  washroom:[3.21,2.49,2.45],bathroom:[2.31,2.28,2.45],washbasin:[1.57,.75,1.84],
  divider:[2.48,.124,2.92],screen:[1.91,.14,1.91],noticeboard:[2.84,.21,2.16],
  coffeeTable:[1.25,.64,.48],island:[1.87,.82,.98],television:[1.63,.46,1.32],
  displayCase:[1.92,.79,1.29],pupilDesk:[1.35,1.09,1.05]
}

// The first floor above a shop can be a flat or a continuation of the
// business. Taller live/work buildings have homes above the working floors.
export function upstairsUse(base,level){
  if(base.abbey)return base.business
  if(base.campus&&base.campus!=='residence')return base.business
  const kind=placeKind(base)
  if(!base.store||base.hall)return null
  if(['medical','school','office','books','bank'].includes(kind))return base.business
  if(base.type==='tools')return level===1?base.business:'office'
  if(level!==1||hash(base.id+'/staff',base.salt)%5>=2)return null
  if(['bakery','restaurant','coffee','pub','butcher'].includes(kind))return 'bakery'
  return 'office'
}

// Household descriptions still inform stories and save-compatible names.
// The occupied floor solver derives positions directly from usable space.
const homes=['studio','galley','family','shared','atelier','study','parlour','terrace','lodgings']
const preferred={
  meal:'family',pieDay:'galley',bottling:'galley',traveller:'lodgings',departure:'shared',
  letters:'study',birdwatch:'study',garden:'terrace',seedlings:'terrace',cards:'parlour',lateShow:'parlour',
  sewingRoom:'atelier',clocks:'atelier',painter:'atelier',medic:'studio',radio:'studio'
}

const workplaces={
  grocery:['market','till','market','fridge','rack','pallet'],
  bakery:['bakery','displayCase','kitchen','fridge','bench','rack'],
  butcher:['bakery','displayCase','bench','fridge','kitchen','rack'],
  restaurant:['dining','counter','kitchen','fridge','dining','bench'],
  coffee:['dining','displayCase','kitchen','dining','armchair','fridge'],
  pub:['pub','counter','counter','fridge','dining','bench'],
  medical:['clinic','counter','bed','cabinet','desk','files'],
  school:['classroom','cabinet','noticeboard','desk','bookcase','files'],
  laboratory:['laboratory','cabinet','bench','sinkUnit','files','rack'],
  pavilion:['changing','trunk','wardrobe','washbasin','wardrobe','cabinet'],
  office:['office','console','desk','files','desk','bookcase'],
  bank:['office','counter','files','desk','cabinet','armchair'],
  books:['library','counter','bookcase','desk','bookcase','armchair'],
  auto:['workshop','counter','bench','industrial','bookcase','pallet'],
  hardware:['workshop','shelf','industrial','bench','pallet','counter'],
  electronics:['repair','displayCase','bench','desk','rack','industrial'],
  clothes:['boutique','till','clothing','wardrobe','clothing','armchair'],
  salon:['salon','counter','barber','cabinet','barber','armchair'],
  hotel:['hotel','counter','bed','wardrobe','armchair','files'],
  gift:['gift','displayCase','shelf','bookcase','cabinet','plant'],
  florist:['garden','bench','plant','bench','plant','rack']
}

export function planFor(room,story,area){
  const r=random(hash('floor plan',room.salt))
  const kind=placeKind(room)
  if(room.hall)return {name:room.hall,entry:'shelf'}
  if(kind==='home'&&!room.store){
    if(room.campus==='residence'||room.abbey==='dormitory'){
      const name=r.pick(['shared','lodgings'])
      return {name,home:true,story}
    }
    const suitable=area<81?['studio','galley','study','terrace']:room.tier>0?['parlour','family','study','terrace','galley']:
      room.tier<0?['atelier','shared','lodgings','galley','family']:homes
    const name=suitable.includes(preferred[story])&&r()<.52?preferred[story]:r.pick(suitable)
    return {name,home:true,story}
  }
  const academic=room.campus==='research'||(room.campus==='science'&&room.level)?'laboratory':
    room.campus==='pavilion'?'pavilion':kind
  const [name,entry,...stock]=workplaces[academic]||workplaces.grocery
  return {name,entry,stock,variant:r.int(0,2)}
}

// Wall slots are regularly spaced and share one depth. Project occupied
// furniture onto the wall once, then skip fully obstructed slots before
// scoring them. Near a contact, leave the decision to the exact fit test.
function coveredSlots(pieces,edge,start,w,d,len,n){
  if(n<3||!pieces.length)return 0
  // Match the 24 cm furniture clearance in planRoom. Leave a small
  // tolerance for world-space rounding on rotated walls.
  const clearance=.24,guard=.00001
  const u=edge.u,v=edge.inward,scale=n/len,base=w*.5+clearance
  let mask=0
  for(const q of pieces){
    const dx=q.p[0]-start[0],dz=q.p[1]-start[1]
    const a=Math.abs(dot(q.u,u)),b=Math.abs(dot(q.u,v))
    if(Math.abs(dx*v[0]+dz*v[1])>=q.w*.5*b+q.d*.5*a+d*.5+clearance-guard)continue
    const x=dx*u[0]+dz*u[1]-base
    const span=q.w*.5*a+q.d*.5*b+base-guard
    const first=Math.max(0,Math.ceil((x-span)*scale))
    const last=Math.min(n,Math.floor((x+span)*scale))
    if(last>=first)mask|=((1<<(last-first+1))-1)<<first
  }
  return mask
}

function geometry(room,e,place,sizes){
  const r=random(hash('alignment',room.salt))
  // Use the exterior frontage on upper floors, where the interior
  // entrance is a landing that can face an entirely different bearing.
  const inward=room.fabricPlan&&room.fabricPlan!=='inherited'&&room.walls[0].inward
  const front=inward?[inward[1],-inward[0]]:normal(e.out),into=normal(front)
  const chord=room.fabricPlan==='radial'&&chordPlacement(room,place)
  const xs=room.p.map(p=>dot(sub(p,e.p),front)),zs=room.p.map(p=>dot(sub(p,e.p),into))
  const x=Math.min(...xs),z=Math.min(...zs),width=Math.max(...xs)-x,depth=Math.max(...zs)-z
  const hand=r()<.5?-1:1
  const pos=basis(e.p,front)
  const target=([a,b])=>pos(x+width*(hand===1?a:1-a),z+depth*b)
  const wall=(type,anchor,near=null,zone=null)=>{
    // A narrow wall table uses the same bearing height and pickup surface.
    const size=type==='wallTable'?[1.78,.76,.8]:sizes[type]
    if(type==='wallTable')type='table'
    // Leave a walkable aisle across the front of a private room. Bedrooms
    // get more depth than a stock cupboard or an office.
    const dimensions=zone?[size[0]+1.41,size[1]+2.06,2.92]:size
    const [w,d,h]=dimensions,options=[],goal=near?.p||target(anchor)
    let best
    if(near){
      const axis=near.u,along=basis(near.p,axis)
      for(const side of [1,-1]){
        const f=place(type,along(side*((w+near.w)*.5+.29),(d-near.d)*.5),axis)
        if(f)return f
      }
    }
    if(chord&&!zone){
      const placed=chord(type,goal,dimensions)
      if(placed)return placed
    }
    for(const edge of room.walls){
      const len=edge.len-w-.48
      if(len<0)continue
      const n=clamp(Math.ceil(len/1.19),1,18)
      const u=[edge.inward[1],-edge.inward[0]]
      // A cot can tuck under the sill where the half-landing pinches a
      // short cross wing. Retain the full cut and service-approach tests.
      const compact=type==='cot'&&room.fabricPlan==='cross'&&room.stairs
      const start=add(edge.a,edge.inward,d*.5+(zone?.085:compact?.121:.197))
      const blocked=coveredSlots(room.fittings,edge,start,w,d,len,n)
      for(let k=0;k<=n;k++){
        // Advance the seeded sequence even for a rejected position.
        const jitter=r()*.46
        if(blocked&(1<<k))continue
        const a=w*.5+.24+k*len/n
        const p=add(start,edge.u,a)
        // Keep the ends of return walls off the window glass. A bedroom
        // can use the daylight between them.
        if(zone&&edge.holes.some(c=>c.door?Math.abs(c.x-a)<(c.w+w)*.5:
          Math.abs(Math.abs(c.x-a)-w*.5+.06)<c.w*.5+.09))continue
        const covered=!zone&&h>1.23&&edge.holes.some(c=>!c.door&&Math.abs(c.x-a)<(c.w+w)*.5)
        const score=dist2(p,goal)+(covered?9:0)+jitter
        const option={p,u,score}
        if(!best||score<best.score)best=option
        options.push(option)
      }
    }
    if(!best)return
    // Try the minimum before sorting. With ties the first one wins.
    const opening=place(type,best.p,best.u,dimensions,zone)
    if(opening)return opening
    options.sort((a,b)=>a.score-b.score)
    for(let i=1;i<options.length;i++){
      const {p,u}=options[i]
      const piece=place(type,p,u,dimensions,zone)
      if(piece)return piece
    }
  }
  function island(type,goal,axis=front){
    const p=target(goal)
    for(const [a,b] of [[0,0],[-1,0],[1,0],[0,-1],[0,1],[-1,-1],[1,1],[-1,1],[1,-1]]){
      const at=add(add(p,front,a*.83),into,b*.83)
      const f=place(type,at,axis)
      if(f)return f
    }
  }
  // A screen meets the back wall beside a bed or worktop. Its end stops
  // short of the circulation strip. Either end of the fitting can host it.
  function separate(f,type='divider'){
    if(!f||f.parts)return
    const q=basis(f.p,f.u),[w,d]=sizes[type]
    for(const side of [1,-1]){
      const p=q(side*((f.w+d)/2+.32),(w-f.d)/2-.043)
      const ok=place(type,p,normal(f.u))
      if(ok)return ok
    }
  }
  return {r,front,into,x,z,width,depth,pos,hand,target,wall,island,separate}
}

const fixtures={
  pub:['dining','dining','table','armchair'],
  laboratory:['bench','desk','bench','displayCase'],changing:['wardrobe','trunk','screen','wardrobe'],
  library:['bookcase','bookcase','table','armchair'],
  repair:['bench','rack','desk','displayCase'],boutique:['clothing','clothing','armchair','market'],
  salon:['barber','barber','cabinet','plant'],hotel:['bed','cabinet','wardrobe','armchair'],
  gift:['displayCase','bookcase','table','rack'],garden:['plant','bench','plant','table']
}

// The same room shell can have a private office, kitchen, stockroom or
// treatment bay. The first fitting in each is still the actual named loot
// container or usable fixture. Tight shops keep an open work area.
const backRooms={market:'stock',bakery:'prep',dining:'prep',clinic:'treatment',hotel:'bedroom',
  workshop:'repair',office:'study'}

// Place in banks relative to the street and the staff area. Customer
// seating stays near the front, service stock at the back. Some variants
// leave whole lanes unused for deliveries, queues or a teaching aisle.
function tradeFitting(name,variant,x,z,i,j){
  const edge=x<.24||x>.76
  switch(name){
    case 'market':
      if(variant===0)return z>.76?'fridge':edge?'rack':'market'
      if(variant===1)return x<.33?'fridge':z<.4?'displayCase':'market'
      return edge?'market':z<.4?'table':z>.63?'rack':null
    case 'dining':
      if(variant===0)return edge?'dining':z<.64?'table':null
      if(variant===1)return x<.4?'armchair':j%2?'table':'dining'
      return z<.4?'armchair':edge?'dining':z>.7?'table':'coffeeTable'
    case 'bakery':
      if(variant===0)return z<.47?'displayCase':'bench'
      if(variant===1)return x<.43?'shelf':z>.6?'bench':'dining'
      return edge?'rack':z<.62?'table':'bench'
    case 'clinic':
      if(z<.39)return edge?'armchair':variant===1?'desk':'couch'
      if(variant===0)return edge?'bed':'cabinet'
      if(variant===1)return x<.49?'files':j%2?'bed':'cabinet'
      return z>.66?'bed':edge?'desk':null
    case 'office':
      if(variant===0)return edge?'files':'desk'
      if(variant===1)return x<.44?'desk':j%2?'table':'armchair'
      return z<.34?'armchair':z>.71?'bookcase':i%2?'desk':'files'
    case 'workshop':
      if(variant===0)return edge?'industrial':z>.63?'pallet':null
      if(variant===1)return x<.38?'pallet':z>.42?'bench':'bookcase'
      return z<.37?'bench':z>.68?'industrial':edge?'pallet':null
    case 'classroom':
      if(variant===1&&x<.21)return 'bookcase'
      if(variant===2&&!edge&&z>.35&&z<.66)return null
      return 'pupilDesk'
  }
}

export function arrangeWorkplace(room,e,plan,area,place,sizes){
  const {name,stock,variant}=plan
  const {front,into,wall,island,separate,pos,width,depth,x,z,hand}=geometry(room,e,place,sizes)
  const open=['dining','pub','salon','clinic','hotel'].includes(name)
  const rear=variant===1?[.04,.68]:variant===2?[.36,.98]:[.84,.98]
  const zone=backRooms[name],first=name==='market'?'pallet':stock[0]
  const focus=zone&&area>=100&&wall(first,rear,null,zone)||wall(first,rear)
  wall(stock[1],rear,focus)
  if(open||name==='bakery'||name==='workshop')separate(focus,name==='clinic'||name==='salon'?'screen':'divider')
  wall(stock[2],name==='bakery'||name==='workshop'?[.92,.74]:[.9,.23])
  wall(name==='market'?'market':stock[3],[.08,.31])
  if(name==='clinic'||name==='hotel')wall('washbasin',[.93,.88])
  if(area>=66)wall(name==='workshop'?'bookcase':'plant',[.12,.11])
  const aisle=variant===0?front:variant===1?into:front.map(a=>-a)
  const list=fixtures[name]
  const limit=clamp(Math.round(area/(open?13:11)),6,47)
  if(area>55&&room.fittings.length<limit&&list)
    island(list[0],variant===0?[.76,.31]:variant===1?[.17,.52]:[.64,.7],aisle)
  if(!list&&!room.fittings.some(f=>['bench','dining','table'].includes(f.type)))
    island(name==='workshop'?'bench':'table',variant===1?[.71,.26]:[.25,.31],aisle)
  const span=name==='classroom'?2.21:open?3.8:3.29
  const pitch=name==='classroom'?2.37:open?3.47:3.12
  const cols=clamp(Math.floor((width-1.6)/span),1,10)
  const rows=clamp(Math.floor((depth-1.9)/pitch),1,12)
  for(let j=0;j<rows&&room.fittings.length<limit;j++){
    for(let i=0;i<cols&&room.fittings.length<limit;i++){
      const across=(i+.5)/cols,along=(j+.5)/rows
      const a=x+width*(hand===1?across:1-across),b=z+depth*along
      if(Math.abs(a)<1.64||list&&variant===2&&j===Math.floor(rows/2)&&rows>3)continue
      const t=list?list[(i+Math.floor(j/2)+variant)%list.length]:tradeFitting(name,variant,across,along,i,j)
      if(!t)continue
      // Pupils sit on the positive side of their desk, facing the board.
      const crosswise=variant===2&&i%2||name==='market'&&!variant
      const axis=t==='pupilDesk'&&focus?focus.u:crosswise?into:aisle
      const f=place(t,pos(a,b),axis)
      if(f&&name==='clinic'&&t==='bed')separate(f,'screen')
    }
  }
  if(!room.fittings.some(f=>['bench','dining','table'].includes(f.type)))wall('table',[.83,.8])
  if(area>=87)for(let i=0;i<cols;i+=2)for(let j=0;j<rows;j+=2){
    const p=pos(x+width*(i+.72)/cols,z+depth*(j+.72)/rows)
    if(dist2(p,room.center)>6)room.lamps.push(p)
  }
}

export function clearApproach(piece,pieces){
  if(!needsApproach(piece))return true
  const p=piece.entrance||add(piece.p,normal(piece.u),piece.d*.5+.6)
  for(const q of pieces){
    const dx=p[0]-q.p[0],dz=p[1]-q.p[1]
    if(Math.abs(dx*q.u[0]+dz*q.u[1])<q.w*.5+.39&&Math.abs(dz*q.u[0]-dx*q.u[1])<q.d*.5+.39)return false
  }
  return true
}
