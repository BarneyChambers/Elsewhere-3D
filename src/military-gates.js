import {at,basis,lerp,normal,rect,scale} from './geo.js'
import {T} from './mesh.js'

const steel=0x3a4443,coal=0x202a2b,zinc=0x80877e,slab=0xa29f8d,olive=0x525947
const oxide=0xad482e,ivory=0xf1e9d3,sun=0xf4b83e,glass=0x35505a,cold=0xc2e7ef
const pair=[-1,1]

// Only the opening is level overhead. The two footings, the boom
// pedestal and the checkpoint cabin take their own ground measurements.
export function militaryGate(tile,p,u,code,name,main=false){
  const m=tile.base,n=tile.near,q=basis(p,u)
  const lane=Math.max(...[-4.8,-2.4,0,2.4,4.8].map(x=>tile.h(q(x,0))))
  const lintel=lane+5.12
  const box=(x,z,y,w,h,d,c,t=T.metal,b=m)=>b.box(q(x,z),y,w,h,d,c,t,u,true)
  for(const s of pair){
    const x=4.78*s,foot=q(x,0),y=tile.h(foot),head=main?lintel+.97:y+3.12
    box(x,0,y-.34,1.12,1.31,1.22,slab,T.precast)
    box(x,0,y+.96,.87,head-y-.96,.83,olive,T.seam)
    box(x,0,head,.98,.13,.98,steel)
    tile.obstacle(foot,u,1.12,1.22,y-.34,1.31)
    tile.obstacle(foot,u,.87,.83,y+.97,head+.13-y-.97)
    for(const d of pair){
      const z=d*.619
      n.panel(q(x,z),u,y+.49,.997,.394,coal,T.enamel)
      for(let j=-1;j<=1;j++){
        const a=x+.316*j-.154
        n.quad(at(q(a,z+.006*d),y+.49),at(q(a+.142,z+.006*d),y+.49),
          at(q(a+.304,z+.006*d),y+.884),at(q(a+.162,z+.006*d),y+.884),sun,T.enamel)
      }
    }
    box(x,0,head+.13,.244,.25,.244,s>0?0xe14029:sun,s>0?T.red:T.light)
    box(x,0,y+2.12,.93,.099,.915,oxide,T.enamel)
    // Two painted crash posts guard the pedestal on either approach.
    for(const d of pair){
      const a=q(s*4.05,d*2.44),b=tile.h(a)
      m.pole(a,b-.07,1.09,.134,sun,T.metal,6)
      for(const h of [.29,.72])n.pole(a,b+h,.188,.14,coal,T.enamel,6,.14,false)
      tile.solid(a,a,b,1.02,null,.142)
    }
    if(!main){
      tile.label(q(x,.424),u,y+1.19,.79,.79,code,steel,1,{ink:ivory})
      if(s>0)tile.label(q(x,.424),u,y+2.536,.789,.32,name,olive,1,{ink:ivory})
      continue
    }
    box(x,.446,y+2.46,.548,1.08,.092,steel,T.louver)
    for(const side of pair){
      const end=at(q(x+side*.321,0),lintel-.13)
      m.beam(at(q(x+side*.321,0),y+.97),end,.067,zinc,T.metal,4)
      m.beam(at(q(x,side*.31),lintel-.038),at(q(s*3.02,side*.31),lintel+.941),.089,zinc,T.metal,4)
    }
    box(x,.458,y+1.14,.636,.787,.122,coal)
    tile.label(q(x,.527),u,y+1.201,.53,.653,code,oxide,1,{ink:ivory})
  }
  const base=q(4.78,1.43),h=tile.h(base)
  box(4.78,1.43,h-.09,.54,1.24,.492,oxide,T.enamel)
  box(4.78,1.43,h+1.15,.568,.093,.518,steel)
  tile.obstacle(base,u,.54,.492,h-.09,1.33)
  // The shaft is already raised. Leave the central 7.4 m fully open.
  const arm=t=>at(q(4.421-t*.49,1.43),h+.98+4.85*t)
  for(let i=0;i<11;i++)m.beam(arm(i/11),arm((i+1)/11),.104,i%2?ivory:oxide,T.enamel,4,.104,i===10)
  for(let i=0;i<3;i++){
    const x=4.421-i*.49/3
    tile.solid(q(x,1.43),q(x-.49/3,1.43),h+.94+i*4.85/3,1.71,null,.116)
  }
  // A chipped, double-rimmed stop sign sits just outside the swept lane.
  const spot=q(4.811,2.56),sign=tile.h(spot)
  m.pole(spot,sign-.06,2.32,.042,zinc,T.metal,5)
  tile.solid(spot,spot,sign,2.4,null,.046)
  for(const [r,z,c] of [[.47,2.615,ivory],[.437,2.626,oxide]]){
    const edge=i=>at(q(4.811+r*Math.sin((i+.5)*Math.PI/4),z),sign+2.073+r*Math.cos((i+.5)*Math.PI/4))
    for(let i=1;i<7;i++)m.tri(edge(0),edge(i+1),edge(i),c,T.enamel)
  }
  tile.label(q(4.811,2.632),u,sign+1.945,.713,.255,'STOP',oxide,1)

  if(!main)return
  m.beam(at(q(4.414,1.43),h+1.02),at(q(4.815,1.43),h+1.02),.169,steel,T.metal,8,.169,true)
  box(4.78,1.694,h+.27,.429,.487,.044,coal,T.louver)
  box(4.78,1.695,h+.89,.329,.13,.047,ivory,T.light,n)
  // Clear-span steel bridge carrying two backlit signs. The open webbing
  // at the ends lets the player see the roof beacons through the portal.
  for(const dy of [.05,1.06])box(0,0,lintel+dy,9.66,.128,.71,steel)
  for(let i=-4;i<=4;i++)m.beam(at(q(i*1.02-.45,0),lintel+.18),
    at(q(i*1.02+.45,0),lintel+1.06),.076,zinc,T.metal,4)
  tile.solid(q(-4.77,0),q(4.77,0),lintel+.05,1.14,null,.36)
  for(const d of pair){
    const z=d*.478
    box(0,d*.374,lintel,7.41,1.235,.192,coal)
    box(0,d*.399,lintel+1.229,7.49,.07,.34,zinc)
    tile.label(q(-2.845*d,z),u,lintel+.084,1.415,1.063,code,oxide,d,{ink:ivory,glow:true})
    tile.label(q(.753*d,z),u,lintel+.084,5.57,1.063,name,steel,d,{ink:ivory,glow:true})
  }
  for(const s of pair){
    box(s*2.24,0,lintel-.113,1.53,.176,.43,steel)
    box(s*2.24,0,lintel-.12,1.44,.062,.352,cold,T.light)
  }
  tile.lights.push({p,y:lintel-.18,ink:cold,kind:'strip'})
  cabin(tile,q,u,code)
}

