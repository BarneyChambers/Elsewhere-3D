import {skylineShapes} from './skyline-shapes.js'
import {T,span} from './mesh.js'
import {add,at,basis,dist,hits,lerp,middle,mix,normal,pad,rect,scale,segDist2,sub,unit,width} from './geo.js'
import {waterbusLine} from './waterbus.js'
import {fieldHarvest} from './stock/gathering.js'

const ink=0x263d41,steel=0x586b6a,cream=0xf5ebd3,blue=0x175174,teal=0x19695e
const ochre=0xebaa36,red=0xb54c36,brick=0x9e735f,wood=0x99704e,stone=0xb7ab96,iron=0x303c3a

// Divide in the feature's frame before assigning owners. This keeps joints,
// lanterns and railings aligned when either side of a tile seam unloads.
function sections(tile,a,b,visit,step=13){
  const count=Math.ceil(dist(a,b)/step)
  for(let i=0;i<count;i++){
    const p=lerp(a,b,(i+.5)/count)
    if(tile.owns(p))visit(lerp(a,b,i/count),lerp(a,b,(i+1)/count),p,i,count)
  }
}
function lamp(tile,p,y){
  const m=tile.base
  m.pole(p,y,4.12,.095,iron,T.metal,7,.058)
  m.pole(p,y,.42,.17,iron,T.metal,7,.139)
  m.pole(p,y+4,.16,.118,iron,T.metal,6,.24)
  m.pole(p,y+4.16,.43,.212,0xffdda2,T.light,6,.261)
  m.pole(p,y+4.59,.24,.355,iron,T.metal,6,.061)
  tile.lights.push({p,y:y+4.24,kind:'lamp'})
}
function rail(tile,a,b,y,z,col=ink){
  const m=tile.base,n=tile.near,v=normal(unit(sub(b,a)))
  span(m,a,b,v,y+1.08,z+1.08,.104,.106,col)
  span(n,a,b,v,y+.51,z+.51,.05,.067,col)
  const count=Math.ceil(dist(a,b)/1.9)
  for(let i=0;i<count;i++){
    const p=lerp(a,b,i/count),q=lerp(a,b,(i+1)/count)
    const h=mix(y,z,i/count),end=mix(y,z,(i+1)/count)
    m.box(p,h,.088,1.052,.087,col,T.metal,v)
    n.beam(at(p,h+.1),at(q,end+.96),.025,steel,T.metal)
    n.beam(at(q,end+.1),at(p,h+.96),.025,steel,T.metal)
    tile.solid(p,q,Math.min(h,end)-.045,1.14+Math.abs(h-end),null,.082)
  }
}
function quay(tile,f,site){
  const {u,inland,edge:[a,b],quay:y}=f.polder
  const m=tile.base,n=tile.near
  sections(tile,a,b,(l,r,p,i)=>{
    const w=dist(l,r),q=d=>add(p,inland,d)
    m.box(q(2.43),-.31,w,y+.31,4.86,brick,T.brick,u)
    m.flat(q(2.43),u,y+.014,w,4.86,0x80796e,T.paving,w/3,1.62)
    m.box(q(.27),y-.24,w,.275,.644,0xb3a384,T.ashlar,u)
    m.box(q(-.012),-.19,w,.47,.18,0x635f4f,T.stone,u)
    m.box(q(-.156),-.19,.24,y+.24,.32,0x4d4c40,T.wood,u)
    n.box(q(-.156),y-.44,.264,.165,.35,ink,T.metal,u)
    n.pole(q(.49),y,.34,.121,ink,T.metal,8,.088)
    n.box(q(.49),y+.311,.38,.093,.2,iron,T.metal,u)
    // The apron caps the sloping bank. Its masonry stops below walking
    // height so the high towpath remains open even along narrow canals.
    tile.solid(l,r,-1,y+.9,null,.059)
    if(i%4===2&&!site.bridges.some(g=>segDist2(p,g.p[0],g.p[3])<64))lamp(tile,q(3.26),y)
    if(i%5===1){
      const foot=add(q(-.21),u,2.1)
      // The fixture and the rescue route share one owner across tile seams.
      // The wall remains solid. Only the rung directly above the swimmer
      // grants access to the lip.
      const ladder={p:foot,u:inland,top:y,sector:tile.key}
      const rungs=tile.quayLadders??=[]
      rungs.push(ladder)
      for(const sign of [-1,1]){
        const rail=add(foot,u,sign*.31)
        m.pole(rail,-.24,y+.67,.044,ochre,T.metal)
        const end=add(rail,inland,.51)
        m.beam(at(rail,y+.43),at(end,y+.43),.044,ochre,T.metal)
        m.pole(end,y,.43,.044,ochre,T.metal)
        n.box(end,y,.19,.055,.19,steel,T.metal,u)
        n.pole(rail,y+.22,.106,.046,ink,T.metal)
      }
      for(let j=0;j<9;j++)m.box(foot,y-j*.31-.0215,.66,.043,.071,ochre,T.metal,u)
    }
  })
}
function bridge(tile,f){
  const {u,centre,span:half}=f.polder,v=normal(u),{heights}=f.structure
  const w=width(f.tags),drive=f.tags.highway!=='footway',col=drive?teal:0x78533b
  const m=tile.base,n=tile.near
  for(let k=1;k<f.p.length;k++){
    const a=f.p[k-1],b=f.p[k],start=heights[k-1],end=heights[k]
    sections(tile,a,b,(l,r,p,i,count)=>{
      const y=mix(start,end,i/count),z=mix(start,end,(i+1)/count)
      span(m,l,r,v,y,z,w,.57,col,drive?T.metal:T.wood)
      span(m,l,r,v,y+.014,z+.014,w-.15,0,drive?0x757575:0xbb916c,drive?T.asphalt:T.boards)
      if(drive)span(n,lerp(l,r,.24),lerp(l,r,.64),v,mix(y,z,.24)+.035,mix(y,z,.64)+.035,.11,0,cream)
      for(const sign of [-1,1]){
        const side=(q,d=.099)=>add(q,v,sign*(w/2-d))
        span(m,side(l,.14),side(r,.14),v,y+.12,z+.12,.31,.21,drive?stone:wood)
        span(m,side(l,0),side(r,0),v,y-.37,z-.37,.129,.26,col)
        span(m,side(l,-.05),side(r,-.05),v,y-.14,z-.14,.075,.083,cream)
        if(drive)span(m,side(l,.78),side(r,.78),v,y+.066,z+.066,1.16,.071,stone,T.slab)
        rail(tile,side(l),side(r),y,z,drive?ink:col)
      }
    })
  }
  for(const sign of [-1,1]){
    const p=add(centre,u,(half-10.8)*sign),h=heights[1]-.63
    if(tile.owns(p)){
      m.box(p,-.34,1.45,h+.36,w-.28,0xa49077,T.ashlar,u)
      m.box(p,h-.37,2.09,.434,w+.16,stone,T.precast,u)
      tile.obstacle(p,u,1.45,w-.28,-1,h+1)
    }
    const foot=add(centre,u,sign*(half-.86))
    if(!tile.owns(foot))continue
    for(const d of [-1,1]){
      const q=add(foot,v,d*(w/2-.125))
      m.box(q,h+.51,.312,1.51,.32,col,T.metal,u)
      m.box(q,h+2.01,.36,.079,.372,cream,T.metal,u)
      if(d===sign)lamp(tile,q,h+.63)
    }
  }
}
function gangway(tile,f){
  const [a,b]=f.p
  if(!tile.owns(middle(a,b)))return
  const [y,z]=f.structure.heights,u=unit(sub(b,a)),v=normal(u)
  span(tile.base,a,b,v,y+.019,z+.019,2.7,.231,stone,T.boards)
  // Recess the ends of the rails from the through towpath.
  for(const d of [-1,1])rail(tile,add(lerp(a,b,.16),v,d*1.286),add(b,v,d*1.286),mix(y,z,.16),z,blue)
}
function landing(tile,f){
  const p=f.p[0]
  if(!tile.owns(p))return
  const {u,side:d}=f.polder,y=f.structure.start,q=basis(p,u),m=tile.base,n=tile.near
  const name='W1  ·  '+f.tags.name
  tile.fixtures.push({id:f.id,type:'transit',service:'Waterbus',ref:'W1',p,u,y:y+1.29,name})
  m.box(q(0,.28*d),-.23,18,y+.23,4.24,wood,T.wood,u)
  m.flat(q(0,.28*d),u,y+.013,18,4.24,0xd2b286,T.boards,6,1.48)
  m.flat(q(0,-1.6*d),u,y+.023,17.83,.128,ochre)
  m.box(q(0,-1.81*d),y-.267,18,.178,.136,blue,T.metal,u)
  for(const j of [-1,1]){
    const v=q(5.11*j,1.67*d)
    m.box(v,y,.143,3,.147,blue,T.metal,u)
    m.box(q(5.11*j,-1.44*d),-.39,.21,y+.39,.34,ink,T.metal,u)
    for(const k of [-1,1]){
      const r=q(8.65*j,(.28+1.79*k)*d)
      m.pole(r,-.26,y+1.15,.14,wood,T.wood)
      m.pole(r,y+.886,.165,.156,cream,T.metal)
    }
    for(const k of [2.32,7.96])m.box(q(k*j,1.87*d),y,.118,2.68,.12,ink,T.metal,u)
    m.box(q(5.11*j,.71*d),y+2.69,6.63,.151,3.19,blue,T.seam,u,true)
    m.box(q(5.11*j,-.878*d),y+2.65,6.63,.104,.071,ochre,T.metal,u)
    m.box(q(5.11*j,1.73*d),y+2.08,5.29,.62,.168,blue,T.metal,u)
    for(const k of [-1,1])tile.label(q(5.11*j,1.73*d+k*.104),u,y+2.121,5.13,.548,name,blue,k,{ink:cream,glow:true})
    n.box(q(5.11*j,1.36*d),y+.414,3.46,.123,.59,wood,T.boards,u)
    n.box(q(5.11*j,1.61*d),y+.599,3.46,.461,.11,wood,T.boards,u)
    for(const k of [-1,1])n.box(q(5.11*j+k*1.25,1.36*d),y,.14,.42,.46,ink,T.metal,u)
    tile.obstacle(q(5.11*j,1.36*d),u,3.46,.59,y,1.064)
    rail(tile,q(j*1.57,d*2.21),q(j*8.63,d*2.21),y,y,blue)
    tile.lights.push({p:q(j*5.11,0),y:y+2.52,kind:'strip'})
  }
}

