import {add,dist2,dot,sub} from './geo.js'
import {breach} from './raid-contact.js'
import {armed} from './raider-tactics.js'
import {raiderFooting} from './raider-route.js'
import {legs} from './injury.js'

// One guard covers the withdrawal. Prefer someone still at home with a
// clear route to the porch. Leave a second watch inside whenever possible.
function relief(g,group,site,scout,contact){
  let cover,score=Infinity,count=0
  for(const b of group.members){
    if(b===scout||!armed(b))continue
    count++
    const cost=dist2(b.p,site.p)+(b.role==='leader'?64:0)+(b.missing&legs?100:0)+(b.reload?16:0)
    if(cost<score){cover=b;score=cost}
  }
  const point={p:contact.p.slice(),y:contact.y}
  const order={scout,cover,point,until:g.time+6}
  if(!cover)return order
  const {u,out}=site.door
  const side=dot(sub(point.p,site.p),u)<0?-1:1
  // Step to the side of the retreat lane, not into the returning guard.
  for(const advance of count>1?[3.3,1.76,-1.44]:[-1.44])for(const k of [side,-side]){
    const p=add(add(site.p,out,advance),u,k*(advance>0?2.16:.84))
    const y=raiderFooting(g,p,site.y)
    if(y==null||group.members.some(b=>b!==cover&&b.hp>0&&dist2(b.p,p)<.8**2))continue
    if(advance<0&&g.space.room(p,y)!==site.room)continue
    order.goal={p,y,open:true}
    return order
  }
  return order
}

// Resolve contact before giving orders. Whether the scout or the reserve
// was inserted first must not grant a free volley through a bystander.
export function defend(g,group,site){
  const call=group.relief
  if(call&&(call.until<=g.time||!call.scout.hp||call.cover&&!armed(call.cover)))group.relief=null
  if(!g.enemies.length)return
  let contacts
  for(const a of group.members){
    if(!armed(a)||a.stun)continue
    const z=breach(g,group,a)
    if(!z)continue
    if(!contacts)contacts=new Map()
    contacts.set(a,z)
    if(dist2(a.p,z.p)>4.9**2||g.space.room(a.p,a.y)===site.room)continue
    if(!group.relief)group.relief=relief(g,group,site,a,z)
    else if(group.relief.scout===a){
      group.relief.until=g.time+5.4
      group.relief.point={p:z.p.slice(),y:z.y}
    }
  }
  return contacts
}
