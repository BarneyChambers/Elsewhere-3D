import {BufferAttribute,DataTexture,FloatType,RGBAFormat} from 'three'
import {armouredKits,designs,fieldKits,streetFlags} from './infected-designs.js'
import {basics,basicLook,basicPalette} from './wardrobe/population.js'
import {clothingKey,everyday,fallbackOccupation,militaryPreset} from './wardrobe/distributions.js'
import {heads} from './infected-head.js'
import {fittings} from './infected-body.js'
import {fitKit,kitColumns,kitMesh} from './infected-kit.js'
import {head,trunk} from './injury.js'
import {scale} from './geo.js'

// The integer part of crossPose.w always selects a palette. A blank row
// keeps actors from older saves in their original clothes.
const uniforms=[...designs,...fieldKits,...Object.values(armouredKits)]
const firstRow=Object.fromEntries(uniforms.map(({id},i)=>[id,i*4+1]))
export const costumeRow=(id,model)=>Object.hasOwn(firstRow,id)?firstRow[id]+model:0
// Split everyday silhouettes from the shared dye rows. A cap, a folded
// knit and a broad brim cost three rows per skeleton, not per dye or bag.
// These are the last 12 rows of the same <2 MiB atlas at every distance.
const streetStart=1+uniforms.length*4
const streetGeometry=streetStart+basics.length*2
const grey=0x808080,ivory=0xded7bf
const streetFits=[
  {id:'streetCap',head:'cap',hat:0,carry:'daypack',draw(crown,brim,box){
    crown(0,93,-4,198,126,248,grey)
    brim(0,30,123,172,14,132,grey,.98)
    box(0,71,115,59,29,6,ivory,.13)
    box(0,71,120,19,18,4,0x463d38,.723)
  }},
  {id:'streetKnit',head:'knit',hat:1,carry:'-',draw(crown,brim,box){
    crown(0,91,-7,204,146,258,grey)
    brim(0,42,-6,211,50,264,grey,.973)
    box(0,185,-9,58,58,54,ivory,-.11)
    box(0,185,-9,58,58,52,0xd5cfb6,.67)
  }},
  {id:'streetBrim',head:'cap',hat:0,carry:'-',draw(crown,brim){
    crown(0,91,-7,198,126,248,grey)
    brim(0,31,-3,329,13,360,grey,.976)
  }}
]
export const costumeRows=streetGeometry+streetFits.length*4
export function crowdRow({id,outfit,attire},model,seed,key){
  const preset=attire&1023
  if(everyday(preset)){
    key??=clothingKey(seed,id)
    const row=streetStart+basicPalette(key)*2
    // A bare preset has no regional supplier or individual fittings.
    if(attire===preset)return row+Number(preset===2||preset===7||preset===13)
    const look=basicLook(key,attire),hat=look.hat
    const style=!hat?0:hat==='snapback'||hat==='baseballCap'?1:hat==='beanie'||hat==='pomHat'?2:3
    // At row indices below 1024 the next 14 bits are exact in a float32.
    // Use the last three for the neutral shoe dye's brightness. Body and
    // shadow share the same profile, attachment slots, rig and hem length.
    const bits=style|(look.shoulder?4:0)|(look.pack?8:0)|(style||look.pack||look.shoulder?model<<4:0)|
      (look.coat?64:0)|(look.shorts?128:0)|(look.gloves?256:0)|
      (look.layered&&(!look.coat||look.coat==='parka')?512:0)|
      (hat==='snapback'||hat==='pomHat'?1024:0)|((look.shoes>>>21)<<11)
    return row+Number(look.layered)+bits/16384
  }
  if(militaryPreset(preset)){
    if(armouredKits[preset])return costumeRow(armouredKits[preset].id,model)
    const kit=preset===42?1:preset===43?2:[45,46,52,53,55,57].includes(preset)?3:0
    return costumeRow(fieldKits[kit].id,model)
  }
  return costumeRow(fallbackOccupation(outfit,attire),model)
}

