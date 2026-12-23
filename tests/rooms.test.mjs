import {generateDNA,encodeDNA,decodeDNA,fields} from '../src/wardrobe/dna.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import {on,once} from 'node:events'
import {mkdtemp,rm,writeFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {WebSocket} from 'ws'
import {browserPage,compressPage,createGameServer} from '../tools/serve.mjs'

const build='a'.repeat(64)
const game={mode:'explore',seed:'Kirkbridge',nonce:73}
const first={name:'Barney',outfit:'hiker'}
const second={name:'Brother',outfit:'fisherman'}
const host={type:'host',build,...first,...game}
const guest=room=>({type:'join',room,build,...second})
const resume=({room,token})=>({type:'resume',build,room,token})
const pose={type:'pose',seq:0,p:[-3721091.5,8773036.3],yaw:1,y:80,speed:3,crouch:false,air:false,
  immersion:0,dead:false,paused:false,car:null}

// Exercise real HTTP upgrades and WebSocket frames on a private ephemeral port.
async function fixture(t,options={}){
  const {server,stop}=createGameServer(options)
  const sockets=[]
  t.after(()=>{
    for(const ws of sockets)ws.terminate()
    stop()
  })
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  const address='127.0.0.1:'+server.address().port
  const base='http://'+address
  async function connect(origin=options.origin||base,path='/ws',autoPong=true){
    const ws=new WebSocket('ws://'+address+path,{origin,autoPong})
    sockets.push(ws)
    const inbox=on(ws,'message')
    const closed=once(ws,'close')
    closed.catch(()=>{})
    await once(ws,'open')
    const send=m=>ws.send(JSON.stringify(m))
    const next=async()=>JSON.parse((await inbox.next()).value[0].toString())
    return {ws,send,next,closed,async ask(m){send(m);return next()}}
  }
  return {base,connect}
}
async function pair(connect){
  const a=await connect(),b=await connect()
  const hostInfo=await a.ask(host)
  const guestInfo=await b.ask(guest(hostInfo.room))
  assert.deepEqual(await a.next(),{type:'peer',peer:second})
  return {a,b,hostInfo,guestInfo}
}
const limit={timeout:10000}

test('room profiles carry validated traits independently of pose updates',limit,async t=>{
  const {connect}=await fixture(t),a=await connect(),b=await connect()
  const data=decodeDNA(generateDNA(192))
  data.values[fields.indexOf('Underwear')]=1
  const dna=encodeDNA(data)
  const room=await a.ask({...host,dna})
  const welcome=await b.ask({...guest(room.room),dna:generateDNA(13)})
  assert.equal(welcome.peer.dna,dna)
  assert.equal((await a.next()).peer.dna,generateDNA(13))
  a.send({...pose,seq:1})
  assert.deepEqual(await b.next(),{...pose,seq:1})
  const bad=await connect()
  assert.equal((await bad.ask({...host,dna:dna+'!'})).type,'error')
})

test('private rooms relay compact outfit changes and cap their size',limit,async t=>{
  const {connect}=await fixture(t)
  const {a,b}=await pair(connect)
  const update={...pose,seq:1,appearance:'[1,17,-1,0,1,2]'}
  a.send(update)
  assert.deepEqual(await b.next(),update)
  const armed={...update,seq:2,kit:['fw045',.22,false,'idle',0,'reflex']}
  a.send(armed)
  assert.deepEqual(await b.next(),armed)
  a.send({...armed,seq:3,appearance:'x'.repeat(8193)})
  assert.equal((await a.next()).type,'error')
})

test('a source rebuild withholds stale HTML while the room server remains available',limit,async t=>{
  const {base}=await fixture(t,{ready:()=>false,page:import.meta.filename})
  const old=await fetch(base+'/')
  assert.equal(old.status,503)
  assert.match(await old.text(),/current build/)
  assert.equal((await fetch(base+'/healthz')).status,200)
})

const studios=[['/motors','Motor Pool'],['/boats','Boat Yard'],['/wardrobe','Wardrobe']]

test('serve the game and all three studios with HEAD, gzip, conditional requests and health checks',limit,async t=>{
  const dir=await mkdtemp(join(tmpdir(),'elsewhere-'))
  t.after(()=>rm(dir,{recursive:true,force:true}))
  const page=join(dir,'Elsewhere 3D.html'),html='<!doctype html>Elsewhere'
  await writeFile(page,html)
  await compressPage(page)
  const {base}=await fixture(t,{page})
  const get=async(path='',options={})=>fetch(base+path,options)
  const res=await get('/?capture=off',{headers:{'Accept-Encoding':'gzip'}})
  assert.equal(res.headers.get('content-encoding'),'gzip')
  assert.equal(res.headers.get('referrer-policy'),'no-referrer')
  assert.equal(await res.text(),html)
  const check=await get('/index.html',{headers:{'Accept-Encoding':'gzip','If-None-Match':res.headers.get('etag')}})
  assert.equal(check.status,304)
  const head=await get('/Elsewhere%203D.html',{method:'HEAD',headers:{'Accept-Encoding':'gzip;q=0'}})
  assert.equal(head.headers.get('content-encoding'),null)
  assert.equal(head.headers.get('content-length'),String(html.length))
  assert.equal(await head.text(),'')
  for(const [path,name] of studios){
    const file=name+'.html',body='<!doctype html>'+name
    assert.equal((await get(path)).status,404)
    await writeFile(join(dir,file),body)
    await compressPage(join(dir,file))
    const studio=await get(path)
    assert.equal(studio.headers.get('content-encoding'),'gzip')
    assert.equal(await studio.text(),body)
    assert.notEqual(studio.headers.get('etag'),res.headers.get('etag'))
    const gallery=await get('/'+encodeURIComponent(file),{headers:{'If-None-Match':studio.headers.get('etag')}})
    assert.equal(gallery.status,304)
    const preview=await get('/'+encodeURIComponent(file)+'?capture=off',{method:'HEAD'})
    assert.equal(preview.status,200)
    assert.equal(await preview.text(),'')
    assert.equal((await get(path+'/')).status,404)
  }
  assert.equal((await get('/.git/config')).status,404)
  assert.equal((await get('/',{method:'POST'})).status,405)
  assert.equal(await (await get('/healthz')).text(),'ok\n')
})

test('browser pages defer only the postcard photos and keep the standalone game complete',limit,async t=>{
  const dir=await mkdtemp(join(tmpdir(),'elsewhere-'))
  t.after(()=>rm(dir,{recursive:true,force:true}))
  const page=join(dir,'Elsewhere 3D.html')
  const raw=Buffer.from('RIFF1234WEBP fixture')
  const picture='data:image/webp;base64,'+raw.toString('base64')
  const start={p:[43.6,741],town:'高湾 </script> Säveköping'}
  const encode=trips=>JSON.stringify(trips).replaceAll('<','\\u003c')
  const frame=trips=>'<!doctype html>Малинка<script type="application/json" data-payload="trips">'+
    encode(trips)+'</script><p>'+picture+'</p>'
  const html=frame({a:{picture,start},b:{picture,start}})
  await writeFile(page,html)
  const web=await browserPage(page)
  await compressPage(page)
  await compressPage(page,web)
  const {base}=await fixture(t,{page,web:()=>web})
  const get=(path,method='GET',enc='gzip',more={})=>fetch(base+path,{method,headers:{'Accept-Encoding':enc,...more}})
  const compact=await get('/?capture=off')
  assert.equal(compact.headers.get('content-encoding'),'gzip')
  const content=await compact.text()
  const url=content.match(/\/postcards\/[a-f0-9]{64}\.webp/)?.[0]
  assert.ok(url)
  assert.equal(content,frame({a:{picture:url,start},b:{picture:url,start}}))
  const plain=await get('/index.html','GET','identity')
  assert.equal(plain.headers.get('content-encoding'),null)
  assert.equal(+plain.headers.get('content-length'),Buffer.byteLength(content))
  assert.equal(await plain.text(),content)
  const offline=await get('/Elsewhere%203D.html')
  assert.notEqual(offline.headers.get('etag'),compact.headers.get('etag'))
  assert.equal(await offline.text(),html)
  const photo=await get(url)
  assert.equal(photo.headers.get('content-type'),'image/webp')
  assert.match(photo.headers.get('cache-control'),/private/)
  assert.deepEqual(Buffer.from(await photo.arrayBuffer()),raw)
  const head=await get(url,'HEAD')
  assert.equal(+head.headers.get('content-length'),raw.length)
  assert.equal(await head.text(),'')
  assert.equal((await get(url,'GET','identity',{'If-None-Match':photo.headers.get('etag')})).status,304)
  assert.equal((await get('/postcards/not-a-photo.webp')).status,404)
  assert.equal((await get(url,'POST')).status,405)
  await writeFile(page,'Next build')
  assert.equal((await get('/')).status,503)
  assert.equal((await get(url)).status,503)
  assert.equal(await browserPage(page),null)
})

test('all four galleries share lazy pictures without changing addresses or unrelated payloads',limit,async t=>{
  const dir=await mkdtemp(join(tmpdir(),'elsewhere-'))
  t.after(()=>rm(dir,{recursive:true,force:true}))
  const page=join(dir,'Elsewhere 3D.html')
  const inline=value=>'data:image/webp;base64,'+Buffer.from(value).toString('base64')
  const script=(id,data)=>'<script type="application/json" data-payload="'+id+'">'+
    JSON.stringify(data).replaceAll('<','\\u003c')+'</script>'
  const start={point:[-3.5,7.4],seed:'Test <script>',opaque:inline('start')}
  const markup=photo=>'高湾'+script('trips',{one:{picture:photo('noon'),start}})+'\n'+
    script('formations',[{picture:photo('survey'),rows:[[1,2,3]]},{picture:null}])+
    script('buildings',[{inside:photo('inside'),picture:photo('outside')}])+
    '<!-- بئر الجبل -->'+script('districts',[{picture:photo('noon'),night:photo('midnight'),title:'Малинка </script>'}])+
    script('images',{other:{picture:inline('noon')}})
  const all=markup(inline)
  await writeFile(page,all)
  const web=await browserPage(page)
  assert.equal(web.photos.size,5)
  const urls=new Map(Array.from(web.photos,([url,image])=>[image.toString(),url]))
  const {base}=await fixture(t,{page,web:()=>web})
  const get=path=>fetch(base+path,{headers:{'Accept-Encoding':'identity'}})
  const full=await get('/Elsewhere%203D.html')
  assert.equal(await full.text(),all)
  const compact=await get('/')
  const expected=markup(name=>urls.get(name))
  assert.equal(await compact.text(),expected)
  assert.equal(web.length,Buffer.byteLength(expected))
  for(const [value,url] of urls)assert.equal(await (await get(url)).text(),value)
})

test('private postcard photos require the same download cookie as the game',limit,async t=>{
  const dir=await mkdtemp(join(tmpdir(),'elsewhere-'))
  t.after(()=>rm(dir,{recursive:true,force:true}))
  const page=join(dir,'Elsewhere 3D.html')
  await writeFile(page,'<script type="application/json" data-payload="trips">'+
    '{"one":{"picture":"data:image/webp;base64,d2VicA==","start":{}}}</script>')
  const web=await browserPage(page),hostKey='b'.repeat(64),origin='https://game.example'
  const {base}=await fixture(t,{page,web:()=>web,origin,hostKey})
  const access=await fetch(base+'/access',{method:'POST',headers:{origin,authorization:'Bearer '+hostKey}})
  const cookie=access.headers.get('set-cookie').split(';')[0]
  const html=await (await fetch(base,{headers:{cookie}})).text()
  for(const [path,name] of studios){
    const body='<!doctype html>Private '+name
    await writeFile(join(dir,name+'.html'),body)
    assert.match(await (await fetch(base+path)).text(),/Checking the invitation/)
    assert.equal(await (await fetch(base+path,{headers:{cookie}})).text(),body)
  }
  const url=base+html.match(/\/postcards\/[a-f0-9]{64}\.webp/)[0]
  const photo=await fetch(url,{headers:{cookie}})
  assert.equal(await photo.text(),'webp')
  assert.match(photo.headers.get('cache-control'),/no-cache/)
  assert.equal((await fetch(url)).status,403)
  assert.equal((await fetch(url,{method:'HEAD',headers:{'If-None-Match':photo.headers.get('etag')}})).status,403)
  assert.equal((await fetch(url,{headers:{cookie:'unrelated=1'}})).status,403)
})

test('private HTTPS downloads require an active invite or owner key and issue a download-only cookie',limit,async t=>{
  const origin='https://game.example',hostKey='a'.repeat(64)
  const {base,connect}=await fixture(t,{origin,hostKey,page:new URL('../package.json',import.meta.url)})
  const download=async cookie=>(await fetch(base,{headers:{cookie}})).text()
  const unlock=(key,from=origin)=>fetch(base+'/access',{method:'POST',headers:{origin:from,authorization:'Bearer '+key}})
  assert.match(await download(''),/Checking the invitation/)
  assert.equal((await unlock('b'.repeat(32))).status,403)
  assert.equal((await unlock(hostKey,'https://wrong.example')).status,403)
  const access=await unlock(hostKey)
  assert.equal(access.status,204)
  const cookie=access.headers.get('set-cookie')
  assert.match(cookie,/Secure; HttpOnly; SameSite=Lax/)
  assert.match(await download(cookie.split(';')[0]),/elsewhere-3d/)
  const a=await connect()
  const {room,token}=await a.ask({...host,hostKey})
  assert.equal((await unlock(room)).status,204)
  assert.equal((await unlock(token)).status,403)
  a.send({type:'leave'})
  await a.closed
  assert.equal((await unlock(room)).status,403)
})

test('require the configured public origin and a clean /ws path',limit,async t=>{
  const {connect,base}=await fixture(t,{origin:'https://game.example'})
  await assert.rejects(connect(base),/403/)
  await assert.rejects(connect('https://game.example.invalid'),/403/)
  await assert.rejects(connect(undefined,'/ws?room=123'),/403/)
  const ws=await connect()
  assert.equal((await ws.ask(host)).role,'host')
  assert.throws(()=>createGameServer({origin:'https://game.example/path'}),/PUBLIC_ORIGIN/)
})

test('private matching builds, distinct seat credentials, room isolation and bounded capacity',limit,async t=>{
  const {connect}=await fixture(t,{maxRooms:2})
  await assert.rejects(connect('http://elsewhere.invalid'),/403/)
  const {a,b,hostInfo:x,guestInfo:y}=await pair(connect)
  assert.match(x.room,/^[0-9a-f]{32}$/)
  assert.match(x.token,/^[0-9a-f]{64}$/)
  assert.notEqual(x.token,y.token)
  assert.deepEqual(x,{type:'welcome',room:x.room,token:x.token,role:'host',game,peer:null})
  assert.deepEqual(y,{type:'welcome',room:x.room,token:y.token,role:'guest',game,peer:first})
  const other=await connect()
  const z=await other.ask(host)
  assert.notEqual(z.room,x.room)
  assert.match((await (await connect()).ask(host)).message,/server is full/)
  assert.match((await (await connect()).ask(guest(x.room))).message,/room is full/)
  assert.match((await (await connect()).ask({...guest(z.room),build:'b'.repeat(64)})).message,/versions differ/)
  assert.match((await (await connect()).ask({...resume(x),room:z.room})).message,/expired/)
  a.send(pose)
  assert.deepEqual(await b.next(),pose)
  const ping={type:'ping',t:123}
  assert.deepEqual(await other.ask(ping),{...ping,type:'pong'})
  const car={id:'car:123',model:9,variant:299,scheme:51,ride:3.4,pitch:0,bank:0}
  b.send({...pose,seq:35,car})
  b.send({...pose,seq:34})
  b.send({...pose,seq:36})
  assert.deepEqual(await a.next(),{...pose,seq:35,car})
  assert.deepEqual(await a.next(),{...pose,seq:36})
  const equipped={...car,id:'explore/car/1254~'+'a'.repeat(80),trim:{
    operator:7,finish:0,livery:10,rack:true,legacy:false,lights:true,steer:-.224,travel:272.73}}
  b.send({...pose,seq:37,car:equipped})
  assert.deepEqual(await a.next(),{...pose,seq:37,car:equipped})
  const bike={...car,id:'bike/1~EB1-roadcycle-96d24207dc350fd5-25',variant:9,
    trim:{...equipped.trim,crank:6.282,effort:2,brake:false}}
  const dressedRider={...pose,seq:38,car:bike,appearance:'[1,17,-1,0,1,2]'}
  b.send(dressedRider)
  assert.deepEqual(await a.next(),dressedRider)
  const held={...pose,seq:39,kit:['fw190',.17,true,'load',.53]}
  b.send(held)
  assert.deepEqual(await a.next(),held)
  const sight={...pose,seq:40,kit:['fw045',.17,true,'idle',0,'reflex']}
  b.send(sight)
  assert.deepEqual(await a.next(),sight)
  for(const [from,to,kind] of [[a,b,'snapshot'],[b,a,'intent']]){
    const msg={type:'world',data:{kind,entries:[]}}
    from.send(msg)
    assert.deepEqual(await to.next(),msg)
  }
  b.send({type:'world',data:{kind:'snapshot'}})
  assert.equal((await b.next()).type,'error')
  assert.deepEqual(await a.next(),{type:'peer',peer:null})
})

test('recover a reserved seat, replace half-open sockets, release on leave and expire on host exit',limit,async t=>{
  const {connect}=await fixture(t)
  const {a,b,guestInfo}=await pair(connect)
  b.ws.terminate()
  assert.deepEqual(await a.next(),{type:'peer',peer:null})
  assert.match((await (await connect()).ask(guest(guestInfo.room))).message,/full/)
  const recovered=await connect()
  assert.deepEqual(await recovered.ask(resume(guestInfo)),guestInfo)
  assert.deepEqual(await a.next(),{type:'peer',peer:second})
  const replacement=await connect()
  assert.deepEqual(await replacement.ask(resume(guestInfo)),guestInfo)
  assert.equal((await recovered.next()).type,'error')
  await recovered.closed
  assert.deepEqual(await a.next(),{type:'peer',peer:second})
  replacement.send(pose)
  assert.deepEqual(await a.next(),pose)
  replacement.send({type:'leave'})
  assert.deepEqual(await a.next(),{type:'peer',peer:null})
  const again=await connect()
  assert.notEqual((await again.ask(guest(guestInfo.room))).token,guestInfo.token)
  assert.deepEqual(await a.next(),{type:'peer',peer:second})
  a.send({type:'leave'})
  assert.match((await again.next()).message,/closed/)
  assert.match((await (await connect()).ask(resume(guestInfo))).message,/expired/)
})

test('a disconnected host can recover, then the grace deadline closes the room and frees capacity',limit,async t=>{
  const {connect}=await fixture(t,{graceMs:300,maxRooms:1})
  const {a,b,hostInfo}=await pair(connect)
  a.ws.terminate()
  assert.deepEqual(await b.next(),{type:'peer',peer:null})
  const recovered=await connect()
  assert.deepEqual(await recovered.ask(resume(hostInfo)),{...hostInfo,peer:second})
  assert.deepEqual(await b.next(),{type:'peer',peer:first})
  recovered.ws.terminate()
  assert.deepEqual(await b.next(),{type:'peer',peer:null})
  assert.match((await b.next()).message,/closed/)
  assert.equal((await (await connect()).ask(host)).type,'welcome')
})

test('heartbeat evicts an unresponsive connection and a guest reservation eventually expires',limit,async t=>{
  const {connect}=await fixture(t,{heartbeatMs:200,graceMs:120})
  const a=await connect(),b=await connect(undefined,'/ws',false)
  const {room}=await a.ask(host)
  const previous=await b.ask(guest(room))
  assert.deepEqual(await a.next(),{type:'peer',peer:second})
  assert.deepEqual(await a.next(),{type:'peer',peer:null})
  assert.equal((await b.closed)[0],1006)
  // Wait for at least one more ping, which outlasts the reservation.
  await once(a.ws,'ping')
  const again=await connect()
  assert.equal((await again.ask(guest(room))).role,'guest')
  assert.match((await (await connect()).ask(resume(previous))).message,/expired/)
})

test('invalid handshakes, malformed poses, role forgery, excessive frames and stalled clients close safely',limit,async t=>{
  const {connect}=await fixture(t,{helloMs:200})
  for(const bad of [{seed:''},{nonce:-1},{build:'abc'},{mode:'horde'},{name:' \n'},{outfit:'constructor'}]){
    assert.equal((await (await connect()).ask({...host,...bad})).type,'error')
  }
  const stalled=await connect()
  assert.match((await stalled.next()).message,/timed out/)
  for(const bad of [{...pose,p:[null,0]},{...pose,speed:1001},{...pose,car:{}},
    {...pose,kit:['constructor',0,false,'idle',0]},{...pose,kit:['fw191',0,false,'idle',0]},
    {...pose,kit:['fw005',0,false,'idle',0,'prototype']},{...pose,kit:['fw133',0,false,'idle',0,'iron']},
    {...pose,kit:['fw101',0,false,'load',.49]},{...pose,kit:['fw154',0,false,'toss',2]},
    {type:'peer',peer:first},{type:'world',data:{kind:'intent'}}]){
    const client=await connect()
    await client.ask(host)
    assert.equal((await client.ask(bad)).type,'error')
  }
  const binary=await connect()
  binary.ws.send(Buffer.from('[]'))
  assert.equal((await binary.next()).type,'error')
  const malformed=await connect()
  malformed.ws.send('{')
  assert.equal((await malformed.next()).type,'error')
  const oversized=await connect()
  oversized.ws.send('x'.repeat(16385))
  assert.equal((await oversized.closed)[0],1009)
  const flooded=await connect()
  await flooded.ask(host)
  for(let seq=0;seq<120;seq++)flooded.send({...pose,seq})
  assert.match((await flooded.next()).message,/Too many/)
})

test('temporary invites reveal just the confirmed mode without claiming a seat and expire on closure',limit,async t=>{
  const {base,connect}=await fixture(t)
  const lookup=key=>fetch(base+'/worlds',{headers:key?{authorization:'Bearer '+key}:{}})
  assert.deepEqual(await (await lookup()).json(),{temporary:true})
  assert.equal((await lookup('1'.repeat(32))).status,403)
  for(const mode of ['explore','survival']){
    const a=await connect(),{room,token}=await a.ask({...host,mode})
    assert.equal((await lookup(token)).status,403)
    const response=await lookup(room)
    assert.equal(response.headers.get('cache-control'),'no-store')
    assert.deepEqual(await response.json(),{temporary:true,mode})
    const b=await connect()
    assert.equal((await b.ask(guest(room))).game.mode,mode)
    a.send({type:'leave'})
    await a.closed
    const gone=await lookup(room)
    assert.equal(gone.status,403)
    assert.equal(await gone.text(),'')
  }
})
