# OLLIE-OOP — Tokyo Funk League

A browser-based, single-player 3D arcade basketball game on inline skates. It's cel-shaded,
graffiti-soaked and has an electro-funk soundtrack. You play 3v3 with NPC teammates and opponents
in skatepark arenas built from quarter pipes, rails and kickers.

Everything is generated in code at boot: models, textures, graffiti, the sample bank and the music.
There are no external asset files.

## Run it

```bash
npm install
npm run dev        # http://localhost:5173 (also exposed on your LAN for phones/tablets)
npm run build      # static build in dist/
npm run preview    # serve the build
```

## Controls

| Action | Keyboard / Mouse | Gamepad | Touch |
|---|---|---|---|
| Skate | WASD / arrows | Left stick | Drag on the left side |
| Camera | Mouse (click to lock), C to recentre | Right stick | Drag on the right side |
| Jump / ollie | Space | A | JUMP |
| Shoot (hold, release on the line) / dunk near the rim | J or left click | X | SHOOT |
| Pass (aims with the stick) / call for the ball | K or right click | B | PASS |
| Steal | L / E | Y | STEAL |
| Boost (ram the ball carrier to body-check) | Shift | LT / RT | BOOST |
| Air trick (spin) | Q | LB / RB | TRICK |
| Pause | Esc / P | Start | II |

**Core loop:** skate and grind to string combos. Combos refill **BOOST** and charge **FUNK**.
A full FUNK meter makes your next shot or dunk a guaranteed **+1 Funk Shot**. Land spins cleanly,
because bailing drops the ball. Rails and kickers feed straight into air dunks.

## Code map

```
src/
  config.ts           tuning constants (physics, ball, hoop, match, style)
  core/               input (kb/mouse/gamepad/touch), math helpers
  render/             toon materials + ink outlines, canvas textures, sky/skyline, particles/overlay
  world/              height-field collision (quarter pipes, kickers, boxes, rails), hoops, arena builder
  game/               skater physics/state, ball physics, AI, chase camera, match logic, roster
  audio/              sample synthesis, sampler/mixer engine, step sequencer, composed tracks
  ui/                 HUD, menus, touch controls
```

The music is sequenced from hand-written patterns in `src/audio/tracks.ts`, using samples rendered
at boot (`src/audio/samples.ts`): breakbeats, slap bass, FM e-piano, brass stabs, orchestra hits,
formant-synth vocal chops and turntable scratches. The game fires quantised stingers on scores,
dunks and Funk shots.

Performance target: integrated graphics. The renderer has no shadow maps and no post-processing, merges
static geometry, uses blob shadows and dynamic resolution (Settings → Graphics → AUTO).

## Roadmap

1. ~~Aesthetic~~ (cel shading, ink, graffiti, skyline, UI)
2. ~~Core loop~~ (skate, shoot, pass, steal, dunk, style → funk)
3. Environments: more arenas (storm-drain canal, highway interchange, shrine, mall atrium, maglev yard)
4. Systems: power-ups, hazards, graffiti tagging spots, deeper AI roles, replays
5. Content: tournament ladder, trick challenges, 1v1 / H-O-R-S-E, unlockables
6. Characters: full crews with signature moves
7. Story: pirate-radio framing, rival crews, comic-panel cutscenes
