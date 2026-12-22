// Resolve named survey addresses against the pin at build time. No world
// generator is instantiated on the game's main thread to browse the cards.
import {readFileSync,existsSync} from 'node:fs'
import {World} from '../Elsewhere/src/world.js'
import {formPoint} from '../Elsewhere/src/landform-math.js'
import {formationModels,formationSample} from '../Elsewhere/src/landforms.js'

const asset=name=>new URL('../assets/formations/'+name,import.meta.url)
export function formationCards(engine){
  const index=JSON.parse(readFileSync(asset('visits.json'),'utf8'))
  const worlds=new Map(),out=[]
  for(const [model,[seed,id,view]] of Object.entries(index)){
    if(engine&&(formationModels[model].engine??formationModels[model].family)!==engine)continue
    if(!worlds.has(seed))worlds.set(seed,new World(seed,{cacheScale:.15}))
    const world=worlds.get(seed),s=world.formation(id)
    if(!s||s.model!==model)throw Error('Survey has moved: '+seed+' · '+id)
    const m=formationModels[model],file=asset(model+'.webp')
    const cross=m.cross??(model==='longitudinal-dune'||model==='yardang')
    const passage=s.volume?world.formationRoute(id):null
    const half=.7*(cross?s.b:s.a),rows=[]
    for(let k=0;k<=96;k++){
      const d=half*(k/48-1)
      const p=formPoint(s,cross?0:d,cross?d:0)
      const q=passage&&!cross?passage[Math.round(k*(passage.length-1)/96)]:formationSample(s,...p,s.level)
      const heights=[q.top,q.floor,q.ceiling,q.waterLevel]
      if(s.structure)heights.push(q.marker,q.fill)
      if(s.slide)heights.push(q.previous)
      rows.push(heights.map(v=>v==null?null:+v.toFixed(2)))
    }
    const title=m.name[0].toUpperCase()+m.name.slice(1)
    const angle=Math.atan2(s.axis[0],-s.axis[1])+(cross?Math.PI/2:0)
    const dist=s.radius*1.08,alt=s.level+.54*s.radius+.73*s.h
    const camera=view??{
      x:+(s.p[0]-Math.sin(angle)*dist).toFixed(3),y:+(s.p[1]+Math.cos(angle)*dist).toFixed(3),
      alt:+alt.toFixed(3),yaw:+(angle*180/Math.PI).toFixed(2),
      pitch:-Math.atan((alt-s.level-.32*s.h)/dist)*180/Math.PI,fov:52,clock:1012,sky:'Clear',level:1
    }
    const walk=s.slide?formPoint(s,-.5*s.a,.275*s.b):undefined
    out.push({id,seed,model,title,centre:s.p,rock:s.rock,heading:m.heading,family:m.family,
      text:m.description,change:m.change,processes:m.processes,needs:m.prerequisites,rows,
      cross,span:Math.round(passage&&!cross?passage.at(-1).u-passage[0].u:2*half),camera,
      ...(s.structure&&{beds:s.structure.beds,spacing:s.structure.spacing}),
      ...(s.basin&&{basin:true,walk:formPoint(s,-.61*s.a,0),headingIn:angle}),
      // Limit only the display distance. Keep the atlas route and camera exact.
      ...(s.slide&&{walk,headingIn:angle,volume:Math.round(s.slide.volume),runout:+s.slide.runout.toFixed(9)}),
      ...(passage&&{walk:passage[0].p,headingIn:Math.atan2(passage[8].p[0]-passage[0].p[0],
        passage[0].p[1]-passage[8].p[1])}),
      picture:existsSync(file)?'data:image/webp;base64,'+readFileSync(file).toString('base64'):null})
  }
  return out
}
