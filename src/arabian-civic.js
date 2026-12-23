import {hash} from './geo.js'
import {T} from './surfaces.js'
import {rectangle} from './venues/structure.js'
import {arabianCampus} from './venues/arabian-campuses.js'
import {mosqueModel} from './venues/arabian-mosques.js'
import {mosqueWall} from './venues/arabian-prayer-fronts.js'

export function arabicCivic(world,f,regional,plan,venue,city){
  const t=f.tags
  if(t['building:material']||t['roof:material']||plan.rise||plan.inset||plan.shell)return
  if(t.building==='school'||t.building==='hospital'){
    const frame=venue||rectangle(f)
    if(frame)return arabianCampus(frame,plan,venue,city,regional,t.building)
    return
  }
  if(t.building!=='mosque'||t.religion!=='muslim'||t.amenity!=='place_of_worship')return
  if(venue?!['friday','square-minaret'].includes(venue.model.id):plan.main?.type!=='dome')return
  const frame=venue||rectangle(f)
  if(!frame||frame.w<2*frame.d||frame.w>2.6*frame.d)return
  const model=mosqueModel(venue?.model,city,hash(f.id+'/venues'),plan.main)
  const finish={c:model.wall,tex:T.limewash,trim:model.trim,designed:true}
  if(!venue){
    plan.reservation=plan.main
    plan.main=undefined
  }
  return {...frame,rise:plan.rise,model,finish,porch:!venue,front:mosqueWall}
}
