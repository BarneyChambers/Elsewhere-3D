import {bindings,keyLabel,keyName} from './key-bindings.js'
import {esc} from './icons.js'

// Use raw names for textContent and game messages. Escape at the point
// of interpolation in a template, including keys such as & and <.
export {keyName}
export const keyText=id=>esc(keyName(id))
export const cap=id=>'<kbd>'+keyText(id)+'</kbd>'
export const compactKey=id=>keyLabel(id).replace('Shift + ','⇧').replace('Backspace','Bksp')
  .replace('Delete','Del').replace('Insert','Ins').replace('Num ','N').replace('Enter','↵')

export function ariaKeys(ids){
  const labels=new Set()
  for(const id of ids)for(const shortcut of bindings.map.get(id)){
    const code=shortcut.replace(/^Shift\+/,'')
    if(code.startsWith('Numpad')&&code!=='NumpadEnter')continue
    const text=code==='NumpadEnter'?'Enter':code==='ShiftLeft'?'Shift':
      /^Key|^Digit/.test(code)||['BracketLeft','BracketRight','Comma','Period','Quote','Semicolon','Slash','Minus','Equal','Backquote','Backslash','IntlBackslash'].includes(code)?
        keyLabel(id,bindings.map.get(id).indexOf(shortcut)).replace('Shift + ','').replace('−','-'):code
    if(text!=='+')labels.add((shortcut===code?'':'Shift+')+text)
  }
  return esc([...labels].join(' '))
}
