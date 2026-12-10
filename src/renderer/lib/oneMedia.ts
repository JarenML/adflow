// Only one sound at a time across the app: whatever starts playing pauses the one before it
// (paused, not reset, so the person can resume it). Muted media (silent previews) are left alone.
let current: HTMLMediaElement | null = null;

function claim(el: HTMLMediaElement) {
  if (el.muted || el === current) return;
  if (current && !current.paused) current.pause();
  current = el;
}

// <audio>/<video> in the page, including their native controls.
document.addEventListener('play', (e) => e.target instanceof HTMLMediaElement && claim(e.target), true);

// Detached `new Audio()` players never reach the document, so catch them at play().
const play = HTMLMediaElement.prototype.play;
HTMLMediaElement.prototype.play = function (this: HTMLMediaElement) {
  claim(this);
  return play.call(this);
};
