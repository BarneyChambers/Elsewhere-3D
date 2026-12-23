import {at,normal} from './geo.js'
import {T} from './surfaces.js'

const sides=[-1,1],cream=0xf2e8ce,brass=0xb89354,iron=0x243b39
const red=0xb62329,ink=0x182939,white=0xf6f3e7,silver=0xb2bfc1

// The centre of a large fascia carries two full-height panels. Keep the
// station to the reader's left from both the footway and carriage windows.
export function russianBoard({m,n,tile,u,q,y,span,z,side,hub,halt,colour,name,title,supports}){
  const wide=span>=7.7,back=halt?iron:ink,trim=hub?red:brass
  const box=(x,d,h,w,t,r,c,batch=m)=>batch.box(q(side*x,z+side*d),y+h,w,t,r,c,T.enamel,u,true)
  const label=(x,h,w,t,text,c,paint)=>{
    tile.label(q(side*x,z+side*.092),u,y+h,w,t,text,c,side,{ink:paint,metro:'badge',glow:true},true)
  }
  box(0,0,2.18,span-.156,.947,.145,back)
  box(0,0,2.18,span-.107,.065,.173,trim)
  box(0,0,3.009,span-.12,.066,.171,colour)
  if(wide){
    const edge=Math.min(1.35,span*.113),width=span-edge*2-.292
    const left=width*(hub?.548:.484),right=width-left
    label(-right*.5-.034,2.269,left,.712,name,cream,ink)
    label(left*.5+.034,2.269,right,.712,title,colour,white)
    // A winged wheel at either end of the enamel board. Its colour band
    // continues under the entire station, including the through platform.
    for(const dir of sides){
      const x=(span/2-.133-edge*.5)*dir
      box(x,.078,2.254,edge,.754,.017,back)
      for(const [depth,r,c] of [[.087,.242,trim],[.102,.186,white],[.115,.109,colour]]){
        const p=k=>at(q(side*x,z+side*k),y+2.631)
        m.beam(p(depth),p(depth+.014),r,c,T.enamel,12,r,true)
      }
      for(const s of sides)for(let j=0;j<3;j++){
        const w=(edge*.5-.259)*(1-j*.222)
        box(x+s*(.206+w/2),.099,2.529+j*.095,w,.044,.02,white,n)
      }
    }
  }else{
    // At a halt the passenger walk can displace a support to the outer
    // edge of the lean-to. Inset both captions between the actual posts.
    let width=span-.288
    if(halt)for(const p of supports)if((p.z-z)*side>0)width=Math.min(width,2*Math.abs(p.x)-.387)
    label(0,2.564,width,.441,name,cream,ink)
    label(0,2.249,width,.312,title,colour,white)
  }
}

function gable({m,n,point,span,depth,q,y,u,hub,colour}){
  const w=depth/2,top=hub?4.396:4.325,trim=hub?silver:brass
  for(const side of sides){
    const x=side*span/2,p=(z,h,d=0)=>point(x+side*d,z,h)
    const axis=normal(u).map(k=>-k*side)
    if(!hub){
      m.tri(p(-w,3.179),p(w,3.179),p(0,top),iron,T.boards)
      for(const s of sides){
        m.beam(p(s*w,3.21,.021),p(0,top,.021),.069,cream,T.wood,6)
        n.beam(p(s*1.278,3.215,.032),p(s*.503,3.637,.032),.037,trim,T.wood,6)
        n.beam(p(s*.522,3.192,.047),p(s*.522,3.878,.047),.029,trim,T.wood,6)
      }
    }
    m.beam(p(-w,3.225),p(w,3.225),.067,hub?colour:cream,T.enamel,7)
    m.beam(p(0,3.196),p(0,top-.027),.065,trim,T.metal,6)
    const h=hub?3.735:3.657,r=hub?.453:.361
    m.beam(p(0,h,-.071),p(0,h,.091),r+.049,trim,T.metal,16,r+.049,true)
    m.panel(q(x+side*.097,0),axis,y+h-r,r*2,r*2,cream,T.clock)
  }
}

