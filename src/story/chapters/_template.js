// Drop-in Template for New Authored Chapters
// ---------------------------------------------------------------------------
// HOW TO USE:
// 1. Copy this file to `src/story/chapters/chapter04.js` (zero-padded number recommended).
// 2. Rename `chapterNumber` to the next chapter (e.g. 4 for Levels 31–40).
// 3. Fill in `title`, `location`, `summary`, `backgroundId`, `keepsake`, and 10 `entries`.
// 4. Save! Vite's `import.meta.glob('./chapter*.js')` auto-registers it with zero code edits.
//
// NOTE: This file starts with `_` so it is ignored by the auto-loader.
// Valid built-in backgroundIds: 'kitchen', 'greenhouse', 'zen'
// (or any new `id` you add to `ENV_THEMES` in src/render/BackgroundManager.js).

export default {
  chapterNumber: 4,
  title: 'Your Chapter Title',
  location: 'Atelier Wing • Short Subtitle',
  summary:
    'A concise 1–2 sentence overview shown in the Alchemist’s Journal for this chapter.',
  backgroundId: 'kitchen',
  keepsake: {
    icon: '🔮',
    name: 'Chapter Keepsake Name',
    description:
      'A short description of the collectible keepsake awarded when step 10 is completed.'
  },
  entries: [
    {
      step: 1,
      elixir: 'Elixir Name 1',
      entry: '1–2 sentences revealed when completing the 1st level of this chapter.',
      nextTeaser: 'A 1-line cliffhanger teasing the next level.'
    },
    {
      step: 2,
      elixir: 'Elixir Name 2',
      entry: 'Story beat for step 2.',
      nextTeaser: 'Teaser for step 3.'
    },
    {
      step: 3,
      elixir: 'Elixir Name 3',
      entry: 'Story beat for step 3.',
      nextTeaser: 'Teaser for step 4.'
    },
    {
      step: 4,
      elixir: 'Elixir Name 4',
      entry: 'Story beat for step 4.',
      nextTeaser: 'Teaser for step 5.'
    },
    {
      step: 5,
      elixir: 'Elixir Name 5',
      entry: 'Story beat for step 5.',
      nextTeaser: 'Teaser for step 6.'
    },
    {
      step: 6,
      elixir: 'Elixir Name 6',
      entry: 'Story beat for step 6.',
      nextTeaser: 'Teaser for step 7.'
    },
    {
      step: 7,
      elixir: 'Elixir Name 7',
      entry: 'Story beat for step 7.',
      nextTeaser: 'Teaser for step 8.'
    },
    {
      step: 8,
      elixir: 'Elixir Name 8',
      entry: 'Story beat for step 8.',
      nextTeaser: 'Teaser for step 9.'
    },
    {
      step: 9,
      elixir: 'Elixir Name 9',
      entry: 'Story beat for step 9.',
      nextTeaser: 'Teaser for the chapter finale.'
    },
    {
      step: 10,
      elixir: 'Elixir Name 10',
      entry: 'Finale reveal awarding the chapter keepsake.',
      nextTeaser: 'Teaser leading into the next chapter.'
    }
  ]
};
