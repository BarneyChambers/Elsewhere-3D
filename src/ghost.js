import {T} from './mesh.js'
import {add,at,basis,dir,dist,hash,lerp,middle,normal,random,rect,scale,sub,unit,TAU} from './geo.js'
import {bush,tree,weeds,rock} from './flora.js'
import {skylineShapes} from './skyline-shapes.js'

const brick=0x9d5b44,stone=0xa49882,clay=0xb67a52,soot=0x43372d
const patina=0x516861,rust=0x8c492f,iron=0x514d42,beam=0x6f533b
const ochre=0xbb955a,cream=0xd4bf91,ivy=0x657137

function plate(tile,p,u,h,text,w=4,d=.83,c=patina){
  const m=tile.base
  m.box(p,h,w+.12,d+.13,.115,soot,T.wood,u,true)
  for(const side of [-1,1]){
    tile.label(add(p,normal(u),side*.067),u,h+.045,w,d,text,c,side,{ink:cream})
  }
}

function foliage(tile,p,u,y,reach,r){
  const m=tile.near,v=normal(u)
  for(const s of [-1,1]){
    const q=add(p,v,s*.24)
    m.panel(q,u,y+.08,1.04,reach,0x59622f,T.ivy)
    for(let i=0;i<7;i++){
      const a=add(q,u,r(-.42,.42))
      const h=y+reach*r(.13,.94)
      m.panel(add(a,v,.04*s),dir(r(0,TAU)),h,.75,r(.36,.81),scale(ivy,r(.86,1.22)),T.leaf)
    }
  }
}

// Broken courses keep the front threshold in its surveyed position.
// A fallen bay is open to the sky and really has no collision segment.
function shell(tile,f){
  const {centre:p,u,w,d,condition,hash:seed,kind,product}=f.ghost
  const low=condition==='foundation',mill=kind==='works'
  const y=f.structure.start,top=Number(f.tags.height)
  const m=tile.base,n=tile.near,q=basis(p,u),r=random(seed)
  const c=product==='brick'?brick:stone,tex=product==='brick'?T.brick:T.ashlar
  m.box(p,y-.226,w+.082,.227,d+.082,0x877a68,T.slab,u)
  m.flat(p,u,y+.013,w,d,low?0x7f7960:0x978879,mill?T.concrete:T.slab,w/3,d/3)
  function bay(a,b,z,h,w=.438,tint=c,t=tex){
    if(h<=.006)return
    const mid=middle(a,b),axis=unit(sub(b,a))
    m.box(mid,y+z,dist(a,b)+.009,h,w,tint,t,axis)
    tile.solid(a,b,y+z,h,null,w/2)
  }
  function wall(a,b){
    const width=dist(a,b),along=unit(sub(b,a))
    const segments=Math.max(1,Math.round(width/(mill?5.12:3.326)))
    const point=(i,x=0)=>add(lerp(a,b,i/segments),along,x)
    for(let i=0;i<segments;i++){
      const l=point(i),end=point(i+1),tone=scale(c,r(.79,1.11))
      const height=low?r(.21,top):r(.65,top)
      const breakage=r()
      if(i>0&&breakage<.128)continue
      if(low||breakage<.55){
        const count=mill?6:4
        for(let j=0;j<count;j++){
          const h=i+j===0?top:Math.min(top,height*(1-j*r(.6,1.25)/count)+r(-.18,.18))
          if(h<.105)continue
          bay(lerp(l,end,j/count),lerp(l,end,(j+1)/count),0,h,.462,tone)
        }
      }else{
        const left=lerp(l,end,.208),right=lerp(l,end,.792)
        const H=mill?top:r(.824,1)*top,sill=mill?1.08:.881
        const head=mill?5.06:2.47
        bay(l,left,0,H,.468,tone)
        bay(right,end,0,H,.468,tone)
        bay(left,right,0,sill,.463,tone)
        bay(left,right,head,H-head,.468,tone)
        n.box(middle(left,right),y+sill,dist(left,right)+.162,.129,.58,stone,T.stone,along,true)
        m.box(middle(left,right),y+head-.17,dist(left,right)+.87,.196,.512,soot,T.wood,along,true)
        if(mill||r()<.54){
          const x=lerp(l,end,.392)
          n.box(x,y+sill,.069,head-sill,.12,rust,T.rust,along,true)
          n.beam(at(lerp(l,end,.23),y+sill+.28),at(lerp(l,end,.76),y+head-.24),.066,beam,T.wood)
        }
      }
      if(!mill&&!low&&breakage>.74)foliage(tile,point(i,.342),along,y,2.14,r)
    }
  }
  const [a,b,c1,d1]=rect(p,u,w,d),g=mill?2.48:1.14
  wall(a,b);wall(b,c1);wall(d1,a)
  wall(q(-g,d/2),d1);wall(q(g,d/2),c1)
  if(!low){
    const gap=mill?5.584:2.658
    if(mill||r()>.24){
      m.box(q(0,d/2),y+gap,2*g+.947,.275,.501,soot,T.wood,u,true)
      for(const x of [-g,g])m.box(q(x,d/2),y,.17,gap,.464,beam,T.wood,u,true)
    }
    if(!mill){
      m.box(q(-w*.31,-d*.45),y,1.346,top,.959,brick,T.brick,u)
      tile.obstacle(q(-w*.31,-d*.45),u,1.346,.959,y,top)
      if(r()>.39){
        // An interior joist, still seated between two standing piers.
        const z=d*.5,x=w*.32
        for(const b of [-z,z])m.box(q(x,b),y,.39,top,.44,stone,T.stone,u)
        m.box(q(x,0),y+top-.18,.191,.18,d,beam,T.wood,u,true)
        tile.obstacle(q(x,z),u,.39,.44,y,top)
        tile.obstacle(q(x,-z),u,.39,.44,y,top)
      }
    }
  }
  const rubble=low?28:mill?98:39
  for(let i=0;i<rubble;i++){
    const side=r()<.5?-1:1,off=side*(w*.5-r(.16,Math.min(w*.32,4.6)))
    const p=q(off,r(-.48,.48)*d)
    if(i%4===0)weeds(tile,p,r,r(.487,1.13),r(.63,1.22))
    else n.box(p,y+.02,r(.18,.67),r(.07,.27),r(.17,.42),scale(c,r(.6,1.2)),T.stone,dir(r(0,TAU)))
  }
  if(mill)factory(tile,f)
}

