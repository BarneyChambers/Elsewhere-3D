import {esc,icon} from '../icons.js'
import {fields,groups,profiles,cuts,pickIndex} from './dna.js'
import {bodyTypes,physique,underwearField} from './physique.js'
import {presets} from './catalogue.js'
import {hasStarterOutfit,MAX_SURVIVOR_CODE_LENGTH} from './identity.js'
import {beardStyle,haircuts,hairShade,hairTones,irisTones,skinTones} from './portrait.js'

const paths={
  Look:'M4 21v-2c0-3 3-5 8-5s8 2 8 5v2M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0M20 3v5m-2.5-2.5h5',
  Build:'M9 3c0 3-4 2-6 4l1 5 2-1 1 4-1 6h12l-1-6 1-4 2 1 1-5c-2-2-6-1-6-4M9 3c0 3 6 3 6 0M7 15h10',
  Face:'M4 10V7c1-6 15-6 16 0v3l-1 6c-1 3-5 6-7 6s-6-3-7-6zM7 11h2m6 0h2m-7 6h4m-2-6v3h1',
  Eyes:'M2 12c4-8 16-8 20 0-6 8-14 8-20 0ZM16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0',
  Profile:'M7 21v-4c-6-6-3-15 5-15 4 0 7 3 7 7l2 4-3 1v4c0 2-3 2-5 1v2M14 10h2m0 6h2',
  Hair:'M5 19C1 12 2 3 12 2c8 0 10 8 8 15M4 13c3-1 6-4 8-8 1 5 6 5 6 9 0 3-3 7-6 8-2-1-5-3-5-6m-3-3c0-4 3-8 7-9',
  undo:'M8 4 2 10l6 6m-6-6h12c6 0 8 3 8 9',
  redo:'m16 4 6 6-6 6m6-6H10c-6 0-8 3-8 9',
  reset:'M4 4v6h6M4 10a8 8 0 1 1 1 7',
  more:'M5 12h.3M12 12h.3M19 12h.3',
  lock:'M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3m-4 4v3',
  unlock:'M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0m-4 7v3',
  tune:'M3 7h4m6 0h8M3 17h9m6 0h3M7 4h6v6H7zm5 10h6v6h-6z',
  minus:'M3 12h18',
  left:'m15 5-7 7 7 7',
  right:'m9 5 7 7-7 7',
  shirt:'M8 3 2 6l2 6 3-1v10h10V11l3 1 2-6-6-3c-1 5-7 5-8 0Z',
  body:'M14 4a2 2 0 1 1-4 0 2 2 0 0 1 4 0M6 14l2-6h8l2 6m-8-4-1 12m5-12 1 12m-5-8h4',
  shuffle:'M3 6h2c6 0 7 12 13 12h3m-3-3 3 3-3 3M3 18h2c2 0 3-1 5-4m4-5c2-2 2-3 5-3h2m-3-3 3 3-3 3'
}
export const symbol=(id,size=19)=>paths[id]?
  `<svg width="${size}" height="${size}" viewBox="0 0 24 24" stroke-width="${id==='more'?3:1.7}" fill="none" stroke="currentColor" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="${paths[id]}"/></svg>`:icon(id,size)

const button=(id,name,glyph,cls='',attrs='')=>
  `<button type="button" class="${cls}" data-edit="${id}" title="${esc(name)}" aria-label="${esc(name)}" ${attrs}>${glyph?symbol(glyph):''}<span>${esc(name)}</span></button>`
const options=names=>names.map(name=>`<option>${esc(name)}</option>`).join('')
const step=(id,label,dir)=>button((dir<0?'prev':'next')+id,(dir<0?'Previous ':'Next ')+label,dir<0?'left':'right','iconOnly')
export const sectionTitles={Look:'Appearance',Build:'Body shape',Face:'Face shape',Eyes:'Eyes & brows',Profile:'Nose & lips',Hair:'Hair'}
const tabs=Object.keys(groups).map(name=>`<button role="tab" type="button" id="tab${name}" data-edit="${name}" aria-controls="dnaPage">
  ${symbol(name,23)}<span>${name==='Profile'?'Nose & lips':name}</span></button>`).join('')

