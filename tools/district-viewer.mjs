// Bundle a portable, offline example. Feed only the trip endpoints into
// the reader. No expected route, generator or game runtime travels with it.
import {readFileSync,writeFileSync} from 'node:fs'
import {join,extname} from 'node:path'
import {pathToFileURL} from 'node:url'
import {openDistrict} from '../src/district.js'

const local=file=>readFileSync(new URL(file,import.meta.url),'utf8').replace(/^\uFEFF/,'').replaceAll('\r\n','\n')
const json=file=>JSON.parse(readFileSync(file,'utf8').replace(/^\uFEFF/,''))
const safeName=name=>typeof name==='string'&&/^[a-zA-Z0-9_-]{1,80}$/.test(name)

export function districtViewer(entries){
  if(!entries.length)throw Error('Choose at least one district')
  const names=new Set()
  const data=entries.map(({name,world,streets,journey})=>{
    if(!safeName(name)||names.has(name))throw Error('Invalid or repeated district name')
    names.add(name)
    const reader=openDistrict(world,streets)
    if(journey&&!reader.route(journey.start,journey.end,.001))throw Error('Trip outside streets in '+name)
    return {name,world,streets,journey:journey?{start:journey.start,end:journey.end}:null}
  })
  const template=local('district-view.html')
  const sources={
    reader:local('../src/district.js'),
    map:local('district-map.mjs'),
    data:JSON.stringify(data).replaceAll('<','\\u003c')
  }
  return template.replace(/\{\{(reader|map|data)\}\}/g,(_,part)=>sources[part])
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const [dir,destination,...names]=process.argv.slice(2)
  if(!dir||!destination||extname(destination).toLowerCase()!=='.html')
    throw Error('Use node tools/district-viewer.mjs survey-directory output.html [01-city 02-small …]')
  const manifest=json(join(dir,'cases.json'))
  const cases=names.length?names:['01-city','02-small','03-slips','05-waterfall']
  const html=districtViewer(cases.map(name=>{
    const found=manifest.find(row=>row.name===name)
    if(!safeName(name)||!found)throw Error('Unknown district '+name)
    const world=json(join(dir,name,'world.json')),streets=json(join(dir,name,'streets.json'))
    if(world.generatorId!==found.generatorId||world.seed!==found.seed||
      JSON.stringify(world.bounds)!==JSON.stringify(found.bounds))throw Error('Wrong survey for '+name)
    return {name,world,streets,journey:found.journey}
  }))
  writeFileSync(destination,html)
  console.log('Saved '+cases.length+' districts to '+destination)
}
