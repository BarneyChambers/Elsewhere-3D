import {parcelUV} from './parcel-print.js'
import {rollingStock} from './underworld-train.js'
import {at,basis,dist,lerp,normal,rect,roll,scale,sub,unit} from './geo.js'
import {T} from './mesh.js'
import {poster} from './frontage.js'

const steel=0x4e5c5e,slate=0x203037,honey=0xe9b250,ivory=0xf7ecd6
const chamber=5.42
const track=7.7

// Rail and island share the same changing offset. Ease the two trackways
// apart at the station throat, leaving 34 straight metres for the consist.
function section(){
  const side=[]
  for(let i=0;i<=8;i++){
    const x=17+13*i/8,z=track-(track-2.8)*(.5-.5*Math.cos(Math.PI*i/8))
    side.push([x,z])
  }
  const run=side.slice().reverse().map(([x,z])=>[-x,z]).concat(side)
  const lip=run.map(([x,z])=>[x,z-1.5])
  const inner=lip.concat(lip.slice().reverse().map(([x,z])=>[x,-z]))
  return {run:[[-32,2.8],...run,[32,2.8]],inner}
}
const {run,inner}=section()

function tracks(kit,level,q,side){
  const {m,n,s}=kit,{u,y}=level
  const historic=level.line.year<1940,beam=historic?T.wood:T.concrete
  for(let i=1;i<run.length;i++){
    const [a,b]=run[i-1],[c,d]=run[i]
    const start=z=>q(a,side*(b+z)),end=z=>q(c,side*(d+z))
    const p=start(0),r=end(0),v=unit(sub(r,p)),len=dist(p,r)
    for(const z of [-.718,.718]){
      m.beam(at(start(z),y+.132),at(end(z),y+.132),.063,0xa49b89,T.metal)
      n.beam(at(start(z),y+.076),at(end(z),y+.076),.071,0x6e5045,T.rust,4)
    }
    const count=Math.max(2,Math.round(len/.75))
    for(let j=0;j<count;j++)n.flat(lerp(p,r,(j+.5)/count),v,y+.05,.22,2.39,
      historic?0x504037:0x98948a,beam)
    if(i===1||i===run.length-1)continue
    m.wall(start(-1.5),end(-1.5),y,.3,0x746e62,T.concrete)
    m.quad(at(start(-1.63),y+.312),at(end(-1.63),y+.312),at(end(-1.92),y+.312),
      at(start(-1.92),y+.312),honey,T.mark,len,.29,[0,1,0])
  }
  if(s.history==='flood'){
    m.flat(q(0,track*side),u,y+.173,33.96,2.93,0x426269,T.pool,11,1.43)
    for(let i=1;i<=5;i++)n.flat(q(-14+i*5,track*side),u,y+.179,.67,.39,0x8d9e96,T.foam)
  }
}

// A faceted reveal closes the square chamber around each bore. Recess the
// supports behind the walking margin so an arriving player can pass a signal.
function reveal(kit,level,q,side){
  const {m,n,s,light}=kit,{y,u}=level
  const p=(a,z,h)=>at(q(side*a,z),y+h)
  const historic=level.line.year<1940
  const voussoir=historic?T.brick:T.precast
  let prev
  for(let i=0;i<=12;i++){
    const t=i*Math.PI/12,z=4.94*Math.cos(t),h=1.96+2.69*Math.sin(t)
    if(i){
      const [pz,ph]=prev
      const tone=historic?i%2?0xaa6b53:0x96674c:0x777774
      m.quad(p(31.93,pz,ph),p(31.93,z,h),p(31.93,z,4.69),p(31.93,pz,4.69),tone,voussoir)
      m.beam(p(31.86,pz,ph),p(31.86,z,h),.12,slate,historic?T.rust:T.metal,6)
      n.beam(p(31.71,pz,ph+.16),p(31.71,z,h+.16),.06,steel,T.metal,5)
    }
    prev=[z,h]
  }
  for(const end of [-1,1]){
    for(const h of [.61,.77,1.83]){
      n.beam(p(32,end*4.82,h),p(30.96,end*4.82,h),.052,steel,T.rust)
      n.beam(p(30.96,end*4.82,h),p(30.96,end*11.53,h),.052,steel,T.rust)
      n.beam(p(30.96,end*11.53,h),p(17,end*11.53,h),.052,steel,T.rust)
    }
    n.box(q(side*30.88,end*8.71),y,.48,1.85,.81,steel,T.louver,u)
    m.box(q(side*31.52,end*5.23),y+1.23,.17,1.36,.57,slate,T.metal,u)
    for(const h of [1.55,1.97,2.39]){
      const signal=h===1.55&&s.history!=='disused'
      m.beam(p(31.52,end*5.23,h),p(31.33,end*5.23,h),.149,
        signal?0xff4938:0x342f2b,signal?T.light:T.enamel,8,.14,true)
    }
  }
  light(q(28.82,side*3.69),u,y+3.3,1.41,side>0)
}

