# TOKYO SKY RIOT — Street Hoops on Wheels

A browser-based, single-player 3D arcade basketball game on inline skates. It's cel-shaded,
graffiti-soaked and has an electro-funk soundtrack. You play 3v3 with NPC teammates and opponents
in skatepark arenas built from quarter pipes, rails and kickers.

Models, textures, graffiti and the synth instruments are generated in code at boot. The vocals,
scratches and breakbeats are real recordings: CC0 (public domain) samples from freesound.org, cut and
processed by `tools/build_samples.py` into `public/samples/`. Credits are in `public/samples/CREDITS.md`.

[![Sizzle reel: one second on each court](docs/sizzle.webp)](docs/sizzle.mp4)

▶ **[Watch the 40-second sizzle reel with music](docs/sizzle.mp4)**: every court, each with its own track, plus match
setup and Road Trip. The reel is rendered from the game itself by `node tools/make_reel.cjs` (needs a running
`npm run dev`, Playwright and ffmpeg).

![Title screen over Shibuya Skydeck](docs/screenshots/title.jpg)

| | |
|---|---|
| ![Shibuya Skydeck](docs/screenshots/skydeck.jpg) | ![Matsuri Shrine](docs/screenshots/shrine.jpg) |
| ![Cloudreach Isle](docs/screenshots/isle.jpg) | ![Daybreak Heights](docs/screenshots/daybreak.jpg) |
| ![Harbor Shotengai](docs/screenshots/street.jpg) | ![Canal Underpass](docs/screenshots/canal.jpg) |

## Run it

```bash
npm install
npm run dev        # http://localhost:5173 (also exposed on your LAN for phones/tablets)
npm run build      # static build in dist/
npm run preview    # serve the build
npm run check      # typecheck, vocal/crew/road-trip checks, build, and one AI-vs-AI match per court
```

`npm run check` runs the matches in headless Chromium if Playwright is installed (otherwise it skips them);
`--quick` skips them anyway. Each match reports the score, dunks, jump shots, blocks and steals, and fails on page
errors or three.js warnings, NaN positions, skaters leaving the world or stuck in a state, a free ball stuck
inside geometry or dead for 8 s, a court where nobody scores, GPU resources growing across matches, skates sunk into the floor in more than 5% of grounded
frames, or torsos inside solid geometry in more than 1% of frames (both are printed per court).

## Controls

Four keyboard layouts, chosen in **Settings → KEYBOARD** (a live keyboard diagram beside the options shows the
selected layout; they can also be cycled on the How To Play screen, which redraws its keyboard
diagram and table for the one you pick). In every layout Enter confirms, Esc pauses / backs out and the arrow keys
work in menus.

| Action | **Two-hand** (default) | **Keys + mouse** | **Arrows** | **Lefty** | Gamepad | Touch |
|---|---|---|---|---|---|---|
| Skate | W A S D | W A S D | ← ↑ ↓ → | I J K L | Left stick | Drag left side |
| Jump / ollie | Space | Space | Space | Space / ' | A | JUMP |
| Shoot / dunk · **block** without the ball | J | Left click / F | Z | F | X | SHOOT |
| Pass / call for the ball | K | Right click / C | X | D | B | PASS |
| Steal | L | E | C | S | Y | STEAL |
| Boost (ram the carrier to body-check) | Left Shift | Left Shift | Left Shift | Right Shift | LT / RT | BOOST |
| Air trick | I | Q | A | E | LB | TRICK |
| **Ball** (hold): camera on the ball, chase a loose ball, **defensive stance** near an opposing carrier | H | G / mouse side button | S | G | RB | BALL |
| Camera | U / O turn, ; recentre | Mouse, R recentre | Q / E turn, W recentre | W / R turn, A recentre | Right stick | Drag right side |
| Pause | Esc / P | Esc / P | Esc / P | Esc / P | Start | II |

