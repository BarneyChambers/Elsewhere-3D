import {execFileSync} from 'node:child_process'
import {existsSync} from 'node:fs'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'

const root=fileURLToPath(new URL('../',import.meta.url))
export function git(cwd,...args){
  return execFileSync('git',args,{
    cwd,encoding:'utf8',windowsHide:true,timeout:30000,
    env:{...process.env,GIT_OPTIONAL_LOCKS:'0',GIT_TERMINAL_PROMPT:'0',GCM_INTERACTIVE:'never'}
  }).trim()
}

// Remain offline on normal builds. A source archive has no index. In a Git
// checkout accept a staged candidate so it can be tested before committing.
export function checkBuildPin(game=root){
  if(!existsSync(join(game,'.git')))return
  const atlas=join(game,'Elsewhere')
  if(!existsSync(join(atlas,'.git')))throw Error('Missing Elsewhere checkout. Run git submodule update --init --recursive.')
  const staged=git(game,'rev-parse','--verify',':Elsewhere')
  const actual=git(atlas,'rev-parse','--verify','HEAD')
  if(actual!==staged)throw Error('The Elsewhere checkout differs from the game index. Review the pin before building.')
  const source=git(game,'config','--default','','--get','elsewhere.source')
  if(source&&git(source,'rev-parse','HEAD')!==staged)
    throw Error('Elsewhere 3D and the linked atlas differ. Run node tools/pair.mjs --stage in '+source+' and verify the candidate.')
  if(git(atlas,'status','--porcelain','--untracked-files=normal'))
    throw Error('The Elsewhere submodule contains unpublished changes. Commit shared work in the source repo and stage its pin.')
  return staged
}
