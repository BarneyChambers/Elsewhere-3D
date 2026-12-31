import {Game} from '../src/game.js'
import {SIZE,GRID,tileKey} from '../src/geo.js'
export const input={w:false,a:false,s:false,d:false,jump:false,looking:false,hit:false,slow:false,run:false}
// 169 kg in eight pockets. Keep room for four new stacks when testing
// whether the last kilogram of a starter pack can take an exchange.
export const heavyCargo=Object.freeze({found_eodSuit:7,found_spaceSuit:1})
export function flat(i=0,j=0,solids=[]){
  return {key:tileKey(i,j),origin:[SIZE*i,SIZE*j],heights:new Float32Array((GRID+1)**2),features:[],
    rooms:[],solids,doors:[],spawns:[],containers:[],fixtures:[],vehicles:[],wrecks:[]}
}
export function world(options={},tile=flat()){
  // This long-standing sandbox fixture exercises the full playtest rack.
  // Release defaults are exercised directly without this helper.
  const g=new Game({seed:'Unit',town:'Field',p:[0,0],centre:[0,0],yaw:0},{testKit:true,...options})
  g.integrate(tile)
  return g
}
export function aimAt(g,p,y){
  const x=p[0]-g.p[0],z=p[1]-g.p[1]
  g.camYaw=Math.atan2(x,-z)
  g.pitch=Math.atan2(g.y+(g.crouch?.91:1.23)-y,Math.hypot(x,z))
  g.updateContext()
}
export function advance(g,duration,controls={},rate=60){
  const keys={...input,...controls}
  for(let i=0;i<Math.round(duration*rate);i++)g.update(1/rate,keys)
}