**Two-hand** keeps the left hand on WASD + Space + Shift and the right hand on the J K L home row, with the trick
and camera keys one row up, so nothing needs a stretch or the mouse.

![How To Play: keyboard diagram](docs/screenshots/controls.jpg)

**Core loop:** skate and grind to string combos. Combos refill **BOOST** and charge **FUNK**.
A full FUNK meter makes your next shot or dunk a guaranteed **+1 Funk Shot**. Land spins cleanly,
because bailing drops the ball. Rails and kickers feed straight into air dunks.

**Air tricks:** TRICK in the air picks from 23 tricks: grabs (indy, japan, stalefish, rocket…), styles (christ air,
daffy, toe touch, Liu Kang), chained spins (360 → 540 → 720), flips, corks, mistys, barrel rolls and airflares, plus
an around-the-world or sky hook if you're carrying the ball. What comes out depends on the situation: flips and corks
need a big air, vert airs favour grabs, boosting favours rocket and superman, coming off a rail favours spins, and short
hops get quick styles. It also depends on who you are. Each crew has its own repertoire and default grab, and each
skater has a signature trick. Bruisers tuck tight and rarely flip, flashes flip more. Some skaters ride goofy, which
mirrors their poses and spin direction. A trick you just did is rarely repeated straight away. Rotations are paced to
the air time left, so they finish before you land.

**Ball button:** hold it and the camera swings to the ball. A loose ball (rebound, pass, shot in flight), you skate
to where it's going; an opponent with the ball, you skate to the spot between them and your rim, and within 3.5 m you
drop into a **defensive stance**: low and wide, facing the carrier, shuffling to stay in front at their pace instead
of skating past. Squared up like that, your contests on their shot count for more and your steals are a bit likelier.
When a teammate has the ball the button only moves the camera; when you have it, the camera frames the rim you're
attacking. The stick still steers while you hold it.

**Blocking:** on defence, the shoot button launches a block leap with both hands up. Time it to the
shooter's release to swat the shot (**REJECTED!**), meet a dunker in the air to **STUFF** it, or leap into a
passing lane to deflect a pass. A block at the top of the leap is strongest, a perfect release is harder to
block, and Funk Shots can't be blocked. A whiffed leap leaves you briefly unable to leap again. AI defenders
block too.

## Courts

| Court | Look | Layout & gimmicks | Track |
|---|---|---|---|
| **Shibuya Skydeck** | Golden-hour rooftop | Quarter-pipe bowl, rail ring, funboxes, wall boards, launch pads, patrol drones | Skydeck Bounce |
| **Canal Underpass** | Rainy night storm drain under a highway | Huge carving banks, high pipe gap rails, current lanes that sweep you along, timed centre geyser, overpass pillars, trash barges | Neon Express |
| **Matsuri Shrine** | Festival night with lanterns and fireworks | Stone stair terraces with stair rails, giant torii whose beams are rails, taiko drums (bigger launch **on the beat**), kagura stages, parade float | Matsuri Breaks |
| **Harbor Shotengai** | Old harbor-town shopping street at golden evening | Wall-ride every shopfront, grind the shop awnings and curb rails, seawall bowls, planters and plank ramps, delivery truck barrelling down the cross street (watch the crossing lights) | Radio 88.8 |
| **Cloudreach Isle** | Floating island of pagodas and cherry blossoms above a sea of clouds; waterfalls pour off it and off floating rocks, airships drift by | Petal-strewn grassy banks, updraft vents onto rock mesas, rope rails down to the hoops, vermilion bridge rail across the court between torii, **wind gusts** that push fliers and the ball, sky-skiff | Skyward Sails |
| **Daybreak Heights** | Hillside town at sunrise: tiled roofs stacked up the slopes, power lines, a TV tower on the ridge, the valley in morning mist | Grassy hill bank with a stone staircase and three handrails, rideable retaining wall, two sloping streets up to a terrace road with a long guardrail grind, planter ledges, delivery van on the terrace | Morning Slope |