function portals(kit,level,q){
  const {m,n,barrier,sign}=kit,{y,u,line}=level,v=normal(u)
  const colour=parseInt(line.colour.slice(1),16)
  for(const side of [-1,1]){
    const index=side<0?0:1,open=level.open[index]
    for(const z of [-1,1]){
      barrier(q(32*side,5*z),q(32*side,12*z),y-.1,chamber+.1)
      m.box(q(31.79*side,5.21*z),y,.43,4.73,.47,steel,T.precast,u)
      m.box(q(31.79*side,5.21*z),y+.83,.48,.22,.54,honey,T.enamel,u)
      if(!open){
        const loc=q(29.41*side,z*2.81)
        m.box(loc,y,.28,1.07,2.29,slate,T.rust,u)
        m.box(loc,y+.79,.37,.22,2.48,0xab4232,T.enamel,u)
        kit.tile.obstacle(loc,u,.35,2.31,y,1.07)
      }
    }
    if(open)reveal(kit,level,q,side)
    else barrier(q(32*side,-5),q(32*side,5),y,4.7,0x6a655f,T.shutter)
    m.box(q(32*side,0),y+4.66,.29,chamber-4.66,10.1,slate,T.precast,u,true)
    const text=line.ref+'   '+(level.next[index]||kit.words.terminus.toUpperCase())+(open?'   ↑':'   ■')
    sign(q(29.65*side,0),v,y+3.08,5.53,.72,text,side,colour)
    for(const z of [-2.5,2.5])n.box(q(29.65*side,z),y+3.76,.04,1.61,.04,steel,T.metal,u)
  }
}

