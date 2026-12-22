import {basis,normal} from '../geo.js'
import {overlap} from '../interior-space.js'

const heights={observatory:1.87,ateliers:1.627,conservatoire:1.825,botanical:1.868,children:.922,emergency:1.807}

export function campusMat(id){
  return {w:id==='emergency'||id==='children'?6.011:7.96,d:5.366}
}

// A practical class shares one demonstration wall per bank of workstations.
// Fit after reception, lessons and supplies. Every solid is independent so
// the flood can keep both sides of a station and the aisle behind it open.
export function fitCampus(s){
  const {room,front,available}=s
  if(room.level||available<365||!heights[room.venue])return
  const school=room.business==='school',children=room.venue==='children'
  const stations=room.fittings.filter(f=>school?f.practical:f.careCart)
  const banks=new Set(),mats=[]
  const panel=[school?5.62:4.17,.794,2.493],role=school?'teaching':children?'waiting':'treatment'
  for(const [i,f] of stations.entries()){
    const q=basis(f.p,front)
    // School stations are indexed in columns of three. Hospitals can
    // have a waiting row close behind the front two trolley positions.
    const bank=school?Math.floor((f.practical-1)/3):0
    if(school?banks.has(bank):banks.size>=2)continue
    const anchor=s.place('campusBay',q(0,-2.421),front,role,
      {campusKit:'wall',variant:i},panel)
    if(!anchor)continue
    banks.add(school?bank:i)
    const mat={p:q(0,-.204),u:front,...campusMat(room.venue)}
    if(s.safe(mat)&&!mats.some(m=>overlap(m,mat))){
      anchor.mat=true
      f.onMat=true
      mats.push(mat)
    }
    for(const hand of [-1,1]){
      const x=school?3.207:2.467
      const dir=normal(front).map(v=>hand*v)
      if(children&&hand>0){
        s.place('armchair',q(x,.18),dir,role,{waiting:true,seat:.444},[.773,.709,.84])
      }else{
        s.place('campusBay',q(hand*x,-.086),front,role,
          {campusKit:hand<0?'left':'right',onMat:f.onMat,variant:i},[school?1.31:.896,.918,heights[room.venue]])
      }
    }
  }
  if(!school){
    // In a busy ward the last curtain can project into the centre of
    // every candidate panel. Slide one along the back of the trolley
    // without extending a mat across the neighbouring patient space.
    if(!banks.size)for(const [i,f] of stations.entries()){
      const q=basis(f.p,front)
      for(const x of [-1.12,1.12])
        if(s.place('campusBay',q(x,-2.421),front,role,{campusKit:'wall',variant:i},panel))return
    }
    return
  }
  // Leave enough space for the sitter to stand again, facing the work.
  const towards=front.map(v=>-v)
  for(const f of stations){
    const q=basis(f.p,front)
    s.place('benchSeat',q(0,2.164),towards,role,
      {seat:.476,campusKit:'seat',onMat:f.onMat},[1.073,.498,.476])
  }
}