function mooring(tile,f){
  const {centre:p,u,side:d,size:L,paint}=f.polder
  if(!tile.owns(p))return
  const m=tile.base,n=tile.near,q=basis(p,u),body=[0xe4bd70,red,0xf0e5c8,teal,0xf5b440][paint]
  const box=(x,z,y,w,h,b,c,t=T.metal)=>m.box(q(x,z),y,w,h,b,c,t,u,true)
  const a=L*.5
  box(0,0,-.32,L,.98,4.37,ink)
  box(0,0,.61,L,.22,4.42,wood,T.boards)
  box(-.51,0,.83,L-3.75,2.14,3.63,body,T.siding)
  box(-.51,0,2.96,L-3.56,.21,3.87,cream)
  box(-.51,0,3.16,L-3.87,.122,3.74,ink,T.seam)
  tile.obstacle(p,u,L,4.42,-1,4.3)
  for(const side of [-1,1]){
    const z=side*2.16
    m.beam(at(q(a-.5,z),.19),at(q(a+1.63,0),.67),.49,ink,T.metal,6,.218)
    m.beam(at(q(a,z),.71),at(q(a+1.78,0),.84),.127,wood,T.wood,6)
    box(0,z,.41,L,.123,.169,body)
    for(let i=0;i<5;i++){
      const x=-.51+(i-2)*(L-3.88)/5
      box(x,side*1.836,1.48,1.271,1.061,.085,cream,T.wood)
      box(x,side*1.885,1.567,1.12,.87,.049,0x334956,T.homeGlass)
      n.box(q(x,side*1.919),1.567,.05,.9,.024,cream,T.wood,u)
    }
    const end=q(side*(a-.58),d*2.1)
    n.beam(at(end,.91),at(q(side*(a+1.05),d*4.93),2.5),.043,wood,T.wood)
    for(const j of [-1,1]){
      const y=q(side*(a-1.04),j*2.11)
      n.pole(y,.84,.39,.088,steel,T.metal)
      n.beam(at(y,1.1),at(q(side*(a-1.04),j*2.37),.58),.043,cream,T.wood)
      n.pole(q(side*(a-1.04),j*2.31),.168,.636,.16,cream,T.metal)
    }
  }
  m.poly([q(a,-2.21),q(a+1.78,0),q(a,2.21)],.83,wood,T.boards)
  box(a-2.34,0,.94,.147,1.89,.95,ink,T.wood)
  for(const j of [-1,1])box(-.43,j*1.07,3.31,3.97,.134,1.31,0x314256,T.curtain)
  m.pole(q(-a+2.43,1),3.15,1.21,.16,iron,T.metal)
  m.pole(q(-a+2.43,1),4.29,.196,.26,iron,T.metal,7,.168)
  box(a-.9,0,1.16,.096,.482,1.77,ink)
  tile.label(q(a-.83,0),normal(u),1.202,1.63,.408,f.tags.name,blue,-1,{ink:cream})
}
function pump(tile,f,site){
  const m=tile.base,n=tile.near,{centre:p,u}=f.polder
  if(!tile.owns(p))return
  const q=basis(p,u),{sump,field:y}=site
  for(const side of [-1,1]){
    const v=side*3.43
    const high=y+1.85
    m.box(q(-20.1,v),sump-.41,1.06,y-sump+.68,6.98,stone,T.precast,u)
    m.beam(at(q(-25.91,v),sump-.53),at(q(-25.91,v),y+.76),.758,teal,T.metal,12)
    m.beam(at(q(-25.91,v),y+.76),at(q(-24.61,v),high),.768,teal,T.metal,12)
    m.beam(at(q(-24.61,v),high),at(q(-14.94,v),high),.761,teal,T.metal,12)
    tile.solid(q(-25.91,v),q(-15,v),sump,high-sump+.767,null,.76)
    for(let i=0;i<3;i++){
      const x=-24.28+i*3.66
      m.beam(at(q(x,v),high),at(q(x+.29,v),high),.946,ink,T.metal,12,.946,true)
      n.beam(at(q(x+.09,v),high),at(q(x+.19,v),high),.964,ochre,T.metal,12)
    }
    for(let i=0;i<12;i++)n.pole(q(-20.64,v-3+i*.56),sump-.12,y-sump+.31,.056,ink,T.metal)
    m.box(q(-18.17,v),y-.23,5.98,.41,6.94,stone,T.slab,u)
    m.box(q(-16.26,v),y,.83,1.24,1.43,iron,T.louver,u)
    lamp(tile,q(-18.43,v+side*2.88),y)
  }
  m.box(q(0,12.21),y+5.37,13.8,1.49,.213,teal,T.metal,u)
  tile.label(q(0,12.352),u,y+5.43,13.57,1.36,f.tags.name,teal,1,{ink:cream})
}
function discharge(tile,f){
  const p=f.p[0]
  if(!tile.owns(p))return
  const {u}=f.polder,q=basis(p,u),m=tile.base
  m.box(q(-5,0),-.68,8.11,2.22,10.2,stone,T.ashlar,u)
  for(const d of [-1,1]){
    m.box(q(-3,d*5),-.56,17.5,2.91,.78,stone,T.precast,u)
    m.beam(at(q(-1.34,d*2.17),.37),at(q(1.27,d*2.17),.37),.91,ink,T.metal,12,.91,true)
    m.beam(at(q(1.14,d*2.17),.37),at(q(1.36,d*2.17),.37),.786,0x222829,T.louver,12,.786,true)
    rail(tile,q(-11,d*5),q(5.67,d*5),2.35,2.35,ochre)
  }
  tile.obstacle(q(-3,0),u,17,10,-.5,2.46)
}

