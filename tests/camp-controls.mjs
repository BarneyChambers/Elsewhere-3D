import assert from 'node:assert/strict'
import {dist,heading,sub} from '../src/geo.js'
import {inventory} from '../src/inventory.js'
import {installPanelClicks} from '../src/panel-command.js'
import {panel} from '../src/panels.js'
import {interactionStep} from '../src/interaction.js'
import {keyAction,action,openSource,pendingPanel} from '../src/server-actions.js'
import {vicinity} from '../src/vicinity.js'
import {input} from './fixture.mjs'

const source='drop/camp-kit'
const kit=g=>g.drops.find(f=>f.id===source)

export function searchCamp(g){
  const target=kit(g)
  // The kit starts directly under the actor. Step out and face it.
  for(let i=0;i<12;i++)g.walk({...input,w:true},1/30)
  for(let i=0;i<10;i++)g.walk(input,1/30)
  g.camYaw=heading(sub(target.p,g.p))
  g.pitch=Math.atan2(g.y+1.23-(target.y+.28),dist(g.p,target.p))
  g.updateContext()
  assert.equal(g.prompt?.action,'search')
  assert.equal(g.prompt.item,target)
  assert.ok(action(g,keyAction('KeyE')))
  for(let i=0;i<150&&!openSource(g);i++)interactionStep(g,input,1/30)
  assert.equal(openSource(g),target)
  const {data}=pendingPanel(g)
  assert.equal(data.id,source)
  return data
}

// Register the same delegated listener as App. Only the document and focus
// target are local adapters, built from the button the real panel rendered.
function clickSearch(app,markup,route){
  const tag=markup.match(/<button\b[^>]*>/g).find(t=>t.includes('data-do="'+route+'"'))
  assert.ok(tag,route)
  assert.doesNotMatch(tag,/\sdisabled\b/)
  const b={
    dataset:{do:tag.match(/data-do="([^"]+)"/)[1]},
    getAttribute(name){return tag.split(name+'="')[1]?.split('"')[0]??null},
    closest(selector){if(selector==='[data-do]')return this},
    focus(){document.activeElement=this}
  }
  class Tap extends Event{get target(){return b}}
  installPanelClicks(app)
  const event=Object.assign(new Tap('click',{cancelable:true,bubbles:true}),{detail:1,clientX:30,clientY:50})
  assert.equal(document.dispatchEvent(event),false)
  assert.equal(document.activeElement,b)
}

export function pickup(g,route,online,data){
  const prior=Object.getOwnPropertyDescriptor(globalThis,'document')
  const app={game:g,panelId:'pack',online,audio:{unlock(){}},error(e){throw e},
    resume(){this.panelId=null}},note={},messages={}
  let root
  const host={querySelector:()=>root,set innerHTML(html){
    root={html,addEventListener(){},querySelector:()=>({dataset:{}}),querySelectorAll:()=>[],append(){}}
  }}
  try{
    globalThis.document=Object.assign(new EventTarget(),{
      getElementById:id=>id==='panel'?host:id==='packNote'?note:id==='messages'?messages:{}
    })
    if(data){
      app.panelId='loot'
      app.data=data
      panel(app)
      assert.ok(root.html.includes('data-source-id="'+data.id+'"'))
      const prior=g.messages.at(-1)
      clickSearch(app,root.html,route)
      const last=g.messages.at(-1)
      if(last===prior)return
      assert.ok(messages.innerHTML.includes(last.text))
      return last.text
    }
    if(route==='search'){
      g.onPanel=(id,f)=>{app.panelId=id;app.data=f}
      const target=kit(g)
      g.camYaw=heading(sub(target.p,g.p))
      g.pitch=Math.atan2(g.y+1.23-(target.y+.28),dist(g.p,target.p))
      g.updateContext()
      assert.equal(g.prompt?.item,target)
      assert.equal(g.prompt.action,'search')
      g.interact()
      for(let i=0;i<150&&app.panelId!=='loot';i++)interactionStep(g,input,1/30)
      assert.equal(app.panelId,'loot')
      assert.equal(app.data,target)
      panel(app)
      assert.match(root.html,/data-do="take:wall"/)
      assert.doesNotMatch(root.html,/data-do="take:wall"[^>]+disabled/)
      clickSearch(app,root.html,'take:wall')
      assert.doesNotMatch(root.html,/data-do="take:wall"/)
      return
    }
    inventory(app)
    const i=vicinity(g).findIndex(s=>s.f.id===source)
    assert.ok(i>=0)
    const loot=i+':wall'
    assert.ok(root.html.includes('data-source-id="'+source+'"'))
    assert.ok(root.html.includes('data-loot="'+loot+'"'))
    if(route==='bar'||route==='pack'){
      const origin={dataset:{loot},setPointerCapture(){}}
      const target={closest:q=>q.includes('[data-loot]')?origin:null}
      const zone={dataset:{zone:route,key:'2'},classList:{add(){},contains(){return false}}}
      assert.ok(root.html.includes('data-zone="'+route+'"'+(route==='bar'?' data-key="2"':'')))
      document.createElement=()=>({style:{},remove(){}})
      document.elementFromPoint=()=>({closest:q=>q.includes('[data-zone]')?zone:null})
      const e={target,button:0,buttons:1,isPrimary:true,pointerId:1,clientX:20,clientY:22}
      root.onpointerdown(e)
      root.onpointermove({...e,clientX:100})
      root.onpointerup({...e,clientX:100})
    }else{
      const inv=route==='all'?'all':'take:'+loot
      assert.ok(root.html.includes('data-inv="'+inv+'"'))
      const target={dataset:{inv},closest(q){
        if(q==='[data-inv]')return target
        if(q==='[data-source-id]'&&route!=='all')return {dataset:{sourceId:source}}
        return null
      }}
      root.onclick({target,detail:1,timeStamp:100,clientX:30,clientY:50,preventDefault(){}})
    }
    if(online){
      assert.equal(app.packChanged,undefined)
      assert.ok(root.html.includes('data-loot="'+loot+'"'))
      return note.textContent
    }
    assert.equal(app.packChanged,true)
    assert.ok(root.html.includes('data-held="wall"'))
    assert.ok(!root.html.includes('data-loot="'+loot+'"'))
  }finally{
    clearTimeout(app.menuNotice)
    if(prior)Object.defineProperty(globalThis,'document',prior)
    else delete globalThis.document
  }
}
