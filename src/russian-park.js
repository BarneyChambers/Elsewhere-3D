import {add,at,lerp,middle,normal,random,scale,TAU} from './geo.js'
import {T} from './surfaces.js'
import {bedSpans,parkSeat} from './park-plans.js'
import {parkShelter} from './russian-park-shelters.js'

const borders=[
  [0xf4ddaa,0xdd755b,0xad4c69],[0xf0cd48,0xd43928,0xf6eac2],[0xc83b37,0xed8f28,0xe8dbbd]
]

// Short ribbons of colour break at each surveyed avenue. The kerb has a
// buried toe at both ends, including spans crossing a sloping sector edge.
function parterre(tile,{a,b,i,first,last},theme){
  const m=tile.base,n=tile.near,r=random(theme+i*41)
  const petals=borders[theme%3],leaf=scale(0x536737,r(.84,1.14))
  const rim=i%5===3?0xb8ab94:0xd6ceb9
  const profile=[[-.387,-.104],[-.387,.092],[-.301,.096],[-.244,.165],
    [0,.216],[.244,.165],[.301,.096],[.387,.092],[.387,-.104]]
  const edge=({p,d},end)=>profile.map(([offset,h])=>{
    const q=add(p,d,offset*(end?.821:1))
    return at(q,tile.h(q)+h)
  })
  const left=edge(a,first),right=edge(b,last)
  for(let j=1;j<profile.length;j++){
    const flowers=j>2&&j<7
    m.quad(left[j-1],right[j-1],right[j],left[j],flowers?leaf:rim,flowers?T.hedge:T.concrete,.68,.185)
  }
  for(const row of [first&&left,last&&right])if(row){
    for(let j=1;j<row.length-1;j++)m.tri(row[0],row[j],row[j+1],j===1||j===6?rim:leaf,T.solid)
  }
  for(let k=0;k<4;k++){
    const t=(k+r(.18,.82))*.25,v=lerp(a.d,b.d,t),u=normal(v)
    const p=add(lerp(a.p,b.p,t),v,(k%2?1:-1)*r(.051,.159))
    const colour=scale(petals[(Math.floor(i/3)+k%2)%3],r(.92,1.131))
    const top=tile.h(p)+r(.284,.414),radius=r(.073,.123)
    const pt=(x,z,h)=>at(add(add(p,u,x),v,z),top+h)
    const tip=pt(0,0,0)
    for(const s of [-1,1])n.quad(pt(-.018,0,-.299),pt(.031,0,-.242),
      pt(.129*s,.089*s,-.062),tip,leaf,T.solid)
    const petal=(j,h)=>pt(Math.cos(j*TAU/5)*radius,Math.sin(j*TAU/5)*radius,h)
    for(let j=0;j<5;j++)n.tri(tip,petal(j,.068),petal(j+.868,.037),colour,T.solid)
    n.quad(pt(-.032,0,.012),pt(0,.032,.012),pt(.032,0,.012),pt(0,-.032,.012),0xf4ac30,T.solid)
  }
}

export function russianPark(tile,plan,city,lot){
  const seat=parkSeat(tile,plan)
  if(seat)parkShelter(tile,seat,plan.theme,lot.tags.name)
  for(const bed of bedSpans(plan))if(tile.owns(middle(bed.a.p,bed.b.p)))parterre(tile,bed,plan.theme)
}
