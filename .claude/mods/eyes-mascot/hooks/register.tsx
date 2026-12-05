import { atom, read, update } from 'claude-code'
import type { Lid } from '../types'
import type {
  BoxProps,
  ElementConstructor,
  EngineInterface,
  Register,
  RenderElement,
  TextProps,
  Timer,
} from 'claude-code'

// Port of ~/.local/bin/eyes, reshaped after mystuff/maxim.jpeg: two 24x8
// grayscale eyes, domed tops that curve mostly on the outer side, flat
// bottoms, a per-row gray fade, and a lid that sweeps down and back up to blink.
const EYE_W = 24
const EYE_H = 8
const GAP = '    '
const BLOCK = '\u259d' // upper right block
const REST_GRAY = [
  '#333333', '#545454', '#797979', '#929292',
  '#9e9e9e', '#9e9e9e', '#9e9e9e', '#9e9e9e',
]
const LID_CLOSED_GRAY = '#2a2a2a'
// At rest the lid covers the top row, as if a blink were just starting.
const RESTING_LID = 1
const LIDS = [2, 3, 4, 5, 6, 7, 8, 7, 6, 5, 4, 3, 2, RESTING_LID]
const FRAME_MS = 30
const PAUSE_MS = 4000
const START_DELAY_MS = 800

// Lid row L: rows 1..L drawn in the closed gray.
const lid = atom({ plugin: 'eyes-mascot', key: 'lid' } as const, RESTING_LID)

// Cells blanked from the top rows: a wide curve on each eye's outer corner,
// a small one on the inner corner. Bottoms stay square.
// Row widths top to bottom: 15, 19, 22, 23, 23, then 24 for the rest.
const OUTER_STEPS = [7, 4, 2, 1, 1]
const INNER_STEPS = [2, 1]

function rowBlocks(row: number, isLeft: boolean): string {
  const outer = OUTER_STEPS[row - 1] ?? 0
  const inner = INNER_STEPS[row - 1] ?? 0
  const left = isLeft ? outer : inner
  const right = isLeft ? inner : outer
  return ' '.repeat(left) + BLOCK.repeat(EYE_W - left - right) + ' '.repeat(right)
}

const ROWS = Array.from(
  { length: EYE_H },
  (_, i) => rowBlocks(i + 1, true) + GAP + rowBlocks(i + 1, false),
)

async function blink($: EngineInterface): Promise<void> {
  for (const L of LIDS) {
    await update($, lid, (): Lid => L)
    await $.clock.sleep(FRAME_MS)
  }
}

let blinkTimer: Timer | undefined
let startTimer: Timer | undefined
let isAnimating = false

async function cycle($: EngineInterface, double: boolean): Promise<void> {
  if (isAnimating) return
  isAnimating = true
  try {
    await blink($)
    if (double) await blink($)
  } finally {
    isAnimating = false
  }
}

// One blink once the logo is up, then a double blink every PAUSE_MS.
function startBlinking($: EngineInterface): void {
  stopBlinking()
  startTimer = $.clock.after(START_DELAY_MS, () => void cycle($, false))
  blinkTimer = $.clock.every(PAUSE_MS, () => void cycle($, true))
}

function stopBlinking(): void {
  startTimer?.cancel()
  blinkTimer?.cancel()
  startTimer = undefined
  blinkTimer = undefined
}

type WelcomeInfo = {
  version: string
  model: string
  plan: string
  cwd: string
  agent: string | null
}

function drawWelcome(
  Box: ElementConstructor<BoxProps>,
  Text: ElementConstructor<TextProps>,
  L: number,
  p: WelcomeInfo,
  marginBottom: number,
): RenderElement {
  const info = [
    `Claude Code v${p.version}`,
    p.model,
    p.plan,
    p.cwd,
    p.agent ? `agent: ${p.agent}` : '',
  ].filter(Boolean)

  return (
    <Box flexDirection="row" paddingLeft={4} marginBottom={marginBottom}>
      <Box flexDirection="column">
        {ROWS.map((text, i) => (
          <Text key={`r${i}`} color={i + 1 <= L ? LID_CLOSED_GRAY : REST_GRAY[i]}>
            {text}
          </Text>
        ))}
      </Box>
      <Box flexDirection="column" justifyContent="center" paddingLeft={3}>
        {info.map((line, i) =>
          i === 0 ? (
            <Text key={`i${i}`} bold>{line}</Text>
          ) : (
            <Text key={`i${i}`} dimColor>{line}</Text>
          ),
        )}
      </Box>
    </Box>
  )
}

export const register: Register = on => {
  // Fires once per process (and on each hot reload), not on /clear.
  on('session.start', async ($, e, next) => {
    const result = await next(e)
    await update($, lid, () => RESTING_LID)
    startBlinking($)
    return result
  })

  // /clear brings the logo back, so start blinking again.
  on('session.end', async ($, e, next) => {
    const result = await next(e)
    if (e.reason === 'clear') {
      await update($, lid, () => RESTING_LID)
      startBlinking($)
    }
    return result
  })

  // A real prompt scrolls the logo away; slash commands (like /clear) don't stop it.
  on('prompt.submit', ($, e, next) => {
    if (!e.command) {
      stopBlinking()
      void update($, lid, () => RESTING_LID).catch(() => undefined)
    }
    return next(e)
  })

  on('ui.render', { component: 'Welcome' }, async ($, e) => {
    const { Box, Text } = $.ui.resolve(e)
    const L = e.props.isLive ? await read($, lid) : RESTING_LID
    // Pull the transcript up into the blank line the engine leaves below the logo.
    return drawWelcome(Box, Text, L, e.props, -1)
  }).catch(async ($, e) => {
    // Where a negative margin is refused: the same drawing without it.
    const { Box, Text } = $.ui.resolve(e)
    const L = e.props.isLive ? await read($, lid) : RESTING_LID
    return drawWelcome(Box, Text, L, e.props, 0)
  })
}