// A closed inspection kiosk set back from the striped lane. A red
// fascia and the angled radio aerial distinguish it from the bunkers.
function cabin(tile,q,u,code){
  const m=tile.base,n=tile.near,c=q(-7.28,2.23),v=normal(u),atCab=basis(c,u)
  const heights=rect(c,u,3.8,3.49).map(p=>tile.h(p))
  const foot=Math.min(...heights)-.083,y=Math.max(...heights)+.11
  const box=(x,z,h,w,t,d,col,tex=T.metal,b=m)=>b.box(atCab(x,z),y+h,w,t,d,col,tex,u,true)
  m.box(c,foot,3.8,y-foot+1.09,3.49,slab,T.precast,u)
  tile.obstacle(c,u,3.8,3.49,foot,y-foot+3.04)
  box(0,0,.76,3.84,.196,3.53,olive,T.enamel)
  box(0,0,1.084,3.91,.121,3.61,zinc)
  box(0,0,1.202,3.62,1.386,3.31,glass,T.glass)
  box(0,0,2.576,3.78,.176,3.45,coal)
  box(0,0,2.75,4.33,.18,3.98,ivory,T.slab)
  box(0,0,2.93,4.43,.246,4.03,oxide,T.enamel)
  box(0,0,3.175,4.465,.075,4.056,steel)
  for(const s of pair){
    for(const j of [-1,0,1]){
      box(s*1.813,j*1.644,1.19,.087,1.406,.109,steel)
      box(j*1.793,s*1.662,1.19,.101,1.406,.093,steel)
    }
    box(s*1.814,0,2.241,.078,.063,3.38,zinc,T.metal,n)
    box(0,s*1.661,2.241,3.686,.063,.074,zinc,T.metal,n)
  }
  box(-1.86,0,0,.162,2.54,1.18,olive,T.hatch)
  n.panel(atCab(-1.949,0),v,y+.87,.931,.59,coal,T.louver)
  box(-1.97,.434,.842,.117,.073,.169,zinc,T.metal,n)
  tile.label(atCab(-.51,1.758),u,y+.198,2.31,.532,'CHECKPOINT  '+code,steel,1,{ink:ivory})
  tile.label(atCab(1.909,0),v.map(x=>-x),y+.194,2.31,.527,'ID  REQUIRED',oxide,1,{ink:ivory})
  box(1.22,1.789,.225,.785,.464,.1,olive,T.louver,n)
  box(1.944,-.55,1.108,.385,.097,1.35,slab,T.enamel,n)
  box(1.15,1.802,2.609,.77,.126,.18,0xffd495,T.light)
  box(-.77,-.51,3.25,1.346,.87,1.197,zinc,T.louver)
  box(-.77,-.51,4.12,1.436,.075,1.269,steel)
  n.panel(atCab(-.77,.097),u,y+3.32,1.138,.731,slab,T.condenser)
  const mast=atCab(1.28,-1.18)
  m.pole(mast,y+3.25,2.38,.062,steel,T.metal,6)
  n.beam(at(mast,y+5.63),at(atCab(1.52,-1.39),y+6.89),.024,zinc,T.metal,4)
  for(const s of pair)n.beam(at(mast,y+4.74),at(atCab(1.28+s*.63,-1.17),y+5.19),.033,zinc,T.metal,4)
  m.pole(mast,y+5.57,.16,.095,0xe03626,T.red,7)
}

