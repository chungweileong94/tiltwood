# Tiltwood guide

## Play

- **On a phone**, hold the device at a comfortable angle, tap **Enable tilt**, grant motion access if asked, and hold still until **Recenter** appears. Tap **Recenter** whenever you change your grip. Sensitivity is adjustable in Settings.
- **On touchscreens or with a mouse**, press anywhere around the maze and drag in the direction you want to roll. A longer drag accelerates harder. Release to coast.
- **On a keyboard**, use the arrow keys or WASD. Press P or Escape to pause, R to restart and M to toggle sound.
- **Restart** and **Try again** keep the same layout. **New maze** generates a fresh one for the current level. Open **Levels** and tap a trail name to jump to any group of ten. All 100 levels are available immediately.

## Hazards

| First appearance | Hazard            | How to play                                                                                                                          |
| ---------------- | ----------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| 3                | Red holes         | A fall ends the run. Ease off before a turn so you don't overshoot.                                                                  |
| 4                | Blue spring walls | Hit one hard and it kicks the marble back. Approach gently to slip past.                                                             |
| 11               | Purple trapdoors  | Wait for the clock face and a full white ring. The ring turns amber just before the lid opens. A dark center means the hole is open. |
| 21               | Ice               | Braking and steering have less effect over snowflakes. Slow down before entering.                                                    |

**Settings → How to play** shows the markers. Try **Ricochet Ridge** (31–40) for a spring-heavy route. **Tiltwood Peak** (91–100) mixes all four hazards with shorter windows to get across each trapdoor.

Trapdoors cycle as soon as you can see the board. The timer starts with your first movement. Opening a panel or leaving the tab pauses play. The browser stores layouts, the last selected level, best times, star records and settings locally. Scores are per level across shuffles. Saved records, maze layouts and preferences from the original 12 levels carry forward. Motion access is requested only when you enable it.

## Develop with Vite+

Run `vp install --frozen-lockfile` and then `vp dev`. The app defaults to [localhost on port 5187](http://localhost:5187). The project pins pnpm and Vite+ in the package manifest and workspace catalog.

| Command            | Purpose                                                                     |
| ------------------ | --------------------------------------------------------------------------- |
| `vp fmt`           | Format source and configuration                                             |
| `vp lint`          | Lint with `@chungwei/oxlint-config`                                         |
| `vp check`         | Check formatting, lint rules and TypeScript                                 |
| `vp test run`      | Test the maze generator, physics, sensors and local progress                |
| `vp run test:e2e`  | Build and run the `e2e` browser suite                                       |
| `vp build`         | Produce the static game in `dist/`                                          |
| `vp preview`       | Serve the production build on port 4187                                     |
| `vp run dev:phone` | Start a separate HTTPS development server on the local network on port 5188 |

The [e2e](https://e2e.com/) runner needs a local Chrome installation. Its small engine in `tests/e2e/phone.ts` uses Chrome's accessibility tree, real touch and keyboard events, and emulated device orientation. Every attempt uses a new temporary browser profile. No Playwright install, AI provider, credentials or running dev server are needed. The suite builds into `.local/e2e-build/` and starts its own `vp preview` on a free loopback port, leaving any game served from `dist/` alone. Phone screenshots are saved under `.e2e/results/` for each run.

The tests check 100 seeds per level, use the normal physics to collect all three stars and reach the flag in four layouts per level, and exercise each special surface. The browser suite checks real input handling, offline play, responsive layouts, save upgrades, and the signals sent to audio and vibration APIs.

## Test on a phone

Use a trusted HTTPS origin for [motion permissions](https://developer.mozilla.org/en-US/docs/Web/API/DeviceOrientationEvent/requestPermission_static). For local testing, run `vp run dev:phone` on a trusted network and open the printed Network URL on a phone on that network. The development certificate is self-signed. If your phone does not trust it, serve the production build on a trusted HTTPS host. Plain HTTP over a LAN can still be used to test dragging.

Try a light and a hard wall hit, rotate the phone, recenter it and verify that the stationary marble stays still. The game requests short, impact-dependent vibration pulses where the [Vibration API is supported](https://caniuse.com/vibration). iPhone Safari does not expose this API. Sound and vibration can be switched independently. Use a physical phone to check the actual vibration and sensor feel.

## Deploy

Serve the contents of `dist/` together, either at the site root or under a directory ending in a slash. No backend is required. Keep the service worker and HTML revalidatable. The game can be added to the home screen and played offline once the production service worker has finished caching its assets. A new version activates after its assets finish downloading. Reload to start the new version. An active run stays on the version it opened with.

Append `?level=40` to the game URL to open a particular level using the player's saved layout. On a host with a single-page fallback such as `vp preview`, `/play?level=40` checks for the latest game online and can bypass an older cached home page. A valid link updates the selected level and removes the query from the address so subsequent reloads resume the last selection.

Three.js renders the 3D board. A Canvas 2D fallback preserves gameplay if WebGL 2 is unavailable or the browser reclaims the graphics context. Audio is synthesized locally with Web Audio. The [art notes](artwork.md) include the background prompts. [Third-party notices](../public/licenses.txt) cover Three.js, Fredoka and Nunito.
