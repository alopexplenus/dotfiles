# eyes-mascot

A Claude Code mod that replaces the welcome logo's mascot with the two
grayscale block eyes from `~/.local/bin/eyes`: 24x8 cells each, a domed
top (row widths 15, 19, 22, 23, 23, then 24) curving mostly on the outside,
flat bottoms, a per-row gray fade. The eyes blink once when the logo appears,
then double-blink every 4 seconds until the first prompt. The version, model,
plan and folder lines stay beside the eyes. Terminal only; needs truecolor.

## Install

At the prompt of a Claude Code terminal session:

```
/plugin install eyes-mascot --marketplace alopexplenus/dotfiles
```

Or from a shell:

```
claude plugin install eyes-mascot --marketplace alopexplenus/dotfiles
```

In these dotfiles it is enabled by default via `extraKnownMarketplaces` and
`enabledPlugins` in `.claude/settings.json`.
