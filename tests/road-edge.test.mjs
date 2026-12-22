import test from 'node:test'
import assert from 'node:assert/strict'
import {Batch,T} from '../src/mesh.js'
import {add,basis,centerBox,line,linedRoute,normal,sub,unit,width} from '../src/geo.js'
import {kerbs} from '../src/roadside.js'
import {roadContact} from '../src/road-grip.js'
import {edgeShade,groundInk,groundMask,paint,resolveSurface} from '../src/ground.js'
import {survey} from '../src/aerial.js'
import {roadMaterials} from '../src/road-profile.js'
import {roadEdge,gravelPixels,gravelStrips} from '../src/road-edge.js'
import {mapRecords} from '../src/tiles.js'

const main=line('North Street',[[-120,0],[230,0]],{highway:'residential',surface:'asphalt',maxspeed:'30'})
const paved={...main,tags:{...main.tags,sidewalk:'both'}}
const home=centerBox([0,0],64)
const next=centerBox([128,0],64)
function edgeBlocks(f){
  const tile={fs:[f],box:home,h:()=>0,seed:47,owns:()=>true,near:new Batch()}
  kerbs(tile,f,[1,0],basis(f.p[0],[1,0]),60,174,350,1)
  return tile.near.n
}

test('a settled kerbstone meets both ramps even across a streamed sector edge',()=>{
  const blocks=[]
  function build(box){
    const near={
      drape(){},
      quad(a,b,c,d,ink,mat){
        // Only the flat width of the crown has both edges at the same height.
        if(mat===T.slab&&a[1]===d[1]&&b[1]===c[1])blocks.push({a,b})
      }
    }
    // Match the graded road at x=64. Outside either grid the bank is
    // 10 cm higher, as on Karlsbygatan where a stone spans the edge.
    const h=([x])=>x<box[0]||x>box[2]?.1:0
    const sector={fs:[paved],box,h,seed:47,owns:p=>p[0]>=box[0]&&p[0]<box[2],near}
    kerbs(sector,paved,[1,0],basis(paved.p[0],[1,0]),box[0]+120,box[2]+120,350,1)
  }
  build(home)
  build(next)
  assert(blocks.some(({a,b})=>a[1]===.045&&b[1]===.045))
  for(const sign of [-1,1]){
    const row=blocks.filter(({a})=>Math.sign(a[2])===sign).sort((l,r)=>l.a[0]-r.a[0])
    assert(row[0].a[0]<63&&row.at(-1).b[0]>65)
    for(let i=1;i<row.length;i++){
      const prev=row[i-1].b,start=row[i].a
      assert(Math.abs(start[0]-prev[0]-.012)<1e-6)
      assert.equal(start[1],prev[1])
    }
  }
})

test('the minor shoulder, marked pavement and kerb reserve have one outer limit',()=>{
  const ordinary=roadEdge(main),walk=roadEdge(paved)
  assert.equal(width(main.tags),6.6)
  assert.equal(ordinary.margin,.5)
  assert.equal(ordinary.gravel,true)
  assert.equal(ordinary.walk,false)
  assert.equal(walk.margin,2.075)
  assert.equal(walk.walk,true)
  assert.equal(walk.gravel,false)
  for(const profile of [walk,ordinary]){
    assert.ok(profile.setback>=profile.margin)
    assert.ok(profile.garden>=profile.setback)
    assert.ok(profile.planting>profile.garden)
    assert.ok(profile.grounds>profile.garden)
  }
  assert.equal(edgeBlocks(main),0)
  assert.ok(edgeBlocks(paved)>0)
  assert.equal(linedRoute(main.tags),false)
  assert.equal(linedRoute({...main.tags,lane_markings:'yes'}),true)
  assert.equal(linedRoute({highway:'unclassified',lane_markings:'no'}),false)
  assert.equal(linedRoute({highway:'primary'}),true)
  for(const tags of [{highway:'tertiary',maxspeed:'40'},{highway:'motorway'},
    {...main.tags,bridge:'yes'},{...main.tags,tunnel:'yes'},{...main.tags,sidewalk:'separate'}]){
    assert.equal(roadEdge({...main,tags}).gravel,false)
  }
  for(const roadSurface of ['gravel','cobblestone','dirt','paving_stones'])assert.equal(roadEdge({...main,roadSurface}).gravel,false)
  assert.equal(roadEdge({...main,rotary:{kind:'arm'}}).gravel,false)
})

