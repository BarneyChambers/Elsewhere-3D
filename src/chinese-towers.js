import {at,basis} from './geo.js'
import {T} from './surfaces.js'
import {foldedHall,moonHall,screenedPlant,skyPavilion,twinShafts} from './chinese-crowns.js'

const gate={form:'gate',sides:4,ink:0x203e44,trim:0xe0bc80,stone:0xded4be,light:0x77e7ce}
const lantern={form:'lantern',sides:12,ink:0x253949,trim:0xe4bf87,stone:0xccbdad,light:0xffb863}
const terraces={form:'terraces',sides:4,ink:0x17434a,trim:0xc4deda,stone:0xd5dbd2,light:0x61d5cd}
const vessel={form:'vessel',sides:16,ink:0x47383a,trim:0xe1ad84,stone:0xd8c9b8,light:0xff9861}
const offices=[terraces,lantern,terraces,vessel]
const landmarks=[
  gate,lantern,
  {form:'twin',frame:twinShafts,sides:4,ink:0x1b3643,trim:0xcee0e7,stone:0xd3d6cb,light:0x87d8f6},
  {form:'spire',sides:4,ink:0x272f3f,trim:0xb0bfca,stone:0xcdcdcb,light:0xc8cffb},
  {form:'moon',frame:moonHall,sides:4,ink:0x40332b,trim:0xd9a959,stone:0xf0e0bb,light:0xffcb71}
]
const neighbours=[
  {form:'fold',frame:foldedHall,sides:4,ink:0x2b4350,trim:0x98bcc6,stone:0xc4cece,light:0xa6eae9},
  {form:'plant',frame:screenedPlant,sides:4,ink:0x323b3e,trim:0x9ea7a1,stone:0xd0cac3,light:0xe8cf98},
  vessel,terraces,
  {form:'pavilion',frame:skyPavilion,sides:4,ink:0x452f2f,trim:0xdeaa74,stone:0xd5c4b4,light:0xffb262},
  {form:'sail',sides:4,ink:0x193845,trim:0xc1d7dc,stone:0xd8dcd6,light:0x99d1fa}
]

// A finance block has a principal tower and shorter neighbours. Rotate
// the profiles by block and height, independent of which adjacent lots
// happen to have reached the worker when the camera changes distance.
export function financeFinish(a,levels){
  if(levels<20||a.quarter.form!=='tower')return offices[a.variant]
  if(levels>=30)return landmarks[((a.block>>>20)+a.variant*3)%landmarks.length]
  const group=Math.min(5,Math.max(0,levels-21))
  return neighbours[((a.block>>>25)+group)%neighbours.length]
}

export function chineseCrown(a,p,plan,levels){
  const {form,sides,ink,trim,light,frame}=financeFinish(a,levels)
  const tall=levels>=30
  // Keep the exact apothem of the previous square plant room. The
  // collision reservation is computed from these same radii on the roof.
  const square=Math.cos(Math.PI/4)
  const radius=square*(.94/square)/Math.cos(Math.PI/sides)
  const bands=[[0,radius]]
  const top=(tall?25:13.4)+(levels%5)*.67
  const band=(y,r,material,colour,offset=0,cut=0)=>bands.push([y,r*radius,material,colour,cut,offset])
  const cap={p,u:plan.u,sides,bands,aspect:plan.span*.5,width:plan.depth*.5,feature:'fin',region:'zh',light:trim}
  band(.92,1,T.louver,ink)
  band(1.15,1,T.brass,trim)
  const step=(a.seed>>>11)%3,flip=a.seed&1?1:-1
  if(frame){
    band(2.41,.986,T.louver,ink)
    band(2.66,.985,T.metal,trim)
    cap.feature=form
    cap.structure={ink,trim,light,glass:a.c,top,step,flip}
    cap.frame=frame
  }else if(form==='gate'){
    band(4.83,.977,T.curtain,a.c)
    band(5.39,.977,T.louver,ink)
    band(5.64,1,T.brass,trim)
    band(5.87,1,T.tube,light)
    cap.feature='gate'
    cap.frame=crownGate
    const lean=(a.seed>>>3)%2
    cap.gate={top:top+(lean?-1.5:6),lean,ink,trim,light,glass:a.c}
  }else if(form==='spire'){
    // Four diagonal ribs converge on the broadcast mast. Stagger two
    // narrow mechanical rings within a long tapered glass shoulder.
    band(top*.392,.833,T.curtain,a.c)
    band(top*.433,.819,T.louver,ink)
    band(top*.446,.827,T.tube,light)
    band(top*.731,.547,T.curtain,a.c)
    band(top*.78,.499,T.louver,ink)
    band(top*.795,.503,T.brass,trim)
    band(top*.804,.501,T.tube,light)
    band(top+.738,.132,T.metal,trim)
    band(top+1.378,.132,T.louver,ink)
    cap.feature='mast'
  }else if(form==='sail'){
    // Cut every upper course on one inclined plane. The lower corner
    // always stays above the horizontal ventilation band.
    const slope=flip*(9.31+step*2.36)
    const edge=top-.5*slope
    band(3.23,.982,T.curtain,a.c)
    band(3.81,.985,T.brass,trim)
    band(edge-2.25,.774,T.curtain,a.c,0,slope)
    band(edge-.725,.774,T.louver,ink,0,slope)
    band(edge-.376,.812,T.metal,trim,0,slope)
    band(edge-.146,.812,T.tube,light,0,slope)
    band(edge,.78,T.metal,ink,0,slope)
  }else if(form==='lantern'){
    // Faceted lantern with a dark neck between rooms.
    const tiers=3+step%2
    for(let i=0;i<tiers;i++){
      const h=1.15+(top-1.15)*(i+1)/tiers,r=.91-.67*i/(tiers-1)
      band(h-1.37,r,T.curtain,a.c)
      band(h-.76,r,T.louver,ink)
      band(h-.41,r+.088,T.brass,trim)
      band(h-.19,r+.088,T.tube,light)
      band(h,r-.115,T.metal,ink)
    }
    cap.feature='mast'
  }else if(form==='terraces'){
    // The service core stays to one side. Stagger the exposed terraces
    // in the opposite direction, following the long axis of this plot.
    const tiers=2+step
    for(let i=0;i<tiers;i++){
      const h=1.15+(top-1.15)*(i+1)/tiers,r=.94-.61*i/(tiers-1)
      const offset=flip*(.94-r)*.684
      if(i)band(h-(top-1.15)/tiers+.12,r,T.metal,ink,offset)
      band(h-1.04,r,T.curtain,a.c,offset)
      band(h-.52,r,T.louver,ink,offset)
      band(h-.19,r+.055,T.metal,trim,offset)
      band(h,r+.055,T.tube,light,offset)
    }
  }else{
    // A pinched, fluted drum with a flared bronze rim.
    const waist=.611+step*.086,neck=.474+step*.052
    band(top*.28,(waist+1)*.5,T.curtain,a.c)
    band(top*neck,waist,T.curtain,a.c)
    band(top*(neck+.09),waist,T.louver,ink)
    band(top*(neck+.105),waist+.011,T.tube,light)
    band(top*.82,waist+.064,T.curtain,a.c)
    band(top-.89,.923,T.curtain,a.c)
    band(top-.51,.932,T.brass,trim)
    band(top-.23,.932,T.tube,light)
    band(top,.873,T.metal,ink)
    band(top+.16,.602,T.metal,ink)
    band(top+1.34,.602,T.louver,ink)
    band(top+1.47,.615,T.brass,trim)
  }
  return cap
}

