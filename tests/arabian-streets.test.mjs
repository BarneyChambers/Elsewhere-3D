import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {site} from '../Elsewhere/src/network.js'
import {fabricFor} from '../Elsewhere/src/fabric.js'
import {drawTerrace} from '../src/aat-terraces.js'
import {Batch,BatchLayout,STRIDE,T} from '../src/mesh.js'
import {architecture,massing} from '../src/regions.js'
import {courtyardWall} from '../src/arabian-houses.js'
import {screenWall,terraceScreen} from '../src/arabian-roofs.js'
import {marketShade} from '../src/arabian-souk.js'
import {exterior} from '../src/neighbourhood-walls.js'
import {districtOutline} from '../src/neighbourhood-view.js'
import {cityRoof,distantRoof,raisedRoof} from '../src/city-roofs.js'
import {streetFeatures} from '../src/street-lots.js'
import {Land} from '../src/tiles.js'
import {Space} from '../src/space.js'
import {add,centerBox,centroid,dist,inShape,middle} from '../src/geo.js'

function district(k){
  return {seed:k,quarter:{region:'ar',district:k%2?'souk':'courts',form:k%2?'market':k%6?'row':'walkup'},
    city:{hot:k%5!==1,frozen:k%5===1,arid:k%4===3},block:k*431,variant:k%4,c:0xd4b788,ink:0x543726,trim:0xf2d69a,
    pattern:{entrance:k%4,columns:k%6,windows:k%6,balcony:k%8,tier:k%4}}
}

function facade(store,gap,levels=3){
  const len=14,mid=7,dw=store?1.83:1.42,cols=5,dy=3.12
  const windows=[],holes=[{x:mid,w:dw,h:2.37,b:0,door:true}]
  if(!store)holes.push({x:10.27,w:2.91,h:2.46,b:0,door:true})
  for(let level=0;level<levels;level++)for(let k=0;k<cols;k++){
    const x=(k+.5)*len/cols,retail=!level&&store,w=retail?2.3:1.61
    if(!level&&holes.some(h=>Math.abs(x-h.x)<(w+h.w)*.5+.24))continue
    const cut={x,w,h:retail?1.83:1.7,level,k,base:level*dy+(retail?.45:.81),retail}
    if(!level)holes.push({...cut,b:cut.base})
    windows.push(cut)
  }
  return {q:(x,z=0)=>[x,z],u:[1,0],out:[0,1],index:0,front:true,gap,len,cols,levels,dy,y:0,top:dy*levels,
    dw,mid,home:!store,store,door:{},type:'cafe',address:'شارع النهر ١',title:'مقهى النحاس',chain:'Copper Kettle',
    flip:1,holes,windows}
}

function parts(Mesh=Batch){
  return {base:new Mesh(),near:new Mesh(),h:([x])=>x*.01,labels:[],label(...args){this.labels.push(args)}}
}

test('only ordinary court houses and souk frontages receive these window surrounds',()=>{
  for(const a of [district(0),district(1),district(2)]){
    assert.equal(exterior(a),courtyardWall)
    assert.equal(exterior(a,{model:{}}),undefined)
    assert.equal(exterior({...a,glazed:true}),undefined)
    assert.equal(exterior({...a,quarter:{...a.quarter,district:'towers'}}),undefined)
    assert.equal(exterior({...a,quarter:{...a.quarter,region:'fr'}}),undefined)
  }
})

test('bays, arches and awnings clear real openings, including the garage and every broken window',()=>{
  const textures=new Set()
  for(let k=0;k<24;k++)for(const gap of [.11,.61,.842,2.15]){
    const a=district(k),w=facade(k%2===1,gap,k>=12?4:3)
    if(k>=12)a.quarter=k<18?{region:'ar',district:'coastal',form:k%3?'merchant':'walkup'}:
      {region:'ar',district:'hillside',form:'terrace'}
    const f={tags:{building:w.store?'retail':'house'},p:[[0,0],[14,0],[14,-10],[0,-10]]}
    const cuts=w.windows.concat(w.holes.filter(h=>h.door).map(h=>({...h,base:h.b})))
    const tile=parts(),layout=parts(BatchLayout)
    courtyardWall(tile,f,a,w)
    courtyardWall(layout,f,a,{...w,door:{}})
    assert(tile.base.n<1500&&tile.near.n<2400)
    if(gap<.2)assert.equal(tile.base.n+tile.near.n,0)
    for(const key of ['base','near']){
      assert.equal(tile[key].n,layout[key].n)
      assert.equal(tile[key].indices.length,layout[key].indices.length)
      const baked=tile[key].bake()
      if(!baked)continue
      const {data,indices}=baked
      assert(data.every(Number.isFinite))
      for(let i=8;i<data.length;i+=STRIDE){
        textures.add(data[i])
        if(data[i]===T.fret)assert(data[i-1]<=1)
      }
      for(let j=0;j<indices.length;j+=3){
        const l=indices[j]*STRIDE,m=indices[j+1]*STRIDE,r=indices[j+2]*STRIDE
        const x=Math.min(data[l],data[m],data[r]),right=Math.max(data[l],data[m],data[r])
        const y=Math.min(data[l+1],data[m+1],data[r+1]),top=Math.max(data[l+1],data[m+1],data[r+1])
        const depth=Math.max(data[l+2],data[m+2],data[r+2])
        assert(x>=-.001&&right<w.len+.001&&depth<gap)
        assert(!cuts.some(o=>x<o.x+o.w*.5-.003&&right>o.x-o.w*.5+.003&&y<o.base+o.h-.003&&top>o.base+.003))
      }
    }
  }
  for(const t of [T.brass,T.screen,T.louver,T.shopLamp,T.azulejo])assert(textures.has(t))
})