function strips(f,box){
  const parts=[]
  gravelStrips(f,box,(a,b,c,d)=>parts.push([a,b,c,d]))
  return parts
}
test('gravel occurs in banks with bare stretches and keeps the same side of a worker seam',()=>{
  const original=structuredClone(main)
  const a=strips(main,home),b=strips(main,next)
  assert.ok(a.length>14&&b.length>14)
  for(const [p,q,r,s] of [...a,...b]){
    for(const v of [p,q,r,s])assert.ok(Math.abs(v[1])>=3.3-1e-6&&Math.abs(v[1])<=3.8+1e-6)
  }
  const seam=part=>part[0][0]>=62&&part[0][0]<=65
  assert.ok(a.some(seam))
  assert.deepEqual(a.filter(seam),b.filter(seam))
  assert.deepEqual(main,original)
  const left=a.filter(part=>part[0][1]<0)
  const right=a.filter(part=>part[0][1]>0)
  assert.notDeepEqual(left.map(p=>p[0][0]),right.map(p=>p[0][0]))
  const bare=parts=>parts.some(([p],i)=>i&&p[0]-parts[i-1][1][0]>2)
  assert.ok(bare(left)&&bare(right))
})

test('an ambiguous texel cannot add a water texture to a dry road or remove a real water body',()=>{
  const res=10,data=new Uint8Array(4*res*res)
  for(let k=0;k<data.length;k+=4)data.set([groundInk(k/4%res<=4?5:19),188,128,255],k)
  const wet={},dry={}
  const shore=resolveSurface(data.slice(),res,wet)
  const field=resolveSurface(data.slice(),res,dry,k=>k/4%res===4?groundInk(19):undefined)
  assert.ok(wet.terrainMaterials&(1<<5))
  assert.equal(dry.terrainMaterials,(1<<5)|(1<<19))
  assert.deepEqual(shore,data)
  for(let k=0;k<field.length;k++)assert.equal(field[k],k/4%res===4?groundInk(19):data[k])
})

function contact(f,box){
  const sector={env:{biome:'grass'},roads:mapRecords([f],box),features:[]}
  const space={get:()=>sector}
  return (p,wet=false)=>roadContact(space,p,false,wet).name
}
test('diagonal gravel samples survive direction reversal, a survey split and the tile seam',()=>{
  const a=[-20,-37],b=[119,18]
  const u=unit(sub(b,a)),v=normal(u),q=add(a,u,89.7)
  const runs=[[a,b],[b,a],[a,q,b],[b,q,a]].map((ps,i)=>line('split'+i,ps,main.tags))
  const probes=runs.map(f=>[contact(f,home),contact(f,next)])
  let count=0
  for(let x=58;x<70;x+=.04)for(const side of [-1,1])for(const edge of [-.012,.1,.26,.41]){
    const p=add(add(a,u,(x-a[0])/u[0]),v,(3.3+edge)*side)
    const results=probes.map(probe=>probe[Number(p[0]>=64)](p))
    assert.equal(new Set(results).size,1,p.toString())
    if(edge<0)assert.equal(results[0],'asphalt')
    if(results[0]==='gravel')count++
  }
  assert.ok(count>0)
})
test('tyres follow the painted gravel and retain every centimetre of the carriageway',()=>{
  const road=contact(main,home),near=contact(paved,home)
  let gravel=0,grass=0
  for(const [a,b,c,d] of strips(main,home)){
    const x=(a[0]+b[0])*.5
    if(Math.abs(x)>64)continue
    const outer=(c[1]+d[1])*.5,edge=(outer+a[1])*.5
    if(Math.abs(outer-a[1])<.04)continue
    assert.equal(road([x,edge]),'gravel')
    assert.equal(road([x,edge],true),'mud')
    assert.equal(road([x,a[1]*.9999]),'asphalt')
    assert.equal(road([x,Math.sign(edge)*3.81]),'grass')
    assert.equal(near([x,edge]),'asphalt')
    gravel++
  }
  for(let x=-60;x<61;x+=.25)if(road([x,3.42])==='grass')grass++
  assert.ok(gravel>20&&grass>20)
  const other=contact(main,next)
  for(const y of [-3.6,-3.35,3.35,3.62])
    assert.equal(other([64,y]),road([64,y]))
})

