// Local x follows the ridge. On either pitch, z is measured out from
// the ridge in metres and y up from the wall plate. Only the information
// needed to recover the pitched surfaces travels with the room.
import {add,basis,clamp,dist,dot,hash,middle,normal,random,scale,sub} from './geo.js'

const fallback={thatch:0xa88457,stone:0x786e60,slate:0x595959,roof_tiles:0x945d44}
const excluded=new Set(['barn','church','chapel','cathedral','warehouse','shed','industrial','garage'])
const paint=(s,other)=>/^#[0-9a-f]{6}$/i.test(s)?parseInt(s.slice(1),16):other
export function shireRoofColour(f){
  return paint(f.tags['roof:colour'],fallback[f.tags['roof:material']]??fallback.stone)
}

function stacks(form,r){
  const {p,u,w,rise,cover}=form
  const along=normal(u),q=basis(p,u)
  const stone=cover==='stone'?r()<.79:cover!=='thatch'&&r()<.29
  const paint=stone?r.pick([0xb6a583,0xa5967c,0xc0ab89]):r.pick([0x935339,0xa25d40,0x8d4735,0x7d4939])
  const clay=r.pick([0x964a30,0xab633e,0x714337,0x4c3932])
  const first=r()<.5?1:-1
  const both=w>=4.91&&r()<(w>7?.76:.35)
  // At a gable end the pots usually sit across the ridge. A central
  // hearth may serve two rooms on the same side of a larger cottage.
  const centre=!both&&w>3.1&&r()<.24
  const out=[]
  for(const side of both?[-1,1]:[first]){
    const cross=!centre&&r()<.79
    const count=r()<.21?1:w>4.3&&r()<.37?3:2
    const width=.236+.306*count,depth=r(.516,.645)
    const margin=r(.22,.56)
    const x=centre?w*r(-.23,.23):side*(w-margin-(cross?depth:width)*.5)
    const crown=rise+r(cover==='thatch'?1.14:.81,1.59)
    const size=r(.295,.576)
    const pots=Array.from({length:count},(_,i)=>({
      height:size*r(.893,1.107),c:scale(clay,r(.9,1.08)),offset:.306*(i-(count-1)*.5)
    }))
    out.push({p:q(x,0),u:cross?along:u,x,cross,width,depth,stone,c:scale(paint,r(.92,1.04)),crown,pots})
  }
  return out
}

export function tileSlope({rise,d,row}){
  const edge=row==='side'?d:d+.157
  const lip=row==='side'?.151:.014
  return {edge,lip,slope:(rise-.103-lip)/edge}
}

// The valley of a pitched dormer is the intersection of the two roofs.
// The eave, both ends of that valley, and the casing must all fit before
// reaching the ridge cap or a stack on the other side of the roof.
function dormers(form,side,flues,r){
  const {w,d,rise}=form
  const {edge,lip,slope}=tileSlope(form)
  const out=[]
  if(rise<2.42||w<2.58||form.row==='side')return out
  const n=clamp(Math.floor(w*2/r(3.35,4.78)),1,3),step=2*w/n
  // Raised front gables continue the limestone face through a break
  // in the eaves. Others are timber or stone dormers set back above
  // an uninterrupted first course of tiles.
  const flush=side===form.face&&r()<(form.cover==='stone'?.58:.232)
  const timber=!flush&&form.cover!=='stone'&&r()<.61
  const half=Math.min(step*.28,flush?r(.961,1.279):r(.749,1.055))
  const z=flush?d:d-r(.265,.586),y=lip+(edge-z)*slope
  const height=Math.min(flush?r(1.228,1.532):r(.982,1.321),rise*.31+.28)
  const peak=Math.min((flush?r(.869,1.14):r(.573,.921))*half,rise-y-height-.312)
  if(peak<.345)return out
  const join=z-(height+peak)/slope
  for(let i=0;i<n;i++){
    const x=(i+.5-n/2)*step
    if(flues.some(s=>Math.abs(s.x-x)<half+.32+(s.cross?s.depth:s.width)*.5&&
      join<(s.cross?s.width:s.depth)*.5+.21))continue
    out.push({x,side,z,half,y,height,peak,timber,flush,join,foot:z-height/slope})
  }
  if(flush&&out.length)form.eaveCuts=out.flatMap(({x})=>[x-half,x+half])
  return out
}

function lights(form,flues,r){
  const {w,rise,cover,row,face}=form
  if(cover==='thatch'){
    // One continuous brow springs from the eaves, so there is no
    // flat-roofed box or exposed cheek between the window and straw.
    if(w>=2.54&&rise>=2.61&&row!=='side'&&r()<.89){
      const count=clamp(Math.floor(2*w/r(3.73,5.1)),1,3)
      const half=Math.min(.413*w/count,r(.604,.823))
      const lift=Math.min(rise*.484,r(1.293,1.481))
      form.brows={count,half,lift,both:r()<.27,pointed:r()<.45}
    }
    return []
  }
  if(r()>.72)return []
  const result=dormers(form,face,flues,r)
  if(w>4.2&&r()<.31)result.push(...dormers(form,-face,flues,r))
  return result
}

