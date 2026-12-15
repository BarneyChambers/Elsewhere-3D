import {clamp} from './geo.js'

// Kilometres of clean tarmac only dislodge loose dust. Standing rain
// rinses it off slowly, a wet road washes it off much faster. The two
// sides follow their own tracks, as do their banks of packed snow.
const deposit={asphalt:0,mud:.043,sand:.009,gravel:.0062,grass:.0034,snow:0}
export const dirtLevel=v=>v?.dirt?Math.max(...v.dirt):0
export function roadDirt(g,v,road,metres,dt){
  const sealed=v.wax>0
  if(sealed)v.wax=Math.max(0,v.wax-metres)
  if(!v.dirt&&(!metres||v.airborne||road.patch.every(s=>s.name==='asphalt')))return
  const dirt=v.dirt??=[0,0,0,0]
  const rinse=clamp((g.rain||0)-(g.snow||0))
  const melt=clamp(((g.degrees??8)-1)/13)
  const kick=.36+clamp(Math.abs(v.v)/15)*.64+v.slip*.61
  const scuff=v.airborne?0:metres*kick*(sealed?.112:1)
  for(let side=0;side<2;side++){
    const back=road.patch[side].name,front=road.patch[side+2].name
    const w=v.supported
    const a=clamp(w[side]*4)*.61,b=clamp(w[side+2]*4)*.39
    const splatter=scuff*(a*deposit[back]+b*deposit[front])
    const pack=scuff*((back==='snow'?a:0)+(front==='snow'?b:0))*.031
    const hard=(back==='asphalt'?a:0)+(front==='asphalt'?b:0)
    const wash=rinse*dt*.013+scuff*hard*(.00038+.0067*rinse)+pack*.24
    const thaw=dt*(.019*melt+.074*rinse)+scuff*(.00064+.0048*melt)+splatter*.19
    dirt[side]=clamp(dirt[side]+splatter*(1-dirt[side])-wash*dirt[side])
    dirt[side+2]=clamp(dirt[side+2]+pack*(1-dirt[side+2])-thaw*dirt[side+2])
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
