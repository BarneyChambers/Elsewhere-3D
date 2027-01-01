import {militaryRoof} from './military-roofs.js'
import {approachingRoof,cabinMask,cabinUniforms,roofLimit,writeDeck,writeOutline} from './weather-cover-view.js'
import {coveredWalk} from './weather-walks.js'
import {flashesAllowed} from './display-options.js'
import {tunnelRoof} from './mountain-pass.js'
import {waterCycle} from '../Elsewhere/src/waterscapes.js'
import {Vector2,Vector3,Vector4,BufferAttribute,BufferGeometry,DynamicDrawUsage,ShaderMaterial,Points,AdditiveBlending} from 'three'
import {sampleAtmosphere} from './climate.js'
import {weatherTexture} from './density.js'
import {clamp,dist2,inShape,mix} from './geo.js'

const U=value=>({value})
const rgb=n=>new Vector3((n>>16)/255,(n>>8&255)/255,(n&255)/255)
const smooth=(l,h,x)=>{
  const t=clamp((x-l)/(h-l))
  return t*t*(3-2*t)
}
// The same palette drives the visible dome, horizon extinction, reflected
// sky, cumulus shadows, rim light and sun on the ground. Keyframes are keyed
// to solar height, so the colour never jumps at midnight or a day boundary.
const stops=[
  // height     sky rim   zenith    direct    cloud base  lit edges
  [-1,         0x203857,0x051027,0x5d91be,0x152742,0x475e86],
  [-.241,      0x2c4362,0x091432,0x659acd,0x213250,0x576e99],
  [-.121,      0xa05d62,0x101f49,0xec764c,0x402f54,0xae655d],
  [-.032,      0xcf825b,0x172946,0xff8e5c,0x514057,0xfba463],
  [.106,       0xf1af78,0x273e5a,0xffac66,0x785458,0xffbf78],
  [.311,       0xecc59e,0x345270,0xffca8a,0x866f76,0xffdb9f],
  [.557,       0xe6d8c3,0x41688c,0xffe0b5,0x777f8b,0xffe6c7],
  [.808,       0xd3d8da,0x476e97,0xffebd1,0x8795a4,0xf8f0df],
  [1,          0xc9d5df,0x436b97,0xffefd8,0x8798ac,0xf4f2ea]
].map(([altitude,...colors])=>[altitude,...colors.map(rgb)])
const cover=[0xb3bfc2,0x30495c,0xc9d7e0,0x394756,0xc1cacc].map(rgb)
// A low gap under the cloud deck lights its rim even while the sun is hidden.
const afterglow=[0xd07e6e,0x292e49,0xffac86,0x282940,0xe9927b].map(rgb)
const storm=[0x77838e,0x182837,0x9daebf,0x202934,0x7d8c99].map(rgb)
const frost=[0xc4d4da,0x5e788c,0xe2ecfa,0x506883,0xe6e8f2].map(rgb)
const names=['horizon','zenith','tintSun','cloudBase','cloudEdge']

// Clip precipitation to the actual footprint of the occupied building.
// Rain and snow outside remain visible through windows and open doors.
export const shelterMask=`
${cabinMask}
uniform int roofCount;
uniform vec4 roofBounds,roofEdges[${roofLimit}];
uniform vec2 roofGrade;
uniform float roofHeight;
float exposed(vec3 p){
 if(inCabin(p))return 0.;
 if(roofCount==0||p.y>=roofHeight+dot(roofGrade,p.xz-roofBounds.xy))return 1.;
 vec2 inset=min(p.xz-roofBounds.xy,roofBounds.zw-p.xz);
 if(min(inset.x,inset.y)<.0)return 1.;
 bool inside=false;
 for(int i=0;i<${roofLimit};i++){
   if(i>=roofCount)break;
   vec4 edge=roofEdges[i];
   if((edge.y>p.z)!=(edge.w>p.z)){
     if(p.x<edge.x+(edge.z-edge.x)*(p.z-edge.y)/(edge.w-edge.y))inside=!inside;
   }
 }
 return inside?0.:1.;
}`