// Narrow shafts and deep eaves give these perimeter lookouts a different
// silhouette from the taller, broad control building in the command yard.
export function sentryTower(tile,p,u,code){
  const {base:m,near:n}=tile,q=basis(p,u)
  const levels=rect(p,u,3.25,3.25).map(a=>tile.h(a)),corners=rect(p,u,2.97,2.97)
  const y=Math.max(...levels)+.14,foot=Math.min(...levels)-.13
  const P=(x,z,h)=>at(q(x,z),y+h)
  const box=(x,z,h,w,l,d,c,t=T.metal,b=m)=>b.box(q(x,z),y+h,w,l,d,c,t,u,true)
  m.box(p,foot,3.25,y-foot,3.25,slab,T.precast,u)
  box(0,0,0,2.9,7.18,2.9,slab,T.precast)
  tile.obstacle(p,u,2.9,2.9,foot,y+7.18-foot)
  box(0,0,0,3.017,.61,3.017,olive,T.slab)
  box(0,0,5.335,2.94,.21,2.94,oxide,T.enamel)
  box(0,0,7.18,4.7,.254,4.7,slab,T.precast)
  box(0,0,7.434,4.759,.08,4.759,steel)
  tile.obstacle(p,u,4.76,4.76,y+7.18,.334)
  box(0,0,7.514,3.16,.926,3.16,olive,T.seam)
  box(0,0,8.39,3.24,.102,3.24,oxide,T.enamel)
  const sill=rect(p,u,3.16,3.16).reverse(),brow=rect(p,u,4.109,4.109).reverse()
  const rail=rect(p,u,4.496,4.496)
  for(let i=0;i<4;i++){
    const j=(i+1)%4
    const a=sill[i],b=sill[j],c=brow[j],d=brow[i]
    const bottom=y+8.49,top=y+10.48
    for(let k=0;k<3;k++){
      const l=k/3,r=(k+1)/3,lo=at(lerp(a,b,l),bottom),hi=at(lerp(d,c,l),top)
      m.quad(lo,at(lerp(a,b,r),bottom),at(lerp(d,c,r),top),hi,scale(glass,.91+.115*((i+k)%3)),T.glass)
      m.beam(lo,hi,k?.052:.084,steel,T.metal,4)
    }
    tile.solid(a,b,y+7.5,2.98,null,.13)
    const edge=t=>at(lerp(sill[t],brow[t],.68),bottom+.68*1.99)
    n.beam(edge(i),edge(j),.034,zinc,T.metal,4)
    const start=rail[i],end=rail[j]
    for(const h of [7.98,8.472])m.beam(at(start,y+h),at(end,y+h),.043,steel,T.metal,4)
    for(const t of [0,.5])(t?n:m).pole(lerp(start,end,t),y+7.505,1.003,.049,steel,T.metal,4,.049,false)
    const a0=corners[i]
    m.beam(at(a0,y+.597),at(a0,y+7.19),.073,steel,T.metal,4)
    m.beam(at(a0,y+5.93),at(start,y+7.201),.131,olive,T.metal,4)
  }
  box(0,0,10.478,4.564,.185,4.564,oxide,T.enamel)
  box(0,0,10.663,4.695,.213,4.695,steel)
  box(0,0,10.875,4.55,.064,4.55,zinc)
  tile.obstacle(p,u,4.69,4.69,y+10.48,.46)
  box(0,1.474,2.487,2,2,.096,oxide,T.enamel)
  tile.label(q(0,1.531),u,y+2.576,1.822,1.822,code,oxide,1,{ink:ivory})
  box(0,-1.486,.037,1.24,2.165,.117,olive,T.hatch)
  box(-.465,-1.591,.961,.179,.056,.08,zinc,T.metal,n)
  box(0,-1.606,2.217,1.409,.094,.411,steel)
  box(0,-1.63,2.167,.58,.063,.179,0xf5d695,T.light)
  for(const side of pair){
    box(side*.612,-1.56,.035,.086,2.201,.109,steel,T.metal,n)
    box(side*1.461,-.97,.63,.102,6.55,.095,zinc,T.metal,n)
    n.panel(q(side*1.053,1.455),u,y+4.154,.55,1.16,steel,T.grime)
    n.panel(q(side*1.075,1.455),u,y+5.892,.7,1.28,steel,T.grime)
    for(const [x,z] of [[.8,-2.017],[1.088,-1.741]])
      m.beam(P(side*x,z,7.18),P(side*x,z,2.63),.034,steel,T.metal,4)
  }
  // External insulated conduit. The outriggers are deliberately open
  // underneath the deck, leaving a sheltered strip at pavement level.
  for(let j=0;j<=5;j++){
    const h=2.67+j*.86
    for(const side of pair)n.beam(P(side*.8,-2.017,h),P(side*.8,-1.45,h),.042,zinc,T.metal,4)
  }
  for(const s of pair)for(const t of pair){
    const a=P(s*2.18,t*2.18,8.47),b=P(s*1.933,t*1.933,8.78)
    m.beam(a,b,.044,steel,T.metal,4)
    box(s*2.178,t*2.178,8.415,.179,.121,.179,s===t?oxide:ivory,T.enamel,n)
  }
  box(0,-1.474,5.96,1.407,.774,.081,steel,T.louver)
  const v=normal(u)
  for(const s of pair){
    n.panel(q(s*1.46,0),v,y+5.862,1.46,.748,olive,T.louver)
    box(s*1.496,0,2.14,.099,.979,.526,coal,T.metal,n)
    box(s*1.566,0,2.243,.05,.777,.432,glass,T.glass,n)
    // Angled light hoods under the inspection ledge.
    const x=s*1.28
    box(x,1.916,6.911,.69,.212,.439,coal)
    m.quad(P(x-.289,1.834,6.848),P(x+.289,1.834,6.848),
      P(x+.289,2.126,6.912),P(x-.289,2.126,6.912),cold,T.light)
    m.pole(q(-1.28,s*1.36),y+10.93,s>0?1.24:1.758,.053,steel,T.metal,5,.029)
  }
  m.pole(q(-1.28,-1.36),y+12.69,.205,.109,0xe33722,T.red,6)
  box(.93,-.869,10.931,1.124,.479,.876,zinc,T.louver)
  tile.lights.push({kind:'lamp',p:q(0,1.944),y:y+6.827,ink:cold})
}
