import assert from 'node:assert/strict'
import test from 'node:test'
import {World} from '../Elsewhere/src/world.js'
import {geometry} from '../src/actors.js'
import {restoreBreaks} from '../src/breakage.js'
import {gardenFinish,gardenPanel,gardenPier} from '../src/chinese-enclosures.js'
import {gardenLetterbox} from '../src/chinese-garden-gates.js'
import {Game} from '../src/game.js'
import {add,dir,dist,dot,heading,normal,sub} from '../src/geo.js'
import {offeredChoice} from '../src/interaction-choice.js'
import {Batch,BatchLayout,faceNormal,STRIDE,T} from '../src/mesh.js'
import {syncBreaks} from '../src/road-debris.js'
import {Land} from '../src/tiles.js'
import {withinReach} from '../src/vicinity.js'

const p=[10_725_624.912,-2_339_156.453],u=dir(.815),v=normal(u),y=157.667
const finish=quarter=>gardenFinish({id:'plot/lot5-0',f:{tags:{'elsewhere:district':quarter}}},345)
const mesh=Type=>({base:new Type(p),near:new Type(p)})
function inspect(tile,layout,check){
  for(const key of ['base','near']){
    const {data,indices}=tile[key].bake()
    assert.equal(data.length,layout[key].n*STRIDE)
    assert.equal(indices.length,layout[key].indices.length)
    assert.ok(data.every(Number.isFinite))
    for(let i=0;i<indices.length;i+=3){
      const [a,b,c]=indices.slice(i,i+3).map(x=>x*STRIDE)
      const n=faceNormal(...[a,b,c].map(x=>data.subarray(x,x+3)))
      assert.ok(n.reduce((sum,v,j)=>sum+v*data[a+3+j],0)>.999,'surface winding')
    }
    for(let i=0;i<data.length;i+=STRIDE){
      const pos=[data[i],data[i+2]]
      check(dot(pos,u),dot(pos,v),data[i+1]-y,data[i+8],data[i+4])
    }
  }
}

test('the pitched clay verges, insets and timber lights follow both slopes inside each fence',()=>{
  for(const quarter of ['zh/quay/row','zh/lilong/row','zh/workUnits/walkup','zh/gardens/point']){
    for(const kind of ['rail','picket','iron','stone','brick'])for(const len of [.836,1.226,2.399]){
      const h=kind==='iron'?1.34:.687,style={kind,h,finish:finish(quarter)}
      for(const rise of [-.421,.421]){
        const t=mesh(Batch),l=mesh(BatchLayout),timber=kind==='rail'||kind==='picket'
        for(const d of [t,l])gardenPanel(d,p,add(p,u,len),y,y+rise,style,v,.952,true)
        let tiles=0,low=0,high=0
        inspect(t,l,(x,z,height,skin,ny)=>{
          assert.ok(x>-.001&&x<len+.001&&Math.abs(z)<(timber?.066:.14))
          const at=height-rise*x/len
          low=Math.min(low,at)
          high=Math.max(high,at)
          if(skin===T.greyTile){tiles++;assert.ok(ny>.58)}
        })
        assert.equal(tiles>0,style.finish.lane&&!timber)
        assert.ok(high<=h+.001&&high>h-.045)
        if(!timber)assert.ok(low<-.149)
      }
    }
  }
})

test('gate hips and mail hoods stay out of the reserved entry, including a recessed hedge post',()=>{
  for(const kind of ['hedge','stone','rail'])for(const quarter of ['zh/lilong/row','zh/quay/row']){
    const h=.779,style={kind,h,finish:finish(quarter)}
    const t=mesh(Batch),l=mesh(BatchLayout)
    for(const d of [t,l])gardenPier(d,p,u,style,y,true)
    inspect(t,l,(x,z,at)=>{
      assert.ok(Math.abs(x)<.233&&Math.abs(z)<.233)
      assert.ok(at<h+.351)
    })
    const a=mesh(Batch),b=mesh(BatchLayout),offset=kind==='hedge'?.29:.172
    for(const d of [a,b])gardenLetterbox(d,{out:v},p,add(p,v,offset),y,null,0x225540)
    let mount=false
    inspect(a,b,(x,z,at)=>{
      assert.ok(Math.abs(x)<.233&&z<offset+.124&&at>-.16&&at<.188)
      if(z<.09)mount=true
    })
    assert.ok(mount,'mount reaches the gatepost')
  }
})

test('Qingling number 26 keeps its walk and searchable post after restoring the old snapped rail',()=>{
  const seed='Salt-1XQQGTC',id='p1/683/-149/bqpf2ie~aabbab/lot2-1'
  const land=new Land(new World(seed,{cacheScale:.07})),cell=[83794,-18275,0,'explore']
  const d=land.generate(...cell),door=d.doors.find(o=>o.id===id)
  const box=d.containers.find(o=>o.id===id+'/post'),eye=add(box.p,door.out,1.075)
  assert.deepEqual(land.generate(...cell,'near'),d.near)
  assert.deepEqual(land.generate(...cell,'coarse').base,d.base)
  const g=new Game({seed,p:eye,centre:eye,town:'清陵',yaw:0},{mode:'explore'})
  g.integrate(d)
  const key='83794:-18275/5oce8t,-18kcy6/5oce7w,-18kcws'
  restoreBreaks({breaks:new Map([[key,281]])},d)
  const [rail]=d.solids.filter(s=>s.snapped)
  assert.ok(dist(rail.a,box.p)<.281)
  const [, ,start,count]=rail.span,expected=d.base.indices.slice()
  const t={d,base:{geometry:geometry(d.base)}}
  syncBreaks(t)
  expected.fill(0,start,start+count)
  assert.ok(start>0&&count>0)
  assert.deepEqual(t.base.geometry.index.array,expected)
  const mid=add(rail.a,door.u,1.943)
  for(const s of [-1,1]){
    const a=add(mid,door.out,s),b=add(mid,door.out,-s)
    assert.ok(dist(g.space.move(a,sub(b,a),g.space.height(a),.34),b)<.001)
  }
  g.p=eye
  g.y=g.space.height(eye)
  g.camYaw=heading(sub(box.p,eye))
  g.pitch=Math.atan2(g.y+1.23-box.y,dist(eye,box.p))
  g.updateContext()
  assert.ok(withinReach(g,box))
  assert.equal(offeredChoice(g)?.item,box)
  assert.ok(d.labels.some(l=>l.text==='26'&&l.style===null))
})
