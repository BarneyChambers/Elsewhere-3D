import {hash} from './geo.js'
import {rectangle} from './venues/structure.js'
import {templeFinish,templeFront} from './chinese-temples.js'
import {templeRoof} from './chinese-pagodas.js'

export function chineseCivic(world,f,regional,plan,venue,city){
  const t=f.tags
  if(t.building!=='temple'||t.religion!=='buddhist'||t.amenity!=='place_of_worship')return
  if(t['building:material']||t['roof:material']||!plan.rise||plan.inset||plan.shell)return
  if(venue?venue.model.id!=='pagoda':plan.main?.type!=='tier')return
  const frame=venue||rectangle(f)
  if(!frame||frame.w<18||frame.d<8||frame.d>frame.w)return
  const setting=regional?.chinese||city.chinese,seed=hash(f.id+'/courtyard',world.s)
  const hall={...frame,setting,rise:plan.rise,...templeFinish(setting,seed)}
  plan.colour=hall.finish.roof
  plan.skin=hall.skin
  if(!venue){
    // The smaller three-tier spire has its own shallow roof exclusion
    // and two physical porch columns. Retain both on the original grid.
    hall.porch=plan.reservation=plan.main
    plan.main=undefined
  }
  hall.model={draw:k=>templeRoof(k,hall)}
  hall.front=(tile,f,site,wall)=>templeFront(tile,site,wall,f.tags.name)
  return hall
}
