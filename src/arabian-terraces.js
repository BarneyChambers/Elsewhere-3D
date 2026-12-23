import {at,normal,scale,TAU} from './geo.js'
import {T} from './surfaces.js'

const weaves=[0xa45037,0x2d766d,0xc79a50,0x41687c]
const reeds=[0xb3814d,0xb99b66,0xc79e66,0xa7895d]
const leaves=[0x476139,0x687147,0x566536,0x73874a]
const service=[0x41756e,0x586b79,0x9b6745,0x356277]

const planted=a=>a?.quarter?.region==='ar'&&['courts','hillside','coastal'].includes(a.quarter.district)

// Flowers face the road above the planter. The two taller pots stay on
// the return, leaving the open end of the pergola free.
export function terraceGarden(tile,a,d,{q,u,w},y){
  if(!planted(a))return false
  const m=tile.base,n=tile.near,count=Math.max(2,Math.floor(w/.416))
  const tint=[0xc13a66,0xd28038,0xe5ddbf,0xc95944][(a.block>>>8)%4]
  const tall=a.city.hot||a.quarter.district==='coastal'
  const stem=(x,z,h,i,r)=>{
    const p=q(x,z),green=leaves[(i+d.year)%4],base=y+(r?.382:.426)
    const w=r?.341:.367
    m.panel(p,u,base,w,h,green,T.weeds)
    m.panel(p,normal(u),base,w,h*.906,scale(green,.877),T.weeds)
    if(i%2&&!r)return
    const top=base+h*.857
    n.panel(p,u,base,.011,top-base,green,T.wood)
    const crown=(l,d,k)=>at(q(x+l,z+d),top+k)
    n.quad(crown(-.083,0,.022),crown(.008,.065,.076),crown(.082,0,.035),crown(-.003,-.065,-.01),tint,T.leaf)
    n.quad(crown(-.062,-.049,.041),crown(.046,-.037,.058),crown(.016,.018,-.024),crown(-.065,.029,-.014),
      scale(tint,.807),T.leaf)
  }
  n.panel(q(w/2,.415),u,y+.274,w-.331,.118,a.trim,T.azulejo,Math.ceil(w/.186),1)
  for(let i=0;i<count;i++){
    const x=.303+(w-.606)*i/(count-1)
    stem(x,.236,.335+.073*((i+d.year)%4),i,false)
  }
  for(const [i,z] of [[0,.776],[1,1.22]])stem(.226,z,(tall?.673:.577)+i*.169,i,true)
  return true
}

