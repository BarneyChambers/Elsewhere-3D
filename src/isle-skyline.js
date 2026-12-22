import {add,centerBox,dir,dist,hits,lerp,normal,rect,scale,sub,TAU,unit} from './geo.js'
import {seaStack} from './sea-stacks.js'
import {skylineShapes} from './skyline-shapes.js'

const pigments={glacier:0xcadfea,sinter:0xe2cb94,basalt:0x413835,tundra:0x9e8356,snow:0xf1f4f4,
  scree:0x946858,bare_rock:0x8b8883,concrete:0x948e82,grassland:0x829455,gravel:0x9d8c72,
  sand:0xd7a35e,field:0xb1a359,pitch:0x526e38,paving:0xa89b83}
const facade={alpine:0xa15636,farm:0x984c34,adobe:0xbd8354,glass:0x457080,care:0xc0cac8,
  vine:0xc78054,minster:0xd4bd92,works:0x809495,fisher:0xb26742,earth:0x766452}
export function isleColour(t){
  if(t.water)return t.water==='sea'?0x3d7486:0x387e8b
  if(t.bedrock==='sandstone'&&t.cover!=='sand')return 0xae6944
  return pigments[t.cover]??0x9f915d
}

// The same survey drives the low-poly silhouette. Project the deck from
// end to end rather than averaging heights across the span. A distant arch
// keeps an opening and a house on piles keeps its daylight gap.
export function islandSkyline(sites,origin,vertex,indices,seed){
  const {block,put,quad}=skylineShapes(origin,vertex,indices)
  const bound=centerBox(origin,2460)
  let count=0
  const circle=(p,r,n=10)=>Array.from({length:n},(_,i)=>add(p,dir(TAU*i/n),r))
  function stump(a,b,l,h,c){
    const top=b.map(q=>put(q,h,c)),bottom=a.map(q=>put(q,l,scale(c,.65)))
    for(let i=0;i<a.length;i++){
      quad(bottom.at(i-1),bottom[i],top[i],top.at(i-1))
      if(i>=2)indices.push(top[0],top[i-1],top[i])
    }
  }
  function arch(f){
    const h=f.structure.start,k=f.isle
    const step=t=>-1.7+(1-(2*t-1)**2)*(k.rise+1.7)
    for(let i=0;i<12;i++){
      const a=lerp(...f.p,i/12),b=lerp(...f.p,(i+1)/12)
      for(const s of [-1,1]){
        const q=add(a,[0,s],5.45),r=add(b,[0,s],5.45)
        quad(put(q,h,0x746754),put(r,h,0x746754),put(r,step((i+1)/12),0x5f5147),put(q,step(i/12),0x5f5147))
      }
    }
  }
  // The street above a long bore hides its exterior, but the lining
  // is visible end-on long before the far sectors finish streaming.
  // Feed it into the horizon's built layer so each loaded tile replaces
  // just its length of this shell. Keep ordinary buried ways invisible.
  function bore(f,h){
    const half=f.isle.width*.5
    for(let i=1;i<f.p.length;i++){
      const a=f.p[i-1],b=f.p[i],v=normal(unit(sub(b,a)))
      const side=(p,s)=>add(p,v,s*half)
      const band=(l,r,lo,hi,c)=>quad(put(side(a,l),h+lo,c),put(side(b,l),h+lo,c),
        put(side(b,r),h+hi,c),put(side(a,r),h+hi,c))
      band(-1,1,.06,.06,0x525864)
      band(1,-1,5.5,5.5,0x64564f)
      for(const sign of [-1,1]){
        band(sign,sign,0,1.1,0x7c7165)
        band(sign,sign,1.1,1.39,0x24818b)
        band(sign,sign,1.39,5.55,0x82776b)
      }
    }
  }
  for(const s of sites)for(const f of s.features){
    if(!f.structure||!hits(bound,f.box))continue
    const k=f.isle,h=f.structure.start,p=f.p[0],role=k.role
    if(role==='bore'){bore(f,h);continue}
    if(f.tags.tunnel)continue
    if(role==='stack'){
      const {rings,summit}=seaStack(f,seed)
      const point=([x,y,z])=>put([x,z],y,0x817568)
      const cap=point(summit)
      let last=rings[0].map(point)
      for(const j of [4,6]){
        const next=rings[j].map(point)
        for(let i=0;i<last.length;i++){
          quad(last.at(i-1),last[i],next[i],next.at(i-1))
          if(j===6)indices.push(next.at(i-1),next[i],cap)
        }
        last=next
      }
    }else if(role==='hall'){
      const y=h+k.height,c=facade[k.style]||0x996947
      const roof=k.style==='vine'||k.style==='alpine'?0x91402b:0x545956
      block(f.p,h-.26,y,c,roof,2)
      if(k.gable){
        const [a,b,d,e]=f.p
        const rise=dist(a,e)*(k.style==='minster'?.35:k.style==='works'?.095:.235)
        const A=put(lerp(a,e,.5),y+rise,roof),B=put(lerp(b,d,.5),y+rise,roof)
        quad(put(a,y,roof),A,B,put(b,y,roof))
        quad(A,put(e,y,roof),put(d,y,roof),B)
        indices.push(put(a,y,c),put(e,y,c),A,B,put(b,y,c),put(d,y,c))
      }
      count++
    }else if(role==='deck'&&!(+f.tags.layer<0)){
      block(f.p,h-.46,h,k.timber?0xad8254:0x918979,k.garden?0x73834d:0xb4a486)
    }else if(role==='stadium'){
      const upper=f.p.map(p=>[p[0]+(k.centre[0]-p[0])*.23,p[1]+(k.centre[1]-p[1])*.29])
      for(let i=0;i<f.p.length;i++){
        const a=f.p.at(i-1),b=f.p[i]
        quad(put(a,h,0x164f4a),put(b,h,0x266861),put(b,h+15,0x578a86),put(a,h+15,0x478380))
        quad(put(a,h+15,0xbebeb2),put(b,h+15,0xbebeb2),put(upper[i],h+15,0xa6a797),put(upper.at(i-1),h+15,0xa6a797))
      }
    }else if(k.radius&&k.height&&f.kind==='point'){
      const r=k.radius,c=role==='turret'?0xb79d73:role==='chimney'?0xa44731:0xbab7ad
      stump(circle(p,r),circle(p,role==='chimney'?r*.61:r),h,h+k.height,c)
    }else if(role==='windmill'){
      stump(circle(p,4.9),circle(p,2.6),h,h+16.6,0xdad3be)
      stump(circle(p,3.4),circle(p,.23),h+16.6,h+21.3,0x874531)
    }else if(role==='wall'&&k.height>3||role==='service'||f.tags.highway&&(+f.tags.layer>0||k.timber)){
      if(role==='arch')arch(f)
      for(let i=1;i<f.p.length;i++){
        const a=f.p[i-1],b=f.p[i],v=normal(unit(sub(b,a)))
        const lift=role==='wall'?k.height:k.service==='Cable car'?4.74:role==='service'?-.44:0
        const y=(f.structure.heights?.[i-1]??h)+lift,z=(f.structure.heights?.[i]??h)+lift
        const w=(k.width|| (role==='wall'?2.8:k.service==='Cable car'?.17:1.26))*.5
        const c=role==='wall'?0xb99f77:k.timber?0x966d45:0x767777
        const aa=add(a,v,-w),bb=add(b,v,-w),dd=add(b,v,w),ee=add(a,v,w)
        quad(put(aa,y,c),put(ee,y,c),put(dd,z,c),put(bb,z,c))
        const thick=role==='wall'?k.height:role==='service'?.69:.43
        for(const [q,r] of [[aa,bb],[ee,dd]])
          quad(put(q,y,c),put(q,y-thick,c),put(r,z-thick,c),put(r,z,c))
        if(k.posts&&i%2===0&&y>2)block(rect(a,[1,0],.8,.8),h-12,y-.39,0x918d7f)
      }
    }
  }
  return count
}
