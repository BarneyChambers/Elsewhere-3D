// From the game root, node tools/human/compile.mjs --check performs an
// uncached byte-for-byte rebuild without changing any generated file.
import {readFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {fileURLToPath,pathToFileURL} from 'node:url'
import {parseArgs} from 'node:util'
import {gunzipSync} from 'node:zlib'
import sharp from 'sharp'
import {inspectHuman} from '../asset-formats.mjs'
import {decodeCore} from '../../src/human/core.js'
import {buildCore} from './core.mjs'
import {buildRig} from './rig.mjs'
import {buildOutfit} from './outfit.mjs'
import {digest,lockSystem,prepareSystem,verifyMPFB,verifySystem} from './compile-inputs.mjs'
import {json,recipe,runJobs} from './compile-cache.mjs'

const game=fileURLToPath(new URL('../../',import.meta.url))
const read=name=>readFileSync(resolve(game,name))
const table='Elsewhere/characters/modifiers.js',report='tools/human/outfit-sources.json'
const corePath='assets/human/core.bin',adultPath='assets/human/core-adult.bin'
const coreReport='docs/Human-core.json',rigPath='assets/human/rig.bin',outfitPath='assets/human/outfit.bin'

function requireMatch(actual,expected,label){
  if(actual!==expected)throw Error('Unexpected '+label+'. Review the source before updating the assets.')
}

export async function compile(options={}){
  const {check,force,prepare}=options
  const mpfb=resolve(options.mpfb??resolve(game,'../mpfb2'))
  const system=resolve(options.system??resolve(game,'../system'))
  const out=resolve(options.out??game)
  const source=verifyMPFB(mpfb)
  const lock=lockSystem(JSON.parse(read(report)))
  if(prepare||options.archive){
    const zip=resolve(options.archive??resolve(game,'../makehuman_system_assets_cc0.zip'))
    await prepareSystem(zip,system,lock)
  }
  const verifiedRead=verifySystem(system,lock)
  const common={
    platform:process.platform,arch:process.arch,node:process.versions.node,zlib:process.versions.zlib,
    version:source.revision,cc0:source.evidence,
    drivers:['pnpm-lock.yaml','tools/human/compile.mjs','tools/human/compile-inputs.mjs',
      'tools/human/compile-cache.mjs','tools/asset-formats.mjs'].map(name=>digest(read(name)))
  }
  const inputs=(id,data)=>({...common,recipe:recipe(game,'tools/human/'+id+'.mjs'),data})
  return runJobs(out,[
    {
      id:'core',files:[corePath,adultPath,coreReport],inputs:inputs('core',[source.core,digest(read(table))]),
      async build(){
        const {main,adult,manifest,table:generated}=await buildCore(mpfb)
        requireMatch(generated,read(table).toString().replace(/\r\n/g,'\n'),'atlas modifier table')
        requireMatch(manifest.sources['src/mpfb/data/3dobjs/base.obj'].sha256,source.base,'core mesh')
        inspectHuman(corePath,main)
        inspectHuman(adultPath,adult)
        const linked=decodeCore(gunzipSync(main),gunzipSync(adult))
        requireMatch(linked.modifiers.length,manifest.parameters,'combined control count')
        return {[corePath]:main,[adultPath]:adult,[coreReport]:json(manifest)}
      }
    },
    {
      id:'rig',files:[rigPath],inputs:inputs('rig',source.rig),
      build(){
        const {bytes,meta}=buildRig(mpfb)
        requireMatch(meta.sources['src/mpfb/data/3dobjs/base.obj'],source.base,'rig mesh')
        requireMatch(meta.revision,source.revision,'rig revision')
        inspectHuman(rigPath,bytes)
        return {[rigPath]:bytes}
      }
    },
    {
      id:'outfit',files:[outfitPath,report],inputs:inputs('outfit',[lock.key,sharp.versions]),
      async build(){
        const {bytes,manifest}=await buildOutfit(system,resolve(mpfb,'src/mpfb/data'),verifiedRead)
        requireMatch(manifest.base.sha256,source.base,'outfit mesh')
        requireMatch(lockSystem(manifest).key,lock.key,'CC0 inventory')
        inspectHuman(outfitPath,bytes)
        return {[outfitPath]:bytes,[report]:json(manifest)}
      }
    }
  ],{check,force})
}

const usage=[
  'node tools/human/compile.mjs [--check | --force] [--prepare]',
  '  --mpfb DIR      Pinned sparse Git checkout (default ../mpfb2)',
  '  --system DIR    Verified CC0 asset directory (default ../system)',
  '  --prepare       Verify the sibling ZIP and extract missing directory',
  '  --archive ZIP   Use this local ZIP and enable --prepare',
  '  --out DIR       Write or check a separate tree (default game root)',
  '  --check         Rebuild in memory and compare all outputs, ignoring the cache',
  '  --force         Rebuild even matching inputs, preserving unchanged files'
].join('\n')

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  const flag={type:'boolean'},value={type:'string'}
  const {values}=parseArgs({options:{
    help:flag,prepare:flag,check:flag,force:flag,mpfb:value,system:value,archive:value,out:value
  }})
  if(values.help)console.log(usage)
  else{
    if(values.check&&values.force)throw Error('Choose --check or --force')
    for(const {id,status,key,changed} of await compile(values)){
      console.log(id,status,key.slice(0,12),...(changed??[]))
    }
  }
}
