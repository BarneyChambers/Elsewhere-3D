import {floorWings,washroomFit} from '../Elsewhere/src/installation.js'
import {random} from './geo.js'
import {item,overlap} from './interior-space.js'
import {privateRoom} from './room-runs.js'
import {fitKitchen} from './interior-services.js'
import {framedOpening} from './pocket-doors.js'

const reverse=u=>[-u[0],-u[1]]
const casing=.105

// Local origin is the left rear corner by the building's real windows.
// Keep the service alcove against the return, never against the glazing.
// The angle, width, depth, orientation and household vary independently.
function studio(wing,b,ceiling,bedKind){
  return (q,u,v,w,d)=>{
    const r=random(wing.seed),pos=(x,z)=>q(x-w/2,z-d/2)
    const parts=[]
    const put=(type,x,z,axis,width,depth,h,info)=>{
      const f=item(type,pos(x,z),axis,width,depth,h,info)
      parts.push(f)
      return f
    }
    const width=r(1.16,1.656),length=r(1.92,2.113)
    const height=bedKind==='futon'?.16:bedKind==='charpai'?.52:r(.445,.57)
    // In deeper bays a return wall can take the headboard. Leave a
    // landing beside the washroom, even with a double bed across the bay.
    const side=d>5.82&&r()<.57
    put('bed',side?.192+length/2:.29+width/2,side?.24+width/2:.19+length/2,
      side?reverse(v):u,width,length,height,{head:true,group:'sleep',sleep:bedKind,zone:'bedroom'})
    if(side)put('nightstand',.515,width+.547,reverse(v),.414,.51,.53,{lamp:true})
    else put('nightstand',width+.584,.517,u,.414,.51,.53,{lamp:true})
    const study=w>6.17&&r()<.76
    if(study){
      const job=r.pick(['study','writing','graphics'])
      put('desk',w*.536,.921,u,r(1.462,1.766),1.347,1.346,{activity:job,chair:true,zone:'work'})
      put('armchair',Math.max(3.82,w*.573),d-.966,reverse(u),.967,.878,.938,{seat:.456})
    }else{
      const at=w*.569
      put('armchair',at,.697,u,.967,.878,.938,{seat:.456})
      put('coffeeTable',at,2.72,u,.91,.479,.43)
    }
    const run=r(1.844,2.185)
    const cook=put('kitchenette',w-.494,.394+run/2,v,run,.651,.913,{zone:'kitchen'})
    fitKitchen(cook,{...b,seed:wing.seed})
    put('fridge',w-.513,run+.852,v,.694,.637,1.774)
    // Wet room on the opposite side of the entrance. Its opening is
    // perpendicular to the main one and the two leaves have separate sills.
    const wc=r(2.186,2.328),depth=r(2.356,2.48),opening=framedOpening
    const front=d-depth,runWidth=depth-opening-1.5*casing
    const bath=put('bath',.536,d-depth/2,reverse(v),1.926,.737,1.988,{group:'bathroom'})
    bath.shower=item('shower',pos(wc-.654,front+casing),u,.85,casing,2.25,
      {levelEntry:true,fit:washroomFit({...b,seed:wing.seed},.85,.916),stack:wing.seed,wing:wing.key,entrance:pos(wc-.654,front+.81)})
    put('partition',(wc+casing)/2,front,u,wc-casing,casing,ceiling,{kind:'tile'})
    put('partition',wc-casing/2,front+(casing+runWidth)/2,v,
      runWidth,casing,ceiling,{kind:'tile',frame:'bathroom'})
    wing.wet={role:'bathroom',unit:wing.unit,p:pos((wc+casing)/2,d-depth/2),u,w:wc-casing,d:depth-casing,
      door:pos(wc-casing/2,d-casing-opening/2),gate:v,kind:'tile',opening}
    if(!study&&w>6.69)put('wardrobe',w-2.303,d-.467,reverse(u),1.32,.554,2.085,{builtIn:true})
    return collisionFree(parts)
  }
}

function collisionFree(parts){
  for(let i=1;i<parts.length;i++)for(let j=0;j<i;j++)if(overlap(parts[i],parts[j],-.001))return
  return parts
}

