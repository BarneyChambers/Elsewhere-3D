import {Game} from '../src/game.js'
import {basis} from '../src/geo.js'
import {flat} from './fixture.mjs'

export const station='highway/p0/-1/0~p0/0/0:45/stop/0/carpark'
export const config={seed:'Unit',mode:'explore',nonce:19}
export function pumps(brand=0,centre=[0,0],u=[1,0],id=station){
  return [-1,1].map(sign=>({station:id,brand,id:id+'/pump/'+sign,type:'garage',name:'Motor Service',
    centre,u,p:basis(centre,u)(sign*2.593,0),y:1.13,limit:3,reserve:120}))
}

export function forecourt({role='host',state,saved,bag,wreck,wall}={}){
  const d=flat()
  d.fixtures=pumps()
  if(wall)d.solids.push({a:[-1,-2],b:[-1,2],r:.06,y:0,h:3})
  if(wreck)d.wrecks.push({id:'wreck',p:[0,11],u:[0,-1],y:0,model:0})
  const [a,b]=d.fixtures
  const g=new Game({seed:config.seed,town:'Field',p:[0,0],centre:[0,0],yaw:0},
    {...config,saved,testKit:false})
  state?.bind(role,g)
  g.integrate(d)
  g.readyAtSpawn(!!saved)
  if(bag){g.bag={...bag};g.equip={}}
  return {g,a,b}
}

export function car(g,p=[0,0]){
  const v=g.vehicles.driver={id:'driver',type:'car',model:1,p,y:0,yaw:0,u:[0,-1],v:0,hp:45,fuel:60}
  g.cache['boot/driver']={}
  g.reindex()
  return v
}