// The small cross-body bag fits the first chest slot on the cap row.
// It rides at the hip independently of headwear and a full-sized pack.
function streetBag(data,i,{sx,sz,z0,waist,rise}){
  const casePart=(wide,low,high,depth,thickness,dark,light)=>{
    for(const top of [false,true])for(const [a,b] of rings[4]){
      const u=a*wide*(top?1:.886),v=depth+b*thickness
      data[i++]=sx*(94+.855*u+.519*v)*.001
      data[i++]=(waist+(top?high:low)*rise/442-.057*u)*.001
      data[i++]=(z0+sz*(164-.519*u+.855*v))*.001
      data[i++]=top?light:dark
    }
  }
  casePart(75,-164,17,0,38,0x515151,grey)
  // Only the close rig has the other two chest slots.
  casePart(74,-48,17,38,6,0x646464,0xa0a0a0)
  casePart(13,-76,-27,44,6,0x454545,0xb0b0b0)
}

// The bind frame is shared by the shirt pattern and the signs of each
// trade. Keep fitted objects on the chest through the same nape blend.
function chestPanel(data,i,fit,design,x,t,z,w,h,depth,color,angle){
  const {sx,sz,z0,waist,rise}=fit
  const c=Math.cos(angle),s=Math.sin(angle),bib=design.palette[3]&2
  const bust=fit.female
  for(const end of [-.5,.5])for(const [u,v] of rings[4]){
    const px=x+w*u*c*.5-h*end*s
    const y=t+(h*end*c+w*u*s*.5)/rise
    const upper=Math.max(0,(y-.63)/.22)
    const across=Math.min(.98,Math.abs(px)/(y>.644?198:173))
    const curve=(1-across**2.29)**.448
    const front=sz*(128+11*Math.sin(y*3.437)+
      (bust?15*Math.max(0,1-6*Math.abs(y-.667)):0))*curve
    data[i++]=sx*px*.001
    data[i++]=(waist+y*rise+Math.max(0,y-.58)*166)*.001
    data[i++]=(z0+front+z+(bib?11:1)-upper*8+v*depth*.5)*.001
    data[i++]=-color
  }
}

// The rigid insert follows the upper spine, so a rolled coat cannot
// hide it as it would a shirt pin. The three smaller inserts are only
// sampled at close range. The main plate survives both simpler meshes.
function armourPanel(data,index,fit,design){
  const {sx,sz,z0,waist,rise}=fit,[width,depth,lo,hi]=design.plate
  const [cloth,,trim]=design.palette
  function point(x,level,z,color){
    data[index++]=sx*x*.001
    data[index++]=(waist+level*rise+Math.max(0,level-.58)*166)*.001
    data[index++]=(z0+z*sz)*.001
    data[index++]=color
  }
  function plate(cx,bottom,top,w,front,back,taper,color){
    for(const level of [bottom,top])for(const [a,b] of rings[4]){
      const x=cx+a*w*.5*(level===bottom?taper:1)
      point(x,level,b>0?front:back,level===bottom?scale(color,.71):color)
    }
  }
  // Sloped sides wrap around the ribs. Pull the front shoulders
  // inward to leave the neck free as the head turns.
  for(const high of [false,true])for(const [x,z] of rings[4]){
    const side=x*width*.5
    if(z>0)point(side*(high?.627:.766),high?hi-.013:lo,high?depth:depth-17,scale(cloth,high?.94:.657))
    else point(side*(high?1:.871),high?hi-.084:lo+.116,high?-31:6,scale(cloth,high?.667:.466))
  }
  if(design.head==='support'){
    for(const x of [0,-105,105])plate(x,.102,.447,92,depth+49,depth-29,.93,cloth)
  }else if(design.head==='blast'){
    plate(0,.477,.905,218,depth+23,depth-13,1.4,trim)
    for(const side of [-1,1])plate(side*123,.06,.383,79,depth+22,depth-35,.94,cloth)
  }else{
    plate(0,.481,.674,123,depth+19,depth-12,.49,0x3f99a5)
    for(const side of [-1,1])plate(side*194,.582,.883,92,depth-52,-91,1.53,trim)
  }
}

