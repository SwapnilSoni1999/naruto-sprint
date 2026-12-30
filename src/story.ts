export const duration = 32
export const media = (asset: string) => './media/' + asset
export const chapters = [
  {
    title: 'The Dream',
    symbol: '夢',
    location: 'Mirror Dawn Lake',
    color: '#ff852b',
    lines: ['A boy with', 'a dream.'],
    copy: 'Before the village knew his name, he already knew who he would become.',
    start: 0,
    entry: 0.35,
    poster: 4.55,
    hide: [[6.92, 7.89]],
    forms: [
      {
        at: 0,
        name: 'Childhood',
        body: 'On the swing outside the Academy, Naruto watches other children leave with their families. He decides that one day, everyone in the village will know his name.',
      },
      {
        at: 3.22,
        name: 'The Academy',
        body: 'Goggles on, paint bucket in hand, he climbs the Hokage Monument. If nobody will look his way, a little trouble ought to do it.',
      },
      {
        at: 6.89,
        name: 'Genin',
        body: 'Iruka takes off his own forehead protector and ties it around Naruto’s head. The first person to see him as a shinobi is the teacher he nearly drove mad.',
      },
    ],
  },
  {
    title: 'The Struggle',
    symbol: '闘',
    location: 'Torii Avenue',
    color: '#ff6645',
    lines: ['The fire', 'within.'],
    copy: 'Carrying a power he never asked for, he chose to become stronger.',
    start: 7.89,
    entry: 8,
    poster: 12.98,
    hide: [
      [7.89, 9.25],
      [15.4, 15.78],
    ],
    forms: [
      {
        at: 7.89,
        name: 'One-Tail',
        body: 'At the Valley of the End, Naruto reaches for Sasuke as red chakra wraps around him. A single tail rises from the cloak. He is terrified of losing his friend.',
      },
      {
        at: 8.89,
        name: 'Shippuden',
        body: 'After years on the road with Jiraiya, Naruto returns to the Hidden Leaf. He has outgrown his old jacket. The promise he made to Sakura still fits.',
      },
      {
        at: 12.11,
        name: 'Sage Mode',
        body: 'On Mount Myōboku, Naruto learns the hardest lesson for someone who has spent his whole life moving. To feel the energy of the world, he has to sit perfectly still.',
      },
    ],
  },
  {
    title: 'The Bond',
    symbol: '絆',
    location: 'Lagoon Causeway',
    color: '#ffc04b',
    lines: ['Two hearts.', 'One will.'],
    copy: 'The power he once feared became the strength that ran beside him.',
    start: 15.78,
    entry: 16,
    poster: 16.7,
    hide: [
      [18.06, 20.99],
      [23.05, 23.67],
    ],
    forms: [
      {
        at: 15.78,
        name: 'Nine-Tails Chakra Mode',
        body: 'At the waterfall, Naruto meets the part of himself that still resents the village. He holds that angry boy close. Soon, the red chakra gives way to gold.',
      },
      {
        at: 18.56,
        name: 'Kurama Mode',
        body: 'An open gate. Two fists touching. For once, Naruto and Kurama are on the same side of the bars. They enter the fight together.',
      },
      {
        at: 20.89,
        name: 'Six Paths Sage Mode',
        body: 'With chakra from all nine tailed beasts and a gift from Hagoromo, Naruto returns to the battlefield. This time he runs alongside Sasuke.',
      },
    ],
  },
  {
    title: 'The Legacy',
    symbol: '火',
    location: 'Lantern Lake',
    color: '#76dbff',
    lines: ['The seventh', 'Hokage.'],
    copy: 'The boy who wanted to be seen became the man who watched over everyone.',
    start: 23.67,
    entry: 24,
    poster: 29.58,
    hide: [
      [23.67, 24.22],
      [31.46, 32],
    ],
    forms: [
      {
        at: 23.67,
        name: 'The Last',
        body: 'A scarf, knitted one stitch at a time, helps Naruto understand how long Hinata has believed in him. After the war, a different kind of future comes into view.',
      },
      {
        at: 27.14,
        name: 'Seventh Hokage',
        body: 'His face joins the stone faces he used to cover in paint. From the office below the monument, he can see the village that finally feels like home.',
      },
    ],
  },
].map((chapter, id) => ({
  ...chapter,
  id,
  number: '0' + (id + 1),
  thumbnail: media('seal' + id + '.jpg'),
  wide: media('wide' + id + '.jpg'),
  tall: media('tall' + id + '.jpg'),
  forms: chapter.forms.map((form, i) => ({ ...form, image: media('form' + (id * 3 + i) + '.jpg') })),
}))

export const chapterAt = (time: number) => chapters.findLastIndex((c) => c.start <= time)
export const wrap = (index: number) => (index + chapters.length) % chapters.length