const lastRoof=new WeakMap()
function setShelter(u,g,origin){
  u.roofCount.value=0
  const active=g.room||(g.flight&&u.rain.value>.01?g.space?.room(g.p):null)
  const sector=g.localWeather?.sector
  let room=active?.shelter||active||tunnelRoof(g)
  if(!room&&sector?.garrison)room=militaryRoof(g,sector,true)
  if(!room&&sector?.isles&&!g.flight&&!g.pilot&&!g.helm&&(u.rain.value>.01||u.wet.value>.42||u.powder.value>.023))
    room=coveredWalk(sector,g.p,g.y,g)
  writeDeck(u,g,room,origin)
  // Walking out of a building puts the body outside before the trailing
  // camera. Keep the same roof through the stair hall and the open door.
  const prior=lastRoof.get(g)
  if(!room&&prior&&!prior.tunnel&&!prior.military&&!prior.walk&&
    (inShape(g.p,prior)||g.aim?.p&&inShape(g.aim.p,prior))&&
    (!prior.owner||g.space?.sectors?.get(prior.owner)?.rooms?.some(f=>f.p===prior.p)))room=prior
  if(!room&&u.rain.value>.01&&!g.flight&&!g.pilot&&!g.helm)room=approachingRoof(g)
  if(!room?.box||!room.p||g.y>room.top+6){
    if(prior)lastRoof.delete(g)
    return
  }
  if(prior!==room)lastRoof.set(g,room)
  writeOutline(u,room,origin)
}

export function weatherUniforms(){
  return {weatherField:U(weatherTexture()),cloudUV:U(new Vector4()),windVelocity:U(new Vector2()),windOffset:U(new Vector2()),
    ...cabinUniforms(),roofCount:U(0),roofBounds:U(new Vector4()),roofHeight:U(0),roofEdges:U(Array.from({length:roofLimit},()=>new Vector4())),
    roofGrade:U(new Vector2()),walkAxis:U(new Vector4()),walkOrigin:U(new Vector4()),walkBranch:U(new Vector4()),
    groundFill:U(new Vector3()),skyFill:U(new Vector3()),lowMist:U(new Vector2()),
    cloudBase:U(new Vector3()),cloudEdge:U(new Vector3()),skyCover:U(0),mistLevel:U(0),storm:U(0),deck:U(new Vector2()),
    moon:U(new Vector3()),moonlight:U(0),twilight:U(0),directSun:U(0),sidereal:U(new Vector2()),
    lightning:U(new Vector4()),flash:U(0),steadyLights:U(0)}
}

