# Reviewing player text

English is the source language. The generated **en-XA** edition is an artificial reading and layout test. It is separate from the offline game and release manifest. Choosing launch languages and having speakers review each edition are separate decisions.

## Review the current source

From the 3D project, run `pnpm text`. Open **dist/text/Review.html** offline. Filter by a visible word, key, role, section or file. Open the details below a sentence for its source lines and the expressions behind its fields. A key links back to the same entry in this file.

| Output under `dist/text` | Purpose |
| --- | --- |
| `Catalogue.json` | Source revision, text, roles, occurrence locations, named fields, artwork and protected files |
| `en.json` | Reference edition generated from the source |
| `en-XA.json` | Wider pseudo text with reordered fields |
| `Review.html` | Search and compare all entries offline |

The [source reader](../tools/text-sources.mjs) scans game modules, HTML, styles, imported occupation data, both studios, the wiki and the player guides. It separates visible fragments from tags and controls. It records ambiguous text as well as confirmed labels so a reviewer can catch missed display paths.

- **In the game preview** covers named messages and known display positions including buttons, warnings, captions, map controls, settings, actions, item descriptions, occupation labels, postcards and painted lettering.
- **Catalogue only** includes companion publications and candidates that may share text with a save key, model name, unit, filter or gameplay identifier. Their pseudo text is visible in the review file. Confirm what each candidate means before connecting another display position. Move ambiguous sentences to named messages when possible.
- **Required lettering** includes the evacuation notice and underground room and story signs. The validator rejects a missing or unchanged message for these in a different language. Illustrated product, company and fictional record titles stay with their original art. The [catalogue tool](../tools/text-catalogue.mjs) checks those images against the [runtime asset inventory](../tools/runtime-assets.json). Review any new illustration with readable words before registering it.
- Generated places, recorded address fixtures, local sign scripts and names typed by players stay in their own form. The tools read source files only. They do not inspect local saves or live sessions.

The scan is a review aid. It cannot infer the meaning of every identifier. Each new player-facing path needs an explicit message or a source rule with a test. The paired atlas maintains its own geography and local names.

## Try the expanded game

Run `pnpm text:preview`. Open **dist/Language preview.html** with **?capture=off** before any fragment. Use a clean test profile and a disposable run. The preview changes the displayed data, including text that a journal can retain.

1. Try the main menu, Settings, Keyboard controls, Field guide, Saved games and New game at each text size. Check narrow windows, long button labels, focus and scrolling.
2. Start an Exploration run. Check that the seed and town keep their original spelling. Open the local map, move with the assigned keys and read the nearby list.
3. Compare the journal, equipment, postcards, captions and an evacuation notice with the English game. Check the text review file for remaining English candidates.

The test adds 40% more letters, adds brackets and reverses field positions. A map hint can deliberately show keys in the wrong order. Use the English instructions when playing this test. Confirm that each value remains whole, all controls still work and labels can wrap without hiding information.

## Author a message

Use a permanent descriptive key, a complete source sentence and named values. Pass the result through `textContent` or escape it once when composing markup. Keep a native place, player name or remapped key in a value.

```js
import {phrase} from './message-format.js'

node.textContent=phrase('travel.arrival','Arrived at {town} on day {day}',{
  town:stop.name,day:game.day
})
```

Use [the formatter](../src/message-format.js) for new UI copy with variables. Avoid joining translated sentence fragments. A field may occur more than once. A translation can move it and must preserve its count. A missing or incompatible runtime translation falls back to the source. Static labels receive a contextual key derived from file, scope, role and source wording. New wording changes that key.

Run `pnpm text:check` and [the focused tests](../tests/text-catalogue.test.mjs) after authoring. To check a proposed edition, start from the generated JSON, set its language, keep the revision and keys, and run `pnpm text:check path/to/edition.json`. The check rejects stale editions, missing or unexpected keys, malformed fields, markup and missing artwork. It cannot judge a translation or certify a language for release.