// Lay the ceramic skin behind the steel ribs in strips measured along the
// ellipse. The central bay stops short of every rotated transfer opening.
function tiledVault(kit,level,q,style){
  const {m,n,seed}=kit,{u,y}=level
  const pin=(x,[z,h])=>at(q(x,z),y+h)
  const edge=t=>[11.88*Math.cos(t),2.36+2.93*Math.sin(t)]
  let a=edge(0),along=0
  for(let i=1;i<=16;i++){
    const b=edge(i*Math.PI/16),width=dist(a,b)
    const spans=Math.min(Math.abs(a[0]),Math.abs(b[0]))<5.5?[[-32,-5.52],[5.52,32]]:[[-32,32]]
    for(const [l,r] of spans){
      const colour=scale(style.wall,.74+.18*roll(seed,311+i))
      m.quad(pin(l,b),pin(r,b),pin(r,a),pin(l,a),colour,T.wallTile,r-l,width,null,l,-along-width)
      if(i===4||i===13){
        const v=[a[0]*.987,a[1]-.13]
        n.beam(pin(l,v),pin(r,v),.091,0x4e4132,T.rust)
        n.beam(pin(l,[v[0],v[1]-.17]),pin(r,[v[0],v[1]-.17]),.054,slate,T.metal)
      }
    }
    along+=width
    a=b
  }
  const belt=style.texture===T.brick?0x264d42:0x283849
  for(const side of [-1,1]){
    const p=(x,z=11.88)=>q(x,z*side),axis=side<0?u:[-u[0],-u[1]]
    for(const [h,d] of [[0,.32],[.39,.085],[2.26,.18]])
      m.panel(p(0),axis,y+h,63.99,d,belt,T.wallTile,64,d)
    for(const x of [-27,-13,-8,8,13,27]){
      const index=Math.floor(roll(seed,x+90+side)*4)
      m.box(p(x,11.76),y+.62,1.17,1.72,.099,0x5b483e,T.rust,u)
      poster(n,p(x,11.704),u,y+.705,1.016,index,-side,0xbcab90)
      n.panel(p(x-.13,11.698),axis,y+.62,.99,1.19,slate,T.grime)
    }
    // The wall-tile shader lays .263 × .174 m courses. Lost tiles expose
    // the backing brick in clusters, with water staining beneath the break.
    for(let i=0;i<21;i++){
      const k=i+side*60,x=(Math.floor(roll(seed,k+900)*222)+8)*.263-32
      const low=1+Math.floor(roll(seed,k+580)*9),count=2+Math.floor(roll(seed,k+740)*5)
      for(let row=0;row<3;row++){
        const w=Math.max(1,count-2*row)*.263
        n.panel(p(x+w*.5+row*.263,11.81),axis,y+(low+row)*.174,w,.174,
          0x76574a,T.brick,w,.17,x,low*.17+row*.17)
      }
      n.panel(p(x+.24,11.794),axis,y+.02,1.26,low*.174+.83,slate,T.grime)
      const z=10.11+roll(seed,k+690)*1.42
      n.flat(p(x,z),u,y+.022,.97,.49,0x4f4a3a,T.grime)
      n.flat(p(x+.33,z),axis,y+.029,.25,.17,style.wall,T.wallTile,.25,.17)
    }
  }
}

// Failed grout leaves irregular pools along the passenger lanes. Scatter
// spalled pieces in the wash, avoiding the gap at either end of the island.
function seepage(kit,q,u,y){
  const {n,seed,s}=kit
  const soaked=s.history==='flood'||s.history==='disused'
  for(const end of [-1,1])for(let bay=0;bay<5;bay++){
    const key=1220+bay*29+end*190
    const side=roll(seed,key)>.5?1:-1
    const x=end*(7.5+bay*2.56+roll(seed,key+1)),z=side*(3.5+roll(seed,key+2)*.72)
    const patch=(a,b)=>q(x+a,z+b)
    const rim=[]
    for(let i=0;i<14;i++){
      const angle=i*Math.PI/7,d=(.38+roll(seed,key+3+i)*.79)*(soaked?1.42:1)
      rim.push(patch(d*Math.cos(angle),d*.49*Math.sin(angle)))
    }
    n.poly(rim,y+.315,0x4f5553,T.pool)
    for(let i=0;i<7;i++){
      const a=roll(seed,key+17+i)*2.2-1.1,b=roll(seed,key+29+i)*1.66-.83
      const r=.038+roll(seed,key+37+i)*.128
      const chip=(dx,dz,h)=>at(patch(a+r*dx,b+r*dz),y+.318+h*r)
      n.tri(chip(-1,0,.02),chip(.47,.48,.21),chip(.61,-.61,.03),i%2?0x514a3e:0xb1a896,T.stone)
    }
  }
  for(let i=0;i<58;i++){
    const x=(15.5+Math.floor(roll(seed,i+1731)*30))*(i%2?-.431:.431)
    const z=(Math.floor(roll(seed,i+2193)*22)-10.5)*.431
    n.flat(q(x,z),u,y+.306,.419,.419,i%3?0x7e7464:0x524e40,T.patch)
  }
}

