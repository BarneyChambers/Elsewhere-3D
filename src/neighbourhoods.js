import {T} from './mesh.js'
import {area,clamp,hash,noise,scale,random} from './geo.js'

// Housing quality changes over a few streets. Rotate the field once for a
// settlement so its shape is independent of sector boundaries and language.
// A whole block shares a small bias. A larger parcel can afford more work,
// but its size alone never turns an entire street into a wealthy district.
export function neighbourhood(seed,f,p,city){
  const key=city?.key??seed
  const [x,z]=city?.center?[p[0]-city.center[0],p[1]-city.center[1]]:p
  const reach=clamp((city?.radius||740)*.128,112,231)
  const angle=key%6283*.001,c=Math.cos(angle),s=Math.sin(angle)
  const u=(x*c+z*s)/reach,v=(z*c-x*s)/reach
  const land=.66*noise(key^0x6a6129,u,v)+.24*noise(key^0x4f913b,2.14*u,2.14*v)
  const block=hash(f.id.split('/lot')[0],key)
  const street=hash(f.tags['addr:street']||block,key)
  const lot=clamp((Math.abs(area(f.p))-111)/125,-.65,1)
  const score=land+clamp(u*.052,-.139,.139)+(block%127-63)*.00084+(street%111-55)*.0007+lot*.101
  return score<-.156?-1:score>.137?1:0
}

// Keep the local construction, eaves and colour family intact. The same
// plaster can be freshly limewashed or darkened by rain and patch repairs.
export function upkeep(tier,style,decor,join){
  if(!tier)return
  const premium=tier>0
  style.c=scale(style.c,premium?1.092:.804)
  style.trim=scale(style.trim,premium?1.11:.743)
  decor.paint=style.trim
  decor.stain=scale(decor.stain,premium?1.12:.77)
  decor.box=premium||decor.box
  if(join)Object.assign(join,{trim:style.trim,stain:decor.stain})
}

export function houseDetails(tile,f,room,q,u,y,mid,len,style){
  const tier=room.tier
  if(!tier||len<4)return
  const n=tile.near,r=random(hash(f.id+'/repairs',tile.seed))
  const local=style.medina||style.chinese
  if(tier>0){
    // Sawn stone plinth with a separate drip edge. Stop at the actual
    // reveals, including the second opening of a built-in garage.
    const stone=scale(style.trim,local?1.55:.785)
    let x=.04
    const band=end=>{
      if(end-x<.129)return
      n.wall(q(x,.058),q(end,.058),y+.023,.448,stone,T.ashlar,(end-x)*.704,.46)
      n.box(q((x+end)*.5,.046),y+.455,end-x,.068,.123,style.trim,T.slab,u,true)
    }
    const bay=room.garage
    if(bay&&bay.offset<0){band(mid+bay.offset-bay.w*.5-.11);x=mid+bay.offset+bay.w*.5+.11}
    band(mid-.894)
    x=mid+.894
    if(bay&&bay.offset>0){band(mid+bay.offset-bay.w*.5-.11);x=mid+bay.offset+bay.w*.5+.11}
    band(len-.04)
    if(local||mid<1.23||mid>len-1.23)return
    // Two recessed panels in a dressier front-door surround.
    for(const s of [-1,1]){
      const cx=mid+s*.812
      n.box(q(cx,.133),y+.021,.198,2.393,.172,stone,T.slab,u)
      n.box(q(cx,.222),y+.21,.103,1.988,.023,style.trim,T.wood,u)
      for(const h of [.047,2.273])n.box(q(cx,.146),y+h,.261,.133,.224,style.trim,T.slab,u)
    }
    return
  }
  // Batch small signs of use onto the *solid* door pier and skirting.
  // No patches or service boxes hanging in the air on broken glass.
  const side=room.garage?.offset<0?1:-1
  const edge=side<0?mid:len-mid
  if(edge<1.274)return
  const x=mid+side*1.009
  const tin=r.pick([0x7e7562,0x858275,0x666561])
  if(!local){
    n.box(q(x,.099),y+.703,.234,.361,.172,tin,T.metal,u)
    n.box(q(x,.189),y+.894,.165,.081,.024,0x474445,T.solid,u)
    n.pole(q(x,.139),y+.034,.683,.02,0x4b4843,T.metal,4)
  }
  const span=Math.min(edge-1.213,3.81)
  if(span<.55)return
  const width=r(.56,1)*span
  n.panel(q(mid+side*(1.162+width*.5),.045),u,y+.079,width,.496,0x474438,T.grime)
  if(r()<.7)n.panel(q(mid+side*(1.188+width*.427),.048),u,y+.092,width*.59,.241,0x99917e,T.concrete)
}
