import {Form,ring,mix} from '../infected-form.js'
import {muscle} from './physique.js'
import {tint} from './tailor.js'

// Follow each phalanx in the plane of the curl. The outer edge of a
// bent knuckle travels further than the inside of the same finger.
function digit(b,j,c,s,path,nail,broken){
  const length=path.length
  const row=(r,n,factor=1)=>{
    const [x,y,z,radius,shade=1]=path[r]
    const a=path[Math.max(0,r-1)],d=path[Math.min(length-1,r+1)]
    const dx=d[0]-a[0],dy=d[1]-a[1],h=1/(Math.sqrt(dx*dx+dy*dy)||1)
    const point=(u,v,color,k)=>{
      const f=radius*factor*v*h
      return b.add(j,color,s*(x-dy*f),y+dx*f,z+radius*u*.966,k)
    }
    if(n)return ring(n,(u,v)=>point(u,v,c,shade))
    return [-.58,0,.58].map(u=>point(u,1-.51*u*u,nail,1))
  }
  const rows=path.map((_,r)=>row(r,nail?8:6))
  Form.prototype.loft.call(b,rows,2)
  if(!nail)return flexDigits(b,s,rows)
  // A shallow, curved plate follows the dorsal arc. A broken nail
  // finishes at the first bevel, short of the pad of the finger.
  const plate=[row(length-4,0,1.04),row(length-3,0,1.066)]
  if(!broken)plate.push(row(length-2,0,1.049))
  for(let r=0;r<plate.length;r++){
    if(r)b.join(plate[r-1],plate[r],true)
    for(let k=0;k<3;k++){
      const source=rows[length-4+r][(k+7)%8]
      b.normals[plate[r][k]].copy(b.normals[source])
    }
  }
  if(length===turns.length)flexDigits(b,s,rows,plate)
}

// Bake one hinge per cross section. Integrating the turned segments
// keeps their lengths and the thickness of the pads as the hand closes.
// Offset from that hinge uses the two spare motion bytes on the fingers.
// Store the angle as a negative wind weight. The nail follows its pad.
function curlTable(angles){
  return angles.map((angle,i)=>{
    if(!i)return null
    const arc=(angles[i-1]+angle)*.5
    return {angle,cos:Math.cos(arc)-1,sin:Math.sin(arc),pivot:.5/Math.tan(angle*.5)}
  })
}
const turns=curlTable([0,.36,.53,.78,1.15,1.29,1.48,1.69,1.75,1.75,1.75])
const gloveTurns=curlTable([0,.45,.85,1.49,1.65])

// The stitched cover follows the same knuckle arc as a bare hand.
// Keep the pinkie shorter and graduate the resting curl across the palm.
export function gloveFinger(b,j,c,s,k){
  const size=b.person?.female?.94:1
  const radius=(k===3?9.6:11)*size
  const bend=[12,18,27,33][k]
  const span=[79,84,76,61][k]*size-bend*.24
  const point=(u,x,r,shade)=>[390+x-bend*u*u,766-span*u,27+size*(31-20.5*k+(1.5-k)*u),radius*r,shade]
  digit(b,j,c,s,[point(0,1,1.1,.86),point(.32,10,1,1),point(.59,13,.92,.92),
    point(.89,11,.83,1),point(1,7,.44,.89)])
}

export function bendSection(b,s,ids,angle,x,y,dx,dy,pivot=.5/Math.tan(angle*.5)){
  // Solve (rotation - identity) * offset = displacement.
  const k=s*pivot
  const hingeX=x+dx*.5+k*dy,hingeY=y+dy*.5-k*dx
  for(const i of ids){
    const p=b.points[i]
    b.uv[i*2]=-angle
    b.lids[i*2]=.016*(p.x-hingeX)/96
    b.lids[i*2+1]=(p.y-hingeY)/96
  }
}