function enamelBadge(kit,q,u,y,x,side,colour){
  const p=(i,r)=>at(q(x+r*Math.cos(i*Math.PI/12),side*11.679),y+1.39+r*Math.sin(i*Math.PI/12))
  for(let i=0;i<24;i++){
    kit.m.quad(p(i,.98),p(i+1,.98),p(i+1,.731),p(i,.731),
      scale(colour,.91+.11*roll(kit.seed,i)),T.wallTile,.25,.25)
  }
  kit.sign(q(x,side*11.61),u,y+1.13,4.51,.55,kit.s.name,-side,0x152439,ivory)
}

// Each family has a different load-bearing rhythm, crown and light fitting.
// No supports in the central transfer radius or the two through aisles.
function structure(kit,level,q,family,style){
  const {m,n,seed,tile,s,light}=kit,{u,y}=level,v=normal(u)
  const {trim,wall,texture}=style
  if(style.tube)tiledVault(kit,level,q,style)
  const bayCount=family==='concrete'?5:family==='steel'?7:6
  const step=28/bayCount
  for(const end of [-1,1])for(let j=0;j<bayCount;j++){
    const x=end*(6.1+j*step)
    const pos=(z,h)=>at(q(x,z),y+h)
    const strut=(a,b,r=.09,c=trim)=>m.beam(pos(...a),pos(...b),r,c,T.metal,6)
    const pier=j===1||j===Math.floor(bayCount*.55)&&j*step<11
    if(family==='cavern'){
      for(const side of [-1,1]){
        const c=scale(wall,.65+roll(seed,j+8)*.63)
        const tip=q(x,side*(10.8+roll(seed,j+64)))
        m.pole(tip,y,5.34,.3+roll(seed,j)*.54,c,T.stone,6,1.15)
        tile.obstacle(tip,u,1.18,1.18,y,5.3)
        const ledge=q(x,side*(8.88+roll(seed,j+29)))
        n.pole(ledge,y+4.28+roll(seed,j)*.6,1.22,.72,c,T.stone,5,2.1)
        m.beam(at(tip,y+3.28),at(q(x,side*7.73),y+5.23),.19,steel,T.metal)
        m.box(q(x,side*4.66),y+5.13,.26,.24,9.7,steel,T.metal,u,true)
      }
    }else if(family==='concrete'||family==='deco'){
      for(const side of [-1,1]){
        const part=family==='deco'?T.dressedStone:T.precast
        for(let k=0;k<3;k++)m.box(q(x,side*(11-k*.51)),y+3.51+k*.47,
          .82,.53,2.1,k===1?trim:wall,part,u,true)
        if(pier){
          const p=q(x,side*4.97)
          m.box(p,y+.28,.88,4.83,.67,wall,part,u)
          tile.obstacle(p,u,.88,.67,y+.26,4.83)
          for(let k=0;k<3;k++)m.box(p,y+3.73+.36*k,1.06+.41*k,.38,.97+.63*k,trim,part,u,true)
          if(family==='deco')for(const dir of [-1,1])n.box(q(x+.45*dir,side*4.97),y+.4,.04,3.41,.24,honey,T.brass,u)
        }
      }
      m.box(q(x,0),y+4.84,.88,.58,23.91,wall,texture,u,true)
      if(family==='concrete')m.box(q(x,0),y+4.77,.37,.1,22.33,trim,T.metal,u,true)
    }else if(family==='steel'||family==='glass'){
      for(const side of [-1,1]){
        strut([side*11.64,2.36],[side*8.31,5.1],.14)
        if(family==='glass'){
          strut([side*11.64,.2],[side*9.9,4.99],.12)
          n.box(q(x,side*11.74),y+.39,step-.12,3.61,.06,0xa1c4c9,T.frosted,u)
        }else{
          for(let k=0;k<5;k++)strut([side*2*k,k%2?4.46:5.18],[side*2*(k+1),k%2?5.18:4.46],.06)
          strut([0,4.45],[side*11.86,4.45],.087)
        }
      }
      strut([-11.84,5.18],[11.84,5.18],.16)
    }else{
      const palace=family==='palace',count=palace?14:16
      let last
      for(let k=0;k<=count;k++){
        const t=k*Math.PI/count,p=[11.75*Math.cos(t),2.35+2.78*Math.sin(t)]
        if(k)strut(last,p,palace?.23:.148,trim)
        if(!k||k===count){
          const side=k?-1:1
          m.box(q(x,side*11.75),y,.24,2.38,.27,trim,T.metal,u)
          if(!palace)n.box(q(x,side*11.59),y+.24,.095,2.12,.061,steel,T.rust,u)
        }
        last=p
      }
      if(pier)for(const side of [-1,1]){
        const p=q(x,side*4.95)
        m.pole(p,y+.3,4.72,palace?.38:.23,wall,texture,palace?10:6,palace?.31:.19)
        tile.obstacle(p,u,.73,.73,y+.24,4.83)
        for(const h of [.3,4.42])m.pole(p,y+h,.32,.48,trim,palace?T.brass:T.metal,8,.44)
        if(palace)for(const off of [1,-1])n.pole(q(x+.34*off,side*4.95),y+.56,3.94,.054,trim,T.brass)
      }
      if(palace&&j%2===0){
        m.pole(q(x,0),y+3.72,1.49,.06,honey,T.brass)
        m.pole(q(x,0),y+3.68,.2,.74,honey,T.brass,9,.57)
        n.pole(q(x,0),y+3.56,.13,.58,0xf2dbb1,T.light,9)
      }
    }
    if(j%2===0)for(const side of [-1,1]){
      light(q(x,side*3.12),u,y+3.81,2.39,(end<0&&j===2)||s.history==='fire')
      n.box(q(x,side*3.12),y+3.88,.041,1.54,.041,steel,T.metal,u)
    }
  }
}

