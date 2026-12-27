import {execSync,spawnSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {delimiter,join} from 'node:path'

const usage='pnpm batch [--create[=<preview token>]] codex/<batch> codex/<topic> codex/<topic> …\n'+
  'Preview a local batch, create it, then run pnpm batch:check [tests/example.test.mjs ...] in its worktree.\n'+
  'Use pnpm batch:full for a complete local rehearsal.'
const main='refs/remotes/origin/main'

function git(args,options={}){
  const out=spawnSync('git',['--no-optional-locks','--no-replace-objects',...args],
    {encoding:'utf8',maxBuffer:64*1024*1024,...options})
  if(out.error)throw out.error
  if(out.status!==0)throw Error((out.stderr||out.stdout||'git '+args[0]+' failed').toString().trim())
  return typeof out.stdout==='string'?out.stdout.trimEnd():out.stdout
}

function requireClean(...args){
  if(git([...args,'status','--porcelain','--untracked-files=normal','--ignore-submodules=none']))
    throw Error('Commit or set aside changes in '+(args[1]||'the current checkout')+' first.')
}

function clean(target,topics){
  requireClean()
  for(const record of git(['worktree','list','--porcelain','-z']).split('\0\0')){
    const [worktree,...fields]=record.split('\0')
    if(fields.includes('branch refs/heads/'+target))throw Error(target+' is already checked out.')
    if(topics.some(t=>fields.includes('branch '+t)))requireClean('-C',worktree.slice('worktree '.length))
  }
}

async function lintChanges(base,head){
  const paths=git(['diff','--name-only','-z','--diff-filter=ACMRT',base,head,'--','src','tests','tools'])
    .split('\0').filter(path=>/\.[cm]?js$/.test(path))
  if(!paths.length)return
  // Give ESLint literal paths. Git filenames must never become shell commands.
  const {ESLint}=await import('eslint')
  const lint=new ESLint({globInputPaths:false})
  const results=await lint.lintFiles(paths)
  const report=(await lint.loadFormatter()).format(results)
  if(report)console.log(report)
  if(results.some(r=>r.errorCount))throw Error('Lint failed on changed files.')
}

async function checkBatch(full,tests){
  if(tests.some(path=>!/^tests\/[\w.-]+\.test\.mjs$/.test(path)))
    throw Error('Use explicit test paths such as tests/arrival.test.mjs.')
  const head=git(['rev-parse','HEAD']),original=git(['rev-parse',main])
  const pin=git(['rev-parse',head+':Elsewhere']),prior=git(['rev-parse',original+':Elsewhere'])
  const atlas=pin===prior?'pnpm atlas:check --remote':'pnpm atlas:check'
  const run=command=>execSync(command,{stdio:'inherit'})
  const check=()=>{
    requireClean()
    if(git(['rev-parse','HEAD'])!==head)throw Error('Candidate moved during validation. Run the checks again.')
    const base=git(['ls-remote','--exit-code','origin','refs/heads/main']).split('\t')[0]
    if(original!==base||git(['rev-parse',main])!==base||git(['merge-base',base,head])!==base)
      throw Error('Fetch origin/main and integrate the latest main before validating the batch.')
    if(head===base)throw Error('Check out the candidate before running pnpm batch:check.')
    git(['diff','--check',base,head])
    if(pin!==prior){
      // Paired releases are rehearsed against the published integration pair
      // while both default branches still reference the preceding atlas.
      const refs=git(['-C','Elsewhere','ls-remote','origin','refs/heads/main','refs/heads/set-of-features']).split('\n')
      if(!refs.includes(prior+'\trefs/heads/main')||!refs.includes(pin+'\trefs/heads/set-of-features'))
        throw Error('Check the published atlas main and matching set-of-features pin before release.')
    }
  }
  check()
  run(atlas)
  run('pnpm codemap:check')
  if(full){
    for(const command of ['pnpm lint','pnpm build','pnpm verify:release','pnpm test'])run(command)
  }else{
    await lintChanges(original,head)
    run('pnpm test '+(tests.length?tests.join(' '):'tests/atlas-integration.test.mjs'))
  }
  run(atlas)
  check()
  console.log(full?'Verified local candidate':'Preflight passed. Merge requires full CI for',head)
}

function prepare(args){
  const create=args[0]?.startsWith('--create')?args.shift():null
  const [target,...topics]=args
  if(topics.length<2||(create&&!/^--create(=[a-f0-9]{64})?$/.test(create)))throw Error(usage)
  for(const name of args){
    if(name==='main'||!/^\w[\w./-]*$/.test(name))throw Error(usage)
    git(['check-ref-format','refs/heads/'+name])
  }
  if(new Set(args).size!==args.length)throw Error('Use a new branch and distinct topics.')
  const branch='refs/heads/'+target,remote='refs/remotes/origin/'+target
  if(git(['for-each-ref','--format=%(refname)',branch,remote]))throw Error(target+' already exists.')
  const refs=[main,...topics.map(t=>'refs/heads/'+t)]
  clean(target,refs.slice(1))
  const ids=refs.map(ref=>{
    try{return git(['rev-parse','--verify',ref])}
    catch{throw Error('Missing '+ref+'. Fetch main and commit each local topic first.')}
  })
  const [base,...tips]=ids
  const pin=git(['ls-tree',base,'--','Elsewhere'])
  if(!pin.startsWith('160000 commit ')||tips.some(id=>git(['ls-tree',id,'--','Elsewhere'])!==pin))
    throw Error('All topics must match the origin/main Elsewhere pin. Use the paired publisher to change it.')

  // Compute merges without touching a checkout or leaving preview objects behind.
  const source=git(['rev-parse','--path-format=absolute','--git-path','objects'])
  const scratch=mkdtempSync(join(tmpdir(),'elsewhere-batch-'))
  const env={...process.env,GIT_OBJECT_DIRECTORY:scratch,
    GIT_ALTERNATE_OBJECT_DIRECTORIES:[JSON.stringify(source),process.env.GIT_ALTERNATE_OBJECT_DIRECTORIES].filter(Boolean).join(delimiter)}
  if(!create)for(const role of ['AUTHOR','COMMITTER']){
    env['GIT_'+role+'_NAME']='Batch preview'
    env['GIT_'+role+'_EMAIL']='preview@example.invalid'
  }
  const stage=commands=>git(commands,{env})
  try{
    const original=git(['rev-parse',base+'^{tree}'])
    let head=base,tree=original
    console.log('Base origin/main',base)
    for(const [i,tip] of tips.entries()){
      console.log('Topic',topics[i],tip)
      console.log(stage(['log','--oneline',head+'..'+tip]))
      const merged=stage(['merge-tree','--write-tree',head,tip]).split('\n')[0]
      if(merged===tree)throw Error(topics[i]+' adds no changes to this batch.')
      tree=merged
      head=stage(['commit-tree',tree,'-p',head,'-p',tip,'-m','Merge '+topics[i]+' into '+target])
    }
    if(tree===original)throw Error('These topics cancel each other out.')
    console.log(stage(['diff','--stat',base,head]))
    console.log('Result tree',tree)
    const token=createHash('sha256').update(JSON.stringify([args,ids,tree])).digest('hex')
    if(!create){
      console.log('To create this exact batch, run')
      console.log('pnpm batch --create='+token,args.join(' '))
      return
    }
    if(create!=='--create'&&create!=='--create='+token)throw Error('Batch changed. Preview again.')

    // Transfer just the new merge objects. Git verifies every input and creates
    // the single new ref together, so concurrent edits can never be overwritten.
    clean(target,refs.slice(1))
    const pack=git(['pack-objects','--stdout','--revs'],{env,encoding:null,input:[head,...ids.map(id=>'^'+id),''].join('\n')})
    git(['unpack-objects','-q'],{input:pack})
    const updates=refs.map((ref,i)=>'verify '+ref+' '+ids[i])
    updates.push('verify '+remote,'create '+branch+' '+head,'')
    git(['update-ref','--no-deref','--stdin'],{input:updates.join('\n')})
    console.log('Created local branch',target,head)
    console.log('Check it in a new worktree with pnpm batch:check. See docs/Batching.md.')
  }finally{rmSync(scratch,{recursive:true,force:true})}
}

try{
  if(process.argv[2]==='--help')console.log(usage)
  else if(process.argv[2]==='--check')await checkBatch(false,process.argv.slice(3))
  else if(process.argv[2]==='--full'&&process.argv.length===3)await checkBatch(true,[])
  else prepare(process.argv.slice(2))
}catch(error){
  console.error(error.message)
  process.exitCode=1
}
