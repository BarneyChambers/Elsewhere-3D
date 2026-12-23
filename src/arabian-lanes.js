import {at,scale} from './geo.js'
import {domestic} from './plots.js'
import {T} from './surfaces.js'
import {stoneWindow} from './arabian-hills.js'

const sides=[-1,1]

// A secondary street can face the back or the end of a house. Fit one
// upper window, keeping the full width of its sash clear. Leave the outer
// piers for rain pipes and at least half the gap for the opposite house.
export function laneWindow(tile,f,a,w,finish){
  const {quarter,seed}=a,{q,u,front,facing,index,levels,cols,len,gap,y,dy}=w
  if(!index||front||facing>.45||levels<2||gap<1.086||w.dock)return
  const port=quarter.district==='coastal'
  if(quarter.region!=='ar'||!port&&!finish.hill&&quarter.district!=='courts')return
  if(!w.home&&(!w.store||!domestic.has(f.tags.building)))return
  const phase=(seed>>>7)+index,level=!finish.hill&&levels>3&&phase%4===2?2:1
  // Bring a carved return towards the street end of an exposed flank.
  const flank=finish.hill&&facing>-.45&&cols>2
  const column=flank?(index===1?1:cols-2):cols>2?1+phase%(cols-2):phase%cols
  const o=w.windows.find(o=>o.level===level&&o.k===column)
  if(!o||o.retail)return
  if(finish.hill)return stoneWindow(tile,a,w,o,finish.stone)
  const {x,base,h}=o,{glaze,earth,cold,modern,stone}=finish
  const r=o.w*.5,room=Math.min(x-.404,len-x-.404,len/cols*.5-.178)-r
  const head=base+h,limit=Math.min(w.top-.456,y+dy*(level+1)-.192)
  if(room<.143||head+.272>limit)return
  const height=Math.min(head+(port?.379:.329),limit-.068)
  const d=Math.min(gap*.45,(port?.669:cold?.389:.529)+.046*(phase%3))
  const back=r+Math.min(room,port?.352:.113),tip=r+Math.min(room,port?.164:.226)
  const timber=port||cold,clay=earth&&!timber,wood=port&&phase%3===1?glaze:finish.wood
  const frame=timber?wood:stone,shade=scale(frame,.673),edge=timber?scale(wood,1.531):glaze
  const b=base-(port?.421:cold?.294:.182),span=2*tip
  const m=tile.base,n=tile.near
  const point=(s,outer,h)=>at(q(x+s*(outer?tip:back),outer?d:0),h)

  // Deep coastal window seats taper towards the lane. Inland houses use
  // a flared sun hood with inclined screens shielding the oblique view.
  for(const s of sides){
    const foot=q(x+s*back),end=q(x+s*tip,d)
    m.quad(at(foot,b),at(end,b),at(end,height),at(foot,height+.065),
      wood,cold?T.louver:T.screen,Math.ceil(d/.167),cold?1:11)
    m.panel(q(x+s*(tip+r)*.5,d+.009),u,b,tip-r,height-b,frame,timber?T.woodwork:T.ashlar)
    n.tri(at(foot,b-.198),at(foot,b),at(end,b),shade,timber?T.wood:T.ashlar)
  }
  m.quad(point(-1,false,height+.065),point(1,false,height+.065),point(1,true,height),
    point(-1,true,height),frame,timber?T.boards:T.slab,span,d)
  n.quad(point(-1,true,b),point(1,true,b),point(1,false,b),point(-1,false,b),shade,T.boards,span,d)
  m.panel(q(x,d),u,b,span,base-b,frame,timber?T.boards:T.ashlar)
  m.panel(q(x,d),u,head,span,height-head,clay?stone:wood,clay?T.arch:port?T.screen:T.fret,
    clay?1:Math.ceil(span/.219),port?2:1)
  n.panel(q(x,d+.021),u,height-.061,span+.038,.067,edge,timber?T.woodwork:T.ashlar)
  if(port||cold){
    n.panel(q(x,d+.017),u,b+.036,o.w,base-b-.077,edge,cold?T.fret:T.azulejo,Math.ceil(o.w/.171),cold?1:2)
  }else{
    if(clay)n.panel(q(x,d-.018),u,head,span*.679,(height-head)*.682,wood,T.screen,9,1)
    n.panel(q(x,d+.021),u,b+.021,span,.124,glaze,T.azulejo,Math.ceil(span/.127),1)
  }
  return o
}
