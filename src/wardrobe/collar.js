import {mix} from '../infected-form.js'
import {panelPoint} from './stitch.js'
import {tint} from './tailor.js'

// One half, from the open button at the throat to the centre back.
// The stand and the turned leaf share the same top seam. Its points
// sit on the real shoulder and chest, even on a very small wearer.
const stand=[
  null,[12,1423,112],[29,1449,95],[46,1471,78],
  [58,1486,63],[66,1495,47],[71,1500,30],[74,1502,12]
]
const leaf=[
  null,[.108,1397],[.134,1408],[.16,1425],[.19,1441],
  [.238,1451],[.314,1458],[.403,1460],[.5,1460]
]
const chest='Spine02'
function copy(b,i,c,shade){
  const j=b.pin(b.points[i].clone(),b.rig.slice(4*i,4*i+4),0,1,0,b.offset)
  b.normals[j].copy(b.normals[i])
  b.paint(c,shade)
  return j
}

// A coat closes over the band of the shirt beneath it. Ease the
// narrower skin pattern into the lining one triangle at a time.
export function facing(b,row,lip,c,front,high=false){
  const level=b.points[row[(row.length-1)/2]].y
  const rib=front&&high&&b.g.id==='raincoat'&&(b.hero||b.performance)
  const jersey=id=>{
    const p=b.points[id]
    b.print(id,574+.78*p.x,220+.66*(level-p.y))
  }
  let edge
  const band=(inset,shade)=>row.map((i,k)=>{
    if(inset&&(!k||k===row.length-1))return edge[k]
    const id=copy(b,i,c,shade)
    if(inset){
      const turn=Math.sin(Math.PI*k/(row.length-1))
      const n=b.normals[id].setY(0).normalize()
      if(rib){
        // Turn the knit up around the sides of the neck and scoop
        // the front down under the chin. Keep the join with the skin.
        const s=2*k/(row.length-1)-1,t=1-turn**5
        const arc=(1-s**4)*(6+15*t+2*s)
        const rim=inset===5
        b.points[id].addScaledVector(n,turn*(rim?6:14))
        b.points[id].y+=arc+(rim?3:-4)*turn
        n.setY(rim?.88:.15).normalize()
        b.paint(c,rim?1.12-.23*t:.79-.21*t)
      }else{
        b.points[id].addScaledVector(n,turn*inset)
        b.points[id].y+=turn*(high?(inset===5?12:7):-inset)
        n.setY(inset===5?.43:.21).normalize()
      }
    }
    jersey(id)
    return id
  })
  edge=band(0,.61)
  if(front)for(const [d,h] of [[5,1.05],[12,.72]]){
    const next=band(d,h)
    // The binding tapers away at the two side seams.
    b.join(edge,next,true,k=>!k||k===row.length-2)
    b.triangles.push(edge[1],edge[0],next[1],edge.at(-1),edge.at(-2),next.at(-2))
    edge=next
  }
  const lining=high&&!front
  const outside=lip.map((i,k)=>{
    const id=copy(b,i,lining?b.g.color:c,lining?.45:.62)
    if(lining){
      // Reuse the return seam as the foot of the hood. Its inside
      // looks toward the nape, opposite the fabric on the shoulders.
      const t=2*k/(lip.length-1)-1
      b.normals[id].set(-t,.22,1-t*t).normalize()
      b.print(id,194+t*85,111)
    }else jersey(id)
    return id
  })
  let i=0,j=0
  while(i<edge.length-1||j<outside.length-1){
    const a=edge[i],d=outside[j]
    const next=(i+.5)*(outside.length-1)<(j+.5)*(edge.length-1)?edge[++i]:outside[++j]
    b.triangles.push(a,d,next)
  }
  return outside
}

