import test from 'node:test'
import assert from 'node:assert/strict'
import {Box3,Ray,Triangle,Vector3} from 'three'
import {basis} from '../src/geo.js'
import {Batch,BatchLayout,STRIDE,T} from '../src/mesh.js'
import {buildEntrance} from '../src/underworld-entrance.js'
import {railPlatform} from '../src/rail-platform.js'

const p=[0,0],u=[1,0],q=basis(p,u)
const style={colour:0x19716a},line={ref:'U4',colour:'#19716a',name:'Кольцевая'}
function sector(C){
  return {district:{lang:'ru'},box:[-64,-64,64,64],base:new C(),near:new C(),glass:new C(),
    cutouts:[],labels:[],lights:[],solids:[],paths:[],h:([x,z])=>x*.035+z*.024,owns:()=>true,
    solid(...args){this.solids.push(args)},
    label(p,u,y,w,h,text,c,side,style,route){this.labels.push({p,u,y,w,h,text,c,side,style,route})}}
}
function door(C,styleName,lang='ru'){
  const tile=sector(C),s={entry:p,id:'south',style:styleName,year:1986,ground:0,
    lines:[line],platforms:[{line,next:['Озеро','Северная']}],name:'Луговогорье'}
  tile.district.lang=lang
  buildEntrance({tile,s,style,m:tile.base,n:tile.near,light(p,u,y){tile.lights.push({p,y,u})}},q,u)
  return tile
}
function deck(C,layout){
  const tile=sector(C)
  tile.paths.push({boarding:true,tags:{highway:'footway'},p:[[-9,.97],[9,.97]]})
  const calls=[{line:'K1',ref:'К1',direction:'Озеро'},{line:'B2',ref:'В2',direction:'Боровицы'}]
  const f={id:'south',tags:{name:'Ивановка'},railStop:{calls,number:'2',layout,size:14}}
  railPlatform(tile,f,p,u,0)
  return tile
}
function surfaces(tile,layout){
  const triangles=[],points=[]
  for(const key of ['base','near','glass']){
    const b=tile[key],{data,indices}=b.bake()
    assert.equal(layout[key].n,b.n)
    assert.equal(layout[key].indices.length,indices.length)
    assert(data.every(Number.isFinite)&&indices.every(i=>i<b.n))
    for(let j=0;j<indices.length;j+=3){
      const pt=i=>new Vector3().fromArray(data,indices[j+i]*STRIDE)
      triangles.push(new Triangle(pt(0),pt(1),pt(2)))
    }
    for(let i=0;i<data.length;i+=STRIDE)points.push({x:data[i],y:data[i+1],z:data[i+2],t:data[i+8]})
  }
  return {points,triangles}
}

test('the illuminated letter, arch piers and globes leave the complete descending stair open',()=>{
  const stair=new Box3(new Vector3(-1.27,.13,-.49),new Vector3(6,2.01,.49))
  const layouts=new Set()
  for(const style of ['tile','brick','palace','deco','cavern','concrete','steel','glass']){
    const tile=door(Batch,style),{points,triangles}=surfaces(tile,door(BatchLayout,style))
    assert.equal(tile.glass.n,door(BatchLayout,style,'en').glass.n,style+' subsequent window slots')
    assert.equal(tile.cutouts.length,1)
    assert.equal(tile.solids.length,4)
    assert.equal(tile.lights.length,2)
    assert(!triangles.some(t=>stair.intersectsTriangle(t)),style)
    const sign=points.filter(v=>v.t===T.display&&v.x<0)
    assert(sign.length>20&&sign.every(v=>v.y>3.1&&v.y<5.11))
    assert(sign.some(v=>v.z>1.76)&&sign.some(v=>v.z<.24))
    assert(tile.labels.find(l=>l.style.metro==='name').style.routes[0].includes('U4'))
    assert(tile.labels.some(l=>l.text==='↓    ВХОД'))
    layouts.add(points.length)
  }
  assert.equal(layouts.size,4)
})

// Sample near both ends as well as dead centre so a displaced support
// or a trim strip cannot hide part of a line at low viewing angles.
function visible(label,triangles){
  const {p,y,w,h,side}=label
  const hit=new Vector3()
  for(const height of [.53,1.24,1.68])for(const x of [-.47,0,.47])for(const k of [.09,.91]){
    const eye=new Vector3(0,height,side*5.62),target=new Vector3(p[0]+x*w,y+k*h,p[1])
    const ray=new Ray(eye,target.clone().sub(eye).normalize())
    for(const t of triangles)if(ray.intersectTriangle(t.a,t.b,t.c,false,hit)){
      assert(eye.distanceTo(hit)>eye.distanceTo(target)-.001,label.text+' hidden at '+hit.toArray())
    }
  }
}
test('both footway and train faces show full headings above a sloped approach with relocated posts',()=>{
  for(const layout of ['interchange','terminus','through','halt']){
    const tile=deck(Batch,layout),{points,triangles}=surfaces(tile,deck(BatchLayout,layout))
    const wide=layout==='interchange'||layout==='terminus'
    assert.equal(tile.solids.length,layout==='interchange'?4:2)
    assert(tile.solids.every(([a,b,y])=>a[1]===-.78&&tile.h(a)===y))
    assert.equal(points.some(v=>v.t===T.clock),wide)
    assert.equal(tile.lights[0].y,2.98)
    for(const side of [-1,1]){
      const board=tile.labels.filter(l=>l.side===side&&l.style?.metro==='badge')
      assert.equal(board.length,2)
      const title=layout==='interchange'?'2  ·  К1  ·  2 линии':'2  ·  К1  ·  Озеро / Боровицы'
      assert.deepEqual(board.map(l=>l.text),[layout==='halt'?'Ивановка · Ост. пункт':'Ивановка',title])
      assert(board.every(l=>l.route&&l.style.glow&&l.y>2.18&&l.y+l.h<3.07))
      if(wide)assert(board.every(l=>l.h>.69)&&board[0].p[0]*side<0&&board[1].p[0]*side>0)
      for(const l of board)visible(l,triangles)
    }
  }
})
