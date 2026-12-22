// Vercel serverless entry point.
//
// vercel.json rewrites /api/* and /uploads/* to this function; the
// original request URL is preserved, so Express sees /api/v1/... and
// /uploads/... exactly as it does locally. The Express app itself
// lives in server/src/app.js and never calls listen() here — Vercel
// invokes this handler per request. Local dev still uses
// server/src/index.js (app.listen on PORT).
//
// This file is CommonJS (repo root has no "type": "module") and the
// server code is ESM, so the app is loaded with a dynamic import and
// cached across warm invocations.
let appPromise = null;

function loadApp() {
  if (!appPromise) {
    appPromise = import('../server/src/app.js').then((mod) => mod.default);
  }
  return appPromise;
}

module.exports = async (req, res) => {
  const app = await loadApp();
  return app(req, res);
};
