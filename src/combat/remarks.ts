// Brand's short remarks during a bout, picked at random so a bout does not
// read the same twice. Plain lines; the toast adds the score.
export type Moment = 'touched' | 'touch-player' | 'parried' | 'guarded-often'

const lines: Record<Moment, readonly string[]> = {
  touched: ['"Quick hands."', '"Hm. Again."', '"Lucky."', '"I felt that one."'],
  'touch-player': [
    '"Keep your arm up."',
    '"Too slow."',
    '"Watch the axe, not my eyes."',
    '"Again, and mind your feet."',
  ],
  parried: ['"Ha! Good catch."', '"You saw that coming."', '"Well read."'],
  'guarded-often': ['"Will you hide all day?"', '"Strike back, then!"'],
}

/** A remark for the moment, or the same one each time with a fixed random. */
export function remark(moment: Moment, random: () => number = Math.random) {
  const options = lines[moment]
  return options[Math.min(options.length - 1, Math.floor(random() * options.length))]!
}