function header(){
  return `<div class="studioHeader" hidden>
    ${button('cancel','Cancel','back','subtle')}
    <h2 id="studioTitle">Survivor studio</h2>
    <div class="studioActions">
      ${button('undo','Undo','undo','subtle','aria-keyshortcuts="Control+Z Meta+Z"')}
      ${button('redo','Redo','redo','subtle','aria-keyshortcuts="Control+Shift+Z Meta+Shift+Z"')}
      ${button('code','Survivor code','link','subtle')}
      ${button('done','Done','check','studioPrimary')}
    </div>
  </div>`
}
function stage(app,rigs){
  const rigList=Object.entries(rigs).map(([k,v])=>`<option value="${k}" ${k===app.outfit?'selected':''}>${esc(v)}</option>`).join('')
  return `<aside class="fitting" aria-label="Character preview">
    <div class="stageTop">
      <div class="changeOutfit">
        <button id="previousRig" type="button" aria-label="Previous survivor">${symbol('left')}</button>
        <select id="outfit" aria-label="Survivor">${rigList}</select>
        <button id="nextRig" type="button" aria-label="Next survivor">${symbol('right')}</button>
      </div>
      ${button('preview','Preview','camera','stagePreview','aria-expanded="false" aria-controls="studioPreview"')}
    </div>
    <div id="stand" tabindex="0" role="group" aria-label="3D survivor. Drag sideways or use left and right arrows to turn. In the studio, drag up or down to pan. Use plus and minus to zoom or Home for full body.">
      <span id="stageStatus" role="status"></span>
      <button id="restoreFrame" type="button" hidden>${symbol('reset')} Full body</button>
    </div>
    <div class="turns" aria-label="Rotate character" role="group">
      ${button('turnLeft','Rotate left','left','iconOnly')}${button('turnRight','Rotate right','right','iconOnly')}
    </div>
    <div class="cameraBar">
      <div class="viewStops" role="group" aria-label="Camera view">
        <button type="button" id="bodyView">${symbol('body')} Full body</button>
        <button type="button" id="faceView">${symbol('Face')} Face</button>
      </div>
      ${button('headgear','Show headgear','Eyes','headgearPreview','hidden')}
      <button type="button" id="directSculpt" aria-pressed="false" title="Drag landmarks on the model" hidden>${symbol('tune')} Sculpt</button>
      <span class="turnHint"><span>Drag ↔ to turn</span><span>Drag ↕ to pan</span></span>
      <div class="zoomSteps" role="group" aria-label="Zoom">
        ${button('zoomOut','Zoom out','minus','iconOnly')}${button('zoomIn','Zoom in','plus','iconOnly')}
      </div>
    </div>
    <button type="button" id="editBody">${symbol('tune')} Customise survivor ${symbol('arrow')}</button>
  </aside>`
}
function tools(){
  return `<div class="studioTools" hidden>
    ${button('back','Back to editing','back','toolBack')}
    <section id="studioPreview" data-tool="preview" hidden>
      <h3>Preview</h3>
      <h4>Animation</h4>
      <div class="poses" role="group" aria-label="Preview animation">${['Idle','Walk','Sprint','Talk'].map((name,i)=>`<button type="button" data-pose="${i}">${name}</button>`).join('')}</div>
      <div class="studioRange"><label for="studioLight">Lighting</label>
        <input type="range" id="studioLight" min=".25" max="2" step=".05" value="1"><output for="studioLight">100%</output></div>
      <label class="stackLabel" for="dnaStage">Infection</label>
      <select id="dnaStage" aria-label="Infection preview">${options(['Healthy','Infected I','Infected II','Infected III','Infected IV','Infected V','Infected VI'])}</select>
      <div id="humanPerformance" hidden></div>
      <p>These settings only affect the preview. Your survivor starts healthy.</p>
      ${button('resetPreview','Reset preview','reset','secondary')}
    </section>
    <section id="studioRandom" data-tool="random" hidden>
      <h3>Randomise</h3>
      <label class="stackLabel" for="dnaPreset">Starting style</label>
      <select id="dnaPreset">${options(Object.keys(profiles))}</select>
      <div class="studioRange"><label for="dnaAmount">Variation</label><input type="range" id="dnaAmount" min="0" max="100" value="100">
        <output for="dnaAmount" id="dnaPercent">100%</output></div>
      <p>Lower the variation for smaller changes. Locked traits stay the same.</p>
      ${button('roll','Randomise all','dice','studioPrimary')}
    </section>
    <section id="studioCode" data-tool="code" hidden>
      <h3>Survivor code</h3>
      <p>Copy this look to use again, or paste another survivor code to load it.</p>
      <label class="codeLocal" hidden><input id="codeLocal" type="checkbox"> Include private tailoring and current condition in this copy</label>
      <textarea id="dnaCode" rows="4" maxlength="${MAX_SURVIVOR_CODE_LENGTH}" autocapitalize="off" autocorrect="off" spellcheck="false" autocomplete="off" aria-label="Survivor code" placeholder="Paste a survivor code"></textarea>
      <div class="toolButtons">${button('export','Copy code','copy','secondary')}${button('import','Import','import','studioPrimary')}</div>
      <div id="codeStatus" role="status"></div>
    </section>
    <section id="studioDiscard" data-tool="discard" hidden>
      <h3>Discard changes?</h3>
      <p>Your survivor will return to the way they looked before you opened the studio.</p>
      <div class="toolButtons">${button('back','Keep editing',null,'studioPrimary')}${button('discard','Discard changes','trash','secondary')}</div>
    </section>
  </div>`
}
export function studioHTML(app,rigs){
  return header()+stage(app,rigs)+`<section class="dnaPanel" aria-label="Edit appearance" hidden>
    <section class="sculptStudio" aria-label="Sculpt survivor" hidden></section>
    <div class="dnaTabs" role="tablist" aria-label="Character features">${tabs}</div>
    <section id="dnaPage" role="tabpanel" tabindex="0">
      <div class="dnaHeading">
        <h3 id="sectionTitle"></h3>
        ${button('shuffle','Shuffle','shuffle','subtle')}${button('reset','Reset section','reset','iconOnly')}
      </div>
      <div class="dnaLayers" role="group" aria-label="Clothing layer">
        ${button('outfit','Outfit','shirt')}${button('underwear','Bra + G-string','body')}
      </div>
      <button type="button" data-edit="sculpt" class="advancedLook">Sculpt in detail</button>
      <div id="buildRow" hidden></div>
      <div id="dnaRows"></div>
    </section>
    <div class="dnaFooter">
      ${button('roll','Randomise all','dice','secondary')}${button('random','Randomise settings','tune','iconOnly secondary')}
      ${button('resetLook','Reset look','reset','subtle')}
    </div>
    ${tools()}
    <div id="dnaNote" role="status"></div>
  </section>`
}
const names={
  36:['Copper','Sienna','Peach','Umber','Bronze','Sand','Amber','Rose'],
  1:['Chestnut','Black','Walnut','Honey','Auburn','Mocha','Charcoal','Blond'],
  2:['Brown','Umber','Hazel','Olive','Slate','Espresso','Blue','Amber'],
  22:['Left','Right'],
  23:['Clean shaven','Stubble','Beard'],
  37:cuts.map(n=>presets[n-1].name)
}
const tones={1:hairTones,2:irisTones,36:skinTones}
const words={1:'Base hair colour',2:'Eye colour',37:'Clothing style'}
function choices(index,styles){
  if(index!==21)return names[index]
  return styles.map((name,i)=>name[0].toUpperCase()+name.slice(1)+(styles.indexOf(name)!==i?' II':''))
}
const middle=(i,count)=>Math.floor((i+.5)*64/count)
const hex=colour=>'#'+colour.toString(16).padStart(6,'0')
export function hairPreview(values){
  const base=hairTones[pickIndex(values[1],hairTones.length)]
  const shade=hairShade(base,((values[0]+.5)/64)**2)
  return `<span style="--tone:${hex(shade)}">${shade===base?'No greying':'Greying'} at ${values[0]+18}</span>`
}
function palette(i,values,list,label){
  const at=pickIndex(values[i],list.length)
  return `<div class="palette">
    <div class="swatchLabel"><span>${label}</span><span>${list[at]}</span></div>
    <div class="swatches" role="radiogroup" aria-label="${label}"${i===1?' aria-describedby="hairShade"':''}>
      ${list.map((name,j)=>`<button type="button" data-edit="tone" data-trait="${i}" value="${middle(j,list.length)}"
        role="radio" aria-label="${name}" title="${name}" tabindex="${at===j?0:-1}" aria-checked="${at===j}"
        style="--tone:${hex(tones[i][j])}">${at===j?symbol('check',17):''}</button>`).join('')}
    </div>
    ${i===1?`<div id="hairShade">${hairPreview(values)}</div>`:''}
  </div>`
}
function picker(i,value,list,label,seed){
  if(i===23){
    // Imported styles can use any of 64 values. Keep the original byte
    // until the player actually chooses a different style.
    const at=beardStyle((value+.5)/64)
    return `<span id="facialLabel">${label}</span>
      <div class="facialStyles" role="radiogroup" aria-labelledby="facialLabel">
        ${list.map((name,j)=>`<button type="button" data-edit="style" data-trait="${i}" value="${at===j?value:[44,18,5][j]}"
          role="radio" tabindex="${at===j?0:-1}" aria-checked="${at===j}">${name}</button>`).join('')}
      </div>`
  }
  // Keep the standard clothing choices on their released byte values.
  const starter=i===37&&hasStarterOutfit(seed)
  const at=starter&&value===0?-1:pickIndex(value,list.length)
  const first=starter?`<option value="0" ${at===-1?'selected':''}>Starter outfit</option>`:''
  return `<label for="trait${i}">${label}</label>
    <div class="traitChoice">${step(i,label,-1)}
      <select id="trait${i}" aria-label="${label}" data-trait="${i}">${first}${list.map((name,j)=>
    `<option value="${middle(j,list.length)}" ${at===j?'selected':''}>${esc(name)}</option>`).join('')}</select>
    ${step(i,label,1)}</div>`
}
function slider(i,value,label){
  // Age uses the same 64 stored steps as other fields, shown in adult years.
  const min=i===0?18:0
  const bounds='min="'+min+'" max="'+(min+63)+'" value="'+(value+min)+'"'+(i===0?' aria-describedby="hairShade"':'')
  return `<label for="trait${i}">${label}</label>
    <input id="trait${i}" aria-label="${label}" data-trait="${i}" type="range" ${bounds} style="--progress:${100*value/63}%">
    <input type="number" aria-label="${label} value" data-number="${i}" ${bounds} inputmode="numeric">`
}
const subheads={
  Build:{26:'Frame'},
  Eyes:{10:'Brows'},
  Face:{34:'Cheeks & chin'},
  Profile:{16:'Mouth'}
}