Every court's horizon has its own background set pieces (`src/world/backdrop.ts`): the city skylines get
rooftop crowns, water tanks and antennas with blinking aircraft lights plus a hazy far skyline band; Skydeck and
Canal have sweeping searchlights and passing aircraft; Matsuri Shrine sits under mountain ranges; Harbor
Shotengai looks across the bay to hills, a lit ferris wheel on a pier, a lighthouse with a rotating beam and
wheeling gulls; Cloudreach has snow peaks rising out of the cloud sea and flocks circling the island; Daybreak
has blue ranges behind the hills, a commuter train on a viaduct over the lower town and a smoking chimney.

Pick a court on the match setup screen. Shared builders live in `src/world/kit.ts`; each court has its own file
(`arena.ts`, `canal.ts`, `shrine.ts`, `street.ts`, `isle.ts`, `daybreak.ts`, with shared scenery in `props.ts`) and is registered in `src/world/arenas.ts`.

## Crews

Quick Match opens one setup screen: your crew, the rival crew and the court. The court defaults to the rival's
home (★) until you pick another. The screen shows both lineups on court, each crew's perk and stat bars, and a
map of Japan with the trip the visiting crew makes to the court.

![Match setup: crews, court and the road-trip map](docs/screenshots/crew-select.jpg)

Each crew has its own uniform cut and body types, stat leanings and a **signature perk**. Every crew's stats
add up to the same total, so picks change how a match plays rather than who is favoured.

| Crew | Home court (based on) | Players (flash · bruiser · sniper) | Uniform | Leaning | Perk |
|---|---|---|---|---|---|
| **Rhythm Raiders** | Shibuya Skydeck (Tokyo) | Kaze · Boombox · Mikan | Puffer hoodies, gold chains, boombox backpacks | Handling, shooting | **On the One**: 75% wider perfect-release window |
| **Chrome Koi** | Canal Underpass (Osaka) | Volt · Tora · Suzu | Sleek drysuits with fins and glowing visors | Speed | **Slipstream**: +5% top speed, boost drains 40% slower |
| **Lantern Foxes** | Matsuri Shrine (Hida) | Kon · Daiko · Hotaru | Happi coats, obi, fox masks and fox tails | Tricks | **Kitsune Spin**: 35% faster spins, +30% trick points |
| **Shutterbugs** | Harbor Shotengai (Seto Inland Sea) | Ramune · Gen · Momo | Shop aprons and delivery crates | Defence, handling | **Lockdown**: 30% longer steal reach, better odds, harder to strip |
| **Cloud Kites** | Cloudreach Isle (over the Hyuga Sea) | Hayate · Kumo · Sora | Flight jackets, aviator goggles, kite wings | Shooting, air | **Tailwind**: fall 20% slower, long threes barely lose accuracy |
| **Morning Glory** | Daybreak Heights (Hakodate) | Hinata · Genki · Yuzu | Striped track suits with a rising-sun badge | Defence | **Rail Rush**: grinds keep speed and refill boost; only full-speed checks knock them loose |

The map shows how the visitors travel (shinkansen, red-eye flight or sky-skiff) with the distance and trip time.
The crews live in `src/game/teams.ts`, and the map in `src/ui/japanmap.ts`.

## Road Trip

The main menu's **Road Trip** takes your crew across the map: five away games, each on the rival crew's home court,
then a **Homecoming** final on your own court against the crew that came closest to beating you. The route is
planned nearest-court-first from your home, and each leg shows how you travel there.

Each stop has a twist: **Opening Night** (just win), **Prove It** (win by 5), **Hostile Crowd** (the home crew plays a
level up), **Last Train** (a two-minute game), **Showdown** (a level up, and win by 3), and the Homecoming (a level up).
Lose, or win without meeting the twist, and you retry the stop. Progress saves in the browser, and the main menu
counts how many crews have finished a trip. The logic is in `src/game/roadtrip.ts`.