// Head, upper spine and pelvis have independent pivots. A tall back case
// follows the spine instead of tipping forward with the pelvis on a crawl.
const pieces=[
  ['Head',8,1,1,1],['Head',8,1,1,1],['Head',4,4,2,1],
  ['Spine',4,4,1,1],['Hips']
]
let width=1
const starts=pieces.map(([joint,n,count])=>{
  const offset=width
  width+=joint==='Hips'?kitColumns:2*n*count
  return offset
})
// Unfilled rims on the same skinned head. Four sides per eye nearby,
// just the upper brow at distance. Keep material metadata at the end.
const optics=width
width+=16
width+=2 // torso proportions, joint numbers, hat and shirt finish
const spectacles=[[12,10,108],[62,8,88],[59,-13,92],[15,-12,104]]
const lenses=new Set(['shades','goggles','visor','cycle','hoodmask','shield','fireman'])
function eyeRims(data,index,fit){
  const [cx,y,z,w,h,d]=fit
  for(const s of [-1,1])for(const inset of [0,1])for(const [x,v,t] of spectacles){
    data[index++]=(cx+s*(x+Math.sign(34-x)*2.46*inset)*w)*.001
    data[index++]=(y+(v-Math.sign(v)*2.26*inset)*h)*.001
    data[index++]=(z+(t+.4*inset)*d)*.001
    data[index++]=inset?0x65594e:0x2e2925
  }
}
const corners=n=>Array.from({length:n},(_,i)=>{
  const angle=(i+.5)*2*Math.PI/n,d=1/Math.cos(Math.PI/n)
  return [Math.cos(angle)*d,Math.sin(angle)*d]
})
const rings={4:corners(4),8:corners(8)}

// Three rings make the sides turn naturally into the top. The last ring
// uses the first head detail slot, leaving the brim and the row stride
// unchanged. At distance only opposite quarters of the end rings remain.
const crown=[0,.631,1].flatMap(t=>rings[8].map(([x,z])=>[x,z,t]))
const crownSlot=j=>j>=16?j+16:j
function shapeCrown(data,index,design,eye,z0,x,y,z,w,h,d,color,shape){
  const soft=['knit','scrub','beret','wrap','net','puff','hood','lamp','hoodmask','flat'].includes(design.head)
  const peaked=['police','peaked','master','captain'].includes(design.head)
  const domed=soft||design.hat===2||['shade','visor','cycle','cap','weld'].includes(design.head)
  const turn=soft?.445:domed?.46:(shape||1)*.891
  const side=design.id.charCodeAt(design.id.length-1)%2?1:-1
  const dark=scale(color,soft?.646:.764),rim=scale(color,1.042)
  for(let j=0;j<crown.length;j++){
    const [u,v,t]=crown[j]
    const r=t===1?turn:t===0?1:peaked?1.095:domed?.885:1.006
    const press=soft?(side*u*5.4+v*4-2.1)*t:peaked?v*9*t:0
    let i=index+4*crownSlot(j)
    data[i++]=(x+u*w*r*.5+(soft?side*6.5*t:0))*.001
    data[i++]=(eye+y+(t-.5)*h+press+(2.4*v-2*u)*(1-t))*.001
    data[i++]=(z0+z+v*d*r*.5+t*(peaked?9:-3))*.001
    data[i]=t===0?dark:t===1?rim:color
  }
}

function joinCrown(indices,base,normals,weights,bone,spine,column,lod){
  const n=lod===2?4:8
  const top=base+(lod===2?1:2)*n
  for(let k=base;k<top;k+=n)for(let j=0;j<n;j++){
    const a=k+j,b=k+(j+1)%n
    indices.push(a,a+n,b,b,a+n,b+n)
  }
  // The lower opening fits over the skull. Keep the simplified
  // distant cap closed, since its four corners span a wider chord.
  for(let j=1;j<n-1;j++){
    if(lod)indices.push(base,base+j,base+j+1)
    indices.push(top,top+j+1,top+j)
  }
  for(let j=0;j<crown.length;j+=8/n){
    const [x,z,t]=crown[j]
    if(lod===2&&t>0&&t<1)continue
    const y=t===0?-.256:t===1?2.32:.593,r=1/Math.hypot(x,y,z)
    normals.push(x*r,y*r,z*r)
    weights.push(bone,spine,-(column+crownSlot(j)),head)
  }
  return top-base+n
}

