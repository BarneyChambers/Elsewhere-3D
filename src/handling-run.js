import {driveStep} from './chassis.js'

// The workshop runs copies of the actual car physics on a private stretch
// of asphalt. Keep the test repeatable across loads, fuel levels and seeds.
const surface={features:[],roads:[]}
const noop=()=>{}
const space={get:()=>surface,height:()=>0,water:()=>false,each:noop,reposition:noop}
function runner(model,setup,speed,variant,trail=false){
  const v={id:'test',model,variant,setup,trail,p:[0,0],u:[0,-1],yaw:0,y:0,hp:100,fuel:100,v:speed}
  const g={driving:v.id,vehicles:{test:v},cache:{},rolling:new Map(),stats:{driven:0},load:0,
    space,time:0,camYaw:0,train:noop,sound:noop}
  const step=(inputs)=>{
    g.time+=1/60
    driveStep(g,inputs,1/60)
  }
  return {v,g,step}
}
const gas={w:true},curve={pad:{gas:.3,steer:.67}},lift={pad:{gas:.3,steer:.67,lock:true}}
// Measure the complete factory car in the same simulation as a drive.
// The catalogue uses an empty vehicle, automatic shifts and factory tyres.
export function measureStock({model,number,trail}){
  const {step,g,v}=runner(model,undefined,0,number,trail)
  let seconds=0
  while(g.stats.driven<2000&&g.time<180){
    const before=g.speed||0
    step(gas)
    if(!seconds&&g.speed>=100/3.6)seconds=g.time-(g.speed-100/3.6)/(g.speed-before)/60
  }
  if(g.stats.driven<2000||!v.hp||!v.fuel)throw Error('Unfinished road test for variant '+number)
  return [Math.round(v.peakSpeed*3.6),seconds?Math.round(10*seconds)/10:null]
}
export function roadTest(model,setup,variant){
  const start=runner(model,setup,0,variant)
  const goal=80/3.6
  let time=0
  for(let i=0;i<960;i++){
    const previous=start.v.v
    start.step(gas)
    if(start.v.v>=goal){
      time=(i+(goal-previous)/(start.v.v-previous))/60
      break
    }
  }
  const {step,v}=runner(model,setup,60/3.6,variant)
  const trace=[]
  let peak=0,roll=0
  for(let i=0;i<180;i++){
    step(i<12?{}:i<59?curve:i<78?lift:{})
    const angle=Math.atan2(Math.abs(v.lateral),Math.abs(v.v))*180/Math.PI
    peak=Math.max(peak,angle)
    roll=Math.max(roll,Math.abs(v.bank)*180/Math.PI)
    if(!(i%2))trace.push(angle)
  }
  return {time,trace,peak,roll}
}
