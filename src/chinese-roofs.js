import {at,add,sub,scale,unit,dist,dot,clamp} from './geo.js'
import {T} from './mesh.js'

// Intersect the two outward offsets at each corner. The adjacent edge
// computes the same point, closing the joint even on a skew parcel.
export function roofCorners({u,out,index},ring){
  if(!ring||index===undefined)return [1,1]
  const n=ring.length
  function offset(i,j,side){
    const across=unit(sub(ring[j],ring[i]))
    return clamp(-dot(out,across)/Math.max(.01,1-side*dot(u,across)),-1.33,1.41)
  }
  return [offset(index,(index+n-1)%n,1),offset((index+1)%n,(index+2)%n,-1)]
}

// A continuous roof edge with projecting rafters. Bend just the last
// metre at either end. The opening between two tenement blocks stays open.
export function sweptEave(tile,w,x,span,y,depth,lift,roof,timber,corners){
  const {q,u}=w,m=tile.base,n=tile.near
  const end=Math.min(1.07,span*.211),overhang=w.flare??depth*.711
  const skin=w.cover||T.clay
  const profile=(along,rise)=>{
    const t=along/span+.5
    const flare=corners?depth*(corners[1]*t-corners[0]*(1-t)):overhang*(2*along/span)
    const point=(z,h)=>at(q(x+along+flare*z,z*depth),y+h+rise*z*z)
    return [point(0,.042),point(.47,-depth*.171),point(1,-depth*.266),
      point(1,-depth*.266-.123),point(.47,-depth*.171-.128),point(0,-.121)]
  }
  const edge=span*.5
  const detailed=w.front||w.plaza
  const steps=detailed?[[-edge,1],[-edge+end*.43,.291],[-edge+end,0],[edge-end,0],[edge-end*.43,.291],[edge,1]]
    :[[-edge,1],[-edge+end,0],[edge-end,0],[edge,1]]
  let last
  for(const [along,rise] of steps){
    const row=profile(along,rise*lift)
    if(last){
      const du=(along-last.x)/3.09,uv=(last.x+edge)/3.09,p=last.row
      m.quad(row[1],p[1],p[0],row[0],roof,skin,du,.185*depth,null,uv,depth*.17)
      m.quad(row[2],p[2],p[1],row[1],roof,skin,du,.17*depth,null,uv,0)
      m.quad(row[3],p[3],p[2],row[2],scale(roof,.81),T.seam,du,.113,null,uv)
      // Match both changes of pitch and the tile diagonals. A single
      // straight soffit cuts through the slate at the upturned corners.
      m.quad(p[5],row[5],row[4],p[4],scale(timber,.81),T.wood,du,depth*.165,null,uv)
      m.quad(p[4],row[4],row[3],p[3],scale(timber,.81),T.wood,du,depth*.186,null,uv,depth*.165)
    }
    if(rise===1){
      m.quad(row[0],row[1],row[4],row[5],timber,T.wood)
      m.quad(row[1],row[2],row[3],row[4],timber,T.wood)
      if(detailed){
        n.beam(row[0],row[1],.072,roof,T.clay,5,.064)
        // The bent roll is continuous at the knee. A portal only needs
        // a cap at the exposed tip, without duplicating its UV seam.
        if(w.stonePortal)n.beam(row[2],row[1],.049,roof,T.clay,5,.064,'base')
        else n.beam(row[1],row[2],.064,roof,T.clay,5,.049,true)
      }
    }
    last={x:along,row}
  }
  // Projecting ends and a dark fascia beneath the tile courses. Draw
  // the tenons only on a frontage, in the short-distance batch.
  m.panel(q(x,.208),u,y-.285,span,.192,timber,T.wood,span/2.74,.096)
  if(!detailed)return
  // Stop each brace in the timber beneath the lowest tile course.
  const reach=Math.min(depth*.754,1.172),t=reach/depth
  const underside=t<.47?.042-(depth*.171+.042)*t/.47:-depth*(.171+.095*(t-.47)/.53)
  const count=clamp(Math.ceil(span/2.29),2,10)
  function bracket(px){
    // The two carved sides and exposed soffit need no hidden back faces.
    const foot=dx=>at(q(px+dx,.102),y-.586)
    const tip=dx=>at(q(px+dx,reach),y+underside-.076)
    for(const side of [-.064,.064]){
      n.tri(foot(side),tip(side),at(q(px+side,.102),y-.134),timber,T.wood)
    }
    n.quad(foot(-.064),foot(.064),tip(.064),tip(-.064),timber,T.wood)
  }
  // Low stone portals already bear the eave. Place the two adjacent
  // knees beside the pediment, never through its crest.
  const gate=w.stonePortal
  for(let i=0;i<=count;i++){
    const px=x-edge+.203+(span-.406)*i/count
    if(!gate||Math.abs(px-gate.mid)>gate.half+.547)bracket(px)
  }
  if(gate)for(const px of [gate.mid-gate.half-.128,gate.mid+gate.half+.128]){
    if(Math.abs(px-x)<edge-.089)bracket(px)
  }
}


