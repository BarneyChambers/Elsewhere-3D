import {build} from 'esbuild'
import {copyFileSync,existsSync,mkdirSync,readFileSync,writeFileSync} from 'node:fs'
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
const terms=Object.fromEntries(nodes
  .filter(c=>coverage.rows[c.id]?.status==='implemented')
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
const result=await build({
  absWorkingDir:root,entryPoints:['tools/architecture-view.js'],bundle:true,format:'iife',target:'es2022',
  write:false,minify:true,legalComments:'inline',define:{AAT_TERMS:JSON.stringify(terms),
    AAT_FILTERS:JSON.stringify(filters),AAT_PLACES:JSON.stringify(places)},
  plugins:[{name:'study-browser',setup(b){
    b.onLoad({filter:/delaunator\.min\.js$/},({path})=>({
      contents:readFileSync(path,'utf8').replace('"object"==typeof exports','false')
        .replace('"undefined"!=typeof module','false').replace('module.exports=i()','globalThis.Delaunator=i()')
    }))
    b.onLoad({filter:/(architecture-study|fabric-lab)\.mjs$/},({path})=>{
      const cli=readFileSync(path,'utf8')
      const study=path.endsWith('architecture-study.mjs')
      const start=cli.indexOf(study?'export function construct(':'export function studyParcel(')
      const end=cli.indexOf(study?'export const imageCount':'export function taxonomyIndex(')
      if(start<0||end<start)throw Error('Update architecture browser entry for '+path)
      const imports=cli.slice(0,start).split('\n').filter(l=>l.startsWith('import ')&&!l.includes('node:'))
      return {contents:imports.join('\n')+'\n'+cli.slice(start,end)}
    })
  }}]
})
const template=readFileSync(resolve(root,'tools/architecture-lab.html'),'utf8')
const html=template.replace('/*bundle*/',()=>result.outputFiles[0].text.replace(/<\/script/gi,'<\\/script'))
mkdirSync(resolve(root,'dist'),{recursive:true})
if(!existsSync(resolve(root,'Elsewhere/Elsewhere.html')))
  execFileSync(process.execPath,['Elsewhere/tools/build.mjs'],{cwd:root})
copyFileSync(resolve(root,'Elsewhere/Elsewhere.html'),resolve(root,'dist/Elsewhere.html'))
writeFileSync(resolve(root,'dist/Architecture.html'),html)
console.log('Built dist/Architecture.html with '+Object.keys(terms).length+' Getty entries and '+Object.keys(filters).length+' searchable terms')
