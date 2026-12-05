export type Lid = number

declare module 'claude-code' {
  interface PluginState {
    'eyes-mascot': { lid: Lid }
  }
}