function flexDigits(b,s,rows,nail){
  if(!b.flexHands)return
  const angles=nail?turns:gloveTurns
  let ax=0,ay=0,dx=0,dy=0
  for(let r=0;r<rows.length;r++){
    const ids=rows[r],a=b.points[ids[0]],d=b.points[ids[ids.length/2]]
    const x=(a.x+d.x)*.5,y=(a.y+d.y)*.5
    if(r){
      const {angle,cos:c,sin,pivot}=angles[r],t=s*sin
      dx+=c*(x-ax)+t*(y-ay)
      dy+=c*(y-ay)-t*(x-ax)
      bendSection(b,s,ids,angle,x,y,dx,dy,pivot)
      const plate=nail?.[r-rows.length+4]
      if(plate)bendSection(b,s,plate,angle,x,y,dx,dy,pivot)
    }
    ax=x;ay=y
  }
}

const palm=[
  [858,362,20,28,31],[839,366,20,24,30],[818,372,22,22,34],
  [794,380,25,21,39],[775,386,27,19,42],[765,390,28,18,42],
  [756,392,28,14,41],[748,394,28,8,34]
]
const baseZ=[57,37,17,-1]
const tipY=[676,668,680,693]
const curl=[14,25,36,42]
export function bareHand(b,g,s,j){
  const c=g.color,p=b.person
  const loss=p.loss
  const size=(p.female?.926:1)+.033*p.physique.fat
  const wrist=b.wrists?.[s]
  const rim=wrist&&wrist[0].concat(wrist[1].slice(1,-1).reverse())
  const n=rim?.length||16
  const tone=(1-.56*p.physique.fat)*(1+loss*.37)
  // The rim belongs to the forearm. Reuse its exact vertices and joint
  // weights so the skin stays closed when the hand rotates at the wrist.
  const hand=palm.map(([y,x,z,thickness,width],r)=>{
    if(!r&&rim)return rim
    return ring(n,(u,v)=>{
      const side=-v,deep=u*width*size
      const axis=26+(z-26)*size
      const knuckle=muscle(y-766,15)
      let relief=0
      for(const offset of baseZ)
        relief+=muscle(deep-(offset-27)*size*(1-.004*(y-765)),10)
      const bump=relief*muscle(y-785,49)*tone
      const pad=5*muscle(y-801,39)*muscle(u-.41,.73)
      const xx=x+side*(thickness*size+(side>0?(2.4+2*knuckle)*bump:pad))
      const shade=1+Math.max(0,side)*(.081*bump-.15*knuckle*(1-relief))-.09*muscle(y-751,7)
      return b.add(j,c,s*xx,y+u*3,axis+deep,shade)
    })
  })
  Form.prototype.loft.call(b,hand,rim?2:3)
  if(wrist)for(const k of [0,wrist[0].length-1])b.normals[wrist[1][k]].copy(b.normals[wrist[0][k]])
  const nail=loss?0xc2b899:tint(c,1.13)
  const digitAt=(path,broken=false)=>digit(b,j,c,s,path.map(([x,y,z,r,k])=>
    [x,766+(y-766)*size,27+(z-27)*size,r*size,k]),broken?tint(c,.7):nail,broken)
  // Thenar eminence, thumb base, proximal and distal phalanges.
  digitAt([[369,829,37,12],[365,812,45,19],[358,796,56,18],[350,777,68,13],
    [348,768,73,12,.86],[348,761,77,11],[350,753,80,10],[352,748,81,8],[354,745,82,3]])
  for(let k=0;k<4;k++){
    const extend=loss?(s===p.part?.97:.54)+loss*.23:.795
    const bend=curl[k]*extend
    const end=tipY[k]+(loss?0:10)+bend*.335
    const base=baseZ[k],r=k===3?8.4:k===2?9.4:10.2
    const spread=(1.5-k)*(loss?4+loss*2:.77)
    const reach=loss?1:.78
    const point=(u,v,width,shade)=>[
      390+u*reach-bend*v*v,mix(765,end,v),base+spread*v,r*width,shade
    ]
    digitAt([point(1,0,1.23,.97),point(6,.14,1.06,1),point(12,.32,.93,1),
      point(14,.446,1,.83),point(15,.52,.925,1),point(16,.675,.808,1),
      point(16,.733,.862,.89),point(14,.81,.822,1),point(12,.91,.817,1),
      point(11,.974,.627,1),point(9,1,.236,.91)],loss&&k===p.broken)
  }
}
