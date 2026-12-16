import globals from 'globals'
import js from '@eslint/js'

export default [
  { ignores: ['Elsewhere/**','dist/**','node_modules/**'] },
  js.configs.recommended,
  { languageOptions: { globals: { ...globals.browser, ...globals.node, ...globals.worker, GAME_FILES:'readonly' } },
    rules: { 'no-unused-vars':'off','no-empty':['error',{ allowEmptyCatch:true }] } },
  { files: ['src/atlas-bridge.js'], languageOptions: { globals: { GENERATOR_ID:'readonly', ...Object.fromEntries(
    'state journey travelMode worldProgress jumpTo routeMode active vp map'.split(' ').map(k=>[k,'writable'])) } } }
]

