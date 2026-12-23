import {at,scale} from './geo.js'
import {T} from './surfaces.js'
import {windowCode,windowStyles} from './horizon-windows.js'

const linen=[0x79313c,0xc78a47,0x294d65,0x277469,0xb04e34]

// The first street wall has a real window in each upper bay. Join two
// or three neighbouring openings, leaving an ordinary bay between stacks.
// The secondary gallery stops short of the roof or starts one floor up.
export function walkupBays(a,w,finish){
  const {quarter,seed,city}=a
  const {y,dy,levels,cols,gap,len}=w
  if(quarter.region!=='ar'||quarter.district!=='courts'||quarter.form!=='walkup'||
    w.index||w.store||levels<3||levels>6||dy<3.04||cols<3||gap<=.84)return
  const {cold}=finish,hot=!cold&&(city.arid||city.hot)
  const phase=(seed>>>12)%4,step=len/cols
  const count=!cold&&phase===2&&cols>=5?3:2
  const start=phase===2?Math.floor((cols-count)/2):phase===3?cols-count:phase
  const depth=Math.min(gap-.159,(cold?1.053:hot?1.397:1.254)+.041*a.variant)
  const bay=(first,width,from,last,d)=>{
    const end=first+width
    const l=first*step+.077,r=end*step-.077
    const low=y+from*dy+.161,high=y+(last+1)*dy-.201
    return {first,end,from,last,d,l,r,low,high}
  }
  const main=bay(start,count,1,levels-1,depth),bays=[main]
  if(cols>=6&&phase!==2){
    const upper=phase===0&&levels>3
    bays.push(bay(phase===3?0:cols-2,2,upper?2:1,upper?levels-1:levels-2,depth*.778))
  }
  // Existing rooftop fixtures, rain outlets and terrace gardens occupy
  // the deck. Only extend the screen over an unoccupied outer ledge.
  if(!w.pitched&&!w.fabric&&depth>1&&phase){
    const ridge=cold?.364:hot?-.281:0
    const lip=w.top+(cold?1.578:hot?2.08:1.783)
    const roof=[[main.l,lip]]
    if(ridge)roof.push([(main.l+main.r)/2,lip+ridge])
    roof.push([main.r,lip])
    main.roof=roof
  }
  return {bays,step,seed,hot,finish}
}

export function onGallery(bays,o){
  return bays.some(b=>o.k>=b.first&&o.k<b.end&&o.level>=b.from&&o.level<=b.last)
}

// The middle of the upper cloth hangs between its tie points. In a cold
// climate the rafters instead meet above the last pier at a raised ridge.
// Keep the entire frame outboard of the coping and the projecting beams.
function cover(w,plan,b,tile,far){
  const {q,u}=w,{d,high,l,r,roof}=b
  const {finish:{wood,cold,glaze},seed,hot}=plan
  const colour=cold?scale(wood,1.393):hot?linen[(seed>>>4)%linen.length]:glaze
  const front=d+.069,back=.457,fall=cold?.265:.167
  const material=cold?T.seam:hot?T.awning:T.boards
  const m=tile?.base,n=tile?.near
  let previous
  for(const [x,y] of roof){
    if(far){
      const {point,face,left,right}=far
      const edge=point(x,front,y,colour),rear=point(x,back,y+fall,colour)
      if(previous)face(...previous,rear,edge)
      if(x===l||x===r)face(x===l?left:right,edge,rear)
      previous=[edge,rear]
      continue
    }
    if(x===l||x===r){
      const post=x+(x===l?.056:-.056)
      m.wall(q(x,back),q(x,d),high,y-high,wood,T.screen,5,9)
      m.panel(q(post,d+.011),u,high,.112,y-high,wood,T.wood)
      m.panel(q(post,back),u,high,.112,y+fall-high,wood,T.wood)
    }
    if(cold&&x!==l&&x!==r)m.panel(q(x,d),u,high,.12,y-high,wood,T.wood)
    if(previous){
      const [p,h]=previous
      const tip=at(q(x,front),y),start=at(q(p,front),h)
      m.quad(start,tip,at(q(x,back),y+fall),at(q(p,back),h+fall),colour,material,(x-p)*.823,1)
      m.quad(at(q(p,front),h-.157),at(q(x,front),y-.157),tip,start,
        cold?wood:scale(colour,.777),cold?T.wood:T.cloth)
      if(!cold)n.quad(at(q(p,front+.008),h-.247),at(q(x,front+.008),y-.247),tip,start,
        wood,T.fret,Math.round((x-p)/.201),1)
    }
    previous=[x,y]
  }
  if(far)return
  m.wall(q(l,d-.021),q(r,d-.021),high,.749,wood,T.screen,Math.round((r-l)/.196),4)
  n.wall(q(l,d),q(r,d),high+.736,.065,wood,T.wood)
}

