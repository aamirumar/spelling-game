# ⭐ Spelling Star

An interactive spelling and reading game for children aged 6–8.

## Features

- **Spelling Test** — words appear with a random letter missing; the child taps the correct letter from four choices. Correct answers trigger confetti, sounds, and cheers.
- **Reading Practice** — each word is shown big with an emoji and pronounced aloud using the browser's built-in speech synthesis. "Spell it!" says each letter one by one with highlighting.
- **Chapter-wise word lists** — all spellings live in `spellings.json`; add a chapter or word there and it appears in the game automatically. No code changes needed.

## Adding spellings

Edit `spellings.json`:

```json
{
  "title": "Chapter 5: Colours",
  "icon": "🎨",
  "words": [
    { "word": "PURPLE", "hint": "🟣" },
    { "word": "YELLOW", "hint": "🟡" }
  ]
}
```

## Running locally

Serve the folder over HTTP (fetch of the JSON is blocked from `file://`):

```
python -m http.server 8123
```

then open http://localhost:8123. Or use the VS Code Live Server extension.

## Tech

Plain HTML/CSS/JavaScript — no frameworks, no build step. Speech via the Web Speech API, sounds via WebAudio. Works on desktop, Mac, iPad, and Android tablets.