function windmill(tile,f){
  const p=f.p[0]
  if(!tile.owns(p))return
  const {u,v}=f.polder,q=basis(p,u),y=f.structure.start
  const m=tile.base,n=tile.near
  m.pole(p,y-.21,6.28,4.13,brick,T.brick,16,3.45)
  m.pole(p,y+6.04,7.45,3.48,0xe3d4b7,T.plaster,16,2.39)
  m.pole(p,y+13.47,1.57,2.9,0x3f534c,T.seam,12,2.39)
  m.pole(p,y+15.02,2.19,2.51,0x3f534c,T.seam,12,.16)
  m.pole(p,y+5.4,.38,4.86,wood,T.boards,16)
  for(let i=0;i<16;i++){
    const r=k=>q(4.72*Math.sin(k*Math.PI/8),4.72*Math.cos(k*Math.PI/8))
    const a=r(i),b=r(i+1)
    n.pole(a,y+5.63,1.23,.071,cream,T.wood)
    m.beam(at(a,y+6.82),at(b,y+6.82),.077,cream,T.wood)
    n.beam(at(a,y+6.21),at(b,y+6.21),.047,cream,T.wood)
    if(i%2===0){
      const axis=unit(sub(a,p))
      m.beam(at(add(p,axis,3.48),y+3.42),at(a,y+5.49),.106,wood,T.wood)
      m.box(add(p,axis,3.073),y+7.88,.887,1.24,.48,ink,T.homeGlass,normal(axis))
      m.box(add(p,axis,3.756),y+2.07,.792,1.121,.56,ink,T.homeGlass,normal(axis))
    }
  }
  tile.obstacle(p,u,6.9,6.9,y-.27,14)
  m.box(q(3.98,0),y,2.05,2.82,.46,teal,T.boards,v)
  const hub=at(q(5.34,0),y+14.24)
  m.beam(at(p,y+14.24),hub,.429,ink,T.metal,12,.47,true)
  for(let i=0;i<4;i++){
    const angle=.536+i*Math.PI/2,a=Math.sin(angle),b=Math.cos(angle)
    const sail=(r,s,z=5.13)=>at(q(z,a*r+b*s),y+14.24+b*r-a*s)
    m.beam(sail(0,0),sail(10.55,0),.158,teal,T.wood,6,.113)
    m.quad(sail(2.9,.03),sail(10.28,.03),sail(10.28,1.81),sail(2.9,1.53),cream,T.cloth,3,1)
    m.beam(sail(1.81,1.46),sail(10.5,1.85),.069,wood,T.wood)
    for(let j=0;j<13;j++){
      const r=1.89+j*.702
      m.beam(sail(r,-.41,5.19),sail(r,1.58+j*.029,5.19),.046,wood,T.wood)
    }
  }
}
function beacon(tile,f){
  const p=f.p[0]
  if(!tile.owns(p))return
  const {u}=f.polder,y=f.structure.start,m=tile.base,q=basis(p,u)
  tile.obstacle(p,u,4.53,4.53,y,15)
  m.pole(p,y-.26,2.16,3.25,stone,T.ashlar,12,3.05)
  for(let j=0;j<5;j++)m.pole(p,y+1.88+j*2.59,2.59,2.77-j*.216,j%2?red:cream,T.plaster,12,2.554-j*.216)
  m.pole(p,y+14.79,.34,2.51,ink,T.metal,12)
  m.pole(p,y+15.1,2.57,1.45,0xffec9c,T.light,12)
  for(let j=0;j<12;j++){
    const theta=j*Math.PI/6
    m.pole(q(1.46*Math.cos(theta),1.46*Math.sin(theta)),y+15.1,2.64,.076,ink,T.metal)
  }
  m.pole(p,y+17.62,1.39,2.03,red,T.seam,12,.21)
  m.box(q(0,2.99),y,.97,2.24,.28,blue,T.wood,u)
  tile.lights.push({p,y:y+16.44,kind:'lamp'})
}

