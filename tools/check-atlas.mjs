import {checkBuildPin,git} from './pin.mjs'
import {existsSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {checkCompatibility} from './release.mjs'

const game=fileURLToPath(new URL('../',import.meta.url))
const atlas=fileURLToPath(new URL('../Elsewhere/',import.meta.url))
// Compare without fetching, updating the index, rebuilding the atlas or writing
// a new identity. A shallow submodule can compare hashes without knowing ancestry.
async function check(){
  if(!existsSync(new URL('../Elsewhere/.git',import.meta.url)))
    throw Error('Missing Elsewhere checkout. Run git submodule update --init --recursive.')
  const pin=git(game,'rev-parse','--verify','HEAD:Elsewhere')
  const staged=git(game,'rev-parse','--verify',':Elsewhere')
  const head=git(atlas,'rev-parse','--verify','HEAD')
  const edits=git(atlas,'status','--porcelain','--untracked-files=normal')
  console.log('Elsewhere 3D pin  '+pin)
  console.log('Index             '+staged)
  console.log('Local Elsewhere   '+head)
  const problems=[]
  if(pin!==staged)problems.push('The 3D index has a different Elsewhere revision staged.')
  if(pin!==head)problems.push('The atlas checkout differs from the committed 3D pin.')
  if(edits)problems.push('The atlas checkout has local changes. Run git -C Elsewhere status --short to inspect.')
  if(process.argv.includes('--remote')){
    const remote=git(atlas,'ls-remote','--exit-code','--symref','origin','HEAD')
    const ref=remote.match(/^ref: refs\/heads\/(\S+)\s+HEAD$/m)?.[1]
    const sha=remote.match(/^([0-9a-f]{40,64})\s+HEAD$/m)?.[1]
    if(!sha)throw Error('Could not read the default Elsewhere branch.')
    console.log(('Origin '+(ref||'HEAD')).padEnd(18)+sha)
    if(sha!==pin)problems.push('Upstream differs from the pin. Review world and save compatibility before updating.')
  }
  if(problems.length)throw Error(problems.join('\n'))
  checkBuildPin(game)
  const {syncIdentity}=await import('../Elsewhere/tools/identity.mjs')
  const id=syncIdentity(undefined,true)
  checkCompatibility()
  console.log('Generator ID      '+id)
  console.log('Atlas checkout is clean and matches the pin. Generator identity verified.')
}

check().catch(error=>{
  console.error(error.message)
  process.exitCode=1
})
