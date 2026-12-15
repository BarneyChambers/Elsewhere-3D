import {Batch,T} from './mesh.js'
import {movementSchedule} from './monorail.js'
import {at,dist,lerp,sub,unit} from './geo.js'

// Keep one copy of the complete loop per streamed sector. The first stop
// is partway along the line. The last leg crosses the polyline seam.
export function waterbusLine(site){
  const {waterbus:f}=site
  const stops=site.stops.map(({stop,metres})=>({id:stop.id,name:stop.tags.name,p:stop.p[0],at:metres}))
  const distances=[0]
  for(let i=1;i<f.p.length;i++)distances.push(distances.at(-1)+dist(f.p[i-1],f.p[i]))
  return {id:f.id,p:f.p,tags:f.tags,transit:{stops,distances}}
}
export function waterbusSchedule(route){
  const {stops,distances}=route.transit
  return movementSchedule(stops,{acceleration:.85,cruise:5.7,dwell:8,circuit:distances.at(-1)})
}
function sample(route,metres){
  const {distances}=route.transit,length=distances.at(-1)
  const d=(metres%length+length)%length
  let i=1
  while(i<distances.length-1&&distances[i]<d)i++
  return lerp(route.p[i-1],route.p[i],(d-distances[i-1])/(distances[i]-distances[i-1]))
}
export function waterbusPose(route,metres){
  const u=unit(sub(sample(route,metres+3.7),sample(route,metres-3.7)))
  return {p:sample(route,metres),u,y:0,pitch:0}
}

// Twin floats, a low wheelhouse and a short foredeck. The waterline is
// zero on all six tidal canals, independent of the adjacent polder datum.
export function waterbusHull(){
  const m=new Batch(),navy=0x153746,teal=0x147b81,ivory=0xfff4db,glass=0x294654
  const orange=0xf78135,metal=0xaeb5a9
  const box=(x,y,z,w,h,d,c,t=T.metal)=>m.box([x,z],y,w,h,d,c,t,[1,0],true)
  box(-.26,.49,0,9.9,.49,3.34,navy)
  box(-.26,.94,0,9.96,.18,3.48,ivory)
  box(-.42,1.12,0,7.7,.62,3.15,teal)
  box(-.42,1.74,0,7.65,1.16,3.03,glass,T.glass)
  box(-.42,2.90,0,7.96,.23,3.37,ivory)
  box(-.42,3.13,0,7.84,.09,3.29,orange)
  box(-1.1,3.22,0,1.38,.19,1.28,ivory)
  box(2.54,3.22,0,.21,.45,.23,navy)
  box(2.54,3.67,0,.16,.089,.18,0xffe8bc,T.light)
  for(const d of [-1,1]){
    const z=d*1.23
    m.beam(at([-5.22,z],.17),at([4.43,z],.17),.5,navy,T.metal,10,.5,true)
    m.beam(at([4.43,z],.17),at([5.67,z],.73),.5,navy,T.metal,10,.116,true)
    box(-.26,.77,d*1.681,9.9,.074,.082,orange)
    box(-.42,1.62,d*1.58,7.75,.104,.052,ivory)
    for(const x of [-4.18,-3.02,-1.65,-.32,1.03,2.21,3.36])box(x,1.7,d*1.526,.097,1.24,.113,ivory)
    for(const x of [-4.234,3.385])box(x,1.7,d*.70,.106,1.24,.098,teal)
    for(const x of [-3.61,1.62]){
      box(x,1.12,d*1.61,1.02,1.77,.077,ivory)
      box(x,1.68,d*1.657,.83,1.06,.032,glass,T.glass)
      box(x,1.13,d*1.677,.052,1.73,.039,teal)
    }
    for(const x of [-5,4.48]){
      box(x,1.12,d*1.56,.052,.77,.058,metal)
      box(x,1.82,0,.067,.067,3.17,metal)
      box(x<0?-4.66:3.99,1.82,d*1.56,x<0?.72:1.08,.067,.067,metal)
    }
    box(2.82,3.22,d*1.34,.19,.093,.113,d===1?0x57db84:0xef4937,T.light)
    for(const x of [-2.53,.44])box(x,3.22,d*.84,1.77,.075,.97,0x264d5d,T.curtain)
    for(let k=0;k<16;k++){
      const p=i=>[ -1.14+.288*Math.cos(i*Math.PI/8),2.02+.288*Math.sin(i*Math.PI/8),d*1.622 ]
      m.beam(p(k),p(k+1),.06,k%4?orange:ivory,T.metal)
    }
  }
  return m.bake()
}
