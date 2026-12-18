import {esc} from '../src/icons.js'
import {sceneClient} from './scene-client.js'

const css=`
:root{color-scheme:dark;--ink:#f4f4e8;--muted:#afc2c8;--rule:#304751;--bg:#0a171d;--box:#11232c;--a:#eec46c;--sea:#6ee4cc}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.45 system-ui,sans-serif}
main{max-width:1340px;margin:auto;padding:1.4rem 2rem 2.5rem}header,.row,nav,.legend,label{display:flex;align-items:center;gap:.65rem;flex-wrap:wrap}
header,.row{justify-content:space-between}header{border-bottom:1px solid var(--rule);padding-bottom:1.25rem}
h1,h2,p{margin:0}h1{font:600 clamp(2rem,4vw,3rem)/1.2 Georgia,serif;letter-spacing:-.02em}
h2{font-size:1.04rem;letter-spacing:.01em}.kicker{color:var(--a);font-weight:750;letter-spacing:.14em;font-size:.78rem;text-transform:uppercase}
code,pre,.reading,output{font:500 .87rem/1.55 Consolas,monospace;overflow-wrap:anywhere}
code{color:var(--sea)}pre{white-space:pre-wrap;max-height:28rem;overflow:auto}
button,select,summary,input{cursor:pointer}button,select{max-width:100%;border:1px solid #53717a;color:var(--ink);background:#18303b;border-radius:.3rem;padding:.5rem .8rem;font:inherit;font-weight:600}
button:hover,select:hover{background:#294858}button:disabled{cursor:default;opacity:.5}button:focus-visible,summary:focus-visible,canvas:focus-visible,input:focus-visible,select:focus-visible{outline:3px solid #ffde8c;outline-offset:3px}
#download{background:var(--a);color:#162328;padding:.75rem 1.25rem;border-color:var(--a)}#download:hover{background:#ffda8c}
#saveNote{max-width:20rem}.run{display:flex;gap:1.2rem;flex-wrap:wrap;margin:1rem 0;align-items:baseline}.run>span{overflow-wrap:anywhere}
.run b{font-weight:500;color:var(--muted);margin-right:.35rem}.run>strong{margin-left:auto;color:var(--sea)}.run>strong.warn{color:#ffab87}
.layout{display:grid;grid-template-columns:minmax(0,1.85fr) minmax(310px,1fr);align-items:start;gap:1rem}
article,section,details{min-width:0;background:var(--box);padding:1rem;border:1px solid var(--rule);border-radius:.4rem}
aside{display:grid;gap:1rem;min-width:0}canvas{display:block;width:100%;height:auto;background:#071219;border:1px solid var(--rule)}
#plan{cursor:crosshair;aspect-ratio:1;touch-action:manipulation}#lens{margin-top:.85rem}
.controls{margin-bottom:.75rem}.controls p{color:var(--muted);font-size:.9rem;margin-top:.2rem}
nav button{padding:.25rem .78rem;min-height:2.4rem;min-width:2.4rem;font-size:1.05rem}
.legend{gap:.48rem 1rem;margin:.6rem 0}.legend label{cursor:pointer;font-size:.92rem;gap:.38rem;min-height:1.8rem}
.legend i{display:inline-block;width:1rem;height:.25rem;background:var(--dot)}
input{margin:0;accent-color:var(--sea);height:1.1rem;width:1.1rem}
section p,article>p,details p,.note{overflow-wrap:anywhere;margin-top:.65rem;color:var(--muted);font-size:.91rem}
.reading{display:block;margin-top:.6rem;white-space:pre-line}.sub{color:var(--muted);font-size:.9rem}.warning{color:#ffb292}
select{width:100%;margin-top:.5rem;font-size:.94rem}details{margin-top:1rem}details+details{margin-top:.6rem}
summary{font-weight:650;color:var(--ink)}dl{display:grid;grid-template-columns:min-content minmax(0,1fr);gap:.42rem 1rem;margin-bottom:0}
dt{color:var(--muted)}dd{margin:0;overflow-wrap:anywhere}dd code{color:var(--ink)}
table{margin-top:1rem;border-collapse:collapse;font-size:.91rem;width:100%;text-align:left;font-variant-numeric:tabular-nums}th,td{padding:.42rem .75rem;border-bottom:1px solid var(--rule);vertical-align:top}
th{color:var(--muted);font-weight:600}.scroll{overflow:auto}
@media(max-width:900px){main{padding:1rem}.layout{grid-template-columns:minmax(0,1fr)}aside{grid-template-columns:repeat(2,minmax(0,1fr))}.run>strong{margin-left:0}}
@media(max-width:620px){aside{grid-template-columns:1fr}article,section,details{padding:.8rem}main{padding:.7rem}.run{gap:.6rem .95rem}.legend{gap:.38rem .7rem}.legend label{min-height:2rem}.run>strong{width:100%}dl{display:block}dd{margin:.2rem 0 .7rem}}
`