// RGB24 fits exactly in a float. One vertex fetch per accessory vertex
// supplies its complete bind position, pigment and optional spine override.
export function costumeTexture(rigs){
  const data=new Float32Array(width*4*costumeRows)
  for(const [i,[shirt,pants,outer]] of basics.entries()){
    data.set([shirt,pants,outer,streetFlags],(streetStart+2*i)*width*4)
    data.set([outer,pants,shirt,0],(streetStart+2*i+1)*width*4)
  }
  for(const design of [...uniforms,...streetFits]){
    const street=streetFits.indexOf(design)
    for(let model=0;model<heads.length;model++){
      const fit=fittings[model]
      const bones=rigs?.[model].mesh.skeleton.bones
      const [cx,eye,z0,wx,hy,dzFace]=heads[model]
      const base=(street<0?costumeRow(design.id,model):streetGeometry+4*street+model)*width
      if(street<0)data.set(design.palette,base*4)
      else if(street===0)streetBag(data,4*(base+starts[3]),fit)
      const key=design.head,framed=lenses.has(key)
      if(framed||key==='specs')eyeRims(data,4*(base+optics),heads[model])
      data.set([eye*.001,z0*.001,design.hat,design.motif??0],(base+width-2)*4)
      data.set([fit.waist*.001,fit.rise*.001,bones?.findIndex(b=>b.name==='Spine02')??9,
        bones?.findIndex(b=>b.name==='neck')??16],(base+width-1)*4)
      fitKit(data,4*(base+starts[4]),design,fit,rings[8])
      if(design.plate)armourPanel(data,4*(base+starts[3]),fit,design)
      design.draw(...pieces.map(([joint,n,limit],part)=>{
        let count=part===2?1:0
        return (x,y,z,w,h,d,color,shape=0)=>{
          if(count>=limit)throw Error('Costume exceeds mesh budget '+design.id)
          let index=(base+starts[part]+2*n*count++)*4
          if(part===0){
            shapeCrown(data,index,design,eye,z0,x*wx+cx,y*hy,z*dzFace,w*wx,h*hy,d*dzFace,color,shape)
            return
          }
          if(part===3){
            chestPanel(data,index,fit,design,x,y,z,w,h,d,color,shape)
            return
          }
          const round=n===8,angle=round?0:shape,c=Math.cos(angle),s=Math.sin(angle)
          for(let end=0;end<2;end++){
            const r=round&&end?shape||1:1
            for(const [a,b] of rings[n]){
              const u=a*w*r*.5,v=h*(end-.5)
              let px=x+u*c-v*s,py=y+u*s+v*c,pz=z+b*d*r*.5
              if(round){
                if(key==='phones'||key==='muffs'){
                  // A vertical band follows the crown down to each cup.
                  py=y+b*d*.5;pz=z+v
                }else if(key==='hood'||key==='hoodmask'||key==='lamp'){
                  if(!end){px*=.862;py+=15*b+9*Math.abs(a)}
                }
              }else if(design.plate&&count===2){
                // Face shields narrow at the jaw and sit into the shell.
                if(!end)px*=.823
                if(b<0)pz-=49
                else if(end)pz-=7
              }else if(key==='support'&&!end){
                px*=.857
              }else if(key==='specs'&&x!==0){
                px-=Math.sign(x)*(pz-43)*.24
              }else if(framed&&x!==0){
                pz-=(Math.abs(px)-36)*.373
                if(!end)px-=Math.sign(u)*2
              }else if(key==='mask'){
                const side=Math.max(0,(Math.abs(px)-18)/40)
                py-=Math.sign(v)*side*14
                pz-=side*57+11*(1-end)
              }else if(key==='rain'&&z<0){
                pz+=.0059*px*px
                if(!end)py+=.114*Math.abs(px)
              }
              data[index++]=(cx+px*wx)*.001
              const sag=round?Math.min(8,w*.035)*(-.54*b+.26*a*a)-2.3*a:0
              data[index++]=(eye+py*hy+sag)*.001
              data[index++]=(z0+pz*dzFace)*.001
              data[index++]=round&&!end?scale(color,.69):color
            }
          }
        }
      }))
    }
  }
  const texture=new DataTexture(data,width,costumeRows,RGBAFormat,FloatType)
  texture.needsUpdate=true
  return texture
}