export function traitRows(draft,group){
  const female=draft.profile.outfit==='female-mechanic',{values,seed}=draft.read()
  const styles=haircuts(female),style=styles[pickIndex(values[21],styles.length)]
  return groups[group].map(i=>{
    if(i===31&&(female||beardStyle((values[23]+.5)/64)!==2)||i===23&&female)return ''
    if(i===32&&!['bob','lob','waves','fringe','coils','ponytail','braid','plaits'].includes(style))return ''
    if(i===37&&values[underwearField])return ''
    const list=choices(i,styles),label=words[i]||fields[i],locked=draft.locks.has(i)
    const control=tones[i]?palette(i,values,list,label):list?picker(i,values[i],list,label,seed):slider(i,values[i],label)
    const title=subheads[group]?.[i]
    return `${title?`<h4>${title}</h4>`:''}<div class="trait" data-row="${i}">
      <div class="dnaRow ${tones[i]?'toneRow':list?'choiceRow':'rangeRow'}">
        ${control}
        ${button('more'+i,label+' options'+(locked?', locked':''),locked?'lock':'more','iconOnly traitMore'+(locked?' locked':''),`aria-expanded="false" aria-controls="options${i}"`)}
      </div>
      <div id="options${i}" class="traitOptions" role="group" aria-label="${label} options" hidden>
        ${button('lock'+i,locked?'Unlock':'Lock',locked?'unlock':'lock','',`aria-pressed="${locked}"`)}
        ${button('vary'+i,'Randomise','dice','',locked?'disabled':'')}
        ${button('zero'+i,'Reset','reset','',locked?'disabled':'')}
      </div>
    </div>`
  }).join('')
}

