/*
 * auto-worker.js: plays 練功's runs off the page's thread (auto.js play), so the card on coming back
 * keeps moving while they run. In: { jobs } (auto.js plan's). Out: one { i, r } per run as it ends
 * (a run that throws: Auto.failed()), then { done: true }.
 */
/* global importScripts, Auto */
// the page's version (game.js VER: ?v=<commit>, stamped by deploy.sh) on every file, so none comes from an old cache
const V = /^\?v=[0-9A-Za-z]+$/.test(self.location.search) ? self.location.search : '';
importScripts('fair.js' + V, 'skills.js' + V, 'game-core.js' + V, 'auto.js' + V);
self.onmessage = function (e) {
  const jobs = (e.data && e.data.jobs) || [];
  for (let i = 0; i < jobs.length; i++) {
    let r;
    try { r = Auto.play(jobs[i]); } catch (err) { r = Auto.failed(); } // a run that breaks still ends: the card can close
    self.postMessage({ i: i, r: r });
  }
  self.postMessage({ done: true });
};