function factory(tile,f){
  const {centre,u,w,d,product}=f.ghost,p=basis(centre,u),m=tile.base,n=tile.near,y=f.structure.start
  const dark=0x544334,metal=0x744d3d
  const stick=(a,b,r=.116,c=metal)=>m.beam(a,b,r,c,T.rust,5)
  // Surviving sawtooth frames and the last strips of corrugated iron.
  for(let j=0;j<=5;j++){
    const x=(j/5-.5)*w
    for(const side of [-1,1]){
      const g=p(x,side*(d/2-.34)),h=y+7.32
      m.box(g,y,.527,7.83,.55,dark,T.rust,u)
      tile.obstacle(g,u,.527,.55,y,7.83)
      stick(at(g,h),at(p(x,-side*.05),y+9.4),.179)
      stick(at(p(x,side*d*.22),h),at(p(x,0),y+9.31),.096)
      if(j<5){
        const tail=p(x+w/5,side*(d/2-.34))
        stick(at(g,h),at(tail,h),.195,dark)
        if(j===0||j===3&&side<0){
          const end=p(x+w/5,side*2.86),start=p(x,side*2.86)
          m.quad(at(g,h+.17),at(tail,h+.17),at(end,h+1.86),at(start,h+1.86),0x845a49,T.seam,4,2)
        }
      }
    }
    stick(at(p(x,-d/2),y+7.31),at(p(x,d/2),y+7.31),.174,dark)
  }
  for(const side of [-1,1]){
    const station=p(side*11.72,-1.84)
    if(product==='brick'){
      // A pair of cooling kilns with dark draw holes and iron bands.
      m.pole(station,y,3.86,4.45,brick,T.brick,14,4.12)
      m.pole(station,y+3.86,2.65,4.16,0x95513e,T.brick,14,2.09)
      m.pole(station,y+6.51,.78,2.1,clay,T.brick,14,1.92)
      m.pole(station,y+7.291,.031,1.707,soot,T.dark,14)
      for(const z of [.22,1.42,2.62,3.84])m.pole(station,y+z,.14,4.53-.085*z,metal,T.rust,14)
      tile.obstacle(station,u,8.29,8.29,y,4.51)
      for(const k of [-1,0,1]){
        const p=add(add(station,u,k*1.97),normal(u),k?3.88:4.397)
        n.box(p,y+.13,1.04,1.35,.32,0x28241f,T.dark,u)
        n.box(p,y+1.47,1.25,.21,.41,metal,T.rust,u)
      }
    }else{
      m.box(station,y,7.39,1.5,5.06,stone,T.slab,u)
      tile.obstacle(station,u,7.39,5.06,y,1.52)
      for(const x of [-2,0,2])m.box(add(station,u,x),y+1.5,1.71,1.89,4.33,0xb8b094,T.stone,u)
      for(const k of [-1,1]){
        const p=add(station,u,k*3.48)
        m.box(p,y,.38,4.83,.55,metal,T.rust,u)
      }
      m.box(station,y+4.87,8.52,.671,.596,dark,T.metal,u,true)
    }
  }
  plate(tile,p(0,d/2+.31),u,y+5.97,f.tags.name,9.6,1.02,0x714334)
}

