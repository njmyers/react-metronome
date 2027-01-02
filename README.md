# Metronome

A precise metronome, being rebuilt as a single [Tauri 2](https://v2.tauri.app/) app for the web, iOS, macOS and Android. The wand and tap tempo don't work yet; [docs/ROADMAP.md](docs/ROADMAP.md) has the plan and its progress is tracked in the repo's issues.

## Development

### Prerequisites

- [Node.js](https://nodejs.org/) 24 (22.13 or later also works) and npm
- For the desktop app: [Rust](https://www.rust-lang.org/tools/install) and the [Tauri system dependencies](https://v2.tauri.app/start/prerequisites/) for your OS

### Commands

Run `npm ci` first.

| Command                              | What it does                                   |
| ------------------------------------ | ---------------------------------------------- |
| `npm run dev`                        | Serve the web app at http://localhost:1420     |
| `npm run tauri dev`                  | Run the desktop app with hot reload            |
| `npm run typecheck`                  | Check types                                    |
| `npm run lint`                       | Lint with ESLint; warnings fail too            |
| `npm run format`                     | Format files with Prettier                     |
| `npm run format:check`               | Check formatting without changing files        |
| `npm test`                           | Run the unit tests once                        |
| `npm run build`                      | Check types and build the web app into `dist/` |
| `npm run preview`                    | Serve the built web app                        |
| `npm run tauri build`                | Build the desktop app and its installers       |
| `npm run tauri icon public/icon.svg` | Regenerate the app icons in `src-tauri/icons/` |

GitHub Actions runs the formatting, lint, type, test and build checks on every pull request and push to `master` (`.github/workflows/ci.yml`), using the Node.js version in `.nvmrc`.

Netlify builds a preview of the web app for each pull request using `netlify.toml`. Production deploys are paused there until the new app matches the original, which stays live in the meantime.

### Layout

- `src/`: React and TypeScript frontend
  - `assets/`: sounds, artwork and the Lato font. Only files that are imported end up in the build.
  - `components/`: the UI, each component next to its SASS
  - `engine/`: the clock and the audio scheduler
  - `store/`: the metronome's state
  - `styles/`: shared SASS, with the palette in `colors.sass`
- `src-tauri/`: Rust shell, Tauri config, capabilities and icons
- `public/`: files served as they are
- `docs/`: roadmap
- `archive/`: the original 2018 web (Create React App), native (Expo) and desktop (Electron) apps with their shared packages. Kept for reference while porting; not installed or built. Files the new app uses have moved to `src/`.

## Inspiration

For a long time I've been frustrated by digital metronomes. They are usually quite imprecise timekeepers when compared with the regularity of a nice [quartz crystal](https://www.samash.com/matrix-mr500-compact-quartz-metronome-mmr500). They also lack the charm associated with an old school [wind-up version](https://en.wikipedia.org/wiki/Metronome). This project is an attempt to bridge the gap and give the digital metronome some of the qualities of their real-world equivalents.

## Technical Explanation

This describes the original app, now in `archive/`. The new app will keep the same timing and audio design.

### Loops

Upon investigation into the timekeeping of metronomes, I found that most metronomes are using some derivative of the javascript method setInterval, or setTimeout. They are also using in a quite simplistic way and are not accounting for the fact that [setInterval does not really keep time](https://developer.mozilla.org/en-US/docs/Web/API/WindowOrWorkerGlobalScope/setTimeout#Reasons_for_delays_longer_than_specified). The only thing setInterval does is delay execution of code. It is imperative when designing a timekeeper in javascript that we use a method which actually will keep the time for us. The method that I have chosen to keep time in this project is the [performance object](https://developer.mozilla.org/en-US/docs/Web/API/Performance/now). This will give us a higher resolution of timekeeping (depending on browser security settings) when compared with the Date.now() method or even worse a simple setInterval.

Using the performance timestamp we can store references to the time at the last interval of code execution. When a new interval of code execution happens we can then calculate the precise amount of time that has passed and avoid any sort of time synchronization that comes from the date object. After calculation we can add the precise amount of time from our interval to the previous tally of time and determine with greater accuracy when our specific metronome beat should occur.

### Audio Scheduling

And now for the next part! We have to schedule our audio. We cannot rely on our next interval in order to schedule the click of our audio. Even though we know precisely what time it is, if we call setTimeout again we have no idea of knowing when our next code execution will happen. For our browser and desktop versions we can now use the awesome [Web Audio API](https://developer.mozilla.org/en-US/docs/Web/API/Web_Audio_API).
Reading through the API specification you can be sure it was designed with professional audio applications in mind. I've spent a lot of time in my life working with Logic and ProTools (professional desktop audio applications) so I was relieved when I read these words,

> Timing is controlled with high precision and low latency, allowing developers to write code that responds accurately to events and is able to target specific samples, even at a high sample rate. So applications such as drum machines and sequencers are well within reach.

Anyone who is familiar with digital audio will know how the word 'latency' can strike fear into the hearts of anybody who is trying to interface a live instrument with computers. Luckily in this application our metronome works flawlessly allowing the API to schedule with high precision exactly when our audio events should occur. The API allows access to your computer's audio clock. Please correct me if I am wrong, but if you are using an outboard audio interface like myself then you are effectively letting your web app use the clock from your gear. Awesome!

## Conclusion

[Try the metronome here](https://react-metronome.netlify.app/) and let me know what you think. I will be adding new features soon including more sounds (from real instruments!) as well as subdivisions for quarter notes. That is for all of the drummers out there :)
