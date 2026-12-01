/*
 * Dehnübungen als Strichfiguren. Koordinaten im 200×200-Raster, Boden bei y = 186.
 * Jede Übung hat zwei Posen (A = leichte, B = tiefere Dehnung); die Animation pendelt ruhig dazwischen.
 * Kürzel: sh → beide Schultern, el/ha → beide Arme, hp → beide Hüftgelenke, kn/ft → beide Beine.
 * Bei Seitenansicht ist "L" die hintere (hellere) Körperseite, "R" die vordere.
 */
const FLOOR = 186;

const STAND_FRONT = {
  head: [100, 36], neck: [100, 52], hip: [100, 108],
  shL: [84, 58], shR: [116, 58],
  hpL: [92, 110], hpR: [108, 110],
  knL: [90, 148], knR: [110, 148], ftL: [89, 185], ftR: [111, 185]
};

export const STRETCHES = [
  {
    id: 'nacken',
    name: 'Nackendehnung',
    view: 'front',
    bilateral: true,
    secs: 30,
    area: 'Nacken',
    cues: ['Aufrecht stehen, Schultern locker hängen lassen.', 'Kopf zur Seite neigen, Ohr Richtung Schulter.', 'Hand liegt nur leicht auf dem Kopf – nicht ziehen.'],
    A: { ...STAND_FRONT, head: [105, 38], elL: [80, 85], haL: [78, 111], elR: [132, 42], haR: [105, 27] },
    B: { ...STAND_FRONT, head: [110, 41], elL: [80, 86], haL: [78, 113], elR: [135, 47], haR: [112, 30], shL: [84, 60] },
    focus: { A: [92, 50, 10], B: [92, 52, 12] }
  },
  {
    id: 'schulter',
    name: 'Schulter quer',
    view: 'front',
    bilateral: true,
    secs: 30,
    area: 'Schulter, oberer Rücken',
    cues: ['Rechten Arm gestreckt vor der Brust zur anderen Seite führen.', 'Mit dem anderen Unterarm sanft am Ellbogen heranziehen.', 'Schulter bleibt unten.'],
    A: { ...STAND_FRONT, elR: [98, 67], haR: [74, 72], elL: [74, 86], haL: [97, 70] },
    B: { ...STAND_FRONT, elR: [95, 65], haR: [69, 67], elL: [72, 84], haL: [94, 68] },
    focus: { A: [118, 60, 11], B: [118, 60, 13] }
  },
  {
    id: 'trizeps',
    name: 'Trizeps über Kopf',
    view: 'front',
    bilateral: true,
    secs: 30,
    area: 'Trizeps, Schulter',
    cues: ['Arm nach oben strecken, Ellbogen beugen.', 'Hand wandert hinter den Kopf zwischen die Schulterblätter.', 'Andere Hand drückt den Ellbogen sanft nach hinten-innen.'],
    A: { ...STAND_FRONT, elR: [114, 22], haR: [99, 46], elL: [88, 30], haL: [111, 23] },
    B: { ...STAND_FRONT, elR: [109, 20], haR: [96, 49], elL: [86, 28], haL: [107, 20] },
    focus: { A: [116, 40, 10], B: [114, 38, 12] }
  },
  {
    id: 'brust',
    name: 'Brustöffner',
    view: 'side',
    bilateral: false,
    secs: 30,
    area: 'Brust, vordere Schulter',
    cues: ['Hände hinter dem Rücken verschränken.', 'Arme gestreckt nach hinten-oben ziehen.', 'Brust öffnen, Blick geradeaus, nicht ins Hohlkreuz fallen.'],
    A: { head: [102, 36], neck: [101, 52], mid: [100, 80], hip: [100, 108], sh: [101, 57], el: [90, 84], ha: [82, 108], kn: [101, 147], ft: [101, 185] },
    B: { head: [106, 37], neck: [104, 53], mid: [102, 81], hip: [100, 108], sh: [104, 58], el: [86, 80], ha: [72, 98], kn: [101, 147], ft: [101, 185] },
    focus: { A: [110, 66, 10], B: [113, 66, 13] }
  },
  {
    id: 'seitbeuge',
    name: 'Seitbeuge',
    view: 'front',
    bilateral: true,
    secs: 30,
    area: 'Flanke, seitlicher Rumpf',
    cues: ['Hüftbreit stehen, eine Hand an die Hüfte.', 'Anderen Arm über den Kopf strecken und zur Seite neigen.', 'Becken bleibt gerade, nicht nach vorne kippen.'],
    A: {
      head: [90, 39], neck: [94, 54], mid: [98, 82], hip: [100, 108],
      shL: [79, 61], shR: [110, 57], elL: [66, 84], haL: [90, 104], elR: [110, 27], haR: [90, 12],
      hpL: [92, 110], hpR: [108, 110], knL: [86, 148], knR: [114, 148], ftL: [82, 185], ftR: [118, 185]
    },
    B: {
      head: [82, 43], neck: [88, 57], mid: [96, 83], hip: [100, 108],
      shL: [74, 65], shR: [104, 57], elL: [64, 88], haL: [90, 104], elR: [100, 27], haR: [76, 17],
      hpL: [92, 110], hpR: [108, 110], knL: [86, 148], knR: [114, 148], ftL: [82, 185], ftR: [118, 185]
    },
    focus: { A: [108, 78, 12], B: [106, 76, 15] }
  },
  {
    id: 'vorbeuge',
    name: 'Vorbeuge stehend',
    view: 'side',
    bilateral: false,
    secs: 40,
    area: 'Beinrückseite, unterer Rücken',
    cues: ['Aus der Hüfte nach vorne beugen, Knie leicht gebeugt.', 'Oberkörper hängen lassen, Arme locker Richtung Boden.', 'Ruhig ausatmen und mit jedem Atemzug etwas tiefer sinken.'],
    A: { hip: [92, 106], mid: [118, 104], neck: [140, 124], head: [148, 138], sh: [138, 127], el: [140, 152], ha: [142, 176], kn: [98, 146], ft: [101, 185] },
    B: { hip: [90, 106], mid: [114, 116], neck: [128, 147], head: [131, 162], sh: [127, 149], el: [127, 167], ha: [131, 184], kn: [97, 146], ft: [101, 185] },
    focus: { A: [95, 128, 12], B: [94, 128, 14] }
  },
  {
    id: 'quadrizeps',
    name: 'Oberschenkel vorne',
    view: 'side',
    bilateral: true,
    secs: 30,
    area: 'Oberschenkel vorne, Hüfte',
    cues: ['Auf einem Bein stehen, bei Bedarf an der Wand abstützen.', 'Ferse des anderen Beins zum Po ziehen.', 'Knie zeigen nach unten und bleiben nebeneinander, Becken leicht nach vorne schieben.'],
    A: {
      head: [100, 36], neck: [100, 52], mid: [100, 80], hip: [100, 108],
      shL: [100, 57], elL: [113, 80], haL: [127, 92], shR: [100, 57], elR: [91, 84], haR: [84, 112],
      knL: [101, 147], ftL: [101, 185], knR: [100, 147], ftR: [84, 116]
    },
    B: {
      head: [101, 36], neck: [101, 52], mid: [101, 80], hip: [101, 108],
      shL: [101, 57], elL: [114, 80], haL: [128, 92], shR: [101, 57], elR: [90, 82], haR: [82, 110],
      knL: [101, 147], ftL: [101, 185], knR: [97, 147], ftR: [81, 113]
    },
    focus: { A: [103, 128, 11], B: [102, 128, 13] }
  },
  {
    id: 'wade',
    name: 'Wade an der Wand',
    view: 'side',
    bilateral: true,
    secs: 30,
    area: 'Wade, Achillessehne',
    cues: ['Mit beiden Händen an der Wand abstützen.', 'Hinteres Bein gestreckt, Ferse bleibt am Boden.', 'Vorderes Knie beugen und Körper Richtung Wand schieben.'],
    wall: 156,
    A: {
      head: [131, 42], neck: [125, 56], mid: [114, 82], hip: [104, 108],
      sh: [124, 60], el: [139, 65], ha: [154, 62],
      knL: [124, 141], ftL: [128, 185], knR: [88, 146], ftR: [70, 185]
    },
    B: {
      head: [136, 46], neck: [130, 60], mid: [119, 85], hip: [108, 110],
      sh: [129, 63], el: [142, 70], ha: [154, 64],
      knL: [130, 142], ftL: [128, 185], knR: [90, 147], ftR: [70, 185]
    },
    focus: { A: [78, 166, 10], B: [79, 166, 12] }
  },
  {
    id: 'hueftbeuger',
    name: 'Hüftbeuger kniend',
    view: 'side',
    bilateral: true,
    secs: 30,
    area: 'Hüftbeuger, Leiste',
    cues: ['In den Ausfallschritt knien, hinteres Knie auf dem Boden (Unterlage nutzen).', 'Vorderes Knie über dem Fußgelenk.', 'Becken aufrichten und langsam nach vorne-unten schieben.'],
    A: {
      head: [97, 75], neck: [96, 90], mid: [95, 118], hip: [94, 147],
      sh: [96, 95], el: [112, 118], ha: [128, 140],
      knL: [132, 146], ftL: [134, 185], knR: [78, 183], ftR: [48, 182]
    },
    B: {
      head: [102, 79], neck: [101, 94], mid: [100, 122], hip: [100, 152],
      sh: [101, 99], el: [117, 121], ha: [131, 143],
      knL: [135, 148], ftL: [134, 185], knR: [78, 183], ftR: [48, 182]
    },
    focus: { A: [90, 156, 10], B: [94, 160, 12] }
  },
  {
    id: 'kind',
    name: 'Kind-Haltung',
    view: 'side',
    bilateral: false,
    secs: 45,
    area: 'Rücken, Schultern, Hüfte',
    cues: ['Auf die Fersen setzen, Knie etwas geöffnet.', 'Oberkörper zwischen den Knien ablegen.', 'Arme weit nach vorne strecken, tief in den Bauch atmen.'],
    A: {
      hip: [86, 165], mid: [112, 157], neck: [137, 166], head: [151, 172],
      sh: [137, 168], el: [160, 176], ha: [182, 182],
      kn: [121, 182], ft: [82, 184]
    },
    B: {
      hip: [84, 169], mid: [111, 162], neck: [139, 169], head: [153, 175],
      sh: [139, 171], el: [163, 179], ha: [188, 183],
      kn: [121, 182], ft: [82, 184]
    },
    focus: { A: [110, 156, 12], B: [110, 160, 14] }
  },
  {
    id: 'katzekuh',
    name: 'Katze-Kuh',
    view: 'side',
    bilateral: false,
    secs: 40,
    area: 'Wirbelsäule, Rücken',
    cues: ['Vierfüßlerstand: Hände unter den Schultern, Knie unter der Hüfte.', 'Ausatmen: Rücken rund machen, Kinn zur Brust (Katze).', 'Einatmen: Brust nach vorne, leichtes Hohlkreuz, Blick nach vorn (Kuh).'],
    tempo: 6,
    A: {
      hip: [82, 146], mid: [111, 112], neck: [141, 124], head: [152, 145],
      sh: [140, 127], el: [141, 155], ha: [140, 185],
      kn: [84, 183], ft: [48, 184]
    },
    B: {
      hip: [82, 144], mid: [111, 146], neck: [141, 124], head: [156, 108],
      sh: [140, 127], el: [141, 155], ha: [140, 185],
      kn: [84, 183], ft: [48, 184]
    },
    focus: { A: [111, 120, 12], B: [111, 138, 12] }
  },
  {
    id: 'schmetterling',
    name: 'Schmetterling',
    view: 'front',
    bilateral: false,
    secs: 40,
    area: 'Innenseite Oberschenkel, Hüfte',
    cues: ['Aufrecht sitzen, Fußsohlen aneinander.', 'Füße mit den Händen halten, Knie sinken zur Seite.', 'Rücken lang machen, optional leicht nach vorne neigen.'],
    A: {
      head: [100, 96], neck: [100, 112], mid: [100, 142], hip: [100, 170],
      shL: [86, 118], shR: [114, 118], elL: [80, 148], haL: [96, 177], elR: [120, 148], haR: [104, 177],
      hpL: [90, 172], hpR: [110, 172], knL: [58, 164], knR: [142, 164], ftL: [96, 182], ftR: [104, 182]
    },
    B: {
      head: [100, 101], neck: [100, 117], mid: [100, 145], hip: [100, 170],
      shL: [86, 122], shR: [114, 122], elL: [79, 150], haL: [96, 177], elR: [121, 150], haR: [104, 177],
      hpL: [90, 172], hpR: [110, 172], knL: [55, 174], knR: [145, 174], ftL: [96, 182], ftR: [104, 182]
    },
    focus: { A: [76, 168, 11], B: [76, 172, 13] }
  }
];

