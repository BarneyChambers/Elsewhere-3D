import {Batch,T} from './mesh.js'
import {add,hash,scale} from './geo.js'
import {doorHandle,doorHeight} from './interaction.js'

const u=[1,0],sides=[-1,1],brass=0xca9953,bronze=0x80471d,iron=0x2b2824
const colours={
  date:[0x743e20,0xb26831,0x245554],indigo:[0x214a64,0x347880,0xa9542c],
  teal:[0x285953,0x438e89,0x9c3723],cedar:[0x603221,0x984e26,0x33251c]
}
export const courtyardHome=q=>q?.region==='ar'&&
  ['courts','coastal','villas','hillside','souk'].includes(q.district)

export function courtyardLeaf(f,q){
  if(!courtyardHome(q))return
  const clay=f.tags['building:material']==='adobe',coast=q.district==='coastal'
  const tone=clay?'date':coast?'teal':['indigo','cedar','teal'][hash(f.id)%3]
  const vent=f.entrance==='louver'||f.entrance==='grille'
  return 'ar/'+tone+'/'+(vent?f.entrance:'panel')
}

// Narrow gaps between the painted rays and the centre show the timber.
function star(m,x,y,z,r,c,trim){
  const point=(angle,radius)=>[x+Math.cos(angle)*radius,y+Math.sin(angle)*radius,z]
  for(let i=0;i<8;i++){
    const a=i*Math.PI/4
    const p=point(a-Math.PI/8,.493*r),q=point(a+Math.PI/8,.493*r)
    m.tri(p,point(a,r),q,i%2?trim:c,T.enamel)
    m.tri(point(a-Math.PI/8,.425*r),[x,y,z],point(a+Math.PI/8,.425*r),i%2?c:trim,T.enamel)
  }
}

// A recessed upper light, with a pointed head in the solid timber. Use
// real slats in a ventilated door. The leaves must read from either side
// since the wall can follow either winding of a surveyed parcel.
function upper(m,c,wood,paint,kind){
  const low=1.247,high=2.216,half=.569,rise=.338
  const dark=scale(wood,.611)
  const edge=y=>half*(1-Math.max(0,(y-high+rise)/rise)**1.65)
  const at=(s,y,z)=>[c+s*edge(y),y,z]
  if(kind==='panel')m.box([c,0],low,2*half,high-low,.038,dark,T.boards,u)
  else if(kind==='grille')m.panel([c,0],u,low,2*half,high-low,wood,T.screen,7,6)
  else for(let i=0;i<12;i++){
    const l=low+(high-low)*i/12,t=low+(high-low)*(i+1)/12
    const a=at(-1,l,.048),b=at(1,l,.048),p=at(1,t,-.044)
    if(i===11)m.tri(a,b,p,paint,T.woodwork)
    else m.quad(a,b,p,at(-1,t,-.044),i%2?wood:paint,T.woodwork)
    m.panel([c,.048],u,l,2*edge(l),.012,dark,T.woodwork)
  }
  for(const s of sides){
    const cx=c+s*half
    for(let i=0;i<5;i++){
      const l=high-rise*(1-i/5),t=high-rise*(1-(i+1)/5)
      const a=at(s,l,.055),b=at(s,t,.055)
      m.quad(a,b,at(s,t,-.055),at(s,l,-.055),dark,T.woodwork)
      for(const v of sides){
        const d=.055*v
        const p=at(s,l,d),q=at(s,t,d)
        if(i===0)m.tri(p,q,[cx,t,d],wood,T.woodwork)
        else m.quad(p,q,[cx,t,d],[cx,l,d],wood,T.woodwork)
        const trim=(point,y)=>[point[0],y-.043,.06*v]
        m.quad([p[0],l,.06*v],[q[0],t,.06*v],trim(q,t),trim(p,l),brass,T.brass)
      }
    }
  }
  if(kind!=='panel')m.box([c,0],low,.047,high-low,.105,paint,T.woodwork,u)
}