const tops={flax:0x8baade,sugar_beet:0x8f4651,rapeseed:0xffe151,wheat:0xe1af4d,potato:0xe6d6d9,barley:0xf3cb70}
const crops={flax:0x7b8c8b,sugar_beet:0x789851,rapeseed:0xd4be4b,wheat:0xc4a15e,potato:0x9aa953,barley:0xd2bb7d}
function furrows(tile,f){
  const [a,b,c,d]=f.p,w=dist(a,b),y=f.structure.start
  const rows=Math.floor((w-6)/3.37),col=crops[f.polder.crop]
  for(let i=0;i<rows;i++){
    const t=(1.75+i*3.37)/w,start=lerp(a,b,t),end=lerp(d,c,t)
    sections(tile,start,end,(l,r,p,j)=>{
      const along=unit(sub(r,l)),across=normal(along),tone=scale(col,.87+.027*((i+j)%4))
      tile.base.flat(p,along,y+.068,dist(l,r),2.11,tone,T.grass,dist(l,r)*.3,.73)
      // Polders bypass ordinary farmland generation. Mark a ripe clump
      // on every fifth row at the section's uniquely owned midpoint.
      if(i%5===(j%2?1:3)){
        const id=f.id+'/harvest/'+i+'/'+j,crop=f.polder.crop
        const grain=crop==='wheat'||crop==='barley'
        tile.loot(id,p,y+.42,'crops','Gather crops',null,{gathering:fieldHarvest(f,tile.seed,id,grain)})
        for(let k=-2;k<=2;k++){
          const q=add(add(p,along,k*.16),across,(k%2)*.12),h=(grain?.58:.36)+.04*(k%3)
          tile.near.pole(q,y+.065,h,.016,col,T.solid,4)
          tile.near.pole(q,y+h+.065,grain?.14:.066,grain?.05:.073,tops[crop],T.solid,5,.028)
        }
      }
      for(const sign of [-1,1]){
        const x=add(p,across,sign*.74)
        tile.near.box(x,y+.03,dist(l,r),.224,.521,col,T.weeds,along)
      }
    },25)
  }
}
function ramp(tile,f){
  const {p,structure:{heights}}=f,m=tile.base
  for(let i=1;i<p.length;i++){
    const a=p[i-1],b=p[i],u=unit(sub(b,a)),v=normal(u)
    if(!tile.owns(middle(a,b)))continue
    for(const d of [-1,1]){
      const l=add(a,v,d*(width(f.tags)*.5+.62)),r=add(b,v,d*(width(f.tags)*.5+.62))
      span(m,l,r,v,heights[i-1]+.055,heights[i]+.055,.38,.163,stone,T.gravel)
      if(i>1&&i<p.length-1){
        m.box(l,heights[i-1],.147,.88,.14,cream,T.metal,u)
        m.box(l,heights[i-1]+.7,.153,.156,.15,ink,T.metal,u)
      }
    }
  }
}
export function buildLowlands(tile){
  if(!tile.fs.some(f=>f.polder))return
  const site=tile.world.lowlands()
  if(hits(tile.box,pad(site.waterbus.box,64)))tile.lines.push(waterbusLine(site))
  for(const f of tile.fs){
    switch(f.polder?.kind){
      case 'quay':quay(tile,f,site);break
      case 'bridge':bridge(tile,f);break
      case 'stop':landing(tile,f);break
      case 'gangway':gangway(tile,f);break
      case 'boat':mooring(tile,f);break
      case 'mill':windmill(tile,f);break
      case 'pump':pump(tile,f,site);break
      case 'outfall':discharge(tile,f);break
      case 'beacon':beacon(tile,f);break
      case 'crop':furrows(tile,f);break
      case 'ramp':ramp(tile,f);break
      case 'garden':if(f.polder.centre)courtyard(tile,f);break
    }
  }
}

