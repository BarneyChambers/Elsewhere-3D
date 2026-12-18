import {roll} from '../geo.js'
import {Form,mix,v} from '../infected-form.js'
import {limit,tint} from './tailor.js'

// Coordinates in millimetres from the centre of the eyes. Caps, glasses,
// facial hair and masks share this datum. Positive Z points out of the face.
const skinTones=[0xc88e69,0x9e6545,0xe2aa86,0x805039,0xbe855e,0xefbd9b,0xb37556,0xd19777]
const hairTones=[0x39251b,0x221d1b,0x593726,0x996339,0x833e21,0x432b1e,0x272221,0xac814e]
const irisTones=[0x513221,0x563422,0x6b482c,0x526451,0x364e5c,0x3b281b,0x65828d,0x75552f]
const progression=[0,.29,.39,.53,.68,.84,1]
const pallor=[0x8d9279,0x969987,0x8a918e,0xa59e80]
const sides=[-1,1]
// Shared cuts deliberately overlap. A hairstyle belongs to a person, not
// their occupation, and remains stable under hats and through infection.
const maleCuts=['crop','part','pompadour','caesar','fade','curls','crop','quiff','topknot','waves','brush','fade']
const femaleCuts=['bob','lob','braid','chignon','ponytail','waves','pixie','curls','coils','fringe','topknot','plaits']
export const haircuts=female=>female?femaleCuts:maleCuts
function blend(a,b,t){
  const channel=k=>Math.round(mix(a>>k&255,b>>k&255,t))<<k
  return channel(16)|channel(8)|channel(0)
}

