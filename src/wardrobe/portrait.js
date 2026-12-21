import {physique as proportions} from './physique.js'
import {roll} from '../geo.js'
import {Form,mix,v} from '../infected-form.js'
import {limit,tint} from './tailor.js'

// Coordinates in millimetres from the centre of the eyes. Caps, glasses,
// facial hair and masks share this datum. Positive Z points out of the face.
export const skinTones=[0xc88e69,0x9e6545,0xe2aa86,0x805039,0xbe855e,0xefbd9b,0xb37556,0xd19777]
export const hairTones=[0x39251b,0x221d1b,0x593726,0x996339,0x833e21,0x432b1e,0x272221,0xac814e]
export const irisTones=[0x513221,0x563422,0x6b482c,0x526451,0x364e5c,0x3b281b,0x65828d,0x75552f]
const progression=[0,.29,.39,.53,.68,.84,1]
const pallor=[0x8d9279,0x969987,0x8a918e,0xa59e80]
const sides=[-1,1]
// Shared cuts deliberately overlap. A hairstyle belongs to a person, not
// their occupation, and remains stable under hats and through infection.
const maleCuts=['crop','part','pompadour','caesar','fade','curls','crop','quiff','topknot','waves','brush','fade']
const femaleCuts=['bob','lob','braid','chignon','ponytail','waves','pixie','curls','coils','fringe','topknot','plaits']
export const haircuts=female=>female?femaleCuts:maleCuts

// Legacy survivor codes put more of the six-bit range into a shaved
// face. Keep those probabilities and saved looks when using named styles.
export const beardStyle=value=>value<.17?2:value<.4?1:0
function blend(a,b,t){
  const channel=k=>Math.round(mix(a>>k&255,b>>k&255,t))<<k
  return channel(16)|channel(8)|channel(0)
}

