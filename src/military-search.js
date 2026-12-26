import {nearby} from '../Elsewhere/src/search.js'
import {SIZE,dist,tile} from './geo.js'
import {militaryPlan} from './military-plan.js'

// Match the regional atlas search, but offer only commands the sector
// builder will actually place. A marker belongs on the through aisle,
// which can differ from the atlas feature's centre by half a cell per axis.
export function searchCommands(land,p){
  const results=[]
  const sites=nearby(land.w,p,'military areas',{radius:80000+Math.SQRT1_2*SIZE,limit:12})
  for(const site of sites){
    const {centre,camps}=militaryPlan(site.feature)
    if(!camps.length||dist(p,centre)>80000)continue
    const post=land.post(tile(centre[0]),tile(centre[1]))
    if(post?.camp.kind!=='command'||post.f.id!==site.id)continue
    results.push({id:site.id,name:site.name,p:centre.slice()})
  }
  return results.sort((a,b)=>dist(p,a.p)-dist(p,b.p))
}
