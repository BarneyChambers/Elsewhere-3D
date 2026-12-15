import {carSpec} from './range.js'

// Stored on each individual vehicle. Preserve an exact stock preset for old
// saves. The five integer detents are the only inputs accepted from disk.
export const setups=[
  {name:'Factory',steps:[0,0,0,0,0],hint:'The original ride, gearing and balance for this model.'},
  {name:'Gravel',steps:[-2,-2,-1,1,-1],hint:'Short gearing for hills. Softer springs soak up ruts.'},
  {name:'Sprint',steps:[-3,2,2,2,0],hint:'Quick launches, a firm ride and less body roll.'},
  {name:'Drift',steps:[-1,1,1,3,3],hint:'Fast steering and a loose rear. Catch the slide early.'},
  {name:'Touring',steps:[3,-1,1,-2,-2],hint:'Long gears, gentle steering and more stability at speed.'}
]
export const factory=setups[0].steps
export function validSetup(steps){
  if(!Array.isArray(steps)||steps.length!==factory.length)return false
  for(const x of steps)if(!Number.isInteger(x)||x< -3||x>3)return false
  return true
}
export const sameSetup=(a,b)=>a.every((n,i)=>n===b[i])
export const setupFor=steps=>setups.find(t=>sameSetup(t.steps,steps||factory))
export const setupName=v=>setupFor(v.setup)?.name||'Custom'
export function fitSetup(v,steps){
  if(!validSetup(steps)||sameSetup(v.setup||factory,steps))return false
  if(sameSetup(steps,factory))delete v.setup
  else v.setup=steps.slice()
  delete v.speedLimit
  v.modified=true
  return true
}

const fitted=new WeakMap()
export function handling(v){
  const base=carSpec(v),s=v.setup
  if(!s)return base
  const saved=fitted.get(s)
  if(saved?.base===base&&sameSetup(s,saved.steps))return saved
  if(!validSetup(s))return base
  const [final,spring,damper,rack,rotate]=s
  // Taller gearing trades torque for speed, without increasing peak power.
  // Spring force varies with frequency squared. Damper adjustment is applied
  // independently to the new critical damping rate in the suspension step.
  const gearing=1+final*.042,stiffness=1+spring*.113
  const tune={...base,base,steps:s.slice(),
    max:base.max*gearing,launch:base.launch/gearing,power:base.power/gearing,
    spring:base.spring*Math.sqrt(stiffness),stiffness,damping:1+damper*.115,
    rack:(base.rack??1)*(1+rack*.076),rotation:rotate/3}
  fitted.set(s,tune)
  return tune
}
