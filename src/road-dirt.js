import {clamp} from './geo.js'

// Kilometres of clean tarmac only dislodge loose dust. Standing rain
// rinses it off slowly, a wet road washes it off much faster. The two
// sides follow their own tracks, as do their banks of packed snow.
const deposit={asphalt:0,mud:.043,sand:.009,gravel:.0062,grass:.0034,snow:0}
export const dirtLevel=v=>v?.dirt?Math.max(...v.dirt):0
export function roadDirt(g,v,road,metres,dt){
  const sealed=v.wax>0
  if(sealed)v.wax=Math.max(0,v.wax-metres)
  const bike=!!road.rear
  if(!v.dirt){
    if(!metres||v.airborne)return
    if(bike?road.rear.name==='asphalt'&&road.front.name==='asphalt'&&(!road.outer||road.outer.name==='asphalt'):
      road.patch.every(s=>s.name==='asphalt'))return
  }
  const dirt=v.dirt??=[0,0,0,0]
  const rinse=clamp((g.rain||0)-(g.snow||0))
  const melt=clamp(((g.degrees??8)-1)/13)
  const kick=.36+clamp(Math.abs(v.v)/15)*.64+(v.slip||0)*.61
  const scuff=v.airborne?0:metres*kick*(sealed?.112:1)
  for(let side=0;side<2;side++){
    // A bicycle or motorbike throws off both sides of its narrow tread.
    // On an outfit, most of the chair side sees its own outboard wheel.
    const chair=bike&&side&&road.outer
    const rearLane=bike?chair||road.rear:road.patch[side]
    const frontLane=bike?chair?road.rear:road.front:road.patch[side+2]
    const back=rearLane.name,front=frontLane.name
    const w=v.supported
    const a=bike?chair?.76:.61:clamp(w[side]*4)*.61,b=bike?1-a:clamp(w[side+2]*4)*.39
    const rain=rinse*((rearLane.covered?0:.61)+(frontLane.covered?0:.39))
    const pool=(back==='asphalt'&&rearLane.pool||0)*a+(front==='asphalt'&&frontLane.pool||0)*b
    const splatter=scuff*(a*deposit[back]+b*deposit[front])
    const pack=scuff*((back==='snow'?a:0)+(front==='snow'?b:0))*.031
    const hard=(back==='asphalt'?a:0)+(front==='asphalt'?b:0)
    const flush=v.airborne?0:pool*(.094*dt+.073*metres)
    const wash=rain*dt*.013+scuff*hard*(.00038+.0067*rain)+pack*.24+flush
    const thaw=dt*(.019*melt+.074*rain)+scuff*(.00064+.0048*melt)+splatter*.19+flush
    dirt[side]=clamp(dirt[side]+splatter*(1-dirt[side])-wash*dirt[side])
    dirt[side+2]=clamp(dirt[side+2]+pack*(1-dirt[side+2])-thaw*dirt[side+2])
  }
}

// The grounded flank of an unattended bike ploughs through soft ground.
// Only the side in contact with the road collects material. Walking up
// to the fallen frame, righting it or reloading it adds nothing.
export function slideDirt(v,lane,metres){
  const ice=lane.name==='snow',rate=ice?.081:deposit[lane.name]*2.37
  if(!rate&&(!lane.pool||!v.dirt))return
  const side=v.tip>0?1:0
  const dirt=v.dirt??=[0,0,0,0]
  const amount=clamp(rate*metres*(v.wax>0?.112:1))
  const index=side+(ice?2:0)
  dirt[index]+=amount*(1-dirt[index])
  if(lane.pool){
    const rinse=1-clamp(lane.pool*.15*metres)
    dirt[side]*=rinse;dirt[side+2]*=rinse
  }
}

// This pass is part of the vehicle material. All coordinates are local
// to the unbent panels, including where a door swings clear of the cab.
export const grimeFinish=`
 #ifdef CABIN
  #ifndef GLAZING
   vec2 splatter=mix(residue.xz,residue.yw,smoothstep(-.179,.179,rest.z));
   if(max(splatter.x,splatter.y)>.003&&rest.y<1.405&&dot(vn,ray)<0.){
     // Arc over the wheel wells and narrow, backward streaks on the sill.
     float axle=rest.x<0.?axleData.x:axleData.y;
     float offset=rest.x-axle;
     float line=rest.y-.158;
     float arc=1.-smoothstep(.276,.938,abs(offset+line*.293));
     float trail=1.-smoothstep(.221,.562,abs(offset+line*1.33));
     float flecks=noise2(vec2(plane.x*46.,plane.y*97.+plane.x*8.));
     float pattern=.54*mud+.46*flecks;
     float boundary=.257*arc+.249*trail+.415*pattern+.21;
     float spread=1.-smoothstep(-.216,.26,rest.y-boundary);
     float crust=smoothstep(.255,.776,pattern+spread*.43-.04)*spread;
     float soil=splatter.x*crust;
     float ice=splatter.y*crust;
     vec3 clay=mix(vec3(.184,.109,.072),vec3(.539,.412,.285),smoothstep(.23,.813,pattern));
     clay*=1.-.23*wet;
     albedo=mix(albedo,clay,soil*.921);
     albedo=mix(albedo,vec3(.698,.764,.816)*(.72+.564*pattern),ice*.961);
     spec=mix(spec,.059+.123*wet,max(soil,ice));
     shine*=1.-max(soil,ice)*.63;
   }
  #endif
 #endif
`
