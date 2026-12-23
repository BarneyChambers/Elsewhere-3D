import {hash} from './geo.js'
import {massing} from './regions.js'
import {campusFinish,campusRoof,campusFront} from './chinese-campuses.js'
import {rectangle} from './venues/structure.js'
import {templeFinish,templeFront} from './chinese-temples.js'
import {templeRoof} from './chinese-pagodas.js'

// Specialist rooms retain their telescopes, skylights, teaching kits,
// hospital services and roof reservations. The remaining schools can
// still display the name assigned to the surrounding school grounds.
function campus(world,f,regional,plan,venue){
  const t=f.tags
  if(!regional?.chinese||plan.rise||venue&&!venue.model.campus)return
  if(t['building:material']||t['roof:material'])return
  const frame=venue||rectangle(f)
  if(!frame||frame.w<20||frame.d<11)return
  const setting=regional.chinese,seed=hash(f.id+'/courtyard',world.s)
  const hospital=t.building==='hospital',id=venue?.model.id
  const colours=campusFinish(setting,hospital,id,seed)
  const hall={...frame,id,hospital,setting,rise:plan.rise,...massing(f),...colours}
  hall.model={draw(k){
    venue?.model.draw(k)
    campusRoof(k,hall)
  }}
  hall.front=(tile,f,site,wall,name,door)=>{
    const label=id?name:tile.ids.get(f.id.replace(/\/main$/,'/use'))?.tags.name||t.name
    campusFront(tile,site,wall,label,door)
  }
  return hall
}

export function chineseCivic(world,f,regional,plan,venue,city){
  const t=f.tags
  if(t.building==='school'||t.building==='hospital')return campus(world,f,regional,plan,venue)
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
