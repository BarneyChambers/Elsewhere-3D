import test from 'node:test'
import assert from 'node:assert/strict'
import {area,centroid,dist} from '../src/geo.js'
import {T} from '../src/surfaces.js'
import {massing} from '../src/regions.js'
import {panorama} from '../src/panorama.js'
import {districtOutline,housingStyle,outsideWall} from '../src/neighbourhood-view.js'
import {applyWindows,wallGrid,windowCode,windowStyles} from '../src/horizon-windows.js'
import {estatePlan} from '../src/russian-panels.js'

test('local window coordinates survive signed-byte upload without touching terrain or tree ranges',()=>{
  for(const style of Object.values(windowStyles))for(const levels of [1,3,9,15,16,31,32,34]){
    const slope=Int8Array.from([23,102,-44,-71,0,0,0,0,0,0,0,0,0,0,0,113])
    const low=windowCode(style,361,levels,-127,-4/3.2)
    const high=windowCode(style,361,levels,127,levels)
    applyWindows(slope,[1,low,2,high])
    const step=levels<16?8:levels<32?4:2
    const marker=-(style*8+1)
    assert.deepEqual([...slope],[23,102,-44,-71,-127,-30,levels,marker,127,levels*step,levels,marker,0,0,0,113])
  }
})

const outer=[[339,20],[358,20],[358,32],[352,32],[352,38],[339,38]]
const court=[[342,23],[342,30],[349,30],[349,23]]
test('folded walls close on whole bays and narrow piers keep no openings',()=>{
  const folded=[[0,0],[12,0],[12,9],[3,9],[3,8.21],[0,8.21]]
  const wings=[[0,0],[12,0],[12,9],[9,9],[9,6],[3,6],[3,9],[0,9]]
  for(const ring of [outer,court,folded,wings]){
    const grid=wallGrid(ring)
    for(let i=0;i<ring.length;i++){
      const len=dist(ring[i],ring[(i+1)%ring.length])
      const expected=len<1.16?0:Math.max(1,Math.floor(len/2.7))
      assert.equal(Math.abs(grid[i]-(grid[i+1]??0)),expected)
    }
    assert.deepEqual(wallGrid(ring.map(([x,z])=>[x-18449482,z+9346537])),grid)
  }
  const grid=wallGrid(wings)
  assert.equal(grid.length,wings.length)
  assert.deepEqual(grid.slice(0,2),[0,4])
  assert.equal(wallGrid(court).length,court.length)
  assert.equal(wallGrid(outer).length,outer.length+1)
})

test('a graded courtyard keeps its entrance, driveway, real floor datum and open roof through a rebase',()=>{
  const f={id:'district/house',kind:'area',p:outer,box:[339,20,358,38],holes:[court],
    tags:{building:'house','building:levels':'3','building:material':'stone','elsewhere:district':'ru/perimeter/mansion','roof:shape':'flat'}}
  const drive={id:f.id+'/access',kind:'line',p:[[348,13],[348,20]],box:[348,13,348,20],
    tags:{highway:'service',service:'driveway',access:'private'}}
  const grade=x=>102+x*.127
  const land={w:{s:99,languageAt:()=>({code:'ru'}),terrainAt:x=>({biome:'forest',elevation:grade(x),temperature:.4}),
    query:()=>[f,drive]},relief:{sample:grade,height:grade}}
  const {dy,height}=massing(f)
  function inspect(offset,res){
    const {indices,position,colour,slope}=panorama(land,[offset,0],res)
    const datum=grade(centroid(outer)[0])-(res?0:.65)
    const corners=[],top=new Set()
    for(let i=0;i<position.length/3;i++){
      // Coarse roofs can share the top corners, or use a painted deck.
      if(colour[i*4+3]===4&&Math.abs(position[3*i+1]-datum-height)<.001)top.add(i)
      if(colour[i*4+3]!==2)continue
      const x=position[3*i]+offset,y=position[3*i+1],z=position[3*i+2]
      const [bay,row,mark,code]=slope.slice(4*i,4*i+4)
      assert.equal(Math.floor(-code/8),windowStyles.perimeter)
      if(row>0){
        assert(Math.abs(y-datum-height)<.001)
        assert.equal(row,3*8)
        top.add(i)
      }else{
        assert(y<=grade(x)-(res?0:.65)-.53&&y>=datum-4)
        assert(Math.abs(row/24*dy+datum-y)<.07)
      }
      assert.equal(mark,corners.length<4?(res?-67:-3):3)
      corners.push([x,z,bay,row,mark,code])
    }
    assert.equal(corners.length,2*(outer.length+1+court.length))
    assert.deepEqual(corners.slice(0,4).map(a=>a[2]),[-7,-7,7,7])
    if(!res){
      let cap=0
      for(let i=0;i<indices.length;i+=3){
        if(!top.has(indices[i])||!top.has(indices[i+1])||!top.has(indices[i+2]))continue
        cap+=Math.abs(area(Array.from(indices.slice(i,i+3),k=>[position[3*k],position[3*k+2]])))
      }
      assert.equal(cap,area(outer)+area(court))
    }
    return corners
  }
  inspect(0,0)
  assert.deepEqual(inspect(0,256),inspect(256,256))
})