// Keep the four openings genuinely empty from the roof and the horizon.
// Coordinates are fractions of the roof half spans. Each pier narrows at
// mid-height, then flares into the underside of the enclosed top gallery.
export function crownGate(cap,base,face){
  const {p,u,aspect,width,gate:{ink,trim,light,glass,top,lean}}=cap
  const q=basis(p,u),join=top-6,low=base+cap.bands.at(-1)[0],shift=lean*.138
  const ring=(x0,x1,z0,z1,y)=>[
    at(q(x0*aspect,z0*width),y),at(q(x0*aspect,z1*width),y),
    at(q(x1*aspect,z1*width),y),at(q(x1*aspect,z0*width),y)]
  const skin=(a,b,c,mat)=>{
    for(let i=0;i<4;i++){
      const j=(i+1)%4
      const w=Math.hypot(a[i][0]-a[j][0],a[i][2]-a[j][2])
      face(a[i],a[j],b[j],b[i],c,mat,w/2.55,(b[i][1]-a[i][1])/2.55)
    }
  }
  for(const x of [-1,1])for(const z of [-1,1]){
    const leg=(y,a,b)=>ring(x<0?-b:a,x<0?-a:b,z<0?-b:a,z<0?-a:b,y)
    let prev=leg(low,.414,.896)
    const course=(y,a,b,c,mat)=>{
      const next=leg(base+y,a,b)
      skin(prev,next,c,mat)
      prev=next
    }
    course(8,.476,.87,trim,T.brass)
    const mid=(8+join-4.2)*.5
    course(mid-.129,.515-shift*.5,.845-shift*.5,glass,T.curtain)
    course(mid+.129,.515-shift*.5,.845-shift*.5,ink,T.metal)
    course(join-4.2,.554-shift,.819-shift,glass,T.curtain)
    course(join-2.9,.554-shift,.819-shift,ink,T.louver)
    course(join-2.6,.555-shift,.837-shift,light,T.tube)
    course(join,.414-shift,.855-shift,trim,T.brass)
  }
  const deck=(h,r)=>{
    const d=r-shift
    return ring(-d,d,-d,d,base+h)
  }
  // A stepped, backlit coffer is visible beneath the gallery from the street.
  const rim=deck(join,.404),frame=deck(join-.213,.364),lamp=deck(join-.252,.337)
  skin(rim,frame,trim,T.brass)
  skin(frame,lamp,light,T.tube)
  face(...lamp.reverse(),ink,T.metal)
  let prev=deck(join,.912)
  face(...prev.slice().reverse(),ink,T.metal)
  const course=(h,r,c,mat)=>{
    const next=deck(h,r)
    skin(prev,next,c,mat)
    prev=next
  }
  course(top-5.62,.912,trim,T.brass)
  course(top-5.34,.912,light,T.tube)
  course(top-2.25,.842,glass,T.curtain)
  course(top-1.68,.842,ink,T.louver)
  course(top-1.36,.881,trim,T.brass)
  course(top-1.07,.881,light,T.tube)
  course(top-.79,.693,ink,T.metal)
  course(top,.693,ink,T.louver)
  face(...prev,ink,T.metal)
}