export function lowlandSkyline(site,origin,vertex,indices){
  const {put,quad,block}=skylineShapes(origin,vertex,indices),{mill,beacon,u,crest,quay}=site
  const p=mill.p[0],q=basis(p,u)
  block(rect(p,u,6.86,6.86),crest,crest+13.54,cream,iron)
  block(rect(p,u,4.91,4.91),crest+13.54,crest+16.26,teal,ink)
  for(let i=0;i<4;i++){
    const angle=.536+i*Math.PI/2,a=Math.sin(angle),b=Math.cos(angle)
    const point=(r,s)=>put(q(5.12,r*a+s*b),crest+14.24+r*b-s*a,cream)
    quad(point(.3,-.29),point(10.4,-.29),point(10.4,1.8),point(.3,.43))
  }
  block(rect(beacon.p[0],u,4.42,4.42),quay,quay+15,cream,iron)
  block(rect(beacon.p[0],u,3.27,3.27),quay+15,quay+18.8,red,red)
  for(const f of site.houseboats)block(f.p,0,3.28,0xc5b694,teal)
  for(const f of site.docks)block(f.p,0,1.17,wood,stone)
  for(const f of site.quays)block(f.p,-.3,quay,brick,stone)
  for(const f of site.bridges){
    const n=normal(f.polder.u),w=width(f.tags)*.5
    for(let i=1;i<f.p.length;i++){
      const edge=(j,k,h)=>put(add(f.p[j],n,w*k),f.structure.heights[j]+h,h<0?teal:stone)
      quad(edge(i-1,1,0),edge(i,1,0),edge(i,-1,0),edge(i-1,-1,0))
      for(const d of [-1,1])quad(edge(i-1,d,-.63),edge(i,d,-.63),edge(i,d,.46),edge(i-1,d,.46))
    }
  }
}

