import {studyPage} from './study-bundle.mjs'
import {copyFileSync,existsSync,readFileSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {resolve} from 'node:path'
import {readArchive} from '../Elsewhere/tools/fabric-lab.mjs'
import {World} from '../Elsewhere/src/world.js'
import {add,centerBox,normal,sub,unit} from '../Elsewhere/src/math.js'
import {fabricFor} from '../Elsewhere/src/fabric.js'

const root=resolve(import.meta.dirname,'..')
const places=JSON.parse(readFileSync(resolve(root,'tools/architecture-places.json'),'utf8'))
// Review stops on generation changes. The map centres on the building,
// while exploration starts in front of its actual street door.
for(const place of places){
  const fs=new World(place.seed).query(centerBox(place.p,60),19)
  const f=fs.find(f=>f.id===place.id),door=fs.find(f=>f.id===place.id+'/door')
  const d=f&&fabricFor(f.tags)
  if(!door||!d||['type','tradition','roof','foundation','outlet'].some(k=>d[k]!==place[k])||
    f.tags['addr:city']!==place.city||f.tags['addr:housenumber']+' '+f.tags['addr:street']!==place.address)
    throw Error('Review architecture stop '+place.id+' in '+place.seed)
  place.street=add(door.p[0],normal(unit(sub(f.p[1],f.p[0]))),-2.7)
}
const coverage=readArchive('coverage')
const nodes=readArchive('ontology').concepts
const installs=Object.fromEntries(nodes
  .filter(c=>coverage.rows[c.id]?.generators?.some(g=>g.selector.startsWith('installed.')))
  .map(c=>[c.id,c.label]))
const terms=Object.fromEntries(nodes
  .filter(c=>coverage.rows[c.id]?.status==='implemented'&&
    coverage.rows[c.id].generators.some(g=>!g.selector.startsWith('installed.')))
  .map(c=>[c.id,[c.label,c.definition]]))
// Keep all reachable branches, including secondary parents. Only ship the
// projection onto modelled descendants, never the full research archive.
const byId=new Map(nodes.map(c=>[c.id,c])),filters={}
for(const id of Object.keys(terms)){
  const visited=new Set([id])
  for(const ancestor of visited){
    const node=byId.get(ancestor)
    if(!node)continue
    const filter=filters[ancestor]??=[node.label,[]]
    filter[1].push(id)
    for(const parent of node.parents)visited.add(parent)
  }
}

// Ship only the synchronous parcel and mesh entry points. Fail at build
// time if the CLI changes shape, rather than emulating Node in the browser.
await studyPage('Architecture.html','tools/architecture-view.js','tools/architecture-lab.html',{
  AAT_INSTALLS:JSON.stringify(installs),AAT_TERMS:JSON.stringify(terms),AAT_FILTERS:JSON.stringify(filters),AAT_PLACES:JSON.stringify(places)
})
if(!existsSync(resolve(root,'Elsewhere/Elsewhere.html')))
  execFileSync(process.execPath,['Elsewhere/tools/build.mjs'],{cwd:root})
copyFileSync(resolve(root,'Elsewhere/Elsewhere.html'),resolve(root,'dist/Elsewhere.html'))

console.log('Built dist/Architecture.html with '+Object.keys(terms).length+' Getty entries and '+Object.keys(filters).length+' searchable terms')
