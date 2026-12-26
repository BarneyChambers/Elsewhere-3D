import assert from 'node:assert/strict'
import test from 'node:test'
import {readWorldSave,saveWorld} from '../Elsewhere/src/saves.js'
import {World} from '../Elsewhere/src/world.js'
import {journalPoint} from '../src/finds.js'
import {add,dist,unit,sub} from '../src/geo.js'
import {choiceKey,choiceIntent} from '../src/interaction-choice.js'
import {findsPanel} from '../src/journal-panel.js'
import {bindings} from '../src/key-bindings.js'
import {Batch,STRIDE} from '../src/mesh.js'
import {action,keyAction} from '../src/server-actions.js'
import {validateSurvivor} from '../src/survivor-save.js'
import {interactionView} from '../src/targeting.js'
import {bindTrailBook,trailBook,trailMenu,trailSurvey} from '../src/letterbox/book.js'
import {angle,reading} from '../src/letterbox/chart.js'
import {boxObjects,drawBox} from '../src/letterbox/mesh.js'
import {command,contact,offerBox} from '../src/letterbox/play.js'
import {prints,stores} from '../src/letterbox/prints.js'
import {hasReply} from '../src/letterbox/records.js'
import {traceTrail,triangle} from '../src/letterbox/route.js'
import {currentSheet} from '../src/letterbox/sites.js'
import {closing,pages,replies} from '../src/letterbox/stories.js'
import {complete,face,field,order,start,submit,wire} from './letterbox-fixture.mjs'

const props=g=>{const result=[];boxObjects(g,result);return result}
const stale=(g,msg)=>assert.equal(action(g,msg),false)

test('dry outdoor starts are optional and never override a local bike, a survey or the main objective',()=>{
  const g=field(),{sheet}=currentSheet(g),before=wire(g.objective())
  assert.ok(sheet)
  assert.match(trailSurvey(g,{p:[0,42]}),/data-do="boxOpen"/)
  assert.equal(trailSurvey(g,{p:[500,500]}),'')
  const request=order(g,'start',sheet.key)
  for(const flag of ['pilot','flight','room','support','swimming','descent','interaction','placement','seat','trainTrip','passenger']){
    g[flag]=true
    assert.equal(currentSheet(g).sheet,undefined,flag)
    assert.equal(trailSurvey(g,{p:g.p}),'',flag)
    stale(g,request)
    g[flag]=null
  }
  assert.equal(g.trailBoxes,undefined)
  const {red}=start(g)
  assert.deepEqual(wire(g.objective()),before)
  stale(g,request)
  face(g,'red')
  const only=[{action:'car',item:{p:red.p},tier:4}]
  offerBox(g,interactionView(g),only)
  assert.equal(only.length,1)
  only[0].tier=2
  offerBox(g,interactionView(g),only)
  assert.equal(only[1]?.tier,4)
  assert.equal(only[0].action,'car')
  assert.equal(trailBook({...g,mode:'horde'}),'')
})

test('the first bearing gives cross-track information but no destination pin or distant tin',()=>{
  const g=field(),job=start(g)
  assert.ok(triangle(job.red,job.blue,job.tin))
  assert.deepEqual(props(g).map(p=>p.k),['red','blue'])
  assert.deepEqual(journalPoint(g,'box.1.red'),job.red.p)
  assert.equal(journalPoint(g,'box.1.tin'),null)
  assert.equal(journalPoint(g,'box.1.constructor'),null)
  assert.equal(journalPoint(g,'box.0.red'),null)
  const p=journalPoint(g,'box.1.origin');p[0]++
  assert.equal(job.origin.p[0],0)
  g.p=job.tin.p
  assert.equal(contact(g,'tin'),undefined)
  stale(g,order(g,'pack','tin'))
  const events=[]
  g.onPanel=(id,data)=>events.push({id,...data})
  face(g,'blue')
  const offer=g.prompt,key=keyAction('KeyE',false,choiceIntent(g))
  assert.equal(offer.action,'letterbox')
  assert.equal(choiceKey(offer),choiceKey({...offer,label:'other language'}))
  assert.ok(action(g,key))
  assert.deepEqual(events,[{id:'journal',group:'Finds',letterbox:'blue'}])
  stale(g,key)
  assert.equal(g.trailBoxes.job.mask,2)
  assert.equal(journalPoint(g,'box.2.tin'),null)
  assert.ok(props(g).every(p=>p.k!=='tin'))
  const html=findsPanel(g,events[0])
  assert.match(html,/From the sign to the tin/)
  assert.doesNotMatch(html,/box\.2\.tin/)
  assert.ok(html.includes(pages[0].blue))
  assert.ok(!html.includes(pages[0].red)&&!html.includes(pages[0].letter))
  assert.equal(angle(Math.PI*1.5),'270° W')
  assert.equal(angle(-.0001),'000° N')
  assert.equal(reading({p:[4,-12]},[0,0],[0,-34],true),'000° N · 30–40 m<br>12 m along · 4 m right')
  assert.equal(reading({p:[-4,1]},[0,0],[0,-34],true),'000° N · 30–40 m<br>1 m behind the sign · 4 m left')
  const u=unit(sub(job.blue.p,job.tin.p))
  g.p=add(job.tin.p,u,11.99)
  assert.equal(props(g).find(f=>f.k==='tin')?.state,'sealed')
  g.p=add(job.tin.p,u,12.01)
  assert.ok(!props(g).some(f=>f.k==='tin'))
  const stock=stores(job.kind),bag={...g.bag}
  face(g,'tin')
  assert.ok(action(g,keyAction('KeyE',false,choiceIntent(g))))
  assert.equal(events.at(-1).letterbox,'tin')
  const take=order(g,'pack','tin')
  assert.ok(action(g,take))
  stale(g,take)
  for(const [k,n] of Object.entries(stock))assert.equal(g.bag[k],(bag[k]||0)+n)
  assert.ok(g.skills.forage>=5)
  assert.equal(g.trailBoxes.pages[0].mask,2)
  assert.equal(g.trailBoxes.job,undefined)
  assert.ok(findsPanel(g).includes(pages[0].letter))
  assert.deepEqual(journalPoint(g,'box.3.0'),job.tin.p)
  assert.deepEqual(props(g).map(p=>p.state),['read'])
})