// Record the worker's metre-space strokes at both resolutions. The path
// must win over loose gravel all the way to the asphalt, even when it
// reaches the junction along a diagonal.
test('the map and terrain show a narrow gravel edge and retain the mapped crossing',t=>{
  const commands=[]
  globalThis.Path2D=class{
    points=[]
    moveTo(...p){this.points.push(p)}
    lineTo(...p){this.points.push(p)}
    closePath(){}
  }
  globalThis.OffscreenCanvas=class{
    getContext(){return this}
    save(){} restore(){} beginPath(){} setTransform(){} fillRect(){} clearRect(){} resetTransform(){}
    transferToImageBitmap(){}
    setLineDash(d){this.dash=d}
    stroke(p){commands.push({points:p.points,ink:this.strokeStyle,width:this.lineWidth,dash:this.dash})}
    fill(p){commands.push({points:p.points,ink:this.fillStyle})}
    getImageData(x,z,w,h){
      const data=new Uint8ClampedArray(4*w*h)
      for(let i=0;i<data.length;i+=4)data.set([groundInk(1),195,128,255],i)
      return {data}
    }
    isContextLost(){return true}
  }
  t.after(()=>{delete globalThis.OffscreenCanvas;delete globalThis.Path2D})
  const path=line('walk',[[-1,-19],[0,0],[1,19]],{highway:'footway',footway:'crossing',width:'2.4'})
  const draw=(f,far)=>{
    commands.length=0
    const fs=[path,f],origin=[0,0]
    if(far)survey({},fs,origin,1024,[],[])
    else paint({origin,box:home,fs,shadows:[],env:{biome:'grass'}},4)
    return commands.slice()
  }
  const edge=roadEdge(main),full=width(main.tags)
  for(const far of [false,true]){
    const bare=draw(main,far),built=draw(paved,far)
    assert.ok(bare.some(s=>s.width===full))
    assert.ok(bare.every(s=>!s.dash?.length))
    assert.ok(bare.every(s=>!s.width||s.width<=full+2*edge.margin+.001))
    assert.ok(built.some(s=>Math.abs(s.width-full-2*roadEdge(paved).margin)<.001))
    const foot=bare.findIndex(s=>s.width===2.4),lane=bare.findIndex(s=>s.width===full)
    const patch=bare.findIndex(s=>s.width===full+2*edge.margin)
    if(far)assert.ok(patch>=0&&foot>patch)
    assert.ok(foot>=0&&lane>foot)
    assert.deepEqual(sub(bare[foot].points[0],path.p[0]),[0,0])
  }
  const fs=[path,main],sector=contact(main,home)
  for(const res of [256,512,1024]){
    const tile={origin:[0,0],box:home,fs,shadows:[],env:{biome:'grass'}}
    const mask=paint(tile,res),gravel=roadMaterials.gravel
    assert.ok(tile.terrainMaterials&(1<<roadMaterials.gravel))
    let chips=0
    for(let y=0;y<res;y++){
      const z=(y+.5)*128/res-64
      if(Math.abs(z)>4)continue
      for(let i=0;i<res;i++){
        const x=(i+.5)*128/res-64
        const sample=mask[(res*y+i)*4]>>3
        if(Math.abs(x)<.8)assert.notEqual(sample,gravel)
        else if(Math.abs(x)>1.5)assert.equal(sample===gravel,sector([x,z])==='gravel')
        if(sample===gravel)chips++
      }
    }
    assert.ok(chips>12)
  }
})

