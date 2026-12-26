import {physique as proportions} from './physique.js'
import {roll} from '../geo.js'
import {Form,mix,v} from '../infected-form.js'
import {limit,tint} from './tailor.js'
import {sculptFace,faceDepth} from './face-relief.js'
import {infectedFace,jawOpening,looseHair} from './infected-face.js'
import {heroFace,earFolds} from './hero-face.js'
import {heroCrown,fineHairline,heroBeard,moustache,templeLock} from './hero-hair.js'
import {grain,sweepCrown,crownTip,forelocks,chinLocks} from './hair-relief.js'
import {skinTones,hairTones,irisTones} from './portrait-palette.js'

export {skinTones,hairTones,irisTones}

// Coordinates in millimetres from the centre of the eyes. Caps, glasses,
// facial hair and masks share this datum. Positive Z points out of the face.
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
export const hairShade=(base,age)=>blend(base,0xb5b0a7,limit((age-.58)*2.35))

function pigments(seed,stage,preset,at,traits){
  const loss=progression[stage+1],age=!traits&&preset===13?1:at(0)**2
  const hair=hairShade(hairTones[Math.floor(at(1)*8)],age)
  const base=skinTones[traits?traits[36]>>3:Math.abs(seed)%skinTones.length]
  const skin=loss?blend(base,pallor[Math.floor(at(36)*4)],.26+.44*loss):base
  return {skin,loss,age,hair}
}

// The shared crowd body is visible before a fitting arrives, at distance
// and on specialists. Reproduce the person's main pigments and silhouette
// there without assembling their garments or allocating any mesh data.
export function proxyPortrait(seed,stage,preset,female){
  const at=i=>roll(seed,1001+i)
  const look=pigments(seed,stage,preset,at)
  const cuts=haircuts(female),cut=cuts[Math.floor(at(21)*cuts.length)]
  const shape=cut==='crop'||cut==='fade'||cut==='brush'?0:
    cut==='coils'||cut==='curls'?3:longCuts.includes(cut)?2:1
  look.shape=shape+.05*jawOpening(look.loss,11+6*at(40)+14*look.loss)
  return look
}