// Reserve indexed prism vertices inside each existing body mesh. Negative
// weights mark the shared costume columns. Never join two injury regions.
export function fitCostumes(geo,bones,lod){
  const before=geo.attributes.position.count
  let count=before
  const indices=Array.from(geo.index.array)
  const normals=[],weights=[]
  const spine=bones.findIndex(b=>b.name==='Spine01')
  const chest=bones.findIndex(b=>b.name==='Spine02')
  for(let part=0;part<pieces.length;part++){
    const [joint,n,...budget]=pieces[part]
    const bone=joint==='Spine'&&chest>=0?chest:bones.findIndex(b=>b.name===joint)
    if(part===0){count+=joinCrown(indices,count,normals,weights,bone,spine,starts[0],lod);continue}
    if(part===4){
      count+=kitMesh(indices,normals,weights,count,bone,spine,trunk,starts[part],lod,rings[8])
      continue
    }
    const step=lod===2&&n===8?2:1,sides=n/step
    const first=part===2?1:0,end=first&&lod!==0?budget[lod]+1:budget[lod]
    for(let item=first;item<end;item++){
      for(let j=0;j<sides;j++){
        const a=count+j,b=count+(j+1)%sides
        indices.push(a,a+sides,b,b,a+sides,b+sides)
        if(j>0&&j<sides-1)indices.push(count,a,b,count+sides,b+sides,a+sides)
      }
      for(let k=0;k<2;k++)for(let j=0;j<n;j+=step){
        const [x,z]=rings[n][j],y=k?.73:-.73,r=1/Math.hypot(x,y,z)
        normals.push(x*r,y*r,z*r)
        weights.push(bone,spine,-(starts[part]+n*(2*item+k)+j),joint==='Head'?head:trunk)
      }
      count+=sides*2
    }
  }
  if(lod!==2){
    const bone=bones.findIndex(b=>b.name==='Head')
    const n=lod===0?4:2
    for(const side of [0,1]){
      for(let k=0;k<(lod===0?4:1);k++){
        const a=count+k,b=count+(k+1)%n
        indices.push(a,a+n,b,b,a+n,b+n)
      }
      for(const offset of [0,4])for(let k=0;k<n;k++){
        const x=side?.263:-.263
        normals.push(x,0,Math.sqrt(1-x*x))
        weights.push(bone,spine,-(optics+side*8+offset+k),head)
      }
      count+=n*2
    }
  }
  for(const name of ['position','normal','rigJoints','uv','dyed']){
    const attr=geo.attributes[name]
    if(!attr)continue
    const next=new Float32Array(count*attr.itemSize)
    if(attr.isInterleavedBufferAttribute){
      const {array,stride}=attr.data
      for(let i=0,a=attr.offset,b=0;i<before;i++,a+=stride){
        for(let j=0;j<attr.itemSize;j++)next[b++]=array[a+j]
      }
    }else next.set(attr.array)
    if(name==='normal')next.set(normals,before*3)
    if(name==='rigJoints')next.set(weights,before*4)
    if(name==='uv'&&lod===2){
      // The four samples of an octagon leave a diagonal chord through
      // the forehead. Square the far street crown over the temples. The
      // rigid parts otherwise leave their UVs unused in both passes.
      for(let i=0;i<8;i++){
        const [x,z]=rings[8][2*(i%4)],low=i<4
        const source=low?1:.45,target=low?.935:.658
        next[(before+i)*2]=.1*(Math.sign(x)*target-x*source)
        next[(before+i)*2+1]=.125*(Math.sign(z)*target-z*source)
      }
    }
    geo.setAttribute(name,new BufferAttribute(next,attr.itemSize))
  }
  geo.setIndex(indices)
}
