"""Render nine original instrumental cassette sides. No audio tools run in the game."""
from pathlib import Path
import sys

from studio import Studio

# Bass note, then the colour notes heard in the band. The bass often
# moves by step under a held melody or stays put for a whole phrase.
voicings = {
    'C': (36, 55, 60, 64, 67), 'C6': (36, 57, 60, 64, 67), 'C9': (36, 58, 62, 64, 67),
    'Cmaj': (36, 59, 62, 64, 67), 'Cm': (36, 55, 58, 63, 67), 'Cm9': (36, 58, 62, 63, 67),
    'C/E': (40, 55, 60, 64, 67), 'C7': (36, 58, 60, 64, 67), 'C/Eb': (39, 55, 60, 63, 67),
    'Db': (37, 56, 60, 65, 68), 'Db9': (37, 59, 63, 65, 68), 'C#o': (37, 58, 61, 64, 67),
    'D': (38, 57, 62, 66, 69), 'D/F#': (42, 57, 62, 66, 69), 'D7': (38, 57, 60, 62, 66),
    'Dm': (38, 57, 60, 62, 65), 'Dm/C': (36, 57, 60, 62, 65), 'Dm9': (38, 53, 57, 60, 64),
    'Dm/F': (41, 57, 60, 62, 65), 'D7b': (38, 54, 60, 63, 69),
    'Eb': (39, 58, 62, 63, 67), 'Eb9': (39, 55, 61, 65, 70), 'Ebm': (39, 58, 61, 63, 66),
    'Em': (40, 55, 59, 62, 67), 'E': (40, 56, 59, 64, 68), 'E7': (40, 56, 59, 62, 64),
    'Em9': (40, 55, 59, 62, 66), 'E7b': (40, 56, 59, 62, 65),
    'F': (41, 57, 60, 65, 69), 'Fmaj': (41, 57, 60, 64, 67), 'F6': (41, 57, 60, 62, 65),
    'F/A': (33, 57, 60, 65, 69), 'F7': (41, 57, 60, 63, 65), 'Fm': (41, 56, 60, 63, 67),
    'F#m': (42, 57, 61, 64, 66), 'F#7': (42, 58, 61, 64, 66), 'F#o': (42, 57, 60, 63, 66),
    'G': (31, 55, 59, 62, 67), 'G/B': (35, 55, 59, 62, 67), 'G/D': (38, 55, 59, 62, 67),
    'Gmaj': (31, 54, 59, 62, 69), 'G7': (31, 55, 59, 62, 65), 'G9': (31, 59, 62, 65, 69),
    'Gm': (31, 55, 58, 62, 65), 'Gm9': (31, 58, 62, 65, 69), 'Gm/Bb': (34, 55, 58, 62, 65),
    'Ab': (32, 55, 60, 63, 68), 'Ab7': (32, 54, 60, 63, 68),
    'A': (33, 57, 61, 64, 69), 'A/C#': (37, 57, 61, 64, 69), 'A9': (33, 55, 59, 61, 64),
    'A7': (33, 55, 57, 61, 64), 'A7b': (33, 55, 58, 61, 64), 'As': (33, 55, 57, 62, 64),
    'Am': (33, 57, 60, 64, 67), 'Am/G': (31, 57, 60, 64, 67), 'Am9': (33, 55, 59, 60, 64),
    'Bb': (34, 58, 62, 65, 70), 'Bbmaj': (34, 57, 62, 65, 69), 'Bb7': (34, 56, 58, 62, 65),
    'Bb/D': (38, 58, 62, 65, 70), 'Bbm': (34, 56, 61, 65, 68), 'B7': (35, 57, 59, 63, 66),
    'Bm': (35, 57, 59, 62, 66), 'Bo': (35, 57, 59, 62, 65),
}


def sections(*phrases):
    return [voicings[s] for line in phrases for s in line.split()]


