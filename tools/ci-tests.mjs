// CI passes the scheduler's explicit list. CLI glob expansion would sort it
// alphabetically and leave expensive files until the end of the run.
import {createWriteStream} from 'node:fs'
import {resolve} from 'node:path'
import {finished} from 'node:stream/promises'
import {run} from 'node:test'
import {junit,spec} from 'node:test/reporters'

const [report,...paths]=process.argv.slice(2)
if(!report||!paths.length)throw Error('Expected a report path and a nonempty test plan')
const files=paths.map(path=>resolve(path))
if(new Set(files).size!==files.length)throw Error('Duplicate test file in CI plan')

const events=run({files,concurrency:4,isolation:'process'})
events.on('test:fail',()=>{process.exitCode=1})
const results=events.compose(junit)
const output=events.compose(new spec())
const xml=createWriteStream(report)
results.pipe(xml)
output.pipe(process.stdout,{end:false})
await Promise.all([finished(xml),finished(output),finished(results)])