const slab={seed:314,block:118,tex:T.precast,c:0x928777,trim:0xd1aaa2,quarter:{region:'ru',district:'estate',form:'slab'}}
test('balcony and stair lids close on existing returns and start above the occupied shop',()=>{
  const f={id:'lot',kind:'area',box:[0,-15,24,0],p:[[0,0],[24,0],[24,-15],[0,-15]],
    tags:{building:'apartments','building:levels':'10'}}
  const {height,levels,dy}=massing(f),base=100
  const wall={...outsideWall(f,0,levels,[]),front:true,store:true}
  const plan=estatePlan(slab,wall)
  const vertices=[],indices=[]
  districtOutline(f,slab,base,height,levels,[0,0],(...v)=>vertices.push(v)-1,indices,[{id:f.id+'/business'}],{rise:0})
  const b=plan.stacks[0],top=base+height+.028
  assert.equal(plan.start,2)
  assert.deepEqual(vertices[0].slice(0,3),[b.left,base+2*dy-.12,b.depth])
  assert.equal(vertices[0][5],windowCode(windowStyles.loggia,plan.seed+b.first,levels,0,plan.start))
  assert.equal(vertices[2][5],windowCode(windowStyles.loggia,plan.seed+b.first,levels,b.last-b.first,levels))
  assert.equal(vertices[2][1],top)
  const lid=indices.slice(18,24)
  assert.equal(new Set(lid).size,4)
  assert(lid.every(i=>i>=4&&i<12&&vertices[i][1]===top))
  assert(vertices.every(v=>(v[4]===6)===!!v[5]))
  const landing=vertices.filter(v=>v[5]&&Math.floor(-(v[5]>>24)/8)===windowStyles.landing)
  assert.equal(landing.length,4)
  assert.equal(landing[0][1],base+dy+.34)
  assert.equal(Math.max(...vertices.map(v=>v[1])),base+height+plan.stair.rise)
})

test('the ordinary housing material leaves civic sites, glazed towers and other districts alone',()=>{
  assert.equal(housingStyle(slab),windowStyles.panel)
  assert.equal(housingStyle({...slab,tex:T.siding,quarter:{region:'ru',district:'timber',form:'cottage'}}),windowStyles.timber)
  assert.equal(housingStyle(slab,{}),undefined)
  for(const values of [{glazed:true},{publicHall:true},{tex:T.curtain},{quarter:{region:'ru',district:'exchange',form:'office'}},
    {quarter:{region:'de',district:'estate',form:'slab'}}])assert.equal(housingStyle({...slab,...values}),undefined)
})

test('courtyard, hillside and compound glazing follows the mapped district without changing tower or industrial walls',()=>{
  const style=(region,district)=>housingStyle({quarter:{region,district}})
  assert.equal(style('ar','hillside'),windowStyles.hillside)
  for(const district of ['courts','souk','coastal','villas'])assert.equal(style('ar',district),windowStyles.courtyard)
  for(const district of ['gardens','workUnits','quay','lilong'])assert.equal(style('zh',district),windowStyles.compound)
  for(const [region,district] of [['ar','depot'],['ar','boulevard'],['zh','finance'],['zh','arcade'],['zh','mill'],['ru','foundry']])
    assert.equal(style(region,district),undefined)
})

test('masonry perimeter houses retain their own window surrounds across climate boundaries',()=>{
  const house=(district,form,tex=T.plaster)=>({quarter:{region:'ru',district,form},tex})
  for(const [d,f] of [['perimeter','mansion'],['perimeter','market'],['estate','row'],['estate','court']]){
    const a=house(d,f)
    assert.equal(housingStyle(a),windowStyles.perimeter)
    assert.equal(housingStyle({...a,tex:T.brick}),windowStyles.perimeter)
    assert.equal(housingStyle({...a,tex:T.siding}),windowStyles.timber)
    assert.equal(housingStyle(a,true),undefined)
    assert.equal(housingStyle({...a,publicHall:true}),undefined)
  }
  assert.equal(housingStyle(house('timber','cottage')),windowStyles.stone)
  assert.equal(housingStyle({quarter:{region:'ar',district:'boulevard',form:'office'}}),windowStyles.stone)
})