function chimney(tile,f){
  const m=tile.base,n=tile.near,p=f.p[0],y=f.structure.start,u=f.ghost.u,q=basis(p,u)
  const h=Number(f.tags.height)
  m.box(p,y-.236,5.058,3.63,5.058,0x6f604c,T.ashlar,u)
  m.box(p,y+3.317,5.35,.43,5.35,stone,T.stone,u)
  tile.obstacle(p,u,5.058,5.058,y,h)
  m.pole(p,y+3.48,h-4.61,2.33,0x924832,T.brick,16,1.33)
  m.pole(p,y+h-1.14,.296,1.58,soot,T.ashlar,16)
  m.pole(p,y+h-.856,.856,1.503,0xbd8057,T.brick,16)
  m.pole(p,y+h-.006,.011,1.231,0x211f1b,T.dark,16)
  for(let z=4.26;z<h-1.6;z+=3.09){
    const width=2.33-(z-3.48)/(h-4.61)
    m.pole(p,y+z,.117,width+.07,iron,T.rust,16)
    for(let i=0;i<4;i++)n.box(q(.11,width+.13),y+z+i*.526,.58,.065,.317,iron,T.rust,u)
  }
  m.box(q(0,2.532),y+.44,1.563,1.97,.099,soot,T.louver,u)
}

function tower(tile,f){
  const p=f.p[0],{u}=f.ghost,q=basis(p,u),y=f.structure.start
  const h=Number(f.tags.height),m=tile.base,n=tile.near,legs=rect(p,u,4.58,4.58)
  const beam=(a,b,r=.085,c=iron)=>m.beam(a,b,r,c,T.rust,5)
  const ring=y+h-5.47
  for(let i=0;i<4;i++){
    const a=legs[i],b=legs[(i+1)%4]
    m.box(a,y-.124,.91,.634,.911,stone,T.slab,u)
    m.box(a,y+.402,.359,ring-y,.356,rust,T.rust,u)
    tile.obstacle(a,u,.76,.76,y,ring-y+.16)
    for(let j=0;j<3;j++){
      const bottom=y+.54+(ring-y-.54)*j/3,top=y+.54+(ring-y-.54)*(j+1)/3
      beam(at(a,bottom),at(b,top))
      if(i+j!==2)beam(at(a,top),at(b,bottom),.072,rust)
      beam(at(a,top),at(b,top),.096)
      if(!j)tile.solid(a,b,y+.5,top-y-.5)
    }
  }
  m.pole(p,y,ring-y,.315,0x664539,T.rust)
  m.pole(p,ring-.48,.49,1.05,iron,T.rust,18,3.69)
  m.pole(p,ring,4.39,3.71,patina,T.metal,20)
  for(const a of [.13,1.14,2.18,3.21,4.24])m.pole(p,ring+a,.118,3.786,rust,T.rust,20)
  for(let i=0;i<19;i++){
    const a=add(p,dir(i*TAU/19),3.724)
    n.pole(a,ring,.92+(i*7%11)*.298,.058,0x894934,T.rust,4,.02)
  }
  m.pole(p,ring+4.37,1.1,4.02,0x723d2d,T.seam,20,.205)
  for(const side of [-1,1]){
    const a=add(p,normal(u),side*3.802)
    tile.label(a,u,ring+1.246,4.58,.872,f.ghost.name.toUpperCase(),patina,side,{ink:cream})
  }
}

