import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {Land} from '../src/tiles.js'
import {dressWindow} from '../src/frontage.js'
import {shadeCode,shadeUV} from '../src/window-dressing.js'
import {boundary} from '../src/boundaries.js'
import {gardens} from '../src/gardens.js'
import {Batch,BatchLayout,faceNormal,STRIDE,T} from '../src/mesh.js'
import {contains,dist2,segDist2,lerp,width,tile,surface,sub,unit,dot} from '../src/geo.js'
import {gardenProps} from '../src/garden-props.js'

// A mix of houses, terraces, open land and shops, centred over a sector seam.
const center=[-3720922.7,8772737.3],world=new World('Hollow-18PWFT0')
const [x,y]=center.map(tile),land=new Land(world)
const features=new Map(world.query([center[0]-330,center[1]-330,center[0]+330,center[1]+330],19).map(f=>[f.id,f]))
const sectors=[land.generate(x,y,0),land.generate(x+1,y,0),land.generate(x,y+1,0),land.generate(x+1,y+1,0),land.generate(x-1,y,0)]

test('fences, porches and yard objects preserve the width of Elsewhere paths between doors and roads',()=>{
  const obstacles=sectors.flatMap(s=>s.solids.filter(p=>p.garden))
  const paths=sectors.flatMap(s=>s.doors.map(d=>features.get(d.id+'/access')).filter(Boolean))
  assert(obstacles.length>120&&paths.length>27)
  assert(paths.some(f=>f.tags.service==='driveway'))
  for(const f of paths){
    for(let k=1;k<f.p.length;k++){
      const a=f.p[k-1],b=f.p[k]
      for(let j=0;j<=25;j++){
        const p=lerp(a,b,j/25)
        for(const s of obstacles){
          if(Math.abs(s.a[0]-p[0])>8||Math.abs(s.a[1]-p[1])>8)continue
          assert(segDist2(p,s.a,s.b)>=(width(f.tags)*.5+s.r)**2,f.id)
        }
      }
    }
  }
})
test('yard contents have independent save keys and repeat for the same seed',()=>{
  const all=sectors.flatMap(s=>s.containers).map(c=>c.id)
  assert.equal(new Set(all).size,all.length)
  const props=new Set(sectors.flatMap(s=>s.scenery.map(p=>p.key)))
  for(const key of ['planter','shed','picnic','barrow','swing','tent'])assert(props.has(key),key)
  const [,height]=gardenProps.planter
  for(const d of sectors)for(const box of d.scenery)if(box.key==='planter'){
    const edge=d.solids.find(s=>s.shape&&s.h===height&&Math.abs(s.y-box.y)<.02&&contains(box.p,s.shape))
    assert(edge,'the window box has a footprint at sill height')
    assert(Math.abs(edge.y+edge.h-(box.y+height-.012))<.001)
  }
  const again=new Land(new World('Hollow-18PWFT0')).generate(x,y,0)
  assert.deepEqual(again.scenery,sectors[0].scenery)
  assert.deepEqual(again.containers,sectors[0].containers)
})

test('Ledger decks and raised beds stay clear of shrubs and searchable equipment',()=>{
  const s=new Land(new World('Ledger-17')).generate(...[607493.177,-3444600.843].map(tile),0)
  const porch=s.doors.find(d=>d.name==='46 Karlsbygatan')
  const garden=s.doors.find(d=>d.name==='50 Karlsbygatan')
  const local=(d,p)=>[dot(sub(p,d.p),d.u),dot(sub(p,d.p),d.out)]
  function points(d,mesh,material){
    const a=mesh.data,result=[]
    for(let k=0;k<a.length;k+=STRIDE){
      if(a[k+8]!==material)continue
      const p=[s.origin[0]+a[k],s.origin[1]+a[k+2]]
      if(dist2(p,d.p)<25)result.push([...local(d,p),a[k+1]-d.y])
    }
    return result
  }
  const leaves=points(porch,s.base,T.leaf)
  assert.ok(leaves.length)
  for(const [x,z,h] of leaves)if(h>0&&h<1){
    assert.ok(Math.abs(x)>3.5||z<.03||z>1.88,'shrub through the porch at 46')
  }
  const lamp=points(garden,s.near,T.light).filter(([x,z])=>x>.9&&x<1.4&&z>0&&z<.45)
  assert.ok(lamp.length&&lamp.every(([,,h])=>h>1.86),'porch light above the number at 50')
  const plot=s.containers.find(c=>c.id===garden.id+'/plot/right')
  const tools=s.containers.find(c=>c.id===garden.id+'/front/barrow')
  assert.ok(plot&&tools&&s.containers.some(c=>c.id===porch.id+'/front/mower'))
  const [bedX]=local(garden,plot.p)
  for(const [d,key] of [[garden,'barrow'],[porch,'mower']]){
    const item=s.scenery.find(c=>c.key===key&&dist2(c.p,d.p)<25)
    assert.ok(item)
    const edges=s.solids.filter(f=>f.garden&&f.h===gardenProps[key][1]&&dist2(f.a,item.p)<1)
    assert.equal(edges.length,4)
    for(const {a} of edges){
      const [x,z]=local(d,a)
      if(key==='barrow')assert.ok(Math.abs(x-bedX)>1.8,'wheelbarrow out of flowerbed')
      else assert.ok(z>1.97,'mower clear of deck edge')
    }
  }
})

