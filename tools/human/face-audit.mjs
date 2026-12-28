import {readFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {gunzipSync} from 'node:zlib'
import {Texture} from 'three'
import {generateAppearance} from '../../Elsewhere/characters/appearance.js'
import {createLibrary,HumanAvatar} from '../../src/human/avatar.js'
import {emotions,visemes} from '../../src/human/face.js'
import {motionReference} from './benchmark.mjs'

// Orthographic depth at half-millimetre intervals. Rasterise the fitted
// meshes in the same bind space as the animated body. Do not count hair,
// makeup or texture alpha as reliable occlusion by the actual lids or lips.
const width=288,height=368,samples=2000
function project(geometry,category,depth,mask,base){
  const p=geometry.attributes.position.array,t=geometry.index.array
  const end=Math.min(t.length,geometry.drawRange.count)
  for(let j=0;j<end;j+=3){
    const a=3*t[j],b=3*t[j+1],c=3*t[j+2]
    const ay=(p[a+1]-base)*samples
    if(ay< -80||ay>height+80)continue
    const ax=p[a]*samples+width*.5,bx=p[b]*samples+width*.5,cx=p[c]*samples+width*.5
    const by=(p[b+1]-base)*samples,cy=(p[c+1]-base)*samples
    const dx=bx-ax,dy=by-ay,ex=cx-ax,ey=cy-ay,det=dx*ey-ex*dy
    if(Math.abs(det)<1e-8||(!category&&det<0))continue
    const x0=Math.max(0,Math.ceil(Math.min(ax,bx,cx))),x1=Math.min(width-1,Math.floor(Math.max(ax,bx,cx)))
    const y0=Math.max(0,Math.ceil(Math.min(ay,by,cy))),y1=Math.min(height-1,Math.floor(Math.max(ay,by,cy)))
    const kind=category?category(t[j]):0
    for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
      const u=((x-ax)*ey-(y-ay)*ex)/det,v=((y-ay)*dx-(x-ax)*dy)/det,w=1-u-v
      if(u<0||v<0||w<0)continue
      const k=y*width+x,z=w*p[a+2]+u*p[b+2]+v*p[c+2]
      if(z>depth[k]){
        depth[k]=z
        mask[k]=kind
      }
    }
  }
}

export function measureFace(avatar,input={},time=0){
  avatar.update(time,{neutral:true,blink:0,...input})
  const p=avatar.surface.points,items=avatar.outfit.pack.items
  const depth=new Float32Array(width*height),mask=new Uint8Array(width*height)
  const base=p[3*474+1]-.068
  const mesh=name=>avatar.outfit.group.getObjectByName('HM08 '+name)
  project(avatar.body.geometry,null,depth,mask,base)
  project(mesh('eyes').geometry,i=>1+items.eyes.zone[i],depth,mask,base)
  const mouth=mesh('mouth')
  if(mouth?.visible)project(mouth.geometry,i=>i>=items.teeth.vertices?5:3+items.teeth.zone[i],depth,mask,base)
  const counts=new Uint32Array(6)
  for(const n of mask)counts[n]++
  // Midline upper and lower lip margins, including the lips' inner fold.
  const opening=Math.min(p[3*474+1],p[3*520+1])-Math.max(p[3*493+1],p[3*523+1],p[3*540+1])
  return {opening:+(1000*opening).toFixed(2),left:counts[1]/4,right:counts[2]/4,
    upper:counts[3]/4,lower:counts[4]/4,tongue:counts[5]/4}
}

// Pair opposite eyes on one adult face. Include signed endpoints of
// scale and all three local height controls, plus independent live fits.
export function closureAudit(avatar){
  const cases=[]
  for(let i=0;i<43;i++){
    const person=generateAppearance(Math.imul(i+1,2654435761)>>>0)
    function opposed(id,value){
      person.morphs['l-eye-'+id]=value
      person.morphs['r-eye-'+id]=-value
    }
    if(i<8){
      opposed('scale-decr-incr',i%2?1:-1)
      opposed('corner2-down-up',i%4<2?1:-1)
    }else if(i<34){
      const ids=['height1','height2','height3','scale']
      for(let j=0;j<4;j++)opposed(ids[j]+'-decr-incr',i>23?+(i%4===j):i&(1<<j)?1:-1)
    }
    avatar.fit(person)
    const open=measureFace(avatar),shut=measureFace(avatar,{blink:1})
    cases.push({seed:person.seed,open:open.left+open.right,residual:shut.left+shut.right})
  }
  return cases
}

export async function faceAudit(stress=false){
  const read=id=>gunzipSync(readFileSync(new URL('../../assets/human/'+id+'.bin',import.meta.url)))
  const pack=await createLibrary(read,async()=>new Texture())
  const {skeleton}=await motionReference()
  const avatar=new HumanAvatar(pack,skeleton)
  try{
    avatar.fit(generateAppearance(2230721493))
    const poses={rest:measureFace(avatar),wink:measureFace(avatar,{tracking:{eyeBlinkLeft:1}}),
      blink:measureFace(avatar,{blink:1})}
    for(const mood in emotions)poses[mood]=measureFace(avatar,{mood})
    for(const viseme in visemes)poses[viseme]=measureFace(avatar,{viseme})
    return {poses,closures:stress?closureAudit(avatar):null}
  }finally{
    avatar.dispose()
    pack.dispose()
  }
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  const {poses,closures}=await faceAudit(process.argv.includes('--stress'))
  console.table(poses)
  if(closures)console.log('Blinks',closures.length,'maximum residual mm²',Math.max(...closures.map(a=>a.residual)))
}
