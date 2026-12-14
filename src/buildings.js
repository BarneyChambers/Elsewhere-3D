import {T,plus} from './mesh.js'
import {add,dist,scale,at,unit,normal,sub,dot,area,centroid,rect,contains,inShape,clamp,segDist2,nearest,random,hash,middle,roofHeight,basis,dir,TAU} from './geo.js'

const trim=[0xd7c7a8,0x86928a,0xc3bbb0,0x686e68,0x8c8074,0xddd9c3]
const shopColors=[0x68382d,0x364d46,0x3c515a,0x49382c,0x50503a,0x783731,0x293b3e]
const wallTypes={
  brick:[T.brick,[0xae766a,0x9c5743,0xc28965,0x906455,0xb4a58b,0x825850]],
  stone:[T.brick,[0xa59d8d,0x847f75,0xb4aa98]],
  wood:[T.wood,[0x6f7d72,0x827365,0x92716a,0x587178,0xb3ad98]],
  concrete:[T.slab,[0x858883,0x9b9c91,0x9a8d76,0xb9ae99,0x807b73]],
  plaster:[T.plaster,[0xaca496,0xcaab85,0xbb977e,0xb2b2a7,0xb2ad90,0xaaa596,0x9c7662]],
  metal:[T.rust,[0x636968,0x8a8a83,0x586067]]
}
function profile(t,r){
  const noble=t.historic||t.tourism==='museum'||t.building==='theatre'||t.office==='government'
  const industrial=['barn','industrial','hangar','warehouse','shed'].includes(t.building)
  const modern=t.aeroway==='terminal'||t.building==='hospital'
  const material=t['building:material']||(noble?'stone':industrial?'metal':modern?'concrete':r.pick(['brick','brick','brick','concrete','plaster']))
  const [tex,palette]=wallTypes[material]||wallTypes.brick
  return {tex,c:r.pick(palette),trim:r.pick(trim),noble,industrial,modern}
}
function cornice(mesh,p,u,y,w,h,d,c,tex=T.solid){
  mesh.box(p,y,w,h,d,c,tex,u,true)
}
function entry(tile,f){
  const ps=f.p
  const door=tile.ids.get(f.id+'/door')||tile.entrances.find(g=>g.id.startsWith(f.id+'/'))
  let wall=0,d=Infinity
  if(door)for(let k=0;k<ps.length;k++){
    const a=ps[k],b=ps[(k+1)%ps.length],dd=segDist2(door.p[0],a,b)
    if(dd<d&&dist(a,b)>2.4){d=dd;wall=k}
  }
  if(dist(ps[wall],ps[(wall+1)%ps.length])<2.5&&!door)
    for(let k=1;k<ps.length;k++)if(dist(ps[k],ps[(k+1)%ps.length])>dist(ps[wall],ps[(wall+1)%ps.length]))wall=k
  const a=ps[wall],b=ps[(wall+1)%ps.length],u=unit(sub(b,a)),w=dist(a,b)
  const offset=door&&w>2.5?clamp(dot(sub(door.p[0],a),u),1.18,w-1.18):w/2
  const out=normal(u).map(v=>area(ps)>0?-v:v)
  const p=add(a,u,offset)
  return {p,u,out,w,wall,door}
}
export function lootType(t){
  const tag=t.shop||t.amenity||t.building||t.aeroway
  if(['dentist','doctors','hospital','pharmacy','optician'].includes(tag))return 'medical'
  if(['cafe','pub','bar','bakery','restaurant','supermarket','convenience','butcher','fast_food','greengrocer','deli','ice_cream'].includes(tag))return 'food'
  if(['industrial','barn','farm','warehouse','hangar','shed','bicycle','weapons'].includes(tag))return 'tools'
  if(['electronics','bank','post_office','commercial','terminal','transportation'].includes(tag))return 'parts'
  if(['clothes','shoes','laundry','beauty','hairdresser'].includes(tag))return 'clothes'
  if(['books','school','museum','theatre'].includes(tag))return 'library'
  if(['florist','gift','jewelry'].includes(tag))return 'garden'
  return 'home'
}
function roof(tile,f,y,center,u,w,r,style){
  const m=tile.base, t=f.tags,ps=f.p,shape=t['roof:shape']||'flat',kind=t['roof:material']
  const c=kind==='roof_tiles'?r.pick([0x914f37,0x80442d,0x874737]):r.pick([0x484e53,0x4c5152,0x363f45,0x514a45])
  const tex=kind==='metal'?T.rust:T.roof
  if(shape==='flat'||f.holes?.length||style.industrial||!contains(center,ps)){
    m.poly(ps,y,c,T.concrete,f.holes)
    if(w>6&&r()<.65&&contains(center,ps)){
      m.box(center,y,2.2,.8,1.65,0x757973,T.rust,u)
      m.box(center,y+.71,2.35,.16,1.7,0x494c48,T.metal,u)
    }
  }else{
    const rise=clamp(w*.25,1.12,3.25)
    if(ps.length===4&&['gabled','half-hipped','hipped'].includes(shape)){
      const a=ps[0],b=ps[1],c0=ps[2],d=ps[3],v=unit(sub(b,a)),inset=shape==='gabled'?0:shape==='hipped'?w*.25:w*.12
      const l=at(add(middle(a,d),v,inset),y+rise),h=at(add(middle(b,c0),v,-inset),y+rise)
      m.quad(at(a,y),at(b,y),h,l,c,tex,w/3,dist(a,d)/5)
      m.quad(at(c0,y),at(d,y),l,h,c,tex,w/3,dist(a,d)/5)
      m.tri(at(d,y),at(a,y),l,inset?c:style.c,inset?tex:style.tex,dist(a,d)/3,1)
      m.tri(at(b,y),at(c0,y),h,inset?c:style.c,inset?tex:style.tex,dist(b,c0)/3,1)
      m.beam(l,h,.1,c,tex,5)
    }else{
      for(let i=0;i<ps.length;i++){
        const a=ps[i],b=ps[(i+1)%ps.length]
        m.tri(at(a,y),at(b,y),at(center,y+rise),c,tex,dist(a,b)/3,dist(a,center)/3)
      }
    }
    if(w>6&&r()<.74){
      const p=add(center,u,w*.24)
      m.box(p,y-.2,.84,rise+.94,.68,0x845245,T.brick,u)
      m.box(p,y+rise+.62,.98,.19,.82,0x999586,T.concrete,u)
      for(let i=-1;i<=1;i+=2)m.pole(add(p,u,i*.19),y+rise+.79,.36,.14,0x835041,T.brick,7)
    }
  }
  if(['church','temple','mosque'].includes(t.building)){
    const rad=clamp(w*.17,1.8,4)
    m.box(center,y-.2,rad*1.9,6,rad*1.9,0x99877b,T.brick,u)
    m.pole(center,y+5.8,6,rad*1.6,0x41494b,T.roof,t.building==='church'?4:14,.06)
    m.pole(center,y+11,.2+2,.07,0x322f2a,T.metal)
    if(t.building==='church')m.box(center,y+12.4,1,.12,.11,0x322f2a,T.metal,u)
  }
  if(style.noble){
    m.pole(center,y,3,4.1,0x727f75,T.metal,18,3.7)
    for(let j=0;j<6;j++)m.pole(center,y+3+j*.65,.68,3.7*Math.sqrt(1-(j/6)**2),0x55716a,T.metal,16,3.7*Math.sqrt(1-((j+1)/6)**2))
    m.pole(center,y+6.5,3,.075,0xcdac68,T.metal,5)
  }
}
function furnish(tile,f,e,y,r,kind,name,store){
  const m=tile.near,q=basis(e.p,e.u),sign=dot(normal(e.u),e.out)>0?-1:1
  const pt=(x,z)=>q(x,z*sign)
  const room=p=>inShape(p,f)
  const fits=(p,w,d)=>rect(p,e.u,w,d).every(room)
  const u=e.u
  const furnishBox=(p,w,d,h)=>tile.obstacle(p,u,w,d,y,h)
  // Keep a clear path behind the door. Loot is always inside the footprint.
  let shelf=pt(-Math.min(1.95,e.w*.3),2.85)
  if(!fits(shelf,1.55,.52))shelf=pt(Math.min(1.7,e.w*.25),1.86)
  if(!fits(shelf,1.55,.52))shelf=pt(0,3.2)
  if(fits(shelf,1.55,.52)){
    const shelves=store?4:2
    for(let i=0;i<shelves;i++){
      m.box(shelf,y+.12+i*.45,1.45,.066,.49,0x72553b,T.wood,u)
      for(let k=0;k<(store?6:3);k++)if(r()<.65){
        const p=add(shelf,u,r(-.61,.61))
        m.box(p,y+.19+i*.45,r(.1,.27),r(.12,.29),.21,r.pick([0xb7885a,0xb8b197,0x694533,0x833b26,0x7b8b83]),T.solid,u)
      }
    }
    for(const s of [-1,1])m.box(add(shelf,u,s*.72),y,.07,shelves*.45,.52,0x594839,T.wood,u)
    furnishBox(shelf,1.5,.52,shelves*.45)
    tile.loot(f.id+'/shelf',shelf,y+.45*shelves,kind,name,f.id)
  }else tile.loot(f.id+'/shelf',pt(0,.85),y+.7,kind,name,f.id)
  const desk=pt(Math.min(1.9,e.w*.32),5)
  if(fits(desk,2.4,1.12)){
    if(store||r()<.4){
      m.box(desk,y,2.1,.88,.78,0x655647,T.wood,u)
      m.box(desk,y+.88,2.25,.09,.92,0xaba495,T.slab,u)
      m.box(add(desk,u,.6),y+.97,.41,.27,.32,0x302f2c,T.solid,u)
    }else{
      m.box(desk,y,2.24,.39,.98,0x5e483a,T.wood,u)
      m.box(desk,y+.39,2.2,.16,.98,0xbab5a7,T.cloth,u)
      m.box(add(desk,u,-.79),y+.55,.41,.13,.74,0xc5c0ae,T.cloth,u)
      m.box(add(desk,u,.41),y+.55,1.36,.08,1.03,0x736b4d,T.plaid,u)
      tile.fixtures.push({id:f.id+'/bed',p:desk,y:y+.58,type:'bed',name:'Rest in bed'})
    }
    furnishBox(desk,2.2,.98,.93)
  }
  const p=pt(0,4)
  if(room(p)){
    m.box(p,y+2.74,.45,.08,.45,0xada280,T.solid,u)
    m.box(p,y+2.69,.32,.06,.32,0xf7ce8b,T.light,u,true)
    m.flat(p,u,y+.016,1.5,2,0x5d4236,T.plaid,2,2)
  }
}
export function building(tile,f){
  const ps=f.p,t=f.tags
  if(ps.length<3)return
  const center=centroid(ps)
  if(!tile.owns(center))return
  const r=random(hash(f.id,tile.seed)),style=profile(t,r),e=entry(tile,f)
  const business=tile.ids.get(f.id+'/business')||tile.pois.find(g=>g.id.startsWith(f.id+'/')||inShape(g.p[0],f))
  const name=business?.tags.name||t.name||[t['addr:housenumber'],t['addr:street']].filter(Boolean).join(' ')||t.building.replaceAll('_',' ')
  const store=!!business||['retail','commercial'].includes(t.building)
  const kind=lootType({...t,...business?.tags})
  const accessible=e.w>2.48&&Math.abs(area(ps))>8
  const y=tile.relief.floor(f)+.085,height=Math.max(3.12,roofHeight(t)),levels=clamp(+t['building:levels']||Math.floor(height/3.1),1,34)
  const top=y+height,dy=height/levels
  const m=tile.base,n=tile.near
  const c=style.c,trimColor=style.trim,storeColor=r.pick(shopColors)
  const frame=style.noble?0xd0c1a7:trimColor
  const dw=store?1.83:1.42
  tile.rooms.push({id:f.id,p:ps,box:f.box,holes:f.holes,y,top,name,type:kind,door:e.p})
  if(accessible){
    const a=add(e.p,e.u,-dw/2),b=add(e.p,e.u,dw/2)
    tile.doors.push({id:f.id,p:e.p,u:e.u,out:e.out,a,b,y,w:dw,name,kind,store,tags:business?.tags||t})
    tile.solid(a,b,y,2.37,f.id)
    tile.solid(a,b,y+2.37,height-2.37)
    // The ground floor is a continuous walkable room, with a ceiling under upper storeys.
    m.poly(ps,y,store?0x968d7d:0x8c7259,store?T.paving:T.wood,f.holes)
    m.poly(ps,y+2.92,0x79766b,T.plaster,f.holes)
    furnish(tile,f,e,y,r,kind,name,store)
  }
  const low=Math.min(y-.47,...ps.map(q=>tile.h(q)-.3))
  for(const ring of [ps,...(f.holes||[])]){
    const flip=(area(ring)>0?-1:1)*(ring===ps?1:-1)
    for(let i=0;i<ring.length;i++){
      const a=ring[i],b=ring[(i+1)%ring.length],len=dist(a,b)
      if(len<.02)continue
      const u=unit(sub(b,a)),out=normal(u).map(j=>j*flip),p=middle(a,b)
      const q=(x,d=0)=>add(add(a,u,x),out,d)
      const front=ring===ps&&i===e.wall&&accessible
      const mid=front?dist(a,e.p):0
      const face=(l,h)=>{
        if(h-l<.01)return
        m.wall(q(l),q(h),low,top-low,c,style.tex,(h-l)/2.55,(top-low)/2.55,l/2.55)
        m.wall(q(l,.024),q(h,.024),low,y-low+.39,0x68645c,T.concrete)
        tile.solid(q(l),q(h),low,top-low)
        if(h-l>2&&r()<.63){
          const w=Math.min(h-l, r(1.3,4.2))
          n.panel(q((l+h)*.5,.038),u,y-.1,w,r(1,2.9),0x756854,T.grime)
        }
      }
      if(front){
        face(0,mid-dw/2);face(mid+dw/2,len)
        m.wall(q(mid-dw/2),q(mid+dw/2),y+2.37,height-2.37,c,style.tex,dw/2.55,(height-2.37)/2.55,0,.01)
        m.wall(q(mid-dw/2),q(mid+dw/2),low,y-low,0x746d62,T.concrete)
        for(const s of [-1,1])m.box(q(mid+s*(dw/2+.073),.06),y,.16,2.52,.29,frame,T.concrete,u)
        cornice(m,q(mid,.06),u,y+2.37,dw+.39,.18,.36,frame,T.concrete)
        n.box(q(mid,.24),y-.13,dw+.32,.14,.54,0x948b7e,T.slab,u)
        if(store){
          const w=Math.min(len-.16,10)
          cornice(m,q(len*.5,.13),u,y+2.46,w,.75,.29,storeColor)
          tile.label(q(len*.5,.29),u,y+2.51,w-.12,.64,business?.tags.name||t.name||t['addr:street']||'MARKET',storeColor,flip)
          if(r()<.56){
            const width=Math.max(2,Math.floor(w/.43))
            for(let j=0;j<width;j++){
              const x=len*.5-w/2+w*j/width,dx=w/width
              const col=j%2===0?storeColor:0xc8b99e
              n.quad(at(q(x,.2),y+2.45),at(q(x+dx,.2),y+2.45),at(q(x+dx,1.06),y+2.15),at(q(x,1.06),y+2.15),col,T.cloth)
              n.wall(q(x,1.06),q(x+dx,1.06),y+2.02,.14,col,T.cloth)
            }
          }
        }else{
          cornice(n,q(mid,.34),u,y+2.51,dw+.62,.14,.82,0x4c5754,T.rust)
          if(t['addr:housenumber'])tile.label(q(mid+dw*.5+.42,.06),u,y+1.59,.44,.25,t['addr:housenumber'],0x293638,flip)
        }
        if(r()<.55)n.panel(q(mid-dw*.5-.53,.069),u,y+1.1,.53,.77,0xffffff,T.paper)
      }else face(0,len)
      if(len<1.5)continue
      cornice(m,add(p,out,.022),u,top-.21,len+.03,.23,.32,0x64605a,T.concrete)
      if(levels>1)n.wall(q(0,.047),q(len,.047),y+dy-.085,.14,frame,T.concrete)
      const cols=clamp(Math.floor(len/(style.industrial?4.5:2.7)),1,28)
      for(let level=0;level<levels;level++){
        if(level>0&&style.industrial)break
        const retail=front&&store&&level===0
        for(let k=0;k<cols;k++){
          const dx=len/cols
          const x=(k+.5)*dx
          const w=Math.min(dx-.5,retail?3.5:style.modern?2.5:style.industrial?2.3:r(1.22,1.68))
          const h=retail?1.83:style.industrial?.94:Math.min(dy-.87,1.7)
          const base=y+level*dy+(retail?.45:.81)
          if(front&&level===0&&Math.abs(x-mid)<w*.5+dw*.5+.24)continue
          if(w<.66||base+h>top-.1)continue
          const glassColor=r.pick([0xbdbebb,0x989b99,0xe2e1db,0xcbc3ba,0xa4b0af,0x909392])
          m.panel(q(x,.056),u,base,w,h,glassColor,retail?T.store:T.pane)
          if(level<3){
            n.box(q(x,.086),base-.099,w+.19,.105,.24,frame,T.slab,u,true)
            if(level===0||style.noble)n.box(q(x,.063),base+h,w+.15,.13,.17,frame,T.slab,u,true)
            if(level===0&&r()<(retail?.31:.19)){
              for(let j=0;j<r.int(2,5);j++){
                const yy=base+.26+j*.33,tilt=r(-.26,.26)
                n.quad(at(q(x-w*.58,.11),yy),at(q(x+w*.58,.11),yy+tilt),at(q(x+w*.58,.11),yy+tilt+.19),at(q(x-w*.58,.11),yy+.19),r.pick([0x8d7050,0x71593d,0x95755d]),T.wood,1,.13)
              }
            }
            if(level>0&&t.building==='apartments'&&r()<.27){
              n.box(q(x,.48),base-.64,w+.65,.15,1,0x86837b,T.concrete,u,true)
              n.beam(at(q(x-w*.64,.95),base+.32),at(q(x+w*.64,.95),base+.32),.037,0x383c3d)
              for(let j=0;j<8;j++)n.pole(q(x+w*.64*(j/3.5-1),.95),base-.55,.88,.02,0x454541,T.metal,4)
            }
          }
        }
      }
      if(len>3.4&&r()<.73)n.pole(q(.24,.119),y-.3,height+.23,.066,0x434440,T.metal,6)
      if(len>3&&r()<.57){
        const x=r(.15,len-.15)
        for(let k=0;k<4;k++){
          const size=r(1.2,3.7),d=r(.15,Math.min(height,6))
          n.panel(q(x+r(-.55,.55),.15+k*.01),u,top-d,size,d+.47,r.pick([0x7d8a46,0x424c2a,0x8e532c,0x4a562d]),T.ivy)
        }
      }
      if(style.noble&&len>8)for(let j=1;j<len;j+=3.6){
        const p=q(j,.5)
        m.pole(p,y,Math.min(8,height),.37,0xcabb96,T.slab,10,.29)
        for(const a of [y,y+Math.min(8,height)-.43])m.box(p,a,.99,.43,.99,0xcabb96,T.slab,u)
      }
    }
  }
  roof(tile,f,top,center,e.u,e.w,r,style)
}