test('cramped front gardens retain each prior search, including the companion pack',()=>{
  const ledger=new Land(new World('Ledger-17'))
  const fixtures=[
    [ledger,4748,-26912,'p1/39/-219/b1xw9fbk~aaba/lot5-1',['barrow']],
    [ledger,4748,-26909,'p1/39/-219/bf0ot9u~aa/lot0-5',['barrow']],
    [ledger,4748,-26909,'p1/39/-219/bf0ot9u~aa/lot0-6',['case','rucksack']],
    [ledger,4745,-26907,'p1/39/-219/beju7lx~abbabb/lot6-1',['rucksack']],
    [land,-29073,68540,'p1/-237/559/b1kd36hy~aabaa/lot0-2',['barrow']]
  ]
  for(const [l,x,y,lot,keys] of fixtures){
    const s=l.generate(x,y,0)
    for(const key of keys){
      const id=lot+'/front/'+key
      assert.equal(s.containers.filter(f=>f.id===id).length,1,id)
    }
  }
})

test('Hollow post growth stays behind real access paths and pipe shoes meet the graded yard',t=>{
  const paths=sectors.flatMap(s=>s.doors.map(d=>features.get(d.id+'/access')).filter(Boolean))
  let shrubs=0,drops=0,clearance=Infinity
  for(const {base,near,origin,heights,solids} of sectors){
    for(const s of solids){
      if(!s.garden||!s.span||s.span[0]==='hedge')continue
      // A rooted shrub immediately follows its breakable fence segment.
      const first=s.span[2]+s.span[3],leaves=[]
      for(let j=0;j<42;j++){
        const k=base.indices[first+j]*STRIDE,a=base.data
        if(a[k+8]!==T.leaf)break
        const p=[origin[0]+a[k],origin[1]+a[k+2]]
        if(dist2(p,s.b)>1.16**2)break
        leaves.push(p)
      }
      if(leaves.length!==42)continue
      shrubs++
      for(const f of paths){
        for(const p of leaves)for(let i=1;i<f.p.length;i++){
          const gap=Math.sqrt(segDist2(p,f.p[i-1],f.p[i]))-width(f.tags)/2
          clearance=Math.min(clearance,gap)
          assert(gap>=-.002,'shrub over access '+f.id)
        }
      }
    }
    const a=near.data
    for(let k=0;k<a.length;k+=STRIDE){
      if(a[k+8]!==T.grime||a[k+9]!==0x554c34||Math.abs(a[k])>=64||Math.abs(a[k+2])>=64)continue
      const p=[origin[0]+a[k],origin[1]+a[k+2]]
      assert(Math.abs(a[k+1]-surface(heights,origin,...p)-.015)<.001)
      drops++
    }
  }
  t.diagnostic(shrubs+' planted posts, '+drops+' ground contacts, closest access '+clearance.toFixed(2)+' m')
  assert(shrubs>100&&drops>250&&Number.isFinite(clearance))
})
test('the exterior material choices follow the mapped construction types',()=>{
  const ids=new Set()
  for(const {base,near} of sectors){
    for(const mesh of [base,near]){
      assert(mesh.data.every(Number.isFinite))
      for(let i=8;i<mesh.data.length;i+=10)ids.add(mesh.data[i])
    }
  }
  for(const mat of [T.brick,T.seam,T.siding,T.clay,T.fence,T.hedge,T.louver,T.bill])assert(ids.has(mat),String(mat))
})

