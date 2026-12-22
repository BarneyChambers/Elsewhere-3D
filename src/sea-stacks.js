import {add,at,clamp,dir,dot,hash,lerp,random,sub,TAU} from './geo.js'

// A stack keeps the survey's footprint at the waterline. Its upper beds
// fracture along one of three joints in the old headland. Use the same
// broken edges for the horizon, so a needle never turns into a flat mesa.
export function seaStack(f,seed){
  const {centre,height,radius}=f.isle
  const r=random(hash(f.id,seed)),lean=dir(r(0,TAU))
  const teeth=f.p.map(()=>r(-.13,.09))
  // Preserve the original contact ring, including its small lean into
  // the swell. Its vertices also anchor swimming collisions and foam.
  function foot(h,w){
    return f.p.map((q,i)=>at(lerp(add(centre,lean,h*.066),add(q,lean,h*.066),
      w+teeth[i]*(h/height)),h+r(-.19,.19)))
  }
  const rings=[foot(-1,1.07),foot(.8,1)]
  const order=Number(f.id.split('/').at(-1))
  // The outer remnants fracture along a different strike.
  const form=order<3?order:r.int(0,2)
  const axis=dir(order<3?r(1.1,2.02):r(0,TAU)),offset=r(.04,.22)
  const side=f.p.map(q=>clamp(dot(sub(q,centre),axis)/radius,-1,1))
  const notch=r(1.83,3.36),dip=r(.07,.16)
  // Water attacks the exposed side more deeply. The sheltered side
  // can run almost vertically into the sea without a continuous collar.
  const tide=dir(r(0,TAU))
  const cut=f.p.map(q=>clamp(.4+dot(sub(q,centre),tide)/radius))
  function layer(level,span,drift,tilt=0){
    const ring=f.p.map((q,i)=>{
      const t=side[i],h=level(i,t)
      const centreline=add(centre,axis,radius*drift)
      const ledge=lerp(centreline,add(q,axis,radius*drift),span(i,t)+teeth[i]*.65)
      return at(ledge,h+tilt*t+r(-.13,.13))
    })
    rings.push(ring)
  }
  layer(i=>notch+cut[i]*.72,i=>.97-cut[i]*.19,0)
  const cap=height*(1-dip*.55)
  let summit
  if(form===0){
    // Broad, tilted cap with one side sheared off at a lower shelf.
    layer(()=>height*.34,(i,t)=>.98-.1*cut[i]-.09*t,.04)
    layer((i,t)=>height*(.59-.13*t),()=>.88,-.05)
    layer((i,t)=>height*(.79-.17*t),(i,t)=>.78-.2*t,-.11)
    layer((i,t)=>cap-height*.16*t,(i,t)=>.72-.19*t,-.12)
    summit=at(add(centre,axis,-.12*radius),cap+.09)
  }else if(form===1){
    // A thin remnant survives above the shoulder on the lee side.
    layer(()=>height*.29,(i,t)=>.93+.08*t,.03)
    layer((i,t)=>height*(.49+.12*t),(i,t)=>.78+.13*t,offset)
    layer((i,t)=>height*(.62+.14*t),(i,t)=>.44+.09*t,.29)
    layer((i,t)=>height*(.92+.045*t),()=>.29,.39)
    summit=at(add(centre,axis,.46*radius),height-.01)
  }else{
    // A fault cuts across the crown. The narrow saddle between the
    // surviving fins reads from either side of the cape.
    layer(()=>height*.28,(i,t)=>.95+.05*t,0)
    layer(()=>height*.53,(i,t)=>.85-.08*t,-.02)
    layer((i,t)=>height*(.61+.16*Math.abs(t)),()=>.79,-.04)
    layer((i,t)=>height*(.71+.23*Math.min(1,Math.abs(t)*1.74)-.068*t),()=>.65,-.03)
    summit=at(add(centre,axis,-.03*radius),height*.68)
  }
  return {rings,summit}
}