export function turnDown(b,c,field,inner){
  const [front,rear]=b.outer.grid.map(rows=>rows.at(-1))
  const mid=(front.length-1)/2
  const girth=1+(b.person.physique.neck-1)*.34
  const loose=['lob','bob','waves','coils','fringe','plaits'].includes(b.person.hairstyle)
  for(const s of [-1,1]){
    const seam=[],crown=[],roll=[],middle=[],edge=[],under=[]
    for(let k=0;k<=2*mid;k++){
      const back=k>mid,at=mid+s*(back?2*mid-k:k)
      const i=copy(b,(back?rear:front)[at],c,k<3?.67:.44)
      seam.push(i)
      const h=577+Math.min(Math.max(0,k-1),17-k)*12
      const stitch=1383-.2*(h-575)
      b.print(i,stitch+7,h)
      if(!k)continue
      const a=(k-mid)*Math.PI/(2*mid)
      const [x,y,z]=stand[k]||[75*Math.cos(a),1503+6*Math.sin(a),-6-72*Math.sin(a)]
      // Lay the nape flatter under loose hair and long plaits.
      const tuck=loose?Math.min(1,Math.max(0,(k-4)/4)):0
      const fall=tuck*(field?35:28)
      const u=b.add(chest,c,s*x*girth,y-(field?0:7)-fall,z*girth-(field?0:8)*Math.max(0,1-k/7),.74)
      const radial=b.normals[u].set(s*x,0,z+6).normalize()
      b.print(u,stitch+30,h)
      crown.push(u)
      const [along,station]=leaf[k]||[(2*mid-k)/16,1459]
      const contact=panelPoint(b,b.outer.grid,+back,.5+s*along,
        station+(field?0:Math.max(0,18-3*k)),c,mix(field?6:4,3,tuck))
      const crest=copy(b,u,c,1.12)
      b.points[crest].addScaledVector(radial,mix(field?7:5,3,tuck)).y+=2
      const turn=copy(b,contact,c,.54)
      b.points[turn].addScaledVector(b.normals[turn],field?-5:-3)
      const r=copy(b,contact,c,1.06)
      b.points[r].lerp(b.points[crest],.54).addScaledVector(radial,mix(field?6:4,0,tuck))
      b.rig[4*r+2]=mix(b.rig[4*contact+2],b.rig[4*crest+2],.54)
      b.normals[r].lerp(radial,.56).normalize()
      b.normals[crest].setY(.67).normalize()
      b.normals[turn].setY(-.29).normalize()
      roll.push(crest)
      middle.push(r)
      edge.push(contact)
      under.push(turn)

      // Run the double topstitch from each point around the nape.
      b.print(crest,stitch+32,h)
      b.print(r,stitch+18,h)
      b.print(contact,stitch-4,h)
      b.print(turn,stitch-6,h)
    }
    b.triangles.push(seam[0],seam[1],crown[0])
    b.join(seam.slice(1),crown,true)
    b.join(crown,roll,true)
    b.join(roll,middle,true)
    b.join(middle,edge,true)
    b.join(edge,under,true)
    b.fan([crown[0],roll[0],middle[0],edge[0],under[0],seam[1]])
  }
  if(field){
    const layer=inner===b.person.skin?c:inner
    facing(b,b.base.grid[0][0],front,layer,true)
    facing(b,b.base.grid[1][0],rear,c,false)
  }
}