test('arcades, canvas and winter eaves keep both live lamps, the local shop title and the measured drip line',()=>{
  const depths=[]
  for(const [block,frozen,material] of [[0,false,T.plaster],[16,false,T.awning],[16,true,T.boards]]){
    const a={...district(3),block,city:{hot:!frozen,frozen}}
    const tile=parts(),w=facade(true,2.15)
    marketShade(tile,a,w,a.ink)
    const {data}=tile.base.bake(),textures=new Set()
    for(let j=8;j<data.length;j+=STRIDE)textures.add(data[j])
    assert(textures.has(material)&&textures.has(T.shopLamp))
    const {awning,shopLamp}=w.door
    assert(shopLamp.gap>0&&shopLamp.p[1]<awning.depth&&shopLamp.y>2.37)
    assert.equal(awning.left,(w.len-awning.span)*.005)
    assert.equal(awning.right,(w.len+awning.span)*.005)
    depths.push(awning.depth)
    const [name,address]=tile.labels
    assert(name[3]/name[4]<6&&name[4]>.5)
    assert.equal(name[5],w.chain)
    assert.equal(name[8].local,w.title)
    assert.equal(address[5],w.address)
    assert(name[8].rtl&&address[8].rtl)
  }
  assert(depths[2]<depths[1]&&depths[2]<depths[0])
})

test('a souk and the facing courtyard block share roofs with the skyline and retain walkable entrances',()=>{
  const world=new World('Salt-1XQQGTC',{cacheScale:.12}),town=site(world,0,-228,62)
  const box=centerBox(town.p,157),fs=streetFeatures(world,box),distant=streetFeatures(world,box,16)
  const sector=new Land(world).generate(-95089,26024,0),space=new Space()
  space.add(sector)
  for(const [number,feature,stepped] of [['1468','barjeel',false],['1492','summerRoom',false],
    ['1465','barjeel',true],['177',undefined,true]]){
    const f=fs.find(f=>f.tags.building&&f.tags['addr:housenumber']===number)
    const g=distant.find(g=>g.id===f.id)
    const p=centroid(f.p),a=architecture(world,f),b=architecture(world,g)
    const {height,levels}=massing(f),plan=cityRoof(f,p,a,levels),far=cityRoof(g,p,b,levels)
    const door=sector.doors.find(d=>d.id===f.id),room=sector.rooms.find(r=>r.id===f.id)
    assert.deepEqual(room.district,a.quarter)
    assert.deepEqual(door.p,fs.find(g=>g.id===f.id+'/door').p[0])
    if(levels>1)assert.equal(room.stairs.windows.length,levels)
    if(number==='1468'){
      assert.equal(door.shopfront,'dining')
      assert(door.shopLamp&&door.awning&&plan.accent.outlet)
      assert.equal(plan.utility.type,'plant')
      const title=sector.labels.find(l=>l.text===door.name&&l.style?.rtl)
      assert(title.aspect>4&&title.aspect<6)
    }
    assert(space.solid(door.p,door.y,.29))
    space.open.add(door.id)
    assert(!space.solid(door.p,door.y,.29))
    const inside=space.move(add(door.p,door.out,.757),door.out.map(v=>-1.55*v),door.y,.27)
    assert.equal(space.room(inside,door.y)?.id,f.id)
    if(number==='177'){
      const hole=room.holes[0]
      assert(!space.solid(middle(hole[2],hole[3]),door.y,.27))
    }
    const tile={base:new Batch(p),near:new Batch(p)},points=[],indices=[]
    const vertex=(...args)=>points.push(args)-1
    assert.equal(plan.accent?.feature,feature)
    assert.deepEqual(far.accent,plan.accent)
    if(feature){
      assert(room.roofObstacles.some(([q])=>dist(q,plan.accent.p)<.001))
      raisedRoof(tile,plan.accent,height)
      distantRoof(far.accent,height,p,vertex,indices)
      for(const [x,,z] of points)assert(inShape([p[0]+x,p[1]+z],f))
    }
    const screen=terraceScreen(f,a)
    assert.equal(!!screen,stepped)
    if(screen)screenWall(tile,screen,height)
    const fabric=fabricFor(f.tags)
    if(fabric?.roof==='flat')drawTerrace(tile,f,fabric,height,undefined,a)
    districtOutline(g,b,0,height,levels,p,vertex,indices,distant)
    assert(indices.length&&indices.every(i=>i>=0&&i<points.length))
    const {data}=tile.base.bake()
    for(const [x,y,z] of points){
      if(y<=height)continue
      let nearest=Infinity
      for(let j=0;j<data.length;j+=STRIDE){
        nearest=Math.min(nearest,Math.abs(x-data[j])+Math.abs(y-data[j+1])+Math.abs(z-data[j+2]))
      }
      assert(nearest<.001,f.id+' roof moved '+nearest+' m')
      // Verify the fully assembled sector as well as the roof-only model.
      const dx=x+(p[0]-sector.origin[0]),dz=z+(p[1]-sector.origin[1])
      const street=sector.base.data
      let match=false
      for(let j=0;j<street.length;j+=STRIDE){
        if(Math.abs(dx-street[j])+Math.abs(room.y+y-street[j+1])+Math.abs(dz-street[j+2])<.001){
          match=true
          break
        }
      }
      assert(match,f.id+' missing roof vertex in street mesh at '+[x,y,z])
    }
  }
})
