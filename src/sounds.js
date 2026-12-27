// Keep the web player and the single-file export on the same set of clips.
export const soundNames = [
  'move',
  'wood',
  'take-stone',
  'take-wood',
  'go-reward',
  'chess-reward',
  'piece-lost',
  'check',
  'win',
  'loss',
]

// In seconds, leave the foreground of the capture cue clear before the next sound.
export function moveDuration(s) {
  if (!s.last?.captures) return s.check ? 0.98 : 0.62
  if (s.game === 'go') return 1.2
  return s.check ? 1.17 : 0.85
}