// The household already has a garden and a measured pergola footprint.
// Tensioned cloth hangs below the side poles, a split cane roof bears on
// a central ridge, and a vine trellis drains to one side in cooler valleys.
function shade(a,d,{q,u,w},y,tile,far){
  const {city,quarter,seed,block}=a
  const hill=quarter.district==='hillside'||city.mountain
  const dry=city.arid||city.hot||city.port
  const vine=city.frozen||!hill&&!dry
  const woven=hill&&!vine
  const choice=((block>>>6)+(seed>>>9)%2)%4
  const cloth=vine?leaves[choice]:woven?reeds[choice]:weaves[choice]
  const wood=scale(a.ink,d.renovated?1.173:.89)
  const band=vine?wood:woven?scale(a.c,1.047):scale(cloth,.71)
  const high=y+2.386
  const left=woven?high-.303:high
  const right=vine?high-.234:left
  const mid=vine?(left+right)/2:woven?high:high-.157-.032*a.variant
  const fall=vine?.135:woven?.174:.218
  const m=tile?.base,n=tile?.near
  const p=(x,z,h)=>at(q(x,z),h)
  const fabric=vine?T.ivy:woven?T.screen:T.awning
  let last
  const profile=vine?[[0,left],[w,right]]:[[0,left],[w/2,mid],[w,right]]
  for(const [x,t] of profile){
    if(far){
      const {point,quad}=far
      const edge=[point(q(x,.005),t,cloth),point(q(x,1.555),t,cloth),
        point(q(x,.005),t-fall,band),point(q(x,1.555),t-fall,band)]
      if(last){
        quad(last[0],last[1],edge[1],edge[0])
        quad(last[2],last[0],edge[0],edge[2])
        quad(edge[3],edge[1],last[1],last[3])
      }
      last=edge
    }else if(last){
      const [l,h]=last
      m.quad(p(l,.005,h),p(l,1.555,h),p(x,1.555,t),p(x,.005,t),cloth,fabric,w*.87,1.96)
      for(const z of [.005,1.555]){
        m.quad(p(l,z,h-fall),p(l,z,h),p(x,z,t),p(x,z,t-fall),band,
          woven?T.woodwork:vine?T.wood:T.cloth,w*.541,1)
        if(!vine){
          const side=z>1?1:-1
          const hem=(v,y,k)=>p(v,z+side*.004,y-fall+k)
          n.quad(hem(l,h,.025),hem(l,h,.07),hem(x,t,.07),hem(x,t,.025),
            woven?wood:a.trim,T.fret,Math.ceil(w*2.6),1)
        }
      }
    }
    if(!far)last=[x,t]
  }
  // A pair of posts on each side ties into the continuous bearer.
  // Keep even the rear post clear of the existing terracotta pots.
  for(const [x,h] of [[.061,left],[w-.061,right]]){
    for(const z of [.06,1.5]){
      if(far){
        const {point,quad}=far
        const s=x<w/2?.055:-.055,l=q(x-.055,z-s),r=q(x+.055,z+s)
        quad(point(l,y,wood),point(r,y,wood),point(r,h-.04,wood),point(l,h-.04,wood))
      }else{
        m.box(q(x,z),y,.11,h-y-.04,.11,wood,T.wood,u)
        n.panel(q(x,z+(z<.78?-.056:.056)),u,h-.304,.11,.096,woven?a.trim:scale(wood,1.435),T.woodwork)
        if(vine||woven){
          const end=x<w/2?w*.205:w*.795
          n.beam(p(x,z,h-.469),p(end,z,h-.112+(mid-h)*.41),.038,wood,T.wood,4)
        }
      }
    }
    if(!far)m.box(q(x,.78),h-.137,.118,.137,1.55,wood,T.wood,u,true)
  }
  if(far)return
  if(vine||woven){
    // Longitudinal laths are visible through the gaps in the canopy.
    for(let i=1;i<6;i++){
      const x=w*i/6,h=i<=3?left+(mid-left)*i/3:right+(mid-right)*(6-i)/3
      n.beam(p(x,.026,h-.045),p(x,1.534,h-.045),.036,wood,T.wood,4)
    }
    if(vine)for(let i=0;i<3;i++){
      const x=w*(.16+.242*i),h=left-.234*x/w
      n.quad(p(x,0,h-.124),p(x+w*.237,0,h-.188),p(x+w*.226,.049,h-.386),p(x,.033,h-.572),
        leaves[(choice+i)%4],T.ivy)
    }
  }else{
    // A roll-down reed blind shields the garden from the afternoon sun.
    const x=seed%2?.061:w-.061
    const low=high-.877-.108*a.variant
    m.quad(p(x,.115,low),p(x,1.445,low),p(x,1.445,high-.137),p(x,.115,high-.137),
      reeds[choice],T.screen,7,4)
    n.beam(p(x,.078,low),p(x,1.482,low),.039,wood,T.wood,6)
  }
}

// Keep the mapped tank's height and slab. Sun-exposed tanks have a pale
// jacket, while cool districts use painted metal with a rolled shoulder.
function tank(a,d,{q,u,w},y,tile,far){
  const p=q(w/2,.77),r=Math.min(w*.43,.546),height=1.056+.07*(d.year%4)
  const neck=y+.127+height,top=neck+.277
  const paint=service[(a.block>>>7)%4],dark=scale(paint,.62)
  const pale=a.city.arid||a.city.hot
  const c=pale?d.renovated?0xe3ddc9:0xc8baa3:paint
  if(far){
    const {point,quad}=far
    // Sample alternate vertices of the same twelve-sided metal body.
    const ring=[]
    for(let k=0;k<6;k++){
      const t=TAU*k/6,x=Math.sin(t),z=Math.cos(t)
      const at=r=>[p[0]+x*r,p[1]+z*r]
      ring.push([point(at(r),y,c),point(at(r),neck,c),point(at(.224),top,dark)])
    }
    for(let k=0;k<6;k++){
      const l=ring[k],r=ring[(k+1)%6]
      quad(l[0],r[0],r[1],l[1])
      quad(l[1],r[1],r[2],l[2])
    }
    quad(ring[0][2],ring[1][2],ring[2][2],ring[3][2])
    quad(ring[3][2],ring[4][2],ring[5][2],ring[0][2])
    return
  }
  const m=tile.base,n=tile.near
  m.pole(p,y,.127,r,0xb6aa91,T.slab,12)
  m.pole(p,y+.127,height,r,c,pale?T.enamel:T.metal,12)
  m.pole(p,neck,.185,r,pale?paint:scale(c,1.198),T.metal,12,.224)
  m.pole(p,neck+.185,.092,.224,dark,T.metal,12)
  for(const t of [.092,.785,.915])n.pole(p,y+.127+t*height,.043,r+.013,dark,T.metal,12,undefined,false)
  const pipe=q(w/2,.77+r+.078)
  n.pole(pipe,y,.414,.038,0xa69571,T.brass,6)
  n.beam(at(pipe,y+.394),at(p,y+.394),.038,0xa69571,T.brass,6)
}

export function terraceFitting(a,d,deck,y,water,tile,far){
  if(!planted(a))return false
  if(water)tank(a,d,deck,y,tile,far)
  else shade(a,d,deck,y,tile,far)
  return true
}
