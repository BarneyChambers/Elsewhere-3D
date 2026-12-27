import {execFileSync,spawnSync} from 'node:child_process'
import {mkdirSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {delimiter,join} from 'node:path'
import {fileURLToPath} from 'node:url'
import assert from 'node:assert/strict'
import test from 'node:test'

const tool=fileURLToPath(new URL('../tools/prepare-batch.mjs',import.meta.url))
const target='codex/bundle',left='codex/left',right='codex/right'
const names=[target,left,right]

function repo(t){
  const dir=mkdtempSync(join(tmpdir(),'batch fixture '))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  const cwd=join(dir,'game')
  mkdirSync(cwd)
  const env=Object.fromEntries(Object.entries(process.env).filter(([name])=>!/^GIT_/i.test(name)))
  Object.assign(env,{GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:join(dir,'empty'),
    PATH:dir+delimiter+process.env.PATH,COMMANDS:join(dir,'commands')})
  const git=(...args)=>execFileSync('git',args,{cwd,encoding:'utf8',env}).trim()
  const write=(name,data)=>writeFileSync(join(cwd,name),data)
  const run=(...args)=>{
    const r=spawnSync(process.execPath,[tool,...args],{cwd,encoding:'utf8',env})
    if(r.error)throw r.error
    return r
  }
  const preview=()=>{
    const r=run(...names)
    assert.equal(r.status,0,r.stderr)
    return r.stdout.match(/--create=[a-f0-9]{64}/)[0]
  }
  const fail=(expected,...args)=>{
    const r=run(...args)
    assert.notEqual(r.status,0,r.stdout)
    assert.match(r.stderr,expected)
  }
  const snapshot=()=>[git('show-ref'),git('status','--porcelain'),git('worktree','list','--porcelain'),git('count-objects')]
  git('init','-q','-b','main')
  git('config','user.email','batch@example.invalid')
  git('config','user.name','Test')
  mkdirSync(join(cwd,'Elsewhere'))
  git('update-index','--add','--cacheinfo','160000,'+'1'.repeat(40)+',Elsewhere')
  write('common','start\nline\nend\n')
  git('add','common')
  git('commit','-qm','base')
  const base=git('rev-parse','HEAD')
  git('update-ref','refs/remotes/origin/main',base)
  for(const name of [left,right]){
    git('checkout','-qb',name,base)
    write(name.split('/')[1],name+'\n')
    write('common',name===left?'left\nline\nend\n':'start\nline\nright\n')
    git('add','.')
    git('commit','-qm','feature '+name)
  }
  git('checkout','-q','main')
  return {dir,git,run,fail,snapshot,write,preview,base}
}

test('preview leaves no objects or refs, then the exact branch preserves both topic histories',t=>{
  const {git,base,preview,snapshot,run,fail}=repo(t)
  const before=snapshot(),command=preview()
  assert.deepEqual(snapshot(),before)
  const created=run(command,...names)
  assert.equal(created.status,0,created.stderr)
  assert.equal(git('show',target+':left'),left)
  assert.equal(git('show',target+':right'),right)
  assert.equal(git('show',target+':common'),'left\nline\nright')
  assert.equal(git('rev-parse',target+'^2'),git('rev-parse',right))
  assert.equal(git('rev-parse',target+'^1^2'),git('rev-parse',left))
  assert.equal(git('rev-parse',target+'~2'),base)
  assert.equal(git('status','--porcelain'),'')
  assert.equal(git('rev-parse','HEAD'),base)
  assert.equal(git('branch','--show-current'),'main')
  assert.equal(git('worktree','list','--porcelain'),before[2])
  assert.equal(git('rev-parse',target+'^{tree}'),created.stdout.match(/Result tree (\w+)/)[1])
  fail(/already exists/,'--create',...names)
})

test('conflicts and stale reviews leave the source history and checkout untouched',t=>{
  const {git,preview,snapshot,fail,write}=repo(t)
  const command=preview()
  fail(/Batch changed/,command,target,right,left)
  git('checkout','-q',left)
  git('commit','--allow-empty','-qm','new tip')
  fail(/Batch changed/,command,...names)
  for(const branch of [left,right]){
    git('checkout','-q',branch)
    write('common',branch+'\n')
    git('commit','-qam','different edit')
  }
  const before=snapshot()
  fail(/CONFLICT.*common/s,'--create',...names)
  assert.deepEqual(snapshot(),before)
})

test('refuse dirty calling and topic worktrees without losing their edits',t=>{
  const {dir,git,fail,write,snapshot}=repo(t)
  write('untracked','keep')
  fail(/set aside/,'--create',...names)
  git('add','untracked')
  git('commit','-qm','local only')
  const other=join(dir,'worker checkout')
  git('worktree','add','-q',other,left)
  writeFileSync(join(other,'left'),'worker change')
  const before=snapshot()
  fail(/set aside.*worker checkout/,'--create',...names)
  assert.equal(readFileSync(join(other,'left'),'utf8'),'worker change')
  assert.deepEqual(snapshot(),before)
})

test('reject mixed atlas pins, unsafe names, missing inputs and already published targets',t=>{
  const {git,fail,snapshot}=repo(t)
  const before=snapshot()
  fail(/distinct topics/,'--create',target,left,left)
  fail(/pnpm batch/,'--create','main',left,right)
  fail(/pnpm batch/,'--create',target,left,'--other')
  fail(/pnpm batch/,'--create',target,left)
  fail(/Missing refs.*missing/,'--create',target,left,'missing')
  assert.deepEqual(snapshot(),before)
  git('checkout','-q',left)
  git('update-index','--cacheinfo','160000,'+'2'.repeat(40)+',Elsewhere')
  git('commit','-qm','move atlas')
  fail(/Elsewhere pin/,'--create',...names)
  git('update-ref','refs/remotes/origin/'+target,'HEAD')
  fail(/already exists/,'--create',...names)
})

function recordChecks(dir){
  const output=join(dir,'commands')
  writeFileSync(join(dir,'pnpm'),'#!/bin/sh\necho "$@" >> "$COMMANDS"\n',{mode:0o755})
  writeFileSync(join(dir,'pnpm.cmd'),'@echo off\r\n>>"%COMMANDS%" echo %*\r\n')
  return output
}

test('preflight guards the current base and clean candidate, with a separate full release rehearsal',t=>{
  const {dir,git,fail,run,write}=repo(t)
  git('remote','add','origin','.')
  fail(/Check out the candidate/,'--check')
  const created=run('--create',...names)
  assert.equal(created.status,0,created.stderr)
  git('checkout','-q',target)
  write('dirty','leave alone')
  fail(/set aside/,'--check')
  git('add','dirty')
  git('commit','-qm','review')
  const output=recordChecks(dir)
  const check=run('--check')
  assert.equal(check.status,0,check.stderr)
  assert.ok(check.stdout.includes(git('rev-parse','HEAD')))
  const commands=()=>readFileSync(output,'utf8').trim().split(/\r?\n/)
  assert.deepEqual(commands(),['atlas:check --remote','codemap:check','test tests/atlas-integration.test.mjs','atlas:check --remote'])
  assert.match(check.stdout,/requires.*CI/i)
  writeFileSync(output,'')
  fail(/explicit test/,'--check','tests/a.test.mjs & whoami')
  assert.equal(readFileSync(output,'utf8'),'')
  const focused=run('--check','tests/arrival.test.mjs','tests/relay.test.mjs')
  assert.equal(focused.status,0,focused.stderr)
  assert.deepEqual(commands(),['atlas:check --remote','codemap:check','test tests/arrival.test.mjs tests/relay.test.mjs','atlas:check --remote'])
  writeFileSync(output,'')
  const full=run('--full')
  assert.equal(full.status,0,full.stderr)
  assert.deepEqual(commands(),['atlas:check --remote','codemap:check','lint','build','verify:release','test','atlas:check --remote'])
  writeFileSync(join(dir,'pnpm'),'#!/bin/sh\necho changed > during-check\n')
  writeFileSync(join(dir,'pnpm.cmd'),'@echo changed > during-check\r\n')
  fail(/set aside/,'--check')
  git('add','during-check')
  git('commit','-qm','save concurrent work')
  git('update-ref','refs/heads/main','HEAD')
  fail(/Fetch origin/,'--check')
})

test('a new atlas pin must match published integration and start from the current remote main',t=>{
  const {dir,git,run,fail}=repo(t)
  git('remote','add','origin','.')
  const atlas=(...args)=>git('-C','Elsewhere',...args)
  atlas('init','-q','-b','main')
  atlas('config','user.name','Atlas fixture')
  atlas('config','user.email','atlas@example.invalid')
  atlas('remote','add','origin','.')
  atlas('commit','-qm','first','--allow-empty')
  git('add','Elsewhere')
  git('commit','-qm','pair')
  git('update-ref','refs/remotes/origin/main','HEAD')
  git('checkout','-qb',target)
  atlas('checkout','-qb','topic')
  atlas('commit','-qm','second','--allow-empty')
  git('add','Elsewhere')
  git('commit','-qm','update')
  const output=recordChecks(dir)
  fail(/set-of-features/,'--check')
  atlas('branch','set-of-features')
  const check=run('--check')
  assert.equal(check.status,0,check.stderr)
  assert.deepEqual(readFileSync(output,'utf8').trim().split(/\r?\n/),
    ['atlas:check','codemap:check','test tests/atlas-integration.test.mjs','atlas:check'])
  atlas('update-ref','refs/heads/main','HEAD')
  fail(/published atlas main/,'--check')
})