// Infection modifies an existing person. Random choices never depend on
// elapsed time, level of detail, draw order, coverage or the clothing ID.
export function features({seed,stage,preset},female=false,traits,build,bodySeed=seed){
  const at=i=>traits&&i<36?(traits[i]+.5)/64:roll(seed,1001+i)
  const range=(i,a,b)=>mix(a,b,at(i))
  const loss=progression[stage+1],age=!traits&&preset===13?1:at(0)**2
  const grey=limit((age-.58)*2.35)
  const hair=blend(hairTones[Math.floor(at(1)*8)],0xb5b0a7,grey)
  const base=skinTones[traits?traits[36]>>3:Math.abs(seed)%skinTones.length]
  const skin=loss?blend(base,pallor[Math.floor(at(36)*4)],.42+.43*loss):base
  const cuts=haircuts(female)
  const style=Math.floor(at(21)*cuts.length),facial=female?0:beardStyle(at(23))
  const shape=(i,a,b,c,d)=>female?range(i,c,d):range(i,a,b)
  const physique=proportions(bodySeed,female,traits,build)
  return {
    skin,loss,age,hair,female,physique,traits,
    eyes:blend(irisTones[Math.floor(at(2)*8)],0xd0d9bf,loss?.46+.46*loss:0),
    squint:range(37,1,4.7),wound:range(38,-4,4),broken:1+Math.floor(at(39)*3),
    width:shape(3,.955,1.056,.915,1.015),jaw:shape(4,.938,1.126,.795,.985),
    length:shape(5,.986,1.084,.896,.996),
    eyesApart:shape(6,30,34,29.8,33.1),eyeSpan:shape(7,12,14.7,12.9,15.4),
    aperture:shape(8,4.3,5.65,5,6.18),tilt:shape(9,-1.2,2.3,-.36,2.81),
    brow:shape(10,12,16.5,14.9,18.4),arch:shape(11,1.3,4,3.4,6.4),
    thickness:shape(12,4.2,6.9,2.3,4.4),bridge:shape(13,-1.6,4.2,-4,1.4),
    nose:shape(14,.915,1.18,.77,1.012),tip:shape(15,-2.4,3.1,-5.3,.8),
    mouth:range(16,20,26.5),smile:range(17,-.5,2.7),
    lip:shape(18,2.9,4.9,4.1,6.3),cheek:shape(19,-2.2,2.2,.2,4.7),
    chin:shape(20,-1.5,3.4,-4.5,1.6),style,hairstyle:cuts[style],part:at(22)>.5?-1:1,
    open:loss?range(40,11,17)+loss*14:0,stubble:facial>0,ear:shape(24,.89,1.1,.82,1.02),
    beard:facial===2,cleft:shape(25,0,2.7,0,1.1),
    beardLength:range(31,8,29),strand:range(32,.83,1.16),volume:range(33,.87,1.13),
    cheekbone:shape(34,-1.9,1.7,.3,3.2),ridge:shape(35,.7,3.8,-1.4,1.1)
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
function contour(f,index,mapped){
  const [y,breadth,back,centre,orbit,cheek,temple,edge]=skull[index]
  const {loss,nose,bridge,length,open}=f
  const jaw=limit((-y-31)/58),socket=bell(y+2,22),hollow=bell(y+46,34)
  const w=breadth*f.width*(1+jaw*(f.jaw-1))-(6.2*hollow+3*jaw)*loss+f.cheekbone*bell(y+22,32)
  const yy=y<0?y*length-(mapped?.22:1)*open*limit((-y-61)/21):y
  const depth=centre+bridge*bell(y+23,32)+f.tip*bell(y+38,11)+f.chin*jaw
  const ala=bell(y+40,11),ridge=bell(y+21,38)
  const mid=orbit-(mapped?2.8:5.5)*loss*socket+f.chin*jaw*.65+f.ridge*bell(y-17,24)
  const outer=cheek+f.cheek*bell(y+30,48)-(mapped?5.6:10.2)*loss*hollow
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

// Correspondence in millimetres, independent of model scale and skinning.
// Place the landmarks before the bind-space modifiers so that creases and
// pigment travel with the nose, cheek, eyelids and moving jaw.
function complexion(b,f,i,x,y,z){
  const {female,eyesApart,eyeSpan,aperture}=f
  const a=Math.abs(x)
  // Undo jaw displacement for pigment lookup. The lip and incisors
  // follow the moving surface without stretching into the chin.
  const drop=f.open*.22
  const u=y<0?(y+drop*limit((-y-61*f.length)/(21*f.length+drop)))/f.length:y
  const side=Math.sign(x),t=(a-eyesApart)/eyeSpan
  const center=female?450:1342,eyeY=female?254:232
  const eye=bell(u,35)*limit(a/14)*limit((65-a)/12)
  const lip=bell(u+64,19)*limit((43-a)/15)
  const nose=bell(u+39,17)*limit((28-a)/11)
  const scale=female?5.84:5.66
  let px=a*scale
  px=mix(px,180+81*t,eye)
  px=mix(px,a*6.05/f.nose,nose)
  px=mix(px,a*(female?140:147)/f.mouth,lip)
  let py=eyeY-u*(u<0?(female?6.21:6.39):5.55)
  if(f.loss){
    py-=bell(u+40,15)*9
    py+=bell(u+63,22)*(female?-2:4)
    // Compress the unbroken upper forehead strip into the hairline.
    // Fold the lateral sample inward before reaching the source ears.
    if(py<84)py=84*Math.exp((py-84)/111)
    px=mix(px,291+(a-50)*3,limit((a-44)/13))
  }else if(py<75)py=75*Math.exp((py-75)/132)
  const seam=y-(f.tilt-(female?1.4:.7))*t
  const brow=bell(y-16,12)
  const browY=f.brow+f.arch*(1-t*t)
  const shift=(browY-(female?16:13)-(female?5:2)*(1-t*t))
  py+=eye*(seam*(5.66-30/aperture)+(y-seam)*5.6)
  py+=brow*limit(a/11)*limit((64-a)/12)*(shift*4+(y-browY)*(f.thickness-(female?3.4:5.4))*1.35)
  py+=lip*((f.smile+1.4)*(a/f.mouth)**2*5+(u+63)*(f.lip-(female?5:4))*.92)
  py+=nose*f.tip*2.6
  // The atlas only covers the central face. Fade on the temples, at
  // the mandibular edge and above the brow, before reaching the crop.
  let mask=f.loss?limit((378-px)/63)*limit((864-py)/63):
    limit((355-px)/72)*limit((850-py)/87)*limit(py/36)
  if(!f.loss&&z<54){
    // The source ends at the ear. Reflect a clean patch of cheek
    // around the jaw instead of projecting eyes onto the nape.
    px=316-119*Math.abs(1-Math.abs(z)/42)
    py=356+limit((7-u)/91)*284
    mask=.72*limit((52-z)/19)*limit((a-28)/32)*limit((u+96)/21)
  }
  // Soften the dark stubble printed on the male face when shaved.
  // Retain the lips, nose and the shadow beneath the chin.
  if(!female&&!f.loss&&!f.stubble&&u< -27&&z>0){
    const jaw=limit((-u-53+.37*a)/11)*limit((u+103)/12)*limit(z/38)
    const lips=limit((Math.abs(u+63)-5)/9)+limit((a-f.mouth)/8)
    mask*=1-.7*jaw*limit(lips)
  }
  const j=4*i
  // Infection stage and blood setting are constant over each head.
  // Keep the shader branch independent of interpolated UVs.
  b.finishData[j]=f.loss?-(b.blood?14:12)-f.loss*.8:-4-irisTones.indexOf(f.eyes)-.5*f.age
  b.finishData[j+1]=mask
  // Positive Z is reserved for blood on all materials. Encode the
  // portrait coordinate below zero and restore it in the vertex shader.
  b.finishData[j+2]=-(center+side*Math.min(f.loss?336:390,px))/1774
  b.finishData[j+3]=limit(py/887)
  if(b.lids&&!f.loss)b.lids[i*2]=.001*seam*bell(seam,22)*bell(t,1.6)
}

// Interpolate the contour cage, retaining its original vertices for hair,
// beard and equipment attachment. Subdivide just the close skin surface.
function refineFace(b,f,points,rows){
  const last=points.length-1,n=points[0].length
  const cubic=(a,c,d,e,t)=>c+.5*t*(d-a+t*(2*a-5*c+4*d-e+t*(3*(c-d)+e-a)))
  const sample=(r,k,j,t)=>{
    const p=points[r]
    return cubic(p[(k+n-1)%n][j],p[k][j],p[(k+1)%n][j],p[(k+2)%n][j],t)
  }
  const mesh=[]
  for(let r=0;r<=last;r++){
    const steps=r===last?1:r<16?2:1
    for(let h=0;h<steps;h++){
      const row=[]
      for(let k=0;k<n;k++){
        const front=k<7||k>=n-7
        const width=front?3:1
        for(let j=0;j<width;j++){
          const coord=d=>cubic(sample(Math.max(0,r-1),k,d,j/width),sample(r,k,d,j/width),
            sample(Math.min(last,r+1),k,d,j/width),sample(Math.min(last,r+2),k,d,j/width),h/steps)
          const x=coord(0),y=coord(1),z=coord(2)
          const a=Math.abs(x),u=y/f.length
          const eye=bell(a-f.eyesApart,f.eyeSpan*1.33)
          const tip=bell(a/f.nose,9)*bell(u+37,9)
          const wing=bell(a/f.nose-12,6)*bell(u+40,6)
          const lip=bell(a,f.mouth*1.21)
          const relief=front?4.8*eye*bell(y,10)-1.7*eye*bell(y-9,5)+
            tip*3.2+wing*3-2.3*bell(a/f.nose-8,4)*bell(u+43,3.8)+
            lip*(2.6*bell(u+59,5)+3.2*bell(u+67,6)-1.9*bell(u+76,6))-
            bell(a,3)*bell(u+51,6)+1.8*bell(a-43,18)*bell(y+20,16):0
          const smoothForehead=limit((u-8)/18)*limit((78-u)/20)
          const cavity=f.loss*bell(a,f.mouth)*bell(u+65,7)
          const depth=z+relief-3.8*cavity+(.5*bell(a-10,12)+.4*bell(a-18,11))*smoothForehead
          let i
          if(!h&&!j){
            i=rows[r][k]
            b.points[i].copy(b.fit('Head',x,1640+y,depth))
          }else i=b.add('Head',f.skin,x,1640+y,depth)
          const beard=f.stubble&&!f.loss?limit((-u-57+a*.37)/36)*limit((z+2)/33):0
          const shade=1-.13*limit((-y-85)/19)-.12*bell(a-68,20)*bell(y,63)
          const colour=blend(f.skin,f.hair,beard*(f.beard?.85:.25))
          for(let c=0;c<3;c++)b.color[3*i+c]=shade*((colour>>(16-8*c))&255)/255
          complexion(b,f,i,x,y,z)
          if(f.loss)b.finishData[i*4+1]*=limit((z+5)/51)
          row.push(i)
        }
      }
      mesh.push(row)
    }
  }
  // Smooth changes of curvature across the sparse cheek and forehead
  // stations without flattening the smaller nasal and labial landmarks.
  const width=mesh[0].length
  const nextZ=new Float32Array(mesh.length*width)
  for(let pass=0;pass<3;pass++){
    for(let r=1;r<mesh.length-1;r++)for(let k=0;k<width;k++){
      const p=b.points[mesh[r][k]]
      const a=b.points[mesh[r-1][k]],d=b.points[mesh[r+1][k]]
      const left=b.points[mesh[r][(k+width-1)%width]],right=b.points[mesh[r][(k+1)%width]]
      const vertical=mix(a.z,d.z,(p.y-a.y)/(d.y-a.y))
      const broad=(k>=7&&k<=width-7)||r>=27
      nextZ[r*width+k]=mix(p.z,.6*vertical+.2*(left.z+right.z),broad?.86:.26)
    }
    for(let r=1;r<mesh.length-1;r++)for(let k=0;k<width;k++)b.points[mesh[r][k]].z=nextZ[r*width+k]
  }
  const crown=b.fit('Head',0,1727,0).y
  Form.prototype.loft.call(b,mesh,1,r=>b.points[mesh[r-1][0]].y>crown)
  // Blend the normals across the wider cheek stations.
  for(let r=2;r<mesh.length-2;r++)for(let k=0;k<width;k++){
    if(r<26&&(k<6||k>width-6))continue
    const normal=b.normals[mesh[r][k]]
    normal.addScaledVector(b.normals[mesh[r-1][k]],.48)
      .addScaledVector(b.normals[mesh[r+1][k]],.48).normalize()
  }
}

function skullMesh(b,f){
  const {skin,loss}=f
  const half=detail[b.lod],path=[...half,...half.slice(1,-1).reverse().map(i=>-i)]
  const curves=levels[b.lod].map(i=>contour(f,i,!b.far))
  const points=curves.map(c=>path.map(c))
  const rows=points.map((row,k)=>row.map(([x,y,z],j)=>{
    const side=Math.abs(path[j]),front=side<7
    const eye=front?bell(y+6,18)*bell(Math.abs(x)-32,24):0
    const cheek=front?bell(y+36,22)*bell(Math.abs(x)-47,26):0
    const beard=f.stubble&&side<8?limit((-y-52+Math.abs(x)*.37)/37):0
    const colour=blend(blend(skin,0xa44938,cheek*(1-loss)*(f.female?.165:.1)),f.hair,beard*(f.beard?.89:.33))
    const socket=front?bell(y+5,28)*bell(Math.abs(x)-32,30):0
    const jaw=front?bell(y+61,33)*bell(Math.abs(x)-47,28):0
    const mottled=loss?(.5+loss*.5)*(.36*socket+.29*jaw+.12*roll(b.seed,8821+side*53+levels[b.lod][k])):0
    const nose=front?bell(y+46*f.length,9)*bell(x,21):0
    const lowerLip=front?bell(y+72*f.length,10)*bell(x,29):0
    const temple=bell(Math.abs(x)-67,21)*bell(y-4,62)
    const shade=Math.max(.18,1-eye*(.154+f.age*.091+loss*.29)-loss*.21*cheek-
      .15*limit((-y-84)/19)-mottled-.18*nose-.13*lowerLip-.09*temple)
    const index=b.add('Head',colour,x,1640+y,z,shade)
    b.finishData[index*4]=-2
    if(!b.close&&!b.far&&loss){
      complexion(b,f,index,x,y,z)
      if(!front)b.finishData[index*4+1]=0
      for(let c=0;c<3;c++)b.color[3*index+c]=((skin>>(16-8*c))&255)/255
    }
    return index
  }))
  // The crown belongs to the hair shell. Stop the skin once a whole
  // band lies above the highest possible hairline, including at LOD.
  if(b.close)refineFace(b,f,points,rows)
  else Form.prototype.loft.call(b,rows,1,r=>points[r-1][0][1]>87)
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


// Small silhouettes retain high-contrast eyes and a mouth at distance.
function snarl(b,f,surface){
  const plane=(colour,z,points)=>b.fan(points.map(([x,y])=>
    b.add('Head',colour,x,1640+y,surface(Math.abs(x),y)+z)))
  for(const s of sides){
    const x=s*f.eyesApart
    plane(0x1b1719,3,[[x-19,11],[x+19,14],[x+16,-13],[x-17,-16]])
    plane(0xe7e8cf,10,[[x-11,-1],[x,5],[x+11,0],[x,-6]])
  }
  const y=-60*f.length
  plane(0x1b1719,5,[[-29,y],[0,y+5],[29,y-4],[13,y-f.open],[-18,y-f.open]])
}

// Curved ribbons keep the eyes and lip line continuous around the head.
function expression(b,f,surface){
  const {skin,hair,eyes,eyesApart,eyeSpan:span,aperture}=f
  const ink=0x392420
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
  const sclera=0xe5dccc
  const eyelid=blend(skin,ink,.21)
  for(const s of sides){
    const at=t=>s*(eyesApart+t*span)
    const steps=b.close?[-1,-.74,-.39,0,.4,.76,1]:[-1,-.5,0,.5,1]
    function lid(h,height,z,c){
      return steps.map(t=>{
        const curve=(1-t*t)**.8
        const y=f.tilt*t+h*aperture*curve+height*curve
        return pin(at(t),y,z+curve*.65,c)
      })
    }
    const first=b.points.length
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
      disc(0x17151a,0,0,2.59,2.56,.28)
      disc(0xf5efdf,-1.51,1.49,.92,.88,.56,6)
      strip(lid(1,0,2.75,ink),lid(1,f.female?2.07:1.38,2.52,ink))
      if(f.female){
        b.fan([pin(at(.66),aperture*.6+f.tilt,3,ink),pin(at(1),f.tilt,3,ink),
          pin(at(1.28),f.tilt+3.7,2.8,ink)])
      }
      strip(lid(1,1.4,2.5,eyelid),lid(1,4.6,.4,tint(skin,.94)))
      strip(lid(-.78,0,2.56,eyelid),lid(-.78,-3,.48,tint(skin,.96)))
    }
    // Signed distance to the tilted seam, in metres. Collapse the
    // complete eye stack together, including highlights and lashes.
    if(b.close&&b.lids){
      const size=.57+.43*b.scale
      for(let i=first;i<b.points.length;i++){
        const p=b.points[i],local=(p.x-b.anchor.Head.x)/size
        const tilt=f.tilt*(s*local-eyesApart)/span
        b.lids[2*i]=(p.y-b.anchor.Head.y-size*(101+tilt))*.001
      }
    }
    const brow=upper=>[-1,-.52,.05,.52,1].map((t,i)=>{
      const y=f.brow+f.arch*(1-t*t)-t*1.9+upper*f.thickness*[.65,1,.89,.63,.09][i]
      return pin(s*(eyesApart+t*span*1.48),y,1.51,blend(hair,ink,.41))
    })
    strip(brow(1),brow(0))
    if(b.close)oval(blend(skin,ink,.56),s*8.1*f.nose,-43.1*f.length,3.1,1.21,1.25,7)
  }
  const lip=blend(skin,f.female?0x9d3c42:0x8f423e,f.female?.59:.41),shadow=blend(ink,lip,.22)
  const mouth=([c,h,z])=>[-1,-.72,-.36,0,.36,.72,1].map(t=>{
    const y=-62*f.length+f.smile*t*t
    const curve=1-t*t
    const dy=h*(h>0?1-.22*bell(t,.34):1)
    return pin(t*f.mouth,y+curve*dy,z*curve+1.4,c)
  })
  strip(mouth([lip,f.lip,1]),mouth([tint(lip,.83),.3,2.6]))
  strip(mouth([shadow,.35,2.7]),mouth([shadow,-1.05,2.53]))
  strip(mouth([tint(lip,1.08),-1.07,2.52]),mouth([lip,-f.lip-1.65,.2]))
}
// Heights along the scalp from temple to temple. Use the same mesh for
// crown and fringe so the part can't open a gap during a head turn.
const cuts=[
  [57,69,72,70,66,63,62,63,66,70,72,69,57],
  [28,46,51,49,47,48,51,57,60,62,59,51,34],
  [37,55,61,61,60,58,56,54,54,58,61,56,35],
  [38,63,70,72,73,73,71,72,74,72,70,64,42],
  [37,48,44,51,41,39,46,36,42,44,41,51,39],
  [15,33,42,49,54,59,64,59,54,49,42,33,15],
  [19,37,34,35,31,33,30,34,33,36,32,39,17]
]
// Fringe profile, height over the crown, extra width at the temples.
const styles={
  crop:[0,5,0],part:[1,15,3],pompadour:[3,23,5],caesar:[6,11,4],
  fade:[0,7,0],curls:[4,34,23],quiff:[2,21,5],topknot:[0,11,4],
  waves:[5,20,13],brush:[3,12,3],bob:[5,16,10],lob:[2,19,10],
  braid:[5,11,5],chignon:[2,12,6],ponytail:[1,14,4],pixie:[1,22,7],
  coils:[4,39,32],fringe:[6,16,12],plaits:[5,13,7]
}
const closeFitting=['ghillieHood','ushanka','cowl','nunVeil','turban','clownWig','rainHat','veil']
const bandsOnly=['halo','laurel','devilHorns','catEars','bunnyEars','antennae','maidBonnet']
// A few tapered wisps ease the transition to exposed skin. Share the
// same pool of small triangles between the fringe and beard.
function wisps(b,f,edge,inside,count,beard){
  for(let k=0;k<edge.length-(beard?1:0);k++){
    const next=(k+1)%edge.length
    const a=b.points[edge[k]],d=b.points[edge[next]]
    const group=roll(b.seed,5500+k)
    const spread=Math.min(.54/count,.41/a.distanceTo(d))
    for(let q=0;q<count;q++){
      const key=(beard?7000:6000)+41*k+q
      const t=.31*group+.69*(q+.1+roll(b.seed,key)*.8)/count
      const span=(.37+.63*group)*(.48+roll(b.seed,key+11)*(beard?4:2.45))
      const tone=blend(f.hair,f.skin,.54+.29*roll(b.seed,key+18))
      const tip=b.add('Head',tone,0,1640,0,.98)
      const normal=b.normals[tip].lerpVectors(b.normals[edge[k]],b.normals[edge[next]],t).normalize()
      const end=b.points[tip].lerpVectors(a,d,t).addScaledVector(normal,.46)
      end.y+=beard?span:-span
      end.x+=span*(beard?.34*Math.sign(end.x):.67*f.part)
      const base=b.points[inside[k]]
      for(const side of sides){
        const i=b.add('Head',tone,0,1640,0,.81)
        b.points[i].lerpVectors(a,d,t+side*spread).lerp(base,.1).addScaledVector(normal,.4)
        b.normals[i].copy(normal)
      }
      // The new pins were placed in bind space. Inherit the same jaw
      // influence as the hair directly beneath them.
      if(beard){
        const jaw=mix(b.lids[2*edge[k]+1],b.lids[2*edge[next]+1],t)
        for(let i=tip;i<=tip+2;i++)b.lids[2*i+1]=jaw
      }
      b.triangles.push(tip+1,tip,tip+2)
    }
  }
}
function hairline(b,f,mesh,gear,bearded){
  const {path,points}=mesh
  const {hairstyle:style,part,hair,loss}=f
  const sealed=gear.helmet||gear.mask==='balaclava'||closeFitting.includes(gear.hat)
  const covered=!!(sealed||gear.hat)
  const tucked=covered&&!bandsOnly.includes(gear.hat)
  const [line,rise,volume]=styles[style]
  const short=tucked||style==='fade'||style==='crop'
  const height=covered?3.8:rise*f.volume*(1-.19*loss)
  const swept=style==='quiff'||style==='pompadour'
  const texture=style==='curls'||style==='coils'
  const bands=(b.far?[0,.51,.83,1]:[0,.12,.25,.4,.55,.7,.83,.94,1]).map(t=>path.map((j,k)=>{
    const i=Math.abs(j)
    const front=i<7
    const parted=!short&&!texture?bell(j*part-3,2):0
    const start=front?cuts[short?0:line][6+j*part]+f.age*(short?11:4)+loss*4:
      i===7?(short?33:7):i===8?4:i===9?-28:i===10?-55:i===11?-64:-68
    const y=mix(start,115,t)
    let a=0
    while(a<points.length-2&&points[a+1][k][1]<y)a++
    const from=points[a][k],to=points[a+1][k],u=limit((y-from[1])/(to[1]-from[1]))
    const root=limit(t*5)
    const wave=!covered&&swept?bell(t-.47,.56)*bell(j*part+1,7):0
    const loft=height*t+(front&&!short?4:1)*root+.4*height*wave
    const fringe=!short&&front&&line!==3?Math.sin(t*Math.PI)*(1-(i/7)**2):0
    const swell=covered?0:volume*f.volume*Math.sin(Math.PI*(.87*t+.1))*(1-.28*loss)
    const curl=texture&&!covered?Math.cos(t*18+j*4)*.05:0
    const tuck=.051*limit((i-9.8)*.8)*(1-root)
    const thick=1.006-tuck+root*(.043+loft*.0014+fringe*(.05-.041*parted)+swell*.011+curl)
    const x=mix(from[0],to[0],u)*thick
    const z=mix(from[2],to[2],u)*thick+.22*height*wave
    const shift=short?0:part*(6*t*t*t-4*fringe+11*wave)
    const fade=style==='fade'&&!covered?.81:i>=9?.77:.68
    const tone=root===1?hair:blend(hair,f.skin,fade*(1-root))
    return b.add('Head',tone,x-shift,1640+y+loft,z,.97-.16*parted+.11*t+.084*Math.sin(j*2+t*3)+curl)
  }))
  // Catmull-Rom across the silhouette. Carry strand coordinates along
  // scalp meridians, independent of the body and head orientation.
  if(b.close){
    // Blend the rise of each lock through the brow and crown.
    for(let r=1;r<bands.length-1;r++)for(let k=0;k<path.length;k++){
      const p=b.points[bands[r][k]]
      p.multiplyScalar(.56).addScaledVector(b.points[bands[r-1][k]],.22)
        .addScaledVector(b.points[bands[r+1][k]],.22)
    }
    const dense=bands.map((row,r)=>{
      const n=row.length,t=r/(bands.length-1)
      const ring=[]
      for(let k=0;k<n;k++){
        const i=row[k],next=row[(k+1)%n]
        const m=b.add('Head',hair,0,1640,0)
        b.points[m].copy(b.points[i]).add(b.points[next]).multiplyScalar(9/16)
          .addScaledVector(b.points[row[(k+n-1)%n]],-1/16).addScaledVector(b.points[row[(k+2)%n]],-1/16)
        for(let c=0;c<3;c++)b.color[3*m+c]=(b.color[3*i+c]+b.color[3*next+c])*.5
        if((!short||bearded&&!sealed)&&(k===7||k===n-8)&&r<3){
          // Continue the scalp down the temples, keeping the roots
          // against the face where the sideburns meet a full beard.
          const drop=(bearded?34:21)*(1-r*.38)
          b.points[m].y-=drop
          b.points[m].z+=5
        }
        for(const j of [i,m]){
          const a=(k+(j===m?.5:0))*Math.PI*2/n
          const wave=covered?0:Math.sin(8*a+5*t)+.55*Math.sin(17*a-3*t)
          const lift=wave*Math.sin(t*Math.PI)
          const p=b.points[j],x=Math.sin(a),z=Math.cos(a)
          p.x+=x*lift*1.3
          p.z+=z*lift*1.3
          if(r<2)p.y+=(1-r*.5)*wave*.9
          const angle=a-.21*x-.29*x*z+part*.12*t*limit(z)+.023*lift
          b.finishData[4*j+1]=.125+.82*t
          b.finishData[4*j+2]=Math.sin(angle)-2
          b.finishData[4*j+3]=Math.cos(angle)
          ring.push(j)
        }
      }
      return ring
    })
    Form.prototype.loft.call(b,dense,2)
    if(!covered)wisps(b,f,dense[0],dense[1],bearded?1:3,false)
  }else Form.prototype.loft.call(b,bands,2)
  if(sealed||style==='crop'||style==='fade')return
  locks(b,f,gear,tucked,covered)
}

// Follow the atlas's left ear from tragus, over the helix and down
// to the lobe. Inset landmarks keep the rim off the background.
const earRim=[
  [7,9,59,246,44,230],[12,2,42,219,28,188],[10,-7,23,229,12,202],
  [3,-13,24,267,9,238],[-9,-14,31,321,11,301],[-21,-10,38,385,16,389],
  [-32,-8,55,433,33,437],[-37,-2,83,466,54,466],[-34,5,93,442,68,451],
  [-23,9,73,375,63,367],[-11,12,68,297,57,288]
]
function ear(b,f,s){
  const rows=[[.85,66,.83],[1,79,.91],[.84,85,1.07],[.62,82,.89],[.32,80,.75]].map(
    ([radius,w,shade],ring)=>earRim.map(([y,z,fx,fy,mx,my],j)=>{
      // Fold the helix over the bowl, tuck the lobe in and raise the
      // tragus in front of the canal with the two existing inner rings.
      const lobe=limit((-y-19)/17)
      const bowl=ring===4
      const tragus=bowl&&j===10
      const relief=bowl?(tragus?4.5:z<0?1.6:-1.5):0
      const colour=shade*(bowl&&z>0&&!tragus?.74:1)
      const i=b.add('Head',f.skin,s*((w+relief)*f.width+y*.075-z*.18-1.6*lobe),
        1626+(y+14)*radius*f.ear*1.06,4+z*radius*1.13,colour)
      if(f.loss)b.finishData[i*4]=-1.25
      else{
        b.finishData[i*4]=-4
        // The back of the rim turns perpendicular to the atlas.
        // Fade the projection there to avoid stripes in frontal views.
        b.finishData[i*4+1]=ring<2?.06:bowl?.41:.85
        b.finishData[i*4+2]=-(f.female?mix(53,fx,radius):887+mix(36,mx,radius))/1774
        b.finishData[i*4+3]=(f.female?mix(339,fy,radius):mix(317,my,radius))/887
      }
      return i
    }))
  Form.prototype.loft.call(b,rows,2)
  for(const row of rows)for(const i of row){
    // The inner helix folds back toward the head. Its normals still
    // point out of the ear, unlike a cylindrical loft's inner rings.
    const n=b.normals[i]
    if(n.x*s<0)n.negate()
    n.x+=(row===rows[4]?2.5:.96)*s
    n.normalize()
  }
}

export function face(b,f,covered){
  const gear=covered===true?{helmet:true}:covered||{}
  const mesh=skullMesh(b,f)
  if(f.loss&&b.far)snarl(b,f,mesh.surface)
  else if(!f.loss&&!b.far&&!b.close)expression(b,f,mesh.surface)
  if(!b.far){
    for(const s of sides){
      const x=75*s*f.width
      if(b.close)ear(b,f,s)
      else b.ball('Head',f.skin,x,1628,4,9,23*f.ear,12,7)
    }
  }
  const bearded=f.beard&&!f.loss&&!gear.mask&&!gear.respirator&&!b.far
  const start=b.points.length
  if(bearded)facialHair(b,f,mesh,!gear.hat&&!gear.helmet)
  hairline(b,f,mesh,gear,bearded)
  for(let i=start;i<b.points.length;i++)b.finishData[i*4]=-3
}

// Lofts follow the head at the root. Long ends blend progressively toward
// the spine and get a small amount of the same secondary motion as cloth.
// Eye-line coordinates keep the choices independent of the rig's height.
function locks(b,f,gear,tucked,covered){
  const {hairstyle:style,part:s,hair:c,loss}=f
  const shortNape=gear.pack||gear.collar
  const highlight=tint(c,1.19),shadow=tint(c,.78)
  const texture=style==='curls'||style==='coils'
  function lock(col,rows,n=9,temple=false){
    const bands=b.loft('Head',col,rows.map(([y,w,d,x,z])=>
      [1640+y,w,d,x,z,temple&&y>=-9?blend(col,f.skin,.31):col]),n,.91)
    bands.forEach((band,k)=>{
      if(b.close)band.forEach((i,j)=>{
        const angle=j*2*Math.PI/band.length
        const a=temple?.17*Math.cos(angle):angle
        b.finishData[4*i+1]=k/(bands.length-1)
        b.finishData[4*i+2]=Math.sin(a)-2
        b.finishData[4*i+3]=Math.cos(a)
      })
      const w=limit((-rows[k][0]-73)/166)
      if(!w)return
      const weights=b.bone('Head','Spine',.64*w)
      for(const index of band){
        b.uv[2*index]=w*.47
        for(let i=0;i<4;i++)b.rig[4*index+i]=weights[i]
      }
    })
  }
  const tie=(x,y,z,w)=>lock(0x373242,[[y-5,w,w,x,z],[y+8,w+1,w,x,z]],8)
  const sidePart=['part','pixie','quiff','pompadour'].includes(style)
  if(!covered&&sidePart&&!b.close){
    const pom=style==='pompadour',quiff=style==='quiff'
    const y=pom?151:quiff?142:122
    lock(c,[[42,14,10,-51*s,76],[71,50,26,-16*s,79],[93,62,44,3*s,65],
      [y-14,55,43,7*s,32],[y,32,29,13*s,17]],12)
    if(!b.far){
      lock(highlight,[[51,3,3,-56*s,73],[75,15,13,-35*s,88],[100,23,19,-4*s,85],
        [y-13,20,16,21*s,52],[y-5,7,10,27*s,30]])
      lock(shadow,[[32,4,7,66*s,51],[68,17,23,62*s,53],[102,19,21,49*s,32],[118,12,14,35*s,17]])
    }
  }
  if(style==='brush'&&!covered){
    lock(c,[[58,78,96,0,0],[102,68,81,0,0],[123,54,65,1,1],[133,31,39,3,-4],[136,12,13,3,-8]],12)
    if(b.close)for(let i=-2;i<=2;i++)
      lock(i%2?highlight:c,[[69,15,12,i*22,83-i*i*2],[110,14,14,i*21,75-i*i*2],
        [124+5*Math.cos(i),8,5,i*20,51-i*i*3]],6)
  }
  // Near bangs are part of the subdivided scalp with tapered flyaways.
  // At lower detail a swept strip carries their silhouette instead.
  if((style==='caesar'||style==='fringe')&&!covered&&!b.close){
    lock(c,[[33,58,17,0,81],[53,67,31,0,77],[91,64,33,0,62],[114,48,29,0,37]],12)
    if(!b.far)for(let i=-3;i<=3;i++){
      const x=i*16,z=103-i*i*1.34
      lock(i%2?c:highlight,[[28+3*Math.cos(i*2),6,4,x-5*s,z-7],[57,11,6,x,z],[91,8,6,x+9*s,z-12]],6)
    }
  }
  const long=['bob','lob','waves','fringe','coils'].includes(style)
  if(texture&&!covered&&!b.far){
    // Alternate the radius and bearing in each course to break the
    // silhouette into clusters. A single coarse shell remains at distance.
    const count=b.close?10:7,scale=style==='coils'?1.13:1
    for(let i=0;i<count;i++){
      const a=i*Math.PI*2/count,r=Math.cos(a),x=Math.sin(a)
      const width=(34+3*Math.sin(i*19))*scale*f.volume
      const y=40+r*36+(i%3)*4
      lock(i%3?c:highlight,[[y-40,width*.49,16,x*74*scale,r*88],[y,width,width,x*83*scale,r*89],
        [y+30,width*.79,width*.81,x*73*scale,r*74],[y+51,9,11,x*51,r*63]],7)
    }
  }
  if(long){
    const wave=style==='waves'||style==='coils'
    const end=-Math.max(104,(tucked||shortNape?103:style==='lob'||wave?167:119)*f.strand*(1-.22*loss))
    // Hollow-backed bob. Each side falls in front of the ear, leaving
    // space at the temples for the stems of spectacles.
    const width=tucked?82:style==='coils'?105:b.close?87:94
    lock(shadow,[[end+7,76,35,0,-74],[-55,width,46,0,-74],[0,width,51,0,-71],
      [tucked?23:55,tucked?72:85,42,0,-55],[tucked?29:92,55,26,0,-39]],12)
    for(const side of sides){
      const x=width*side,tip=end+(side===s?8:19)
      const front=gear.glasses?7:32
      lock(side===s?c:shadow,[[tip,13,37,x*.87,-12],[tip+23,23,62,x*.96,-12],
        [-48,26,74,x*.94,-19],[0,27,73,x*.91,-12],[tucked?19:62,tucked?17:26,59,x*.77,0],
        [tucked?27:91,19,37,x*.62,0],[tucked?32:108,10,22,x*.4,-11]],11)
      if(!b.far)lock(c,[[tip-4,4,7,x*.9,front+7],[tip+27,12,17,x*.98,front],
        [-41,15,27,x*.95,front-1],[-8,18,28,x*.84,front+11],
        [tucked?25:67,20,25,x*.71,front+15],[tucked?30:93,9,11,x*.55,front+10]],8)
      if(b.close&&!tucked){
        for(let j=0;j<9;j++){
          const u=j/9,x0=x*(.74+.36*u),z=front+40-61*u
          const fine=tip-14+roll(b.seed,302+j)*29
          lock(j%3===0?highlight:c,[[fine,.7,.9,x0*.92,z-10],[fine+28,3,4,x0,z-2],
            [-44,4,7,x0*1.02,z],[-8,5,8,x0,z+7],[36,6,10,x0*.91,z+9],
            [69,4,9,x0*.78,z+5],[86,.6,1,x0*.68,z-6]],5)
        }
      }
      if(wave&&!tucked){
        for(let k=0;k<(b.close?3:1);k++){
          const z=front-37*k
          lock(k%2?shadow:highlight,[[tip+k*4,5,9,x,z-4],[tip+20,18,18,x*1.1,z+8],
            [-59,21,21,x*.97,z],[-18,20,19,x*1.13,z-4],[24,21,22,x*.95,z],[59,16,19,x*.8,z],
            [80,7,9,x*.6,z*.9]],8)
        }
      }
    }
  }else if(!b.far&&(f.female||!b.close&&!tucked)){
    for(const side of sides){
      const x=side*f.width
      const l=f.female?(side===s?56:44)*f.strand:28
      lock(c,[[-l,.28,.42,x*73,34],
        [-l*.67,1.7,2.6,x*77,28],
        [-9,2.9,5,x*76,31],[10,4.1,8,x*72,36],
        [tucked?27:48,8,11,x*60,42]],5,true)
    }
  }
  if(style==='topknot'||style==='chignon'||style==='ponytail'){
    const high=!covered&&style!=='chignon'
    const pony=style==='ponytail'&&!shortNape
    const y=tucked?-50:high?108:13,z=high?-80:-110
    lock(c,[[y-36,20,26,0,z],[y-20,38,41,0,z],[y+13,43,43,0,z],
      [y+35,30,31,0,z],[y+39,14,12,0,z]],12)
    if(pony){
      const end=-Math.max(119,154*f.strand*(1-.27*loss))
      lock(c,[[end,8,9,29*s,-149],[end+28,23,26,17*s,-154],
        [tucked?-82:-38,35,34,10*s,-169],[y-10,26,37,0,z-43],[y+18,17,26,0,z-23]],10)
      tie(0,y-13,z-35,31)
    }
  }
  if(style==='braid'||style==='plaits'){
    const two=style==='plaits'
    const length=shortNape?78:(two?151:184)*f.strand*(1-.31*loss)
    const strands=b.count(8,5,4)
    for(const side of two?sides:[0]){
      const x=side*69,z=two?-55:-96,w=two?22:30
      const rows=[]
      for(let k=strands;k>=0;k--){
        const t=k/strands,d=t*w*.32
        rows.push([-35-length*t,w+2-d,w-d,x+(k%2?-1:1)*w*.18+side*t*27,z-t*21])
      }
      rows.push([-9,w+5,w,x*.9,z+3],[14,w,w-2,x*.67,z+19])
      lock(c,rows,8)
      if(b.close)for(let k=0;k<strands;k++){
        const [y,r,,u,v]=rows[k]
        lock(k%2?highlight:c,[[y-4,4,6,u,v-r],[y+11,r*.68,11,u,v-r*.79],
          [y+27,7,9,rows[k+1][3],v-r*.68]],6)
      }
      tie(rows[0][3],rows[0][0]+9,rows[0][4],w*.82)
    }
  }
}

// Sweep down the cheek, over the chin and back towards the throat.
// Each meridian keeps its strand coordinate as it turns under the jaw.
// Height of hairline, breadth, depth and rise at the lower edge.
const beardProfile=[
  [-72,0,74,0],[-75,9,74,.6],[-77,17,73,2],[-75,25,71,4],
  [-68,34,66,8],[-63,43,57,14],[-55,53,43,22],[-39,60,24,32],[-13,64,4,44]
]
function facialHair(b,f,{path,points,surface},bare){
  const count=path.indexOf(8)
  const rows=b.close?[[],[],[],[],[]]:[[],[],[]]
  for(let j=-count;j<=count;j++){
    const k=(j+path.length)%path.length,side=Math.sign(j)
    const h=Math.abs(path[k]),u=h/8
    const [edge,breadth,depth,rise]=beardProfile[h]
    const length=f.beardLength*(1-.82*u*u)
    const y=edge*f.length,tip=(rise-105)*f.length-length*.84
    // Interpolate the actual face at the root, including the sideburn.
    let r=1
    while(points[r][k][1]<y)r++
    const a=points[r-1][k],d=points[r][k],t=(y-a[1])/(d[1]-a[1])
    const x=Math.abs(mix(a[0],d[0],t))-(h===8?4:0)
    const z=mix(a[2],d[2],t)+(h===8?14:0)
    const w=breadth*f.width*(1+.8*(f.jaw-1))
    const reach=depth+(.27*length+f.chin)*(1-u)
    function pin(row,lateral,height,front,fade,shade){
      const i=b.add('Head',blend(f.hair,f.skin,h===8?.78:fade),side*lateral,1640+height,front,shade)
      rows[row].push(i)
      const pitch=row/(rows.length-1)
      b.normals[i].set(side*u*1.36,.08-1.3*pitch*pitch,1-.83*u*u-.5*pitch*pitch).normalize()
      if(b.close){
        const a=side*(h*.14+u*u*.29-.0068*u*(front-z))
        b.finishData[4*i+1]=.15+.35*pitch
        b.finishData[4*i+2]=Math.sin(a)-2
        b.finishData[4*i+3]=Math.cos(a)
      }
    }
    pin(0,x+u*1.6,y,z+1,.81-.47*limit((-edge-57+x*.37)/36),.84)
    if(b.close){
      pin(1,mix(x,w,.19)+(h===8?1:u*3),mix(y,tip,.26),z+6-5*u*u,.29,.94)
      pin(2,mix(x,w,.57)+(h===8?0:u*4),mix(y,tip,.67),mix(z,reach,.43)+9*(1-u*u),0,.91)
    }
    pin(rows.length-2,w,tip,reach,0,.79)
    pin(rows.length-1,w*.82,tip+length*.35+5,reach*.56,.1,.72)
  }
  for(let i=1;i<rows.length;i++)b.join(rows[i-1],rows[i],true)
  b.fan(rows.at(-1))
  if(b.close&&bare)wisps(b,f,rows[0],rows[1],6,true)
  if(b.close)for(const s of sides){
    const band=top=>[0,.25,.57,.85,1.04,1.24].map((t,j)=>{
      const x=t*f.mouth*s
      const y=(top?[-52,-49,-50,-53,-56,-62]:[-56,-56,-57,-59,-64,-68])[j]*f.length
      const colour=top?blend(f.hair,f.skin,.5):f.hair
      const i=b.add('Head',colour,x,1640+y,surface(x*s,y)+(top?1.7:3.4)-2.8*t*t,top?.96:.82)
      const a=(t-(top?.09:0))*s*.55
      b.finishData[4*i+1]=top?.12:.27
      b.finishData[4*i+2]=Math.sin(a)-2
      b.finishData[4*i+3]=Math.cos(a)
      return i
    })
    const upper=band(true),lower=band(false)
    b.join(upper,lower,true)
    for(const i of [...upper,...lower])b.normals[i].set(.18*s,-.2,1).normalize()
  }
}
