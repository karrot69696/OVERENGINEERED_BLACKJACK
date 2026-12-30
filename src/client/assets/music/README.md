# Music

Tracks in here (`.mp3`, `.ogg`, `.m4a`, `.opus` or `.wav`) play one after another, starting at a random one. A single track goes
round in whole bars.

`soundtrack.mp3` comes from the sound lab, with `npm run sounds:pack`. `music.json` says how long each track is and where its first
bar begins, both in seconds. The table moves to the beat, so every track needs the tempo in `BPM`, see `src/protocol/pacing.ts`.

Prefer `.mp3` or `.m4a`, which every browser plays, and keep files small: players download them. Browsers only allow
sound after the first tap or click. Each player has their own volume slider in the settings.