// The centre of a transfer deck is a real void. Only suspend cassettes
// past the shaft's maximum sweep, with two continuous ducts at the edges.
function canopy(kit,q,u,y){
  const {m,n,baffle}=kit
  for(const side of [-1,1]){
    const z=side*5.96
    m.box(q(0,z),y+4,58.92,.37,.59,slate,T.metal,u,true)
    m.box(q(0,z),y+3.94,58.77,.08,.36,0xd7e3ed,T.enamel,u,true)
    for(let i=-5;i<=5;i++)n.box(q(i*5.31,z),y+3.907,4.97,.042,.156,
      i===-3?0x6e6b62:0xfff8df,i===-3?T.enamel:T.light,u,true)
    for(const end of [-1,1]){
      m.box(q(end*17.51,side*2.24),y+4.11,23.87,.27,.44,slate,T.metal,u,true)
      for(const offset of [-.13,0,.13])n.box(q(end*17.51,side*2.24+offset),y+4.057,23.87,.054,.063,
        0x6e7e85,T.metal,u,true)
      for(let i=0;i<10;i++){
        const x=end*(6.8+i*2.38)
        baffle(q(x,side*.98),u,y+4.03,2.27,1.91)
        baffle(q(x,side*4.072),u,y+4.03,2.27,3.09)
        if(i%2===0)n.box(q(x,side*5.53),y+4.09,.042,1.31,.042,steel,T.metal,u)
      }
    }
  }
}