def finish(d, bars, name, bass, main, length, gain=.58, pan=.22):
    root, *notes = voicings[name]
    at = bars*d.meter
    d.note(bass, at, root, length, gain, 0, .134)
    d.chord(main, at, notes, length, gain*.53, pan, .403, .039)
    d.hit('crash', at, .106, 2.65, -.331, -3, .34)


def road(d):
    a = 'Dm Bbmaj F C Dm Bbmaj Gm A7'
    b = 'Gm Dm/F Bbmaj C Gm F/A As A7b'
    chords = sections(a, a, b, a)
    for j, (root, *c) in enumerate(chords):
        t, chorus = j*4, j//8
        thin = j in [0, 1, 16, 17]
        d.chord('cloud', t, c, 3.95, .162, -.173, .33)
        d.chord('keys', t, c[1:], 1.06, .219, .326, .202, .016, .142)
        for k, i in enumerate([0, 2, 1, 3, 0, 2, 3, 1]):
            if thin and k % 2 == 0:
                continue
            d.note('pulse', t+k*.5, c[i]+12, .284, (.137 if k % 2 else .085), .518*(-1)**k, .226, .187)
        for pos, step, dur in [(0, 0, .92), (1.5, 12, .38), (2, 0, .67), (2.75, 7, .21), (3.5, 12, .32)]:
            d.note('round', t+pos, root+step, dur, .696 if step == 0 else .44, 0, .047)
        for k in range(4):
            if not thin or k == 0:
                d.hit('thump', t+k, .785, .237)
            if not thin and k in [1, 3]:
                d.hit('sn', t+k+.013, .332, .293, .087, 1.7, .21)
                d.hit('clap', t+k+.026, .241, .48, -.18, -1.5, .41)
            d.hit('open' if k == 3 and j % 2 else 'hat', t+k+.5, .181, .193, -.298, -.5, .07)
            if chorus in [1, 3]:
                d.hit('foot', t+k+.757, .069, .105, .31)
        if j % 8 == 7:
            for k in range(3):
                d.hit('tom', t+3.248+k*.25, .28+k*.072, .37, .36-k*.26, -k*2.97)
        if j in [2, 8, 18, 24]:
            d.hit('crash', t, .21, 1.816, .35)
    hook = ('- 69. 72 74~:2 72 69 65 69!:3 65 62:2 - 65 '
            '69:2 72. - 77:2 76 72 67~:4 -:2 65 67 '
            '69!:3 72 74:2 77 76 74:3 - 72 69:2 65 '
            '67~:2 70:2 74:2 77 74 73:3 69. -:2 64 67')
    answer = ('70!:2 74:2 79~:3 77 76 74 72 69:3 -:2 '
              '70 69 65:2 62 65 69:2 67~:3 - 64 67 72:2 '
              '70!:2 74:2 77 74 70 67 69:2 72:2 77:3 76 '
              '74:3 69 64 62:2 64 61~:3 64 69 73:3')
    d.melody('keys', .125, hook, .469, .142, .201, .218)
    for k in [8, 24]:
        d.melody('sax', k*4, hook, .647, .067, .252, .237, -12)
    d.melody('pulse', 16*4, answer, .418, -.087, .314, .296)
    d.melody('keys', 24*4+.025, hook, .37, -.21, .241, .187)
    finish(d, 32, 'Dm9', 'round', 'keys', 3.39)
    d.note('sax', 128, 62, 3.1, .56, 0, .485, .265)


