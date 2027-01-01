import {soilSurvey} from './sediment.js'
import {distantTurf} from './shire-landscape.js'
import {planting,leaves,shireTreeMode} from './planting.js'
import {plantedTree} from './chinese-trees.js'
import {roadEdge} from './road-edge.js'
import {streetDistrict} from './regions.js'
import {vegetation,plantingSpace} from './flora.js'
import {paintAirfield} from './airfield-paint.js'
import {paintHolding} from './outskirts/paint.js'
import {canyonIn} from '../Elsewhere/src/canyons.js'
import {sampleWaterscape} from '../Elsewhere/src/waterscapes.js'
import {dryWash} from './shore.js'
import {groundCover,softGround} from './ground-cover.js'
import {groundType,layer,mats,path,brookPath,roadInk} from './ground.js'
import {SIZE,HALF,tile,tileKey,centerBox,pad,hits,inside,hash,gridHash,scale,dist2,width,lane,linedRoute,noise} from './geo.js'

// A small colour map draped over the distant relief. Road widths, parcels,
// shorelines, bridges and flight paths all use the same unscaled metre space.
export const halfSpan=1536
const tones=['#917958','#818149','#877547','#aaa391','#46494a','#456b79','#888780','#d1ba93','#dbe3e6',
  '#846749','#a79157','#ac7153','#527046','#948979','#635749','#545860','#826451','#817442','#6b7749',null,
  '#333a43','#706c65','#514e49','#847d6c','#884c38','#656c70','#988b73','#817c70','#a88d63','#724f33','#9e492d','#cdb174']
const district=['#888a53','#737b48','#7e8246','#91894f','#82844a']
const farmland=['#988346','#b2a064','#82853e','#b9934d','#a4975c']
const banks={mud:0x897961,sand:0xdac392,gravel:0xa69a84,wetland:0x708249,grassland:0x919650,
  bare_rock:0x89888b,snow:0xe7eef0,wood:0x526749}
export function waterscapeColour(q){
  if(q.water)return q.water==='sea'?0x407982:0x457684
  if(q.code==='fjord'&&q.cover==='gravel')return 0x706c6a
  return banks[q.cover]??0x898653
}