const lights=[
  ['source','Source outlines','#6bd3ed'],['tiles','Tile edges','#e8e5bc'],['height','Height','#92a9a4'],
  ['water','Water','#419ceb'],['solid','Colliders','#f1b762'],['moving','Moving faces','#fa9476'],
  ['actors','Infected','#ff7b9e'],['camera','Camera cone','#65edbe'],['probes','Probes','#f9f7e5']
]
const layers=()=>lights.map(([id,name,colour])=>'<label><input id="layer-'+id+'" type="checkbox" checked>'+
  '<i style="--dot:'+colour+'"></i>'+name+'</label>').join('')
const definition=(label,value)=>'<dt>'+esc(label)+'</dt><dd><code>'+esc(value)+'</code></dd>'
const describe=row=>row?[row.surface,row.floor,row.wet?'wet':'dry',row.blocked?'blocked':'clear'].join(' · '):'Missing tile'

function checks(data){
  const {report:r,mismatches}=data
  const cells=r.probes.map(p=>{
    const issue=mismatches.find(m=>m.expected.p[0]===p.p[0]&&m.expected.p[1]===p.p[1])
    return '<tr><td>'+esc(p.p.join(', '))+'</td><td>'+esc(describe(p))+'</td>'+
      (issue?'<td class="warning">'+esc(describe(issue.actual))+'</td>':'<td>Match</td>')+'</tr>'
  }).join('')
  return '<details'+(mismatches.length?' open':'')+'><summary>Compare the captured probes</summary>'+
    '<p>The two heights are terrain and walkable floor, in metres. Each contact checks a standing survivor. Missing or changed readings are shown beside the capture.</p>'+
    '<div class="scroll" tabindex="0"><table><thead><tr><th>East, south</th><th>Capture</th><th>Replay</th></tr></thead><tbody>'+cells+'</tbody></table></div></details>'
}