test('an oblique paving joint keeps fractional coverage without extending asphalt, adding water or erasing paint',()=>{
  const res=12,stone=groundInk(3),road=groundInk(4),lawn=groundInk(19)
  // A shadow multiply rounds a uniform stroke down by one. The sample
  // at the actual kerb blends two different inks over the same pixel.
  for(const vertical of [true,false])for(const flip of [true,false]){
    const data=new Uint8Array(res*res*4)
    function offset(i,j){
      if(flip)i=res-1-i
      return (vertical?i+j*res:j+i*res)*4
    }
    for(let j=0;j<res;j++)for(let i=0;i<res;i++){
      const r=i<3?road-(j%2):i===3?30:i<7?stone-(j%2):i===7?stone+Math.round((lawn-stone)*j/12):lawn
      data.set([r,118+i,128+j,255],offset(i,j))
    }
    const sector={}
    resolveSurface(data,res,sector,null,true)
    assert.equal(sector.terrainMaterials,(1<<3)|(1<<4)|(1<<19))
    for(let j=0;j<res;j++)for(let i=0;i<res;i++){
      const k=offset(i,j),r=data[k],m=r>>3
      if(i!==7||j!==6)assert.equal(m,i<3?4:i<7||i===7&&j<6?3:19)
      assert.deepEqual(Array.from(data.subarray(k+1,k+4)),[118+i,128+j,255])
      if(i!==7)continue
      const part=r&7
      const paving=m===3?1-Math.max(0,part-4)/6:((part+4)&7)/12
      assert.ok(Math.abs(paving-(1-j/12))<=.086,'recover the dry coverage within half a step')
    }
  }
})

test('a dry paving blend cannot spread a false water ink or cross a real channel',()=>{
  const res=16,data=new Uint8Array(res*res*4),wet=groundInk(5)
  for(let k=0;k<data.length;k+=4){
    const x=k/4%res
    const r=x<3?groundInk(3):x===3?wet:x<10?groundInk(19):wet
    data.set([r,194,128,255],k)
  }
  resolveSurface(data,res,{},null,true)
  for(let k=0;k<data.length;k+=4)assert.equal(data[k]>>3===5,k/4%res>=10)
})

test('a sloping paved bank cannot mistake blended sand or water for a road along the shore',()=>{
  for(const [bank,ramp] of [[7,[28,28,32,36,36,44,44,60]],[5,[28,28,29,33,37,42,44,44]]]){
    for(const vertical of [false,true])for(const reverse of [false,true])for(const flip of [false,true])for(const shade of [-1,0,1]){
      const data=new Uint8Array(8*8*4),sector={}
      function at(i,j){
        if(reverse)i=7-i
        if(flip)j=7-j
        return 4*(vertical?i*8+j:i+j*8)
      }
      for(let i=0;i<8;i++)for(let j=0;j<8;j++){
        data.set([j<3?28:j===3?ramp[i]:groundInk(bank)+(j===4?shade:0),195,128,255],at(i,j))
      }
      resolveSurface(data,8,sector,null,true)
      assert.equal(sector.terrainMaterials,(1<<3)|(1<<bank))
      for(let i=0;i<8;i++){
        assert.equal(data[at(i,2)]>>3,3)
        assert.equal(data[at(i,4)]>>3,bank)
      }
    }
  }
})

