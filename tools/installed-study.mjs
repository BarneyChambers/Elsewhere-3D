import {readFileSync,writeFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {installationCatalog,INSTALLATION_VERSION} from '../Elsewhere/src/installation.js'
import {section} from './workplace-study.mjs'
import {homeCount,replay,residence} from './interior-samples.js'
export {homeCount,replay,residence} from './interior-samples.js'

const path=new URL('../tests/installation-witnesses.json',import.meta.url)
export function examples(){
  const data=JSON.parse(readFileSync(path))
  if(data.version!==INSTALLATION_VERSION)throw Error('Stale installation schema')
  return data.fittings
}

function record(){
  const fittings={},pending=new Set(Object.keys(installationCatalog))
  function consider(i,business,ground){
    const {room,parcel,installed}=replay({business,i,ground},true)
    for(const {selector} of installed){
      const key=selector.split('.')[1]
      // These four references also exercise switching the whole home
      // while leaving the media circuit live. Individual flats have a
      // separate switch test in shared-homes and fixture-lighting.
      if(room.subdivision&&['record','controller','console','amplifier'].includes(key))continue
      if(pending.delete(key))fittings[key]={business,i,ground,seed:parcel.seed,room:room.id,level:room.level||0}
    }
  }
  for(let i=0;i<12;i++)for(const business of ['office','school','garage','pub','sports_centre','doctors'])
    consider(i,business)
  for(let i=0;i<homeCount&&pending.size;i++){
    consider(i)
    if(i%8===7&&pending.has('entranceHall'))consider(i,undefined,true)
  }
  if(pending.size)throw Error('Missing rendered fixtures: '+[...pending].join(', '))
  const sorted=Object.fromEntries(Object.keys(fittings).sort().map(k=>[k,fittings[k]]))
  writeFileSync(path,JSON.stringify({version:INSTALLATION_VERSION,fittings:sorted},null,2)+'\n')
  console.log(Object.keys(sorted).length+' rendered installations')
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  if(process.argv[2]==='--record')record()
  else if(process.argv[2]==='--record-views'){
    const views=Array.from({length:homeCount},(_,i)=>section(residence(i)))
    writeFileSync(new URL('../tests/residential-pixels.json',import.meta.url),JSON.stringify(views,null,2)+'\n')
    console.log('Recorded',views.length,'occupied homes')
  }else throw Error('Pass --record for fitted examples or --record-views for the reviewed home sections')
}
