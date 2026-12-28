# About me, and little games

My portfolio and a small arcade of original browser games, at
<https://cyong813.github.io/aboutme/>. Built with [Astro](https://astro.build) and
hosted on GitHub Pages.

## Run it

You need Node 24 (`nvm use`).

```sh
npm install
npm run dev
```

Open <http://localhost:4321/aboutme/>. Draft games show up here but not on the live site.

## Add a game

1. Copy `src/games/starter` to `src/games/your-game`. The folder name becomes the address.
2. Edit `game.json`: title, description, controls, size and date.
3. Replace the cover with your own art (3:2 works best; PNG, JPG, WebP or SVG).
4. Build the game in `index.ts`.
5. Set `"status": "published"` when it is ready, then push to `master`.

The gallery card and game page are created for you.

`index.ts` must export one function, which starts the game and returns a way to stop it:

```ts
export function mount(container: HTMLElement): () => void
```

The starter uses [Phaser](https://phaser.io), but anything that draws into `container`
works. The page keeps the container at the proportions in `game.json`, so use the same
width and height in your game. It also centres the canvas and gives the game keyboard
focus when clicked, so listen for keys on `container` rather than on `window`. Code in `src/games` is public even while a game is a draft.

## Edit the home page

Your name, intro and links are in `src/data/profile.ts`.

## Test it

```sh
npm run check                             # types
npm test                                  # unit tests
npx playwright install chromium webkit    # first time only
npm run build && npm run build:drafts
npm run test:e2e                          # browser tests, from phones to wide screens
```

## Deploy

Pushing to `master` runs the tests and then publishes. In the repository settings,
**Pages > Source** must be set to **GitHub Actions**.