// Infection modifies an existing person. Random choices never depend on
// elapsed time, level of detail, draw order, coverage or the clothing ID.
export function features({seed,stage,preset},female=false,traits,build,bodySeed=seed){
  const at=i=>traits&&i<36?(traits[i]+.5)/64:roll(seed,1001+i)
  const range=(i,a,b)=>mix(a,b,at(i))
  const {skin,hair,loss,age}=pigments(seed,stage,preset,at,traits)
  const iris=Math.floor(at(2)*8)
  const cuts=haircuts(female)
  const style=Math.floor(at(21)*cuts.length),facial=female?0:beardStyle(at(23))
  const shape=(i,a,b,c,d)=>female?range(i,c,d):range(i,a,b)
  const physique=proportions(bodySeed,female,traits,build)
  return {
    skin,loss,age,hair,female,physique,traits,
    iris,eyes:blend(irisTones[iris],0xd0d9bf,loss?.46+.46*loss:0),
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
  // The narrowing cheek turns over the mandibular angle before it
  // reaches the chin. Retain that short shelf on tapered faces too.
  const angle=f.female&&!loss?(1.10-f.jaw)*bell(y+78,39):0
  const w=breadth*f.width*(1+jaw*(f.jaw-1))-(6.2*hollow+3*jaw)*loss+f.cheekbone*bell(y+22,32)
  const yy=y<0?y*length-(mapped?.22:1)*open*limit((-y-61)/21):y
  const depth=centre+bridge*bell(y+23,32)+f.tip*bell(y+38,11)+f.chin*jaw
  const ala=bell(y+40,11),ridge=bell(y+21,38)
  const mid=orbit-(mapped?2.8:5.5)*loss*socket+f.chin*jaw*.65+f.ridge*bell(y-17,24)+4*angle
  const outer=cheek+f.cheek*bell(y+30,48)-(mapped?5.6:10.2)*loss*hollow+7*angle
  const z=[depth-f.cleft*bell(y+89,12),mix(depth,mid,.10+.19*ridge)-1,mix(depth,mid,.44+.38*ridge)+ala*4,
    mix(depth,mid,.79+.21*ridge)+ala*2,mid,outer,mix(outer,temple,.68),
    mix(temple,edge,.34),edge]
  return k=>{
    const i=Math.abs(k),side=Math.sign(k)
    const span=w+16*angle*(i>8?arc[12-i]:1)
    const x=side*span*widths[i]*(i>0&&i<4?1+(nose-1)*bell(y+34,38):1)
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
  px=mix(px,180+(f.loss?81:female?79:77)*t,eye)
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
  const height=f.loss?30:female?29:27.5
  py+=eye*(seam*(5.66-height/aperture)+(y-seam)*5.6)
  py+=brow*limit(a/11)*limit((64-a)/12)*(shift*4+(y-browY)*(f.thickness-(female?3.4:5.4))*1.35)
  // Restore the few millimetres of relaxed lid hidden by the fixed
  // frown in the source image. Keep the outside of the arch anchored.
  if(!f.loss)py+=brow*bell(t+.64,1.21)*(female?3.1:7.3)
  else{
    // Draw the inner brows together, squint asymmetrically and pull
    // the mouth towards one corner. Keep the lashes on the eye line.
    const pull=side*f.wound,crease=f.squint+.42*pull
    py+=brow*bell(t+.64,1.21)*(9.-3.7*crease)
    py-=eye*bell(y,14)*y*(.298*crease-.8)
    const wing=a/f.mouth
    py+=lip*(pull*5.7*wing+4.1*(f.broken-2)-(f.smile+4.8)*5.7*wing*wing)
  }
  py+=lip*((f.smile+1.4)*(a/f.mouth)**2*5+(u+63)*(f.lip-(female?5:4))*.92)
  py+=nose*(f.tip*2.6-(f.loss?0:10))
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
  // Cheeks narrow in the portrait atlas below the ears. Compress only
  // the outer sample so broad jaws never pick up its flat background.
  if(!f.loss&&py>450&&px>210){
    const edge=female?324-14*limit((py-480)/140)-61*limit((py-620)/125):
      354-34*limit((py-565)/118)
    const excess=Math.max(0,px-edge+36)
    px-=excess*excess/(36+excess)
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
  if(b.lids&&!f.loss){
    // Close below the pupil. The upper lid travels farther than the
    // lower one. Both remain still at the corners of the eye.
    const lid=seam+2.46*bell(t,1.32)
    // The reflected skin behind each ear shares the same X/Y range.
    // Keep it still while the eye closes.
    b.lids[i*2]=z>54?.001*lid*bell(lid,22)*bell(t,1.43):0
    // The portrait uses finish.zw for UVs. Use its spare print channels
    // for the same aged pigment as the eyebrows' neighbouring hair.
    b.texels[2*i]=(f.hair>>16)*257
    b.texels[2*i+1]=(f.hair>>8&255)*257
  }
}

// Interpolate the contour cage, retaining its original vertices for hair,
// beard and equipment attachment. Subdivide just the close skin surface.
function refineFace(b,f,points,rows){
  const last=rows.length-1,n=points[0].length
  const cubic=(a,c,d,e,t)=>c+.5*t*(d-a+t*(2*a-5*c+4*d-e+t*(3*(c-d)+e-a)))
  const sample=(r,k,j,t)=>{
    const p=points[r]
    return cubic(p[(k+n-1)%n][j],p[k][j],p[(k+1)%n][j],p[(k+2)%n][j],t)
  }
  const mesh=[]
  for(let r=0;r<=last;r++){
    const steps=r===last?1:r<15?2:1
    for(let h=0;h<steps;h++){
      const row=[]
      for(let k=0;k<n;k++){
        const side=Math.min(k,n-1-k),front=side<7
        // Thin the cheek between the original landmarks. Keep the nose
        // and temple at full density, so three smoothing steps never
        // propagate a changed cheek sample to the neck rim. Performance
        // spends these samples on the moving eyelids and nose instead.
        const width=front?((b.crowd||b.performance)&&side>=2&&side<6?2:3):1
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
          const shadow=f.beard&&!f.loss?.19*bell(a,f.mouth)*bell(u+55,9):0
          const shade=1-.13*limit((-y-85)/19)-.12*bell(a-68,20)*bell(y,63)-shadow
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
      const broad=(k>=7&&k<=width-7)||r>=27||!f.loss&&r<6
      nextZ[r*width+k]=mix(p.z,.6*vertical+.2*(left.z+right.z),broad?.86:.26)
    }
    for(let r=1;r<mesh.length-1;r++)for(let k=0;k<width;k++)b.points[mesh[r][k]].z=nextZ[r*width+k]
  }
  if(f.loss)infectedFace(b,f,mesh)
  else if(!b.crowd)sculptFace(b,f,mesh)
  const first=b.triangles.length
  joinThroat(b,mesh)
  // Blend the normals across the wider cheek stations.
  for(let r=2;r<mesh.length-2;r++)for(let k=0;k<width;k++){
    if(r<26&&(k<6||k>width-6))continue
    const normal=b.normals[mesh[r][k]]
    normal.addScaledVector(b.normals[mesh[r-1][k]],.48)
      .addScaledVector(b.normals[mesh[r+1][k]],.48).normalize()
  }
  if(b.hero||b.performance)heroFace(b,f,mesh,first,complexion)
  return mesh
}

// Leave an opening from under the chin to the occiput. The throat has
// 14 segments per panel or 16 with the finer underwear panels. Trace
// the same number on each side of the jaw, starting at the lowest ring.
function joinThroat(b,mesh){
  const width=mesh[0].length,rear=width/2,cut=rear-3,top=b.stringBottom?10:8
  const half=s=>{
    const a=k=>s>0?k:width-k
    const side=[mesh[0][rear],mesh[0][a(rear-1)],mesh[0][a(rear-2)]]
    for(let r=0;r<=5;r++)side.push(mesh[r][a(cut)])
    for(let r=5;r<=top;r++)side.push(mesh[r][a(cut+1)])
    return side.concat(mesh[top][a(rear-1)],mesh[top][rear])
  }
  const right=half(1),left=half(-1)
  b.neckRim=[...right,...left.slice(1,-1).reverse()]
  // Round the underside of the chin towards the throat.
  for(let j=-3;j<=3;j++){
    const p=b.points[b.neckRim.at(j)]
    p.z=b.fit('Head',0,1540,40-3*(j/3)**2).z
  }
  // Keep the exposed jaw smooth across the turn behind the ear.
  for(const side of [left,right])for(let pass=0;pass<2;pass++){
    for(let k=4;k<side.length-1;k++){
      const p=b.points[side[k]]
      p.multiplyScalar(.52).addScaledVector(b.points[side[k-1]],.24)
        .addScaledVector(b.points[side[k+1]],.24)
    }
  }
  Form.prototype.loft.call(b,mesh,1,(r,k)=>r<=top&&Math.min(k,width-1-k)>=(r<=5?cut:cut+1))
  // End the projection before the throat. The same bind-space grain
  // continues across the opening without carrying a reflected lip.
  for(const i of b.neckRim)b.finishData[i*4+1]=0
}

function skullMesh(b,f){
  const {skin,loss}=f
  const half=detail[b.lod],path=[...half,...half.slice(1,-1).reverse().map(i=>-i)]
  const curves=levels[b.lod].map(i=>contour(f,i,!b.far))
  const points=curves.map(c=>path.map(c))
  // Two upper courses serve the hair cage only.
  const shell=b.close?points.slice(0,-2):points
  const rows=shell.map((row,k)=>row.map(([x,y,z],j)=>{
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
  const refined=b.close&&refineFace(b,f,points,rows)
  if(!b.close){
    if(!b.far&&loss)infectedFace(b,f,rows)
    Form.prototype.loft.call(b,rows,1,r=>points[r-1][0][1]>87)
  }
  // Surface samples let eyelids and lips follow changes in face width,
  // cheek mass and jaw height without leaving a floating flat decal.
  function surface(x,y){
    if(refined)return faceDepth(b,refined,x,y)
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
  return {path,points,surface,rows}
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
  [32,51,57,54,51,50,52,55,58,59,57,51,34],
  [37,55,61,61,60,58,56,54,54,58,61,56,35],
  [38,63,70,72,73,73,71,72,74,72,70,64,42],
  [37,48,44,51,41,39,46,36,42,44,41,51,39],
  [22,39,47,52,55,57,60,58,56,53,48,41,24],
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
const longCuts=['bob','lob','waves','fringe','coils']
const tiedCuts=['ponytail','topknot','chignon','braid','plaits']
// Long styles turn down at the sixth station from the forehead. Close
// contours have two vertices per station after subdivision.
const temple=6
const closeFitting=['ghillieHood','ushanka','cowl','nunVeil','turban','clownWig','rainHat','veil']
const bandsOnly=['halo','laurel','devilHorns','catEars','bunnyEars','antennae','maidBonnet']
// A few tapered wisps ease the transition to exposed skin.
function wisps(b,f,edge,inside,count,falling,join){
  // No flyaways along the sideburn or over the ear behind it.
  for(let k=0;k<edge.length;k++){
    if(join&&Math.abs(Math.min(k,edge.length-1-k)-16)<=1)continue
    if(b.hero&&k>=18&&k<edge.length-18)continue
    if(falling&&k>=2*temple&&k<edge.length-2*temple)continue
    const next=(k+1)%edge.length
    const a=b.points[edge[k]],d=b.points[edge[next]]
    const group=roll(b.seed,5500+k)
    const spread=Math.min(.54/count,.41/a.distanceTo(d))
    for(let q=0;q<count;q++){
      const key=6000+41*k+q
      const t=.31*group+.69*(q+.1+roll(b.seed,key)*.8)/count
      const span=(.37+.63*group)*(.48+roll(b.seed,key+11)*2.45)
      const tone=blend(f.hair,tint(f.skin,.88),(f.loss?.09:.29)+.22*roll(b.seed,key+18))
      const tip=b.add('Head',blend(tone,f.skin,.74),0,1640,0)
      const normal=b.normals[tip].lerpVectors(b.normals[edge[k]],b.normals[edge[next]],t).normalize()
      const end=b.points[tip].lerpVectors(a,d,t).addScaledVector(normal,.46)
      end.y-=span
      end.x+=span*.67*f.part
      const base=b.points[inside[k]],inner=b.points[inside[next]]
      for(const side of sides){
        const i=b.add('Head',tone,0,1640,0,.94)
        const along=t+side*spread,h=.68
        b.points[i].lerpVectors(a,d,along).multiplyScalar(1-h)
          .addScaledVector(base,h*(1-along)).addScaledVector(inner,h*along).addScaledVector(normal,.4)
        b.normals[i].copy(normal)
      }
      b.triangles.push(tip+1,tip,tip+2)
    }
  }
}

// Measure the same azimuth on both sides of the hairline. The shorter
// lateral radius and forward centre put strands upright over the ear.
const bearing=(x,z,size=1)=>Math.atan2(1.11*x,z-17*size)
// The close crown has a midpoint between each pair of facial meridians.
// Join its 7½ and 8 stations to the outer two beard roots on each side,
// reusing their surface coordinates so the grain continues down the jaw.
function sideburn(b,f,dense,beard,s){
  const rim=dense[0]
  const root=b.points[beard.at(s>0?-2:1)]
  const temple=b.points[rim.at(s*14)],brow=b.points[rim.at(s*13)]
  temple.z=root.z+1.9
  temple.y=root.y+17
  temple.x+=s*.24
  brow.y=root.y+37
  brow.z=root.z+9.1
  brow.x+=s*2.3
  const eye=b.fit('Head',0,1640,0),size=.57+.43*b.scale
  // Open a soft arc over the back of the ear as the sideburn drops.
  b.finishData[4*rim.at(s*17)+1]=-.215
  b.finishData[4*dense[1].at(s*17)+1]=-.023
  // Bend the first two courses together to round the front of the temple.
  for(const k of [13,14]){
    const i=rim.at(s*k),p=b.points[i]
    const angle=bearing(p.x-eye.x,p.z-eye.z,size)
    grain(b,i,angle-.01*s,k===13?-.155:-.05,94,tint(f.skin,.79))
  }
  for(let k=13;k<=15;k++){
    const i=dense[1].at(k*s),p=b.points[i]
    p.x-=s*.58
    p.y+=k===13?8:4
    p.z-=k===13?4:k===14?1.8:1
    const angle=bearing(p.x-eye.x,p.z-eye.z,size)
    grain(b,i,angle,k===13?.047:k===14?.077:.145,94,tint(f.skin,.82))
  }
  for(let j=0;j<2;j++){
    const from=beard.at(s>0?j-2:1-j),to=rim.at(s*(15+j))
    b.points[to].copy(b.points[from])
    const angle=Math.atan2(b.finishData[4*from+2]+2,b.finishData[4*from+3])
    const coverage=b.finishData[4*from+1]
    const base=blend(f.skin,f.hair,j?.9:.57)
    grain(b,from,angle,coverage,94,base)
    grain(b,to,angle,coverage,94,base)
    for(let k=0;k<3;k++)b.color[3*from+k]=b.color[3*to+k]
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
  const height=covered?3.8:rise*f.volume*(1-.19*loss)*(style==='quiff'&&!loss?.69:1)
  const swept=style==='quiff'||style==='pompadour'
  const texture=style==='curls'||style==='coils'
  const falling=b.close&&!tucked&&longCuts.includes(style)
  const gathered=b.close&&!tucked&&tiedCuts.includes(style)
  const burns=b.close&&bearded&&!sealed
  const join=burns&&!falling
  const beardStart=b.points.length
  const beard=bearded&&facialHair(b,f,mesh,join)
  const beardEnd=b.points.length
  const forehead=b.close?[]:null
  let hem
  const courses=b.far?[0,.51,.83,1]:b.close&&!covered&&!falling&&!texture?
    [0,.105,.225,.36,.5,.64,.765,.875,.955,1]:[0,.12,.25,.4,.55,.7,.83,.94,1]
  const bands=courses.map(t=>path.map((j,k)=>{
    const i=Math.abs(j)
    const front=i<7
    const parted=!short&&!texture?bell(j*part-3,2):0
    const drape=falling&&i>=temple
    const start=front?cuts[short?0:line][6+j*part]+f.age*(short?11:4)+loss*4:drape?34:
      i===7?(burns?-11:short?33:11):i===8?(burns?-15:3):i===9?-18:
      b.close?-f.length*(i===10?47:i===11?57:62):i===10?-53:i===11?-75:-83
    const y=mix(start,115,t)
    let a=0
    while(a<points.length-2&&points[a+1][k][1]<y)a++
    const from=points[a][k],to=points[a+1][k],u=limit((y-from[1])/(to[1]-from[1]))
    const root=Math.max(limit(t*5),drape?(i===temple?.39:1):0)
    const wave=!covered&&swept?bell(t-.47,.56)*bell(j*part+1,7):0
    const loft=height*t+(front&&!short?4:1)*root+.4*height*wave
    const fringe=!short&&front&&line!==3?Math.sin(t*Math.PI)*(1-(i/7)**2):0
    const swell=covered?0:volume*f.volume*Math.sin(Math.PI*(.87*t+.1))*(1-.28*loss)
    const curl=texture&&!covered?Math.cos(t*18+j*4)*.05:0
    const tuck=.051*limit((i-9.8)*.8)*(1-root)
    const thick=(b.close?.998:1.006)-tuck+root*(.043+loft*.0014+fringe*(.05-.041*parted)+swell*.011+curl)
    const spread=drape?.115*bell(i-8,2.7)*(1-t):0
    const x=mix(from[0],to[0],u)*(thick+spread)
    const z=mix(from[2],to[2],u)*thick+.22*height*wave
    // Round off the sparse upper stations against a common dome.
    let crown=y+loft
    if(b.close&&!covered&&t>.55){
      const radius=(x/(85*f.width+volume*.72))**2+((z+10)/(107+volume*.76))**2
      crown=mix(crown,123+height-36*radius-17*radius**2,limit((t-.55)*3.2))
    }
    const shift=short?0:part*(6*t*t*t-4*fringe+11*wave)
    const fade=style==='fade'&&!covered?.81:i>=9?.77:.68
    const tone=b.close||root===1?hair:blend(hair,f.skin,fade*(1-root))
    const index=b.add('Head',tone,x-shift,1640+crown,z,.97-.16*parted+.11*t+.084*Math.sin(j*2+t*3)+curl)
    if(b.close&&(front||i>=9)&&!drape){
      // Follow the smoothed forehead at the root. Ease back to the
      // original silhouette over the next couple of stations.
      const p=b.points[index]
      if(t===0){
        const low=mesh.rows[a][k],high=mesh.rows[a+1][k],depth=p.z
        p.lerpVectors(b.points[low],b.points[high],u)
        p.z+=front?-.72:-.43
        const normal=v().lerpVectors(b.normals[low],b.normals[high],u).normalize()
        forehead[k]={normal,inset:depth-p.z}
      }else p.z-=forehead[k].inset*bell(t,short?.5:.36)
    }
    return index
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
    const eye=b.fit('Head',0,1662,0)
    const dense=bands.map((row,r)=>{
      const n=row.length,t=r/(bands.length-1)
      const comb=part*(short?.08:swept?.39:gathered?.11:.26)*Math.sin(t*2.8)
      const pitch=Math.sin(t*Math.PI)
      const ring=[]
      for(let k=0;k<n;k++){
        const i=row[k],next=row[(k+1)%n]
        const m=b.add('Head',hair,0,1640,0)
        b.points[m].copy(b.points[i]).add(b.points[next]).multiplyScalar(9/16)
          .addScaledVector(b.points[row[(k+n-1)%n]],-1/16).addScaledVector(b.points[row[(k+2)%n]],-1/16)
        for(let c=0;c<3;c++)b.color[3*m+c]=(b.color[3*i+c]+b.color[3*next+c])*.5
        if(!falling&&(!short||burns)&&(k===7||k===n-8)&&r<3){
          // Continue the scalp down the temples, keeping the roots
          // against the face where the sideburns meet a full beard.
          const fall=1-r*.38
          b.points[m].y-=(bearded?12:f.female?6:14)*fall
          b.points[m].z+=(bearded?3:6)*fall
        }
        for(const j of [i,m]){
          const a=(k+(j===m?.5:0))*Math.PI*2/n
          const wave=covered?0:Math.sin(8*a+5*t)+.55*Math.sin(17*a-3*t)
          const lift=wave*pitch
          const p=b.points[j],x=Math.sin(a),z=Math.cos(a)
          const curl=texture&&!covered?Math.sin(a*5+18*t):0
          const depth=lift*(texture?3.3:1.3)*(loss?1.51+.64*loss:1)
          p.x+=x*depth
          p.z+=z*depth
          p.y+=1.55*curl*pitch+(r<2?(1-r*.5)*wave*.9:0)
          // The contour stations are narrower over the forehead than
          // behind the ears. Turn the comb back towards a knot or braid.
          const sweep=comb*limit(z+.39)-x*t*(gathered?.51-.38*z:.049)
          let angle=a-x*(.372+.04*z+.264*x*x)+sweep+.011*lift+.014*curl
          if(join&&t<.53&&z<.15&&z>-.9){
            const base=bearing(p.x-eye.x,p.z-eye.z,.57+.43*b.scale)
            const turn=bell(z+.32,.65)*bell(t,.53)
            angle=mix(angle,base+(x<0?2*Math.PI:0),turn)
          }
          const burn=burns?bell(z+.38,.29):0
          const edge=style==='fade'&&!covered?.15:z<-.18?.144:.116
          const tone=z<-.43?.85+.071*bell(z+1,.32):1.03-.25*bell(z+.28,.74)
          const root=r>1?f.skin:blend(tint(f.skin,tone),hair,.48*burn)
          // A cap still exposes the tapered nape. Stagger the ends of
          // the cut around the ears without lifting roots off the skin.
          const nape=falling?0:limit((-z-.49)*2.9)*bell(t,.4)
          let taper=0
          if(nape){
            if(r)taper=nape*(.059*Math.sin(7*a+part*.72+3*t)+.026*Math.sin(13*a-4*t))
            if(covered)angle+=nape*part*(.068*Math.sin(4*a+3*t)+.052*Math.sin(7*a-2*t))
          }
          grain(b,j,angle,(texture?3.6:1.48)*t+(falling&&z<.05?.24:.08*burn-edge)+taper,texture?66:94,root)
          ring.push(j)
        }
      }
      return ring
    })
    if(join)for(const s of sides)sideburn(b,f,dense,beard,s)
    const open=!covered&&!f.loss
    if(!covered)sweepCrown(b,f,dense,falling)
    const player=b.hero||b.performance
    const scalp=player&&!sealed?heroCrown(b,f,dense,covered,falling,gathered):dense
    Form.prototype.loft.call(b,scalp,covered?2:0)
    if(!covered)crownTip(b,f,scalp.at(-1))
    const out=v()
    for(let r=0;r<scalp.length;r++)for(const i of scalp[r]){
      const n=b.normals[i],p=b.points[i]
      out.set((p.x-eye.x)*1.37,(p.y-eye.y)*.83,p.z-eye.z).normalize()
      n.lerp(out,r===0||r===scalp.length-1?.94:.36).normalize()
    }
    forehead.forEach(({normal},k)=>{
      b.normals[dense[0][2*k]].copy(normal)
      const next=forehead[(k+1)%path.length]
      if(next)b.normals[dense[0][2*k+1]].lerpVectors(normal,next.normal,.5).normalize()
    })
    // Blend the smoothed scalp into the cheek on both sides of the seam.
    if(join)for(const s of sides)for(let j=0;j<2;j++){
      const to=beard.at(s>0?j-2:1-j),from=dense[0].at(s*(15+j))
      b.normals[to].lerp(b.normals[from],.27).normalize()
      b.normals[from].copy(b.normals[to])
    }
    if(falling)hem=dense[0].slice(2*temple,dense[0].length-2*temple+1)
    const tied=open&&style==='ponytail'
    if(!covered&&loss)looseHair(b,f,dense,short,falling)
    else if(!covered&&!tied){
      if(b.performance){
        // Three single-triangle flyaways buy a tapered group with the
        // actual comb and root coverage. Reuse the nape budget at the brow.
        const spans=falling?4*temple:dense[0].length-(join?6:0)
        fineHairline(b,f,dense,spans*(bearded?1:2)/3)
      }else wisps(b,f,dense[0],dense[1],bearded?1:2,falling,join)
    }
    if(player){
      if(b.hero&&!covered)fineHairline(b,f,dense)
      // The sign of the strand radius distinguishes the shorter,
      // rougher cheek hairs from the combed grain of the crown.
      for(let i=beardStart;i<beardEnd;i++)b.uv[2*i+1]*=-1
    }
    if(tied||open&&(swept||style==='part'||style==='pixie'))forelocks(b,f,dense,tied)
  }else Form.prototype.loft.call(b,bands,2)
  if(sealed||style==='crop'||style==='fade')return
  locks(b,f,gear,tucked,covered,hem,mesh.rows)
}

// Follow the atlas's left ear from tragus, over the helix and down
// to the lobe. Inset landmarks keep the rim off the background.
const earRim=[
  [7,9,59,246,44,230],[10.5,6.5,51,229,36,202],[12,1.5,42,219,28,188],
  [11.3,-4,31,224,20,193],[8.5,-9,23,236,14,217],
  [2,-13,24,267,10,240],[-7,-14,31,316,11,295],[-17,-12,37,359,15,361],
  [-26,-9,49,411,27,412],[-32,-6.6,62,441,38,443],[-35.5,-3.1,80,463,52,464],
  [-35,1.3,89,458,61,461],[-31,5.6,93,435,68,431],
  [-22,9,73,375,63,367],[-11,11.1,68,297,57,288]
]
// Lateral positions of the helix, antihelix and concha at the same
// stations. The antihelix folds inward under the rim and branches
// above the canal. Keep the soft lower lobe separate from the jaw.
const earFold=[
  [78.4,80.8,82.9,84.8,86.6,87.5,86.8,85.2,83.1,81.6,79.4,76.8,75.3,77.6,79.1],
  [78.2,80.5,82.4,81.2,80.1,81.9,84.3,83.9,81.4,79.4,78.1,77.7,76.8,80.5,81.4],
  [80.8,81.4,82.2,81.7,80.8,81.6,82.2,81.5,80.9,80.6,80.4,80.4,80.4,80.8,83.6]
]
function ear(b,f,s){
  const rows=[[.85,66,.8],[1,79,.93],[.86,85,1.1],[.6,80,.71],[.33,80,.79]].map(
    ([radius,w,shade],ring)=>earRim.map(([y,z,fx,fy,mx,my],j)=>{
      // The antihelix rises from the lobe and forks under the outer
      // rim. Tuck the lobe back in and fold the tragus over the canal.
      const lobe=limit((-y-19)/17)
      const bowl=ring===4
      const tragus=bowl&&j===earRim.length-1
      const ridge=ring===3?bell(j-7,2.6)+.8*bell(j-2,2.1)+.91*bell(j-13,1.4):0
      const turn=4.4*bell(y-12,11)+7.2*lobe*lobe+1.7*bell(y+21,12)
      const relief=bowl?(tragus?6.3:2.2+1.7*limit((-y-5)/18)+2.1*bell(j-5,2.3)):
        4.9*ridge+1.75*lobe-turn*(ring===3?.54:1)
      const colour=shade*(bowl&&z>0&&!tragus?.68:1)+.33*ridge+(tragus?.3:0)
      const width=f.loss||!ring?(w+relief)*f.width+y*.075-z*.18-1.9*lobe:
        (ring===1?earFold[0][j]-4.7:earFold[ring-2][j])*f.width
      const lip=!f.loss&&ring===2?.904:radius
      const i=b.add('Head',f.skin,s*width,
        1625+(y+14)*lip*f.ear*1.14-2*f.age*lobe,4+z*lip*1.18-.11*y+(bowl?1.6:0),
        colour*(f.loss?.865:1))
      if(f.loss){
        b.finishData[i*4]=-1.25
        b.finishData[i*4+1]=.164
        b.finishData[i*4+3]=-1
      }else{
        b.color[3*i+1]*=.955
        b.color[3*i+2]*=.941
        b.finishData[i*4]=-4
        // The back of the rim turns perpendicular to the atlas.
        // Fade the projection there to avoid stripes in frontal views.
        b.finishData[i*4+1]=ring<2?.06:bowl?.41:.82
        b.finishData[i*4+2]=-(f.female?mix(53,fx,radius):887+mix(36,mx,radius))/1774
        b.finishData[i*4+3]=(f.female?mix(339,fy,radius):mix(317,my,radius))/887
      }
      return i
    }))
  if(b.hero)earFolds(b,f,rows,s)
  Form.prototype.loft.call(b,rows,f.loss?2:0)
  // Fan into the ear canal itself. A fan anchored on the helix flattens
  // this hollow and leaves a patch of uniformly lit skin in profile.
  if(!f.loss){
    const rim=rows.at(-1),centre=b.add('Head',f.skin,s*79.1*f.width,1621,9,.36)
    const sample=rim[6]
    for(let k=0;k<4;k++)b.finishData[4*centre+k]=b.finishData[4*sample+k]
    b.finishData[4*centre+1]=.2
    b.normals[centre].set(s,0,0)
    for(let j=0;j<rim.length;j++)b.triangles.push(centre,rim[j],rim[(j+1)%rim.length])
  }
  const slope=b.hero?[1,.79,.26,-.72,-.44,.31,.19]:[1,.79,.26,-.62,.19],radial=v()
  for(const [r,row] of rows.entries())for(const [j,i] of row.entries()){
    // The inner helix folds back toward the head. Its normals still
    // point out of the ear, unlike a cylindrical loft's inner rings.
    const n=b.normals[i]
    if(n.x*s<0)n.negate()
    const [y,z]=earRim[j]
    radial.set(0,(y+14)*.27,z).normalize().multiplyScalar(slope[r])
    radial.x=s*(r===0?.26:.92)
    n.lerp(radial.normalize(),r===rows.length-1?.73:.47).normalize()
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
  hairline(b,f,mesh,gear,bearded)
  for(let i=start;i<b.points.length;i++)b.finishData[i*4]=-3
}

// Lofts follow the head at the root. Long ends blend progressively toward
// the spine and get a small amount of the same secondary motion as cloth.
// Eye-line coordinates keep the choices independent of the rig's height.
function hang(b,row,y,hood=0,braid=false){
  // Remove any speech weights picked up near the jaw.
  if(b.close&&y< -48)for(const i of row)b.lids[2*i+1]=0
  // A long single braid lies against the back. Start following the
  // upper spine sooner so it does not swing through a rising shoulder.
  const w=braid?limit((-y-60)/125):limit((-y-73)/166)
  if(!w&&!hood)return
  // Hair gathered above a hood follows the collar at the tip. Use
  // the existing two joint weights even as the head tips into a run.
  const weights=hood?b.bone('Head','Spine01',hood):b.bone('Head','Spine',(braid?.8:.64)*w)
  for(const index of row){
    b.uv[2*index]=w*.47
    for(let i=0;i<4;i++)b.rig[4*index+i]=weights[i]
  }
}

// Continue both temples and the entire back of the crown as a single
// sheet. Return along the inside to close the ends and hide the nape.
function longHair(b,f,hem,end,wave,gear,lock){
  const eye=b.fit('Head',0,1640,0),size=b.fit('Head',1,1640,0).x-eye.x
  const coils=f.hairstyle==='coils'
  const bands=Array.from({length:wave?13:11},()=>[])
  const drop=gear.hood?0:Math.max(0,-end-105)
  const n=hem.length
  for(let k=0;k<n;k++){
    const i=hem[k],p=b.points[i]
    const x=(p.x-eye.x)/size,z=(p.z-eye.z)/size,y=(p.y-eye.y)/size
    const a=Math.atan2(b.finishData[i*4+2]+2,b.finishData[i*4+3])
    const front=limit(z/72),phase=2*a+f.part*.8
    const radius=b.uv[2*i+1]*1000
    // Part the long ends over the shoulder. Sweep the front locks
    // past the cheek and the back ones away from a rising collar.
    const rear=limit((-z-53)/53)
    const bottom=end+drop*(.87-.3*rear-.37*front)+front*10+(wave?6:3)*Math.sin(k*1.22)+roll(b.seed,302+k)*8
    for(let r=0;r<bands.length;r++){
      const t=r/(bands.length-1)
      const curl=Math.sin(t*(coils?16:8.6)+phase)*Math.sin(Math.PI*t)
      const width=t*(16-24*t)+(coils?4.2:wave?8.5:2)*curl
      const u=x*(1+width*.011)
      const sweep=drop*(.44*front-.49*rear)*t*t*(2-t)
      const v=z*(1+width*.008)-(gear.glasses?35:15)*front*limit(4*t)+t*7+sweep
      const h=mix(y,bottom,t)
      const shade=.98+.063*Math.sin(3*k+5*t)
      const thickness=1-(.25-.104*front)*(1-.8*t**4)
      const inner=b.add('Head',f.hair,u*thickness,1640+h+5,v*thickness-3,.67)
      const outer=r?b.add('Head',f.hair,u,1640+h,v,shade):i
      const angle=a+.024*curl
      const length=.24+t*(coils?5.2:2.1)
      grain(b,inner,angle-.2*Math.sin(a),length,radius,f.skin)
      if(r)grain(b,outer,angle,length,radius,f.skin)
      bands[r][k]=outer
      bands[r][2*n-1-k]=inner
      hang(b,[inner,outer],h-.5*drop*t)
    }
  }
  Form.prototype.loft.call(b,bands,0)
  const last=bands.at(-1)
  b.join(last.slice(0,n),last.slice(n).reverse(),true)
  for(const band of bands)for(let k=n;k<2*n;k++)b.normals[band[k]].negate()
  // A few locks break the common outline, tapering after the last wave.
  const locks=coils?[0,1]:wave?[0,1,3,6]:[0,1,3]
  for(const side of sides)for(const j of locks){
    const column=side>0?j:n-1-j
    const rows=[]
    for(let r=bands.length-1;r>=0;r--){
      const p=b.points[bands[r][column]]
      const t=r/(bands.length-1)
      const width=(coils?3:!j?7:wave?4:3)*Math.sin(t*Math.PI)+.45
      const bend=side*Math.sin(t*7.5+j*1.9)*(wave&&j<2?4:2)
      const tuck=1-.16*bell(t,.4)
      rows.push([(p.y-eye.y)/size+9-(j>1?12:17)*t,width,width*1.36,
        (p.x-eye.x)/size*tuck+bend,(p.z-eye.z)/size*tuck+(j?1:-2)])
    }
    const strand=lock(tint(f.hair,j%3?1.036:.96),rows,5)
    // Tuck each lock into the crown without a hard ridge at its root.
    for(let r=0;r<bands.length/2;r++){
      const root=b.normals[bands[r][column]]
      const weight=bell(2*r/bands.length,1)
      for(const i of strand.at(-1-r))b.normals[i].lerp(root,weight).normalize()
    }
  }
}

// The tie and the gathered section share a centre and a pitch at
// both ends. Let the rest of the tail turn gradually with the curve.
function ponytail(b,f,covered,hood){
  // Gather the tail higher above a folded hood. Preserve the tie and
  // the change in length, including under the low opening of a hat.
  // The hood rises against the neck in a sprint. Keep a small
  // allowance at the tip even on a broad back at full hair length.
  const end=hood?-(covered?78+9*f.strand:17+59*f.strand):-Math.max(119,154*f.strand*(1-.27*f.loss))
  // Height, depth, two radii, pitch from vertical, lateral offset.
  const path=covered&&hood?[
    [-16,-80,28,21,1.14],[-30,-109,28,24,.82],
    [-41,-125,17,16,.61],[-52,-133,17,16,.61],
    [-63,-144,22,18,.44,4],[mix(-63,end,.4),-150,22,19,.19,10],
    [end+7,-155,14,12,.03,16],[end,-153,4,5,-.2,20]
  ]:covered?[
    [-18,-83,28,23,1.16],[-37,-110,31,26,.61],
    [-54,-128,18,16,0],[-67,-128,18,16,0],
    [-80,-137,24,19,.32,4],[mix(-80,end,.53),-146,27,22,.13,10],
    [end+11,-146,15,13,-.12,18],[end,-143,4,5,-.2,22]
  ]:[
    [76,-55,29,25,2.1],[96,-83,35,27,1.88],
    [103,-103,19,16,Math.PI/2],[103,-117,19,16,Math.PI/2],
    [98,-136,28,23,1.17],[82,-155,33,26,.75],
    [53,-168,35,28,.25,2],[13,-170,36,31,-.08,5],
    [-32,-164,34,30,-.15,10],[mix(-32,end,.46),-152,29,25,-.17,17],
    [end+(hood?16:25),-149,19,16,.07,24],[end,-155,4,6,.29,30]
  ]
  const follow=k=>hood?.93*limit(covered?k/5:(k-3)/(path.length-5)):0
  const loose=b.close&&(!f.loss||b.infectedRig)
  const drift=k=>loose&&k>4?Math.sin((k-4)/(path.length-5)*5.3)*7*f.part:0
  function section([y,z,w,d,pitch,x=0],k,tie=false){
    const count=b.count(tie?8:9,6,4)
    const band=[],up=Math.sin(pitch),back=Math.cos(pitch)
    for(let j=0;j<count;j++){
      const swing=loose&&k>=4?limit((k-3)/(path.length-4)):0
      const angle=j*2*Math.PI/count+f.part*.73*swing
      const fold=Math.sin(angle*3+1.35*swing)*swing
      const h=(d*(1+.12*fold)+(tie?3:0))*Math.cos(angle)
      const i=b.add('Head',tie?0x373242:f.hair,x*f.part+drift(k)+(w*(1+.13*fold)+(tie?3:0))*Math.sin(angle),
        1640+y-h*up,z+h*back,tie?1:(k<5?.93:1.04)+.13*fold)
      if(!tie&&b.close)grain(b,i,angle+Math.PI,.23+k*.24,27,f.skin)
      band.push(i)
    }
    hang(b,band,y,follow(k))
    return band
  }
  // Let the loose end trail behind the raised shoulders in a sprint.
  if(!hood)for(const row of path)row[1]-=25*limit((-row[0]-68)/90)
  const rings=[]
  path.forEach((p,k)=>{
    if(b.far&&!covered&&(k===1||k===5||k===8))return
    rings.push(section(p,k))
  })
  Form.prototype.loft.call(b,rings)
  Form.prototype.loft.call(b,[section(path[2],2,true),section(path[3],3,true)])
  // Split the last sweep into staggered tips. Match the main lock's
  // collar weights so these do not swing away when the hood rises.
  if(b.close&&!f.loss)for(const s of sides){
    const rows=path.slice(-4).map(([y,z,w,d,,x=0],j)=>{
      const k=path.length-4+j,t=j/3
      const width=[2.3,6.9,4.8,.4][j]
      return [1640+y+t*(hood?7:5+s*11),width,width*1.3,
        x*f.part+drift(k)+s*((j?.77:.53)*w+(12+s*4)*t),z-(j?.46:.29)*d-5*t]
    })
    const section=b.loft('Head',tint(f.hair,1+.083*s),rows,4,1,2)
    section.forEach((row,j)=>{
      for(let n=0;n<row.length;n++)grain(b,row[n],n*Math.PI/2+s*.31*j,.26+.2*j,6,f.skin)
      hang(b,row,rows[j][0]-1640,follow(path.length-4+j))
    })
  }
}

function locks(b,f,gear,tucked,covered,hem,skin){
  const {hairstyle:style,part:s,hair:c,loss}=f
  const shortNape=gear.pack||gear.collar
  const trailing=b.close&&style==='braid'&&!gear.hood&&!shortNape
  const highlight=tint(c,1.19),shadow=tint(c,.78)
  const texture=style==='curls'||style==='coils'
  function lock(col,rows,n=9,sideburn=false,twist=0){
    if(sideburn&&b.performance)templeLock(b,skin,rows)
    const bands=b.loft('Head',col,rows.map(([y,w,d,x,z])=>{
      const fade=sideburn&&(y>=-9?.31:b.performance?.23:0)
      return [1640+y,w,d,x,z,fade?blend(col,f.skin,fade):col]
    }),n,.91)
    let width=0
    if(b.close)for(const [,w,d] of rows)width=Math.max(width,(w+d)*.5)
    bands.forEach((band,k)=>{
      if(b.close)band.forEach((i,j)=>{
        const angle=j*2*Math.PI/band.length+twist*k/(bands.length-1)
        grain(b,i,angle,(sideburn?-.052:.23)+(rows[k][0]-rows[0][0])*.008,width,f.skin)
      })
      hang(b,band,rows[k][0],0,trailing)
    })
    return bands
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
  if(style==='brush'&&!covered&&!b.close){
    lock(c,[[58,78,96,0,0],[102,68,81,0,0],[123,54,65,1,1],[133,31,39,3,-4],[136,12,13,3,-8]],12)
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
  if(texture&&!covered&&!b.far&&!b.close){
    // Alternate the radius and bearing in each course to break the
    // silhouette into clusters. A single coarse shell remains at distance.
    const count=7,scale=style==='coils'?1.13:1
    for(let i=0;i<count;i++){
      const a=i*Math.PI*2/count,r=Math.cos(a),x=Math.sin(a)
      const width=(34+3*Math.sin(i*19))*scale*f.volume
      const y=40+r*36+(i%3)*4
      lock(i%3?c:highlight,[[y-40,width*.49,16,x*74*scale,r*88],[y,width,width,x*83*scale,r*89],
        [y+30,width*.79,width*.81,x*73*scale,r*74],[y+51,9,11,x*51,r*63]],7)
    }
  }
  if(longCuts.includes(style)){
    const wave=style==='waves'||style==='coils'
    // Gather long cuts into the available space above a hood. Map
    // the whole length control into that range so short cuts still vary.
    const end=gear.hood?-(105+68*(f.strand-1)):
      -Math.max(104,(tucked||shortNape?103:style==='lob'||wave?167:119)*f.strand*(1-.22*loss))
    if(hem)return longHair(b,f,hem,end,wave,gear,lock)
    // Hollow-backed bob. Each side falls in front of the ear, leaving
    // space at the temples for the stems of spectacles.
    const width=tucked?82:style==='coils'?105:94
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
      if(wave&&!tucked)lock(highlight,[[tip,5,9,x,front-4],[tip+20,18,18,x*1.1,front+8],
        [-59,21,21,x*.97,front],[-18,20,19,x*1.13,front-4],[24,21,22,x*.95,front],
        [59,16,19,x*.8,front],[80,7,9,x*.6,front*.9]],8)
    }
  }else if(!b.far&&(f.female||!b.close&&!tucked)){
    for(const side of sides){
      const x=side*f.width
      const l=f.female?(side===s?40:30)*f.strand:28
      lock(c,[[-l,.16,.27,x*67,34],
        [-l*.69,.97,1.56,x*70,33.6],
        [-l*.32,1.9,3.2,x*71,31],[9,3.4,4.8,x*70,30],
        [tucked?27:41,6,8,x*66,37]],5,true)
      if(b.close&&!tucked){
        lock(tint(c,1.15),[[-l*.83,.08,.13,x*70,29],[-l*.51,.42,.8,x*71,29.5],
          [-4,.74,1.46,x*72,28.1],[12,1.6,2.6,x*71,28]],4,true)
      }
    }
  }
  if(style==='topknot'||style==='chignon'||style==='ponytail'){
    if(style==='ponytail'&&!shortNape)return ponytail(b,f,covered,gear.hood)
    const high=!covered&&style!=='chignon'
    const y=tucked?-50:high?108:13,z=high?-80:-110
    if(b.close)lock(c,[[y-36,7,9,0,z+4],[y-26,29,27,-s,z],[y-9,40,37,-2*s,z-4],
      [y+11,42,39,s,z-3],[y+29,32,28,4*s,z+1],[y+38,10,8,4*s,z+8]],10,false,2.37*s)
    else lock(c,[[y-36,12,16,0,z],[y-21,34,35,0,z],[y+4,41,42,2*s,z],
      [y+29,32,32,2*s,z],[y+38,9,11,0,z]],12,false,1.64*s)
  }
  if(style==='braid'||style==='plaits'){
    const two=style==='plaits'
    // Keep the paired tips clear of the shoulders. A single braid can
    // drop further down the back unless the collar or pack is high.
    const length=gear.hood?67*f.strand:shortNape?78:(two?82:150)*f.strand*(1-.31*loss)
    const strands=b.far?4:5
    for(const side of two?sides:[0]){
      const plait=two&&b.infectedRig
      const x=side*69,z=two?-55:-96,w=plait?17:two?22:30
      if(b.close){
        // Three sections cross alternately in front and behind, passing
        // together through the binding before they separate at the tip.
        const tip=-35-length,tx=x+side*(plait?15:27),tz=z-(gear.hood||shortNape?21:two?40:72)
        for(let j=0;j<3;j++){
          const phase=2*j*Math.PI/3
          const dx=Math.sin(phase)*w*.22,dz=Math.sin(phase*2)*w*.16
          // Let a few loose ends escape below each damaged tie. Keep
          // all three strands gathered just above the narrow knot.
          const tail=plait?7+13*roll(b.seed,5800+side*3+j)+j*5:0
          const taper=w*(plait?.043:.16)
          const rows=[[tip-4-tail,taper,taper,tx+1.45*dx-.29*side*tail,tz+1.44*dz+.14*tail],
            [tip+8,w*.37,w*.36,tx+dx,tz+dz],[tip+21,w*.37,w*.36,tx+dx,tz+dz]]
          for(let k=1;k<=13;k++){
            const t=k/13,a=phase+2.64*Math.PI*t,r=w*(.78+.22*t)
            rows.push([mix(tip+21,-35,t),r*.64,r*.68,
              mix(tx,x*.91,t)+.47*r*Math.sin(a),mix(tz,z-(two?10:0),trailing?t*t:t)+.23*r*Math.sin(2*a)])
          }
          rows.push([-3,w*.61,w*.61,x*.91+dx,z+12+dz],[24,w*.52,w*.49,x*.68,z+27])
          lock(tint(c,.95+.053*j),rows,4)
        }
        tie(tx,tip+13,tz,w*.65)
        continue
      }
      const rows=[]
      for(let k=strands;k>=0;k--){
        const t=k/strands,d=t*w*.32
        rows.push([-35-length*t,w+2-d,w-d,x+(k%2?-1:1)*w*.18+side*t*(plait?15:27),z-t*21])
      }
      rows.push([-9,w+5,w,x*.9,z+3],[14,w,w-2,x*.67,z+19])
      lock(c,rows,8)
      tie(rows[0][3],rows[0][0]+9,rows[0][4],w*.82)
    }
  }
}

// Sweep down the cheek, over the chin and back towards the throat.
// Each meridian keeps its strand coordinate as it turns under the jaw.
// Height of hairline, breadth, depth and rise at the lower edge.
const beardProfile=[
  [-72,0,74,0],[-75,9,74,.6],[-77,17,73,2],[-73,25,71,4],
  [-59,34,66,8],[-56,43,57,14],[-49,53,43,22],[-24,60,24,32],[-7,62,4,44]
]
const beardSteps=[0,.195,.4,.59,.75,.89,1,1.11,1.22,1.33]
const beardTurn=beardSteps.indexOf(1)
// In the close portrait, turn each lock along its own curve from a
// cheek root to the underside, then bury the end inside the jaw.
function rollBeard(b,f,rows,j,root,length,w,tip,reach,join){
  const side=Math.sign(j),h=Math.abs(j),u=h/8
  const eye=b.fit('Head',0,1640,0),size=.57+.43*b.scale
  const p=b.points[root]
  const x=Math.abs(p.x-eye.x)/size,y=(p.y-eye.y)/size,z=(p.z-eye.z)/size
  const tone=blend(f.skin,f.hair,.07+.68*limit((-y-57+x*.37)/36))
  const skin=tint(tone,.83+.06*bell(h-7,3))
  const angle=(lateral,depth)=>side*bearing(lateral,depth)
  const bias=(roll(b.seed,6141+j)-.5)*1.8
  // A short bridge of denser hair meets the moustache beside the
  // corners of the mouth. Follow the chosen lip width and jaw height.
  const bridge=bell(x-f.mouth-3,10.8)*bell(y/f.length+63,14)
  const edge=join&&h>=7?(h===8?.16:-.018):-.135+bias*.029+.132*bridge
  grain(b,root,angle(x,z),edge,94,skin)
  const fullness=5.3+.18*length,round=fullness*(1-u*u)
  const drop=(tip-y)*.43,tuck=h===8?.68:1
  const bulk=h===8?-1.8:fullness*u
  const azimuth=side*(.68*u+1.09*u*u)
  const arc=(a,c,d,e,t)=>{
    const q=1-t
    return q*q*(q*a+3*t*c)+t*t*(3*q*d+t*e)
  }
  for(let r=1;r<rows.length;r++){
    const t=beardSteps[r],returning=r>beardTurn
    const lift=returning?(r-beardTurn)/(beardSteps.length-1-beardTurn):0
    const comb=(a,bulge,out,end)=>returning?
      out-(bulge-out)*lift*.57+lift*lift*(end-out+(bulge-out)*.57):
      arc(a,bulge,mix(bulge,out,.17),out,t)
    const rise=bias*Math.sin(t*1.72)*1.65
    const lateral=comb(x,mix(x,w,.41)+bulk*.83,w,w*.73)
    const depth=join&&h===7&&returning?reach+6*lift*lift:comb(z,z+round,reach,reach*.54)
    const height=returning?tip+(8+length*.84)*lift*lift:
      arc(y,y+drop,tip,tip,t)
    const shade=.9+.075*Math.sin(t*4.3)+bias*.033-.14*lift
    const i=b.add('Head',f.hair,side*lateral,1640+height+rise,depth,shade)
    rows[r].push(i)
    const pitch=1.37*t*tuck*t-.21*(1-bell(t,.49)*u)
    b.normals[i].set(Math.sin(azimuth)*Math.cos(pitch),-Math.sin(pitch),
      Math.cos(azimuth)*Math.cos(pitch)).normalize()
    const sweep=.074*side*u*Math.sin(1.9*t)+bias*(.009*t*t+.024*(1-u)*Math.sin(4.8*t))
    const end=h===8?.16-.22*limit(t*1.8):edge+.93*t
    grain(b,i,angle(lateral,depth)+sweep,end,94,h===8?tint(f.skin,.64):skin)
  }
}
// Break the longest station at the transition between sideburn and
// cheek. Ease the edge into the cheek before turning down the jaw.
function roundSideburn(b,f,rows){
  const eye=b.fit('Head',0,1640,0),size=.57+.43*b.scale
  for(const [r,row] of rows.entries()){
    for(const sign of sides){
      const k=sign>0?row.length-3:1
      const a=row[k],d=row[k+1]
      const i=b.add('Head',f.hair,0,1640,0,.92)
      const p=b.points[i].lerpVectors(b.points[a],b.points[d],.5)
      const n=b.normals[i].lerpVectors(b.normals[a],b.normals[d],.5).normalize()
      p.addScaledVector(n,r?1.6:1)
      const curve=bell(r,4)
      p.y-=1.5*bell(r,5)
      p.z-=3.75*curve
      p.x+=1.8*sign*curve
      b.lids[2*i+1]=mix(b.lids[2*a+1],b.lids[2*d+1],.5)
      const angle=bearing(p.x-eye.x,p.z-eye.z,size)
      const edge=mix(b.finishData[4*a+1],b.finishData[4*d+1],.5)
      grain(b,i,angle+sign*.07*Math.sin(r*.29),edge-.066*curve,94,tint(f.skin,.71))
      row.splice(k+1,0,i)
    }
  }
}

// Interpolate the two skin meridians in front of the ear. Follow that
// surface within a millimetre, then curl the return into the moving jaw.
function fitSideburn(b,f,rows,skin,k,side,r){
  const eye=b.fit('Head',0,1640,0),size=.57+.43*b.scale
  const colour=blend(tint(f.skin,.68),f.hair,.44)
  const point=(row,column)=>b.points[skin[row][column]]
  for(const [m,row] of rows.entries()){
    const i=row.at(-1),p=b.points[i]
    while(point(r-1,k).y>p.y)r--
    while(point(r,k).y<p.y)r++
    const ratio=(p.y-point(r-1,k).y)/(point(r,k).y-point(r-1,k).y)
    const at=(j,d)=>mix(point(r-1,j)[d],point(r,j)[d],ratio)
    const turn=Math.max(0,m-3)**2
    p.z=eye.z+size*(13+.35*turn)
    const back=at(k,'z'),t=(p.z-back)/(at(k-side,'z')-back)
    p.x=mix(at(k,'x'),at(k-side,'x'),t)+side*size*(.91-.3*turn)
    const angle=bearing(p.x-eye.x,p.z-eye.z,size)
    grain(b,i,angle,b.finishData[4*i+1],94,colour)
  }
}

function facialHair(b,f,{path,points,surface,rows:skin},join){
  const count=path.indexOf(8)
  const rows=Array.from({length:b.close?beardSteps.length:3},()=>[])
  for(let j=-count;j<=count;j++){
    const k=(j+path.length)%path.length,side=Math.sign(j)
    const h=Math.abs(path[k]),u=h/8
    const [edge,breadth,depth,rise]=beardProfile[h]
    const length=f.beardLength*(1-.82*u*u)
    const stubble=b.close?bell(h-5.7,2.05)*(8.4+.11*length):0
    const height=join&&h>=7?(h===7?-29:-26):edge+stubble
    const y=height*f.length,tip=(rise-105)*f.length-length*.84
    // Interpolate the actual face at the root, including the sideburn.
    let r=1
    while(points[r][k][1]<y)r++
    const a=points[r-1][k],d=points[r][k],t=(y-a[1])/(d[1]-a[1])
    const x=Math.abs(mix(a[0],d[0],t))-(h===8?2:0)
    const z=mix(a[2],d[2],t)+(h===8?12:0)
    const w=breadth*f.width*(1+.8*(f.jaw-1))
    const reach=depth+(.27*length+f.chin)*(1-u)
    function pin(row,lateral,height,front,fade,shade){
      const col=b.close?blend(f.hair,f.skin,h===8?.09:fade*.36):blend(f.hair,f.skin,h===8?.78:fade)
      const i=b.add('Head',col,side*lateral,1640+height,front,shade)
      rows[row].push(i)
      const pitch=row/(rows.length-1)
      b.normals[i].set(side*u*1.36,.08-1.3*pitch*pitch,1-.83*u*u-.5*pitch*pitch).normalize()
      return i
    }
    const i=pin(0,x+u*1.6,y,z+1,.81-.47*limit((-edge-57+x*.37)/36),.84)
    if(!b.close){
      pin(1,w,tip,reach-8*(1-u),0,.79)
      pin(2,w*.82,tip+length*.21+4,reach*.56,.1,.72)
      continue
    }
    if(h<8){
      const low=skin[r-1][k],high=skin[r][k]
      b.normals[i].lerpVectors(b.normals[low],b.normals[high],t).normalize()
      b.points[i].lerpVectors(b.points[low],b.points[high],t).addScaledVector(b.normals[i],.5)
      if(join&&h===7){
        b.points[i].z+=6.5
        b.points[i].x-=side*.84
      }
    }
    const corner=bell(h-5.4,2.8)
    rollBeard(b,f,rows,path[k],i,length,w-3.3*corner,tip-3.1*corner,reach-10*(1-u),join)
    if(join&&h===8)fitSideburn(b,f,rows,skin,k,side,r)
  }
  if(b.close&&join)roundSideburn(b,f,rows)
  if(b.close)chinLocks(b,rows)
  const player=b.hero||b.performance
  const beard=player?heroBeard(b,f,rows):rows
  for(let i=1;i<beard.length;i++)b.join(beard[i-1],beard[i],true)
  b.fan(beard.at(-1))
  if(b.close){
    // Part over the philtrum, then sweep either side into the beard.
    // The bottom follows the lip and the corners turn down with the jaw.
    const top=player?[-50,-48,-48,-50,-53,-55,-58]:[-49,-47,-48,-50,-54,-59,-65]
    const bottom=player?[-58,-59,-61,-65,-72,-77,-83]:[-57,-58,-59,-61,-67,-74,-80]
    const bands=[0,.33,.72,1].map(h=>[-1.42,-1.24,-1.07,-.83,-.51,-.25,0,.25,.51,.83,1.07,1.24,1.42].map((t,j)=>{
      const k=Math.abs(j-6)
      const sweep=player?(.31*h-.14)*bell(Math.abs(t)-1.09,1.14):0
      const x=t*f.mouth*(1+sweep)
      const y=mix(top[k],bottom[k]+(f.lip-4)*bell(t,1),h)*f.length
      const colour=blend(f.hair,f.skin,h===0?.24:.06)
      const corner=limit((k-3)/3)
      const z=surface(Math.abs(x),y)+.71+(.8+.018*f.beardLength)*2.5*bell(h-.6,.62)+
        1.5*bell(k-4.9,1.56)+(player?.94:-1.95)*corner**2
      const i=b.add('Head',colour,x,1640+y,z,.96-.15*h)
      const a=(t+(player?.095-.179*h:.16-.39*h)*Math.sin(1.81*t))*.58
      const end=h===0?-.13:h===1?(player?-.114:-.051):.113
      const base=blend(tint(f.skin,.62),f.hair,.22+.38*corner)
      grain(b,i,a,end-.023*bell(t,.23)-(player?.061:.188)*corner**1.5,41,base)
      b.normals[i].set(t*.51,.26-.85*h,1).normalize()
      return i
    }))
    const hair=b.hero?moustache(b,f,bands):bands
    for(let j=1;j<hair.length;j++)b.join(hair[j-1],hair[j],true)
  }
  return rows[0]
}
