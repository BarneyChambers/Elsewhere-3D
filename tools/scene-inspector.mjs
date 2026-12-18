import {mkdirSync,readFileSync,statSync,writeFileSync} from 'node:fs'
import {join,resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {sceneLimit} from '../src/scene-report.js'
import {exampleScene} from './scene-example.mjs'
import {replayScene} from './scene-replay.mjs'
import {sceneLayers} from './scene-layers.mjs'
import {inspectorPage} from './scene-view.mjs'

export function openScene(file){
  if(statSync(file).size>sceneLimit)throw Error('Expected a scene file of at most 192 KiB')
  return replayScene(readFileSync(file,'utf8'))
}

export function writeInspector(frame,dir){
  const page=inspectorPage(sceneLayers(frame))
  const file=join(dir,'Scene inspector.html')
  mkdirSync(dir,{recursive:true})
  writeFileSync(file,page)
  return file
}

function run(args){
  const check=args[0]==='--check'
  if(check)args=args.slice(1)
  const sample=args[0]==='--sample'
  if(args.length!==1||!sample&&args[0].startsWith('--'))throw Error('Use pnpm scene [--check] --sample or pnpm scene [--check] file.json')
  const frame=sample?replayScene(exampleScene()):openScene(args[0])
  const {report,mismatches}=frame
  console.log('Generator '+report.generator)
  const count=(n,label)=>n+' '+label+(n===1?'':'s')
  console.log([count(report.tiles.length,'tile'),count(report.actors.length,'captured actor'),count(report.probes.length,'probe location')].join(' · '))
  if(!check){
    const dir=fileURLToPath(new URL('../dist/',import.meta.url))
    console.log('Wrote '+writeInspector(frame,dir))
    if(sample){
      const file=join(dir,'Scene example.json')
      writeFileSync(file,JSON.stringify(report))
      console.log('Wrote '+file)
    }
  }
  if(mismatches.length){
    console.warn('Changed probe readings at '+mismatches.length+' locations')
    for(const m of mismatches)console.warn(m.expected.p.join(', ')+' · '+m.changed.join(', '))
    if(check)process.exitCode=1
  }else console.log('All captured probe readings match')
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))run(process.argv.slice(2))
