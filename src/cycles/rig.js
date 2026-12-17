// Exhaust mounting points also support a bike laid on this side.
// Keep these measurements available without building the engine mesh.
export function exhaustFit(p){
  const high=p.kit.exhaust==='High',short=p.kit.exhaust==='Short'
  const solo=p.old||p.offroad||p.form==='cub'
  const x=p.seatX+(p.step&&p.electric?-.176:p.cruiser?.289:p.old?.174:.188)
  const y=p.old?.326:p.offroad?Math.max(.337,p.seat-.497):p.step?.298:Math.max(.318,p.seat-.472)
  const z=Math.max(p.width*.5+.079,solo?.147:.189)
  const wide=solo?.044:p.sport?.069:.051
  const tipX=short?p.rear+.214:p.rear-(p.cruiser?.216:.056)
  const tipY=high?p.seat-.023:short?y+.123:p.cruiser?y-.031:y+.206
  return {x,y,z,wide,tipX,tipY,solo}
}
// Actual centre joint of the handlebars, also used as a lifting point.
export function barCentre(p){
  const {kit,head,barX:x,barY:y}=p
  const raised=kit.bars==='Riser'||kit.bars==='Tall',drop=kit.bars==='Drop',swept=kit.bars==='Swept'
  const link=kit.bars==='Tall'?.375:raised?.109:swept?.047:.015
  return [p.cruiser?head[0]-.036:x+(swept?.126:drop?-.078:p.low?.044:.036),
    kit.bars==='Tall'?head[1]+.031:y-link,0]
}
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
