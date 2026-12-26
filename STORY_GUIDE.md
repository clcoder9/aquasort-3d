# AquaSort 3D — Story Authoring Guide

AquaSort 3D features **The Wandering Alchemist's Journal** — a **100-chapter (1,000-level)** hand-authored saga arranged into **10 themed Volumes**, with an automatic endless generator beyond Chapter 100 (`EndlessChronicles.js`) so the story never hits a dead end.

## Layout & Lookup Priority

When loading any chapter number, `src/story/StoryManager.js` resolves in this exact order:

1. **Individual override file** in `src/story/chapters/chapter*.js` (auto-loaded via Vite `import.meta.glob`).
   - Ships with **Chapters 1–3** (`chapter01.js`, `chapter02.js`, `chapter03.js`).
   - Drop in `chapter101.js` to extend past Chapter 100, or `chapter12.js` to override any chapter inside a volume pack.
2. **Volume pack** in `src/story/volumes/volume*.js` (auto-loaded via Vite `import.meta.glob`).
   - **Volume I (`volume01.js`)** — *The Estate of Hidden Glass* (Ch. 4–10, Levels 31–100)
   - **Volume II (`volume02.js`)** — *The Salt-Wind Coast* (Ch. 11–20, Levels 101–200)
   - **Volume III (`volume03.js`)** — *The Lantern-Valley Guild* (Ch. 21–30, Levels 201–300)
   - **Volume IV (`volume04.js`)** — *The Clockwork Conservatory* (Ch. 31–40, Levels 301–400)
   - **Volume V (`volume05.js`)** — *The Saffron Caravan Road* (Ch. 41–50, Levels 401–500)
   - **Volume VI (`volume06.js`)** — *The Cloud-Cedar Peaks* (Ch. 51–60, Levels 501–600)
   - **Volume VII (`volume07.js`)** — *The Sunken Glass Archipelago* (Ch. 61–70, Levels 601–700)
   - **Volume VIII (`volume08.js`)** — *The Winter Starlight Observatory* (Ch. 71–80, Levels 701–800)
   - **Volume IX (`volume09.js`)** — *The Amber Library of Essences* (Ch. 81–90, Levels 801–900)
   - **Volume X (`volume10.js`)** — *The Horizon Atelier* (Ch. 91–100, Levels 901–1000)
3. **Endless fallback** from `src/story/EndlessChronicles.js` (deterministically generates cohesive 10-step chapters for Chapter 101+ forever).

---

## Adding or Overriding a Chapter in 5 Minutes

1. Copy `src/story/chapters/_template.js` to `src/story/chapters/chapter101.js` (the leading `_` ensures `_template.js` is ignored by the auto-loader).
2. Fill in `chapterNumber`, `title`, `location`, `summary`, `backgroundId`, `keepsake`, and `entries` (10 objects or 10 `[elixir, entry, nextTeaser]` tuples).
3. Valid built-in `backgroundId` values: `'kitchen'`, `'greenhouse'`, `'zen'` (or any new `id` added to `ENV_THEMES` in `src/render/BackgroundManager.js`).
4. Save — Vite automatically bundles and registers it with zero code changes!

---

## Adding New Volumes (Volume XI+)

Create `src/story/volumes/volume11.js` exporting:

```js
export default {
  volumeNumber: 11,
  volumeTitle: 'Volume XI: Your New Region',
  chapters: [ /* Chapters 101–110 */ ]
};
```

It will be auto-discovered by `src/story/volumes/index.js`.

---

## Instant Preview While Writing

Jump straight to any level using `?level=`:

- `http://localhost:5200/?level=1` — Ch. 1 (Volume I start)
- `http://localhost:5200/?level=101` — Ch. 11 (Volume II: Salt-Wind Coast)
- `http://localhost:5200/?level=491` — Ch. 50 (Midpoint Finale)
- `http://localhost:5200/?level=991` — Ch. 100 (Grand Finale — Level 1,000)

Open the **Alchemist's Journal** anytime via `📖` in the HUD or pressing `J`.
