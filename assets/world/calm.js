// A world waits for the page to arrive and for two of its frames: when the first shaders are built while the browser
// is still starting its graphics, some of them come out broken and the crane stays black (seen in Chromium).
if (document.readyState !== 'complete') await new Promise((go) => addEventListener('load', go, { once: true }));
if (!document.hidden) await new Promise((go) => requestAnimationFrame(() => requestAnimationFrame(go)));
