# Full-screen Function Tool Results

This build adds a real task/result surface for every registered function tool and every one-tap shortcut.

## What changed

- Every tool call opens a full-screen task stage while the function is running.
- The task stage shows a processing animation, the active function tool name, and command details.
- Every function response is rendered back into cards on the main screen.
- The renderer is generic, so it works for Google Tasks, Gmail, Calendar, Drive, Sheets, Slides, Geolocation, Weather, Google Search, and Belgium business tools.
- Shortcut taps now interrupt current AI audio smoothly, fade playback, speak a fast takeover cue, and run the tapped command immediately.
- The AI uses short human-style process cues every few seconds while tools run, without pretending the result is ready before the real function response arrives.

## Important behavior

- One-tap icons are still backed by real registered function tools only.
- If a tool succeeds, the full-screen stage shows a Done result card.
- If a tool fails, the full-screen stage shows a Needs attention card with the error or useful details.
- The user can dismiss the task stage with the X button or by tapping the backdrop.
