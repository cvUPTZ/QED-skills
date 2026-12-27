import express, { NextFunction, Request, Response } from 'express';
import http from 'node:http';
import path from 'node:path';
import { createApiApp } from './server/app.js';
import { defaultPhonePadHub } from './server/phonePadHub.js';

// Run from the project root. This holds whether the server is run from source or bundled.
const ROOT = process.cwd();
const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

async function startServer() {
  const app = createApiApp();

  const textbookDir = path.resolve(ROOT, IS_PROD ? 'dist' : 'public', 'textbook-4am');
  app.use('/textbook-4am', express.static(textbookDir, { maxAge: '1d', etag: true }));

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'spa',
    });
    // Vite 8's /@vite/client unconditionally calls transport.connect() even when ws/hmr are disabled,
    // causing an unhandled WebSocket rejection in middlewareMode. Keep updateStyle/removeStyle/createHotContext
    // intact while disabling the dead WebSocket auto-connect.
    app.get('/@vite/client', async (_req: Request, res: Response, next: NextFunction) => {
      try {
        const result = await vite.transformRequest('/@vite/client');
        if (!result?.code) {
          next();
          return;
        }
        const patched = result.code.replace(
          /transport\.connect\(createHMRHandler\(handleMessage\)\);/g,
          '/* HMR WebSocket disabled in middleware mode */'
        );
        if (patched === result.code) {
          console.warn('Vite client patch did not match; check it against your Vite version.');
        }
        res.type('application/javascript').send(patched);
      } catch (err) {
        next(err);
      }
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(ROOT, 'dist');
    app.use(express.static(distDir));
    // SPA fallback. Works on Express 4 and 5, and lets missing API routes and files return 404.
    app.use((req: Request, res: Response, next: NextFunction) => {
      const isPage =
        (req.method === 'GET' || req.method === 'HEAD') &&
        !/^\/api(\/|$)/.test(req.path) &&
        !path.extname(req.path);
      if (!isPage) {
        next();
        return;
      }
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const httpServer = http.createServer(app);
  defaultPhonePadHub.attachWebSocketServer(httpServer);

  httpServer
    .listen(PORT, '0.0.0.0')
    .on('listening', () => {
      console.log(`QED Studio server running on http://0.0.0.0:${PORT}`);
    })
    .on('error', (err: Error) => {
      console.error('Server failed to start:', err);
      process.exit(1);
    });
}

startServer().catch((err) => {
  console.error('Server failed to start:', err);
  process.exit(1);
});