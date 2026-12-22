import {presets} from '../../src/wardrobe/catalogue.js'
import {serialize,deserialize} from '../../src/wardrobe/wardrobe.js'

// Crowd and Gallery display generated actors. Export only the current
// fitting-room selection, and identify that same snapshot above its JSON.
export function bindLookTransfer($,selection,restore){
  const dialog=$('transfer'),text=$('text'),notice=$('notice'),button=$('confirm')
  const subject=$('transferSubject')
  function reset(){
    notice.textContent=''
    text.removeAttribute('aria-invalid')
  }
  function open(save){
    const look=save?selection():null
    $('transferTitle').textContent=save?'Save look':'Import a look'
    subject.hidden=!save
    subject.textContent=save?'One look · '+String(look.preset).padStart(3,'0')+' '+presets[look.preset-1].name:''
    $('transferHelp').textContent=save?
      'Copy this fitting-room outfit. Paste it into Journal → Condition → Wardrobe in the game.':
      'In Wardrobe, choose Save look → Copy JSON. Paste the copied look in the box below and choose Apply look.'
    reset()
    text.readOnly=save
    text.value=save?serialize(look):''
    button.textContent=save?'Copy JSON':'Apply look'
    button.onclick=async function confirm(){
      if(save){
        try{
          await navigator.clipboard.writeText(text.value)
          if(button.onclick===confirm)notice.textContent='Copied'
        }catch{
          if(button.onclick===confirm)notice.textContent='Select the text and copy it manually.'
        }
      }else{
        try{
          restore(deserialize(text.value))
          dialog.close()
        }catch(error){
          notice.textContent=error.message
          text.setAttribute('aria-invalid','true')
          text.focus()
        }
      }
    }
    dialog.showModal()
    text.select()
    text.scrollTop=0
  }
  text.oninput=reset
  $('save').onclick=()=>open(true)
  $('load').onclick=()=>open(false)
  $('close').onclick=()=>dialog.close()
}
