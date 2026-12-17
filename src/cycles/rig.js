// Full bike coordinates. The steering axis passes through the front hub
// and the head tube. Pedal platforms stay horizontal around the crank.
export function steerPoint(p,position,angle){
  const [u,v]=p.motion,[ax,ay]=p.hubFront
  const x=position[0]-ax,y=position[1]-ay,z=position[2]
  const c=Math.cos(angle),s=-Math.sin(angle),a=(1-c)*(u*x+v*y)
  return [ax+c*x+s*v*z+a*u,ay+c*y-s*u*z+a*v,c*z+s*(u*y-v*x)]
}
export function gripPoint(p,side,steer){
  const pt=[p.barX,p.barY,side*p.handleW]
  if(!p.cargoFork)return steerPoint(p,pt,steer)
  const x=p.barX-p.head[0],z=pt[2]
  return [p.head[0]+x*Math.cos(steer)-z*Math.sin(steer),p.barY,x*Math.sin(steer)+z*Math.cos(steer)]
}
export function footPoint(p,side,angle){
  const [x,y]=p.crank,r=p.pedal?p.crankLength*side:0
  return [x+Math.cos(angle)*r,y-Math.sin(angle)*r,side*p.pegZ]
}
export function wheelTurns(p,v,running){
  const dist=v.travel||0
  return [running?v.wheelAngle||0:0,(dist/p.fr)%(2*Math.PI),(dist/p.rr)%(2*Math.PI),v.crank??0]
}