function envelope(a,profile,c,surface,thick,trim){
  const {m,n,span,point,hub,end,centre}=a
  const xs=[-span/2-.062,span/2+.062]
  const rafters=hub?8:end?5:3
  for(let i=1;i<profile.length;i++){
    const [z,h]=profile[i-1],[w,t]=profile[i]
    const p=(x,k=0)=>point(x,z+centre,h-k),r=(x,k=0)=>point(x,w+centre,t-k)
    m.quad(p(xs[0]),p(xs[1]),r(xs[1]),r(xs[0]),c,surface,span/2,(w-z)/2)
    m.quad(p(xs[0],thick),r(xs[0],thick),r(xs[1],thick),p(xs[1],thick),iron,T.metal)
    for(const x of xs)m.quad(p(x),r(x),r(x,thick),p(x,thick),trim,T.enamel)
    if(i===1)m.quad(p(xs[0]),p(xs[0],thick),p(xs[1],thick),p(xs[1]),trim,T.enamel)
    if(i===profile.length-1)m.quad(r(xs[0]),r(xs[0],thick),r(xs[1],thick),r(xs[1]),trim,T.enamel)
    for(let j=0;j<=rafters;j++){
      const x=span*(j/rafters-.5)
      const batch=!j||j===rafters?m:n
      batch.beam(p(x),r(x),hub?.042:.029,trim,T.metal,5)
    }
  }
}

export function russianRail(b){
  const {q,y,m,n,hub,end,halt,span,depth,centre,colour,roof,supports,u}=b
  const point=(x,z,h)=>at(q(x,z),y+h),a={...b,point}
  // Maintain the shared soffit and its two strips under every cover.
  // The actual post positions can be staggered around a boarding path.
  m.box(roof,y+3.07,span+.029,.144,depth+.042,hub?silver:cream,T.metal,u,true)
  const trim=end?brass:hub?red:cream
  for(const {foot,base,x,z} of supports){
    if(halt&&Math.abs(z-centre)>depth*.5-.038)
      m.beam(at(foot,y+3.095),point(x,centre,3.095),.077,iron,T.metal,6)
    n.pole(foot,base+.431,.093,.122,trim,T.enamel,8,.082)
    n.pole(foot,y+2.19,.104,.09,trim,T.enamel,8,.123)
    n.pole(foot,y+2.293,.117,.113,colour,T.metal,8,.085)
    for(const s of sides){
      const reach=Math.min(.707,span/2-s*x-.045)
      n.beam(at(foot,y+2.434),at([foot[0]+s*reach*u[0],foot[1]+s*reach*u[1]],y+3.098),
        .045,end?iron:colour,T.metal,6)
    }
  }
  const w=depth*.5+.035
  if(hub){
    // Steel ties, an arched skylight and exposed cross frames.
    const curve=Array.from({length:11},(_,i)=>[-w*Math.cos(i*Math.PI/10),3.266+1.13*Math.sin(i*Math.PI/10)])
    envelope(a,curve,0x648c9b,T.glass,.071,silver)
    for(const x of [-span*.25,0,span*.25]){
      m.beam(point(x,-w,3.245),point(x,w,3.245),.058,red,T.enamel,7)
      for(let i=1;i<10;i+=2){
        const [z,h]=curve[i]
        n.beam(point(x,0,3.229),point(x,z,h-.068),.028,silver,T.metal,5)
      }
    }
  }else if(end){
    envelope(a,[[-w,3.314],[0,4.411],[w,3.314]],0x386252,T.seam,.109,cream)
    m.beam(point(-span/2-.054,0,4.407),point(span/2+.054,0,4.407),.054,iron,T.metal,6)
  }else if(halt){
    envelope(a,[[-w,3.673],[w,3.267]],0x416356,T.seam,.091,cream)
    for(const x of [-span/2,span/2]){
      m.tri(point(x,centre-w,3.196),point(x,centre+w,3.196),point(x,centre-w,3.605),iron,T.wood)
    }
  }else{
    envelope(a,[[-w,3.784],[-.184,3.339],[.184,3.339],[w,3.784]],silver,T.slab,.145,colour)
  }
  if(end||hub){
    for(const s of sides)m.box(q(0,s*w),y+3.179,span+.088,.099,.12,hub?red:iron,T.metal,u,true)
    gable(a)
  }
}
