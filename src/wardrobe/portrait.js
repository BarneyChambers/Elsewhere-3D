import {roll} from '../geo.js'
import {Form,mix,v} from '../infected-form.js'
import {limit,tint} from './tailor.js'

// Coordinates in millimetres from the centre of the eyes. Caps, glasses,
// facial hair and masks share this datum. Positive Z points out of the face.
const skinTones=[0xc88e69,0x9e6545,0xe2aa86,0x805039,0xbe855e,0xefbd9b,0xb37556,0xd19777]
const hairTones=[0x39251b,0x221d1b,0x593726,0x996339,0x833e21,0x432b1e,0x272221,0xac814e]
const irisTones=[0x513221,0x563422,0x6b482c,0x526451,0x364e5c,0x3b281b,0x65828d,0x75552f]
const progression=[0,.038,.14,.28,.51,.76,1]
const sides=[-1,1]
function blend(a,b,t){
  const channel=k=>Math.round(mix(a>>k&255,b>>k&255,t))<<k
  return channel(16)|channel(8)|channel(0)
}

// Infection modifies an existing person. Random choices never depend on
// elapsed time, level of detail, draw order, coverage or the clothing ID.
export function features({seed,stage,preset}){
  const at=i=>roll(seed,1001+i)
  const range=(i,a,b)=>mix(a,b,at(i))
  const loss=progression[stage+1],age=preset===13?1:at(0)**2
  const grey=limit((age-.58)*2.35)
  const hair=blend(hairTones[Math.floor(at(1)*8)],0xa6a29a,grey)
  const base=skinTones[Math.abs(seed)%skinTones.length]
  const skin=blend(base,0x797d66,.68*loss)
  return {
    skin,loss,age,hair,
    eyes:blend(irisTones[Math.floor(at(2)*8)],0xb2b69b,loss*.84),
    width:range(3,.932,1.05),jaw:range(4,.839,1.106),length:range(5,.936,1.078),
    eyesApart:range(6,30,34),eyeSpan:range(7,12,14.7),aperture:range(8,4.3,5.65),
    tilt:range(9,-1.2,2.3),brow:range(10,12.5,17),arch:range(11,1.4,5.2),
    thickness:range(12,3,6.4),bridge:range(13,-2.4,3.3),nose:range(14,.83,1.18),
    tip:range(15,-3.4,3.1),mouth:range(16,20,26.5),smile:range(17,-.5,2.7),
    lip:range(18,3,5.2),cheek:range(19,-1.6,3.1),chin:range(20,-3,2.5),
    style:Math.floor(at(21)*5),part:at(22)>.5?-1:1,
    open:loss*loss*14,stubble:at(23)<.21,ear:range(24,.86,1.1),
    beard:at(23)<.094,cleft:range(25,0,2.2)
  }
}

