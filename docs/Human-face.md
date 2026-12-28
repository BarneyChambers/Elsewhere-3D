# Facial animation

The editor and nearby game characters use the same 34 MPFB action targets. [FacialPose](../src/human/face.js) blends gameplay, directed moods, speech and tracked coefficients. [The shape evaluator](../src/human/core.js) applies this layer over the current adult sculpt in source coordinates. [The fitted surfaces](../src/human/face-fit.js) then follow those points. None of these temporary values enter an appearance code.

## Direct a performance

Call `avatar.update(seconds,input)` with any of these optional fields. Time is in seconds. The expression object returned by `avatar.face.sample(seconds,input)` is reused. Copy it if a recording needs persistent keyframes.

| Input | Meaning |
| --- | --- |
| `mood`, `intensity` | Smile, Frown, Anger, Fear, Pain, Disgust, Surprise or Exhaustion. Strength runs from 0 to 1. |
| `state` | Existing gameplay vector containing blink, horizontal and vertical eye motion in millimetres, and jaw opening. |
| `intent` | Conversation vector containing brow lift, smile, signed side emphasis and lip rounding. |
| `blink`, `jaw`, `gazeX`, `gazeY` | Direct closure and jaw from 0 to 1. Signed gaze from −1 to 1. |
| `pain`, `exertion`, `infection`, `alert`, `talking`, `dead` | Game conditions contribute simultaneously. Pain attenuates the requested mood. Death closes both lids and freezes the jaw and gaze. |
| `viseme`, `speech` | Static speech shape and optional gain. The silent Sequence preview cycles through example cues and pauses. Reduced motion holds the E shape. |
| `speechTrack`, `speechTime` | Timed dialogue and an optional playback clock, independent of the animation clock. |
| `tracking` | External expression coefficients. Direct tracker values take precedence over the matching procedural action. |

Speech affects mouth targets only. Blink suppresses the competing wide and squint targets on its own side. Vertical gaze also moves the lids. Idle timing, eye darts and brow movements are seeded per character. The normal game has no recorded voice alignment. It uses the existing conversation rhythm and intent, including listener pauses.

### Connect a speech clock

```js
import {SpeechTrack} from './src/human/face.js'

const track=new SpeechTrack([
  {start:0,end:.11,viseme:'M'},
  {start:.11,end:.34,viseme:'A',strength:.85},
  {start:.34,end:.50,viseme:'L'},
  {start:.50,end:.74,viseme:'O'}
],{blend:.04})

// Each render frame. Seeking the media also seeks the lips.
avatar.update(sceneTime,{speechTrack:track,speechTime:media.currentTime,mood:'Smile',intensity:.3})
```

The supported shapes are A, E, I, O, U, M, F, L, S, TH and CH. Use M for a lip seal such as M, B or P. Supply finite, ordered, non-overlapping cues in seconds and strengths from 0 to 1. The blend duration applies on each side of a boundary. Short sounds retain a central hold. Gaps fade back to the current gameplay expression. Optional `loop` and `duration` control repeated playback and trailing silence. One track can serve multiple actors with independent clocks. Generating phoneme timings from sound or text is outside this module.

### External tracking

The adapter accepts ARKit-style coefficient names. Use Left and Right suffixes for paired controls.

- Independent sides support eyeBlink, eyeWide, eyeSquint, browDown, browOuterUp and noseSneer. browInnerUp is shared.
- eyeLookIn, eyeLookOut, eyeLookUp and eyeLookDown combine into one gaze direction. Direct gaze overrides these values.
- jawOpen, mouthFunnel, mouthPucker, mouthClose and tongueOut drive the oral pose. The paired mouthSmile, mouthFrown, mouthPress, mouthStretch, mouthUpperUp and mouthLowerDown coefficients are averaged because their source targets span both sides. A single supplied side contributes half strength.
- The mixer limits combined mouth separation using the measured travel of each target. Full mouthClose takes priority over a competing jaw opening.

This is a subset of facial tracking channels. It does not provide camera capture, independent eyeball vergence or one-sided lip targets.

## Geometry and rendering

Lids use four pairs of HM08 landmarks per eye. The vertical closure magnitude follows the local aperture, including the lash helper points. Unchanged channel groups skip their vertex loops. Each brow and lash follows its own signed attachment weights. Each four-vertex beard card follows its root. The eye shader receives two independent shadow factors.

The upper teeth remain fixed. The lower teeth and their normals rotate around a fitted hinge driven by the measured drop of the lower lip. Tongue motion adds a weighted lift and forward displacement toward its tip. A colour gradient darkens deep surfaces. The aperture controls material exposure, and the mouth mesh is culled at lip contact. LOD 0 includes all these layers. LOD 1 retains expressions, brows, beard and eye direction with reduced geometry. More distant levels skip the expression solver.

## Reproduce the checks

Run `node tools/human/face-audit.mjs --stress` for a half-millimetre orthographic depth test. The table reports projected central lip separation in millimetres and visible left eye, right eye, upper teeth, lower teeth and tongue areas in mm². Negative separation means that the projected lip silhouettes overlap. This measurement ignores hair and texture alpha. It cannot establish mesh clearance from every viewing angle.

The public inspection seed 2230721493 measured 18.55 mm at A, 10.17 mm at E and 4.40 mm at I. The M pose showed no inner mouth. A exposed 93.5 mm² of upper and 105.75 mm² of lower dentition. The stress run uses 43 adults including opposing eye scales and local heights. Both fitted eyes were completely covered at full closure on the sample grid.

A local CPU sample on Node 24.24.0 used seed 3221, a full beard and 135 samples of Sequence at 60 Hz after 20 warm-up frames. LOD 0 median times were 0.006 ms for the mixer, 0.195 ms for the body surface and 0.086 ms for the attachments. LOD 1 attachments took 0.023 ms. Static reduced-motion frames requested no attachment uploads. These timings exclude skinning, rendering and GPU transfers.

Run `pnpm test tests/human-face.test.mjs tests/human-face-speech.test.mjs tests/human-face-fit.test.mjs tests/human-core-surface.test.mjs tests/human-refit.test.mjs` for directed poses, timeline validation, independent winks, closed eyes, dental movement, beard motion and refit comparisons.