test('reading both signs gives a recoverable walk, a printable chart and a capacity-safe choice',()=>{
  const g=field(),app={game:g,panelId:'journal',group:'Finds'},old=bindings.map
  let renders=0
  const panel=()=>renders++
  try{
    assert.ok(bindings.assign('use',0,'F9',true).ok)
    const job=start(g)
    assert.match(findsPanel(g),/Press F9/)
    trailMenu(app,panel,'boxWalk','red')
    const trace=app.letterView.walk.result
    assert.ok(trace.points.length>5&&trace.metres>10)
    assert.ok(dist(trace.points.at(-1),job.red.p)<1.6)
    assert.match(findsPanel(g,{},app.letterView),/class="boxProfile"/)
    trailMenu(app,panel,'boxWalk','tin')
    assert.equal(renders,1)
    face(g,'red')
    trailMenu(app,panel,'letterbox',command(g,'read','red'))
    assert.equal(app.letterView.walk,undefined)
    submit(g,'read','blue')
    assert.deepEqual(journalPoint(g,'box.3.tin'),job.tin.p)
    assert.match(findsPanel(g),/box\.3\.tin/)
    assert.ok(traceTrail(g,job.tin)?.points)
    face(g,'tin')
    g.bag.scrap=999
    const before=wire(g.snapshot())
    assert.match(findsPanel(g),/Weight limit reached/)
    stale(g,order(g,'pack','tin'))
    assert.deepEqual(wire(g.snapshot()).trailBoxes,before.trailBoxes)
    assert.deepEqual(g.bag,before.bag)
    submit(g,'leave','tin')
    assert.deepEqual(g.bag,before.bag)
    assert.ok(g.skills.fitness>=5&&g.skills[prints[job.kind].skill]>=7)
    assert.equal(g.trailBoxes.pages[0].mask,3)
  }finally{bindings.commit(old)}
})

test('every stage survives a native save. Nine stamped letters resolve the serial and open three return walks',async()=>{
  let g=field()
  const world=new World(g.seed)
  async function reload(){
    const before=wire(g.snapshot())
    const {progress,seed}=await readWorldSave(await saveWorld(world,{progress:before}))
    g=field(validateSurvivor(progress,seed))
    assert.deepEqual(g.trailBoxes,before.trailBoxes)
  }
  for(let i=0;i<9;i++){
    if(i===0){
      start(g)
      await reload()
      submit(g,'read','red')
      await reload()
      submit(g,'read','blue')
      await reload()
      submit(g,'leave','tin')
    }else complete(g,i,i%2?'blue':'red')
    await reload()
    assert.equal(g.trailBoxes.pages.length,i+1)
    assert.equal(currentSheet(g).sheet,undefined)
    assert.ok(findsPanel(g).includes(pages[i].letter))
    assert.equal(hasReply(g.trailBoxes,i),false)
    if(i%3===2){
      const first=i-2,second=i-1
      assert.ok(hasReply(g.trailBoxes,first)&&hasReply(g.trailBoxes,second))
      stale(g,order(g,'leave',first))
      const k=i===5?first:second,choice=i===2?'pack':'leave'
      face(g,k)
      assert.equal(props(g)[0].state,'reply')
      assert.ok(findsPanel(g).includes('One reply is waiting'))
      const claim=order(g,choice,k)
      if(i===2){
        g.bag.scrap=999
        stale(g,claim)
        assert.ok(hasReply(g.trailBoxes,k))
        delete g.bag.scrap
      }
      assert.ok(action(g,claim))
      stale(g,claim)
      assert.ok(!hasReply(g.trailBoxes,first)&&!hasReply(g.trailBoxes,second))
      await reload()
      assert.ok(findsPanel(g).includes(replies[Math.floor(i/3)].note))
      if(i===2)assert.ok(g.bag[replies[0].stock])
      for(const j of [first,second]){
        face(g,j)
        stale(g,order(g,'leave',j))
      }
    }
  }
  const b=g.trailBoxes
  assert.equal(b.pages.filter(p=>p.reply).length,3)
  assert.match(closing(b.pages),/keepers’ bench/)
  assert.match(closing(b.pages.map((p,i)=>i<4?p:{...p,choice:'pack'})),/round trip/)
  assert.match(closing(b.pages.map(p=>({...p,choice:'pack'}))),/long crossing/)
  assert.match(findsPanel(g),/Replies 3\/3/)
  assert.match(findsPanel(g),/The tenth mark/)
  stale(g,order(g,'start',0))
  assert.ok(!findsPanel(g).includes('Take a trail slip'))
})

