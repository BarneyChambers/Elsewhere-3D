import {existsSync,readFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {GENERATOR_ID} from '../Elsewhere/src/revision.js'
import {gameFormat} from '../src/saves.js'
import {git} from './pin.mjs'

// The game supplies the pin. Never accept a purchase identity in a packet.
// Source sessions check the same staged gitlink as the normal source runner.
export function counterFiles(){
  const packaged=new URL('./release-id.txt',import.meta.url)
  if(existsSync(packaged)){
    const files=globalThis.PACKAGED_COUNTER
    if(!files?.release||files.build!==readFileSync(packaged,'utf8').trim()||files.build!==files.release.build||
       files.atlasPin!==files.release.atlas||files.release.generator!==GENERATOR_ID||
       files.release.format!==gameFormat)throw Error('Counter release mismatch.')
    return files
  }
  const root=fileURLToPath(new URL('../',import.meta.url))
  if(!existsSync(new URL('../.git',import.meta.url)))return
  const source=git(root,'rev-parse','HEAD'),atlasPin=git(root,'rev-parse',':Elsewhere')
  const atlas=git(fileURLToPath(new URL('../Elsewhere/',import.meta.url)),'rev-parse','HEAD')
  if(atlas!==atlasPin)throw Error('Counter atlas mismatch.')
  return {atlasPin,release:{source,atlas,format:gameFormat,generator:GENERATOR_ID}}
}
