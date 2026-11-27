// Vercel function entrypoint. Serves the compiled Nest app (dist/, produced by
// `nest build` in the Vercel build step) through a single function; every
// path is rewritten here by vercel.json.
//
// The app is created once per function instance and reused across requests.
const { createApp } = require('../dist/src/app.factory');

let handlerPromise;

function getHandler() {
  if (!handlerPromise) {
    handlerPromise = createApp()
      .then(async (app) => {
        await app.init();
        return app.getHttpAdapter().getInstance();
      })
      .catch((error) => {
        // Let the next request retry instead of caching a failed boot.
        handlerPromise = undefined;
        throw error;
      });
  }
  return handlerPromise;
}

module.exports = async function handler(req, res) {
  const expressApp = await getHandler();
  return expressApp(req, res);
};
