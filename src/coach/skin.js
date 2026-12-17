import {replacement,bonnetStripe} from './personal.js'
import {mix} from '../../Elsewhere/src/math.js'
import {M,rubber,black,iron,chrome,steel,white,ivory,signs,rgb,between} from './mesh.js'

const arc=(v,c,r)=>Math.sqrt(Math.max(0,r*r-(v-c)**2))
export function widthAt(p,x){
  const end=x>0?p.F:-p.R
  const t=between(Math.abs(x),end-(x>0?p.over*2.6:p.over*1.8),end)
  const inset=p.key==='stepside'?.112*between(p.rear-x,0,.17):0
  return p.w-(x>0?p.over:p.over*.79)*t*t-inset
}
export function beltAt(p,x){
  return p.rise?p.sill+p.rise*between(x,p.front,p.rear):p.sill
}
export function topAt(p,x){
  const {front,rear,sill,nose,tail,peak,F,R}=p
  if(x<rear){
    const t=between(x,rear,R)
    return mix(beltAt(p,rear),tail,t*t)+(p.fins?.073:Math.min(.065,p.kick*.54))*Math.sin(t*Math.PI)
  }
  if(x<=front)return beltAt(p,x)
  const h=front+(F-front)*p.hoodAt
  const t=between(x,h,F)
  return x<h?mix(sill,peak,between(x,front,h)):mix(peak,nose,p.soft?t*(.58+.42*t):t)
}
// Allow the outer wings to stand proud of a low bonnet. The backbone
// and shoulders are shared by painted sheet metal and flush lamp covers.
function wingAt(p,x){
  const h=topAt(p,x)
  let top=h
  if(p.key==='gt'&&x>p.front){
    const u=between(x,p.front,p.F)
    top+=.119*u+.074*Math.sin(Math.PI*u)
  }else if(p.key==='muscle'&&x<p.doorB){
    // The rear quarter rolls up over the tyre before dropping to the deck.
    const u=between(x,p.doorB,p.R)
    top+=.059*Math.sin(Math.PI*u)
  }
  for(const axle of p.axles){
    if(p.key==='supercar'&&p.design.index===1&&axle>0&&x>=axle){
      // The wedge has a single swept wing from the tip of the bumper
      // to the crown of the wheel. Its headlamp follows that same plane.
      const t=between(x,p.F,axle)
      top=Math.max(top,mix(p.nose,p.hub+p.arch+.067,t*(1.247-.247*t)),
        p.hub+arc(x,axle,p.arch+.042)+.009)
      continue
    }
    if(Math.abs(x-axle)>p.arch+.09)continue
    top=Math.max(top,p.hub+arc(x,axle,p.arch+(p.rugged?.099:.075))+.031)
  }
  return top
}
function ridgeAt(p,x,h){
  const shoulder=p.soft||p.sport?.042*Math.max(0,1-Math.abs(p.axles.at(-1)-x)/.71):0
  return h+p.camber*.71+shoulder
}
export function bonnet(p,x,u){
  const edge=wingAt(p,x),ridge=ridgeAt(p,x,edge)
  return u<.73?mix(topAt(p,x)+p.camber,ridge,u/.73):mix(ridge,edge,(u-.73)/.27)
}
function rearDoor(p){
  return p.key==='limousine'?p.rear+.131:Math.max(p.rear+.066,p.doorB-.937)
}
function cuts(p,lo,hi,m){
  const steps=m.fine?12:m.near?8:4
  const line=[lo,hi,p.doorB,p.doorA,p.rear,p.front,p.front+(p.F-p.front)*p.hoodAt]
  if(p.fourDoor)line.push(rearDoor(p))
  if(m.near)line.push(p.F-p.over*2.6,p.F-p.over,p.R+p.over)
  if(m.fine)line.push(p.cabEnd,p.crown,p.F-.037,p.F-.31,p.R+.07,p.R+.28,p.rear-.181,p.R+p.over*1.8)
  if(p.soft&&m.fine)for(let i=1;i<5;i++)line.push(mix(p.front,p.F,i*.2))
  if(p.sport&&m.near)line.push(p.F-(p.key==='prototype'?.59:.46),p.F-.088)
  for(const x of p.axles)for(let i=0;i<=steps;i++)line.push(x-p.arch*Math.cos(i*Math.PI/steps))
  return line.filter(x=>x>=lo&&x<=hi).sort((a,b)=>a-b)
    .filter((x,i,a)=>!i||x-a[i-1]>.0001)
}
function flank(p,x,axis,s){
  const {floor,arch,hub,waist,skirt}=p
  const taper=between(Math.abs(x),p.F-(p.soft?.57:.294),p.F)
  const h=wingAt(p,x),w=widthAt(p,x)
  const wheel=axis!=null,dy=wheel?arc(x,axis,arch):0
  const b=wheel?Math.max(floor,hub+dy):floor+taper*(p.sport?.063:p.flatNose?.044:.093)
  const flare=wheel?p.crease*(.35+.65*dy/arch)+p.fender:0
  const neck=wheel?Math.min(h-.037,b+.025):b+skirt
  const shoulder=Math.max(neck+.002,h-Math.min(waist,(h-b)*.47))
  const lip=Math.min(shoulder-.02,neck)
  const step=wheel?b+.018:b+skirt
  const at=(y,z)=>[x,y,s*z]
  const wrap=p.soft?.057:p.sport?.031:p.flatNose?.006:.024
  return {h,w,b,at,ring:[
    at(b,w+(wheel?p.fender+.014:-skirt*.76-wrap*.68)),at(Math.min(lip,step),w+flare-(wheel?0:wrap)),
    at(shoulder,w+.004+flare*.19),at(h-.012,w-waist*.61),at(h,w-waist)
  ]}
}
function bodyColour(p,x){
  const patrol=p.key==='police'&&x>=(p.fourDoor?rearDoor(p):p.doorB)||p.key==='sheriff'&&x>=p.doorB
  if(patrol&&x<p.doorA)return [ivory,M.matte]
  if(p.key==='surf'&&x<p.rear)return [ivory,M.matte]
  return [white,M.paint]
}
function topSheet(m,p,a,b,s){
  const x=(a.ring[0][0]+b.ring[0][0])*.5
  if(x>p.rear&&x<p.front)return
  if((p.bed||p.troopBed)&&x<p.rear)return
  if(!m.near){
    if(s===1)m.quad(a.ring[4],b.ring[4],b.at(b.h,-b.ring[4][2]),a.at(a.h,-a.ring[4][2]),white,M.paint)
    return
  }
  for(const edge of [a,b]){
    const [v,y,z]=edge.ring[4]
    edge.ridge=[v,ridgeAt(p,v,y),z*.73]
    edge.spine=[v,topAt(p,v)+p.camber,0]
  }
  m.quad(a.ring[4],b.ring[4],b.ridge,a.ridge,0xf7f7f7,M.paint)
  m.quad(a.ridge,b.ridge,b.spine,a.spine,white,M.paint)
  bonnetStripe(m,p,a,b)
  if(m.fine&&x>p.front+.015){
    const f=p.face.hood
    const point=(row,u,v=.003)=>[row.spine[0],mix(row.spine[1],row.ridge[1],u)+v,row.ridge[2]*u]
    const line=f===3?.998:.87
    m.quad(point(a,line),point(b,line),point(b,line+.013),point(a,line+.013),0x666363,M.paint)
    if(f===2||f===4||p.sport){
      const u=f===2?.46:.66,t=p.sport?.018:.012
      m.quad(point(a,u-.11),point(b,u-.11),point(b,u,t),point(a,u,t),white,M.paint)
      m.quad(point(a,u,t),point(b,u,t),point(b,u+.067),point(a,u+.067),0xbdbdbd,M.paint)
    }
    if(p.key==='tuner'||p.key==='desert'||p.key==='rally'){
      m.quad(point(a,.061,.009),point(b,.061,.009),point(b,.347,.009),point(a,.347,.009),white,M.secondary)
    }
  }
}
function flankTrim(m,p,a,b,s,axle){
  const x1=a.ring[0][0],x2=b.ring[0][0],x=(x1+x2)*.5
  const inDoor=x>p.doorB&&x<p.doorA
  const period=p.fins||p.era<1975
  const at=(e,y,t=.01)=>{
    const a=e.ring[1],b=e.ring[2]
    const z=mix(a[2],b[2],between(y,a[1],b[1]))
    return [e.ring[0][0],y,z+s*t]
  }
  const band=(u,v,col,tex,offset=.009)=>{
    if(Math.min(a.h,b.h)-u<Math.max(a.b,b.b)+.005)return
    m.quad(at(a,a.h-u,offset),at(b,b.h-u,offset),at(b,Math.max(b.b+.005,b.h-v),offset),at(a,Math.max(a.b+.005,a.h-v),offset),col,tex)
  }
  if(p.owner.kind==='restored'&&!p.bus&&!p.fins){
    band(.069,.088,chrome,M.chrome,.014)
    band(.093,.103,p.owner.ink,M.matte,.014)
  }
  if(p.owner.kind==='custom'&&!p.bus&&!p.fins&&!p.sport){
    band(.149,.255,white,M.secondary,.02)
    band(.26,.281,p.owner.ink,M.matte,.021)
  }
  if(p.fins){
    const accent=e=>{
      const t=between(-e.ring[0][0],.21,-p.R)
      return p.sill-.168+(.156+p.finHeight*.23)*t*t*(3-2*t)
    }
    const q=(e,v)=>{
      const tail=between(-e.ring[0][0],-p.R-p.finReach,-p.R)
      const y=accent(e)+v*(1+tail*1.148)-tail*.021
      const [x,,z]=at(e,y,.022)
      return [x,y,s*Math.max(Math.abs(z),p.w+.033*tail)]
    }
    m.quad(q(a,.04),q(b,.04),q(b,-.044),q(a,-.044),ivory,M.matte)
    if(m.near)for(const h of [-.053,.04])m.quad(q(a,h),q(b,h),q(b,h+.015),q(a,h+.015),chrome,M.chrome)
  }else if(p.key==='taxi'||p.key==='medic'||p.key==='plumber'||p.key==='post'||p.key==='rescue'||p.key==='patrol'){
    band(.102,.196,p.key==='medic'?0xb9de34:white,p.key==='taxi'?M.diamond:M.secondary,.019)
    if(m.near)band(.207,.221,white,M.secondary,.018)
  }else if(p.key==='pickup'&&p.design.index!==2||p.key==='stepside'||p.key==='surf'||p.contrast===2&&p.era<1997&&p.key!=='limousine'&&!p.rugged&&!p.high&&!p.sport){
    band(.111,.211,0xd7d4c8,M.secondary,.015)
    if(m.near)band(.096,.112,chrome,M.chrome,.016)
  }else if(!p.bow&&(p.trim===2||p.trim===4)||period||p.key==='limousine'){
    band(.098,.125,period||p.key==='limousine'?chrome:rubber,period||p.key==='limousine'?M.chrome:M.rubber)
  }
  if(!m.fine)return
  if(!p.high&&!p.fins&&!p.panel&&!p.brass){
    const press=e=>Math.min(e.h-.071,e.h-(p.soft?.254:.183)+p.kick*between(p.front-e.ring[0][0],0,p.front-p.R))
    const y=press(a),z=press(b)
    if(y>a.b+.023&&z>b.b+.023){
      const rail=(u,v,h,k,c,t)=>m.quad(at(a,y+u,h),at(b,z+u,h),at(b,z+v,k),at(a,y+v,k),c,t)
      if(p.key==='police'||p.key==='limousine'||p.key==='executive'){
        rail(-.073,-.088,.016,.016,chrome,M.chrome)
        rail(-.089,-.107,.016,.016,rubber,M.rubber)
      }else if(p.soft||p.sport||p.trim===3){
        rail(.026,.006,.003,.021,white,M.paint)
        rail(.006,-.022,.021,.003,p.bow?0xdddddd:0xbebebe,M.paint)
      }
    }
    if(!axle&&p.era<2006&&Math.min(a.h,b.h)>p.floor+.392&&p.trim!==3){
      const ridge=p.floor+(p.key==='limousine'?.227:.174)
      const mould=(y,d,offset,t,c)=>m.quad(at(a,y,offset),at(b,y,offset),at(b,y+d,offset),at(a,y+d,offset),c,t)
      mould(ridge,.034,.013,M.rubber,0x383938)
      mould(ridge+.032,.012,.015,period||p.key==='limousine'?M.chrome:M.steel,period?chrome:steel)
    }
  }
  if(x>p.rear&&x<p.front){
    band(.014,.039,p.era<1989?chrome:rubber,p.era<1989?M.chrome:M.rubber,.003)
    if(!axle){
      const h=p.floor+.111
      m.quad(at(a,h,.006),at(b,h,.006),at(b,h-.046,.006),at(a,h-.046,.006),p.sport?black:0x888888,p.sport?M.rubber:M.paint)
      if(p.trim%2===0||p.key==='limousine'||period)m.quad(at(a,h+.034),at(b,h+.034),at(b,h+.048),at(a,h+.048),chrome,M.chrome)
      if(p.key==='woodie'){
        const top=p.sill-.082
        m.quad(at(a,h+.064,.013),at(b,h+.064,.013),at(b,top,.013),at(a,top,.013),0x905336,M.wood)
        for(const y of [top,h+.071])m.quad(at(a,y,.019),at(b,y,.019),at(b,y-.032,.019),at(a,y-.032,.019),0xd69f61,M.wood)
      }
    }
  }
  if(axle!=null&&p.rugged){
    const pt=(e,i)=>[e.ring[i][0],e.ring[i][1],s*(Math.abs(e.ring[i][2])+.008)]
    m.quad(pt(a,0),pt(b,0),pt(b,1),pt(a,1),iron,M.rubber)
  }
  if(inDoor&&p.key==='sheriff')band(.236,.307,0x9c7438,M.matte,.025)
}
export function shell(m,p,lo=p.R,hi=p.F){
  const {w,floor,arch,axles}=p
  const line=cuts(p,lo,hi,m)
  for(let j=1;j<line.length;j++){
    const x1=line[j-1],x2=line[j],mid=(x1+x2)*.5
    const axis=axles.find(a=>Math.abs(mid-a)<arch)
    for(const s of signs){
      const a=flank(p,x1,axis,s),b=flank(p,x2,axis,s)
      const at=(x,h,z)=>[x,h,z*s]
      const [c,t]=replacement(p,mid,s)??bodyColour(p,mid)
      const side=()=>{
        const A=a.ring,B=b.ring
        if(m.fine){
          for(let i=1;i<5;i++){
            const multiplier=[0,.66,1,.962,1][i]
            m.quad(A[i-1],B[i-1],B[i],A[i],rgb(c,multiplier),t)
          }
        }else if(m.near){
          m.quad(A[0],B[0],B[2],A[2],c,t)
          m.quad(A[2],B[2],B[4],A[4],c,t)
        }else m.quad(A[0],B[0],B[4],A[4],c,t)
        flankTrim(m,p,a,b,s,axis)
        // The slim canopies on the racers sit inboard of the shoulders.
        // Join them with a return which moves with each door.
        if(mid>p.rear&&mid<p.front&&Math.abs(p.glassW-(w-p.waist))>.003){
          m.quad(A[4],B[4],at(x2,beltAt(p,x2)-.008,p.glassW),at(x1,beltAt(p,x1)-.008,p.glassW),c,t)
        }
        if(m.fine&&mid>p.doorB&&mid<p.doorA){
          const u=e=>at(e.ring[0][0],e.h-.045,w-.047),v=e=>at(e.ring[0][0],e.b,w-.045)
          m.quad(v(a),v(b),u(b),u(a),0x2c2e30,M.fabric)
          m.quad(u(a),u(b),b.ring[4],a.ring[4],rubber,M.rubber)
          m.quad(v(a),v(b),B[0],A[0],iron,M.steel)
          for(const e of [a,b]){
            const x=e.ring[0][0]
            if(Math.abs(x-p.doorA)<.0002||Math.abs(x-p.doorB)<.0002)m.fan([...e.ring,u(e),v(e)],0x999999,M.paint)
          }
        }
      }
      const leaf=mid>p.doorB&&mid<p.doorA
      if(p.bus&&p.cabover&&s<0&&leaf){
        // The full-height passenger gate replaces the lower door as well.
      }else if(m.near&&leaf)m.door(s,side)
      else side()
      topSheet(m,p,a,b,s)
      if(axis!=null&&m.near){
        const z=p.track-p.tyreWidth*.58-.037,h=Math.min(p.sill-.042,p.hub+p.arch+.029)
        const insideA=at(x1,a.b,z),insideB=at(x2,b.b,z)
        // Open at the bottom and behind the wheel, with a dark recessed
        // well. No painted polygons and no solid slab through the tyres.
        m.quad(a.ring[0],b.ring[0],insideB,insideA,0x252321,M.rubber)
        if(b.b===floor){
          if(a.b>floor)m.tri(insideA,insideB,at(x1,floor,z),black,M.rubber)
        }else if(a.b===floor)m.tri(insideA,insideB,at(x2,floor,z),black,M.rubber)
        else m.quad(insideA,insideB,at(x2,floor,z),at(x1,floor,z),black,M.rubber)
        if(m.fine){
          const thick=p.rugged?.063:p.key==='dually'||p.key==='desert'?.065:p.sport?.033:.029
          const reach=p.fender+.036
          const curve=(x,h,d,z)=>at(axis+(x-axis)*(1+d/arch),p.hub+(h-p.hub)*(1+d/arch),widthAt(p,x)+z)
          const edge=(d,z,col,tex,d1,z1)=>m.quad(curve(x1,a.b,d,z),curve(x2,b.b,d,z),curve(x2,b.b,d1,z1),curve(x1,a.b,d1,z1),col,tex)
          const dark=p.rugged&&!['military','desert','field'].includes(p.key)
          edge(-.009,reach-.032,0x252527,M.rubber,.004,reach)
          edge(.004,reach,dark?iron:0xd6d6d6,dark?M.rubber:M.paint,thick,reach)
          edge(thick,reach,dark?rubber:c,dark?M.rubber:t,thick+.022,.004)
          if((p.fins||p.era<1973&&!p.rugged)&&p.key!=='stepside')edge(.004,reach+.002,chrome,M.chrome,.016,reach+.004)
          if(Math.min(a.h,b.h)>h)m.quad(at(x1,h,z),at(x2,h,z),insideB,insideA,black,M.rubber)
        }
      }
    }
  }
  for(const x of [lo,hi]){
    const {ring,at}=flank(p,x,null,1)
    if(!m.near){
      m.quad(ring[0],ring[4],at(ring[4][1],-ring[4][2]),at(ring[0][1],-ring[0][2]),white,M.paint)
      continue
    }
    for(let i=1;i<5;i++){
      const a=ring[i-1],b=ring[i]
      m.quad(a,b,at(b[1],-b[2]),at(a[1],-a[2]),white,M.paint)
    }
    const h=ring[4][1],z=ring[4][2],mid=at(h,0)
    for(const s of signs){
      const ridge=at(ridgeAt(p,x,h),z*.73*s)
      m.tri(mid,at(h,z*s),ridge,white,M.paint)
      m.tri(mid,ridge,at(topAt(p,x)+p.camber,0),white,M.paint)
    }
  }
  // Keep footwells, sills and the underside closed with either leaf open.
  m.box((lo+hi)/2,floor+.018,0,hi-lo-.193,.052,2*(p.track-p.tyreWidth*.61),black,M.steel)
  if(!m.near)return
  for(const axis of axles){
    if(axis<lo||axis>hi)continue
    for(const d of signs)for(const s of signs){
      const x=axis+d*arch,z=(p.track-p.tyreWidth*.61)*s
      // Return the stamping from the wing lip to the rocker at each end
      // of the opening. The two profiles have different lateral offsets.
      const outer=flank(p,x,axis,s).ring,inner=flank(p,x,null,s).ring
      m.quad(outer[0],outer[1],inner[1],inner[0],0xababab,M.paint)
      m.quad(outer[1],outer[2],inner[2],inner[1],0xdcdcdc,M.paint)
      if(p.hub>floor)m.quad([x,floor,z],[x,p.hub,z],outer[0],inner[0],rubber,M.rubber)
      if(p.hub>floor){
        const lip=widthAt(p,x)+p.fender+.029
        const at=(dx,dy,z)=>[x+d*dx,dy,s*z]
        const sill=Math.max(floor,inner[0][1])
        const a=at(-.003,p.hub,lip),b=at(.037,p.hub,lip),c=at(.064,sill,lip-.042),e=at(.022,sill,lip-.048)
        const col=p.rugged?rubber:0xd7d7d7,tex=p.rugged?M.rubber:M.paint
        m.quad(a,b,c,e,col,tex)
        m.quad(a,e,at(.022,sill,lip-.137),at(0,p.hub,lip-.137),iron,M.rubber)
        m.quad(b,c,at(.089,sill,lip-.162),at(.067,p.hub,lip-.138),col,tex)
      }
    }
  }
  if(m.near)for(const s of signs){
    const [ar,af]=[axles.at(-2),axles.at(-1)]
    const a=Math.max(lo,ar+arch),b=Math.min(hi,af-arch)
    if(b>a){
      const dark=p.era<1994||p.rugged||p.sport
      m.block((a+b)*.5,floor+.011,s*(w-.084),b-a,.088,.196,.032,dark?rubber:0xababab,dark?M.rubber:M.paint)
    }
  }
}
export function handle(m,p,x,s,y=p.sill-.135){
  const chromeHandle=p.era<1993||p.key==='limousine'||p.fins
  const z=s*(p.w+.021)
  if(!m.near)return
  m.box(x,y,z,.185,.056,.02,0x2d2c29,M.rubber)
  m.box(x+.004,y+.008,z+s*.021,.148,.028,.028,chromeHandle?chrome:0xe2e2e2,chromeHandle?M.chrome:M.paint)
  if(m.fine)m.disk([x-.064,y-.006,z+.037*s],.012,steel,M.chrome,7,2)
}
function doorCard(m,p,s){
  // Leave the footwell clear even with a short wheelbase or large tyres.
  const a=Math.max(p.doorB+.036,p.axles[0]+p.arch+.021)
  const b=Math.min(p.doorA-.035,p.axles.at(-1)-p.arch-.042)
  if(b-a<.324)return
  const z=s*(p.w-.067),x=(a+b)/2,lo=p.floor+.079,hi=p.sill-.057,h=hi-lo
  const colour=p.sport?0x35272a:p.era<1971?0x60493a:0x383939
  m.box(x,(lo+hi)/2,z,b-a,h,.047,colour,M.fabric)
  m.box(x,hi-h*.097,z-s*.027,b-a-.052,.046,.014,black,M.rubber)
  m.box(x,hi-h*.083,z-s*.039,b-a-.052,.012,.011,p.era<1984?chrome:steel,M.chrome)
  const cx=mix(a,b,.671)
  m.block(x,hi-h*.412,z-s*.052,(b-a)*.716,.064,.117,.036,rubber,M.fabric)
  m.bar([cx-.122,hi-h*.404,z-s*.079],[cx,hi-h*.182,z-s*.063],.034,.051,iron,M.steel)
  m.box(cx,hi-h*.176,z-s*.036,.147,.031,.045,chrome,M.chrome)
  if(b-a>.622){
    const r=Math.min(h*.133,.081),pos=[b-.135,lo+h*.214,z-s*.029]
    m.disk(pos,r,iron,M.rubber,10,2)
    m.disk([pos[0],pos[1],pos[2]-s*.004],r*.862,black,M.grille,10,2)
    m.block(a+(b-a)*.313,lo+h*.179,z-s*.036,(b-a)*.576,.093,.062,.022,0x262626,M.fabric)
  }
}
// Clip a stripe where it crosses a moving panel. The separate fragments
// share exact end points with the doors closed.
function flash(m,p,s,points){
  const at=(x,y)=>[x,y,s*(p.w+.035)]
  const split=(ring,x,d)=>{
    const out=[]
    for(let i=0;i<ring.length;i++){
      const a=ring[i],b=ring[(i+1)%ring.length]
      if((a[0]-x)*d>=0)out.push(a)
      if((a[0]-x)*(b[0]-x)<0)out.push(at(x,mix(a[1],b[1],(x-a[0])/(b[0]-a[0]))))
    }
    return out
  }
  const ring=points.map(([x,y])=>at(x,y))
  m.fan(split(ring,p.doorB,-1),white,M.secondary)
  m.door(s,()=>m.fan(split(split(ring,p.doorB,1),p.doorA,-1),white,M.secondary))
  m.fan(split(ring,p.doorA,1),white,M.secondary)
}
export function seams(m,p){
  const {w,floor,rear,front,doorA,doorB,sill}=p
  if(!m.near)return
  for(const s of signs){
    const z=s*(w+.016)
    const seam=(x,lo,shift=0)=>{
      const axis=p.axles.find(a=>Math.abs(a-x)<p.arch)
      if(axis!=null)lo=Math.max(lo,p.hub+arc(x,axis,p.arch)+.036)
      const y=beltAt(p,x)-.025
      m.quad([x-.006,lo,z],[x+.006,lo,z],[x+shift+.006,y,z],[x+shift-.006,y,z],0x343535,M.rubber)
    }
    m.door(s,()=>{
      handle(m,p,doorB+.151,s,beltAt(p,doorB+.151)-.127)
      if(m.fine)doorCard(m,p,s)
    })
    seam(doorA,floor+.083,-.014);seam(doorB,floor+.077)
    if(p.fourDoor&&doorB-rear>.62&&!p.panel&&!p.bus){
      const back=rearDoor(p)
      seam(back,floor+.093,.031)
      if(p.key==='limousine')seam(back+1.095,floor+.06)
      handle(m,p,back+.186,s,beltAt(p,back+.186)-.127)
    }
    if(p.bed&&p.rear>p.R+.55)seam(rear-.018,floor+.047)
    if(p.panel){
      seam(p.R+.313,floor+.081)
      if(p.key!=='surf')handle(m,p,doorB-.19,s)
      if(doorB-.42>p.R+.34)m.box((doorB+p.R)/2,sill-.31,z,doorB-p.R-.58,.026,.015,iron,M.steel)
    }
    if(p.key==='tuner'){
      const a=p.axles[0]+p.arch+.042,b=Math.min(doorA,p.axles.at(-1)-p.arch-.049)
      const length=b-a
      const at=(u,v)=>[mix(a,b,u),mix(floor+.131,sill-.137,v)]
      if(length>.641){
        const bands=p.design.index%2?4:3
        for(let i=0;i<bands;i++){
          const u=i*.587/bands
          const z=.462-u*.157
          flash(m,p,s,[at(u,1-i*.046),at(u+.398/bands,.926-i*.054),at(u+z+.318/bands,.096),at(u+z,.069)])
        }
        flash(m,p,s,[at(0,.226),at(.584,.119),at(.991,.067),at(.012,.008)])
      }
    }else if((p.key==='rally'||p.key==='desert')&&p.axles[0]+p.arch<doorA){
      const start=p.axles[0]+p.arch+.036
      for(let i=0;i<4;i++){
        const x=start+i*.218
        const l=(a,y)=>[a,y,z+s*.017]
        const draw=()=>m.quad(l(x,floor+.121),l(x+.137,floor+.121),l(x+.435,sill-.215),l(x+.324,sill-.237),white,M.secondary)
        if(x>=doorB&&x+.435<=doorA)m.door(s,draw)
        else if(x+.435<doorB)draw()
      }
    }
    if(p.utility&&!p.high&&p.floor>.232){
      const a=Math.max(rear,p.axles[0]+p.arch),b=Math.min(front,p.axles.at(-1)-p.arch)
      if(b-a>.184){
        m.box((a+b)/2,floor+.022,z,b-a,.062,.176,rubber,M.tread)
        m.box((a+b)/2,floor+.004,z+s*.085,b-a,.034,.025,chrome,M.chrome)
      }
    }
  }
}
export function undercarriage(m,p){
  const {w,floor,axles,track,hub,R,F}=p
  const a=axles[0],b=axles.at(-1)
  for(const s of signs){
    m.box(0,Math.max(floor-.015,.132),w*s*.427,F-R-.14,.116,.121,iron,M.steel)
    if(m.near&&p.high){
      const x=(axles.at(-2)+b)/2
      m.block(x,.483,s*(w-.326),Math.min(1.12,b-a-.45),.361,.581,.048,steel,M.steel)
      for(const d of signs){
        m.box(x+d*.326,.483,s*(w-.033),.048,.381,.033,rubber,M.rubber)
        m.box(x+d*.326,.667,s*(w-.326),.048,.039,.614,rubber,M.rubber)
        m.box(x+d*.326,.569,s*(w-.693),.073,.373,.231,iron,M.steel)
      }
    }
  }
  for(const x of axles){
    m.box(x,hub-.022,0,.129,.115,track*2,iron,M.steel)
    if(m.near){
      m.beam([x-.107,hub,0],[x+.107,hub,0],.151,iron,M.steel,9,.116)
      for(const s of signs){
        const z=track*s*.681
        m.beam([x-.086,hub-.081,z],[x+.163,floor+.258,z],.043,steel,M.steel,5)
      }
    }
  }
  if(!m.fine)return
  const y=Math.max(.126,floor-.062)
  m.beam([a,y,0],[b,y,0],.054,steel,M.steel,7)
  m.beam([a-.412,y,-.383],[b,y,-.383],.033,0x8d8278,M.steel)
  m.block(a+.381,y+.008,-.384,.553,.143,.233,.043,steel,M.steel)
  m.block(b-.173,y+.072,0,.674,.195,.621,.145,iron,M.steel)
}