export function walkupFront(tile,w,plan){
  const {u,q,dy}=w,{bays,step,seed,hot,finish:{stone,wood,cold,glaze}}=plan
  const m=tile.base,n=tile.near
  const rail=cold?wood:glaze,frame=cold?scale(wood,1.286):stone
  const shade=scale(stone,.643)
  for(const b of bays){
    const {l,r,d,low,high,first,end,from,last}=b
    const x=(l+r)*.5,width=r-l,repeats=Math.round(width/.191)
    for(const side of [l,r]){
      const post=side+(side===l?.073:-.073)
      m.wall(q(side,0),q(side,d),low,high-low,hot?wood:shade,hot?T.screen:T.ashlar,
        hot?Math.ceil(d/.213):d*.58,(high-low)*(hot?5:.516))
      m.panel(q(post,d+.016),u,low,.146,high-low,frame,cold?T.wood:T.ashlar)
      n.panel(q(post,d+.021),u,low+.044,.103,high-low-.088,cold?stone:glaze,T.azulejo,
        1,Math.round((high-low)/.153))
    }
    for(let k=first+1;k<end;k++){
      const p=k*step
      m.panel(q(p,d-.064),u,low,.133,high-low,wood,T.wood)
      n.wall(q(p-.066,d-.155),q(p-.066,d-.064),low,high-low,wood,T.wood)
      n.wall(q(p+.066,d-.155),q(p+.066,d-.064),low,high-low,wood,T.wood)
    }
    for(let level=from;level<=last;level++){
      const slab=w.y+level*dy+.161
      m.flat(q(x,d*.5),u,slab,width,d,shade,T.slab)
      m.panel(q(x,d),u,slab,width,.183,stone,T.slab)
      n.flat(q(x,d*.5),u,slab+.183,width,d,stone,T.ashlar)
      m.panel(q(x,d-.039),u,slab+.183,width,.372,rail,cold?T.boards:T.screen,repeats,2)
      m.panel(q(x,d-.015),u,slab+.548,width,.067,wood,T.wood)
      if(cold){
        // A shallow carved strip keeps the boarded windbreak solid.
        n.panel(q(x,d-.026),u,slab+.251,width-.313,.21,scale(stone,.747),T.fret,
          Math.round(width/.283),1)
      }
      const lintel=slab+dy-.362
      m.panel(q(x,d-.047),u,lintel-.292,width,.292,wood,cold?T.louver:T.fret,repeats,1)
      if(level<last)m.panel(q(x,d-.077),u,lintel,width,.362,frame,cold?T.wood:T.plaster)
      if((seed+first+level)%3===1){
        const k=first+((seed>>>5)+level)%(end-first)
        const centre=(k+.5)*step,colour=linen[(seed+k+level)%linen.length]
        n.panel(q(centre,d+.021),u,slab+.032,step*.569,.586,colour,T.rug)
        n.flat(q(centre,d-.023),u,slab+.618,step*.569,.088,colour,T.cloth)
      }
    }
    m.flat(q(x,d*.5),u,high,width,d,stone,T.ashlar)
    m.flat(q(x,d*.5),u,high-.132,width,d,shade,T.slab)
    m.panel(q(x,d),u,high-.132,width,.132,stone,T.ashlar)
    if(b.roof)cover(w,plan,b,tile)
  }
}

// Six corners cover each continuous loggia. The packed columns line up
// with the corresponding openings on the main facade, including a short
// upper gallery. Reuse the front corners for the rooftop ties.
export function walkupOutline(w,plan,point,face){
  const {bays,seed,finish:{wood,stone}}=plan
  for(const b of bays){
    const {low,high,d,first,end,l,r}=b
    const side=(x,col)=>{
      const grid=y=>windowCode(windowStyles.balcony,seed,w.levels,col,(y-w.y)/w.dy)
      const i=point(x,d,low,wood,2,grid(low)),j=point(x,d,high,stone,2,grid(high))
      const k=point(x,0,high,stone,2,grid(high))
      face(i,j,k)
      return [i,j,k]
    }
    const [i,j,k]=side(l,first),[p,s,t]=side(r,end)
    face(i,p,s,j)
    face(j,s,t,k)
    if(b.roof)cover(w,plan,b,null,{point,face,left:j,right:s})
  }
}
