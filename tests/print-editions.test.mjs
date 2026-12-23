import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {Land} from '../src/tiles.js'
import {Batch,T,STRIDE} from '../src/mesh.js'
import {LabelAtlas,signWidth,signHeight,maxRows} from '../src/label-atlas.js'
import {localEditions,printEditions} from '../src/print-editions.js'
import {mural,poster} from '../src/frontage.js'
import {roadSign} from '../src/roadside.js'
import {branchName} from '../src/regional-signs.js'
import {normal,dir,dot} from '../src/geo.js'

const scripts={zh:/\p{Script=Han}/u,ar:/\p{Script=Arabic}/u,ru:/\p{Script=Cyrillic}/u}
function press(lang){
  const t={district:{lang},labels:[],base:new Batch(),near:new Batch(),
    signPanel(cell,mid,axis,base,w,h,side,style,m){
      assert.equal(side,1)
      m.panel(mid,axis,base,w,h,0xffffff,style.glow?T.neon:T.sign)
    }}
  localEditions(t)
  return t
}
function face(m,side,height){
  const {data}=m.bake()
  let area=0
  const boxes=[]
  for(let k=0;k<data.length;k+=4*STRIDE){
    const [x,y,z]=data.subarray(k,k+3)
    const end=data[k+STRIDE],top=data[k+2*STRIDE+1]
    assert.equal(z,0)
    assert.equal(data[k+5],side)
    assert.ok((end-x)*side>0&&top>y)
    const a=Math.min(x,end),b=Math.max(x,end)
    assert.ok(a>=-1&&b<=1&&y>=0&&top<=height)
    for(const [l,r,u,v] of boxes)assert.ok(a>=r||b<=l||y>=v||top<=u)
    boxes.push([a,b,y,top])
    area+=(b-a)*(top-y)
    if(data[k+8]===T.awning)continue
    for(let p=k;p<k+4*STRIDE;p+=STRIDE)for(const d of [6,7])assert.ok(data[p+d]>=0&&data[p+d]<=1)
  }
  assert.ok(Math.abs(area-2*height)<.00001)
}

test('both sides of all twelve prints keep the full image bounds, facing and assembly offsets',()=>{
  for(const [lang,script] of Object.entries(scripts))for(const wide of [false,true])for(let j=0;j<(wide?8:4);j++){
    const t=press(lang),paint=wide?mural:poster
    paint(t.base,[0,0],[1,0],0,2,j,1)
    paint(t.near,[0,0],[1,0],0,2,j,-1)
    assert.equal(t.base.n,4)
    assert.equal(t.near.n,4)
    printEditions(t)
    assert.equal(t.labels.length,1)
    const [{text,style}]=t.labels
    assert.equal(style.edition,lang)
    for(const s of [style.head||text,style.strap])assert.match(s,script)
    if(wide)assert.equal(text,branchName(lang,j))
    assert.equal(!!style.cycle,wide&&j===2)
    face(t.base,1,wide?1:3)
    face(t.near,-1,wide?1:3)
  }
})

test('wayfinding has precedence on a full sheet, undecorated paper still fills the board',()=>{
  const t=press('ar'),a=t.labelAtlas=new LabelAtlas(t.labels)
  for(let j=0;j<maxRows*signWidth/(signHeight*8);j++)assert.ok(a.place('→ '+j,0,8,null,true))
  const n=t.labels.length
  mural(t.near,[0,0],[1,0],0,2,7)
  printEditions(t)
  face(t.near,1,1)
  assert.equal(t.labels.length,n)
  assert.equal(a.omitted,1)
  assert.equal(a.criticalOmitted,0)
  const en=press('en')
  poster(en.base,[0,0],[1,0],0,2,2)
  printEditions(en)
  assert.equal(en.base.n,4)
  assert.equal(en.base.bake().data[8],T.bill)
  assert.equal(en.labels.length,0)
})

test('roadside posters clear the backboard and both support poles on each side',()=>{
  const t=Object.assign(press('en'),{seed:12,blocks:[{box:[3,3,6,6]}],stations:[],lampPoints:[],scenery:[],solids:[],shadows:[],
    roadSpace:()=>true,h:()=>0,solid(){},owns:()=>true})
  const r=Object.assign(a=>a?1.52:.4,{pick:a=>a[0]})
  roadSign(t,{tags:{highway:'residential'}},()=>[0,0],8,[1,0],'poster',r)
  const {data}=t.base.bake(),v=normal(dir(.327)),faces=[]
  let depth=0
  for(let k=0;k<data.length;k+=STRIDE){
    const d=dot([data[k],data[k+2]],v)
    if(data[k+8]===T.bill)faces.push(d)
    else if(data[k+8]===T.wood||data[k+1]<0)depth=Math.max(depth,Math.abs(d))
  }
  assert.ok(depth>.06)
  assert.equal(faces.filter(d=>d>depth).length,4)
  assert.equal(faces.filter(d=>d< -depth).length,4)
})

test('district signs replay identically on a full load and a streamed approach',()=>{
  for(const [seed,i,j,lang] of [['Salt-1XQQGTC',-190511,35898,'zh'],['Salt-1XQQGTC',145152,70014,'ru'],['Elsewhere',153411,-73987,'ar']]){
    const land=new Land(new World(seed,{cacheScale:.15}))
    const gen=pass=>land.generate(i,j,0,'explore',pass)
    const all=gen(),coarse=gen('coarse'),near=gen('near')
    assert.ok(all.labels.some(l=>l.style?.edition===lang))
    assert.ok(!all.omittedDirections)
    assert.deepEqual(coarse.labels,all.labels)
    assert.deepEqual(coarse.detailLayout,[near.data.length/STRIDE,near.indices.length])
    for(const k of ['data','indices']){
      assert.ok(Buffer.from(coarse.base[k].buffer).equals(Buffer.from(all.base[k].buffer)))
      assert.ok(Buffer.from(near[k].buffer).equals(Buffer.from(all.near[k].buffer)))
    }
  }
})
