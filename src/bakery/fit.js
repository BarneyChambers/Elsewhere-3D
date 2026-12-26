import {basis} from '../geo.js'

// Run after all the ordinary fittings, finds and stock addresses are fixed.
// The glass case still has its public stock and the shopkeeper's till. Its
// brass side box starts empty and has the same ownership rules as a fridge.
export function fitBakehouse(tile,room,grid){
  const pieces=room.fittings,shop=room.workplace
  if(shop?.kind!=='bakery'||room.ghost)return
  const plan=shop.bakehouse={cases:[]}
  const oven=pieces.find(f=>f.machine==='bakery')
  if(oven){
    // The control is on the aisle face, beyond the oven's own collision
    // line. Keep the body in the visibility query to block use from behind.
    plan.oven=basis(oven.p,oven.u)(0,oven.d/2+.113)
    tile.fixtures.push({id:room.id+'/oven',p:plan.oven,y:room.y+1.29,type:'stove',
      oven:true,u:oven.u,name:'Bake at the deck oven',room:room.id})
  }
  for(const f of pieces){
    if(f.type==='fridge')plan.fridge=f.p
    if(f.type==='displayCase')plan.cases.push(f.stock)
    if(f.hob!=null&&!f.waterJar)plan.hob=basis(f.p,f.u)(f.hob,0)
    if(f.sink!=null&&!f.waterJar)plan.tap=basis(f.p,f.u)(f.sink,0)
  }
  const cases=pieces.filter(f=>f.type==='displayCase')
  const front=cases.find(f=>f.counter)||cases[0]
  if(!front||!grid)return
  const reachable=f=>{
    if(grid.approach(f,.502))return true
    const aisle=grid.approach(f)
    return aisle&&grid.landing(aisle,basis(f.p,f.u)(.502,f.d/2+.09),f)
  }
  const counter=reachable(front)?front:cases.find(reachable)
  if(!counter)return
  plan.stock=counter.stock
  plan.drawer=room.id+'/breadBox'
  plan.p=basis(counter.p,counter.u)(.502,counter.d/2+.09)
  tile.loot(plan.drawer,plan.p,room.y+1.136,'food','Bread box',room.id,
    {fitting:'breadBox',u:counter.u,storage:true,capacity:6})
}
