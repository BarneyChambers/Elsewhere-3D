import {test} from 'node:test'
import assert from 'node:assert/strict'
import {BufferAttribute} from 'three'
import {validDNA} from '../src/dna-format.mjs'
import {generateDNA,encodeDNA,decodeDNA,varyDNA,profiles,changeBuild,fields,groups} from '../src/wardrobe/dna.js'
import {buildFields,bodyTypes,physique} from '../src/wardrobe/physique.js'
import {pursuitStyle} from '../src/infected-motion.js'
import {peerAppearance,visibleWardrobe,appearanceCode,readAppearance} from '../src/wardrobe/gameplay.js'
import {identity,parseSurvivor} from '../src/wardrobe/identity.js'
import {features} from '../src/wardrobe/portrait.js'
import {target,applyTarget} from '../src/wardrobe/morph.js'
import {packPeer,unpackPeer} from '../src/peer-wire.js'

test('a profile includes its rig, with an explicit fallback for a bare DNA code',()=>{
  const dna=generateDNA(47),rigs=['hiker','fisherman']
  assert.deepEqual(parseSurvivor('hiker.'+dna,'fisherman',rigs),{outfit:'hiker',dna})
  assert.equal(parseSurvivor(dna,'fisherman',rigs).outfit,'fisherman')
  assert.equal(parseSurvivor('other.'+dna,'hiker',rigs),null)
  assert.equal(parseSurvivor('hiker..'+dna,'hiker',rigs),null)
})

test('underwear is reversible across profile export, build changes, infection and equipment',()=>{
  const original='A0000002feM8KEjYDXUHFUYf5VL4fYMPnMStZJKiaNlHdkRBKTjXe'
  assert.equal(generateDNA(47),original)
  const data=decodeDNA(original),mode=fields.indexOf('Underwear'),breast=fields.indexOf('Breast')
  assert.deepEqual(groups.Build.slice(0,3).map(i=>fields[i]),['Breast','Waist','Hip'])
  assert.equal(data.values[breast],32)
  assert.equal(data.values[mode],0)
  assert.equal(encodeDNA(data),original)
  data.values[mode]=1
  const code=encodeDNA(data)
  assert(validDNA(code))
  const profile=parseSurvivor('female-mechanic.'+code,'hiker',['hiker','female-mechanic'])
  assert.equal(profile.dna,code)
  assert.deepEqual(decodeDNA(code),data)
  const {state}=identity(code),game={equip:{feet:'boots'}}
  const withBoots=visibleWardrobe(game,state)
  assert.deepEqual(withBoots.items.map(g=>g.id),['workBoots'])
  assert.deepEqual(readAppearance(appearanceCode(withBoots)),withBoots)
  delete game.equip.feet
  assert.equal(visibleWardrobe(game,state),state)
  assert.deepEqual(readAppearance(appearanceCode(state)).items,[])
  assert.deepEqual(identity(code,5).state.items,[])
  assert.equal(identity(code,5).state.stage,5)
  assert.equal(identity(code).state.preset,identity(original).state.preset)
  assert.equal(decodeDNA(changeBuild(code,'Heavy')).values[mode],1)
  const reroll=varyDNA(code,8,'Heavy',fields.map((_,i)=>i),new Set(),1)
  assert.equal(decodeDNA(reroll).values[mode],1)
  data.values[mode]=0
  assert.equal(encodeDNA(data),original)
  assert.deepEqual(identity(encodeDNA(data)),identity(original))
  for(const invalid of [code.slice(0,-1),code.slice(0,-1)+'2',code+'0','C'+code.slice(1)]){
    assert.equal(validDNA(invalid),false)
    assert.throws(()=>decodeDNA(invalid))
  }
})

test('breast projection, waist and hip can be edited independently without changing the rib cage',()=>{
  const data=decodeDNA(generateDNA(3,'Athlete'))
  const sample=(field,val)=>{
    const {seed,values}=structuredClone(data)
    values[fields.indexOf(field)]=val
    const {traits}=identity(encodeDNA({seed,values}))
    return physique(seed,true,traits)
  }
  for(const [name,attribute] of [['Breast','bust'],['Waist','waist'],['Hip','hip']]){
    const low=sample(name,0),mid=sample(name,32),high=sample(name,63)
    assert(low[attribute]<mid[attribute]&&mid[attribute]<high[attribute],name)
    for(const other of ['bust','waist','hip','chest','rib','neck','shoulder']){
      if(other!==attribute)assert.equal(low[other],high[other],other)
    }
  }
})

test('deterioration favours uneven motion without changing already uneven walkers',()=>{
  let recent=0,late=0
  for(let seed=0;seed<10000;seed++){
    const a=pursuitStyle(seed,0),b=pursuitStyle(seed,5)
    if(a===1){recent++;assert.equal(b,1)}
    if(b===1)late++
  }
  assert(recent>1500&&recent<2500)
  assert(late>5000&&late<6000)
})