// The first four contours describe the mandibular arch. Project the
// bridge only near the midline. The lip contour stops before the cheeks.
const skull=[
  // y, half breadth, nape, centre, orbit, cheek, temple, depth at ear
  [-105,23, 31, 73,70,65,57,43],
  [ -98,39,-10, 86,82,74,58,24],
  [ -88,54,-46, 90,86,77,56,12],
  [ -76,62,-64, 91,86,78,55, 6],
  [ -63,67,-77, 95,90,79,57, 3],
  [ -51,69,-85, 96,91,80,58, 2],
  [ -45,71,-91,100,91,81,59, 1],
  [ -40,72,-95,113,91,82,60, 0],
  [ -35,73,-99,115,91,82,60, 0],
  [ -25,75,-103,110,91,83,62, 0],
  [ -14,76,-106,104,89,82,62, 0],
  [  -6,76,-109,100,86,79,60, 0],
  [   1,76,-110, 98,85,78,60, 0],
  [   9,76,-111, 98,89,81,62, 0],
  [  18,77,-112, 99,94,85,64, 0],
  [  31,78,-112, 99,94,85,65, 0],
  [  52,79,-108, 96,91,82,64, 0],
  [  73,76,-101, 88,83,76,58,-1],
  [  92,66,-86, 71,67,60,46,-3],
  [ 107,46,-66, 47,43,39,27,-5],
  [ 115,23,-37, 20,18,16,10,-7]
]
const widths=[0,.109,.21,.294,.426,.60,.765,.899,1,.912,.727,.443,0]
const arc=[0,.425,.744,.93,1]
const detail=[
  [0,1,2,3,4,5,6,7,8,9,10,11,12],
  [0,2,4,5,6,8,10,11,12],
  [0,4,6,8,10,12]
]
const levels=[
  skull.map((_,i)=>i),
  [0,2,4,5,7,8,10,12,14,16,18,20],
  [1,4,8,12,15,18,20]
]
const bell=(x,w)=>Math.max(0,1-(x/w)**2)**2
function contour(f,index){
  const [y,breadth,back,centre,orbit,cheek,temple,edge]=skull[index]
  const {loss,nose,bridge,length,open}=f
  const jaw=limit((-y-31)/58),socket=bell(y+2,22),hollow=bell(y+46,34)
  const w=breadth*f.width*(1+jaw*(f.jaw-1))-(6.2*hollow+3*jaw)*loss
  const yy=y<0?y*length-open*limit((-y-64)/22):y
  const depth=centre+bridge*bell(y+23,32)+f.tip*bell(y+38,11)+f.chin*jaw
  const ala=bell(y+40,11),ridge=bell(y+21,38)
  const mid=orbit-5.5*loss*socket+f.chin*jaw*.65
  const outer=cheek+f.cheek*bell(y+30,48)-10.2*loss*hollow
  const z=[depth-f.cleft*bell(y+89,12),mix(depth,mid,.10+.19*ridge)-1,mix(depth,mid,.44+.38*ridge)+ala*4,
    mix(depth,mid,.79+.21*ridge)+ala*2,mid,outer,mix(outer,temple,.68),
    mix(temple,edge,.34),edge]
  return k=>{
    const i=Math.abs(k),side=Math.sign(k)
    const x=side*w*widths[i]*(i>0&&i<4?1+(nose-1)*bell(y+34,38):1)
    const d=i<9?z[i]:mix(edge,back,arc[i-8])
    return [x,yy,d]
  }
}

function skullMesh(b,f){
  const {skin,loss}=f
  const half=detail[b.lod],path=[...half,...half.slice(1,-1).reverse().map(i=>-i)]
  const curves=levels[b.lod].map(i=>contour(f,i))
  const points=curves.map(c=>path.map(c))
  const rows=points.map(row=>row.map(([x,y,z],j)=>{
    const side=Math.abs(path[j]),front=side<7
    const eye=front?bell(y+6,18)*bell(Math.abs(x)-32,24):0
    const cheek=front?bell(y+36,22)*bell(Math.abs(x)-47,26):0
    const beard=f.stubble&&side<8?limit((-y-52+Math.abs(x)*.37)/37):0
    const colour=blend(blend(skin,0xa44938,cheek*(1-loss)*.105),f.hair,beard*(f.beard?.89:.33))
    const shade=1-eye*(.061+f.age*.063+loss*.29)-loss*.21*cheek-.086*limit((-y-90)/14)
    return b.add('Head',colour,x,1640+y,z,shade)
  }))
  // The crown belongs to the hair shell. Stop the skin once a whole
  // band lies above the highest possible hairline, including at LOD.
  Form.prototype.loft.call(b,rows,1,r=>points[r-1][0][1]>87)
  // Surface samples let eyelids and lips follow changes in face width,
  // cheek mass and jaw height without leaving a floating flat decal.
  function surface(x,y){
    const rowZ=row=>{
      let j=1
      while(j<half.length-1&&row[j][0]<x)j++
      const a=row[j-1],d=row[j]
      return mix(a[2],d[2],limit((x-a[0])/(d[0]-a[0])))
    }
    let i=1
    while(i<points.length-1&&points[i][0][1]<y)i++
    const a=points[i-1],d=points[i]
    return mix(rowZ(a),rowZ(d),limit((y-a[0][1])/(d[0][1]-a[0][1])))
  }
  return {path,points,surface}
}


