// Optional privacy-friendly usage statistics via GoatCounter.
// Count endpoint for the Next Station site in GoatCounter.
const GOATCOUNTER_ENDPOINT = 'https://thanakorn.goatcounter.com/count';

if (GOATCOUNTER_ENDPOINT) {
  const tracker = document.createElement('script');
  tracker.async = true;
  tracker.src = 'https://gc.zgo.at/count.js';
  tracker.dataset.goatcounter = GOATCOUNTER_ENDPOINT;
  document.head.appendChild(tracker);
}
