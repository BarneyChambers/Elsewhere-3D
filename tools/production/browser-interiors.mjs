// Generate a self-contained browser check against this Node build.
// No game saves, network calls, player input or GPU are required.
import {mkdirSync,writeFileSync} from 'node:fs'
import {bundle} from '../build.mjs'
import {fieldChecks} from './field-checks.js'

const script=await bundle('tools/production/field-browser.js')
const reference=fieldChecks()
if(reference.errors.length)throw Error(reference.errors.join('\n'))
const html=`<!doctype html><html lang="en"><meta charset="utf-8">
<title>Elsewhere · Interior checks</title>
<style>body{max-width:72ch;margin:4rem auto;padding:1rem;background:#152c35;color:#ffefd5;font:17px/1.55 system-ui}pre{white-space:pre-wrap}h1{font:32px Georgia,serif}#report[data-result=fail]{color:#ffa78e}</style>
<h1>Elsewhere · Interior checks</h1>
<p>Comparing the installed features at their playable addresses in Node and this browser. This test checks the layout, walkable floor and line of sight using the game geometry.</p>
<pre id="report">Generating neighbourhoods…</pre>
<script type="application/json" id="expected">${JSON.stringify(reference).replaceAll('<','\\u003c')}</script>
<script type="text/plain" id="engine">${script.replace(/<\/script/gi,'<\\/script')}</script>
<script>
const output=document.getElementById('report')
const code=document.getElementById('engine').textContent
const url=URL.createObjectURL(new Blob([code],{type:'text/javascript'}))
const worker=new Worker(url)
function finish(text,ok){
  output.textContent=text
  output.dataset.result=ok?'pass':'fail'
  worker.terminate()
  URL.revokeObjectURL(url)
}
worker.onerror=e=>finish(e.message,false)
worker.onmessage=({data})=>{
  if(data.progress)output.textContent=data.progress
  else finish(data.report,data.ok)
}
worker.postMessage(JSON.parse(document.getElementById('expected').textContent))
</script></html>`
mkdirSync(new URL('../../dist/',import.meta.url),{recursive:true})
writeFileSync(new URL('../../dist/Interior-checks.html',import.meta.url),html)
console.log('Open dist/Interior-checks.html in the target browser to run the checks.')