test('a shadow beside an angled pavement needs a real water sample to turn wet',()=>{
  for(const near of [43,45]){
    const data=new Uint8Array(8*8*4)
    for(let i=0;i<64;i++)data.set([i%8<3?28:i%8===3?38:i%8===4?near:76,194,129,255],i*4)
    resolveSurface(data,8,{},null,true)
    for(let i=0;i<8;i++)assert.notEqual(data[(i*8+3)*4]>>3,5)
  }
})

test('a wet sample in the next row cannot confirm an angled bank at the sector edge',()=>{
  for(const reverse of [false,true]){
    const data=new Uint8Array(4*4*4),row=[44,28,38,43]
    if(reverse)row.reverse()
    for(let i=0;i<16;i++)data.set([row[i%4],195,128,255],4*i)
    resolveSurface(data,4,{},null,true)
    for(let i=0;i<4;i++)assert.notEqual(data[(i*4+(reverse?1:2))*4]>>3,5)
  }
})

function readSector(res,s,t,pixel,walk=false){
  const ctx={getImageData(x,z,w,h){
    const data=new Uint8ClampedArray(4*w*h)
    for(let j=0;j<h;j++)for(let i=0;i<w;i++)
      data.set(pixel(s+x+i-1,t+z+j-1),4*(j*w+i))
    return {data}
  }}
  return groundMask(ctx,res,walk)
}

test('adjoining sectors share the same shade at the hedge and all four corners',()=>{
  const res=8
  // The gradient under the hedge at Karlsbygatan 26 crosses the join at
  // an angle. Even with no clipped prop the two edge samples were 144/152.
  const pixel=(x,z)=>[groundInk(x<res?3:19),148+8*(z-res+.5)+3*(x-res),120+x,240+z%12]
  function sector(s,t){
    const mask=readSector(res,s,t,pixel)
    assert.equal(mask.length,4*res*res)
    return (i,j)=>Array.from(mask.slice(4*(j*res+i),4*(j*res+i+1)))
  }
  const a=sector(0,0),b=sector(res,0),c=sector(0,res),d=sector(res,res)
  for(let i=0;i<res;i++){
    assert.equal(a(res-1,i)[1],b(0,i)[1])
    assert.equal(a(i,res-1)[1],c(i,0)[1])
    assert.equal(c(res-1,i)[1],d(0,i)[1])
    assert.equal(b(i,res-1)[1],d(i,0)[1])
  }
  assert.equal(d(0,0)[1],147)
  for(let j=0;j<res;j++)for(let i=0;i<res;i++){
    const base=pixel(i,j),sample=a(i,j)
    if(!i||!j||i===res-1||j===res-1)base[1]=sample[1]
    assert.deepEqual(sample,base,'only shade at a sector edge may change')
  }
})

test('only matching fractional paving samples share the cleared snow edge',()=>{
  for(const vertical of [false,true]){
    const pair=(a,b,bank=156,walk=true)=>{
      const pixel=(x,z)=>{
        const [along,across]=vertical?[z,x]:[x,z]
        return [along<2?bank:along>2?28:across<4?a:b,140,128,255]
      }
      return [0,4].map(start=>{
        const mask=readSector(4,vertical?start:0,vertical?0:start,pixel,walk)
        const row=start?0:3
        return mask[(vertical?8+row:row*4+2)*4]
      })
    }
    // Both sides of the reported edge are partly snow-covered ground.
    assert.deepEqual(pair(111,131),[121,121])
    assert.deepEqual(pair(111,131,156,false),[111,131])
    assert.deepEqual(pair(111,156),[111,156],'solid ground')
    assert.deepEqual(pair(84,111),[84,111],'different dominant surfaces')
    assert.deepEqual(pair(35,36,groundInk(5)),[35,36],'water')
  }
})

