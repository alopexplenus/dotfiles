import { atom, read, update } from 'claude-code'
import type { Lid } from '../types'
import type { EngineInterface, Register, Timer } from 'claude-code'

// Port of ~/.local/bin/eyes: two 16x10 grayscale eyes, rounded corners,
// a per-row gray fade, and a lid that sweeps down and back up to blink.
const EYE_W = 16
const EYE_H = 10
const GAP = '    '
const BLOCK = '\u259d' // upper right block
const REST_GRAY = [
  '#3a3a3a', '#5f5f5f', '#8a8a8a', '#a6a6a6', '#b3b3b3',
  '#b3b3b3', '#b3b3b3', '#b3b3b3', '#b3b3b3', '#b3b3b3',
]
const LID_CLOSED_GRAY = '#2a2a2a'
const LIDS = [1, 2, 3, 4, 5, 6, 7, 8, 7, 6, 5, 4, 3, 2, 1, 0]
const FRAME_MS = 30
const PAUSE_MS = 4000
const START_DELAY_MS = 800

// Lid row L: rows 1..L drawn in the closed gray (0 = fully open).
const lid = atom({ plugin: 'eyes-mascot', key: 'lid' } as const, 0)

function masked(row: number, col: number): boolean {
  const k = row === 1 || row === EYE_H ? 2 : row === 2 || row === EYE_H - 1 ? 1 : 0
  return k > 0 && (col <= k || col > EYE_W - k)
}

function rowBlocks(row: number): string {
  let out = ''
  for (let col = 1; col <= EYE_W; col++) out += masked(row, col) ? ' ' : BLOCK
  return out
}

const ROWS = Array.from({ length: EYE_H }, (_, i) => {
  const b = rowBlocks(i + 1)
  return b + GAP + b
})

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

export const register: Register = on => {
  // Fires once per process (and on each hot reload), not on /clear.
  on('session.start', async ($, e, next) => {
    const result = await next(e)
    await update($, lid, () => 0)
    startBlinking($)
    return result
  })

  // /clear brings the logo back, so start blinking again.
  on('session.end', async ($, e, next) => {
    const result = await next(e)
    if (e.reason === 'clear') {
      await update($, lid, () => 0)
      startBlinking($)
    }
    return result
  })

  // A real prompt scrolls the logo away; slash commands (like /clear) don't stop it.
  on('prompt.submit', ($, e, next) => {
    if (!e.command) {
      stopBlinking()
      void update($, lid, () => 0).catch(() => undefined)
    }
    return next(e)
  })

  on('ui.render', { component: 'Welcome' }, async ($, e, next) => {
    const { Box, Text } = $.ui.resolve(e)
    const L = e.props.isLive ? await read($, lid) : 0
    const info = [
      `Claude Code v${e.props.version}`,
      e.props.model,
      e.props.plan,
      e.props.cwd,
      e.props.agent ? `agent: ${e.props.agent}` : '',
    ].filter(Boolean)

    return (
      <Box flexDirection="row" paddingLeft={4} marginY={1}>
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
  })
}