// Both faces of the same hanging case read from left to right. The exit
// directs passengers inwards. A colour block identifies the deck on every line.
function indicators(kit,level,q,colour,index){
  const {m,tile}=kit,{u,y,line,next}=level,v=normal(u)
  const black=0x11181d,yellow=0xffce25
  const code=line.ref+'  ·  '+String(index+1).padStart(2,'0')
  for(const end of [-1,1])for(const side of [-1,1]){
    const x=end*10.56,z=side*3.68
    const dest=next[end<0?0:1]
    m.box(q(x,z),y+2.814,.169,.76,4.21,black,T.enamel,u,true)
    for(const k of [-1,1])m.pole(q(x,z+k*1.64),y+3.56,.67,.038,steel,T.metal)
    for(const face of [-1,1]){
      const label=(offset,width,text,c,ink,glow=true)=>tile.label(q(x-face*.092,z+face*offset),v,
        y+2.89,width,.596,text,c,face,{ink,glow},true)
      label(-1.246,1.51,code,colour,ivory)
      if(face===end)label(.784,2.42,dest?'↑  '+dest:kit.words.terminus.toUpperCase(),black,ivory)
      else label(.784,2.42,'↑   '+(kit.s.entry?kit.guide.exit:kit.guide.hall),yellow,black,false)
    }
  }
}

// Contrasting ribbed guide strip and boarding arrows flank the door gap.
function tactile(kit,q,u,y,colour,side){
  const {m,n}=kit
  m.flat(q(0,side*5.49),u,y+.319,34,.318,slate,T.mark)
  for(let i=-2;i<=2;i++)n.flat(q(0,side*(5.49+i*.056)),u,y+.324,33.96,.034,0x879195,T.mark)
  for(const end of [-1,1]){
    const x=end*12.2,p=(a,z)=>q(x+a,z*side)
    m.flat(p(0,5.444),u,y+.329,1.84,.529,colour,T.mark)
    for(const edge of [-1,1]){
      for(let j=0;j<4;j++)n.flat(p(edge*1.33,3.71+j*.46),u,y+.328,.69,.049,colour,T.mark)
      const a=edge*1.33
      n.flat(p(a,4.26),u,y+.33,.196,1.48,slate,T.mark)
      const tri=(dx,z)=>at(p(a+dx,z),y+.33)
      n.tri(tri(.36*side,4.84),tri(-.36*side,4.84),tri(0,5.23),slate,T.mark)
    }
    n.flat(p(0,4.786),u,y+.332,.214,.861,colour,T.mark)
    n.tri(at(p(-.429*side,4.38),y+.332),at(p(.429*side,4.38),y+.332),at(p(0,3.847),y+.332),colour,T.mark)
  }
}

function screens(kit,q,u,y,style){
  const {m,n,tile}=kit
  for(const side of [-1,1])for(const end of [-1,1]){
    const z=side*6.11
    m.box(q(end*11.55,z),y+2.55,11.21,1.39,.17,0xd3dedf,T.enamel,u,true)
    m.box(q(end*11.55,z),y+2.755,11.23,.12,.186,style.colour,T.enamel,u)
    m.box(q(end*11.55,z),y+3.74,11.23,.05,.19,steel,T.metal,u)
    for(let j=0;j<7;j++)n.box(q(end*(6.08+j*1.81),z),y+2.578,.044,1.32,.19,steel,T.metal,u)
    for(const [a,b] of [[6,11.06],[13.35,17.06]]){
      const x=end*(a+b)/2,w=b-a
      m.box(q(x,z),y+.3,w,.47,.12,steel,T.louver,u)
      m.box(q(x,z),y+.769,w,1.79,.042,0x76898d,T.pane,u)
      m.box(q(x,z),y+1.39,w,.12,.10,style.colour,T.enamel,u)
      for(const at of [a,(a+b)/2,b])n.box(q(end*at,z),y+.27,.07,2.31,.117,slate,T.metal,u)
      tile.solid(q(end*a,z),q(end*b,z),y+.3,2.48)
    }
    n.box(q(end*12.2,z),y+2.57,1.82,.17,.16,ivory,T.light,u)
  }
}