test('Hollow keeps each home’s street glazing on its real interior cuts',()=>{
  const homes=new Set(),kinds=new Set()
  let count=0
  for(const sector of sectors)for(const room of sector.rooms){
    if(room.tier==null||!room.walls)continue
    for(const [index,wall] of room.walls.entries())for(const c of wall.holes){
      if(c.door)continue
      const code=shadeCode(room.salt,index,c.x,room.tier)
      const data=sector.glass.data,k=c.slot*STRIDE
      assert.equal(data[k+8],T.homeGlass)
      assert.deepEqual(Array.from(data.slice(k+6,k+8)),shadeUV(code))
      homes.add(room.id)
      kinds.add(code&7)
      count++
    }
  }
  assert(homes.size>60&&count>800)
  assert.equal(kinds.size,8)
})

test('a planter cannot project through a party wall or clip a neighbouring return',()=>{
  // A narrow return clips the left end. The centre still sees open air.
  for(const [x,w,expected] of [[-1,2,0],[-.74,.25,0],[-2,1,1]]){
    const block={tags:{building:'house'},p:[[x,.03],[x+w,.03],[x+w,2],[x,2]],box:[x,.03,x+w,2]}
    const near=new Batch(),solid=[],props=[]
    const tile={base:new Batch(),near,seed:124,blocks:[block],
      obstacle:(...args)=>solid.push(args),prop:(...args)=>props.push(args)}
    let draws=0
    dressWindow(tile,{paint:0,stain:0,r:()=>{draws++;return .124},box:true},
      (a,z)=>[a,z],[1,0],1,0,2,1.32,1.4,5,1,false,false,0)
    assert.equal(draws,1)
    assert.equal(props.length,expected)
    assert.equal(solid.length,props.length)
    // The lintel panel stays in both versions.
    assert.equal(near.bake().indices.length>6,props.length>0)
  }
})

test('window plants stay rooted in the near box independent of level and preserve its collision and trim rolls',()=>{
  for(const level of [0,1]){
    const near=new Batch(),solid=[],props=[]
    let draws=0
    const tile={base:new Batch(),near,seed:124,obstacle:(...args)=>solid.push(args),prop:(...args)=>props.push(args)}
    const y=2+3*level,u=[1,0],q=(x,z)=>[x,z]
    dressWindow(tile,{paint:0xf3eed4,stain:0x313227,r:()=>{draws++;return .124},box:true},q,u,1,0,2,1.32,1.4,y,level,false,false,0)
    assert.equal(draws,1)
    const [w,h,d]=gardenProps.planter
    assert.deepEqual(props,[['planter',[0,.327],[-1,-0],y-.344,0xc5b79a]])
    assert.deepEqual(solid,[[[0,.327],u,w,d,y-.344-.012,h]])
    let tips=0,roots=0
    for(let i=0;i<near.n*STRIDE;i+=STRIDE){
      if(![T.weeds,T.leaf,T.ivy].includes(near.data[i+8]))continue
      const [x,lift,z]=near.data.subarray(i,i+3)
      assert(Math.abs(x)<=w*.54&&z>=.092&&z<=.61&&lift<y+.42)
      if(lift>y+.058)tips++
      if(lift>=y-.11&&lift<y)roots++
    }
    assert(tips>=6&&roots>=6,'sill planting connects with the soil')
    assert(near.indices.length/3<112)
  }
})

