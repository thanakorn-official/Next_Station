// Optional privacy-friendly usage statistics via GoatCounter.
// After creating a GoatCounter site, set this to its count endpoint, for example:
// https://next-station.goatcounter.com/count
const GOATCOUNTER_ENDPOINT = '';

if (GOATCOUNTER_ENDPOINT) {
  const tracker = document.createElement('script');
  tracker.async = true;
  tracker.src = 'https://gc.zgo.at/count.js';
  tracker.dataset.goatcounter = GOATCOUNTER_ENDPOINT;
  document.head.appendChild(tracker);
}
