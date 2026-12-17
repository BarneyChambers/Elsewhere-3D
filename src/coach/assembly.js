import {serviceKit} from './service-kit.js'
import {personalDetails} from './personal.js'
import {buildBike} from '../cycles/build.js'
import {Sheet,joint,M,rubber,iron,signs} from './mesh.js'
import {shell,seams,undercarriage} from './skin.js'
import {greenhouse} from './glass.js'
import {wheels} from './wheels.js'
import {frontFace,rearFace} from './face.js'
import {coupeFront} from './coupes.js'
import {equipment} from './equipment.js'
import {veteran,pontoon,benchSeats,stepside} from './heritage.js'
import {omnibus} from './transit.js'
import {lorry} from './commercial.js'
import {armour,cage,buggy,formula,bubble} from './special.js'
import {cart,machine} from './machines.js'
import {racer,trike} from './open-wheel.js'
import {options} from './options.js'
import {cabinGeometry} from '../cabin.js'
import {STRIDE} from '../mesh.js'

function interior(m,p){
  if(!m.near)return
  const {hip,rear,sill,front,w}=p
  const [x,y,z]=hip
  if(m.fine){
    const ranges=[],start=m.solid.n
    cabinGeometry(m.solid,ranges,p.model,p)
    const data=m.solid.data
    for(let i=start*STRIDE;i<m.solid.n*STRIDE;i+=STRIDE){
      data[i]+=p.dx;data[i+1]=Math.max(p.floor+.01,data[i+1]+p.dy)
    }
    for(const [a,b,u,v,d] of ranges){
      const shift=d===8
      m.pivots.push([a,b,0,0,u+p.dx,v+p.dy,shift?0:d-4,shift?joint.shift:joint.rim])
    }
  }else if(!(p.brass||p.fins||p.form==='pontoon')){
    m.box(x+.704,sill-.147,0,.344,.212,w*1.49,rubber,M.fabric)
    for(const s of signs)m.box(x-.219,y+.166,s*z,.164,.687,.491,iron,M.fabric)
  }
  if(p.brass||p.fins||p.form==='pontoon')benchSeats(m,p)
  if(!p.bus&&!p.brass&&!['buggy','formula'].includes(p.form)){
    const length=front-rear
    m.box((front+rear)/2,Math.max(p.floor+.031,y-.286),0,length,.077,w*1.687,0x252328,M.fabric)
    m.box(rear+.015,(p.floor+sill)*.5,0,.044,sill-p.floor,w*1.798,0x353030,M.fabric)
    m.box(front-.018,(p.floor+sill)*.5,0,.047,sill-p.floor,w*1.791,0x292a2c,M.fabric)
    if(p.wagon||p.bed||p.truck)m.box(rear+.086,sill-.068,0,.163,.091,p.glassW*2,rubber,M.fabric)
    if(p.key==='limousine')for(const s of signs)m.box(rear+.291,sill-.238,z*s,.408,.524,.556,0x57342b,M.fabric)
  }
}
export function assemble(p,lod=0){
  const m=new Sheet(p,lod)
  if(p.cycle)return buildBike(m,p)
  if(m.near&&p.key!=='trike'&&!['formula','racer','machine','cart','brass','buggy'].includes(p.form))undercarriage(m,p)
  if(p.bus)omnibus(m,p)
  else if(p.truck)lorry(m,p)
  else if(p.brass)veteran(m,p)
  else if(p.form==='military')armour(m,p)
  else if(p.form==='buggy')buggy(m,p)
  else if(p.form==='cart')cart(m,p)
  else if(p.form==='machine')machine(m,p)
  else if(p.form==='racer')racer(m,p)
  else if(p.key==='trike')trike(m,p)
  else if(p.form==='formula')formula(m,p)
  else if(p.form==='bubble')bubble(m,p)
  else{
    shell(m,p)
    seams(m,p)
    greenhouse(m,p)
    if(p.form==='pontoon')pontoon(m,p)
    else if(p.form==='coupe')coupeFront(m,p)
    else frontFace(m,p)
    rearFace(m,p)
    equipment(m,p)
    if(p.key==='stepside')stepside(m,p)
    if(p.open&&p.rugged)cage(m,p)
  }
  if(p.payload.duty)serviceKit(m,p)
  personalDetails(m,p)
  options(m,p)
  if(!p.single&&p.form!=='cart')interior(m,p)
  wheels(m,p)
  return {solid:m.finish(),glass:m.finish(true)}
}
