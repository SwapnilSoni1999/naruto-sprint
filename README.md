# Naruto — The Will of Fire

A silent interactive fan film made with the supplied Orbit production. All video, stills and fonts needed by the browser ship with this project.

## Open the site

From the web directory, use the installed Node.js and npm.

```powershell
npm.cmd ci
npm.cmd run dev
```

Skip the install if dependencies are already present. For the production build, run `npm.cmd run build` then `npm.cmd run preview`. Serve the entire `dist` directory over HTTP. Keep the media paths intact and enable byte range requests so the second player can seek quickly. No server-side app or external API is required.

## Production deployment

Pushes to `main` run [Deploy website](.github/workflows/deploy.yml) on the dedicated `naruto-sprint` runner. The server checks the workflow path and branch before accepting a job. Keep pull request jobs on separate runners.

The workflow builds with Node.js 24 and switches Nginx to the new release on [naruto.10xdev.me](https://naruto.10xdev.me). It restores the previous release if the HTTPS homepage or video range checks fail. The server retains the five latest automatic releases. To retry a failed deployment, rerun the workflow for the latest commit on `main`.

## Google Analytics

Set the repository's [Actions secret](https://github.com/SwapnilSoni1999/naruto-sprint/settings/secrets/actions) named `VITE_GTM_CONTAINER_ID` to the container ID from the Google tag snippet. Use just the ID starting with `GTM-`. The deployment workflow supplies it to Vite during the build. Rebuild and deploy after changing the secret.

For local builds, use the same variable in the ignored `.env.local` file. Vite includes this public identifier in the browser bundle. Keep credentials and API secrets out of all `VITE_` variables.

The site only loads the container on `https://naruto.10xdev.me` after a visitor selects Allow. The tag stays off if the variable is absent. Visitors can change their choice in Chapters → Analytics settings. Withdrawing consent clears the site's analytics cookies and reloads the page.

The container sends the initial page view. The app sends `select_content` for manual chapter changes and `chapter_open` when visitors open the chapter reader. Both events use the chapter title as `item_id`. Automatic transitions do not send chapter events. To verify a deployment, opt in on the live site, select and open a chapter, then check Reports → Realtime in Google Analytics.

## Controls

- Move the mouse to lean the camera slightly. The UI stays anchored and the original framing returns when the cursor leaves. Touch and reduced motion skip this effect.
- Pick a chapter portrait, swipe horizontally, or use the left and right arrows. The latest selection wins. Selecting the current chapter leaves the journey playing.
- Use Auto run or Space outside a button to pause or resume. When paused, selecting a chapter lands on its representative frame. Opening a reader or leaving the tab holds the current time.
- Explore chapter opens the story and its forms. Chapters jumps to any of the four worlds. Legacy opens the final chapter's story. Escape closes the reader.
- Reduced motion uses static artwork and manual navigation. Without WebGL the native videos continue with a simpler flash transition. Missing video falls back to static navigation.

## Timing and rendering

The loading screen tracks the fonts, chapter portraits, video metadata, first decoded frame and first rendered scene. The film waits on its opening frame during the reveal. Playback can begin while the rest of the loop downloads. Reduced motion skips the animated reveal.

The desktop and portrait videos are each a continuous 32-second loop. React reads presented video times to drive titles and chapter progress. Native playback runs at 1× until a visitor selects a destination. The spare video seeks to an entry keyframe and prepares a decoded frame while the current player keeps moving. Three.js blends both textures through a radial wave. Playback reaches 2.8×, switches at about 640 ms, settles briefly at 0.82× and recovers at 1.6 seconds. Network buffering can add preparation time.

| Chapter | Start | Forms |
| --- | ---: | --- |
| The Dream | 0.00 s | Child, Academy, Genin |
| The Struggle | 7.89 s | One-Tail, Shippuden, Sage |
| The Bond | 15.78 s | Nine-Tails Chakra, Kurama, Six Paths |
| The Legacy | 23.67 s | The Last, Seventh Hokage |

The chapter copy, reveal windows, entry times and poster positions live in `src/story.ts`. Update the export times if the film is recut.

## Regenerate media on the original workstation

The included videos work independently of the renderer. For new renders, keep the original production tree and supplied Shinobi assets in their original locations. See the parent handoff for dependencies. The tools use Python from the existing production environment, ModernGL, FFmpeg and NVIDIA NVENC.

The web adapter reads Orbit scripts and 120 Hz motion caches without writing to them. It adds 45 complete gait cycles to the existing 27, samples the moving cloth, hair and accessories at matched phases, and rebuilds the extended scenery. This reuses the Orbit motion samples, including the original One-Tail simulation. The new portrait camera uses a taller sensor and tracks Kurama across the bank. Intermediate sets and masters are disposable and live in `.work`.

From the web directory run the following to replace only the website media.

```powershell
$py = '..\production\.venv\Scripts\python.exe'
$env:PORTRAIT = $null
$env:SAMPLES = '11'
& $py tools/render.py 1920 movie
$env:PORTRAIT = '1'
$env:SAMPLES = '10'
& $py tools/render.py 1280 movie
$env:PORTRAIT = $null
$env:SAMPLES = $null
& $py tools/export.py
& $py tools/verify.py
npm.cmd run build
```

The adapter targets the Orbit version named in the handoff. Review the substitutions in `tools/render.py` if the upstream renderer changes. Rebuild the four generated world caches when extending the route again. To render just a few frame previews, replace `movie` with space-separated zero-based frame numbers.

## Checks

- Run `npm.cmd test` for a production build and local Chrome tests covering startup, playback and navigation. To check the loader alone after building, run `node tools/loader.mjs`. Playwright uses the installed Google Chrome.
- Run `node tools/camera.mjs` after building to measure camera movement and check recentering, fixed controls, touch, viewport rotation and reduced motion.
- For Firefox, WebKit, all twelve directed changes in Chrome, and the full automatic loop, run the following after a production build.

```powershell
$env:PLAYWRIGHT_BROWSERS_PATH = "$PWD/.work/browsers"
npx.cmd playwright install firefox webkit
node tools/check.mjs --all --auto
```

- Run `..\production\.venv\Scripts\python.exe tools/verify.py` to decode all three videos, check 60 Hz timestamps and report flat frames, duplicate frames, abrupt changes and loop continuity.

## License

This project uses a [source-available license](LICENSE) adapted from [MIT Minus](https://github.com/CTanNH/mit-minus/tree/d37f64a8af74de0512d5f2cef8948cff25653b74). It excludes current and future AI companies from all licensed uses, subject to the limited repository hosting exception. Everyone is prohibited from using the work for AI or machine learning training, fine-tuning, distillation, model evaluation, or training data collection.

The license covers the rights the project holder can grant. Third-party materials retain their own terms. See the [third-party notices](public/licenses/) and credits below. The production build includes the project license at `LICENSE.txt`.

## Credits

The original idea for Naruto Sprint came from [@wh0th3h3llam1](https://github.com/wh0th3h3llam1).

Unofficial fan project using the supplied character assets and Orbit animation. Motion from the Carnegie Mellon Motion Capture Database, takes 102_10, 127_07 and 127_08, funded by NSF EIA-0196217. BVH conversion by Bruce Hahne. Fonts are Archivo Black, Manrope and Noto Sans JP via Fontsource. Earshot was a visual reference. Its footage is excluded from the build.