![Road Trip: route map and stops](docs/screenshots/road-trip.jpg)

## The deck (arena interaction)

- **Launch pads** by each hoop: air dunks and alley-oop setups
- **Alley-oops** (3 pts): pass to a teammate in the air near the rim; NPC teammates lob to you when you fly
- **Wall-ride boards** on both sidelines: ride along them, then jump to kick off
- **Rails are solid** at body height: jump onto them, or glance one at speed for an auto-hop grind. High handrails can be skated under
- **Rail ring** at centre court (open at both ends) and **funbox ledges**: chained grinds that transfer between rails
- **Boost rings**: instant speed bursts
- **Power-ups**: TURBO (endless boost) and QUAKE (knocks back nearby rivals)
- **One hazard or gimmick per court** (Skydeck's patrol drones, Canal's geyser and barges, Shrine's on-beat taiko and parade float,
  Shotengai's delivery truck, Cloudreach's wind gusts and sky-skiff, Daybreak's delivery van)

## Game speed

The simulation runs on a scaled clock: **Settings → GAME SPEED**: Slow (0.7×), Normal (0.8×, default) or Fast
(1.0×, the original tuning). Movement, gravity, the ball, AI reactions, cooldowns and the shot meter all slow
together, so every trajectory is unchanged (quarter-pipe airs, launch pads, rail lines and passes still land where
they were designed to) and you get more time for every decision. The match clock and shot clock run on real time,
so matches aren't longer. At Normal, top speed is 10 m/s (15 on boost) and crossing rim to rim takes about 4.3 s.

The court stays 46 × 26 m (about 1.6× a FIBA court): the things you steer at (rims, rails, kickers, teammates) are
human-sized, so a larger court wouldn't make them easier to hit, only add empty skating. Steering is also tighter
than before: the turning circle at top speed is about 2.6 m.

## Replays and photo mode

**Instant replays:** after a highlight (alley-oops, Funk shots and buzzer-beaters always; other dunks and threes if
there hasn't been a replay in the last 25 s) the game shows a letterboxed replay before the inbound: a broadcast
camera anchored beside the rim for dunks, riding the ball's arc for jump shots, slowing to a third speed through the
finish, with the effects and sounds re-fired. Any button skips it. Settings → REPLAYS: Highlights / All / Off.
The recorder (`src/game/replay.ts`) keeps a rolling buffer of what was drawn (every skater's joints, hair and gear,
face and shadow, the ball, moving hazards) rather than re-simulating, since the match is full of random rolls.

**Photo mode** (pause menu): a free camera over the frozen match. WASD to fly, mouse to look (click to lock), Space /
Shift up and down, E / Q or the wheel to zoom, K to cycle filters (Manga, Film, Vivid, Neon Night), H to show the
gameplay markers, `,` / `.` to scrub back and forward through the last few seconds (or through the replay, if you
paused during one) to catch the exact moment, R to reset, J or click to save a PNG (without the HUD), Esc to go back. Gamepad and touch work too.

## Readability

The game keeps one message on screen at a time. Banners are ranked (score and match flow, then blocks, stuffs and
steals you were part of, then FUNK READY), and the small call line stays quiet while a banner is up. The trick feed
shows only your latest trick and the banked combo total. In your first matches, short context tips on the bottom
line teach the controls one at a time (Settings → REPLAY TIPS shows them again).

## Code map

```
src/
  config.ts           tuning constants (physics, ball, hoop, match, style)
  core/               input (kb/mouse/gamepad/touch), math helpers
  render/             toon materials + ink outlines, canvas textures, sky/skyline, particles/overlay
  world/              height-field collision (quarter pipes, kickers, boxes, rails), hoops, arena builder
  game/               skater physics/state, ball physics, AI, chase camera, match logic, crews (teams.ts)
  audio/              sample synthesis, sampler/mixer engine, step sequencer, composed tracks
  ui/                 HUD, menus, touch controls
```

The music is sequenced from hand-written patterns in `src/audio/tracks.ts`. There is one track per court,
about three minutes each, and the menu plays Radio 88.8:

| Track | Court | Feel | Vocals (its own, used by no other track) |
|---|---|---|---|
| Skydeck Bounce | Shibuya Skydeck | 134 BPM breakbeat funk, F minor | "hey!", "let's go", scat chops, "ooh-aha" |
| Neon Express | Canal Underpass | 122 BPM four-on-the-floor electro funk | "alright", "whoo", "yo!", sung "ah"s |
| Radio 88.8 | Harbor Shotengai | 92 BPM boom bap, D dorian | "fresh", "oh my god", soul shots, "a one, a two" |
| Matsuri Breaks | Matsuri Shrine | 128 BPM taiko breaks, koto, shakuhachi | "yooo!", "hai!", "yatta!", "sugoi!", Japanese count-up |
| Skyward Sails | Cloudreach Isle | 116 BPM airy breaks in D lydian, flute, choir | angelic "ooh", choir, a sung note chopped into the hook, "hop!" |
| Morning Slope | Daybreak Heights | 104 BPM sunrise boogie / city-pop funk | "good morning", "wakey wakey", "come on, let's do this", soulful "ah" hook |

Every track uses only its own vocal recordings, and the game's shouts (tip-off, buckets, dunks,
Funk shots, win/lose) come from the current track. `node tools/check_vocals.mjs` checks that no vocal
sample or source recording is shared between tracks. Record scratches and breakbeats (sliced and
re-sequenced, old-sampler style) sit on top of synthesized slap bass, FM e-piano, brass, flute and drums.

To rebuild the sample pack (needs ffmpeg + numpy): `python3 tools/build_samples.py`.

Rendering: cel shading with inverted-hull outlines on characters plus a post pass with depth-based ink
edges on the whole scene, bloom on the neon, a colour grade and FXAA (which also smooths the ink lines). Environment
materials add world-space grime and contact shading at the foot of walls and ramps from one shared noise texture;
characters get a cool shade on downward faces. Characters also have secondary motion (ponytails, twintails,
headband ribbons, scarves, the Foxes' tails and coat flaps, aprons and the Kites' back-kites swing on springs driven
by the skater's motion and gravity) and expressive faces that blink and change with play: effort when shooting,
dunking, blocking or boosting, joy when celebrating, a squeezed-shut wince on a bail or knockdown. Floodlight and headlight beams fade along their length and toward
their edges, blob shadows are feathered, and landings, dunks and QUAKE kick up dust puffs and ground shockwaves. The chase camera stays 4 m inside the
arena's outer edge, and scenery that comes within ~2 m of the lens or sits between the camera and the player
dissolves (an ordered dither, so no transparency sorting); floors and the skaters never do. Performance target is integrated
graphics: no shadow maps, merged static geometry and blob shadows. Settings → Graphics → AUTO scales
the resolution and drops bloom, then all post-processing, if the frame rate can't hold. LOW turns
the extras off entirely, and HIGH adds 4x MSAA.

## Roadmap

1. ~~Aesthetic~~ (cel shading, ink, graffiti, skyline, UI)
2. ~~Core loop~~ (skate, shoot, pass, steal, dunk, style → funk)
3. Environments: more arenas (storm-drain canal, highway interchange, shrine, mall atrium, maglev yard)
4. Systems: power-ups, hazards, graffiti tagging spots, deeper AI roles, replays
5. Content: ~~Road Trip across the map~~, trick challenges, 1v1 / H-O-R-S-E, unlockables
6. ~~Characters: full crews with signature perks~~
7. Story: pirate-radio framing, rival crews, comic-panel cutscenes