function gantry(tile,f){
  const p=f.p[0],{u}=f.ghost,q=basis(p,u),m=tile.base,y=f.structure.start
  const nodes=rect(p,u,6.6,3.64)
  for(let i=0;i<4;i++){
    const a=nodes[i],b=nodes[(i+1)%4]
    m.box(a,y,.397,7.73,.389,iron,T.rust,u)
    tile.obstacle(a,u,.395,.39,y,7.7)
    m.beam(at(a,y+4.1),at(b,y+4.1),.209,beam,T.wood)
    m.beam(at(a,y+4.1),at(b,y+7.19),.126,rust,T.rust)
    if(i%2===1)m.beam(at(a,y+.98),at(b,y+3.97),.113,rust,T.rust)
  }
  m.pole(p,y+3.55,3.25,.674,rust,T.rust,8,3.007)
  m.pole(p,y+6.73,.23,3.15,iron,T.metal,8)
  m.pole(p,y+6.91,.093,2.869,soot,T.dark,8)
  m.box(p,y+3.21,1.341,.416,1.293,soot,T.rust,u,true)
  for(const side of [-1,1])m.box(q(0,side*1.81),y+7.12,8.27,.406,.34,iron,T.rust,u,true)
}

function tramway(tile,f){
  const a=f.p[0],b=f.p.at(-1),u=unit(sub(b,a)),v=normal(u),m=tile.base
  const y=f.structure.start,q=basis(a,u)
  // Build from rail stations rather than the clipped segment. The same
  // missing sleepers and rail lengths continue through a sector edge.
  for(let i=0;i<dist(a,b);i++){
    const p=q(i+.5,0)
    if(!tile.owns(p))continue
    const r=random(hash(f.id+'/'+i,tile.seed))
    if(r()>.2)m.box(p,y-.077,.182,.134,1.488,beam,T.wood,dir(Math.atan2(u[1],u[0])+r(-.086,.086)))
    for(const d of [-1,1]){
      if(r()<.144||d===1&&i>43&&i<49)continue
      m.box(add(p,v,d*.305),y+.023,1.006,.064,.071,iron,T.rust,u,true)
    }
    if(r()<.43)weeds(tile,add(p,v,r(-1.56,1.56)),r,r(.32,.87))
  }
  for(const x of [33.8,37.097,166.51,169.787,173.05]){
    const p=q(x,0)
    if(!tile.owns(p))continue
    const g=basis(p,u)
    for(const s of [-1,1])for(const d of [-1,1]){
      const hub=g(s*.883,d*.385)
      m.beam(at(add(hub,v,-.083),y+.331),at(add(hub,v,.088),y+.331),.304,soot,T.rust,8,.304,true)
    }
    tile.obstacle(p,u,2.64,1.66,y,1.74)
    m.box(p,y+.542,2.697,.203,1.112,iron,T.metal,u,true)
    const ring=(w,d,h)=>rect(p,u,w,d).map(p=>at(p,y+h))
    const bottom=ring(1.81,1.04,.69),top=ring(2.69,1.82,1.783)
    for(let j=0;j<4;j++){
      const k=(j+1)%4
      m.quad(bottom[j],bottom[k],top[k],top[j],j%2?rust:0x9e573c,T.rust,1.34,1)
      m.beam(top[j],top[k],.072,iron,T.rust)
    }
    m.flat(p,u,y+.76,1.84,1.06,soot,T.rust)
  }
}

