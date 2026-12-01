/* Startübungen – frei änderbar */
export const SEED_EXERCISES = [
  { name: 'Bankdrücken', kind: 'weight', group: 'Brust' },
  { name: 'Schrägbankdrücken (Kurzhantel)', kind: 'weight', group: 'Brust' },
  { name: 'Kniebeuge', kind: 'weight', group: 'Beine' },
  { name: 'Kreuzheben', kind: 'weight', group: 'Rücken' },
  { name: 'Rudern vorgebeugt', kind: 'weight', group: 'Rücken' },
  { name: 'Latziehen', kind: 'weight', group: 'Rücken' },
  { name: 'Schulterdrücken', kind: 'weight', group: 'Schultern' },
  { name: 'Seitheben', kind: 'weight', group: 'Schultern' },
  { name: 'Bizepscurls', kind: 'weight', group: 'Arme' },
  { name: 'Trizepsdrücken am Kabel', kind: 'weight', group: 'Arme' },
  { name: 'Beinpresse', kind: 'weight', group: 'Beine' },
  { name: 'Rumänisches Kreuzheben', kind: 'weight', group: 'Beine' },
  { name: 'Liegestütze', kind: 'bodyweight', group: 'Brust' },
  { name: 'Klimmzüge', kind: 'bodyweight', group: 'Rücken' },
  { name: 'Dips', kind: 'bodyweight', group: 'Arme' },
  { name: 'Ausfallschritte', kind: 'bodyweight', group: 'Beine' },
  { name: 'Crunches', kind: 'bodyweight', group: 'Bauch/Core' },
  { name: 'Plank', kind: 'time', group: 'Bauch/Core' },
  { name: 'Seitstütz', kind: 'time', group: 'Bauch/Core' }
];

/* Beispiel-Trainings (nutzen die Namen oben) */
export const SEED_WORKOUTS = [
  {
    name: 'Ganzkörper A',
    items: [
      ['Kniebeuge', 3, 8],
      ['Bankdrücken', 3, 8],
      ['Rudern vorgebeugt', 3, 10],
      ['Plank', 3, 45]
    ]
  },
  {
    name: 'Zuhause (ohne Geräte)',
    items: [
      ['Liegestütze', 3, 12],
      ['Ausfallschritte', 3, 12],
      ['Crunches', 3, 15],
      ['Plank', 3, 40]
    ]
  }
];

/* Basis-Lebensmittel, Richtwerte pro 100 g (Nährwerte wie auf deutschen Etiketten) */
export const BASIC_FOODS = [
  ['Haferflocken', 372, 13.5, 58.7, 7, [['Portion', 50]]],
  ['Banane', 93, 1.2, 20, 0.2, [['1 Stück', 120]]],
  ['Apfel', 54, 0.3, 11.4, 0.4, [['1 Stück', 150]]],
  ['Ei (Hühnerei)', 155, 13, 1.1, 11, [['1 Ei (M)', 58]]],
  ['Hähnchenbrust (roh)', 110, 23, 0, 1.5, [['1 Filet', 150]]],
  ['Reis (gekocht)', 130, 2.7, 28, 0.3, [['Portion', 180]]],
  ['Reis (roh)', 349, 7, 78, 0.6, [['Portion', 70]]],
  ['Nudeln (roh)', 355, 12.5, 70, 1.5, [['Portion', 100]]],
  ['Nudeln (gekocht)', 158, 5.8, 31, 0.9, [['Portion', 220]]],
  ['Kartoffeln (gekocht)', 72, 2, 15, 0.1, [['Portion', 250]]],
  ['Vollkornbrot', 220, 7.5, 40, 1.5, [['1 Scheibe', 50]]],
  ['Toastbrot', 260, 8, 48, 3.5, [['1 Scheibe', 25]]],
  ['Brötchen (Weizen)', 255, 8.5, 50, 1.5, [['1 Stück', 60]]],
  ['Magerquark', 67, 12, 4, 0.3, [['Becher', 250]]],
  ['Skyr natur', 63, 11, 4, 0.2, [['Becher', 150]]],
  ['Joghurt 3,5 %', 65, 3.4, 4.7, 3.5, [['Becher', 150]]],
  ['Milch 1,5 %', 47, 3.4, 4.9, 1.5, [['1 Glas', 200]]],
  ['Gouda', 356, 25, 0, 27, [['1 Scheibe', 25]]],
  ['Lachs (roh)', 208, 20, 0, 13, [['1 Filet', 125]]],
  ['Thunfisch (eigener Saft)', 116, 26, 0, 1, [['1 Dose', 150]]],
  ['Rinderhackfleisch', 250, 17, 0, 20, [['Portion', 125]]],
  ['Linsen (gekocht)', 116, 9, 17, 0.4, [['Portion', 150]]],
  ['Brokkoli', 35, 3, 3, 0.4, [['Portion', 200]]],
  ['Tomate', 18, 0.9, 2.6, 0.2, [['1 Stück', 100]]],
  ['Gurke', 12, 0.6, 1.8, 0.1, [['Portion', 150]]],
  ['Paprika', 31, 1, 5, 0.3, [['1 Stück', 150]]],
  ['Avocado', 160, 2, 4, 15, [['½ Avocado', 75]]],
  ['Olivenöl', 884, 0, 0, 100, [['1 EL', 10]]],
  ['Butter', 741, 0.7, 0.6, 83, [['1 Portion', 10]]],
  ['Erdnussbutter', 600, 25, 14, 50, [['1 EL', 15]]],
  ['Mandeln', 600, 21, 6, 52, [['1 Handvoll', 30]]],
  ['Whey-Proteinpulver', 380, 75, 8, 6, [['1 Messlöffel', 30]]]
].map(([name, kcal, protein, carbs, fat, units]) => ({
  id: 'basic-' + name.toLowerCase().replace(/[^a-z0-9äöüß]+/g, '-'),
  name,
  kcal,
  protein,
  carbs,
  fat,
  units: units.map(([label, g]) => ({ label, g })),
  source: 'basic'
}));

export const MEALS = [
  { id: 'breakfast', label: 'Frühstück' },
  { id: 'lunch', label: 'Mittagessen' },
  { id: 'dinner', label: 'Abendessen' },
  { id: 'snack', label: 'Snacks' }
];

export function defaultMeal() {
  const h = new Date().getHours();
  if (h < 10) return 'breakfast';
  if (h < 15) return 'lunch';
  if (h < 17) return 'snack';
  if (h < 21) return 'dinner';
  return 'snack';
}