// Infection modifies an existing person. Random choices never depend on
// elapsed time, level of detail, draw order, coverage or the clothing ID.
export function features({seed,stage,preset},female=false,traits){
  const at=i=>traits&&i<36?(traits[i]+.5)/64:roll(seed,1001+i)
  const range=(i,a,b)=>mix(a,b,at(i))
  const loss=progression[stage+1],age=!traits&&preset===13?1:at(0)**2
  const grey=limit((age-.58)*2.35)
  const hair=blend(hairTones[Math.floor(at(1)*8)],0xb5b0a7,grey)
  const base=skinTones[traits?traits[36]>>3:Math.abs(seed)%skinTones.length]
  const skin=loss?blend(base,pallor[Math.floor(at(36)*4)],.42+.43*loss):base
  const cuts=haircuts(female)
  const style=Math.floor(at(21)*cuts.length)
  const shape=(i,a,b,c,d)=>female?range(i,c,d):range(i,a,b)
  // Body variation is continuous with overlapping ranges. Torso fullness
  // and upper-body muscle vary independently. All layers use this profile.
  const mass=range(26,-1,1),muscle=range(27,-1,1)
  const physique={
    shoulder:(female?.925:1.035)+muscle*.038+mass*.022,
    chest:(female?.967:1.033)+muscle*.036+mass*.041,
    waist:(female?.865:1.007)+mass*.107+range(28,-.022,.029),
    hip:(female?1.095:.979)+mass*.047+range(29,-.025,.025),
    arm:(female?.913:1.039)+muscle*.072+mass*.048,
    leg:(female?1.026:1.008)+mass*.054+muscle*.03,
    neck:(female?.838:1.008)+muscle*.044+mass*.04+(traits?(traits[43]-31.5)*.003:0),
    bust:shape(30,1,10,23,43)+mass*3
  }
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
    open:loss?range(40,11,17)+loss*14:0,stubble:!female&&at(23)<.4,ear:shape(24,.89,1.1,.82,1.02),
    beard:!female&&at(23)<.17,cleft:shape(25,0,2.7,0,1.1),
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
function contour(f,index){
  const [y,breadth,back,centre,orbit,cheek,temple,edge]=skull[index]
  const {loss,nose,bridge,length,open}=f
  const jaw=limit((-y-31)/58),socket=bell(y+2,22),hollow=bell(y+46,34)
  const w=breadth*f.width*(1+jaw*(f.jaw-1))-(6.2*hollow+3*jaw)*loss+f.cheekbone*bell(y+22,32)
  const yy=y<0?y*length-open*limit((-y-64)/22):y
  const depth=centre+bridge*bell(y+23,32)+f.tip*bell(y+38,11)+f.chin*jaw
  const ala=bell(y+40,11),ridge=bell(y+21,38)
  const mid=orbit-5.5*loss*socket+f.chin*jaw*.65+f.ridge*bell(y-17,24)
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

// Correspondence in millimetres, independent of model scale and skinning.
// Place the landmarks before the bind-space modifiers so that creases and
// pigment travel with the nose, cheek, eyelids and moving jaw.
function complexion(b,f,i,x,y){
  const {female,eyesApart,eyeSpan,aperture}=f
  const a=Math.abs(x),u=y<0?y/f.length:y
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
  const mask=limit((355-px)/72)*limit((835-py)/87)*limit((py-14)/60)
  const j=4*i
  // Whole part encodes iris palette, fractional part is age. A ninth
  // value selects a desaturated infected complexion below the snarl.
  b.finishData[j]=-4-(f.loss?8:irisTones.indexOf(f.eyes))-.5*f.age
  const exposed=limit((u+57)/12)
  b.finishData[j+1]=f.loss?mask*exposed*.78:mask
  // Positive Z is reserved for blood on all materials. Encode the
  // portrait coordinate below zero and restore it in the vertex shader.
  b.finishData[j+2]=-(center+side*Math.min(390,px))/1774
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
          const depth=z+relief+(.5*bell(a-10,12)+.4*bell(a-18,11))*smoothForehead
          let i
          if(!h&&!j){
            i=rows[r][k]
            b.points[i].copy(b.fit('Head',x,1640+y,depth))
          }else i=b.add('Head',f.skin,x,1640+y,depth)
          const beard=f.stubble?limit((-y-51+a*.36)/38):0
          const shade=1-.13*limit((-y-85)/19)-.12*bell(a-68,20)*bell(y,63)
          const colour=blend(f.skin,f.hair,beard*(f.beard?.85:.25))
          for(let c=0;c<3;c++)b.color[3*i+c]=shade*((colour>>(16-8*c))&255)/255
          complexion(b,f,i,x,y)
          if(z<45)b.finishData[i*4+1]=0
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
  const curves=levels[b.lod].map(i=>contour(f,i))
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
    if(b.close&&loss){
      complexion(b,f,index,x,y)
      if(!front)b.finishData[index*4+1]=0
    }
    return index
  }))
  // The crown belongs to the hair shell. Stop the skin once a whole
  // band lies above the highest possible hairline, including at LOD.
  if(b.close&&!loss)refineFace(b,f,points,rows)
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


