import {add,at,dist,dot,normal,scale,segDist2,sub,unit} from './geo.js'
import {T} from './surfaces.js'

// A stepped fire wall closes the end of a roof. In a folded house a gable
// may be an internal joint between wings. Only follow exterior edges that
// exist on the parcel, leaving the courtyard and hip valleys untouched.
export function gableEnds(f,a,plan){
  if(!plan.rise||plan.shell||plan.main||plan.utility||f.holes?.length)return
  const village=a.lane==='village'
  if(village&&(a.seed>>>6)%7<2)return
  const ends=[]
  for(const part of plan.parts||[plan]){
    if(part.pyramid||part.rise<.76||part.depth<3.42)continue
    if(!village&&(part.inset>.09||a.lane==='shikumen'&&a.block%3!==2))continue
    for(const side of [-1,1]){
      const [p,r]=side<0?[part.ps[0],part.ps[3]]:[part.ps[1],part.ps[2]]
      if(!f.p.some((v,i)=>{
        const next=f.p[(i+1)%f.p.length]
        return segDist2(p,v,next)<.0036&&segDist2(r,v,next)<.0036
      }))continue
      const span=dist(p,r),u=unit(sub(r,p))
      if(span<3.41||Math.abs(dot(u,part.u))>.18)continue
      const n=normal(u),sign=dot(n,part.u)*side>0?1:-1
      const out=[sign*n[0],sign*n[1]]
      // A hip sheds water towards a low end parapet. Leave tall
      // enclosing walls on the older courts and exposed gables.
      const low=village&&part.inset>.5&&(a.block>>>1)%3!==2
      const rise=low?Math.min(.876,Math.max(.428,part.rise*.358)):part.rise
      const count=low||span<5.2||!village?3:span>8.5&&(a.block+a.variant)%3===2?7:5
      const extra=low?.319:village?.253+.142*a.variant:.264
      const levels=[]
      for(let i=0;i<count;i++){
        const h=Math.min(1,2*Math.min(i+1,count-i)/count)
        levels.push(rise*h+extra)
      }
      const moon=village&&rise>1.33&&a.seed%5<3
      ends.push({p,u,out,span,levels,white:village?a.c:scale(a.c,1.02),cap:a.roof,village,moon})
    }
  }
  return ends.length?ends:undefined
}

export function laneRoof(f,a,plan){
  const cover=f.tags['roof:material']
  if(!plan.rise||cover&&cover!=='roof_tiles'&&cover!=='slate')return
  plan.colour=a.roof
  for(const part of plan.parts||[])part.colour=a.roof
  if(!plan.shell)plan.skin=T.greyTile
  const ends=gableEnds(f,a,plan)
  if(ends)plan.fireWalls=ends
}

// Align the dark tile line at both distances. The outer face and coping
// define the far silhouette. The close batch adds wall thickness, inset
// stone beneath the coping and an upturned tile at every free end.
function bands(w,draw){
  const {p,u,out,span,levels}=w,n=levels.length
  const q=(x,d)=>add(add(p,u,x),out,d)
  for(let j=0;j<n;j++){
    const h=levels[j],l=span*j/n,r=span*(j+1)/n
    draw(q,l,r,h,levels[j-1]||0,levels[j+1]||0)
  }
}
export function fireWalls(tile,walls,y,reserve){
  const m=tile.base,n=tile.near
  for(const w of walls){
    const {u,span,cap,white,village}=w
    const finish=village?T.limewash:T.brick
    reserve(add(add(w.p,u,span*.5),w.out,-.113),u,span,.312)
    const facing=scale(white,.871)
    if(w.moon){
      const cx=add(w.p,u,span*.5),y0=y+.823
      const pt=(theta,r,d)=>at(add(add(cx,u,Math.cos(theta)*r),w.out,d),y0+Math.sin(theta)*r)
      let a=Math.PI/8
      for(let j=1;j<=8;j++){
        const b=a+Math.PI/4
        n.tri(at(add(cx,w.out,.038),y0),pt(a,.371,.038),pt(b,.371,.038),0x222526,T.solid)
        n.quad(pt(a,.347,.069),pt(b,.347,.069),pt(b,.435,.069),pt(a,.435,.069),cap,T.slab)
        a=b
      }
      n.panel(add(cx,w.out,.052),u,y0-.272,.544,.544,facing,T.screen,2,2)
    }
    bands(w,(q,l,r,h,prev,next)=>{
      const z=y+h,x=(l+r)*.5,width=r-l
      m.wall(q(l,.029),q(r,.029),y-.05,h+.05,white,finish,width/2.55,h/2.55,l/2.55)
      m.wall(q(l,-.231),q(r,-.231),y,h,facing,finish,width/2.55,h/2.55,l/2.55)
      for(const [end,bottom] of [[l,prev],[r,next]])if(h>bottom)
        m.wall(q(end,-.231),q(end,.029),y+bottom,h-bottom,facing,finish,.119,(h-bottom)/2.55)
      m.panel(q(x,.064),u,z-.127,width,.141,cap,T.seam,width/.27,1)
      m.panel(q(x,-.287),u,z-.127,width,.141,cap,T.seam,width/.27,1)
      m.flat(q(x,-.1115),u,z+.014,width,.351,cap,T.greyTile,width/2.5,.144)
      n.panel(q(x,.053),u,z-.263,width,.134,scale(white,.746),T.slab)
      for(const [end,c,sign] of [[l,prev,1],[r,next,-1]])if(h>c){
        const ink=scale(cap,1.32)
        const a=at(q(end+sign*.283,-.117),z+.008),b=at(q(end+sign*.026,-.117),z+.263)
        n.beam(a,b,.079,ink,T.clay,5,.034,true)
        n.wall(q(end,-.287),q(end,.064),z-.127,.141,cap,T.clay)
        const pos=end+sign*.143
        n.panel(q(pos,.068),u,z-.48,.232,.221,cap,T.stone)
        n.panel(q(pos,.069),u,z-.529,.154,.059,cap,T.slab)
        n.panel(q(pos,.076),u,z-.441,.157,.157,facing,T.fret)
      }
    })
  }
}

export function distantGables(walls,y,origin,vertex,indices){
  for(const w of walls){
    const put=(p,h,c)=>vertex(p[0]-origin[0],y+h,p[1]-origin[1],c,78)
    bands(w,(q,l,r,h)=>{
      const panel=(d,lo,hi,c)=>{
        const a=q(l,d),b=q(r,d)
        const i=put(a,lo,c),j=put(b,lo,c),k=put(b,hi,c),m=put(a,hi,c)
        indices.push(i,j,k,k,m,i)
      }
      panel(.029,-.05,h-.127,w.white)
      panel(.064,h-.127,h+.014,w.cap)
    })
  }
}