export function shireRoof(f,plan){
  const t=f.tags,cover=t['roof:material']
  const {ps,span,depth,rise,u}=plan
  if(t['elsewhere:village']!=='english'||t['roof:shape']!=='gabled'||!Object.hasOwn(fallback,cover)||
    excluded.has(t.building)||f.split||f.wing||f.holes?.length||plan.parts||plan.main||plan.shell||
    ps.length!==4||!(span>=3.92&&depth>=3.32&&rise>=1.55))return
  // Avoid covering the setback of a skew room with a rectangular deck.
  const [a,b,c,e]=ps
  if(Math.abs(dot(u,sub(e,a)))>.002||dist(c,add(e,u,span))>.002)return
  const p=middle(a,c),front=dot(sub(middle(f.p[0],f.p[1]),p),normal(u))
  const end=Math.abs(dot(sub(f.p[1],f.p[0]),u))<.01
  const seed=hash(f.id+'/cottage roof'),r=random(seed)
  const row=t.house==='terraced'?(end?'side':'end'):undefined
  const face=end?(r()<.5?-1:1):Math.sign(front)
  const form={shape:'shire',cover,p,u,w:span*.5,d:depth*.5,rise,row,face}
  // A single byte carries the set of the reed and the shape of its
  // shoulder through the worker, the horizon and the walking surface.
  if(cover==='thatch')form.reed=seed>>>24
  const flues=stacks(form,r),openings=lights(form,flues,r)
  const colour=shireRoofColour(f)
  const wall=paint(t['building:colour'],0xc3ae8c)
  const frame=r.pick([0xe9dfc8,0xc7bf9f,0x525746,0x5b5343,0xb2b6a1])
  const coped=cover==='stone'||cover==='slate'&&r()<.34
  const gableLight=depth>=4.03&&rise>=2.03&&row!=='end'&&(end||r()<.67)
  return {form,colour,wall,flues,openings,frame,coped,gableLight,seed}
}

export const pitches=[-1,1]
export const hasBrow=(f,side)=>f.brows&&(f.face===side||f.brows.both)
export const browX=(f,i)=>f.w*((2*i+1)/f.brows.count-1)

// The gables carry the ridge. Between them a very shallow asymmetric
// bow follows the old timber frame, with a little more give in long bays.
export function reedSet(f,x){
  const t=x/f.w,k=f.reed||0
  const drop=Math.min(.118,f.w*.024)*(.42+.081*(k&7))
  return -drop*(1-t*t)*(.773+.227*Math.cos(Math.PI*(2*t+(k>>3&3)*.5)))
}

// Use the straight line between the mesh vertices for attachments,
// including the fine cut under the block ridge and the chimney aprons.
export function ridgeSet(xs,x){
  for(let j=1;j<xs.length;j++){
    const [a,,h]=xs[j-1],[b,,k]=xs[j]
    if(x<=b)return h+(k-h)*(x-a)/(b-a)
  }
  return 0
}

// Both slopes use the same points along a slightly settled ridge. A
// window alters the eave only on its own pitch. Keep the ends exactly
// on the gables so neighbouring roofs have no overlapping extension.
export function sections(f){
  const {w,d,rise:h,cover,row,brows}=f
  if(cover!=='thatch'){
    const {edge,lip,slope}=tileSlope(f)
    const z=row==='side'?[d]:[edge,d]
    z.push(d*.64,d*.29,.186)
    const bands=z.map(a=>[a,lip+(edge-a)*slope,0])
    bands.push([.137,h-.129,0],[.078,h-.034,0],[0,h,0])
    const xs=[-w,...(f.eaveCuts||[]),w].map(x=>[x,0,0])
    return {xs,bands}
  }
  const xs=[]
  const put=(x,lift=0)=>xs.push([x,lift,reedSet(f,x)])
  put(-w)
  if(brows){
    const {count,half,lift,pointed}=brows
    for(let i=0;i<count;i++){
      const x=browX(f,i)
      put(x-2.09*half)
      put(x-1.773*half,.078*lift)
      put(x-1.47*half,.294*lift)
      put(x-.94*half,(pointed?.767:.818)*lift)
      put(x-.55*half,(pointed?.866:.958)*lift)
      put(x,lift)
      put(x+.55*half,(pointed?.866:.958)*lift)
      put(x+.94*half,(pointed?.767:.818)*lift)
      put(x+1.47*half,.294*lift)
      put(x+1.773*half,.078*lift)
      put(x+2.09*half)
    }
  }else for(const t of [-.73,-.37,0,.37,.73])put(w*t)
  put(w)
  // z, section height and fraction of the lift above the dormer.
  // The last three courses meet under a bound roll of new straw.
  const bell=.017*((f.reed>>5)-3)
  const bands=[[d,.283,1],[d*.76,h*.241+.207+bell,.706],[d*.47,h*.527+.149,.264],
    [.53,h-.534,0],[.138,h-.061,0],[.068,h-.014,0],[0,h,0]]
  if(row!=='side')bands.unshift([d+.223,.068,1])
  return {xs,bands}
}

// One winding for the street, the panorama and the physics triangles.
// A returned index may be shared with another vertex by the panorama.
export function joinRows(a,b,side,indices,cutEave=false){
  for(let i=1;i<a.length;i++){
    if(cutEave&&i%2===0)continue
    if(side>0)indices.push(a[i-1],a[i],b[i],b[i],b[i-1],a[i-1])
    else indices.push(a[i],a[i-1],b[i-1],b[i-1],b[i],a[i])
  }
}
