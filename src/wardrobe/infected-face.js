import {heads} from '../infected-head.js'
import {roll} from '../geo.js'
import {v} from '../infected-form.js'
import {limit} from './tailor.js'
import {grain} from './hair-relief.js'

const bell=(x,r)=>Math.max(0,1-(x/r)**2)**2

// Crowd rigs have different head joints and different offsets between
// those joints and the eyes. Use the same datum as the animated proxy.
// This is a local pattern anchor, never a change to the shared skeleton.
export function fitInfectedHead(b){
  const [x,y,z]=heads[b.model],unit=.57+.43*b.scale
  b.anchor.Head.set(x,y-101*unit,z-54*unit)
}

// The same edge budget as the fine wisps. Group those strands into
// wind-tangled locks, rooted in the second row of the actual scalp.
// Leave the ears and the hem of a longer hairstyle clear.
export function looseHair(b,f,rings,short,falling){
  const count=rings[0].length,tangent=v()
  const fine=short||f.hairstyle==='brush'
  const extent=fine?.24:falling?1.1:.76
  for(let j=0;j<count;j+=3){
    if(falling&&j>=12&&j<count-12)continue
    const group=roll(b.seed,5500+j),k=j+Math.floor(3*group)
    const sway=roll(b.seed,5700+j)-.5
    const fall=(7+18*group*group)*extent*(.87+.26*f.loss)
    const w=(1.92+3.3*group)*(fine?.46:1)
    const turn=(f.part*6+sway*14)*extent
    let before
    for(let r=0;r<4;r++){
      const row=rings[Math.max(0,2-r)],root=row[k]
      tangent.subVectors(b.points[row[(k+1)%count]],b.points[row.at(k-1)]).normalize()
      const section=[]
      for(let s=-1;s<=1;s+=2){
        const tip=r===3
        const offset=tip?turn:s*w*(r===2?.58:1)+turn*r*r*.092
        const i=b.add('Head',f.hair,0,1640,0,.9+.15*group+.06*s)
        const n=b.normals[i].copy(b.normals[root])
        const p=b.points[i].copy(b.points[root]).addScaledVector(tangent,offset)
        p.addScaledVector(n,tip?fall*.28+.7:!r?-1.5:r===1?1.1+w*.37:1.23)
        if(tip)p.y-=fall
        n.addScaledVector(tangent,s*.17).normalize()
        grain(b,i,offset*.057,.42-.162*r,17,f.skin)
        section.push(i)
        if(tip)break
      }
      if(r===3)b.triangles.push(before[0],section[0],before[1])
      else if(r)b.join(before,section,true)
      before=section
    }
  }
}

// Millimetres between the teeth, before the live bite. A tight jaw
// stays clenched in early decay. The same value survives promotion.
export function jawOpening(loss,open){
  const slack=limit((open-11-14*loss)*.245-.28)
  return .18+12*slack*slack+loss*(.35+1.47*slack)
}

// Shape the living person's existing mesh. Set the attachment of the
// lower lip from the atlas, so the slack jaw actually opens at the teeth.
// Nothing outside the chin moves, including the rim shared with the neck.
export function infectedFace(b,f,grid){
  const eye=b.fit('Head',0,1640,0),unit=.57+.43*b.scale
  const {loss,mouth,eyesApart,eyeSpan}=f
  const torque=f.wound*.25
  const gape=jawOpening(loss,f.open)
  // Fabric coordinates are spare on skin. Pack the iris swatch,
  // hair brightness and beard choice into one normalised channel.
  const pigment=f.iris+8*(f.beard?2:+f.stubble)+.04+.91*(f.hair>>16)/255
  const dye=Math.round(65535*pigment/24),gap=Math.round(65535*gape/20)
  for(const row of grid)for(const i of row){
    const j=4*i,p=b.points[i],z=(p.z-eye.z)/unit
    b.texels[2*i]=dye
    b.texels[2*i+1]=gap
    if(b.lids)b.lids[2*i+1]=0
    if(z<33)continue
    const y=(p.y-eye.y)/unit
    if(y>43)continue
    const x=(p.x-eye.x)/unit,a=Math.abs(x),s=Math.sign(x)
    const u=y/f.length,t=(a-eyesApart)/eyeSpan
    const front=limit((z-33)/30)
    let relief=0,shade=1
    if(y> -25){
      // Lay the globe inside a deep orbit. One brow draws down more
      // than the other, with a harder infraorbital fold on that side.
      const h=(y-f.tilt*t)/f.aperture
      const eye=bell(t,1.17)*bell(h,1.56)
      const fold=bell(t,1.44)*bell(h+1.95-.41*t*t,1.35)
      const ridge=bell(t,1.76)*bell(y-f.brow-f.arch*(1-t*t),10)
      const pinch=bell(t+.85,1.05)*bell(y-8,12)
      relief+=(1.36+.136*(a-eyesApart))*eye+(.84+.24*f.ridge)*ridge+
        (.87+.27*f.squint+.68*s*torque)*pinch-(1.1+.76*f.age+.79*loss)*fold-1.77*bell(t,1.69)*bell(y,16)
      shade-=(.085+.1*loss)*fold+.043*pinch
    }
    if(u< -7){
      const nose=a/f.nose
      const nostril=bell(nose-8.3,4.2)*bell(u+42,3.7)
      const wing=bell(nose-12,6.2)*bell(u+39,6)
      const cheek=bell(a-43,17)*bell(u+22,17)
      const furrow=bell(a-18+.39*(u+40),6.2)*bell(u+53,21)
      const hollow=bell(a-44,20)*bell(u+50,24)
      const side=1+.43*torque*s
      relief+=2.69*wing-2.23*nostril+1.61*cheek-
        (1.4+.76*f.age)*furrow-(1.22+loss*2.4)*side*hollow
      shade-=.24*nostril+.064*furrow+.135*side*hollow
    }
    if(u< -45){
      const width=a/mouth,h=u+63-f.smile*width*width
      const corner=bell(width-1,.36)*bell(h+1,9)
      const lip=bell(width,1.16)
      const cleft=lip*bell(h,7)
      relief+=lip*(2.21*bell(h-7,5.8)+2.37*bell(h+10,6.4))-3.65*cleft-1.6*corner
      shade-=.05*cleft+.106*corner
      const jaw=limit((b.finishData[j+3]*887-617)/53)*limit((61-a)/33)*limit((z-45)/24)
      p.x+=unit*jaw*(1.3+loss*2.1)*torque
      if(b.lids)b.lids[2*i+1]=-jaw
      else{
        // The middle band has no motion attributes. Carry the resting
        // aperture through the transition using the same two landmarks.
        p.y-=jaw*gape
        p.z-=jaw*gape*.33
        b.finishData[j+3]=limit(b.finishData[j+3]+jaw*gape*6.1/887)
      }
    }
    p.z+=unit*front*relief
    for(let c=0;c<3;c++)b.color[3*i+c]*=1+(shade-1)*front
  }
}
