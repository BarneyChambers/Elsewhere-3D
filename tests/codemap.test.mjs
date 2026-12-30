import test from 'node:test'
import assert from 'node:assert/strict'
import {Script} from 'node:vm'
import {graph,analyseJS,localId} from '../tools/codemap/graph.mjs'
import {affectedFiles,checksFor,fileSearch,github,readState} from '../tools/codemap/map.js'
import {codeMap} from '../tools/codemap.mjs'

test('real imports, delegates and declarations use source lines and ignore examples in comments',()=>{
  const sample=analyseJS([
    '// import "./not-code.js"',
    'export {World} from "../Elsewhere/src/world.js"',
    'export class App { start() { return import("./entry.js") } }',
    'const data = require("node:path")',
    'test("the route works", ()=>{})'
  ].join('\n'))
  assert.deepEqual([...sample.imports],['../Elsewhere/src/world.js','./entry.js','node:path'])
  assert.deepEqual(sample.symbols.filter(s=>s[0]==='App.start'),[['App.start',3,'method']])
  assert.deepEqual(sample.symbols.at(-1),['the route works',5,'test'])
  assert.equal(localId('game/src/geo.js','../Elsewhere/src/math.js'),'atlas/src/math.js')
  assert.equal(localId('atlas/src/world.js','./grade.js'),'atlas/src/grade.js')
})

test('impact paths take the shortest chain and stop at cycles',()=>{
  const model={files:[[1,2],[0,2,3],[3,4],[],[3]].map(usedBy=>({usedBy}))}
  assert.deepEqual(affectedFiles(model,0),[[0,1],[0,2],[0,1,3],[0,2,4]])
  assert.deepEqual(affectedFiles(model,3),[])
})

test('the paired code map resolves the 3D gitlink, file inventory, routes, references and reciprocal imports',()=>{
  const result=graph(),{model,sources}=result
  const {files,trails}=model
  const id=key=>files.findIndex(f=>f.repo+'/'+f.path===key)
  for(const [i,f] of files.entries()){
    for(const j of f.imports)assert.ok(files[j].usedBy.includes(i),f.path)
    for(const j of f.usedBy)assert.ok(files[j].imports.includes(i),f.path)
    for(const j of f.refs)assert.ok(files[j].citedBy.includes(i),f.path)
    for(const [,line] of f.symbols)assert.ok(line>0&&line<=f.lines,f.path)
    assert.ok(f.kind&&model.groups[f.group].repo===f.repo)
  }
  assert.ok(files[id('game/src/worker.js')].imports.includes(id('atlas/src/world.js')))
  assert.ok(files[id('game/Elsewhere')].refs.includes(id('atlas/CODEMAP.md')))
  assert.ok(files[id('game/assets/postcards/abbey.webp')].citedBy.includes(id('game/tools/build.mjs')))
  assert.ok(files[id('atlas/app/heritage-panel.js')].citedBy.includes(id('atlas/tools/build.mjs')))
  assert.ok(affectedFiles(model,id('atlas/src/grade.js')).some(chain=>chain.at(-1)===id('game/src/worker.js')))
  assert.ok(trails.every(t=>t.steps.length>=2&&t.steps.every(i=>files[i])))
  const topics=trails.filter(t=>t.topic)
  assert.equal(topics.length,100)
  assert.equal(topics.filter(t=>t.status==='Visit').length,100)
  for(const {number,steps,card,status,shelf} of topics){
    const route=[...steps]
    if(number===52){
      // Multi-level streets also traces turn directions on the upper road.
      assert.equal(route[2],id('atlas/src/routing.js'))
      route.splice(2,1)
    }
    assert.deepEqual(route.map(i=>files[i].kind),['Source','Source','Source','Source','Tests','Tests'])
    assert.deepEqual(route.map(i=>files[i].repo),['atlas','atlas','game','game','atlas','game'])
    assert.equal(!!card,status==='Visit')
    assert.equal(!!shelf,!!card)
  }
  const boat=id('game/src/waterbus.js')
  assert.ok(checksFor(model,boat).direct.includes(id('game/tests/lowlands.test.mjs')))
  const search=fileSearch(model)
  assert.equal(search({term:'World.groundAt'})[0].i,id('atlas/src/world.js'))
  assert.equal(search({term:'Land.generate',scope:'game'})[0].i,id('game/src/tiles.js'))
  assert.equal(search({term:'Land.generate',scope:'atlas'}).length,0)
  assert.ok(search({term:'Cliff monasteries',scope:'game'}).some(r=>r.i===id('game/src/abbey.js')))
  assert.ok(search({term:'ferry',kind:'Tests'}).every(r=>files[r.i].kind==='Tests'))
  assert.ok(search({term:'cloister.webp'}).some(r=>r.i===id('game/assets/guide/cloister.webp')))
  const state=readState(model,'#file=game/src/waterbus.js&tab=source&line=7')
  assert.equal(state.id,boat)
  assert.equal(state.line,7)
  assert.equal(readState(model,'#file=game/src/waterbus.js&tab=lost&line=-2').line,0)
  assert.ok(github(model,boat,7).includes('/Elsewhere-3D/blob/'+model.revisions.game.ref+'/src/waterbus.js'))
  assert.match(sources[boat],/export function waterbusLine/)
  const html=codeMap(result)
  assert.equal((html.match(/<\/script>/gi)||[]).length,3)
  assert.doesNotMatch(html,/<script\s+src=/i)
  const encoded=html.match(/<script type="application\/json" id="sources">([\s\S]*?)<\/script>/)
  assert.equal(JSON.parse(encoded[1])[boat],sources[boat])
  new Script(html.match(/<script>([\s\S]*?)<\/script>/)[1])
})