// Draping a sea polygon over an entire coastline can drown a low spit
// or put field colours on an alpine ridge. Replace only surveyed texels,
// then trace the thin river threads and tidal creeks at full resolution.
function aerialBanks(land,sites,fs,o,c){
  const step=16,n=2*halfSpan/step
  const chart=land.bankSheet??=new OffscreenCanvas(n,n)
  const ctx=chart.getContext('2d'),image=ctx.createImageData(n,n),rgba=image.data
  const x0=o[0]-halfSpan+step/2,z0=o[1]-halfSpan+step/2
  for(const site of sites){
    const [l,t,r,b]=site.box
    for(let j=Math.max(0,Math.ceil((t-z0)/step));j<n&&z0+j*step<=b;j++){
      for(let i=Math.max(0,Math.ceil((l-x0)/step));i<n&&x0+i*step<=r;i++){
        const q=sampleWaterscape(site,x0+i*step,z0+j*step)
        if(!q)continue
        const k=4*(i+j*n),v=waterscapeColour(q)
        rgba[k]=v>>16;rgba[k+1]=(v>>8)&255;rgba[k+2]=v&255;rgba[k+3]=255
      }
    }
  }
  ctx.putImageData(image,0,0)
  c.drawImage(chart,-halfSpan,-halfSpan,2*halfSpan,2*halfSpan)
  for(const f of fs){
    if(!f.waterscape)continue
    if(f.kind==='area'&&f.tags.natural==='water'){
      c.fillStyle='#457684'
      c.fill(path(f,o),'evenodd')
    }
    if(f.kind==='line'&&f.tags.waterway==='tidal_channel'){
      c.lineWidth=width(f.tags);c.strokeStyle='#407982'
      c.stroke(path(f,o))
    }
  }
}
function colour(f){
  const t=f.tags,m=groundType(t)
  if(f.delta)return {marsh:'#6d844f',levee:'#9a9d5c',barrier:'#ddc697',dune:'#c7ae79'}[f.delta.kind]
  if(f.polder?.kind==='crop')return {wheat:'#b99a58',rapeseed:'#c3af44',sugar_beet:'#6e8a48',flax:'#718777',potato:'#8c9041',barley:'#b19c58'}[t.crop]
  if(f.polder?.kind==='isle'||f.polder?.kind==='quay')return '#9d927e'
  if(m===mats.grass)return distantTurf(f)??district[hash(f.id)%district.length]
  if(m===mats.field)return farmland[hash(f.id)%farmland.length]
  if(m===mats.leaves)return '#5e6240'
  return tones[m]
}
export function lineColour(t,surface){
  if(t.tunnel||t.boundary||t.power||t.route==='ferry'||t.railway==='subway'||t.barrier)return
  if(t.waterway)return tones[mats.water]
  if(t.railway)return tones[mats.rail]
  if(t.aeroway)return tones[mats.runway]
  if(t.man_made==='pier')return tones[mats.timber]
  if(!t.highway)return
  return tones[roadInk(t,surface)]
}
export function survey(land,fs,o,res,trees,airports,sites=[]){
  if(typeof OffscreenCanvas==='undefined')return null
  const canvas=land.sheet?.width===res?land.sheet:land.sheet=new OffscreenCanvas(res,res)
  const c=canvas.getContext('2d')
  c.resetTransform();c.clearRect(0,0,res,res)
  const k=res/(2*halfSpan)
  c.setTransform(k,0,0,k,res*.5,res*.5)
  c.lineCap='round';c.lineJoin='round'
  function stroke(p,w,col){c.strokeStyle=col;c.lineWidth=w;c.stroke(p)}
  const ordered=fs.filter(f=>f.kind!=='point').sort((a,b)=>layer(a)-layer(b))
  // A 16 m chart texel feathers the same natural edges on the horizon.
  // Only the underlying land is enlarged. Paths, water and structures keep
  // the full survey resolution, including the approach to the runway.
  const size=2*halfSpan/16
  let soft
  const structures=[]
  const roads=[],bridges=[]
  // A chart texel is wider than a gravel patch. Reserve the same narrow
  // envelope, with the underlying stone tone still below mapped paths.
  const loose=ordered.filter(f=>f.kind==='line'&&lane(f.tags)&&roadEdge(f).gravel)
  let painted=!loose.length
  for(const f of ordered){
    if(!painted&&layer(f)>=6){
      for(const way of loose)stroke(path(way,o),width(way.tags)+2*roadEdge(way).margin,'#817c70')
      painted=true
    }
    const t=f.tags
    if(f.isle&&(f.isle.role==='island'||f.tags.location==='underground'||+t.layer<0))continue
    if(f.port||f.hydro?.kind==='dam'||f.polder&&['waterbus','pipe','boat'].includes(f.polder.kind))continue
    if(f.kind==='area'){
      if(f.fringe?.part==='yard'){paintHolding(c,f.fringe,o,mats,m=>tones[m],true);continue}
      if(t.building){structures.push(path(f,o));continue}
      const fill=colour(f)
      if(fill&&t.aeroway!=='aerodrome'){
        const natural=!f.polder&&!t['elsewhere:village']&&softGround(t)!==undefined
        if(natural&&!soft){
          const layer=land.coverSheet??=new OffscreenCanvas(size,size)
          soft=layer.getContext('2d')
          soft.resetTransform();soft.clearRect(0,0,size,size)
          soft.setTransform(1/16,0,0,1/16,size/2,size/2)
        }
        const target=natural?soft:c
        target.fillStyle=fill;target.fill(path(f,o),'evenodd')
      }
    }else{
      if(t.aeroway)continue
      if(f.fringe?.part==='trail'&&t.highway==='path'){
        stroke(path(f,o),width(t),'#917958')
        continue
      }
      if(f.canyon){
        if(dryWash(f))stroke(path(f,o),width(t),'#c8a77a')
        else if(f.canyon.part==='trail')stroke(path(f,o),1.6,'#e0c296')
        continue
      }
      if(f.shire?.kind==='boundary'){
        const p=path(f,o),live=t.barrier==='hedge'
        stroke(p,f.shire.field?4.3:1.4,'rgba(32,41,22,.34)')
        stroke(p,live?f.shire.field?1.9:.89:.51,live?'#475728':'#938570')
        continue
      }
      const col=lineColour(t,f.roadSurface)
      if(!col)continue
      if(f.cataract){
        c.fillStyle=col
        c.fill(brookPath(f,o))
        continue
      }
      const w=width(t),p=path(f,o)
      if(t.bridge||lane(t))(t.bridge&&!f.atGrade?bridges:roads).push([p,w,col,t,f.roadSurface,roadEdge(f)])
      else stroke(p,w,col)
    }
  }
  if(soft){
    c.save();c.globalCompositeOperation='destination-over'
    c.drawImage(land.coverSheet,-halfSpan,-halfSpan,2*halfSpan,2*halfSpan)
    c.restore()
  }
  if(sites.length)aerialBanks(land,sites,ordered,o,c)
  for(const set of [roads,bridges]){
    for(const [p,w,,,,edge] of set)
      if(!edge.gravel&&edge.margin)stroke(p,w+2*edge.margin,edge.walk?'#9a9688':'#846749')
    for(const [p,w,col,t,surface] of set){
      stroke(p,w,col)
      if(t.railway)stroke(p,w*.5,'#999281')
      if(w>7.2&&linedRoute(t)&&roadInk(t,surface)<24)stroke(p,.38,'#9d9884')
    }
  }
  paintAirfield(c,fs,o,null,airports)
  c.fillStyle='rgba(24,26,23,.30)'
  for(const p of structures){
    stroke(p,4.8,'rgba(26,27,22,.18)')
    c.fill(p,'evenodd')
  }
  c.fillStyle='rgba(27,26,19,.32)'
  for(const [p,h] of trees){
    const x=p[0]-o[0],z=p[1]-o[1],r=h*.26
    c.beginPath();c.ellipse(x,z,r*1.18,r*.95,.43,0,Math.PI*2);c.fill()
  }
  return canvas.transferToImageBitmap()
}