export function applyWeather(u,g,origin,settings){
  const f=sampleAtmosphere(g)
  const h=f.sun[1],sunrise=f.sun[0]>0
  const {deck:height,above}=f
  const rain=clamp(f.rain+f.snow)*(1-above)
  const snow=f.snow*(1-above)
  const overcast=smooth(.457,.918,f.clouds)*(1-above)
  const haze=f.mist*(1-above)
  const squall=f.storm*(1-above)
  const sunlight=smooth(-.043,.155,h)
  const moonlight=clamp(.5-.5*Math.cos(f.phase*Math.PI*2))*smooth(-.05,.38,f.moon[1])*
    (1-.88*overcast)*(1-f.day)
  const daylight=1-Math.abs(g.clock%1440-720)/(720-f.sunrise)
  const midday=smooth(.172,.829,daylight)
  const lowSun=smooth(-.159,.023,h)*(1-smooth(.075,.35,h))*(1-midday)
  const gap=lowSun*overcast*(1-squall)*(1-clamp(snow))
  const twilight=smooth(-.181,.035,h)*(1-smooth(.246,.676,h))*(1-midday)*(1-.73*overcast)+.54*gap
  const solarTint=sunrise?.78:1
  const day=f.day*(1-overcast*.086-squall*.122)
  const flashes=flashesAllowed(settings)
  u.steadyLights.value=flashes?0:1
  const flash=flashes?(f.bolt?.flash||0)*(1-above):0
  const flow=g.weatherFlow||[0,0]
  const drift=g.weatherMotion?.drift||[0,0]
  u.sun.value.fromArray(f.sun);u.moon.value.fromArray(f.moon)
  u.sidereal.value.set(f.sidereal,f.tilt)
  u.skyCover.value=f.clouds;u.storm.value=squall
  u.deck.value.set(height,height+2360)
  u.moonlight.value=moonlight
  u.twilight.value=twilight*solarTint
  u.directSun.value=sunlight*(1-.79*overcast)*(1-.72*squall)*(1-.6*haze)
  u.flash.value=flash
  if(f.bolt)u.lightning.value.set(Math.sin(f.bolt.bearing),-Math.cos(f.bolt.bearing),f.bolt.age,f.bolt.id%971)
  u.mistLevel.value=haze
  u.windVelocity.value.fromArray(f.wind)
  u.windOffset.value.set(drift[0]%512,drift[1]%512)
  // Reduce in JS double precision before converting to GPU floats. The
  // cloud field, wind offsets and rebase all repeat on compatible periods.
  u.cloudUV.value.set((origin[0]-flow[0]*2.5)%8192/8192,(origin[1]-flow[1]*2.5)%8192/8192,
    (origin[0]-flow[0]*5.5)%16384/16384,(origin[1]-flow[1]*5.5)%16384/16384)
  u.day.value=day;u.snow.value=snow;u.powder.value=g.packSnow
  if(u.waterStage){
    const {tide,flood}=waterCycle(g.clock)
    u.waterStage.value.set(tide,flood)
  }
  if(u.dialTime)u.dialTime.value=g.clock%720
  u.wet.value=g.wet;u.rain.value=rain;u.time.value=g.time
  setShelter(u,g,origin)
  // High latitudes still get a pale horizon at noon, even with a low sun.
  const key=mix(h,.961,midday)
  const index=stops.findIndex(([altitude])=>key<=altitude)
  const end=stops[Math.max(index,1)],start=stops[Math.max(index-1,0)]
  const blend=clamp((key-start[0])/(end[0]-start[0]))
  for(let j=0;j<names.length;j++){
    const color=u[names[j]].value
    color.copy(start[j+1]).lerp(end[j+1],blend)
    color.lerp(cover[j],f.day*clamp(overcast*.88+.151*haze))
    color.lerp(afterglow[j],gap)
    color.lerp(storm[j],f.day*squall)
    color.lerp(frost[j],f.day*clamp(snow+.126*g.packSnow))
    color.multiplyScalar(1+(1-f.day)*(.138*moonlight-.14*squall))
  }
  // Precompute the two ends of the diffuse gradient once per view.
  // Snow returns cool skylight to downward faces. Wet ground absorbs
  // bounce, while low sunlight warms the horizon-facing fill.
  const ground=u.groundFill.value,sky=u.skyFill.value
  const ice=clamp(g.packSnow||0)*(1-above)
  const damp=clamp(g.wet||0)*(1-ice)
  ground.set(mix(.181*.761,.424,day),mix(.258*.761,.366,day),mix(.366*.761,.411,day))
  sky.set(mix(.181*1.182,.69,day),mix(.258*1.182,.803,day),mix(.366*1.182,.92,day))
  sky.lerp(u.horizon.value,.19*twilight).multiplyScalar(1-.14*squall)
  // Soft, twice-scattered light under a coloured bank. Keep the direct
  // light and extinction tied to the simulated cloud, rain and mist.
  sky.addScaledVector(afterglow[2],gap*.104)
  ground.addScaledVector(afterglow[4],gap*.092)
  ground.lerp(sky,.46*ice).multiplyScalar(1-.17*damp)
  // Keep the original street-level extinction. Lift only the local
  // mist above the slowly varying terrain datum, never rain or darkness.
  u.lowMist.value.set(f.elevation+2.5,.0082*haze)
  u.fog.value=.00273+rain*.00681+(1-day)*.00495+haze*.0137+squall*.00355
  return f
}