export const STRETCH_BY_ID = Object.fromEntries(STRETCHES.map((s) => [s.id, s]));

export const PRESET_ROUTINES = [
  {
    id: 'preset-taeglich',
    name: 'Täglich 10 Min',
    preset: true,
    items: [
      ['katzekuh', 40],
      ['hueftbeuger', 30],
      ['quadrizeps', 30],
      ['vorbeuge', 45],
      ['wade', 30],
      ['schmetterling', 40],
      ['brust', 30],
      ['schulter', 30],
      ['nacken', 30],
      ['kind', 45]
    ].map(([stretchId, secs]) => ({ stretchId, secs }))
  },
  {
    id: 'preset-ganzkoerper',
    name: 'Ganzkörper',
    preset: true,
    items: STRETCHES.map((s) => ({ stretchId: s.id, secs: 30 }))
  },
  {
    id: 'preset-laufen',
    name: 'Nach dem Laufen',
    preset: true,
    items: ['vorbeuge', 'quadrizeps', 'wade', 'hueftbeuger', 'schmetterling', 'kind'].map((id) => ({ stretchId: id, secs: 30 }))
  },
  {
    id: 'preset-schreibtisch',
    name: 'Morgens & Schreibtisch',
    preset: true,
    items: ['nacken', 'schulter', 'trizeps', 'brust', 'seitbeuge', 'katzekuh'].map((id) => ({ stretchId: id, secs: 30 }))
  }
];

export const PREP_SECS = 5;
export const SWITCH_SECS = 5;

/** Ablauf einer Routine als Schritte (inkl. Seiten). */
export function buildSteps(routine) {
  const steps = [];
  for (const it of routine.items) {
    const s = STRETCH_BY_ID[it.stretchId];
    if (!s) continue;
    if (s.bilateral) {
      steps.push({ stretch: s, secs: it.secs, side: 'rechts' });
      steps.push({ stretch: s, secs: it.secs, side: 'links' });
    } else steps.push({ stretch: s, secs: it.secs, side: null });
  }
  return steps;
}

export function routineDuration(routine) {
  const steps = buildSteps(routine);
  return steps.reduce((a, s) => a + s.secs, 0) + PREP_SECS + Math.max(0, steps.length - 1) * SWITCH_SECS;
}

export { FLOOR };
