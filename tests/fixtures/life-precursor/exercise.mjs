export async function exercise(seed,load,assert,files,release) {
  const {chooseRoutine}=load('src/world-depth/life/contract.js')
  const {advanceCalendar}=load('src/world-depth/clock/contract.js')
  const copy=x=>JSON.parse(JSON.stringify(x))
  assert.equal(release.pin,release.atlas)
  assert.ok(release.game && release.generator && files)
  const key=s=>JSON.stringify([release.generator,s,'world',1])
  // Frozen atlas ID outputs supplied through A-CLOCK.K02.
  const sites=[{seed:'0',siteId:'cover/50/-1/-1/wood/2'},{seed:'00',siteId:'cover/50/-1/-1/wood/0'}]
  function calendar(s,epoch,paused) {
    const planKey=key(s),role='T010-0001',target=JSON.stringify([planKey,'entity','T011-0001',0])
    const actor='fixture-driver',payer='fixture-payer',owner='fixture-host'
    const start={tick:0,gameMs:28800000,sequence:0,revision:0}
    const state={schema:1,planKey,role,target,actor,payer,owner,epoch,mode:'explore',session:paused?'private-host':'offline',policy:'exploration',limit:4,start,schedule:[{id:'boundary',at:28860000,reason:'expiry'},{id:'z-weather',at:28820000,reason:'weather'},{id:'future',at:28880000,reason:'arrival'},{id:'a-depart',at:28820000,reason:'departure'}],history:[],cursor:0,...start}
    const input={tick:600,gameMs:28860000,phase:'step',mode:'explore',events:['z-weather','boundary','a-depart'],paused}
    const context={actor,payer,owner,epoch,authority:'host',binding:{schema:1,planKey,role,entity:target},phase:'commit',admitted:600,allowSkip:true,command:{id:'calendar-1',actor,payer,world:planKey,kind:'advanceCalendar',target,revision:0,tick:0,payload:copy(input)}}
    const result=advanceCalendar(state,input,context)
    assert.equal(result.ok,true)
    assert.equal(result.receipt.gameMs,28860000)
    assert.deepEqual(result.receipt.local,{year:1,day:1,weekday:1,hour:8,minute:1})
    assert.deepEqual(result.events.map(e=>e.subjects[1]),['a-depart','z-weather','boundary'])
    return {state,input,context,result}
  }
  const exchange=sites.map((row,i)=>({...row,clock:calendar(row.seed,i,Boolean(i))}))
  const clock=calendar(seed,0,false)
  const {planKey,actor,payer,owner}=clock.state
  const binding=clock.context.binding
  const resident=binding.entity,home='flat',destination='workshop',fallback='shelter'
  const person={resident,role:binding.role,home,occupation:'maker',wardrobe:'blue-coat',socialRole:'neighbour',dependent:false,memory:['met-at-market']}
  const place=(id,node,side,kind,occupation)=>({id,node,side,kind,occupation,door:id+'-door',socket:id+'-seat',open:true,legal:true,usable:true})
  const prior={schema:1,planKey,actor,payer,owner,revision:0,history:[],routines:[],budget:{near:1,far:3},residents:[person],places:[place(home,'west','left','home','none'),place(destination,'east','right','work','maker'),place(fallback,'east','left','public','none')],edges:[{id:'walk-a',from:'west',to:'crossing',ms:60000,side:'left',legal:true},{id:'walk-b',from:'crossing',to:'east',ms:60000,side:'right',legal:true}]}
  const input={resident,home,shift:{start:28920000,end:57600000},purpose:'work',destination,route:['walk-a','walk-b'],fallback}
  function env(state,id,gameMs,tier,payload=input,weather='clear') {
    return {authority:'host',actor,payer,owner,phase:'commit',binding:{schema:1,planKey:state.planKey,entity:payload.resident,role:state.residents.find(p=>p.resident===payload.resident).role},clock:{planKey:state.planKey,gameMs},tier,weather,command:{id,kind:'chooseRoutine',world:state.planKey,actor,payer,target:payload.resident,revision:state.revision,payload:copy(payload)}}
  }
  const context=env(prior,'depart',clock.state.gameMs,'far')
  const snapshot=JSON.stringify({state:prior,input,context})
  const reopen=()=>{
    const row=JSON.parse(snapshot)
    return chooseRoutine(row.state,row.input,row.context)
  }
  const preview=chooseRoutine(prior,input,{...context,phase:'inspect'})
  assert.equal(preview.next,prior)
  assert.deepEqual(preview.events,[])
  const departure=chooseRoutine(prior,input,context)
  assert.equal(departure.ok,true)
  assert.deepEqual(departure.receipt,preview.receipt)
  assert.equal(departure.receipt.activity,'travel')
  assert.equal(departure.receipt.edge,'walk-a')
  assert.equal(departure.events.length,1)
  assert.equal(departure.next.revision,1)
  assert.equal(JSON.stringify({state:prior,input,context}),snapshot)
  const resumed=reopen()
  assert.deepEqual(resumed,departure)
  const retry=chooseRoutine(copy(resumed.next),copy(input),copy(context))
  assert.deepEqual(retry,{...departure,next:departure.next,events:[]})
  const bad={...input,route:['walk-a','missing']}
  const badContext=env(prior,'bad',28920000,'near',bad)
  const denial=chooseRoutine(prior,bad,badContext)
  assert.deepEqual(denial,{ok:false,next:prior,events:[],reason:'invalid_edge',receipt:{field:'input.route[1]'}})
  assert.equal(denial.next,prior)
  const refusedRetry=chooseRoutine(copy(prior),copy(bad),copy(badContext))
  assert.deepEqual(refusedRetry,denial)
  assert.deepEqual(prior,JSON.parse(snapshot).state)
  const invalid={ok:denial.ok,reason:denial.reason,receipt:denial.receipt,events:denial.events,route:bad.route,revision:denial.next.revision}
  const far=copy(departure.next)
  const promotion=env(far,'promote',clock.result.receipt.gameMs,'near')
  const checkpoint=JSON.stringify({state:far,input,context:promotion})
  const inspect=chooseRoutine(far,input,{...promotion,phase:'inspect'})
  assert.equal(inspect.next,far)
  assert.deepEqual(inspect.events,[])
  const near=chooseRoutine(far,input,promotion)
  assert.equal(near.ok,true)
  assert.deepEqual(near.receipt,inspect.receipt)
  assert.equal(near.receipt.edge,'walk-b')
  assert.equal(near.receipt.elapsedMs,0)
  assert.equal(near.events.length,1)
  assert.equal(JSON.stringify({state:far,input,context:promotion}),checkpoint)
  const saved=JSON.parse(checkpoint)
  const rollback=chooseRoutine(saved.state,saved.input,saved.context)
  assert.deepEqual(rollback,near)
  const promotedRetry=chooseRoutine(copy(near.next),copy(input),copy(promotion))
  assert.deepEqual(promotedRetry,{...near,next:near.next,events:[]})
  const act=(state,id,time,tier,weather='clear')=>chooseRoutine(state,input,env(state,id,time,tier,input,weather))
  const arrival=act(near.next,'arrive',28920000,'near')
  assert.equal(arrival.ok,true)
  assert.equal(arrival.receipt.activity,'work')
  assert.equal(arrival.receipt.side,'right')
  assert.equal(arrival.receipt.door,'workshop-door')
  const closed=copy(arrival.next)
  closed.places[1].open=false
  const redirect=act(closed,'closure',28920100,'near')
  assert.equal(redirect.ok,true)
  assert.equal(redirect.receipt.place,fallback)
  assert.equal(redirect.receipt.activity,'recover')
  assert.equal(redirect.next.routines[0].socket,'shelter-seat')
  const dependentState=copy(closed)
  const dependent={...input,resident:JSON.stringify([planKey,'entity','T012-0001',0])}
  dependentState.residents.push({...person,resident:dependent.resident,role:'T012-0001',dependent:true,occupation:'none'})
  const deniedRole=chooseRoutine(dependentState,dependent,env(dependentState,'dependent',28920100,'far',dependent))
  assert.equal(deniedRole.reason,'incompatible_role')
  assert.equal(deniedRole.receipt.field,'input.purpose')
  assert.equal(deniedRole.next,dependentState)
  assert.deepEqual(deniedRole.events,[])
  const rain=act(arrival.next,'rain',28920100,'near','storm')
  assert.equal(rain.receipt.place,fallback)
  const absent=copy(arrival.next)
  absent.places.splice(1,1)
  assert.equal(act(absent,'absent',28920100,'near').receipt.place,fallback)
  const returning=act(copy(arrival.next),'return',57630000,'far')
  assert.equal(returning.receipt.activity,'return')
  assert.equal(returning.receipt.edge,'walk-b')
  assert.equal(returning.receipt.from,'east')
  const rest=act(copy(returning.next),'sleep',57720000,'near')
  assert.equal(rest.ok,true)
  assert.equal(rest.receipt.place,home)
  assert.equal(rest.receipt.activity,'rest')
  for (const r of [departure,near,arrival,redirect,rain,returning,rest]) {
    assert.equal(r.receipt.resident,resident)
    assert.equal(r.receipt.wardrobe,person.wardrobe)
    assert.deepEqual(r.receipt.memory,person.memory)
    assert.deepEqual(r.next.routines,[r.receipt])
    assert.equal(r.events.length,1)
  }
  const oldRetry=chooseRoutine(copy(rest.next),copy(input),copy(context))
  assert.deepEqual(oldRetry,{...departure,next:rest.next,events:[]})
  const worlds=exchange.map(({siteId,clock:c})=>{
    const state=copy(prior)
    state.planKey=c.state.planKey
    state.residents=[{...person,resident:c.state.target,home:siteId}]
    state.places[0]={...state.places[0],id:siteId}
    const payload={...input,resident:c.state.target,home:siteId}
    const ctx=env(state,'promote',c.result.receipt.gameMs,'near',payload)
    assert.deepEqual(ctx.binding,c.context.binding)
    const result=chooseRoutine(state,payload,ctx)
    assert.equal(result.ok,true)
    return {state,input:payload,context:ctx,result}
  })
  for (const row of [...worlds].reverse()) assert.deepEqual(chooseRoutine(copy(row.state),copy(row.input),copy(row.context)),row.result)
  assert.ok(worlds[0].result.receipt.home!==worlds[1].result.receipt.home)
  const effect=r=>({id:r.receipt.commandId,revision:r.next.revision,events:r.events.length})
  const position=r=>({...effect(r),time:r.receipt.gameMs,tier:r.receipt.tier,activity:r.receipt.activity,at:r.receipt.edge??r.receipt.place,side:r.receipt.side})
  // Compare identical projections of independently calculated results. Keep the
  // complete successful transaction once, including its history and event.
  const first=position(departure)
  const restored=position(resumed)
  assert.deepEqual(restored,first)
  const observed={success:departure,input:departure.next.history[0].input,before:prior.revision,after:effect(departure),clock:{local:clock.result.receipt.local,deadlines:clock.result.events.map(e=>e.subjects[1])},worlds:worlds.map(w=>w.result.receipt.home),subsequent:position(near),arrival:position(arrival),closure:position(redirect),storm:rain.receipt.place,returning:position(returning),rest:position(rest),dependent:{reason:deniedRole.reason,field:deniedRole.receipt.field},retry:effect(retry),oldRetry:effect(oldRetry),rollback:effect(rollback),refusedRetry:refusedRetry.reason}
  const evidence={prior,first,invalid,restored,observed}
  let bytes=0
  for (const ch of JSON.stringify(evidence)) {
    const n=ch.codePointAt(0)
    bytes+=n<128?1:n<2048?2:n<65536?3:4
  }
  assert.ok(bytes<12000)
  return evidence
}