function oldLane(tile,f){
  const m=tile.base,n=tile.near,y=f.structure.start
  for(let j=1;j<f.p.length;j++){
    const a=f.p[j-1],b=f.p[j],u=unit(sub(b,a)),v=normal(u)
    for(let i=1;i<dist(a,b);i+=3.15){
      const pt=add(a,u,i)
      if(!tile.owns(pt))continue
      const r=random(hash(f.id+'/'+j+'/'+i,tile.seed))
      if(r()>.19)weeds(tile,add(pt,v,r(-.69,.69)),r,r(.23,.464),r(.36,.77))
      const edge=Number(f.tags.width)*.5
      for(const s of [-1,1]){
        const verge=add(pt,v,s*(edge+r(-.19,1.46)))
        if(r()<.41)bush(tile,verge,r,r(.41,1.16))
        else weeds(tile,verge,r,r(.51,1.052),r(.76,1.76))
        if(r()<.44){
          const p=add(pt,v,s*edge)
          n.box(p,y-.03,r(.78,2.97),.094,.34,stone,T.slab,u)
        }
      }
    }
  }
  // Telegraph wire survives only in separated runs across the avenue.
  if(!f.id.endsWith('/spine'))return
  const [a]=f.p,b=f.p.at(-1),u=unit(sub(b,a)),v=normal(u)
  for(let i=0;i<8;i++){
    const p=add(add(a,u,14+i*29.2+(i===6?7.5:0)),v,6.395)
    if(!tile.owns(p))continue
    const h=i===3?2.431:6.674
    m.pole(p,y,h,.128,beam,T.wood,7,.085)
    tile.solid(p,p,y,h,null,.132)
    if(i===3)continue
    m.box(p,y+h-.37,2.079,.17,.16,beam,T.wood,v)
    for(const sign of [-1,1]){
      const foot=add(p,v,sign*.785)
      n.pole(foot,y+h-.23,.262,.084,patina,T.ceramic)
      if(i===2||i>=4)continue
      const pt=t=>at(add(foot,u,t*29.2),y+h-.862*Math.sin(t*Math.PI))
      for(let k=0;k<6;k++)n.beam(pt(k/6),pt((k+1)/6),.015,iron,T.metal,4)
    }
  }
}

function doorstep(tile,f){
  const {door:p,u,w,d,condition,hash:seed,kind}=f.ghost,q=basis(p,u)
  const y=f.structure.start,r=random(seed+280),m=tile.base
  const roofed=condition==='roofed'
  if(roofed&&kind!=='house'){
    plate(tile,q(0,.216),u,y+2.79,f.tags.name,kind==='school'?6.01:6.78,.861,kind==='school'?patina:0x7a4536)
  }
  // Shutter a few panes with loose diagonal boards. Keep the centre
  // path clear from the door to the old track, even in the smallest lot.
  for(const side of [-1,1]){
    const x=w*side*.329
    if(roofed){
      for(const k of [-1,1]){
        const line=(a,b)=>at(q(x+a,.268),y+1.549+k*.27+b)
        m.beam(line(-1.06,k*.4),line(1.06,-k*.4),.096,beam,T.wood,4)
      }
      foliage(tile,q(side*w*.434,.18),u,y,r(1.86,3.74),r)
    }
    for(let i=0;i<6;i++){
      const a=q(x+r(-.11,.11)*w,r(.78,3.94))
      if(r()<.55)weeds(tile,a,r,r(.34,1.14),r(.7,1.4))
      else bush(tile,a,r,r(.783,1.315))
    }
    if(kind==='house'&&r()<.72){
      const pt=q(side*(w/2+2.25),r(-d/2,2.52))
      tree(tile,pt,f.id+'/tree/'+side,r(5.38,8.63),r()>.65?'bare':'broad',true)
    }
  }
}