// Abandoned civil-defence stores and improvised shelters congregate in
// the broad ends of the platforms, clear of the two tracks and transfer.
function historyBay(kit,level,q){
  const {m,n,tile,s,seed}=kit,{y,u}=level
  for(const side of [-1,1]){
    const p=(x,z)=>q(side*x,side*z)
    const ruined=['fire','disused','overrun'].includes(s.history)
    const camp=['camp','shelter','overrun'].includes(s.history)
    const medical=s.history==='clinic'
    if(camp||medical){
      for(let i=0;i<3;i++){
        const c=p(24.64+i*1.48,8.53)
        m.box(c,y,1.02,.31,2.04,steel,T.metal,u)
        m.box(c,y+.31,.97,.17,2.01,medical?ivory:0x718364,T.cloth,u)
        n.box(p(24.64+i*1.48,9.23),y+.47,.76,.12,.41,ivory,T.cloth,u)
        n.box(p(24.64+i*1.48,8.03),y+.47,.99,.09,.98,medical?0x709b98:0x8a553c,T.plaid,u)
        tile.obstacle(c,u,.99,2.01,y,.51)
      }
      if(camp){
        for(const edge of [-1,1]){
          const v=(x,z,h)=>at(p(x,z),y+h)
          m.quad(v(23.94,8.51+edge*1.54,.63),v(28.33,8.51+edge*1.54,.63),
            v(28.33,8.51,2.37),v(23.94,8.51,2.37),0x60654a,T.cloth,4.3,1.9)
        }
        for(const x of [23.94,28.33])m.pole(p(x,8.51),y,2.45,.052,slate,T.metal)
      }
    }
    if(ruined||s.history==='flood'){
      for(let i=0;i<12;i++){
        const x=roll(seed,i+71)*50-25,z=9.62+roll(seed,i+38)*1.64
        const height=.34+roll(seed,i+711)*2.94
        n.flat(p(x,z),u,y+.018+i*.0008,1.6,1.09,ruined?0x664936:0x5d7d7a,ruined?T.grime:T.pool)
        n.box(p(x,11.81),y,.69,height,.06,ruined?0x554539:0x506a63,T.grime,u)
      }
    }
  }
}

function platformFurniture(kit,level,q,style){
  const {m,n,tile,sign,spot,s}=kit,{y,u,line}=level
  const crop=parcelUV(tile,kit.guide.lang)
  const colour=style.colour
  for(const side of [-1,1]){
    if(style.modern)tactile(kit,q,u,y,colour,side)
    kit.barrier(q(-32,side*12),q(32,side*12),y-.02,chamber+.05,style.wall,style.texture)
    for(const a of [-1,1]){
      m.flat(q(13*a,side*.81),u,y+.312,13.72,.11,colour,T.mark)
      n.flat(q(13*a,side*.95),u,y+.315,13.72,.04,honey,T.mark)
      m.box(q(16*a,side*2.42),y+4.85,20.74,.12,.24,slate,T.metal,u,true)
      for(let j=0;j<6;j++){
        const r=j+side*100+a*400
        const angle=roll(kit.seed,r)*4.72
        const x=a*(14.6+roll(kit.seed,r+3)*5.11)
        const z=side*(.71+roll(kit.seed,r+109)*2.33)
        n.flat(q(x,z),[Math.cos(angle),Math.sin(angle)],y+.32+j*.001,.32,.45,
          j%2?0xb1ab93:0x8b7c6a,T.paper,...crop)
      }
      if(s.history==='checkpoint'||s.history==='horde'){
        // A narrow baggage stack breaks one sightline without dead-ending
        // the central running path or covering a carriage opening.
        const p=q(20.22*a,side*3.22)
        for(let j=0;j<3;j++){
          const w=1.36-j*.16
          m.box(p,y+.3+j*.36,w,.35,.79,0x585b49,T.boards,u)
          for(const dx of [-.39,.39])n.box(q(20.22*a+dx,side*3.22),y+.3+j*.36,.081,.36,.81,steel,T.metal,u)
        }
        tile.obstacle(p,u,1.36,.79,y+.3,1.08)
      }
    }
    if(style.tube){
      for(const x of [-17.77,0,17.77])enamelBadge(kit,q,u,y,x,side,style.texture===T.brick?0x426957:0xa9362e)
    }else{
      m.box(q(0,side*11.86),y+1.31,63.95,.41,.08,colour,T.enamel,u)
      for(const x of [-21,0,21]){
        const label=line.ref+'   '+s.name
        sign(q(x,side*11.72),u,y+1.81,6.27,.85,label,-side,slate)
        m.box(q(x,side*11.65),y+1.69,6.34,.11,.19,colour,T.enamel,u)
      }
    }
    for(const x of [-14,14]){
      // Seats leave a continuous path to each open train door.
      const p=q(x,side*2.12)
      m.box(p,y+.67,3.42,.09,.68,0x8f7054,T.wood,u)
      m.box(q(x,side*1.84),y+.72,3.42,.48,.095,style.trim,T.enamel,u)
      for(const off of [-1.31,1.31])n.box(q(x+off,side*2.12),y+.3,.11,.37,.51,steel,T.metal,u)
      tile.obstacle(p,u,3.42,.68,y+.3,.89)
      if(s.history==='evacuation')n.box(q(x+.45,side*2.12),y+.75,.59,.36,.43,0xae5941,T.cloth,u)
    }
    for(const x of [-18,-14,-8,8,14,18])spot(q(x,side*3.9),y+.3,'platform')
    for(const x of [-23,23])spot(q(x,side*1.5),y+.3,'throat')
    if(s.history==='fire'||s.history==='derailment'){
      const p=q(side*19,side*8.1)
      n.flat(p,u,y+.073,4.2,2.4,0x473b34,T.grime,2,1)
      for(let j=0;j<12;j++){
        const a=roll(kit.seed,j),loc=q(side*(17.89+a*2.69),side*(7.41+roll(kit.seed,j+12)*1.48))
        n.box(loc,y,.46,.13+a*.46,.55,0x68564a,T.rust,u)
      }
      tile.obstacle(p,u,2.91,1.58,y,.53)
    }
  }
}