test('wet ground, another floor and a blocked sightline cancel contact. Returning the slip preserves earned pages',()=>{
  const g=field()
  complete(g,0)
  const job=start(g,1),before=wire(g.trailBoxes.pages),bag=wire(g.bag),skills=wire(g.skills)
  face(g,'blue')
  const msg=order(g,'read','blue'),s=g.space
  for(const [k,v] of [['water',true],['room',{id:'Upper'}],['cast',.6],['solid',true],['ground',4]]){
    const original=s[k]
    s[k]=()=>v
    stale(g,msg)
    if(k!=='cast')assert.ok(!props(g).some(p=>p.k==='blue'))
    s[k]=original
  }
  submit(g,'read','blue')
  stale(g,order(g,'discard',0))
  assert.ok(action(g,order(g,'discard',job.key)))
  assert.deepEqual(g.trailBoxes.pages,before)
  assert.deepEqual(g.bag,bag)
  assert.deepEqual(g.skills,skills)
  assert.equal(g.trailBoxes.job,undefined)
  const replacement=start(g,1)
  assert.deepEqual(replacement,job)
  face(g,'blue')
  stale(g,msg)
})

test('the return sheet groups actual letters, only traces reachable tins and never pays out from the chart',()=>{
  const g=field()
  for(let i=0;i<3;i++)complete(g,i)
  const app={game:g,letterView:{}},b=g.trailBoxes
  const page=b.pages[1],saved=wire(b),key='return.'+b.revision+'.1'
  const html=()=>trailBook(g,{},app.letterView)
  assert.ok(html().includes('Return map · letters 1–3'))
  assert.ok(html().includes('Replies waiting · 1'))
  assert.ok(!html().includes('Trace return to 2'))
  let rendered=0
  const click=k=>trailMenu(app,()=>rendered++,'boxWalk',k)
  click(key)
  assert.equal(rendered,0)
  g.p=add(page.tin.p,unit(sub(page.origin.p,page.tin.p)),14)
  g.y=0;g.updateContext()
  assert.ok(html().includes('Trace return to 2'))
  click(key)
  assert.equal(rendered,1)
  assert.ok(html().includes('Return walk to tin 2'))
  assert.ok(html().includes('boxProfile'))
  assert.ok(!html().includes('NaN'))
  assert.deepEqual(g.trailBoxes,saved)
  click(key)
  assert.ok(!html().includes('Return walk to tin 2'))
  assert.ok(html().includes('in straight lines'))
  submit(g,'leave','1')
  click(key)
  assert.equal(rendered,2)
  assert.ok(html().includes('Collected here'))
  assert.ok(!html().includes('Replies waiting'))
})

test('physical sign and mail geometry are finite and their silhouette changes after a punch or reply',()=>{
  function geometry(k,state){
    const m=new Batch()
    drawBox(m,{k,state})
    assert.ok(m.n>200&&m.indices.length>600)
    assert.ok(m.indices.every(i=>i>=0&&i<m.n))
    assert.ok(m.data.subarray(0,m.n*STRIDE).every(Number.isFinite))
    return m.n
  }
  for(const k of ['red','blue'])assert.ok(geometry(k,'punched')>geometry(k,'new'))
  assert.ok(geometry('tin','reply')>geometry('tin','sealed'))
})

test('tapping a replacement control twice and holding the confirm key cannot spend a stamp',()=>{
  const g=field(),app={game:g},book={isConnected:true,querySelector:()=>null}
  bindTrailBook(app,{querySelector:()=>book})
  let blocked=0
  const press={target:{closest:()=>true},preventDefault:()=>blocked++,stopPropagation(){},clientX:4,clientY:2,detail:1}
  book.onclick({...press,timeStamp:60})
  book.onclick({...press,timeStamp:230})
  book.onkeydown({...press,repeat:true,code:'Space'})
  assert.equal(blocked,2)
})