function register(tile,f){
  const {u,name,empty,opened,closed,kind}=f.ghost,q=basis(f.p[0],u)
  const high=kind==='entry',y=f.structure.start,m=tile.base
  const a=high?6.62:0,w=high?5.62:3.411
  for(const s of [-1,1]){
    const p=q(a+s*w*.406,0)
    m.box(p,y,.168,2.286,.16,beam,T.wood,u)
    tile.obstacle(p,u,.16,.16,y,2.3)
  }
  plate(tile,q(a,0),u,y+1.244,high?name.toUpperCase():'WORKS  '+opened+' – '+closed,w,.902)
  plate(tile,q(a,.018),u,y+.633,high?'POP.  0    /    '+empty:'VACATED  '+empty,w,.451,0x74402d)
  tile.solid(q(a-w/2,0),q(a+w/2,0),y+.58,1.63)
}

// The loading yard is centred between the old mill door and the clay
// face. Keep stacks, carts and timbers out of the wagon and walking lines.
function stockYard(tile,f){
  const {centre,product}=f.ghost,{u}=tile.world.ghostTown(centre)
  const q=basis(centre,u),y=f.structure.start
  const m=tile.base,n=tile.near
  for(const x of [-109,-86,-56,-39,15,25,56,70,87,118]){
    const p=q(x,-17)
    if(!tile.owns(p))continue
    const r=random(hash(f.id+x,tile.seed)),seq=r.int(2,5)
    for(let j=0;j<seq;j++){
      const g=add(p,u,(j-seq/2)*2.34)
      const high=r.int(1,4)
      for(let k=0;k<high;k++){
        const h=y+.671*k+1e-3
        if(product==='brick'){
          m.box(g,h,2.066,.647,1.471,r.pick([brick,clay,0xb06841]),T.brick,u)
          n.box(g,h+.45,2.088,.041,1.516,iron,T.rust,u)
        }else m.box(add(g,u,r(-.091,.091)),h,1.924,.64,1.862,scale(stone,r(.89,1.21)),T.stone,u)
      }
      tile.obstacle(g,u,2.01,1.56,y,high*.671)
    }
    for(let i=0;i<7;i++){
      const point=q(x+r(-6,6),r(-21.74,-18.559))
      n.box(point,y+.016,.39,.163,.252,product==='brick'?clay:stone,T.stone,dir(r(0,TAU)))
    }
  }
  // Tumbled drying racks beside the far wall, with salvaged timber.
  for(const x of [13,37,64,103]){
    const p=q(x,-73)
    if(!tile.owns(p))continue
    const at=basis(p,u)
    for(const k of [-1,1]){
      const g=at(k*7.19,0)
      m.box(g,y,.258,2.99,.267,beam,T.wood,u)
      tile.obstacle(g,u,.258,.267,y,3)
    }
    m.box(p,y+2.8,15.677,.2,3.748,0x8f6047,T.seam,u,true)
    for(const k of [0,1,2])m.box(at(0,k*.493),y+.028,9.67-k,.34,.369,beam,T.wood,u)
    tile.obstacle(p,u,9.67,2.23,y,.37)
  }
}

function pitRock(tile,f){
  const {u,centre}=f.ghost,q=basis(centre,u)
  // Bench edges, the only places where the haul road switches back,
  // are kept open for the full turning width of a walking party.
  const place=(x,z,i,large=1)=>{
    const p=q(x,z)
    if(!tile.owns(p))return
    const r=random(hash(f.id+'/'+i,tile.seed)),size=r(.52,2.39)*large
    rock(tile,p,r,size)
    if(size>.74)tile.solid(p,p,tile.h(p)-.25,size*.63+.25,null,size*.64)
  }
  for(let i=0;i<99;i++){
    const r=random(hash(f.id+'/bank/'+i,tile.seed))
    const row=i%3,x=r(-25.3,26.38),z=45.37-15*row+r(-1.16,1.19)
    place(x,z,i,.96)
  }
  for(let i=0;i<64;i++){
    const r=random(hash(f.id+'/face/'+i,tile.seed))
    if(i%3===0)place(41+r(-.9,1.91),r(-7,43.61),i+100)
    else if(i%3===1)place(-42+r(-.5,1.16),r(-9,44),i+100)
    else place(r(-39,37),r(-10,-5.7),i+100,1.39)
  }
  for(const side of [-1,1]){
    // Damaged cable guards and stone gate posts at the top of the cut.
    const g=q(34,52+side*3.84)
    if(!tile.owns(g))continue
    const y=tile.h(g),m=tile.base
    m.box(g,y-.21,.817,1.824,.84,stone,T.stone,u)
    m.box(g,y+1.568,1.052,.17,1.053,cream,T.slab,u)
    tile.obstacle(g,u,.867,.84,y,1.75)
  }
}