export function buildPlatform(kit,level,hole,index){
  const {m,s,surface,owner}=kit,{u,y,line}=level
  const q=basis(s.centre,u),footprint=rect(s.centre,u,64.03,24)
  // The active deck identifies one line, even in a stacked interchange.
  const rail={station:s.id,line:line.id,u,open:level.open}
  const island=inner.map(([x,z])=>q(x,z))
  const cuts=[island]
  for(const side of [-1,1]){
    const p=rect(q(side*31,0),u,2.02,2.6)
    cuts.push(p)
    surface(p,{a:q(side*30,0),b:q(side*32,0),start:y+.3,end:y},4.56,undefined,rail)
    if(owner){
      const v=(x,z,h)=>at(q(side*x,z),y+h)
      m.quad(v(30,-1.3,.3),v(30,1.3,.3),v(32,1.3,0),v(32,-1.3,0),
        kit.style.floor,T.treadPlate,1,1,[0,1,0])
    }
  }
  surface(island,y+.3,4.98,[hole],rail)
  rollingStock(kit,level,cuts)
  surface(footprint,y,5.28,cuts,rail)
  if(!owner)return
  const family=index&&line.year>s.year+35?line.year<1985?'concrete':'glass':s.style
  const style=kit.palette(family,line)
  m.poly(island,y+.3,style.tube?scale(style.floor,.72):style.floor,style.paving,[hole],1,u,s.centre)
  if(style.tube)seepage(kit,q,u,y)
  m.poly(footprint,y,0x655c51,T.gravel,[hole])
  m.poly(footprint,y+chamber,style.modern?slate:style.wall,T.ceiling,[hole])
  for(const side of [-1,1])tracks(kit,level,q,side)
  portals(kit,level,q)
  structure(kit,level,q,family,style)
  platformFurniture(kit,level,q,style)
  if(style.modern){
    canopy(kit,q,u,y)
    indicators(kit,level,q,style.colour,index)
    if(family==='glass')screens(kit,q,u,y,style)
  }
  historyBay(kit,level,q)
}