// A smaller opening can occupy a whole bay but may not claim the
// self-contained apartment or borrow a fixture through a return wall.
function sideRoom(wing,bedKind){
  return (q,u,v,w,d)=>{
    const r=random(wing.seed),kind=wing.role
    const p=(x,z)=>q(x-w/2,z-d/2)
    const parts=[]
    const chair=x=>parts.push(item('armchair',p(x,.773),u,.919,.874,.916,{seat:.442}))
    const shelf=(x,z,side,width)=>parts.push(item('bookcase',p(x,z),side,width,.414,r(1.78,2.17)))
    if(kind==='guestRoom'){
      const bw=r(1.09,1.59)
      parts.push(item('bed',p(.32+bw/2,1.267),u,bw,2.033,bedKind==='futon'?.16:.535,
        {head:true,sleep:bedKind,zone:'bedroom',group:'sleep'}))
      parts.push(item('nightstand',p(.612+bw,.51),u,.414,.51,.53,{lamp:true}))
      parts.push(item('wardrobe',p(w-.493,1.184),v,1.313,.581,1.958,{builtIn:true}))
    }else if(kind==='den'){
      chair(w*.512)
      parts.push(item('coffeeTable',p(w*.47,2.735),u,.979,.478,.419))
      shelf(.387,1.688,reverse(v),1.764)
      parts.push(item('lamp',p(w-.58,.659),u,.419,.412,1.694))
    }else{
      const music=kind==='musicRoom'
      const activity=music?'music':kind==='libraryRoom'?'writing':r.pick(['graphics','study','writing'])
      const desk=music?r(2.368,2.598):r(1.494,1.923)
      parts.push(item('desk',p(w*.514,.956),u,desk,1.367,1.358,{activity,chair:true,zone:'work'}))
      if(music){
        parts.push(item('amplifier',p(.396,1.295),reverse(v),.647,.466,1.077,{activity}))
        parts.push(item('trunk',p(.93,d-.55),reverse(u),1.25,.509,.594))
      }else{
        shelf(.368,1.299,reverse(v),1.718)
        if(kind==='libraryRoom')shelf(w-.368,1.347,v,1.759)
        else parts.push(item('files',p(w-.498,1.361),v,.71,.648,1.234,{records:true}))
      }
    }
    return collisionFree(parts)
  }
}

function offer(site,p,proposal,i){
  const {room,point,ceiling}=site
  const {seed,side,role}=proposal,r=random(seed)
  const anchor=point(side===1?.975:.025,i<2?r(.64,.93):r(.08,.34))
  const wing={key:room.id+'/wing/'+(i+1),role,seed,daylight:true}
  if(role==='studioApartment'){
    wing.letter=String.fromCharCode(66+room.zones.filter(z=>z.unit&&z.wing).length)
    wing.unit=wing.key
    const depth=r(5.693,6.14)
    const width=depth<5.82?5.781:r(5.732,6.797)
    const make=studio(wing,room.brief,ceiling,p.type)
    if(privateRoom(site,role,anchor,width,depth,make,p.wall,wing)){
      room.zones.push(wing.wet)
      return true
    }
    wing.role=r()<.57?'guestRoom':'privateStudy'
    delete wing.unit
  }
  const music=wing.role==='musicRoom'
  const width=music?r(4.362,4.81):r(3.72,4.19),depth=r(3.541,4.317)
  const make=sideRoom(wing,p.type)
  if(privateRoom(site,wing.role,anchor,width,depth,make,p.wall,wing))return true
  // Internal reading rooms can borrow light through a glazed partition.
  if(wing.role==='guestRoom'||music)return false
  wing.daylight=false
  return !!privateRoom(site,wing.role,anchor,3.644,3.439,make,'glass',wing)
}

export function sharedRooms(site,p,bay){
  const {room,available}=site
  const proposals=floorWings(room.brief,available,room.level||0)
  if(!proposals.length)return
  // The opening is committed after the partner floor passes its own
  // circulation checks. Reserve its entire footprint for this solve.
  if(bay)site.reserve(bay)
  for(const [i,extra] of proposals.entries())offer(site,p,extra,i)
}