test('gate pots keep their soil and plants at distance, matching the other post in the same yard',()=>{
  // A short mapped walk with just enough frontage for two gate pots.
  // Blocking one site must leave its partner clear.
  function draw(seed,Mesh,blocked=false){
    const id='garden',p=[0,0],u=[1,0],out=[0,1]
    const home={kind:'area',tags:{building:'house'},p:[[-2,0],[2,0],[2,-7],[-2,-7]],box:[-2,-7,2,0]}
    const path={kind:'line',tags:{highway:'footway'},p:[p,[0,3.87]],box:[0,0,0,3.87]}
    const yard={base:new Mesh(),near:new Mesh(),seed,solids:[],shadows:[],blocks:[home],h:()=>0,
      fs:[home,path],ids:new Map([[id,home],[id+'/access',path]]),
      doors:[{p,u,out,id,tier:1,bay:0,fittedPortal:true}],scenery:[],vehicles:[],label(){},loot(){},
      solid(a,b,y,h,owner,r){this.solids.push({a,b,y,h,r})}}
    if(blocked)yard.solid([1.947,1.938],[1.947,1.938],0,1,null,.3)
    gardens(yard)
    return yard
  }
  const forms=new Set()
  for(let seed=0;seed<32;seed++){
    const yard=draw(seed,Batch),layout=draw(seed,BatchLayout)
    assert.deepEqual(yard.solids,layout.solids)
    const pots=yard.solids.filter(s=>s.r===.327)
    assert.equal(pots.length,2)
    assert.equal(draw(seed,BatchLayout,true).solids.filter(s=>s.r===.327).length,1)
    for(const key of ['base','near']){
      const {data,indices}=yard[key].bake()
      assert.equal(indices.length,layout[key].indices.length)
      assert.equal(yard[key].n,layout[key].n)
      const pair=pots.map(({a:[x,z],y,h})=>{
        assert.ok(Math.abs(Math.abs(x)-1.947)<.001&&Math.abs(z-1.938)<.001)
        assert.equal(y,-.09)
        assert.equal(h,1.713)
        const rows=[]
        for(let i=0;i<data.length;i+=STRIDE){
          const dx=data[i]-x,lift=data[i+1],dz=data[i+2]-z,r=Math.hypot(dx,dz),mat=data[i+8]
          // Ignore grass and loose post growth beside the gate.
          if(r>.39||mat===T.weeds||mat===T.leaf&&data[i+6]<8)continue
          assert.ok(r<=.358&&lift<y+h+.001)
          rows.push({dx,dz,lift,mat,tone:data[i+9]})
        }
        if(key==='base'){
          const plant=rows.filter(v=>[T.leaf,T.bark,T.cloth].includes(v.mat))
          const soil=rows.find(v=>v.mat===T.gravel)
          assert.ok(soil&&soil.lift>.42&&soil.lift<.48)
          assert.ok(rows.some(v=>v.lift<-.21),'foot reaches a lower adjoining grade')
          assert.ok(plant.some(v=>v.lift<soil.lift)&&plant.some(v=>v.lift>1.27))
          const low=Math.min(...plant.filter(v=>v.mat!==T.bark).map(v=>v.lift))
          forms.add(low<soil.lift?'tuft':low>.7?'high':'low')
        }else{
          assert.ok(rows.some(v=>v.mat===T.enamel&&v.lift>.5))
          for(let i=0;i<indices.length;i+=3){
            const tri=Array.from(indices.subarray(i,i+3),j=>j*STRIDE)
            if(data[tri[0]+8]!==T.enamel)continue
            const cx=tri.reduce((a,k)=>a+data[k],0)/3,cz=tri.reduce((a,k)=>a+data[k+2],0)/3
            assert.ok(Math.hypot(cx-x,cz-z)>.23,'rim leaves the soil exposed')
          }
        }
        return rows
      })
      assert.equal(pair[0].length,pair[1].length)
      for(const [i,{dx,...v}] of pair[0].entries()){
        const {dx:other,...w}=pair[1][i]
        assert.ok(Math.abs(dx-other)<.00001)
        assert.deepEqual(v,w)
      }
    }
  }
  assert.deepEqual(forms,new Set(['tuft','low','high']))
})

