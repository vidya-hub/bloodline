# Bloodline

A 3D racing game for the browser, written in [Blood](https://blood-lang.org/).

**[Play it now](https://blood-playground.vercel.app/bloodline/)** in a desktop browser.

No Three.js, no game engine, no image, model or audio files. The track, cars, shaders, physics, rivals, engine sound and music all come from Blood code, compiled to a 223 KB WebAssembly file.

![A red supercar chasing two rivals into a corner at sunset](docs/sunset.jpg)

| | |
| --- | --- |
| ![The start line as the lights go green](docs/start.jpg) | ![Racing through the hills](docs/hills.jpg) |

## Play

Open <https://blood-playground.vercel.app/bloodline/> in a desktop browser with WebGL2, such as Chrome. There is nothing to install.

To play offline, download [`dist/bloodline.html`](dist/bloodline.html) and open it. The whole game is in that one file.

Three laps, five rivals, and you start last.

| Key | Action |
| --- | --- |
| WASD or arrows | Drive |
| Space | Handbrake |
| C | Change camera |
| R | Restart |
| P | Pause |
| H | Hide or show race info |
| M | Sound on or off |
| N | Music on or off |

On a phone, steer with the stick and use Gas, Brake and Drift with your other thumb. **Menu** pauses the race and holds the sound, music, camera and race info settings.

If it runs slowly, try [lower resolution](https://blood-playground.vercel.app/bloodline/?scale=0.6) or [fewer effects](https://blood-playground.vercel.app/bloodline/?q=0.5).

## What's in it

- **Graphics:** HDR rendering, soft shadows, live reflections on the cars, ambient occlusion, sun shafts, bloom and motion blur. Terrain, trees, sea, villages and clouds are all procedural.
- **Driving:** physics at 120 steps a second, with tyre slip, drifting, kerbs, gravel, guardrails and car-to-car contact.
- **Sound:** a V8 modelled from individual exhaust pulses, a separate engine for each rival with a pitch drop as it passes, tyres, wind, crashes and a grandstand crowd.
- **Music:** an electronic track played live by the synthesiser. The drums come in on the green light.

## How it works

Blood owns the game. Each frame it advances the race and writes a flat list of drawing commands into memory. A small JavaScript file replays that list through WebGL2, reads the keyboard and updates the on-screen display. The same WebAssembly file runs a second time in the browser's audio thread to make the sound.

| Path | What it does |
| --- | --- |
| `game/world.blood` | Circuit, terrain and scenery placement |
| `game/mesh.blood`, `game/car.blood` | All geometry |
| `game/shaders.blood` | GLSL shaders, stored as Blood strings |
| `game/render.blood` | The frame: passes and draw commands |
| `game/sim.blood` | Physics, rivals, cameras and race rules |
| `game/audio.blood`, `game/music.blood` | Synthesiser and soundtrack |
| `web/` | Page, input, display and the WebGL2 host |
| `tools/` | A scripted driver, and a renderer for a race's sound |
| `tests/` | Checks you can run without a browser |

## Build

You need:

- [Blood](https://blood-lang.org/) 0.0.22, installed in `~/.blood`
- `wasm-ld` (on a Mac: `brew install lld`)
- Python 3

```sh
./build.sh
python3 -m http.server 8137 --directory dist
```

Then open <http://localhost:8137>.

## Test

The tests use [Bun](https://bun.sh/).

```sh
bun tests/race.mjs 0.95   # drives a full three-lap race
bun tests/audio.mjs       # checks the sound is clean, audible and unclipped
bun tests/perf.mjs        # times the simulation and frame building
```

## Known limits

- Blood is at an early, pre-alpha stage, so newer versions may not build this code unchanged.
- Touch controls have been tested in Chrome's phone mode, not on a real phone. Gamepad controls have not been tested on a real gamepad.
