import {russianCover} from './russian-coverings.js'
import {arabianCover} from './arabian-coverings.js'

// Select a finish for the surveyed roof. The plan retains the mapped
// construction, individual pitches, working deck and roof equipment.
export function districtRoof(f,a,plan){
  const q=a?.quarter
  if(!q||q.form==='tower'||q.form==='works'||a.publicHall||plan.main||
    f.split||f.wing||f.tags['roof:colour']||f.campus||f.abbey||f.ghost||f.port||f.polder||f.hydro)return
  if(q.region==='ru')return russianCover(f,a,plan)
  if(q.region==='ar')return arabianCover(f,a,plan)
}
