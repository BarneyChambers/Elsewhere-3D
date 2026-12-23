import {at,normal,inShape,segDist2,width,scale,centerBox,hits,street} from './geo.js'
import {T} from './mesh.js'
import {display} from './shop-display.js'
import {mural} from './frontage.js'

const iron=0x353b3b,cement=0xa9937d,steel=0x607272,ivory=0xe5cfa4,oak=0x82674b

// Test against the original ways and neighbours, even when this is the
// first building in a sector. A shared wall must stay a shared wall.
export function corridor(tile,f,q,x,w,d){
  if(!tile.blocks||!tile.paths)return false
  const bounds=centerBox(q(x,d*.5),w*.5+d+.5)
  const check=[]
  for(const sx of [-.5,0,.5])for(const z of [.26,d*.54,d])check.push(q(x+sx*w,z))
  for(const obstacle of tile.blocks){
    if(obstacle.id!==f.id&&!hits(bounds,obstacle.box))continue
    for(const p of check)if(inShape(p,obstacle))return false
  }
  for(const line of tile.paths){
    if(!hits(bounds,line.box)||line.tags.tunnel||line.tags.bridge)continue
    const r=width(line.tags)*.5+(street(line.tags)?.74:.28)
    const p=line.p
    for(let i=1;i<p.length;i++)for(const a of check)if(segDist2(a,p[i-1],p[i])<r*r)return false
  }
  return true
}
function billboard(tile,wall,brand){
  const {q,u,flip,len,top}=wall,m=tile.base,n=tile.near
  const w=Math.min(8.7,len*.62),h=w*.5,x=len*.5
  if(w<3.87)return
  const bottom=top+.42
  // Timber framed panel, raised from the parapet on angle brackets.
  m.box(q(x,-.24),bottom-.105,w+.21,h+.21,.176,iron,T.wood,u,true)
  mural(m,q(x,-.141),u,bottom,w,brand.index,flip)
  for(const b of [-.045,h+.045])m.box(q(x,-.14),bottom+b-.042,w+.16,.085,.066,brand.trim,T.metal,u)
  for(const dx of [-.421,0,.421]){
    const p=x+dx*w
    m.box(q(p,-.351),top-.061,.117,h+.589,.119,steel,T.metal,u,true)
    n.beam(at(q(p,-.356),bottom+h*.782),at(q(p,-1.95),top+.016),.078,iron,T.metal,4)
    n.beam(at(q(p,-.358),bottom+h+.016),at(q(p,.451),bottom+h+.169),.039,iron,T.metal)
    n.box(q(p,.456),bottom+h+.093,.371,.135,.234,steel,T.metal,u,true)
    n.box(q(p,.432),bottom+h+.085,.304,.017,.199,ivory,T.light,u,true)
  }
}
function safeBoard(tile,f,q,len){
  for(const j of [.21,.36,.5,.64,.79])for(const d of [.27,2.05]){
    const p=q(len*j,-d)
    if(!inShape(p,f))return false
  }
  return corridor(tile,f,q,len*.5,Math.min(len*.62,8.7),.55)
}