def lido(d):
    # Loose, swung eighths. A muted trumpet hands the phrase to a tenor
    # on the bridge while the vibraphone answers from the other end.
    a = 'Ab Gm Fm Eb9 Db Cm Bbm Eb9'
    b = 'Fm Bb7 Eb Cm Db C7 Fm Eb9'
    changes = sections(a, b, a)
    for j, (root, *c) in enumerate(changes):
        t = j*4
        move = changes[(j+1) % len(changes)][0]
        line = [root, c[1]-24, c[0]-12, move+(1 if j % 2 else -1)]
        for k, note in enumerate(line):
            if k % 2 and j in [0, 1, 20]:
                continue
            d.note('bass', t+k, note, .831 if j > 1 else 1.7, .578 if k % 2 == 0 else .427, -.091, .162)
            d.hit('ride', t+k, .126 if k % 2 else .091, .71, .428, -2)
            if k % 2:
                d.hit('foot', t+k+.007, .166, .19, -.26)
                d.hit('ride', t+k+.5, .046, .41, .437, -2.8)
                d.hit('ghost', t+k-.022, .11, .486, -.357, -4.1, .377)
        if j % 3 != 2:
            d.hit('box', t, .181, .33, 0, -4)
        for pos, length in ([(0, 1.29), (2.5, .94)] if j % 2 == 0 else [(.5, .38), (1.5, 1.94)]):
            d.chord('piano', t+pos, c, length, .212, -.362, .326, .023)
        if j % 4 == 3:
            for i, k in enumerate([0, 2, 3]):
                d.note('vibes', t+2+i*.5, c[k]+12, 1.65, .238, .336, .419)
    verse = ('-:2 63 67 70~:3 72 70:2 67 65 62:3 63 '
             '67!:3 63 60:2 - 60 61 65 70:4 -:2 '
             '68~:2 65 63 60:3 61 63!:2 67:2 70 67:3 '
             '65:3 61 60 58 56:2 55~:4 -:4')
    bridge = ('72:3 68 67 63 60:2 62~:3 65 68 70 74:2 '
              '70:2 - 67 63:2 67 70 72!:3 70 67 63:3 '
              '65:2 68. - 72:3 68 67 64~:2 60 58:2 -:2 '
              '60 63 67:2 68:2 72 75 73!:2 70:2 67 65:3')
    d.melody('mute', 0, verse, .487, .076, .38, .09)
    d.melody('sax', 32, bridge, .592, .087, .296, .101, -12)
    d.melody('vibes', 64, verse, .471, .201, .384)
    d.melody('mute', 80, '68:2 65 63 60:3 61 63!:2 67:2 70 67:3 65:3 61 60 58 56:2 55:2 58 61 65:2 63:2',
             .421, -.068, .437)
    finish(d, 24, 'Ab', 'bass', 'piano', 3.4)
    d.note('vibes', 96.1, 72, 3.1, .399, .218, .51)