test('local shadows fall off at sector edges without touching road, water or paint data',()=>{
  for(const res of [256,512,1024])for(const side of [-1,1])for(const transpose of [true,false]){
    const mask=new Uint8Array(res*res*4)
    const border=side*(64-.58)
    const k=(i,j=res/2)=>(transpose?i*res+j:j*res+i)*4
    const row=side<0?0:res-1
    const channels=[groundInk(4),177,96,255]
    for(let i=0;i<res;i++)mask.set(channels,k(i))
    edgeShade(mask,res,transpose?0:border,transpose?border:0,1.79,.95,transpose?1.43:.14)
    assert.deepEqual(Array.from(mask.slice(k(row),k(row)+4)),channels)
    const ramp=[]
    for(let tick=0;tick<Math.round(2.6*res/128);tick++){
      const offset=k(row-side*tick)
      assert.equal(mask[offset],channels[0])
      assert.equal(mask[offset+2],channels[2])
      assert.equal(mask[offset+3],channels[3])
      ramp.push(mask[offset+1])
    }
    assert.ok(Math.min(...ramp)<132,'shade remains inside the garden')
    // The maximum change per metre is independent of mask resolution.
    const step=128/res
    assert.ok(ramp.every((v,i)=>!i||Math.abs(v-ramp[i-1])<=177*.88*step+1),
      'no abrupt jump on the inner edge')
  }
})

test('gravel stops at the rounded junction even where the shoulder cuts inside the turn',()=>{
  const res=512,box=centerBox([0,0],64)
  const tile={box,fs:[main]}
  const plain=new Set()
  gravelPixels(tile,res,k=>plain.add(k))
  assert.ok(plain.size>10)
  const [first]=plain,i=first/4%res,j=Math.floor(first/4/res)
  const x=(i+.5)*128/res-64,y=(j+.5)*128/res-64
  tile.junctions=[{box:centerBox([x,y],.3),p:[[x-.3,y-.3],[x+.3,y-.3],[x+.3,y+.3],[x-.3,y+.3]]}]
  const curved=new Set()
  gravelPixels(tile,res,k=>curved.add(k))
  assert.ok(!curved.has(first))
  assert.ok(curved.size>0&&curved.size<plain.size)
  for(const k of curved)assert.ok(plain.has(k))
})

test('the ploughed edge follows both bare and gravel shoulders across diagonal sectors',()=>{
  const a=[-92,-43],b=[214,47],v=normal(unit(sub(b,a)))
  for(const box of [home,next])for(const res of [256,512,1024]){
    const step=128/res
    const sample=points=>{
      const f=line('Hill',points,main.tags),strip=new Map()
      const record=bank=>(k,d)=>strip.set(k,[bank,d])
      gravelPixels({box,fs:[f]},res,record(true),record(false))
      return strip
    }
    const strip=sample([a,b]),back=sample([b,a])
    assert.equal(strip.size,back.size)
    assert.ok([...strip.values()].some(([bank,d])=>bank&&d>.05))
    assert.ok([...strip.values()].some(([bank,d])=>!bank&&d>.05))
    assert.ok([...strip.values()].some(([,d])=>d< -step*.8))
    let count=0
    for(let j=0;j<res;j++)for(let i=0;i<res;i++){
      const x=box[0]+(i+.5)*step-a[0],z=box[1]+(j+.5)*step-a[1]
      const dist=Math.abs(x*v[0]+z*v[1])-width(main.tags)*.5
      if(dist< -Math.min(.5,step*1.5)||dist>=.5)continue
      const k=(i+res*j)*4
      for(const result of [strip,back]){
        assert.ok(result.has(k),'gap at '+[i,j,res])
        const [bank,across]=result.get(k)
        assert.ok(Math.abs(across-dist)<1e-6)
        if(dist<0)assert.equal(bank,false)
      }
      assert.equal(strip.get(k)[0],back.get(k)[0])
      count++
    }
    assert.equal(strip.size,count)
  }
})