// Curved ribbons keep the eyes and lip line continuous around the head.
function expression(b,f,surface){
  const {skin,loss,hair,eyes,eyesApart,eyeSpan:span,aperture,open}=f
  const ink=blend(0x392420,0x332d29,loss)
  function pin(x,y,h,c){
    const i=b.add('Head',c,x,1640+y,surface(Math.abs(x),y)+h)
    b.normals[i].set(x*.0085,0,1).normalize()
    return i
  }
  const strip=(a,d)=>b.join(a,d,true)
  const oval=(c,x,y,w,h,z,n=10)=>{
    const ids=[]
    for(let k=0;k<n;k++){
      const a=k*Math.PI*2/n
      ids.push(pin(x+Math.sin(a)*w,y+Math.cos(a)*h,z,c))
    }
    b.fan(ids)
  }
  const sclera=blend(0xe5dccc,0xaaa993,loss)
  const eyelid=blend(skin,ink,.21+.18*loss)
  for(const s of sides){
    const at=t=>s*(eyesApart+t*span)
    const high=aperture*(1+loss*.17)
    const steps=b.close?[-1,-.74,-.39,0,.4,.76,1]:[-1,-.5,0,.5,1]
    function lid(h,height,z,c){
      return steps.map(t=>{
        const curve=(1-t*t)**.8
        const y=f.tilt*t+h*high*curve+height*curve
        return pin(at(t),y,z+curve*.65,c)
      })
    }
    const up=lid(1,0,2.05,sclera),down=lid(-.78,0,2,sclera)
    const middle=lid(.05,0,3.2,sclera)
    strip(up,middle)
    strip(middle,down)
    const x=at(0),h=aperture*.82,centre=surface(eyesApart,0)+5.2
    // Coplanar circles in a common tangent frame. Projecting the pupil
    // and iris separately onto the curved socket can shear the pupil.
    const disc=(colour,dx,dy,w,height,z,n=12)=>{
      const rim=[]
      for(let i=0;i<n;i++){
        const a=i*Math.PI*2/n,u=dx+Math.sin(a)*w
        const j=b.add('Head',colour,x+u,1640+.34+dy+Math.cos(a)*height,centre-u*.24*s+z)
        b.normals[j].set(s*.24,0,1).normalize()
        rim.push(j)
      }
      b.fan(rim)
    }
    disc(eyes,0,0,5.36,h,0,b.close?12:6)
    if(b.close){
      disc(blend(0x17151a,eyes,loss*.76),0,0,2.59,2.56,.28)
      if(loss<.72)disc(0xf5efdf,-1.51,1.49,.92,.88,.56,6)
      strip(lid(1,0,2.75,ink),lid(1,1.38,2.52,ink))
      strip(lid(1,1.4,2.5,eyelid),lid(1,4.6,.4,tint(skin,.94)))
      strip(lid(-.78,0,2.56,eyelid),lid(-.78,-3,.48,tint(skin,.96-loss*.23)))
    }
    const brow=upper=>[-1,-.52,.05,.52,1].map((t,i)=>{
      const y=f.brow+f.arch*(1-t*t)-t*1.9+upper*f.thickness*[.65,1,.89,.63,.09][i]
      return pin(s*(eyesApart+t*span*1.48),y,1.51,blend(hair,ink,.41))
    })
    strip(brow(1),brow(0))
    if(b.close)oval(blend(skin,ink,.56),s*8.1*f.nose,-43.1*f.length,3.1,1.21,1.25,7)
  }
  const lip=blend(skin,0x8f423e,.41-loss*.09),shadow=blend(ink,lip,.22)
  const mouth=([c,h,z])=>[-1,-.72,-.36,0,.36,.72,1].map(t=>{
    const y=-62*f.length+f.smile*t*t-loss*Math.abs(t)*3
    const curve=1-t*t
    const dy=h*(h>0?1-.22*bell(t,.34):1)
    return pin(t*f.mouth,y+curve*dy,z*curve+1.4,c)
  })
  strip(mouth([lip,f.lip,1]),mouth([tint(lip,.83),.3,2.6]))
  strip(mouth([shadow,.35,2.7]),mouth([shadow,-1.05-open,2.53]))
  strip(mouth([tint(lip,1.08),-1.07-open,2.52]),mouth([lip,-f.lip-1.65-open,.2]))
  if(open>5&&b.close)for(let i=-2;i<=2;i++){
    const x=i*5.55,y=-62*f.length-.16
    b.fan([[x-2.58,y],[x+2.58,y],[x+2.5,y-2.94],[x-2.5,y-3.29]].map(
      ([x,y])=>pin(x,y,4.45,0xb8ae93)))
  }
}
// Heights along the scalp from temple to temple. Use the same mesh for
// crown and fringe so the part can't open a gap during a head turn.
const cuts=[
  [57,69,72,70,66,63,62,63,66,70,72,69,57],
  [31,59,53,42,39,46,48,53,56,70,64,50,38],
  [43,66,65,62,57,53,50,46,43,53,62,65,45],
  [38,63,70,72,73,73,71,72,74,72,70,64,42],
  [37,48,44,51,41,39,46,36,42,44,41,51,39]
]
function hairline(b,f,mesh,covered){
  const {path,points}=mesh
  const {style,part,hair,loss}=f
  const short=style===0||covered
  const height=short?3.8:[0,15,17,9,14][style]
  const bands=(b.far?[0,.51,.83,1]:[0,.12,.25,.4,.55,.7,.83,.94,1]).map(t=>path.map((j,k)=>{
    const side=Math.sign(j),i=Math.abs(j)
    const front=i<7
    const parted=front&&side===part&&i===3&&!short
    const start=front?cuts[short?0:style][6+j*part]+f.age*5+loss*4:
      i===7?(short?33:8):i===8?3:i===9?6:i===10?-32:-49
    const y=mix(start,115,t)
    let a=0
    while(a<points.length-2&&points[a+1][k][1]<y)a++
    const from=points[a][k],to=points[a+1][k],u=limit((y-from[1])/(to[1]-from[1]))
    const loft=height*t+(front&&!short?4:1)
    const fringe=!short&&front&&style!==3?Math.sin(t*Math.PI)*(1-(i/7)**2):0
    const thick=1.056+loft*.0016+fringe*(parted?.022:.11)
    const x=mix(from[0],to[0],u)*thick
    const z=mix(from[2],to[2],u)*thick
    const shift=short?0:part*(6*t*t*t-10*fringe)
    return b.add('Head',hair,x-shift,1640+y+loft,z,(parted?.76:.94)+.09*t+.054*fringe*Math.sin(j*2))
  }))
  Form.prototype.loft.call(b,bands,2)
  if(b.far||covered)return
  if(style===3){
    b.ball('Head',hair,0,1666,-119,48,48,42)
    b.loft('Head',hair,[[1512,28,23,0,-101],[1540,45,33,0,-100],[1604,68,37,0,-88],[1655,61,34,0,-83]],12)
  }
}