def divide(d):
    a = 'D D/F# G D/F# Em Bm G A'
    b = 'Bm A G D/F# Em G As A7'
    c = 'G A D Bm G Em As A'
    changes = sections(a, b, c, a)
    for j, (root, *upper) in enumerate(changes):
        t = 3*j
        swell = [.416, .53, .746, .793][j//8]
        d.note('cello', t, root+12, 2.96, swell*.578, .239, .445)
        if j % 8 < 6 or j > 22:
            d.note('bass', t+.013, root, 1.34, .398, 0, .174)
        if j >= 6:
            d.chord('violin', t, [upper[0], upper[2]], 2.97, swell*.335, -.44, .512)
        for k in range(6):
            v = upper[[0, 1, 2, 0, 3, 2][k]]
            d.note('harp', t+k*.5, v+(12 if j >= 16 and k >= 3 else 0), 1.06,
                   .26 if k % 2 == 0 else .152, -.23, .367)
            if j in range(16, 32) and k in [0, 3, 4]:
                d.note('pluck', t+k*.5, upper[2], .46, .21, .416, .438)
        if j in [7, 15, 23, 31]:
            for k in range(5):
                d.hit('tom', t+1.5+k*.25, .088+.063*k, .588, k*.15-.24, -6+.56*k, .453)
        if j in [0, 8, 16, 24, 28]:
            d.hit('kick', t, .68, 1.78, -.049, -.846, .39)
            d.hit('crash', t, .19, 2.14, .41, -2.07, .5)
        if j >= 22 and j % 2:
            d.hit('sn', t+2, .144, .63, -.25, -2.2, .415)
    a_line = ('62:4 64 66 69!:4 66:2 67:3 71 74:2 69:6 '
              '64:3 66 67:2 66:3 62 59:2 62:2 67:2 71:2 69:5 -')
    b_line = ('71:3 74 78:2 76:3 74 73:2 74!:4 71:2 69:5 - '
              '67:3 69 71:2 74:4 76:2 81!:3 79 76:2 73:5 -')
    c_line = ('79!:3 78 74:2 76:3 73 69:2 74!:5 69 71:4 74:2 '
              '67:3 69 71:2 76:2 79:2 83:2 81!:3 76 74:2 73:4 69:2')
    d.melody('horn', 0, a_line, .554, .097, .536, 0, -12)
    d.melody('flute', 24, b_line, .584, -.016, .497)
    d.melody('violin', 48, c_line, .559, .139, .362)
    d.melody('horn', 48.015, c_line, .347, .077, .441, 0, -24)
    d.melody('brass', 72, a_line, .473, .117, .379)
    d.melody('violin', 72.014, a_line, .349, -.272, .475, 0, 12)
    finish(d, 32, 'D', 'bass', 'violin', 3.76, .677)
    d.note('horn', 96, 50, 3.671, .41, -.202, .495)


def freight(d):
    a = 'Em Em C B7 Em G D B7'
    b = 'Am Em Am Em C G F#7 B7'
    for j, (root, *c) in enumerate(sections(a, a, b, a)):
        t = j*4
        pace = .636 if j < 2 else 1
        for k in range(4):
            d.hit('ghost', t+k, pace*.16, .16, -.13, -5, .15)
            if k % 2:
                d.hit('sn', t+k+.009, pace*.264, .231, -.12, -2.36)
                d.chord('steel', t+k, c[1:], .387, .174, .44, .17, .021, .168)
            else:
                d.hit('box', t+k, .478, .34, -.059, -6.73)
                d.hit('thump', t+k, .364, .221)
                d.note('bass', t+k, root+(0 if k == 0 else 7), 1.17, .735, 0, .102)
            for off in [.5, .75]:
                d.hit('hat' if off == .5 else 'foot', t+k+off, pace*(.114 if off == .5 else .069),
                      .109, -.458, -3.01)
            if j >= 4:
                d.note('steel', t+k+.5, c[(j+k) % 3]+12, .581, .116, -.305, .25)
        if j % 4 == 3:
            for k in range(4):
                d.hit('tom', t+3+k*.25, .139+.049*k, .318, -.35+k*.2, -3.5-k*.63)
        if j % 8 == 0:
            d.hit('crash', t, .157, 2.18, .353, -4.37)
        if j in [0, 31]:
            d.hit('train', t+.111, .117, 1.688, -.561, -6.8, .52)
        if j in [2, 3, 14, 15, 26, 27]:
            d.chord('keys', t, c[1:], 3.78, .154, -.287, .378)
    call = ('64:2 - 67 66 64:2 59 62:2 59 57 55:2 -:2 '
            '55 60:2 64 67!:3 64 63:2 59. - 54 59:3 '
            '64~:4 67 71:2 69 67:2 62:2 - 59 62 67 '
            '66:3 69 66:2 64 62 63:2 59:2 -:2 59 63')
    march = ('64!:3 69 72:2 71 69 67:2 64:3 62 59:2 '
             '60:2 64:2 69 72:2 69 71:2 67 64:3 -:2 '
             '72!:3 71 67:2 64:2 62:3 59 55 59 62:2 '
             '66:3 64 61 58:3 59!:3 63 66:2 71:2')
    d.melody('steel', 0, call, .533, -.093, .214, .211)
    d.melody('reed', 32, call, .467, .076, .265, .154)
    d.melody('clarinet', 64, march, .446, .085, .254, .18)
    d.melody('steel', 64, march, .21, -.258, .321)
    d.melody('reed', 96, call, .394, .114, .275, .208)
    d.melody('pluck', 96.022, call, .233, -.198, .266)
    finish(d, 32, 'Em', 'bass', 'steel', 3.489)
    d.note('reed', 128, 64, 2.01, .467, 0, .43, .246)


def sail(d):
    a = 'Fmaj Dm9 Gm9 C9 F6 F#o Gm9 C7'
    b = 'Bbmaj Bbm Am D7b Gm9 C9 Am D7'
    c = 'Bbmaj Bbm Am D7b Gm C9 Fmaj C7'
    for j, (root, *up) in enumerate(sections(a, b, a, c)):
        t = j*4
        pushes = [0, 1.5, 2.5] if not j % 2 else [0, 1, 2, 3.5]
        for pos in pushes:
            d.chord('steel', t+pos, up, .36 if pos != 0 else .68, .143, -.342, .203, .017)
            if j >= 8:
                d.chord('keys', t+pos+.037, up[1:], .81, .122, .318, .15, .004)
        for k in [0, 2]:
            note = root if k == 0 or j == 5 else root+7
            d.note('bass', t+k, note, 1.248, .596, -.063, .103)
            d.note('bass', t+k+1.5, note, .33, .318, -.063, .084)
            d.hit('box', t+k, .249, .29, 0, -4.3)
            d.hit('bongo', t+k+.75, .117, .188, .378, .39)
            d.hit('conga', t+k+1.5, .152, .234, .231, -2.29)
        for k in range(8):
            d.hit('shake', t+k*.5, .098 if k % 2 else .055, .154, -.491, 1.11)
        for k in ([1, 3] if j % 2 else [1.5, 3]):
            d.hit('rim', t+k, .11, .253, .308, -5.2, .23)
        if j in [0, 8, 16, 24]:
            d.hit('crash', t, .164, 1.97, .488, -1.07, .244)
        if j % 4 == 3:
            d.chord('harp', t+2, [v+12 for v in up], 1.04, .175, -.28, .346, .138)
    tide = ('- 69 72:2 76 72:2 69 65:2 64 62:2 - 65 69 '
            '70:3 69 67 62:2 65 64:3 62 60:2 -:2 '
            '69!:3 72 74:2 72 69 66:3 69 72 75:2 72 '
            '70:2 69 67:2 62 65 69 67:3 64 -:2 67 70')
    bridge = ('74:3 77 81 79:2 77 73:3 68 65:2 - 64 '
              '67:2 69:2 72 76 72:2 69!:3 66 63:2 60:2 '
              '62:3 65 69 70:2 69 67 65 64:2 62:2 -:2 ')
    d.melody('vibes', 0, tide, .514, .046, .332, .137)
    d.melody('flute', 32, bridge+'60:2 64 67 69:3 67 66:2 64 62:3 -:2', .462, -.09, .34)
    d.melody('piano', 64, tide, .486, .097, .266)
    d.melody('vibes', 64+.024, tide, .199, -.142, .362)
    d.melody('flute', 96, bridge+'65:4 69 72 76:2 70:2 67 64 60:2 64:2', .439, -.098, .366)
    finish(d, 32, 'F6', 'bass', 'keys', 3.61)
    d.chord('vibes', 128, [65, 69, 74, 79], 3.762, .273, -.104, .436, .168)


def orchard(d):
    # Two groups of three. Keep the footfalls light and the lead airborne.
    a = 'G D/F# Em C G/B Am D7 G'
    b = 'Em Bm C G/B Am Em D D7'
    c = 'C D G Em Am D7 G D7'
    for j, (root, *up) in enumerate(sections(a, b, a, c)):
        t = j*3
        for k in [0, 1.5]:
            d.note('bass', t+k, root+(7 if k else 0), .825, .545 if k == 0 else .348, .057, .18)
            d.chord('pluck', t+k+.5, up[1:3], .469, .264, -.343, .261, .014)
            d.note('harp', t+k+1, up[3], .899, .225, .367, .261)
            if j > 3 and (k or j % 3 == 0):
                d.hit('tamb', t+k+1, .046, .215, -.338, -2.89)
            if 7 < j < 30:
                d.hit('box', t+k, .26, .38, 0, -4.3)
                d.hit('clap', t+k+.5, .133, .249, .286, -.879, .35)
        if j in [7, 15, 23]:
            for k in range(4):
                d.hit('bongo', t+2+k*.25, .137+k*.037, .17, .416, -k*1.77)
        if j < 16 or j >= 24:
            d.chord('steel', t, up[:3], 1.77, .171, .136, .218, .047)
        if 16 <= j < 24:
            d.note('cello', t, root+12, 2.68, .199, .285, .333)
    chase = ('67. 71. 74. 79:2 78 76 74 69 66:2 62 64. 67. 71 76 74 71 72:3 67:2 64 '
             '62 67. 71 74:2 71 69 72 76 79 76 72 74!:2 69 66 64 66 67:4 - 62')
    den = ('64:2 67 71:2 74 71 69 66 62:2 - 64. 67. 72 76 79 76 74:3 71:2 - '
           '72 76 81 79:2 76 74 71 67 64 67 71 69:2 66 62 66 69 74:3 -:3')
    dash = ('76 79 84 83 81 79 78 76 74 69 71 72 71. 74. 79 83:2 79 76:3 74:2 71 '
            '72:2 76 79 76 72 74:2 69 66 62 66 67!:2 71 74:2 79 78:2 74 69 66 62')
    d.melody('recorder', 0, chase, .419, .034, .401, .125)
    d.melody('clarinet', 24, den, .454, -.082, .283)
    d.melody('solo', 48, chase, .521, .046, .348, .08)
    d.melody('marimba', 48+.018, chase, .143, -.264, .268, 0, -12)
    d.melody('flute', 72, dash, .417, .114, .412)
    d.melody('pluck', 72+.02, dash, .278, -.214, .222, 0, -12)
    finish(d, 32, 'G', 'bass', 'steel', 3.31)
    d.note('glock', 96, 79, 2.96, .168, .14, .432)


def parade(d):
    a = 'Cm9 F7 Cm9 F7 Ab7 G7 Cm9 G7'
    b = 'Fm Bb7 Eb C7 Fm D7b G9 G7'
    changes = sections(a, a, b, a)
    for j, (root, *up) in enumerate(changes):
        t = 4*j
        walk = [root, root+12, root+7, root+10, root+7, changes[(j+1) % 32][0]-1]
        for pos, length, pitch in zip([0, .75, 1.5, 2, 2.75, 3.5], [.585, .17, .384, .401, .23, .411], walk):
            d.note('round', t+pos, pitch, length, .674 if pos % 1 == 0 else .481, -.003, .078, 0, .376)
            if pos in [0, .75, 1.5, 2.75]:
                d.hit('thump', t+pos, .711, .24)
        for pos in [1, 3]:
            d.hit('sn', t+pos+.017, .447, .381, .096, .308, .277)
            d.hit('ghost', t+pos+.5, .089, .16, -.26, -2)
        for k in range(8):
            d.hit('hat' if k < 7 or j % 2 else 'open', t+k*.5, .083 if k % 2 == 0 else .154,
                  .221, -.401, .539)
        if j % 4 == 3:
            d.hit('open', t+3.5, .225, .312, -.339, -3.31)
        if j % 8 == 0:
            d.hit('crash', t, .189, 2, .423, -2.26)
        for off in ([.5, 1.75, 2.5] if j % 2 else [.5, 2.5, 3.25]):
            d.chord('keys', t+off, up, .326, .237, .296, .241, .008)
        if j in [1, 5, 9, 13, 17, 19, 22, 25, 29]:
            for off in [2.5, 3.25]:
                d.note('sax', t+off, up[1]-12, .312, .338, .309, .219)
                d.note('brass', t+off, up[2], .312, .247, -.353, .274)
    line = ('- 67. 70. 72!:2 75 74 70 69~:3 -:4 65 '
            '67!:2 63 60 63 65 66 67 69~:3 65:2 -:3 '
            '68~:2 72 75 78 75 72 68 67:2 65 62:2 59 60:2 '
            '63:2 67 70 72!:2 - 70 67:3 65 62. -:3')
    verse = ('65!:2 - 68 72:2 75 72 70:2 68 65:2 - 62 65 '
             '67 70 75~:3 74 70 67 64:3 67 70 -:3 '
             '72:2 68 65:2 68 72 75 78~:3 75 72 69:3 '
             '67!:2 - 62 65:2 69:2 71!:3 74 77:2 74 71')
    d.melody('brass', 0, line, .591, -.07, .284, .117)
    d.melody('sax', 32, line, .549, .147, .29, .141, -12)
    d.melody('piano', 64, verse, .641, -.073, .247, .084)
    d.melody('mute', 64+.035, verse, .19, .23, .267)
    d.melody('brass', 96, line, .536, -.113, .246, .116)
    d.melody('sax', 96+.027, line, .361, .179, .298, 0, -12)
    finish(d, 32, 'Cm9', 'round', 'keys', 3)
    d.note('brass', 128, 72, 1.61, .48, 0, .432, .244)


def canopy(d):
    a = 'Am G Am Em F Dm Em E7'
    b = 'F G C/E Am Dm F E7b E'
    for j, (root, *c) in enumerate(sections(a, b, a, b)):
        t = j*4
        for k in [0, 1.5, 2.5]:
            d.note('bass', t+k, root+(7 if k == 1.5 else 0), .861, .608 if not k else .368, 0, .11)
            d.note('marimba', t+k, root+12, 1.244, .376, -.224, .321)
            if j not in [0, 1, 16, 17]:
                d.hit('box', t+k, .366, .413, .09, -7.87)
        for k, i in enumerate([1, 0, 2, 1, 3, 2, 1, 0]):
            d.note('marimba', t+k*.5, c[i]+(12 if k in [2, 4] else 0), .658,
                   .21 if k % 2 else .164, .447, .387, .21)
            d.hit('shake', t+k*.5, .077 if k % 2 else .114, .197, -.527, -.26)
        for k, p in enumerate([.5, 1.25, 1.75, 2.25, 3, 3.5]):
            d.hit('conga' if k % 3 == 0 else 'bongo', t+p, .114+.093*(k % 2),
                  .365, -.272+k*.115, [1, -4, -.71][k % 3], .183)
        if j % 4 == 3:
            for k in range(4):
                d.hit('tom', t+3+k*.25, .109+.063*k, .493, .21-k*.161, -k*2.114, .286)
        if 3 <= j < 16 or 22 <= j:
            d.chord('violin', t, [c[0], c[2]], 3.97, .129, -.441, .375)
        if j in [0, 8, 16, 24]:
            d.hit('crash', t, .118, 2.18, -.442, -6.43, .473)
    bird = ('-:2 76 79 81!:2 79 76 74:2 - 71 74:2 76 74 '
            '72:4 - 69 72 76 71:3 - 67:2 -:2 '
            '69 72 76:2 81:2 - 79 77:3 74 69:3 72 '
            '71!:2 74 76:3 -:2 80~:3 76 71:2 -:2')
    answer = ('69:3 72 76:2 79 81 79:2 74 71 67:3 69 '
              '72!:2 76:2 79 76 72 67 69:3 72 76 79:3 '
              '77:3 74 72 69 65 69 72:2 69:2 65:2 69 72 '
              '71!:2 68 65:2 64 62 59 64:2 68:2 71:2 76:2')
    d.melody('flute', 0, bird, .424, .073, .369, .268)
    d.melody('clarinet', 32, answer, .486, .114, .361, .134, -12)
    d.melody('vibes', 64, bird, .466, -.082, .437, .19)
    d.melody('recorder', 96, answer, .357, .214, .316, .18)
    d.melody('horn', 96, answer, .281, -.203, .453, 0, -24)
    finish(d, 32, 'Am9', 'bass', 'harp', 3.87)
    d.note('flute', 128, 81, 2.942, .369, .093, .489, .287)


def watch(d):
    # Quiet enough to leave the gaps between the long notes audible.
    a = 'Dm9 Dm/C Bbmaj F/A Gm9 Dm/F As A7'
    b = 'Bbmaj C Fmaj Am Gm9 Bbmaj As A7b'
    for j, (root, *up) in enumerate(sections(a, b, a)):
        t = 3*j
        d.note('piano', t, root, 2.938, .468, .023, .317)
        d.note('piano', t+.062, root+12, 2.883, .264, -.105, .321)
        for k, u in enumerate(up):
            d.note('piano', t+.5+.5*k, u, 2.5-.5*k, .179-k*.012, -.281+k*.116, .312, .167)
        if 3 <= j < 20:
            d.note('cello', t, root+12, 2.948, .221, .239, .46)
        if 7 <= j < 19:
            d.chord('cloud', t, up, 3.24, .092, -.235, .446)
        if j in [0, 4, 8, 12, 16]:
            d.note('glock', t+.017, up[1]+24, 5.218, .093, .495, .511, .301)
        if j in [7, 15]:
            d.hit('ride', t, .068, 2.57, -.306, -6.114, .647)
    home = ('-:3 69 72 76 74:4 69:2 65:3 69:2 72 69:5 - '
            '67!:4 65 62 65:2 62:3 64 57:3 -:2 62 61:5 -')
    sea = ('62:3 65 69:2 67:2 72:3 76 77:4 76:2 72:3 69 67:2 '
           '70:3 74 77:2 81:4 79 77 76:3 69:2 74 73:4 69:2')
    d.melody('piano', 0, home, .554, .024, .329, .216)
    d.melody('solo', 24, sea, .394, -.113, .489, .138)
    d.melody('piano', 24.01, sea, .279, .146, .381, .103)
    d.melody('vibes', 48, home, .294, -.057, .414, .214)
    d.melody('piano', 48.019, home, .419, .097, .301)
    d.note('piano', 72, 38, 2.922, .429, 0, .475)
    d.chord('piano', 72.041, [50, 57, 62, 65, 69, 76], 2.681, .279, .032, .42, .084, .184)


catalogue = [
    (road, 121, 32, 4, 1.55, .75, 0),
    (lido, 83, 24, 4, 1.97, 1, .152),
    (divide, 99, 32, 3, 2.28, 0, 0),
    (freight, 133, 32, 4, 1.36, .67, .068),
    (sail, 112, 32, 4, 1.41, .75, .016),
    (orchard, 103, 32, 3, 1.47, .68, .022),
    (parade, 107, 32, 4, 1.14, .5, .049),
    (canopy, 116, 32, 4, 1.83, .75, .005),
    (watch, 68, 24, 3, 2.68, 1.5, 0),
]


def main():
    folder, target = Path(sys.argv[1]), Path(sys.argv[2])
    which = sys.argv[3:] or [str(i) for i in range(len(catalogue))]
    for key in which:
        song, *settings = catalogue[int(key)]
        d = Studio(folder, key, *settings)
        song(d)
        d.write(target)


if __name__ == '__main__':
    main()