function green(tile,f){
  // Ornamental trees that outlasted the company. Give the remaining
  // paths and the register a wide berth.
  const {centre}=f.ghost,site=tile.world.ghostTown(centre)
  const {u}=site,p=basis(centre,u),m=tile.base,y=site.floor
  for(const x of [-21,19])for(const z of [-17,17]){
    const g=p(x,z)
    tree(tile,g,f.id+'/'+x+'/'+z,10.37,z>0?'bare':'broad',true)
    for(let k=0;k<6;k++){
      const a=dir((k+1)*TAU/6),leaf=add(g,a,3.49)
      const r=random(hash(f.id+'/'+x+'/'+z+'/'+k,tile.seed))
      bush(tile,leaf,r,r(.64,1.836))
    }
    const b=p(x,z*.57)
    m.box(b,y+.32,3.146,.158,.626,beam,T.wood,u,true)
    for(const d of [-1,1])m.box(add(b,u,d*1.14),y,.135,.452,.54,iron,T.rust,u)
    tile.obstacle(b,u,3.146,.627,y,.474)
  }
  const base=p(-9,-6)
  m.pole(base,y,.362,2.29,stone,T.slab,8)
  m.pole(base,y+.348,.247,1.84,cream,T.slab,8)
  m.pole(base,y+.582,1.835,.873,0x766653,T.ashlar,8,.654)
  m.pole(base,y+2.41,.158,.904,stone,T.stone,8)
  m.pole(base,y+2.548,1.398,.279,rust,T.rust,5,.15)
  tile.obstacle(base,u,3.761,3.761,y,2.55)
}

export function buildGhostTown(tile){
  for(const f of tile.fs){
    if(!f.ghost)continue
    const {centre,kind}=f.ghost
    if(kind==='yard')stockYard(tile,f)
    else if(kind==='pit')pitRock(tile,f)
    else if(kind==='tram')tramway(tile,f)
    else if(kind==='lane')oldLane(tile,f)
    else if(tile.owns(centre||f.p[0])){
      if(f.tags.building){
        if(f.tags.building==='ruins')shell(tile,f)
        doorstep(tile,f)
      }else if(kind==='green')green(tile,f)
      else if(kind==='tank')tower(tile,f)
      else if(kind==='chimney')chimney(tile,f)
      else if(kind==='gantry')gantry(tile,f)
      else if(kind==='entry'||kind==='register')register(tile,f)
    }
  }
}
export function ghostSkyline(s,origin,vertex,indices){
  const {put,quad,block}=skylineShapes(origin,vertex,indices)
  const {floor,u}=s
  for(const f of s.ruins){
    const c=f.ghost.product==='brick'?brick:stone
    const y=f.structure.start,h=Number(f.tags.height)
    for(let i=0;i<4;i++){
      const a=f.p[i],b=f.p[(i+1)%4]
      const wall=(p,z)=>put(p,y+z,c)
      if(i===2)continue
      quad(wall(a,-.25),wall(a,h),wall(b,h*(i===1?.437:.887)),wall(b,-.25))
    }
  }
  const p=s.tank.p[0],h=floor+Number(s.tank.tags.height)
  for(const g of rect(p,u,4.58,4.58))block(rect(g,u,.494,.494),floor,h-5,iron)
  block(rect(p,u,6.62,6.62),h-5.47,h,patina,rust)
  block(rect(s.stack.p[0],u,3.83,3.83),floor,floor+Number(s.stack.tags.height),brick,soot)
}
