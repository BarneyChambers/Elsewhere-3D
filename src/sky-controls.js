import {celestial,skies,setWeather,sampleAtmosphere} from './climate.js'
import {pad2} from './geo.js'
import {icon} from './icons.js'

const hhmm=mins=>pad2(Math.floor(mins/60))+':'+pad2(Math.floor(mins%60))
const rates=[0,1,5,15,30,60]
const owned=['clock','climateControl','localWeather','snow','rain','wet','packSnow','weatherFlow']

export function restoreLight(scene){
  for(const name of owned)delete scene[name]
}

export function experimentHTML(game){
  const {sunrise,sunset}=celestial(game.seedInt,game.clock,game.p[1])
  const times=[['Dawn',Math.round(sunrise)],['Noon',720],['Sunset',Math.round(sunset)],['Midnight',0]]
  const options=['Auto',...skies]
  return `<div class="skyTools">
    <button class="button" id="skyToggle" aria-label="Time and weather" aria-controls="skyForm" aria-expanded="false">${icon('clear',19)}<span>Time &amp; weather</span></button>
    <section id="skyForm" class="skyForm" aria-label="Time and weather" hidden>
      <div class="split"><output id="lightReading" for="sunClock"></output><button class="square" id="skyReset" aria-label="Restore live lighting" title="Restore live lighting">${icon('back',18)}</button></div>
      <div class="skyOptions">
        <label class="clockDial"><input type="range" id="sunClock" aria-label="Time of day" min="0" max="1439" step="1"></label>
        <div class="sunPresets">${times.map(([key,t])=>`<button data-time="${t}" title="${hhmm(t)}">${key}</button>`).join('')}</div>
        <div class="sunPresets skyList">${options.map(name=>`<button data-sky="${name}" aria-pressed="false">${name!=='Auto'?icon(name.toLowerCase(),16):icon('globe',16)}<span>${name}</span></button>`).join('')}</div>
        ${game.mode==='explore'?`<label class="rateSelect">Clock speed<select aria-label="Clock speed" id="skyRate">${rates.map(rate=>`<option value="${rate}">${rate===0?'Freeze clock':rate===1?'Normal':rate+'× time'}</option>`).join('')}</select></label>`:''}
      </div>
      ${game.mode==='explore'?`<button type="button" class="button primary" data-do="use-sky">${icon('play',17)} Apply and play</button>`:
      '<p class="note">These settings only affect your photo.</p>'}
    </section>
  </div>`
}

export class SkyControls{
  constructor(photo){
    this.photo=photo
    this.panel=document.getElementById('skyForm')
    this.toggle=document.getElementById('skyToggle')
    this.clock=document.getElementById('sunClock')
    this.rate=document.getElementById('skyRate')
    this.toggle.onclick=()=>this.show(this.panel.hidden)
    this.clock.oninput=()=>this.change({minute:Number(this.clock.value)})
    this.panel.onclick=e=>{
      const change=e.target.closest('button')?.dataset
      if(change?.time!==undefined)this.change({minute:Number(change.time)})
      if(change?.sky)this.change({sky:change.sky})
    }
    this.panel.onwheel=e=>e.stopPropagation()
    document.getElementById('skyReset').onclick=()=>this.reset()
    this.reset()
  }
  reset(){
    restoreLight(this.photo.scene)
    if(this.rate)this.rate.value=String(this.photo.game.climateControl?.rate??1)
    this.sync()
    this.photo.change()
  }
  show(on){
    if(on)this.photo.desk?.show(false)
    this.panel.hidden=!on
    this.toggle.setAttribute('aria-expanded',String(on))
  }
  preview(){
    const scene=this.photo.scene
    return {rate:this.rate?.value,edit:Object.hasOwn(scene,'climateControl')?
      {minute:scene.clock%1440,sky:scene.climateControl.sky||'Auto'}:null}
  }
  restore({edit,rate}){
    restoreLight(this.photo.scene)
    if(edit)setWeather(this.photo.scene,edit)
    if(this.rate)this.rate.value=rate
    this.sync()
  }
  dismiss(){
    if(this.panel.hidden)return false
    this.show(false)
    this.toggle.focus()
    return true
  }
  change(edit){
    setWeather(this.photo.scene,edit)
    this.sync()
    this.photo.change()
  }
  sync(){
    const scene=this.photo.scene,f=sampleAtmosphere(scene)
    this.clock.value=Math.floor(scene.clock%1440)
    document.getElementById('lightReading').textContent=scene.date+'  /  '+f.sky+'  ·  '+Math.round(f.degrees)+'°C'
    document.getElementById('shotTime').textContent=scene.date
    for(const btn of this.panel.querySelectorAll('[data-sky]')){
      btn.setAttribute('aria-pressed',String(btn.dataset.sky===(scene.climateControl?.sky||'Auto')))
    }
  }
  apply(){
    const {scene,game}=this.photo
    if(!this.rate||game.mode!=='explore')return false
    const edit={rate:Number(this.rate.value)}
    // A rate change alone must not re-seed accumulated snow, moisture or wind.
    if(Object.hasOwn(scene,'climateControl')){
      edit.minute=scene.clock%1440
      edit.sky=scene.climateControl.sky||'Auto'
    }
    return setWeather(game,edit)
  }
}
