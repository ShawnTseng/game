/*
 * auto-worker.js: plays 練功's runs off the page's thread (auto.js play), so the card on coming back
 * keeps moving while they run. In: { jobs } (auto.js plan's). Out: one { i, r } per run as it ends,
 * then { done: true }.
 */
/* global importScripts, Auto */
importScripts('fair.js', 'skills.js', 'game-core.js', 'auto.js');
self.onmessage = function (e) {
  const jobs = (e.data && e.data.jobs) || [];
  for (let i = 0; i < jobs.length; i++) self.postMessage({ i: i, r: Auto.play(jobs[i]) });
  self.postMessage({ done: true });
};