// Fit the socket, mouth and split cheek to the changing skull. Pin every
// point on its own contour so the injuries wrap around a turned head.
function snarl(b,f,pin){
  const {loss,part,skin,eyesApart,eyeSpan,open,wound}=f
  const ink=0x17171a,bruise=blend(skin,0x292433,.62)
  const split=b.blood?blend(0x702926,0x382425,loss):bruise
  const edge=blend(skin,0xdbcead,.32),hollow=0x1b1719
  const band=(a,d)=>b.join(a,d,true)
  const plane=(colour,z,points)=>b.fan(points.map(([x,y])=>pin(x,y,z,colour)))
  if(b.far){
    // Only distinctive costume silhouettes still use this mesh at range.
    for(const s of sides){
      const x=s*eyesApart
      plane(hollow,3,[[x-19,11],[x+19,14],[x+16,-13],[x-17,-16]])
      plane(0xe7e8cf,10,[[x-11,-1],[x,5],[x+11,0],[x,-6]])
    }
    const y=-60*f.length
    plane(hollow,5,[[-29,y],[0,y+5],[29,y-4],[13,y-open],[-18,y-open]])
    return
  }
  const steps=b.close?[-1,-.92,-.76,-.58,-.4,-.2,0,.2,.4,.58,.76,.92,1]:[-1,-.5,0,.5,1]
  for(const s of sides){
    const first=b.points.length
    const damaged=part===s
    const skew=(damaged?-1:1)*f.squint*(b.close?.24:1)
    const tilt=(b.close?.7:2.8)+f.tilt+skew*.24
    const radius=eyeSpan*(b.close?.99:1.05+loss*.13)
    const height=b.close?f.aperture+.23*skew+.48*loss:f.aperture*1.28+skew*.61+loss*1.8
    const socket=(span,top,h,z,c)=>steps.map(t=>{
      const arc=Math.sqrt(1-t*t)
      return pin(s*(eyesApart+t*radius*span),skew+t*tilt+top+h*arc,z,c)
    })
    // Recessed, bruised orbits with a sharp supraorbital ridge. The upper
    // lid slopes down towards the root of the nose, even at medium detail.
    const brow=socket(1.53,2,13.5,2.8,ink)
    const bottom=socket(1.53,1,-17,2.8,bruise)
    const shadow=socket(1.53,0,0,2.1,hollow)
    band(brow,shadow)
    band(shadow,bottom)
    band(brow,socket(1.63,4,18,1.5,tint(skin,.93)))
    band(bottom,socket(1.49,-3,-23,1,skin))
    const lower=socket(.95,-1,-height,6.4,0xc8c7ae)
    const white=socket(.95,-1,0,8,0xf5f9dc)
    band(socket(.95,-1,height*.78,6.6,0xfaf7da),white)
    band(white,lower)
    const x=eyesApart+skew*.62,y=skew-.6
    const disc=(width,c,z)=>plane(c,z,Array.from({length:b.close?10:6},(_,i)=>{
      const a=i*Math.PI/(b.close?5:3)
      return [s*(x+Math.sin(a)*width),y+Math.cos(a)*width]
    }))
    disc(Math.min(height*.85,5.6),f.eyes,10)
    if(b.close){
      disc(1.6,blend(0x565244,f.eyes,loss*.65),10.5)
      band(lower,socket(.95,-1,-height-2,5.3,ink))
      const furrow=socket(1.38,2,12,4.6,0x211f20)
      band(furrow,socket(1.29,4,15,4.2,blend(f.hair,skin,.36)))
      // Carry the same brow and lid texture over the folded socket.
      const size=.57+.43*b.scale
      for(let i=first;i<b.points.length;i++){
        const p=b.points[i]
        complexion(b,f,i,(p.x-b.anchor.Head.x)/size,(p.y-b.anchor.Head.y)/size-101)
        b.finishData[4*i+1]=.96
      }
    }
    const cheek=(d,c)=>[[16,-37],[25,-46],[32,-62],[35,-76]].map(([x,y],k)=>
      pin(s*(x+d*[0,1,1,.3][k]),y*f.length,2.6,c))
    band(cheek(0,bruise),cheek(4,skin))
    if(damaged){
      const cut=(d,c)=>[[31,-12],[36,-23],[32,-31],[41,-42],[39,-51],[45,-64]].map(([x,y],k)=>
        pin(s*(x+d*[0,.59,.27,1,.58,.06][k]),y*f.length+wound,2.9,c))
      band(cut(0,split),cut(6+loss*8,hollow))
      if(b.close){
        band(cut(6+loss*8,split),cut(8+loss*9,edge))
        plane(bruise,3,[[s*44,-34+wound],[s*54,-26+wound],[s*46,-31+wound]])
        if(loss>.5){
          const notch=-40*f.length+wound
          plane(0xb59c78,4,[[s*39,notch],[s*42,notch+4],[s*(43+6*loss),notch-4],[s*41,notch-2]])
          plane(split,2.6,[[-s*36,15],[-s*27,31],[-s*32,28],[-s*(28+wound),52],[-s*39,23]])
        }
      }
    }
  }
  // One corner of the mouth is pulled up, the opposite hangs loose.
  // Teeth follow the upper and lower dental arcs, leaving a dark recess.
  const width=f.mouth+(b.close?1+loss*2:4+loss*4)+f.smile*1.22
  const mouth=(t,lower)=>-59*f.length+part*t*(f.squint+loss*4)*(b.close?.48:1)-(8-f.smile*2)*t*t+
    (lower?-open*(b.close?.69:1)*(1-t*t):3*bell(Math.abs(t)-.39,.53))
  const lip=(lower,offset,z,c)=>steps.map(t=>pin(t*width,mouth(t,lower)+offset*(1-.67*t*t),z,c))
  const up=lip(false,0,4.1,hollow),down=lip(true,0,4.3,hollow)
  band(up,down)
  band(lip(false,0,4.3,split),lip(false,4,1.9,bruise))
  band(lip(true,0,4.4,split),lip(true,-5,1.9,skin))
  for(const lower of [false,true]){
    if(lower&&!b.close)break
    for(let k=-3;k<=3;k++){
      if(k===part*f.broken&&(lower||loss>.64)||k===-part&&loss>.77&&!lower)continue
      const t=k*.23,h=(lower?-1:1)*(1-.7*t*t)
      const length=(lower?4:6)+(k===0?1:0)-(k===-part*2?2:0)
      const tooth=(d,depth,c)=>pin((t+d)*width,mouth(t+d,lower)-depth*h,6.6,c)
      band([tooth(-.108,0,0x938069),tooth(.108,0,0x938069)],
        [tooth(-.092,length,0xeee0bb),tooth(.084,length-(k%2)*1.3,0xe0cdab)])
    }
  }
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
  if(f.loss)return snarl(b,f,pin)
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
  [31,59,53,42,39,46,48,53,56,70,64,50,38],
  [43,66,65,62,57,53,50,46,43,53,62,65,45],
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
function hairline(b,f,mesh,gear){
  const {path,points}=mesh
  const {hairstyle:style,part,hair,loss}=f
  const sealed=gear.helmet||gear.mask==='balaclava'||closeFitting.includes(gear.hat)
  const covered=!!(sealed||gear.hat)
  const tucked=covered&&!bandsOnly.includes(gear.hat)
  const [line,rise,volume]=styles[style]
  const short=tucked||style==='fade'||style==='crop'
  const height=covered?3.8:rise*f.volume*(1-.19*loss)
  const texture=style==='curls'||style==='coils'
  const bands=(b.far?[0,.51,.83,1]:[0,.12,.25,.4,.55,.7,.83,.94,1]).map(t=>path.map((j,k)=>{
    const side=Math.sign(j),i=Math.abs(j)
    const front=i<7
    const parted=front&&side===part&&i===3&&!short&&!texture
    const start=front?cuts[short?0:line][6+j*part]+f.age*(short?11:4)+loss*4:
      i===7?(short?33:8):i===8?2:i===9?-6:i===10?-39:-57
    const y=mix(start,115,t)
    let a=0
    while(a<points.length-2&&points[a+1][k][1]<y)a++
    const from=points[a][k],to=points[a+1][k],u=limit((y-from[1])/(to[1]-from[1]))
    const loft=height*t+(front&&!short?4:1)
    const fringe=!short&&front&&line!==3?Math.sin(t*Math.PI)*(1-(i/7)**2):0
    const swell=covered?0:volume*f.volume*Math.sin(Math.PI*(.87*t+.1))*(1-.28*loss)
    const curl=texture&&!covered?Math.cos(t*18+j*4)*.05:0
    const thick=1.051+loft*.0014+fringe*(parted?.022:.12)+swell*.011+curl
    const x=mix(from[0],to[0],u)*thick
    const z=mix(from[2],to[2],u)*thick
    const shift=short?0:part*(6*t*t*t-10*fringe)
    const tone=style==='fade'&&!covered?blend(hair,f.skin,.56*limit(1-t*3)):hair
    return b.add('Head',tone,x-shift,1640+y+loft,z,(parted?.77:.92)+.11*t+.084*Math.sin(j*2+t*3)+curl)
  }))
  // Catmull-Rom across the silhouette. Carry strand coordinates along
  // scalp meridians, independent of the body and head orientation.
  if(b.close){
    const dense=bands.map((row,r)=>{
      const n=row.length,t=r/(bands.length-1)
      const ring=[]
      for(let k=0;k<n;k++){
        const i=row[k],next=row[(k+1)%n]
        const m=b.add('Head',hair,0,1640,0)
        b.points[m].copy(b.points[i]).add(b.points[next]).multiplyScalar(9/16)
          .addScaledVector(b.points[row[(k+n-1)%n]],-1/16).addScaledVector(b.points[row[(k+2)%n]],-1/16)
        for(let c=0;c<3;c++)b.color[3*m+c]=(b.color[3*i+c]+b.color[3*next+c])*.5
        for(const j of [i,m]){
          const angle=(k+(j===m?.5:0))*Math.PI*2/n
          b.finishData[4*j+1]=t
          b.finishData[4*j+2]=Math.sin(angle)-2
          b.finishData[4*j+3]=Math.cos(angle)
          ring.push(j)
        }
      }
      return ring
    })
    Form.prototype.loft.call(b,dense,2)
    if(!covered){
      // Taper a fine, irregular fringe back into the hairline. Thin
      // triangles share the opaque hair draw and require no alpha sorting.
      const root=dense[0],crown=dense[1]
      for(let k=0;k<root.length;k++){
        const next=(k+1)%root.length
        if(k>14&&k<root.length-14)continue
        for(let q=0;q<5;q++){
          const key=6000+41*k+q,t=(q+roll(b.seed,key)*.6)/5
          const length=.42+roll(b.seed,key+11)*(line===6?5.1:2.45)
          const a=b.points[root[k]],d=b.points[root[next]]
          const tip=b.add('Head',hair,0,1640,0,.83)
          b.points[tip].lerpVectors(a,d,t).addScaledVector(b.normals[root[k]],-.65)
          b.points[tip].y-=length
          b.points[tip].x+=part*length*.45
          b.normals[tip].copy(b.normals[root[k]])
          const edge=[]
          for(const side of sides){
            const i=b.add('Head',hair,0,1640,0,.89+roll(b.seed,key+18)*.27)
            b.points[i].lerpVectors(a,d,t+side*.058).lerp(b.points[crown[k]],.31)
            b.normals[i].copy(b.normals[root[k]])
            edge.push(i)
          }
          b.triangles.push(edge[0],tip,edge[1])
        }
      }
    }
  }else Form.prototype.loft.call(b,bands,2)
  if(sealed||style==='crop'||style==='fade')return
  locks(b,f,gear,tucked,covered)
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
  const n=b.count(14,10,6),size=b.person?.physique.neck??1
  const bands=rows.map(([y,w,d,t])=>Array.from({length:n},(_,k)=>{
    const a=2*Math.PI*k/n,x=w*Math.sin(a)*size,z=d*Math.cos(a)*size
    const shade=.94-.12*t-(b.close?.18*bell(y-1530,63)*limit(z/30):0)
    const i=b.add('Spine02',skin,x,y,z,shade)
    b.points[i].lerp(b.fit('Head',x,y,z-22),t)
    b.rig.splice(4*i,4,...b.bone('Spine','Head',t))
    return i
  }))
  Form.prototype.loft.call(b,bands,0)
}

export function face(b,f,covered){
  const gear=covered===true?{helmet:true}:covered||{}
  const mesh=skullMesh(b,f)
  if((!b.close&&!b.far)||f.loss)expression(b,f,mesh.surface)
  if(!b.far){
    for(const s of sides){
      const x=75*s*f.width
      if(b.close)ear(b,f,s)
      else b.ball('Head',f.skin,x,1628,4,9,23*f.ear,12,7)
    }
  }
  if(f.beard&&!f.loss&&!gear.mask&&!gear.respirator&&!b.far){
    const beard=b.points.length
    facialHair(b,f,mesh)
    if(b.close)for(let i=beard;i<b.points.length;i++){
      const a=b.points[i].x*.018
      b.finishData[4*i]=-3
      b.finishData[4*i+1]=limit((b.anchor.Head.y+58-b.points[i].y)/90)
      b.finishData[4*i+2]=Math.sin(a)-2
      b.finishData[4*i+3]=Math.cos(a)
    }
  }
  const start=b.points.length
  hairline(b,f,mesh,gear)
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
  function lock(col,rows,n=9){
    const bands=b.loft('Head',col,rows.map(([y,w,d,x,z])=>[1640+y,w,d,x,z]),n,.91)
    bands.forEach((band,k)=>{
      if(b.close)band.forEach((i,j)=>{
        const a=j*2*Math.PI/band.length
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
  if(!covered&&sidePart){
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
  }else if(!b.far&&(!tucked||f.female)){
    for(const side of sides){
      const l=f.female?54:22
      lock(c,[[-l,3,4,side*75,31],[-6,9,15,side*74,33],[24,12,21,side*72,41],
        [tucked?33:62,12,22,side*66,43]],7)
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

// Fit the beard to the actual jawline, including the shortened chin in
// later stages. A respirator, covering or costume moustache takes priority.
function facialHair(b,f,{path,points,surface}){
  const sections=b.close?[4,3,2,1,0]:[2,1,0]
  const width=path.findIndex(k=>k===8)
  const arc=[]
  for(let k=-width;k<=width;k++)arc.push((k+path.length)%path.length)
  const rows=sections.map((r,i)=>arc.map(k=>{
    const [x,y,z]=points[r][k],u=Math.abs(path[k])/8
    const along=i/(sections.length-1)
    const length=f.beardLength*along*(1-.25*f.loss)*(1-.58*u*u)
    // Scoop below the lip, climb the cheek and meet the sideburns.
    // Preserve space for the jaw to drop as the infection progresses.
    if(i===0){
      const a=Math.abs(x)
      const edge=(-74+u*u*47+3*bell(a,9))*f.length-f.open*bell(a,34)
      const tip=[x,1640+edge,surface(a,edge)+1.7]
      return b.add('Head',blend(f.hair,f.skin,.44),...tip,.89)
    }
    const depth=limit((i+u)*.55)
    return b.add('Head',f.hair,x*(1+depth*.091),1640+y-length+u*12-5*(1-depth)+u*u*along*6,
      z+depth*(7-3*u)+length*.34-2,.78+.21*u+.07*Math.cos(k*2))
  }))
  for(let i=1;i<rows.length;i++)b.join(rows[i-1],rows[i],true)
  for(const row of rows)for(const i of row)b.normals[i].set(b.points[i].x*.018,-.46,1).normalize()
  b.fan(rows.at(-1))
  if(b.close)for(const s of sides){
    const band=top=>[0,.25,.57,.85,1,1.17].map((t,j)=>{
      const x=t*f.mouth*s
      const y=(top?[-52,-49,-50,-53,-56,-62]:[-56,-56,-57,-59,-64,-68])[j]*f.length
      return b.add('Head',f.hair,x,1640+y,surface(x*s,y)+(top?2:3.9),top?.96:.82)
    })
    const upper=band(true),lower=band(false)
    b.join(upper,lower,true)
    for(const i of [...upper,...lower])b.normals[i].set(.18*s,-.2,1).normalize()
  }
}