// Distant trees keep the jitter and height of their full-size counterparts.
// Cache the world-space trunk list, never a previous camera's projection.
const species={date:4,palm:5,umbrella:6,cypress:7}
const broad=[0x995b39,0xb27634,0x965330,0xb68846,0x727037,0x927935,0xb48b38]
export function canopy(land,fs,origin,radius=704,stems,ledges){
  const list=[],cache=land.crowns??=new Map(),w=land.w
  const sites=w.waterscapesIn?.(centerBox(origin,radius+208))??[]
  for(let i=tile(origin[0]-radius);i<=tile(origin[0]+radius);i++){
    let column
    for(let j=tile(origin[1]-radius);j<=tile(origin[1]+radius);j++){
      const center=[i*SIZE,j*SIZE],key=tileKey(i,j)
      if(dist2(center,origin)>(radius+93)**2)continue
      let packet=cache.get(key)
      if(!packet){
        const box=centerBox(center,HALF),halo=pad(box,48)
        column??=fs.filter(f=>f.box[0]<=halo[2]&&f.box[2]>=halo[0])
        const sector=column.filter(f=>hits(f.box,halo))
        const env=w.terrainAt(...center),city=streetDistrict(w,sector,center)
        const stations=sector.filter(f=>f.kind==='point'&&(f.tags.railway||f.tags.amenity==='ferry_terminal'))
        const trees=[]
        const tileData={fs:sector,origin:center,env,stations,seed:w.s,box,world:w,canyons:canyonIn(w,halo)}
        if(sites.length)tileData.waterscapes=sites.filter(s=>hits(s.box,halo))
        tileData.formations=w.formationsIn?.(box)
        tileData.cover=groundCover(tileData)
        tileData.habitat=soilSurvey(land,center).habitat
        const emit=(p,h,style,id,ink)=>{
          if(style==='shrub'||style==='cactus'){
            trees.push([p,h,style==='shrub'?8:9,ink,46+Math.floor(19*(id>>>16)/65536)])
            return
          }
          if(!plantingSpace(tileData,p,h))return
          const tree=planting(env,city,p,w.s,style)
          if(tree==='bare'){
            trees.push([p,h,10,0x6a5746,51+Math.floor(38*(id>>>16)/65536)])
            return
          }
          const palette=leaves[tree]||broad
          const local=city?.lang==='zh'&&tree!=='shireWillow'&&plantedTree(tileData,p,tree)
          const color=local?.colour??(tree==='pine'?0x48553b:palette[(id>>>0)%palette.length])
          const variant=local?.variant??species[tree]??(tree==='pine'?2:0)
          // Keep the very same trunks as the playable sector. Stagger
          // their fade by identity and favour tall trees on the skyline.
          const rank=.84*(id>>>16)/65536+.16*Math.min(1,h/14)
          // 414–1080 m. The earliest fade begins at 268 m, outside
          // even the 258 m high-quality ring of fully modelled trees.
          const limit=46+Math.round(74*rank**3)
          const stand=noise(w.s+5240,p[0]/73,p[1]/85)
          trees.push([p,h,variant,scale(color,.81+((id>>>8)%29)*.01+.21*stand),limit])
        }
        for(const f of sector)if(f.kind==='point'&&f.tags.natural==='tree'&&inside(f.p[0],box)){
          const h=hash(f.id,w.s)
          const mode=shireTreeMode(f)??(f.tags.leaf_type==='needleleaved'?'pine':'broad')
          emit(f.p[0],parseFloat(f.tags.height)||6+h%5,mode,h)
        }
        vegetation(tileData,emit)
        if(cache.size>=640)cache.delete(cache.keys().next().value)
        packet={trees,rocks:tileData.ledges}
        cache.set(key,packet)
      }
      // The eye can be 222 m off-centre along both axes. Hold a halo
      // beyond every fade so a change of origin never cuts a visible row.
      if(ledges)for(const group of packet.rocks){
        if(dist2(group.p,origin)<=radius*radius)ledges.push(group)
      }
      for(const crown of packet.trees){
        const reach=Math.min(radius,crown[4]*9+328)
        if(dist2(crown[0],origin)<=reach*reach)(stems&&crown[2]>=9?stems:list).push(crown)
      }
    }
  }
  return list
}
// Slender bare forks and cactus arms need open space between the stems.
// Use tapered three-sided branches instead of an opaque deciduous crown.
// These share the skyline buffer and its full-detail coverage mask.
export function addBrush(stems,origin,vertex,indices,elevation,fades){
  for(const [p,h,form,c,limit] of stems){
    const x=p[0]-origin[0],z=p[1]-origin[1],y=elevation(p)
    const spin=gridHash(297,Math.floor(p[0]*2),Math.floor(p[1]*2))*.000012
    const spiny=form===9,w=spiny?.055+h*.045:.037*h
    function fork(a,b,u,v,r,t){
      let k
      for(let i=0;i<3;i++){
        const theta=spin+2.094395*i
        const a0=vertex(x+r*Math.cos(theta),y+a,z+r*Math.sin(theta),c,4)
        if(!i)k=a0
      }
      fades.push([k,t?6:4,limit])
      if(t){
        for(let i=0;i<3;i++){
          const theta=spin+2.094395*i
          vertex(x+u+t*Math.cos(theta),y+b,z+v+t*Math.sin(theta),c,4)
        }
        indices.push(k,k+3,k+1,k+1,k+3,k+4,k+1,k+4,k+2,k+2,k+4,k+5,k+2,k+5,k,k,k+5,k+3)
      }else{
        vertex(x+u,y+b,z+v,c,4)
        indices.push(k+3,k+1,k,k+3,k+2,k+1,k+3,k,k+2)
      }
    }
    fork(-.26,h,0,0,w,spiny?w*.83:0)
    if(h<1.5)continue
    for(let i=0;i<2;i++){
      const a=spin+2.74*i,reach=spiny?w*3:.34*h
      fork(h*(.31+i*.19),h*(.69+i*.16),Math.cos(a)*reach,Math.sin(a)*reach,w*.73,spiny?w*.53:0)
    }
  }
}
// Each of two atlas layers supplies four silhouettes and their mirrors,
// with four elevation angles per tree.
// Store RGB565 and height in the normal colour bytes. The corner and
// species ride in the existing kind byte, so the survey uses no extra draw.
export function addCrowns(trees,origin,vertex,indices,elevation){
  for(const [p,h,variant,c] of trees){
    const x=p[0]-origin[0],z=p[1]-origin[1],floor=elevation(p)
    const id=gridHash(677,Math.floor(p[0]*8),Math.floor(p[1]*8))
    const shrub=variant===8
    const column=shrub?id&1:variant>=4?variant-4:variant+(id&1)
    const kind=8+4*(column+((id>>>4)&4))+(variant>=4&&!shrub?32:0)
    const tint=(c>>8&0xf800)|(c>>5&0x7e0)|(c>>3&0x1f)
    const encoded=(Math.min(255,Math.max(1,Math.round(h*(shrub?11:8))))<<16)|tint
    const a=vertex(x,floor,z,encoded,kind)
    for(let i=1;i<4;i++)vertex(x,floor,z,encoded,kind+i)
    indices.push(a,a+1,a+2,a,a+2,a+3)
  }
}

