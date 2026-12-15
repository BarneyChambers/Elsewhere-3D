import {clamp} from './geo.js'

// Positions in vehicle space, +X forward. The first four parameters
// move the two overhangs, bonnet and crown. The last four set the
// original roof height, front and rear rake, and shoulder width.
// Mirror these few functions in GLSL below. This also lets an occasional
// roof or accessory query use the exact shape without reading GPU data.
function ramp(a,b,t){
  const u=clamp((t-a)/(b-a))
  return u*u*(3-2*u)
}
export function bodyPoint(shape,x,y,z=0){
  if(!shape)return [x,y,z]
  const [nose,tail,lift,crown,top,rake,sweep,flare]=shape
  const roof=ramp(top-.49,top,y)
  const hood=ramp(.86,1.98,x)*ramp(.41,.93,y)*(1-roof)
  const start=ramp(1.73,2.24,Math.abs(x))
  const edge=ramp(-.56,.37,x)
  return [
    x+(x<0?-tail:nose)*start+roof*(rake*edge+sweep*(1-edge)),
    y+roof*crown+lift*hood,
    z+flare*Math.sign(z)*ramp(.35,.74,Math.abs(z))*ramp(.35,.77,y)
  ]
}
export const styleVertex=`
#if defined(USE_INSTANCING) && (defined(VEHICLE) || defined(COACH) || defined(VEHICLE_DEPTH))
 attribute vec4 bodyEnds,bodyRoof;
 void shapeBody(inout vec3 p,vec3 q){
   float roof=smoothstep(bodyRoof.x-.49,bodyRoof.x,q.y);
   float hood=smoothstep(.86,1.98,q.x)*smoothstep(.41,.93,q.y)*(1.-roof);
   float edge=smoothstep(-.56,.37,q.x);
   p.x+=(q.x<0.?-bodyEnds.y:bodyEnds.x)*smoothstep(1.73,2.24,abs(q.x));
   p.x+=roof*mix(bodyRoof.z,bodyRoof.y,edge);
   p.y+=roof*bodyEnds.w+hood*bodyEnds.z;
   p.z+=bodyRoof.w*sign(q.z)*smoothstep(.35,.74,abs(q.z))*smoothstep(.35,.77,q.y);
 }
#endif
`
