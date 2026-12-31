// An original, fixed-layout sample. No connection to the user's EPUB database.
export const chapters = [
  ['The blue hour', 'River', 'Before the sun reached the valley, a single line of light found the water.',
    'I left the house while the moon was still caught in the fig tree. At the bend in the path, the sound of the river rose through the trees. It was a little louder than I remembered.',
    'On the bank I put down my bag. A kingfisher stitched the two shores together with one bright thread. For a long time I stood there, holding the ends.'],
  ['A map of rain', 'Foothills', 'The first drops drew dark islands on the warm stone.',
    'At noon I unfolded the map on a flat rock. A cloud had settled over the pass and erased the mountain I was looking for. On paper its contour was still perfectly clear.',
    'When the rain began, I folded the map away. A small brown frog came out from under my boot. We waited together for the road to come back.'],
  ['The long ascent', 'Ridge', 'Above the trees, the wind learned a different language.',
    'Every dozen steps I found a reason to stop. A silver scrap of lichen. The track of a hare. A small white shell so far from the sea that I turned it over twice.',
    'From the ridge I could see the road I had taken that morning. A whole day of walking, and I could cover it with my thumb.'],
  ['Under the pines', 'Forest', 'There was a room in the forest where the light came down in columns.',
    'A fallen tree had opened the roof of the wood. Inside the circle of sunlight, a hundred young trees were growing so close together that their needles touched.',
    'I sat on the old trunk to eat an orange. When I stood up, a little of the forest came with me, resin on my sleeves and a feather in my hair.'],
  ['The silver lake', 'Shallows', 'For one still minute, the mountain stood on its head.',
    'I came upon the lake by accident. There was no mark for it on the map, only a little space between two lines of hills. The surface held a second sky.',
    'A beetle crossed the water at my feet. The circles of its passing travelled all the way to the far shore, and the mountain broke into pieces of light.'],
  ['Lanterns', 'Meadow', 'Night arrived quietly, one small light at a time.',
    'There was a path through the meadow that I had missed in daylight. At dusk a row of pale flowers opened along it, each one the size of a coin.',
    'I had brought a lantern. I left it in my bag. By the time I reached the gate I could see the fine wire of a spider’s web stretched across the latch.'],
  ['A field of stars', 'High pass', 'The sky was so close I could hear the frost forming.',
    'At the shelter, someone had left a pencil and a book of names. Each traveller had written the hour of arrival, the state of the weather and the distance to the next spring.',
    'Between two entries a child had drawn the crooked outline of the hills. I took the book outside. Even in the dark, every peak was in its proper place.'],
  ['Homeward', 'Valley', 'The river knew the way home long before I did.',
    'At the last turn I stopped to listen. From somewhere below came the rattle of a bicycle on the wooden bridge, then the call of a woman gathering her hens.',
    'The fig tree leaned over the roof as it always had. One yellow leaf came loose and landed on my shoulder. I carried it inside and pressed it between these pages.'],
];

export const pages = chapters.length * 2;
export const pad = n => String(n).padStart(2, '0');

export function releaseTurn(progress, velocity) {
  // Velocity is measured in page widths per second, toward the destination.
  if (velocity < -0.8) return false;
  return progress >= 0.5 || (progress > 0.08 && velocity > 0.8);
}

export function readProgress(raw) {
  try {
    const state = JSON.parse(raw);
    const valid = (key, values) => values.includes(state?.[key]) ? state[key] : values[0];
    return {
      spread: Number.isInteger(state?.spread) ? Math.min(chapters.length - 1, Math.max(0, state.spread)) : 0,
      open: state?.open === true,
      mode: valid('mode', ['book', 'classic']),
      cover: valid('cover', ['spruce', 'claret', 'indigo']),
      paper: valid('paper', ['ivory', 'white', 'antique']),
      desk: valid('desk', ['linen', 'sage', 'walnut', 'midnight']),
      sound: state?.sound === true,
      motion: valid('motion', ['system', 'quick', 'instant']),
    };
  } catch {
    return readProgress(null);
  }
}
