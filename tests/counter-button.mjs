import assert from 'node:assert/strict'
import {counterPanel} from '../src/trade-panel.js'
import {menuAction} from '../src/server-actions.js'
import {localCounter} from '../src/trade.js'

export function button(g,command){
  const match=[...counterPanel(g).matchAll(/<button [^>]*data-do="([^"]+)"[^>]*>/g)]
    .find(([,cmd])=>cmd===command||command==='buyList'&&cmd.startsWith('buyList:'))
  assert.ok(match&&!match[0].includes('disabled'),command)
  const offer=match[0].match(/data-offer="([^"]+)"/)?.[1]
  assert.ok(offer)
  return {cmd:match[1],offer}
}

export function displayedOrder(g,command='buyList'){
  const {cmd,offer}=button(g,command)
  const [name,k,dye]=cmd.split(':')
  return {...menuAction(name,k,localCounter(g),undefined,dye),offer}
}
