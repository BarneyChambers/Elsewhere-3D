import {add,dist2,scale} from './geo.js'
import {outletSurvey} from './aat-foundations.js'
import {cottageSurvey} from './attics.js'
import {brickOutline} from './russian-flues.js'
import {masonryOutline,stoveOutline,stoveStack} from './russian-stoves.js'

// One folded roof and three walls per dormer. The upper roof corners
// trace the weatherboard overhang. The cheeks end on the actual valley.
function dormer(d,a,colour,put,indices){
  const {p,u,out,half:w,edge:h,apex:r,returnAt:run,wide,slope}=d
  const point=(x,z,y,c,kind)=>put(add(add(p,u,x),out,z),d.y0+y,c,kind)
  const end=wide?run:h/slope,shade=scale(a.ink,.85)
  const sill=0x2b3941,lintel=scale(a.trim,.82)
  const l=point(-w,0,-.038,sill),b=point(w,0,-.038,sill)
  const lt=point(-w,0,h,lintel),rt=point(w,0,h,lintel)
  const le=point(-w,-end,slope*end,shade),re=point(w,-end,slope*end,shade)
  indices.push(l,b,rt,rt,lt,l,l,lt,le,b,re,rt)
  const roof=(x,z,y)=>point(x,z,y,colour,4)
  const e=w+.086,z=wide?.178:.14,depth=-end-(wide?.04:.044)
  const left=roof(-e,z,h),right=roof(e,z,h)
  const a0=roof(-e,depth,wide?h+r:h),a1=roof(e,depth,wide?h+r:h)
  if(wide)indices.push(left,right,a1,a1,a0,left)
  else{
    const apex=roof(0,z,h+r),back=roof(0,-run-.044,h+r)
    indices.push(left,a0,back,back,apex,left,right,apex,back,back,a1,right)
    indices.push(lt,rt,point(0,0,h+r,shade))
  }
}

const apartments=['apartments']
export function cottageOutline(f,a,plan,seed,top,origin,vertex,indices,tenant){
  const put=(p,h,c,kind=78)=>vertex(p[0]-origin[0],top+h,p[1]-origin[1],c,kind)
  const centre=(plan.finish.outlet||plan.finish.pots)&&outletSurvey(f,plan,seed)
  const loft=cottageSurvey(f,plan,seed,tenant,f.tags.building==='apartments'?apartments:undefined)
  const flues=plan.finish.stack===stoveStack?stoveOutline:masonryOutline
  const distant=dist2(f.p[0],origin)>329**2
  flues(plan,centre,loft?.chimney,put,indices,distant)
  if(!tenant&&plan.finish.hearth)brickOutline(plan,plan.finish.hearth,put,indices,distant)
  if(loft)for(const d of loft.lights)dormer(d,a,plan.finish.colour,put,indices)
}