// Only the few lamps still receiving power scatter light in the mist.
// A single, depth-tested batch also draws in the reflection camera.
export class LampHalos extends Points{
  constructor(uniforms){
    const geometry=new BufferGeometry()
    geometry.setAttribute('position',new BufferAttribute(new Float32Array(64*3),3).setUsage(DynamicDrawUsage))
    geometry.setAttribute('marine',new BufferAttribute(new Float32Array(64),1).setUsage(DynamicDrawUsage))
    super(geometry,new ShaderMaterial({uniforms,transparent:true,blending:AdditiveBlending,depthWrite:false,
      vertexShader:`
      uniform float day,screenHeight,mistLevel,rain,fog;
      attribute float marine;
      varying float intensity;
      void main(){
        vec4 p=viewMatrix*vec4(position,1.);
        float d=length(p.xyz);
        float damp=.54*rain+.72*mistLevel;
        float fade=1.-smoothstep(88.,138.,d);
        float spread=1.67+damp;
        if(marine>.5){
          // Place the scattering just in front of the lantern housing.
          // Depth testing still hides it behind headlands and buildings.
          fade=1.-smoothstep(203.,267.,d);
          spread=7.37+2.7*damp;
          p.xyz*=1.-min(.71,1.84/max(.1,d));
        }
        if(marine<0.){
          // Small shielded fittings get a soft nimbus below the hood.
          spread=.51+.61*damp;
          fade=-marine*(.23+.34*damp);
          p.xyz*=1.-min(.26,.124/max(.1,d));
        }
        intensity=fade*(1.-smoothstep(.14,.69,day))*exp(-d*fog*mix(.39,.18,max(.0,marine)))*(.67+damp);
        gl_Position=projectionMatrix*p;
        gl_PointSize=clamp(screenHeight*projectionMatrix[1][1]*spread/max(1.,-p.z),9.,192.);
      }`,
      fragmentShader:`
      varying float intensity;
      void main(){
        float r=length(gl_PointCoord-.5);
        float amber=exp(-r*9.2)*(1.-smoothstep(.3,.49,r));
        float hot=1.-smoothstep(.019,.081,r);
        vec3 glow=vec3(1.,.469,.151)*amber*.51+vec3(1.,.86,.532)*hot;
        gl_FragColor=vec4(glow,intensity);
      }`}))
    this.frustumCulled=false
    this.layers.enable(2)
  }
  sync(tiles,p,origin,pool){
    const {position:pos,marine}=this.geometry.attributes
    let count=0,tail=pos.count-1
    if(this.material.uniforms.day.value<.69){
      for(const {d,group} of tiles.values()){
        if(!group.visible)continue
        for(const l of d.lights){
          if(count===pos.count&&!l.marine)continue
          if(l.kind!=='lamp'||dist2(l.p,p)>(l.marine?267:138)**2)continue
          // A busy road may fill the batch before the harbour sector
          // arrives. Replace street slots before hiding a watch.
          if(count===pos.count){
            while(tail>=0&&marine.getX(tail))tail--
            if(tail<0)break
          }
          const i=count<pos.count?count++:tail--
          pos.setXYZ(i,l.p[0]-origin[0],l.y-.046,l.p[1]-origin[1])
          marine.setX(i,l.marine?1:0)
        }
      }
    }
    // Unused points can light the brass shades on a shop or a house.
    // Street and harbour lights retain first claim on the full budget.
    if(pool&&this.material.uniforms.day.value<.69&&count<pos.count){
      const energy=this.material.uniforms.pools.value
      for(let i=0;i<pool.slots.length&&count<pos.count;i++){
        const l=pool.slots[i].lamp
        if(!l||!energy[i].w)continue
        if(l.kind==='porch'&&l.out){
          pos.setXYZ(count,energy[i].x,l.y-.021,energy[i].z)
          marine.setX(count++,-energy[i].w)
          continue
        }
        if(l.kind!=='fascia'||count+1>=pos.count)continue
        const dx=l.out[1]*l.gap,dz=-l.out[0]*l.gap
        for(let j=-1;j<=1;j+=2){
          pos.setXYZ(count,energy[i].x+j*dx,l.y-.021,energy[i].z+j*dz)
          marine.setX(count++,-energy[i].w)
        }
      }
    }
    this.visible=count>0
    if(this.visible){pos.needsUpdate=true;marine.needsUpdate=true}
    this.geometry.setDrawRange(0,count)
  }
}
