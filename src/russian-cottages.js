import {dist2} from './geo.js'
import {outletSurvey} from './aat-foundations.js'
import {cottageSurvey} from './attics.js'
import {dormerOutline} from './russian-dormers.js'
import {brickOutline} from './russian-flues.js'
import {masonryOutline,stoveOutline,stoveStack} from './russian-stoves.js'

const apartments=['apartments']
export function cottageOutline(f,a,plan,seed,top,origin,vertex,indices,tenant){
  const put=(p,h,c,kind=78)=>vertex(p[0]-origin[0],top+h,p[1]-origin[1],c,kind)
  const centre=(plan.finish.outlet||plan.finish.pots)&&outletSurvey(f,plan,seed)
  const loft=cottageSurvey(f,plan,seed,tenant,f.tags.building==='apartments'?apartments:undefined)
  const flues=plan.finish.stack===stoveStack?stoveOutline:masonryOutline
  const farOrigin=dist2(f.p[0],origin)>329**2?origin:null
  flues(plan,centre,loft?.chimney,put,indices,farOrigin)
  if(!tenant&&plan.finish.hearth)brickOutline(plan,plan.finish.hearth,put,indices,farOrigin)
  if(loft)for(const d of loft.lights)dormerOutline(d,plan.finish,put,indices,origin)
}