test('10k deterministic profiles survive encoding, infection and equipment changes',()=>{
  const seen=new Set(),names=Object.keys(profiles)
  for(let i=0;i<10000;i++){
    const profile=names[i%names.length],code=generateDNA(i,profile)
    assert.equal(generateDNA(i,profile),code)
    assert.equal(encodeDNA(decodeDNA(code)),code)
    const {state,traits}=identity(code)
    const base=features(state,!!(i%2),traits)
    const after=features({...state,stage:i%6,preset:13},!!(i%2),traits)
    assert.deepEqual(after.physique,base.physique)
    assert.equal(after.age,base.age)
    assert.equal(after.eyesApart,base.eyesApart)
    assert.ok(after.loss>0&&base.loss===0)
    seen.add(traits.join())
  }
  assert.equal(seen.size,10000)
})
test('reject noncanonical, unknown, truncated and oversized definitions',()=>{
  const code=generateDNA(42)
  for(const value of [null,[],{},123,code+'0',code.slice(1),'B'+code.slice(1),code.slice(0,-1)+'!',code+'\n']){
    assert.equal(validDNA(value),false)
    assert.throws(()=>decodeDNA(value))
  }
  assert.throws(()=>encodeDNA({seed:1,values:new Array(44)}))
  const locked=varyDNA(code,7,'Lean',[0,1],new Set([1]),1)
  assert.deepEqual(decodeDNA(locked).values.slice(1),decodeDNA(code).values.slice(1))
  assert.equal(varyDNA(code,7,'Heavy',[0,37],new Set(),0),code)
})
test('sparse field moves only support and transforms normals by inverse transpose',()=>{
  const attr=a=>new BufferAttribute(new Float32Array(a),3)
  const position=attr([0,0,0,.5,0,0,1,0,0]),normal=attr([0,1,0,0,1,0,0,1,0])
  const field=target(position,[0,0,0],[1,1,1],[0,.2,0])
  assert.deepEqual([...field.indices],[0,1])
  assert.throws(()=>applyTarget({position,normal},field,NaN))
  applyTarget({position,normal},field,-.5)
  assert.ok(Math.abs(position.getY(0)+.1)<1e-6)
  assert.ok(Math.abs(position.getY(1)+.05625)<.000002)
  assert.equal(position.getY(2),0)
  assert.ok(Math.abs(normal.getX(1)+.15*normal.getY(1))<.00001)
})
test('identity travels with first profile and survives a movement-only row',()=>{
  const dna=generateDNA(77),peer={role:'guest',epoch:1,p:[0,0],velocity:[0,0],dna}
  const previous={},first=packPeer(peer,previous,false),next=packPeer(peer,previous,false)
  assert.ok(!JSON.stringify(next).includes(dna))
  let last=unpackPeer(next,2,3,unpackPeer(first,1,2))
  assert.equal(last.dna,dna)
  for(const [key,action] of Object.entries({
    vault:{kind:'vault'},seat:{phase:'idle',seat:{depth:.66,y:.46}},rideBoard:{id:'bus',side:-1}
  })){
    const row=packPeer({...peer,[key]:action},previous,false)
    assert.ok(!JSON.stringify(row).includes(dna))
    last=unpackPeer(row,last.seq+1,last.stamp+1,last)
    assert.equal(last.dna,dna)
    assert.deepEqual(last[key],action)
  }
})

test('changing build preserves the seed, all other fields and locked proportions',()=>{
  const builds=Object.keys(bodyTypes),locks=new Set([26,30,42])
  assert.equal(buildFields.length,8)
  assert.equal(new Set(buildFields).size,8)
  for(const seed of [0,1345,0xffffffff]){
    const code=generateDNA(seed),before=decodeDNA(code)
    for(const build of builds){
      for(const locked of [new Set(),locks]){
        const value=changeBuild(code,build,locked),after=decodeDNA(value)
        assert.equal(after.seed,before.seed)
        assert.equal(value.length,code.length)
        assert.equal(changeBuild(value,build,locked),value)
        after.values.forEach((v,i)=>{
          const at=buildFields.indexOf(i)
          assert.equal(v,at<0||locked.has(i)?before.values[i]:bodyTypes[build][at])
        })
        if(!locked.size)for(const female of [true,false]){
          assert.deepEqual(physique(seed,female,after.values),physique(seed,female,undefined,build))
        }
      }
    }
    assert.throws(()=>changeBuild(code,'constructor'),/Unknown physique/)
  }
})

test('a relayed recovered garment retains the survivor’s other customised clothing',()=>{
  const g={dna:generateDNA(45),equip:{legs:'found_jeans'}}
  const expected=visibleWardrobe(g,identity(g.dna).state)
  assert.deepEqual(readAppearance(peerAppearance(g)),expected)
  assert(expected.items.some(i=>i.id==='jeans'))
  assert(expected.items.some(i=>i.id==='hawaiian'))
})
