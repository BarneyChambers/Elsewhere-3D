import {clamp} from '../geo.js'
import {materials} from './catalogue.js'

// Use exactly the same material response on a new garment and a wet one.
export function surface(out,item,blood){
  const c=item.condition,mat=materials[item.material]
  out.gloss=clamp((1-(mat?.roughness??.85))*.61+(mat?.metalness||0)*.55+(c.wet||0)*.4)
  out.shade=(1-.22*(c.wet||0)-.18*(c.oil||0)-.24*(c.scorched||0)-.46*(c.burned||0)-.15*(c.dirty||0))*
    (.97+.03*(item.quality??1))
  out.fade=clamp((c.faded||0)*.33+(c.dusty||0)*.22+(c.worn||0)*.12+(c.deteriorated||0)*.19)
  out.stain=blood?c.blood||0:0
  out.dirt=Math.max(c.muddy||0,(c.dirty||0)*.58,c.rusted||0)
}
// Float32 first, normalised bytes only at upload. These are also used by
// the initial mesh builder. Repeated soaking and drying is lossless.
export function paintDye(rgb,i,c,k,f){
  rgb[i]=Math.min(1,(c>>16&255)*k/255)+f*.7
  rgb[i+1]=Math.min(1,(c>>8&255)*k/255)+f*.61
  rgb[i+2]=Math.min(1,(c&255)*k/255)+f*.51
}
export function packDye(dst,rgb,first,end){
  for(let i=4*first,k=3*first;i<4*end;i+=4,k+=3){
    dst[i]=Math.min(255,rgb[k]*255+.5)
    dst[i+1]=Math.min(255,rgb[k+1]*255+.5)
    dst[i+2]=Math.min(255,rgb[k+2]*255+.5)
    dst[i+3]=255
  }
}
export function dimThread(rgb,i,f){
  for(let k=3*i;k<3*i+3;k++)rgb[k]*=f
}
const weather=key=>key==='wet'||key==='dirty'||key==='worn'
function compatible(a,b){
  for(const k in a)if(k!=='condition'&&a[k]!==b[k])return false
  for(const k in a.condition)if(!weather(k)&&a.condition[k]!==(b.condition[k]??0))return false
  return true
}

// Only the local player keeps a recipe. A sleeve and its torso can occupy
// disjoint spans of the draw. Keep metal fasteners independent of cloth
// sheen, even when the dry material happens to have the very same gloss.
const fixedGloss=1<<24
export class Refinish{
  constructor(items){
    this.items=items
    this.parts=items.map(()=>[])
  }
  start(item,first){
    this.close(first)
    const part=this.parts[this.items.indexOf(item)]
    if(!part)return null
    const run=this.current={first,color:[],light:[],edits:[]}
    part.push(run)
    return run
  }
  close(end){
    const run=this.current
    if(!run)return
    run.end=end
    run.color=new Uint32Array(run.color)
    run.light=new Float64Array(run.light)
    this.current=null
  }
  metal(i){
    if(this.current)this.current.color[i-this.current.first]|=fixedGloss
  }
  seal(b){
    this.close(b.points.length)
    this.rgb=b.color
    this.items=null
  }
  apply(geometry,old,state){
    if(old.seed!==state.seed||old.stage!==state.stage||old.preset!==state.preset||old.items.length!==state.items.length)return false
    const changes=[]
    for(let i=0;i<state.items.length;i++){
      const a=old.items[i],b=state.items[i]
      if(a===b)continue
      if(!compatible(a,b)||!compatible(b,a))return false
      const x=a.condition,y=b.condition
      if(x.dirty===y.dirty&&x.wet===y.wet&&x.worn===y.worn)continue
      if(this.parts[i].some(run=>run.end>run.first))changes.push(i)
    }
    if(!changes.length)return true
    const {dye,finish}=geometry.attributes,material={}
    for(const i of changes){
      surface(material,state.items[i],false)
      const {shade,fade,gloss,dirt}=material
      for(const {first,end,color,light,edits} of this.parts[i]){
        for(let p=first;p<end;p++){
          const k=p-first,c=color[k]
          if(k<color.length)paintDye(this.rgb,p*3,c,shade*light[k]*(1-fade),fade)
          if(!(c&fixedGloss))finish.array[p*4+1]=gloss
          finish.array[p*4+3]=dirt
        }
        // Loose weft samples the freshly painted cloth. Apply decoration
        // in cutting order, before the single rounding to byte colours.
        for(const {fn,args} of edits)fn(this.rgb,...args)
        packDye(dye.array,this.rgb,first,end)
      }
    }
    dye.needsUpdate=finish.needsUpdate=true
    return true
  }
}