// Show the actual relative shoulder, waist and hip widths of each preset.
function silhouette(name,female){
  const p=physique(0,female,undefined,name)
  const shoulder=13*p.shoulder,rib=9*p.chest,waist=7.6*p.waist,hip=10*p.hip,arm=3.7*p.arm
  const side=`M-1 8h4l1 3Q${shoulder} 13 ${shoulder} 16L${shoulder+2} 30l-${arm} 1L${rib} 20Q${waist} 25 ${waist} 28Q${hip} 34 ${hip} 40H-1Z`
  return `<svg viewBox="-22 0 44 42" aria-hidden="true" fill="currentColor"><circle cy="5" r="4.6"/><path d="${side}"/><path transform="scale(-1 1)" d="${side}"/></svg>`
}
export function buildChoices(female){
  const names=Object.keys(bodyTypes)
  return `<div class="presetLabel">Physique <output id="buildName"></output></div>
    <div class="buildGrid" role="group" aria-label="Physique">${names.map(name=>
    `<button type="button" data-build="${name}">${silhouette(name,female)}${name}</button>`).join('')}</div>
    <div class="traitChoice buildCompact">${step('Build','physique',-1)}
      <select id="dnaBuild" aria-label="Physique"><option value="" disabled>Custom</option>${options(names)}</select>
      ${step('Build','physique',1)}</div>`
}
