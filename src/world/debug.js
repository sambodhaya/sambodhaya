// world.html?debug: the test hook (window.__w), and errors that are safe to ignore (storage blocked, sharing not
// offered, …) logged instead of swallowed. No other imports, so any module (and the Node tests) can use it.
export const DEBUG = typeof location !== "undefined" && /[?&]debug\b/.test(location.search);
export const quiet = (e) => { if (DEBUG) console.debug("(ignored)", e); };
