import {add,normal,random,sub,unit} from './geo.js'
import {chordPlacement} from './aat-layouts.js'
import {item} from './interior-space.js'

// Furnish from the crown outwards. A bed or couch can span several of the
// short boundary facets. Leave a direct walk from the door to the hearth.
export function hearthPlan(site){
  const {room,front,into,accept,zones}=site
  const {craft,seed,people,renovated}=room.brief,r=random(seed)
  const mid=room.center,felt=craft==='felt',clay=craft==='clay'
  const radius=Math.hypot(...sub(mid,room.door)),iron=felt||renovated
  room.layout=felt?'trellis':clay?'vaulted':'round'
  const towardDoor=unit(sub(room.door,mid))
  const stove=item('hearth',mid,normal(towardDoor).map(x=>-x),iron?.64:.84,iron?.64:.84,iron?.71:.31,
    {flue:felt,iron})
  if(accept(stove))zones.push({role:'hearth',p:mid,u:stove.u,w:stove.w,d:stove.d})
  const along=(type,x,z,w,d,h,extra)=>{
    const fit=chordPlacement(room,(type,p,u)=>{
      const f=item(type,p,u,w,d,h,extra)
      return accept(f,{role:type==='cot'?'sleep':type,p,u,w,d})
    })
    return fit(type,add(add(mid,front,x*radius),into,z*radius),[w,d,h])
  }
  const side=felt?1:r()<.5?1:-1
  const bed=()=>along('cot',-side,.26,1.96,.88,clay?.37:.49,{sleep:clay?'platform':felt?'painted':'mat'})
  const water=()=>along('sinkUnit',side,-.46,.94,.54,.86,{waterJar:true})
  const basin=()=>along('washbasin',side,.59,.73,.49,.91,{basin:true,compact:true})
  bed()
  water()
  basin()
  const stash=along('trunk',0,1,r(.97,1.27),.49,.59,{painted:felt})
  if(people>1)along('cot',side,.15,1.91,.81,.44,{sleep:felt?'painted':clay?'platform':'mat'})
  along('couch',-side,.72,r(1.29,1.69),.69,.78,{seat:clay?.35:.41,low:true})
  along('table',-side,-.55,1.37,.71,.805,{trestle:true})
  if(stash)along('cabinet',side,.85,1.12,.41,.91,{painted:felt})
  if(!felt&&renovated&&radius>3.36)along('fridge',side,-.7,.69,.68,1.52)
  if(r()<.46)along('plant',-side,-.99,.39,.39,.73)
  return stash
}
