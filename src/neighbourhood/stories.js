import {dist2,dot,normal,sub} from '../geo.js'
import {markedPicture} from '../interior-art.js'
import {phrase} from '../message-format.js'
import {skills} from '../items.js'
import {editions} from './editions.js'
import {destination,finished,nextEdition,storyAt} from './records.js'
import {imprint,otherImprint} from './streets.js'

function readable(g){
  return g.room&&!g.room.level&&!g.benchmark&&g.mode!=='horde'&&!g.flight&&!g.swimming&&
    !g.board&&!g.seat&&!g.air&&!g.driving&&!g.dead&&Math.abs(g.y-g.room.y)<.38
}

function visible(g,plate){
  return g.space.cast(g.p,g.y+(g.crouch?.93:1.32),plate.p,plate.y,.014)>.994
}

// A quiet mark on a reachable, unexamined fold. Turn it off once the
// reader has this fragment, then bring it back for the return visit.
export function pictureHint(g){
  if(!readable(g))return
  const plate=markedPicture(g.room)
  if(!plate||dist2(g.p,plate.p)>8**2)return
  const story=storyAt(g,g.room.id)
  if(story?finished(story)||destination(story).id!==g.room.id:!nextEdition(g,g.room))return
  if(visible(g,plate)&&(!g.aim||g.space.cast(g.aim.p,g.aim.y,plate.p,plate.y,.012)>=.994))return plate
}

function pointedAt(view,plate){
  const [x,dy,z]=view.axis,axis=normal(plate.u)
  const rate=x*axis[0]+z*axis[1]
  if(rate>-.04)return false
  const delta=sub(plate.p,view.p),t=dot(delta,axis)/rate
  return t>0&&Math.abs(view.y+dy*t-plate.y)<.63&&
    Math.abs(dot([delta[0]-x*t,delta[1]-z*t],plate.u))<plate.w/2+.06
}

export function offerPicture(g,view,choices){
  if(!readable(g))return
  const room=g.room,plate=markedPicture(room)
  if(!plate)return
  const d=Math.sqrt(dist2(g.p,plate.p))
  if(d>2.65||dot(sub(g.p,plate.p),normal(plate.u))<.04)return
  const aim=pointedAt(view,plate)
  if(!aim){
    // Never turn a lone side offer (e.g. the last bag) into a multi-pick
    // without a default. Only allow a soft aim in an otherwise empty view.
    if(choices.length)return
    const [x,z]=sub(plate.p,view.p),h=plate.y-view.y
    if(x*view.axis[0]+h*view.axis[1]+z*view.axis[2]<.89*Math.hypot(x,h,z))return
  }
  if(!visible(g,plate)||g.space.cast(view.p,view.y,plate.p,plate.y,.012)<.994)return
  const s=storyAt(g,room.id)
  const add=(step,label,score=0)=>{
    const id=room.id+'/corner/'+(s?s.id+'/'+s.stage:'new')+'/'+step
    const item={id,p:plate.p,y:plate.y,room:room.id,step}
    // Aiming at a switch, door, seat or bag wins even if it occupies the
    // same part of the screen. Both deductions are deliberate side picks.
    choices.push({item,action:'corner',label,tier:score?4:3,score:d+score,d})
  }
  if(!s){
    add('open',nextEdition(g,room)?phrase('corner.read','Read gold corner'):phrase('corner.view','View picture label'))
  }else if(s.stage===0&&destination(s).id===room.id){
    add('clue',s.to?phrase('corner.match','Read matching corner'):phrase('corner.fold','Lift the paper fold'))
  }else if(s.stage===1&&s.from.id===room.id){
    add('review',phrase('corner.compare','Compare the two slips'))
    for(const [i,{answer}] of editions[s.id].copies.entries())
      add(i,phrase('corner.answer','Choose · {answer}',{answer}),i+1)
  }else if(s.stage===2&&s.to?.id===room.id){
    add('seal',phrase('corner.seal','Take a rubbing'))
  }else add('review',phrase('corner.review','Reread gold corner'))
}

function progress(g,item,s){
  const step=item.step,room=g.room
  if(!s){
    const next=nextEdition(g,room)
    if(!next||step!=='open')return
    const from=imprint(room,markedPicture(room)),to=otherImprint(g,room)
    const story={...next,from,...to&&{to},minute:Math.floor(g.clock),stage:0}
    const book=g.localStories??=[]
    book.push(story)
    return phrase('corner.log.open','Found {title} at {place}.',{title:editions[next.id].title,place:from.name})
  }
  if(destination(s).id!==room.id)return
  const {title,skill}=editions[s.id]
  if(step==='clue'&&s.stage===0){
    s.stage=1
    return phrase('corner.log.clue','Compared both halves of {title}.',{title})
  }
  if((step===0||step===1)&&s.stage===1){
    if(step!==s.edition){
      if(!s.hint){s.hint=true;g.onSave()}
      return
    }
    s.stage=2
    g.mood=Math.min(100,g.mood+8)
    g.wellbeing.stress=Math.max(0,g.wellbeing.stress-10)
    return phrase('corner.log.solved','Restored {title} at {place}.',{title,place:s.from.name})
  }
  if(step==='seal'&&s.stage===2&&s.to){
    s.stage=3
    g.train(skill,5)
    return phrase('corner.log.sealed','Took a rubbing of {title} · {practice} practice.',{title,practice:skills[skill]})
  }
}

// Game.interact resolves this exact offer again, including for a touch on
// the journal page. A dedicated client can open the book but never predicts
// a site, an answer, a progression stage or a reward from its own tiles.
export function readPicture(g,item){
  const room=g.room
  if(room?.id!==item.room||!readable(g))return false
  if(!g.serverReplica){
    const note=progress(g,item,storyAt(g,room.id))
    if(note){
      g.log(note)
      g.onSave()
    }
  }
  g.updateContext()
  g.onPanel('journal',{group:'Finds',corner:room.id})
  return true
}
