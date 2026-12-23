import {T} from './surfaces.js'
import {at,scale} from './geo.js'

// Real storeys stay inside the surveyed rectangle. The mechanical crown
// starts above the last usable ceiling. The same rings define its street
// mesh, roof exclusion and long-distance silhouette.
export function officeCrown(a,p,plan,levels){
  const {quarter:{region},ink,trim,c,variant}=a
  const tall=levels>=30
  const height=(tall?21:11)+variant*1.43
  const sides=region==='ar'?[8,12,8,16][variant]:region==='ru'&&variant===3?8:4
  const envelope=.94/Math.cos(Math.PI/sides)
  const bands=[[0,envelope]]
  const course=(y,w,mat,col,slope=0,dx=0)=>
    bands.push([height*y,w*envelope,mat,col,height*slope,dx])
  const light=region==='zh'?0x48dfed:region==='ru'?0xbbd3ed:0xffb047
  let feature='fin'
  course(.039,1,T.louver,ink)
  course(.054,1,T.tube,light)
  if(region==='zh'){
    // Terraced lantern rooms with a cut-out shadow line below each lip.
    const count=variant%2?3:4
    for(let j=0;j<count;j++){
      const w=.93-(variant%2?.23:.19)*j
      const y=.064+.936*(j+1)/count
      course(y-.084,w,T.curtain,c)
      course(y-.047,w,T.louver,ink)
      course(y-.024,w+.04,T.metal,trim)
      course(y,w+.04,T.tube,light)
      if(j+1<count)course(y+.006,w-.22,T.metal,ink)
    }
    if(tall||variant===2)feature='mast'
  }else if(region==='ru'){
    // Asymmetric cuts alternate over the business quarter. The slope is
    // part of the mesh, so it still reads when seen from a side street.
    const slope=[.62,.36,.79,.52][variant]
    const step=variant%2?.265:.112
    course(step,.97,T.curtain,c)
    course(step+.022,.963,T.metal,trim)
    course(1-slope,.81,T.curtain,c,slope,.09)
    course(1.013-slope,.81,T.tube,light,slope,.09)
    course(1.045-slope,.81,T.metal,ink,slope,.09)
  }else{
    // Bronze collars and a tapered, faceted cap. A secondary crown may
    // stop at the louvre drum instead of carrying an aerial.
    course(.29,.93,T.curtain,c)
    course(.32,.96,T.brass,trim)
    course(.347,.96,T.tube,light)
    course(.37,.79,T.metal,ink)
    course(.53,.78,T.louver,ink)
    course(.548,.8,T.brass,trim)
    course(.726,.62,T.curtain,c)
    course(.741,.62,T.tube,light)
    course(1,tall?.14:.23+variant*.06,T.brass,trim)
    if(tall||variant===1)feature='mast'
  }
  return {p,u:plan.u,sides,bands,aspect:plan.span*.5,width:plan.depth*.5,feature,region,light}
}

// Every rail lies on an opaque jamb or slab. Keep the glass slots,
// traversal, shattering and lighting independent of the decorative mesh.
export function officeWall(tile,a,wall){
  const {q,u,len,cols,levels,y,top,dy,front,dw,mid}=wall
  const {quarter:{region},variant,trim,ink}=a
  const m=tile.base,n=tile.near
  const high=levels>=20
  const unit=len/cols
  const edge=region==='ar'?T.brass:T.metal
  const podium=high?2:1
  const seam=scale(ink,.68)
  const colour=region==='zh'?0x47b8d6:region==='ar'?0xe79b48:0x96b3dd
  const course=(base,h,depth,c,material=T.metal)=>{
    m.panel(q(len*.5,depth),u,base,len,h,c,material,len*.39,h*.39)
    m.quad(at(q(0),base),at(q(len),base),at(q(len,depth),base),at(q(0,depth),base),seam,T.metal)
  }
  course(y+dy*podium-.28,.341,.37,ink)
  course(y+dy*podium+.061,.146,.374,trim,edge)
  if(high)course(y+dy*podium-.233,.066,.376,colour,T.tube)
  // Vertical blade fins, paired corner posts and the recessed office
  // bands span whole storeys, without a box per pane.
  for(let i=0;i<=cols;i++){
    const corner=i===0||i===cols
    const feature=corner||(region==='ar'?i%2===0:region==='zh'?(i+variant)%3===0:false)
    const width=corner?.33:feature?.207:.089
    const x=corner?i?len-width*.5:width*.5:i*unit
    const start=y+dy*podium+.201
    const depth=feature?(region==='ar'?.59:.234):.112
    const finish=feature?trim:seam
    m.panel(q(x,depth),u,start,width,top-start,finish,edge)
    if(feature){
      for(const sign of [-1,1]){
        const t=x+width*.5*sign
        m.wall(q(t),q(t,depth),start,top-start,scale(finish,.61),T.metal)
      }
      if(high&&corner&&region==='zh')m.panel(q(x,depth+.007),u,start,.064,top-start,colour,T.tube)
    }
  }
  for(let i=podium+1;i<levels;i++){
    const brace=region==='ru'?i%3===0:region==='zh'?i%8===0:i%6===0
    const at=y+dy*i
    m.panel(q(len*.5,.07),u,at-.162,len,.261,seam,T.metal,len*.531,.139)
    if(brace)course(at-.24,.407,.24,region==='ru'?trim:ink,edge)
    if(high&&brace&&region==='ar')m.panel(q(len*.5,.249),u,at-.21,len,.086,trim,T.brass)
  }
  course(top-.24,.25,.28,ink)
  if(front){
    const span=Math.min(dw+2.48,mid*2-.08,(len-mid)*2-.08)
    if(span>dw+.19){
      n.box(q(mid,.76),y+2.586,span,.09,1.55,ink,T.metal,u,true)
      n.box(q(mid,1.504),y+2.575,span,.127,.081,trim,edge,u)
      n.panel(q(mid,1.552),u,y+2.59,span-.14,.041,colour,T.tube)
    }
  }
}
