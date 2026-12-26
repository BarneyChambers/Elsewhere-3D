import {add,dist2,facing,heading} from '../geo.js'
import {planCamp,matchesCamp,campRequest,campDistance} from '../camp-plan.js'
import {campContact} from '../camp-contact.js'
import {markGround} from '../map-return.js'
import {groundSearch} from '../ground-search.js'
import {groundSketch} from '../ground-sketch.js'
import {items} from '../items.js'
import {button,esc} from '../icons.js'
import {keyName} from '../key-bindings.js'

const kits=['bedroll','fire','coldFire','collector','plot','stash','snare']
export const surveyKit=(g,k)=>g.mode==='survival'&&!g.serverReplica&&!g.dead&&!g.benchmark&&
  kits.includes(k)&&g.bag[k]>0
const packed=g=>kits.filter(k=>surveyKit(g,k))
const reason=g=>g.swimming?'Climb onto the bank first.':g.room?'Step outside to look for a campsite.':
  g.driving||g.board||g.passenger||g.helm||g.pilot||g.flight||g.seat||g.support||g.air||g.interaction||
  g.trainTrip||g.vault||g.descent?'Stand on the ground outside.':''

export function campSurvey(g,type){
  if(!surveyKit(g,type)||reason(g))return
  function check(v){
    const turns=[0]
    if(type==='bedroll'){
      // Lay the long edge across the fall line. The chosen angle must
      // still be reachable with exactly the usual 15 degree rotations.
      const p=add(v.p,facing(v.camYaw),campDistance)
      const h=(x,z)=>v.space.ground(add(p,[x,z],.46),v.y)
      const slope=[h(1,0)-h(-1,0),h(0,1)-h(0,-1)]
      if(Math.hypot(...slope)>.065){
        const angle=Math.round((heading(slope)-v.camYaw)*12/Math.PI)
        const t=(angle%12+12)%12
        if(t)turns.push(t)
      }
    }
    if(['bedroll','plot','stash'].includes(type))turns.push(6,3,9)
    for(const t of turns){
      const site=planCamp(v,type,t)
      if(site.reason||v.space.room(site.p,site.y)||!campContact(v,site))continue
      if(g.postRun?.posts.some(s=>dist2(s.p,site.p)<(Math.max(site.w,site.d)/2+.49)**2))continue
      return site
    }
  }
  return groundSearch(g,g.camYaw,check,v=>!g.enemies.some(z=>z.hp>0&&dist2(z.p,v.p)<9**2))
}

// A preview may rotate a kit. Only the ordinary placement flow may
// take it out of the bag, and the host still checks the final position.
export function useCampSurvey(app,action){
  const g=app.game,plan=app.data?.groundPlan,type=plan?.site.type
  if(!plan||!surveyKit(g,type)||reason(g)||dist2(plan.points[0],g.p)>.01**2)return false
  const v=Object.assign(Object.create(g),{p:plan.p,y:plan.y,camYaw:plan.yaw})
  const fresh=planCamp(v,type,plan.site.turn)
  if(!matchesCamp(fresh,campRequest(plan.site))||!campContact(v,fresh)||
    g.enemies.some(z=>z.hp>0&&dist2(z.p,v.p)<9**2))return false
  if(action==='guide'&&plan.metres){
    if(!markGround(g,plan,'camp'))return false
    app.show('map')
    return true
  }
  if(action!=='preview'||plan.metres||Math.abs(g.y-plan.y)>.025)return false
  const before=g.camYaw
  g.camYaw=plan.yaw
  if(app.startPlacement(type,undefined,plan.site.turn))return true
  g.camYaw=before
  return false
}

export function campSearchPanel(g,data){
  const list=packed(g)
  if(!list.length)return ''
  const type=data?.groundKit
  const links='<div class="campSearchLinks">'+list.map(k=>
    button('campSite:'+k,items[k].name,'path',k===type?'active':'')).join('')+'</div>'
  if(!list.includes(type))return '<div class="campSearch"><h3>Find a campsite</h3>'+links+'</div>'
  const plan=data.groundPlan
  const result=!plan?'<p role="status">'+esc(reason(g)||'No clear spot on these short walks. Move away from steep banks, obstacles and nearby infected, then check again.')+'</p>':
    groundSketch(g,plan,true)+(plan.metres?
      '<p>Follow the trail, then check your kit again. '+(g.marker?'Your current waypoint moves to Return trips.':'')+'</p>'+
      button('campSite:guide','Guide me there','path','primary'):
      '<p>Rotate with '+esc(keyName('turn'))+' or use '+esc(keyName('place'))+' to place. Cancel to keep your kit.</p>'+
      button('campSite:preview','Preview on the ground','camp','primary'))
  return '<section class="groundReadout" tabindex="-1" aria-label="Campsite">'+
    '<div><h3>'+esc(items[type].name)+'</h3>'+result+'</div><div><h3>In your pack</h3>'+links+
    '<p>'+esc(items[type].note||'Choose a clear site before placing camp gear.')+'</p>'+
    button('campSite:close','Back to workbench','back')+'</div></section>'
}