// A service shutter is a closed part of the wall, not a window covered
// with opaque geometry. Its two occupied bays don't get glass or holes.
function loadingBay(tile,f,wall,design){
  const {q,u,flip,len,y,cols,dy}=wall,m=tile.base,n=tile.near
  const {ink,rim,shop}=design,dx=len/cols
  const count=dx>=3.85?1:2
  if(cols<count+2||dy<2.97||!shop)return
  const first=Math.floor((cols-count)*.5),x=(first+count*.5)*dx
  const w=Math.min(4.44,dx*count-.6),h=Math.min(2.38,dy-.76)
  if(w<2.6||!corridor(tile,f,q,x,w+1.15,1.82))return
  const edge=w*.5+.137
  if([-edge,0,edge].some(a=>Math.abs(tile.h(q(x+a,1.09))-y)>.29))return
  const lower=y-.02
  m.box(q(x,.086),lower,w+.4,h+.12,.163,iron,T.metal,u)
  m.panel(q(x,.176),u,lower,w,h,scale(ink,1.21),T.shutter,1,h/.094)
  m.box(q(x,.215),lower+.035,w,.126,.108,steel,T.metal,u,true)
  n.box(q(x,.266),lower+.421,.397,.044,.14,iron,T.metal,u,true)
  n.panel(q(x,.181),u,lower+.58,w,.274,rim,T.shutter,1,.274/.094)
  for(const s of [-1,1]){
    const px=x+s*edge
    m.box(q(px,.211),lower-.037,.221,h+.211,.255,cement,T.concrete,u)
    n.box(q(px,.341),lower+.073,.137,.896,.034,iron,T.metal,u)
    for(let i=0;i<4;i++)n.box(q(px,.365),lower+.133+i*.211,.142,.107,.026,rim,T.metal,u)
    n.beam(at(q(px,.29),lower+h-.36),at(q(px,1.317),lower+h+.122),.043,iron,T.metal,4)
  }
  m.box(q(x,.239),lower+h-.043,w+.66,.234,.379,ink,T.metal,u,true)
  m.box(q(x,.86),lower+h+.157,w+1.04,.162,1.794,iron,T.seam,u,true)
  m.box(q(x,1.762),lower+h+.023,w+1.055,.313,.116,ink,T.metal,u,true)
  m.box(q(x,1.79),lower+h+.012,w+1.064,.061,.083,rim,T.metal,u)
  const lang=wall.lang||(wall.chinese?'zh':wall.medina?'ar':'en')
  const intake={zh:'收货口  ',ru:'ПРИЁМКА  ',ar:'استلام البضائع  '}[lang]||'GOODS IN    /    '
  tile.label(q(x,1.827),u,lower+h+.048,Math.min(w,2.68),.252,intake+'0'+(design.h%8+1),iron,flip,2)
  for(const j of [-1,1])n.box(q(x+j*w*.28,.596),lower+h+.101,.891,.059,.064,0xe8bf71,T.light,u,true)

  // The independent delivery container can be opened from the lane,
  // even if all the front windows have been boarded up.
  const offset=(design.h&4?1:-1)*(w*.5-.76)
  const p=q(x+offset,.915),ground=tile.h(p)
  const here=(r,d=0)=>q(x+offset+r,.915+d)
  const id=f.id+'/dispatch'
  m.box(p,ground-.085,1.314,.237,1.02,oak,T.wood,u,true)
  for(const j of [-1,1])n.box(here(.31*j,.514),ground+.046,.441,.061,.01,iron,T.wood,u)
  m.box(p,ground+.149,1.213,.689,.907,0xc09561,T.wood,u,true)
  for(const j of [-1,1]){
    n.box(here(.521*j),ground+.158,.112,.718,.943,oak,T.wood,u)
    n.box(here(.376*j),ground+.13,.041,.723,.928,steel,T.metal,u)
  }
  n.box(p,ground+.786,1.252,.065,.967,oak,T.wood,u,true)
  mural(m,here(0,.465),u,ground+.308,.677,shop.index,flip)
  tile.shadows.push([p,1.44,1.061,Math.atan2(u[1],u[0])])
  tile.obstacle(p,u,1.297,1.01,ground-.047,.931,id)
  tile.loot(id,p,ground+.889,shop.type,shop.crate,null,{place:shop.business,company:shop.index,fitting:'dispatch'})
  return {first,last:first+count}
}

function escapeStairs(tile,f,wall,design){
  const {q,u,flip,y,len,dy,levels,cols}=wall,m=tile.base,n=tile.near
  if(dy>4||levels<3||len<10.9||cols<4||!corridor(tile,f,q,len*.5,6.65,1.67))return
  const cx=len*.5,w=6.22,rail=design.family===2?steel:iron
  const side=j=>cx+j*2.58
  const last=Math.min(5,levels-1)
  const bar=(a,h,b,t,z=.95,s=.031,c=rail)=>n.beam(at(q(a,z),h),at(q(b,z),t),s,c,T.metal,4)
  // Ground access was pulled up. All brackets and landings start above
  // the head of a pedestrian and above the first row of window openings.
  for(let l=1;l<=last;l++){
    const base=y+dy*l+.047
    m.box(q(cx,.759),base-.153,w,.164,1.464,rail,T.metal,u,true)
    n.panel(q(cx,1.496),u,base,w,.942,rail,T.iron,Math.round(w/.134),1)
    n.box(q(cx,1.496),base+.908,w+.073,.065,.067,rail,T.metal,u)
    for(const s of [-1,1]){
      const x=cx+s*w*.5
      n.panel(q(x,.837),normal(u),base,1.34,.927,rail,T.iron,10,1)
      n.box(q(x,.813),base+.902,.072,.079,1.434,rail,T.metal,u)
      n.beam(at(q(x,.153),base-.543),at(q(x,1.344),base-.122),.065,rail,T.metal,4)
      m.box(q(x,1.473),base-.076,.096,l<last?dy+.161:1.09,.097,rail,T.metal,u)
    }
    if(l===last)break
    const a=side(l%2?1:-1),b=side(l%2?-1:1)
    for(const z of [.361,1.275]){
      m.beam(at(q(a,z),base-.054),at(q(b,z),base+dy-.054),.09,rail,T.metal,4)
      bar(a,base+.938,b,base+dy+.938,z)
      for(let j=0;j<=4;j++){
        const p=q(a+(b-a)*j/4,z)
        n.pole(p,base+dy*j/4,.966,.033,rail,T.metal,4)
      }
    }
    for(let j=1;j<16;j++)n.box(q(a+(b-a)*j/16,.811),base+dy*j/16-.05,.311,.052,.962,rail,T.metal,u,true)
  }
  for(const s of [-1,1])n.box(q(side(-flip)+s*.274,1.572),y+dy-.38,.049,1.964,.047,steel,T.metal,u)
  for(let i=0;i<8;i++)n.box(q(side(-flip),1.576),y+dy-.33+i*.259,.548,.041,.044,steel,T.metal,u)
}

