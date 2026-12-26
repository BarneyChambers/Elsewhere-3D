import assert from 'node:assert/strict'
import test from 'node:test'
import {isDeepStrictEqual} from 'node:util'
import {basis,centerBox,dir} from '../src/geo.js'
import {Batch,BatchLayout,STRIDE,T} from '../src/mesh.js'
import {buildBranch,works} from '../src/underworld-branch.js'
import {serviceSigns} from '../src/underworld-works.js'
import {installMachine} from '../src/underworld-machinery.js'
import {undergroundSigns} from '../src/underworld-signs.js'

function compound(type,lang,side,depth){
  const origin=[38,45],frame=basis(origin,dir(.61)),q=(x,z)=>frame(x,side*z)
  const id='line/bore1',portals=[{p:origin,y:24},{p:q(52,0),y:22}]
  const branch={id:id+'/branch',i:1,depth,type,portals,code:'F-09',side}
  const tile={box:centerBox(origin,170),district:lang&&{lang},owns:()=>true,
    base:new BatchLayout(origin),near:new BatchLayout(origin),underground:[],fixtures:[],lights:[],
    spawns:[],solids:[],containers:[],vehicles:[],addresses:[],letters:[],
    label(p,u,y,w,h,text,...ink){
      this.addresses.push([p,u,y,w,h,...ink])
      this.letters.push(text)
    },
    solid(...args){this.solids.push(args)},
    obstacle(...args){this.solids.push(args)},
    loot(...args){this.containers.push(args)}
  }
  buildBranch(tile,{p:[q(-26,0),q(78,0)],underworld:{id,branch}})
  return tile
}

const scripts={ar:/[ء-ي]/u,ru:/[А-ЯЁ]/u,zh:/\p{Script=Han}/u}
const references=l=>l.match(/[↑↓]|[A-Z]-\d+|B\d+|−?\d+(?: m)?/g)
for(const [i,type] of Object.keys(works).entries())test(type+' · service signs retain every surveyed code and approach',()=>{
  const side=i%2?-1:1,depth=16+8*(i%4),english=compound(type,null,side,depth)
  assert(english.letters.includes(works[type][0]))
  assert(english.letters.includes('STAFF ONLY   /   F-09'))
  assert(english.letters.includes('F-09  MED'))
  assert(english.underground.every(f=>f.site===works[type][0]))
  assert.equal(english.containers.length,4)
  const military=type==='military'?true:undefined
  assert.equal(english.vehicles.length,military?2:0)
  assert(english.spawns.length>0&&english.spawns.every(s=>s.military===military))
  assert(english.underground.every(f=>f.military===military))
  if(military){
    assert(english.letters.includes('BARRACKS   /   01')&&english.letters.includes('RADIO   /   02'))
    assert(english.base.indices.length/3<24000&&english.near.indices.length/3<13000)
    assert(english.lights.length<=72)
  }
  for(const [lang,script] of Object.entries(scripts)){
    const tile=compound(type,lang,side,depth),{letters}=tile
    const terms=serviceSigns[lang],guide=undergroundSigns[lang]
    const [name,section,store]=terms.sites[type]
    for(const field of ['addresses','underground','metroDoors','solids','containers','fixtures','vehicles','lights','spawns'])
      assert(isDeepStrictEqual(tile[field],english[field]),lang+' '+field)
    for(const key of ['base','near']){
      assert.equal(tile[key].n,english[key].n)
      assert.equal(tile[key].indices.length,english[key].indices.length)
    }
    assert(letters.includes(guide.rooms.staff+'   /   F-09'))
    assert(letters.includes(name)&&letters.includes(section+'    ↓'))
    const ltr=lang==='ar'?'\u200e':''
    assert(letters.includes('↓    '+store+'   '+ltr+'−'+depth+' m'))
    assert(letters.includes(terms.stairs+'    /    '+ltr+'26 m'))
    assert(letters.includes('↑    '+guide.exit))
    for(const mark of Object.values(terms.marks))assert(letters.includes('F-09  '+mark))
    for(const [j,text] of letters.entries()){
      assert.deepEqual(references(text),references(english.letters[j]),text)
      if(/[A-Z]{2}/.test(english.letters[j]))assert.match(text,script)
      assert.doesNotMatch(text,/[A-Z]{2}|undefined/)
    }
    if(type==='bunker'){
      assert(letters.includes(terms.dorm+'   /   24'))
      assert(letters.includes(terms.kitchen)&&letters.includes(terms.radio))
      assert(letters.includes(terms.water+'   /   '+terms.air))
      assert(tile.underground.some(f=>f.planName==='Dormitory'))
      assert(tile.metroDoors.some(d=>d.name==='F-09   EMERGENCY SHELTER'))
    }
  }
})

test('bunk lockers and goods shelves use the line’s paper stock across a district boundary',()=>{
  for(const type of ['bunker','depot']){
    const fit=lang=>{
      const tile={district:{lang:'en'},base:new BatchLayout(),near:new Batch()}
      installMachine(tile,{type,id:'line',depth:32},[0,0],-34,dir(.18),'bay',2,lang)
      return tile.near.bake()
    }
    const en=fit('en'),ar=fit('ar')
    assert(isDeepStrictEqual(ar.indices,en.indices))
    assert.equal(ar.data.length,en.data.length)
    let paper=0
    for(let i=0;i<ar.data.length;i+=STRIDE){
      if(ar.data[i+8]!==T.paper)continue
      assert.equal(ar.data[i+7],Math.fround(.18+.463*en.data[i+7]))
      ar.data[i+7]=en.data[i+7]
      paper++
    }
    assert(paper>=4)
    assert(isDeepStrictEqual(ar.data,en.data))
  }
})

test('signals equipment fits its collision bay and all six monitors face the blast door',()=>{
  const limits={servers:[5,3.5,4.4],ordnance:[3.5,1.8,2.4],
    bunk:[3.5,1.8,2.4],watch:[8.4,.96,4.16]}
  for(const [zone,[w,d,h]] of Object.entries(limits))for(const index of [0,1]){
    const tile={base:new Batch(),near:new Batch()}
    installMachine(tile,{type:'military',id:'signals',depth:40},[0,0],-40,[1,0],zone,index,'en')
    for(const mesh of [tile.base,tile.near]){
      const {data}=mesh.bake()
      assert(data.length>0&&data.every(Number.isFinite))
      let screens=0
      for(let i=0;i<data.length;i+=STRIDE){
        assert(Math.abs(data[i])<=w/2+.001&&Math.abs(data[i+2])<=d/2+.001,zone)
        assert(data[i+1]>=-40&&data[i+1]<=-40+h+.001,zone)
        if(zone==='watch'&&data[i+8]===T.display){
          assert(data[i+5]<-.99)
          screens++
        }
      }
      if(zone==='watch'&&mesh===tile.base)assert.equal(screens,6*4)
    }
  }
})