test('hedge foliage follows a sloping fence, leaves the path open and replays both breakable spans',()=>{
  function draw(Mesh){
    const plot={base:new Mesh(),near:new Mesh(),seed:0,solids:[],shadows:[],blocks:[],
      owns:([x])=>x<11,
      h:([x,z])=>x*.071-z*.065,
      solid(a,b,y,h,owner,r){this.solids.push({a,b,y,h,r})}}
    const plan={id:'hedge',clear:([x],radius)=>Math.abs(x-4)>.28+radius}
    boundary(plot,plan,[0,1],[17,9],{kind:'hedge',color:0x456734,h:1.03},true)
    return plot
  }
  const full=draw(Batch),far=draw(BatchLayout)
  assert.deepEqual(far.solids,full.solids)
  assert.ok(full.solids.length>=4)
  const base=full.base.bake(),near=full.near.bake()
  for(const {a,b,r,span} of full.solids){
    assert.equal(r,.266)
    assert.ok(b[0]<3.4||a[0]>4.6)
    const [kind,,first,count,detail,leaves]=span
    assert.equal(kind,'hedge')
    assert.ok(count>0&&count<=40*3)
    assert.ok(leaves>0&&leaves<=96*3)
    for(const [{data,indices},start,n,mat] of [[base,first,count,T.hedge],[near,detail,leaves,T.leaf]]){
      const positions=new Set(),roots=[]
      assert.ok(start+n<=indices.length)
      for(const i of indices.subarray(start,start+n)){
        const at=i*STRIDE
        if(data[at+8]!==mat)continue // Weeds also come down with the fence.
        const p=[data[at],data[at+2]]
        assert.ok(segDist2(p,a,b)<.32**2)
        assert.ok(data[at+1]-full.h(p)<1.24)
        // Across the sector edge the actual ground can be lower than
        // the parent garden's samples, including the Hollow hillside.
        const ground=full.h(p)-(full.owns(p)?0:.815)
        if(data[at+1]<ground-.05)roots.push(p)
        positions.add(i)
      }
      assert.ok(positions.size>=24)
      assert.ok(roots.length,'lower foliage meets the slope')
      const axis=unit(sub(b,a))
      if(mat===T.leaf){
        for(const [end,sign] of [[a,-1],[b,1]]){
          const tips=Array.from(positions,i=>i*STRIDE).filter(k=>{
            const p=[data[k],data[k+2]]
            return dot(sub(p,end),axis)*sign>.04&&data[k+1]>full.h(p)+.54
          })
          assert.ok(tips.some(k=>data[k+4]>.7),'leaves drape over the cut end')
          assert.ok(tips.some(k=>data[k+4]<.5),'foliage in front of the end face')
        }
        continue
      }
      for(const end of [a,b])assert.ok(roots.some(p=>Math.abs(dot(sub(p,end),axis))<.01),
        'adjacent roots meet at a breakable join')
      for(let i=start;i<start+n;i+=3){
        const offsets=Array.from(indices.subarray(i,i+3),id=>id*STRIDE)
        const normal=faceNormal(...offsets.map(k=>data.subarray(k,k+3)))
        const dot=k=>normal[0]*data[k+3]+normal[1]*data[k+4]+normal[2]*data[k+5]
        assert.ok(offsets.reduce((sum,k)=>sum+dot(k),0)>0,'outward winding on each face')
      }
    }
  }
})

test('surrounding homes vary their hedge crowns without altering the gate or solid height',()=>{
  const heights=[],tints=new Set()
  for(let i=0;i<24;i++){
    const plot={base:new Batch(),near:new Batch(),seed:47,solids:[],shadows:[],blocks:[],h:()=>0,
      solid(a,b,y,h,owner,r){this.solids.push({a,b,y,h,r})}}
    boundary(plot,{id:'home/'+i,clear:()=>true},[0,0],[2.3,0],{kind:'hedge',color:0x455b2a,h:1.104},true)
    if(!plot.solids.length)continue
    const [fence]=plot.solids
    assert.equal(fence.fence,1.104)
    assert.equal(fence.r,.266)
    const {data,indices}=plot.near.bake()
    const [,,,,offset,count]=fence.span
    const tips=[]
    const tint=data[indices[offset]*STRIDE+9]
    const red=tint>>16,blue=tint&255
    tints.add(red>blue*1.6?'bronze':blue>red*1.15?'yew':'laurel')
    assert.equal(fence.span[1],0x455b2a)
    for(const index of new Set(indices.subarray(offset,offset+count))){
      const k=index*STRIDE
      if(data[k+8]!==T.leaf)continue
      assert(data[k]>-.09&&Math.abs(data[k+2])<=.32)
      if(data[k+1]>.6)tips.push(data[k+1])
    }
    assert.ok(Math.max(...tips)-Math.min(...tips)>.14)
    heights.push(Math.max(...tips))
  }
  assert.ok(heights.length>=20)
  assert.ok(Math.max(...heights)-Math.min(...heights)>.23)
  assert.equal(tints.size,3)
})