// Join a half-resolution hood to the exact neckline, including the
// returning side seams. Keep the jumper's rib and the shell separate.
export function stormHood(b,grid,c,inner){
  const front=grid[0].at(-1).slice(),back=grid[1].at(-1)
  const mid=(front.length-1)/2
  const storm=b.g.id==='raincoat'&&(b.hero||b.performance)
  let inside=back
  if(b.base?.ys[0]===1466){
    const layer=inner===b.person.skin?tint(c,.59):inner
    facing(b,b.base.grid[0][0],front,layer,true,true)
    const seam=facing(b,b.base.grid[1][0],back,layer,false,storm)
    if(storm)inside=seam
  }
  const join=(base,rim)=>{
    for(let k=0;k<mid;k++)b.fan([base[2*k+1],base[2*k],rim[k],rim[k+1],base[2*k+2]])
  }
  // Split the atlas seam where the storm flap meets the collar.
  front[mid]=copy(b,front[mid],c,.73)
  for(let q=0;q<2;q++)b.texels[2*front[mid]+q]=Math.round(
    (b.texels[2*front[mid-1]+q]+b.texels[2*front[mid+1]+q])*.5)
  const row=fn=>Array.from({length:mid+1},(_,k)=>fn(k,k*2/mid-1))
  const lip=row((k,s)=>{
    const i=copy(b,front[k*2],c,1.03),p=b.points[i]
    p.y+=storm?15+29*s*s+4*s-3*Math.cos(5*s):12+32*s*s+2*s
    p.x+=s*(storm?9:15)
    p.z+=(storm?4:9)*(1-s*s)
    b.normals[i].set(s,.02,1-Math.abs(s)).normalize()
    b.texels[2*i]=b.texels[2*front[k*2]]
    b.texels[2*i+1]=b.texels[2*front[k*2]+1]-Math.round(7*65535/2048)
    return i
  })
  join(front,lip)
  // Turn the stitched edge over the drawcord channel.
  const band=(lift,depth,shade,x)=>row((k,s)=>{
    const i=copy(b,lip[k],c,shade),n=b.normals[i]
    b.points[i].addScaledVector(n,depth).y+=lift
    n.setY(lift/9).normalize()
    const t=1-Math.abs(s)
    b.print(i,1383-19*t+x,575+96*t)
    return i
  })
  const casing=band(0,0,.82,-7),turn=band(8,1,1.14,2),rim=band(12,-7,.82,11)
  b.join(casing,turn,true)
  b.join(turn,rim,true)
  const lining=row((k,s)=>{
    const end=!k||k===mid
    const i=copy(b,end?rim[k]:back[k*2],c,.52),p=b.points[i]
    if(!end){
      p.y+=storm?54+5*(1-s*s)+4*s-4*Math.cos(6*s):48+15*(1-s*s)
      p.x+=(storm?1:12)*s
      p.z-=(storm?32:21)*(1-s*s)
    }
    b.normals[i].set(-s,.48,1-s*s).normalize()
    b.print(i,194+s*85,78)
    return i
  })
  join(inside,lining)
  // The crown of a dropped hood collapses into a shallow central
  // fold. The last two courses turn under and touch the actual back.
  let last=row((k,s)=>{
    const i=copy(b,lining[k],c,.67)
    b.print(i,1386+Math.sign(s)*Math.abs(s)**.54*39,559)
    return i
  })
  for(const [level,drop,rise,width,shade,h,tilt] of [
    [1452,0,54,.259,1.14,573,.72],
    [1403,33,57,.299,1.02,602,.15],
    [1378,82,44,.298,.94,638,-.09],
    [1358,141,19,.27,.91,666,-.33],
    [1352,148,4,.267,.53,677,-.68]
  ]){
    const next=row((k,s)=>{
      const f=1-Math.abs(s)**1.48
      const y=level-f*drop+6*s
      const fold=1-.21*(1-Math.abs(s))**4
      const i=panelPoint(b,grid,1,.5+s*width,y,c,rise*f*fold+1.8)
      b.paint(c,shade*(.87+.13*fold))
      if(level===1452){
        b.points[i].y+=31*f
        if(storm){
          // Hold the first outward fold clear of the lining on both
          // shoulders. Let the corner return below the rolled lip.
          b.points[i].x+=s*(11+5*s)
          b.points[i].z-=10*s*s
        }
      }
      b.normals[i].set(s,tilt,s*s-1).normalize()
      b.print(i,1383-.2*(h-575)+Math.sign(s)*Math.abs(s)**.54*(38-.048*(h-573)),h)
      return i
    })
    if(level===1452)for(const k of [0,mid]){
      const i=copy(b,back[k*2],c,.65)
      b.print(i,1383,570)
      b.fan([casing[k],turn[k],rim[k],next[k],i])
    }
    b.join(last,next,true)
    last=next
  }
}