export function inspectorPage(data){
  const {report:r,mismatches}=data
  const details=[['Seed',r.seed],['Nonce',r.nonce],['Mode',r.mode],['Clock',r.clock+' game minutes'],['Time',r.time+' simulation seconds'],
    ['Player',[r.player.p[0],r.player.y,r.player.p[1]].join(', ')],['Facing',r.player.yaw],['View',[r.player.camYaw,r.player.pitch].join(', ')],
    ['Origin',r.camera.origin.join(', ')],['Camera',r.camera.position.join(', ')],['Quaternion',r.camera.rotation.join(', ')],
    ['Lens',[r.camera.fov,r.camera.aspect,r.camera.near,r.camera.far,r.camera.zoom].join(', ')],
    ['Generator',r.generator],['Atlas',r.atlas],['Game',r.source],['Format',r.format]]
  const json=JSON.stringify(data).replaceAll('<','\\u003c')
  const active=r.actors.length
  return '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'+
    '<title>Scene inspector · '+esc(r.seed)+'</title><style>'+css+'</style><main>'+
    '<header><div><p class="kicker">Elsewhere 3D · Local replay</p><h1>Scene inspector</h1></div>'+
    '<div><button id="download">Save scene JSON</button><p role="status" id="saveNote" class="sub"></p></div></header>'+
    '<div class="run"><span><b>Seed</b>'+esc(r.seed)+'</span><span><b>Nonce</b>'+esc(r.nonce)+'</span><span><b>Mode</b>'+esc(r.mode)+'</span>'+
    '<span><b>Clock</b>'+Number(r.clock).toFixed(2)+' min</span><span><b>Tiles</b>'+r.tiles.length+'</span>'+
    (mismatches.length?'<strong class="warn">'+mismatches.length+' changed probes</strong>':'<strong>All '+r.probes.length+' probes match</strong>')+'</div>'+
    '<div class="layout"><article><div class="row controls"><div><h2>Street plan</h2>'+
    '<p id="useMap">Choose a point or use the arrows. Hold Shift for 5 m.</p></div>'+
    '<nav aria-label="Plan controls"><button id="out" aria-label="Zoom out">−</button><output id="scale">1×</output>'+
    '<button id="in" aria-label="Zoom in">+</button><button id="center">Player</button></nav></div>'+
    '<div class="legend" role="group" aria-label="Layers">'+layers()+'</div>'+
    '<canvas width="900" height="900" id="plan" tabindex="0" aria-label="Local scene plan" aria-describedby="useMap cursor">Local scene plan</canvas>'+
    '<p>North is up. The span is 80 m at 1×. Squares mark captured probes. Dashed lines connect an infected character to its point of interest.</p></article>'+
    '<aside><section><div class="row"><h2>Captured camera</h2><span class="sub">'+r.camera.fov.toFixed(1)+'° vertical</span></div>'+
    '<canvas id="lens" width="840" height="'+Math.max(1,Math.round(840/r.camera.aspect))+'" aria-label="Wireframe from the original camera"></canvas>'+
    '<p>Projected using the original lens and camera rotation. Outlines can show through other surfaces.</p></section>'+
    '<section><div class="row"><h2>Map reading</h2><code id="tile"></code></div>'+
    '<output id="cursor" class="reading" role="status" aria-live="polite" aria-atomic="true"></output>'+
    '<p id="nearest"></p><p id="blocker"></p></section>'+
    '<section><div class="row"><h2>Infected</h2><span class="sub">'+active+' of '+r.actorCount+' nearby</span></div>'+
    (active?'<select id="agent" aria-label="Inspect an infected character"></select><output id="intent" class="reading"></output>':
      '<p>No infected were recorded in this area.</p>')+
    '<p>Memory, search and sight are captured at one instant. The simulation stays paused.</p></section>'+
    '<section><h2>Coverage</h2><p>'+data.sources.length+' source features · '+data.walls.length+' collider faces · '+r.moving.length+' of '+r.wallCount+' nearby moving faces.</p>'+
    '<p>Terrain is sampled every metre. Empty areas were outside the loaded tiles. This file cannot resume a survivor.</p></section></aside></div>'+
    checks(data)+'<details><summary>Exact coordinates, clock and revisions</summary>'+
    '<p>Coordinates are east, up and south in metres. The camera position uses the displayed horizontal origin. Lens values give vertical angle, aspect, near and far limits and zoom.</p>'+
    '<dl>'+details.map(([k,v])=>definition(k,v)).join('')+'</dl></details>'+
    '<details id="raw"><summary>Compact scene data</summary><p>Copy the JSON below if the download is unavailable. It contains the exact seed and location.</p>'+
    '<pre tabindex="0" id="payload">'+esc(JSON.stringify(r))+'</pre></details></main>'+
    '<script id="layers" type="application/json">'+json+'</script><script>('+sceneClient.toString()+')(JSON.parse(document.getElementById("layers").textContent))</script></html>'
}
