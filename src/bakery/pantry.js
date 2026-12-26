import {recipeFor} from '../items.js'
import {craftStock} from '../craft-plan.js'
import {coolingCredit} from '../household.js'
import {dist2} from '../geo.js'
import {breakfast,covered,spoiled} from './stock.js'

// Reserve one of each for the tray before quoting the next recipe. A
// two-loaf bake can supply both breakfast and a slice of olive toast.
// The same last bag of flour cannot pay for two different batches.
function shortage(g,menu,state){
  const needed={},wallet={},conflicts={},alternatives={}
  const count=id=>wallet[id]??=craftStock(g,id)
  for(const [i,id] of menu.entries()){
    if(state&1<<i)continue
    if(count(id)){
      wallet[id]--
      continue
    }
    alternatives[id]=1
    const r=recipeFor(id,g)
    for(const [k,n] of Object.entries(r.cost)){
      const have=count(k)
      if(n>have){
        needed[k]=(needed[k]||0)+n-have
        if(have<craftStock(g,k))conflicts[k]=needed[k]
      }
      wallet[k]=Math.max(0,have-n)
    }
    wallet[id]=r.n-1
  }
  return {needed,conflicts,alternatives}
}

// Nearby is a spatial query only. Use the opened cache, never a preview
// roll, shop projection, or a different floor's refrigerated supplies.
export function pantry(g,state){
  if(state&covered||(state&7)===7||!g.room?.workplace?.bakehouse?.drawer)return
  const room=g.room,plan=room.workplace.bakehouse,menu=breakfast(room)
  const {needed,conflicts,alternatives}=shortage(g,menu,state)
  const wants={...needed,...alternatives}
  const places=[]
  if(Object.keys(wants).length){
    const radius=g.serverReplica||g.coopWorld?6:36
    const sources=g.space.nearby(g.p,'containers',radius,room)
      .filter(f=>f.room===room.id&&f.fitting&&Object.hasOwn(g.cache,f.id))
      .sort((a,b)=>dist2(a.p,g.p)-dist2(b.p,g.p))
    for(const f of sources){
      const bag=g.cache[f.id],dates=g.storedExpiry?.[f.id]
      const now=g.clock-(f.fitting==='fridge'?coolingCredit(g,f.id):0)
      let list
      for(const k in wants){
        if(!wants[k]||!bag[k])continue
        const reserved=f.id===plan.drawer&&menu.includes(k)?1:0
        const n=Math.min(wants[k],bag[k]-spoiled(bag[k],dates?.[k],now)-reserved)
        if(n<=0)continue
        list??={}
        list[k]=n
        wants[k]-=n
      }
      if(list)places.push({f,list})
      if(places.length===3)break
    }
  }
  return {places,needed,conflicts}
}