// On unoccupied flat roofs, replace the generic lift shed with either a
// timber clerestory or a tilted rooftop heater. 'radius' is the shortest
// distance to the edge of this lot. Both detail bands use the same profile.
export function roofSection(a,p,u,radius){
  const {pattern:{crown},ink,trim,roof,c}=a
  const dark=scale(roof,.62)
  if(!a.publicHall&&[1,3,6].includes(crown)){
    const w=1.279
    return {p,u,sides:4,width:1.264,feature:'solar',bands:[
      [0,w],[.156,w,T.metal,dark],[.158,w,T.louver,trim,.772],[.234,w,T.metal,0xb5b2a4,.772]]}
  }
  const radiusMax=Math.min(radius*.813,4.37)
  const s=radiusMax*.616,h=1.217+.119*crown
  const bands=[
    [0,s],[h*.35,s,T.wood,ink],[h*.838,s,T.louver,c],[h,s,T.wood,ink],
    [h+.059,radiusMax,T.wood,ink],[h+.237,radiusMax,T.clay,dark],
    [h+.369,radiusMax*.714,T.clay,roof],[h+.941,radiusMax*.327,T.clay,roof],
    [h+1.236,.122,T.clay,dark],[h+1.43,.074,T.brass,ink]]
  return {p,u,sides:4,aspect:1.211,width:.716,feature:'clerestory',bands}
}

export function heaterDetails(tile,accent,base){
  const {p,u,bands,width}=accent,n=tile.near
  const w=bands[0][1]*Math.SQRT1_2
  const pt=(x,z,h)=>at([p[0]+x*u[0]-z*u[1],p[1]+x*u[1]+z*u[0]],base+h)
  const top=bands.at(-1)
  const low=top[0]+top[4]*(.5-.5*Math.SQRT1_2)+.02
  const high=top[0]+top[4]*(.5+.5*Math.SQRT1_2)+.02
  const edge=width*w
  n.beam(pt(w,-edge,high+.184),pt(w,edge,high+.184),.192,0xbfb7ab,T.metal,8,.192,true)
  for(let i=0;i<=10;i++){
    const z=edge*(i/5-1)
    n.beam(pt(-w,z,low),pt(w,z,high),.014,0x76879a,T.metal,3)
  }
}

// Retain the mapped ridgeline. Short raised tips distinguish the gable
// from an alpine attic. Keep the cap inside the ends of the ridge.
export function ridge(tile,part,y,roof){
  const {left,right,rise}=part,m=tile.base
  const span=dist(left,right),u=unit(sub(right,left))
  if(span<.91)return
  const h=y+rise,tip=Math.min(.937,span*.234)
  m.beam(at(left,h+.033),at(right,h+.033),.135,roof,T.clay,6)
  for(const side of [-1,1]){
    const p=side===1?right:left
    const upper=at(add(p,u,-side*tip*.326),h+.147)
    tile.near.beam(at(add(p,u,-side*tip),h+.068),upper,.107,roof,T.clay,5,.133)
    tile.near.beam(upper,at(p,h+.137+tip*.327),.132,roof,T.clay,5,.033,true)
  }
}