function courtyard(tile,f){
  const {u,centre:p,w,d,quay:y}=f.polder
  if(!tile.owns(p))return
  const q=basis(p,u),m=tile.base,n=tile.near
  const depth=d*.392
  for(const sign of [-1,1]){
    const x=sign*(w*.5-.45)
    m.box(q(x,0),y,.67,.763,d-.42,0x61723b,T.hedge,u)
    tile.solid(q(x,-d*.5+.21),q(x,d*.5-.21),y,.766,null,.34)
    for(const j of [-1,1]){
      const width=w*.32
      const plot=q(sign*w*.28,j*d*.249)
      m.box(plot,y,width,.22,depth,wood,T.boards,u)
      m.box(plot,y+.214,width-.18,.158,depth-.18,0x5e7d43,T.grass,u)
      for(let i=-1;i<=1;i++)n.box(add(plot,u,i*width*.28),y+.341,width*.24,.272,depth-.49,
        [0xa26847,0x889a43,0xb08654][i+1],T.weeds,u)
    }
  }
}

// A stepped brick parapet and projecting hoist identify the narrow
// canal houses whose roof ridge actually runs back from the waterfront.
export function canalFront(tile,f,plan,base,top,style){
  const {kind,door,u,w,number}=f.polder
  if(!door)return
  const m=tile.base,n=tile.near,q=basis(door,u)
  if(kind==='market'){
    for(const d of [-1,1]){
      const x=d*w*.264
      m.box(q(x,1.23),base+3.24,w*.396,.165,2.54,teal,T.awning,u,true)
      for(let i=-5;i<=5;i++){
        const col=i%2?cream:teal
        m.box(q(x+i*w*.036,2.44),base+2.85,w*.036,.42,.14,col,T.cloth,u,true)
        n.flat(q(x+i*w*.036,1.24),u,base+3.43,w*.036,2.42,col,T.cloth)
      }
      for(const k of [-1,1])m.box(q(x+k*w*.184,2.36),base,.105,3.35,.117,teal,T.metal,u)
    }
    m.box(q(0,.34),top-.068,14.46,1.424,.3,teal,T.metal,u,true)
    tile.label(q(0,.503),u,top+.073,14.24,1.19,f.tags.name,teal,1,{ink:cream})
  }
  if(kind!=='canalhouse'||!plan.rise||number%4===3)return
  const v=normal(u)
  if(Math.abs(plan.u[0]*v[0]+plan.u[1]*v[1])<.95)return
  const steps=number%3+4,rise=plan.rise+.51
  for(let i=0;i<steps;i++){
    const span=w*(1-i/steps),dy=rise/steps,y=top+dy*i
    m.box(q(0,.106),y-.053,span,dy+.06,.371,style.c,style.tex,u,true)
    m.box(q(0,.141),y+dy-.079,span+.118,.115,.476,cream,T.ashlar,u,true)
  }
  m.box(q(0,.41),top+.194,1.46,1.49,.196,cream,T.wood,u)
  m.box(q(0,.524),top+.32,1.21,1.251,.063,teal,T.boards,u)
  n.box(q(0,.56),top+.32,.046,1.251,.065,iron,T.metal,u)
  const y=top+rise-.37
  m.box(q(0,.98),y,.21,.225,2.08,ink,T.wood,u,true)
  n.beam(at(q(0,.42),y-.582),at(q(0,1.5),y),.088,ink,T.wood)
  n.pole(q(0,1.79),y-.51,.51,.029,iron,T.metal)
  n.box(q(0,1.79),y-.551,.149,.137,.209,ochre,T.metal,u)
}