export function courtyardDoor(key){
  const [,tone,kind]=key.split('/')
  const m=new Batch(),w=1.42,c=w/2,door={a:[0,0],u,out:[0,1],y:0,w}
  const [wood,paint,dye]=colours[tone],dark=scale(wood,.686),ivory=0xf7d188
  const frame=(x,y,width,h,depth,material)=>m.box([x,0],y,width,h,depth,material,T.woodwork,u,true)
  for(const side of sides)frame(c+side*.6395,.008,.141,doorHeight-.008,.107,wood)
  frame(c,.008,1.138,.149,.097,wood)
  frame(c,.157,1.138,.89,.061,dark)
  frame(c,1.047,1.138,.2,.107,paint)
  frame(c,2.216,1.138,doorHeight-2.216,.107,paint)
  upper(m,c,wood,paint,kind)
  for(const s of sides){
    const panel=(x,y,width,h,z,colour,t=T.woodwork)=>m.panel([x,z*s],u,y,width,h,colour,t,width,h)
    if(tone==='indigo'){
      panel(c,.257,.968,.693,.037,paint)
      panel(c,.299,.906,.616,.041,wood)
      star(m,c,.611,.046*s,.296,ivory,dye)
    }
    for(const a of sides){
      const x=c+a*.274
      if(tone==='indigo'){
        for(const h of [.388,.817])panel(c+a*.359,h,.059,.068,.046,brass,T.brass)
      }else{
        panel(x,.197,.489,.806,.037,paint)
        panel(x,.246,.409,.702,.041,wood)
        if(tone==='cedar')panel(x,.357,.276,.478,.046,paint)
        else star(m,x,.61,.046*s,.19,ivory,dye)
        for(const y of [.31,.847])panel(x,y,.34,.041,.046,brass,T.brass)
      }
      panel(c+a*.61,.142,.043,2.061,.056,paint)
    }
    if(kind==='panel'){
      for(const a of sides){
        panel(c+a*.335,1.273,.377,.564,.024,wood)
        panel(c+a*.335,1.301,.313,.504,.028,paint)
        if(tone==='cedar')panel(c+a*.335,1.354,.189,.394,.032,wood)
        else star(m,c+a*.335,1.56,.031*s,.139,ivory,dye)
      }
      panel(c,1.25,.213,.94,.029,dye)
      star(m,c,1.921,s*.035,.094,ivory,brass)
      const ring=t=>[c+.085*Math.cos(t),1.592+.093*Math.sin(t),s*(.091-.014*Math.sin(t))]
      m.beam([c,1.684,.026*s],[c,1.684,.081*s],.084,bronze,T.brass,8,.044,'both')
      for(let i=0;i<10;i++)m.beam(ring(i*Math.PI/5),ring((i+1)*Math.PI/5),.015,brass,T.brass,4)
    }
    for(const h of [.079,1.147,2.28]){
      panel(c,h-.038,w-.064,.076,.061,h===1.147?dye:iron,T.metal)
      for(let i=0;i<5;i++){
        const x=.124+i*.293
        m.beam([x,h,.059*s],[x,h,.089*s],.033,brass,T.brass,5,.015,'both')
      }
    }
    const {p:[x,z],y}=doorHandle(door,0,s)
    m.box([x+.06,.066*s],y-.146,.099,.223,.022,bronze,T.brass,u,true)
    m.beam([x+.063,y,s*.076],[x+.063,y,z],.026,brass,T.brass,6)
    m.beam([x+.082,y,z],[x-.078,y,z],.024,ivory,T.brass,6,.018,'both')
  }
  return m.bake()
}

// Keep the roller, its bottom rail and pull in one moving mesh. Closely
// spaced horizontal joints extend across painted geometric steelwork.
export function courtyardShutter(index,w,h){
  const m=new Batch(),x=w/2,premium=index>=6
  const c=[0x345653,0x603521,0x24465d][index%3],dark=scale(c,.562),light=scale(c,1.535)
  const metal=premium?brass:0xae8053,pattern=index%3
  m.box([x,0],-.077,w,h+.077,.091,dark,T.metal,u,true)
  for(const s of sides){
    const face=(x,y,width,height,z,tone,t=T.enamel)=>m.panel([x,z*s],u,y,width,height,tone,t)
    face(x,.018,w-.072,h-.036,.048,c,T.shutter)
    const cols=pattern===0?2:pattern===1?4:1
    for(let j=0;j<cols;j++){
      const span=.921*w/cols,centre=x+span*(j+.5-cols/2)
      face(centre,.251,span-.073,1.612,.052,dark)
      face(centre,.304,span-.166,1.506,.055,light)
      face(centre,.338,span-.234,1.438,.058,c)
      if(pattern===1){
        for(const y of [.517,1.065,1.614])star(m,centre,y,.064*s,.168,metal,dark)
        continue
      }
      const p=(i,r)=>[centre+Math.cos(i*Math.PI/2)*r*(cols===1?2.35:1),1.073+Math.sin(i*Math.PI/2)*r,.062*s]
      for(let i=0;i<4;i++)m.quad(p(i,.624),p(i+1,.624),p(i+1,.564),p(i,.564),metal,T.metal)
      star(m,centre,1.073,.064*s,premium?.418:.316,metal,light)
    }
    for(const a of sides){
      const centre=x+a*w*.231
      face(centre,1.946,w*.429,.337,.052,dark,T.metal)
      m.panel([centre,.059*s],u,1.968,w*.402,.296,metal,T.screen,8,2)
    }
    for(let i=1;i<17;i++)face(x,h*i/17,w-.027,.011,.068,dark,T.metal)
    if(index<3)face(x,.072,w-.054,.211,.071,0x634330,T.grime)
    face(x,-.038,w,.124,.065,iron,T.metal)
    m.box([x,.091*s],.611,.456,.042,.081,metal,T.metal,u,true)
  }
  return m.bake()
}

export function shutterFrieze(tile,g,style,y){
  const {door:p,u,out,w}=g,point=(x,z)=>add(add(p,u,x),out,z)
  const wood=0x67412e
  tile.base.box(point(0,.189),y+.253,w+.469,.143,.391,wood,T.wood,u,true)
  tile.near.panel(point(0,.392),u,y+.273,w+.338,.101,0x266065,T.azulejo,Math.round(w/.154),1)
  for(const side of sides){
    tile.near.box(point(side*(w/2+.152),.173),y+.111,.146,.169,.369,style.trim,T.ashlar,u,true)
  }
}