function utilities(tile,wall,design){
  const {q,u,flip,y,len,cols}=wall,n=tile.near,x=len/cols
  if(cols<3||len<9.1)return
  const c=design.family===1?0x8a9287:0x766c5e
  n.box(q(x,.136),y+.72,.523,.716,.248,c,T.rust,u,true)
  n.box(q(x,.256),y+.754,.439,.639,.069,0x757c6e,T.metal,u,true)
  n.panel(q(x,.298),u,y+.83,.348,.211,iron,T.louver)
  n.beam(at(q(x,.292),y+1.235),at(q(x,.31),y+1.235),.098,iron,T.metal,8,.098,true)
  n.beam(at(q(x,.313),y+1.235),at(q(x,.32),y+1.235),.074,ivory,T.slab,8,.074,true)
  for(const a of [-1,1])n.pole(q(x+.106*a,.121),y-.096,.875,.038,steel,T.metal,6)
  n.beam(at(q(x,.326),y+1.235),at(q(x+.041*flip,.326),y+1.273),.01,iron,T.metal)
}

export function districtWall(tile,f,wall,design){
  const {family,ink,rim,h,shop}=design,{q,u,y,top,len,dy,cols,levels,front,i,mid,dw}=wall
  const m=tile.base,n=tile.near
  if(len<3.2)return
  const x=len*.5,course=family===2?iron:family===1?ink:cement
  const back=design.rear===i
  if(front&&shop)display(tile,f,wall,shop,corridor)
  const dock=back?loadingBay(tile,f,wall,design):undefined
  const standard=!wall.chinese&&!wall.medina&&!wall.works
  if(standard&&(levels>=2||design.industrial)){
    // Raised string courses turn the corners. Uprights sit on solid piers,
    // never through a doorway or the centre of a pane.
    m.box(q(x,.143),top-.396,len+.08,.171,.332,course,T.slab,u,true)
    n.box(q(x,.208),top-.468,len+.115,.081,.24,rim,T.concrete,u)
    if(family===1||family===0&&levels>2){
      m.box(q(x,0),top-.03,len+.113,.455,.32,course,T.slab,u)
      m.box(q(x,0),top+.401,len+.167,.091,.384,rim,T.concrete,u)
    }
    if(dy>3&&levels>=2){
      n.wall(q(0,.068),q(len,.068),y+dy+.084,.261,scale(ink,1.17),T.slab)
      n.box(q(x,.099),y+dy-.152,len,.108,.312,course,T.slab,u,true)
    }
    for(let j=0;j<=cols;j++){
      if(j!==0&&j!==cols&&(j%(family===2?2:3)!==0||front&&Math.abs(j*len/cols-mid)<dw*.5+.45))continue
      const xx=j===0?.19:j===cols?len-.19:j*len/cols
      const covered=dock&&j>=dock.first&&j<=dock.last
      const roller=wall.bay&&Math.abs(xx-mid-wall.bay.offset)<wall.bay.w*.5+.381
      const stop=covered||roller||front&&Math.abs(xx-mid)<dw*.5+.381?y+dy+.376:y+.036
      if(top-stop<.73)continue
      const middle=j&&j!==cols
      if(middle&&len/cols<2.59)continue
      const w=middle?.316:.405
      // Camera trim lives with its wall, separate from navigation and
      // the window openings. Include the wider foot and capital.
      if(wall.glazing)(wall.glazing.piers??=[]).push({x:xx,half:w*.5+.059,low:stop-.061,high:top-.317})
      m.box(q(xx,.057),stop,w,top-stop-.317,.244,family===1?scale(ink,1.12):course,family===2?T.metal:T.concrete,u)
      n.box(q(xx,.094),stop-.061,w+.09,.493,.348,scale(course,.735),T.slab,u)
      n.box(q(xx,.121),top-.631,w+.118,.194,.327,rim,T.slab,u)
      if(family===1&&top-stop>1)n.wall(q(xx-.042,.184),q(xx+.042,.184),stop+.501,top-stop-.961,rim,T.metal)
    }
  }
  if(standard&&back&&shop&&safeBoard(tile,f,q,len))billboard(tile,wall,shop)
  if(!front&&cols>=3&&(!dock||dock.first>1))utilities(tile,wall,design)
  if(!back)return
  if((h%2||!shop)&&!design.industrial&&!dock)escapeStairs(tile,f,wall,design)
  return dock
}

