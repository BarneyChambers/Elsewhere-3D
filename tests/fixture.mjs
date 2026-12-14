import {Game} from '../src/game.js'
import {SIZE,GRID,tileKey} from '../src/geo.js'
export const input={w:false,a:false,s:false,d:false,jump:false,looking:false,hit:false,slow:false,run:false}
export function flat(i=0,j=0,solids=[]){
  return {key:tileKey(i,j),origin:[SIZE*i,SIZE*j],heights:new Float32Array((GRID+1)**2),features:[],
    rooms:[],solids,doors:[],spawns:[],containers:[],fixtures:[],vehicles:[],wrecks:[]}
}
export function world(options={},tile=flat()){
  const g=new Game({seed:'Unit',town:'Field',p:[0,0],centre:[0,0],yaw:0},options)
  g.integrate(tile)
  return g
}
export function advance(g,duration,controls={},rate=60){
  const keys={...input,...controls}
  for(let i=0;i<Math.round(duration*rate);i++)g.update(1/rate,keys)
}