function ear(b,f,s){
  const rim=[[9,8],[13,-2],[9,-12],[3,-15],[-10,-14],[-21,-10],[-32,-9],[-38,-4],[-37,6],[-23,11],[-10,12]]
  const rows=[[.83,66,.91],[1,79,1.01],[.84,84,1.06],[.63,82,.93],[.38,80,.77]].map(
    ([radius,w,shade])=>rim.map(([y,z])=>b.add('Head',f.skin,
      s*(w*f.width+y*.098-z*.22),1626+(y+14)*radius*f.ear,4+z*radius,shade)))
  Form.prototype.loft.call(b,rows,2)
}

// Anchor the nape inside the skull. A cylinder driven only by the torso
// can project past a jaw when the head turns or the shoulders lean.
export function neck(b,skin){
  const rows=[[1402,65,64,0],[1450,55,54,.08],[1503,49,48,.55],[1551,48,50,.92],[1588,45,43,1]]
  const n=b.count(14,10,6)
  const bands=rows.map(([y,w,d,t])=>Array.from({length:n},(_,k)=>{
    const a=2*Math.PI*k/n,x=w*Math.sin(a),z=d*Math.cos(a)
    const i=b.add('Spine02',skin,x,y,z,.94-.12*t)
    b.points[i].lerp(b.fit('Head',x,y,z-22),t)
    b.rig.splice(4*i,4,...b.bone('Spine','Head',t))
    return i
  }))
  Form.prototype.loft.call(b,bands,0)
}

export function face(b,f,covered){
  const mesh=skullMesh(b,f)
  if(!b.far){
    expression(b,f,mesh.surface)
    for(const s of sides){
      const x=75*s*f.width
      if(b.close)ear(b,f,s)
      else b.ball('Head',f.skin,x,1628,4,9,23*f.ear,12,7)
    }
  }
  hairline(b,f,mesh,covered)
}
