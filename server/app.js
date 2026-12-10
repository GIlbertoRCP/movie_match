import express from 'express';
import http from 'http';
import { Server } from 'socket.io';
import cors from 'cors';
import tmdbRoutes from './routes/tmdbRoutes.js';
import { createSoloRouter } from './routes/soloRoutes.js';
import { createPartyRouter } from './routes/partyRoutes.js';
import { createAuthRouter } from './routes/authRoutes.js';
import { createAccountStore } from './db/accountStore.js';
import { createOriginCheck } from './origins.js';
import { createRoomManager } from './game/manager.js';
import { registerGameHandlers } from './game/socket.js';
import { createVectorStore } from './engine/vectorStore.js';
import { createStarterCatalog } from './content/starterCatalog.js';
import { createLocalMediaConnector } from './content/localMedia.js';

// Builds the HTTP + Socket.io server without listening, so tests can run it
// on a random port with deterministic stores and fast timings.
export function createGameServer({
  allowedOrigins = new Set(),
  store = createVectorStore(createStarterCatalog()),
  localMedia = createLocalMediaConnector(),
  accountStore = createAccountStore(),
  sessionSecret = process.env.SESSION_SECRET || null,
  timings,
  voteRate,
  logger = console,
} = {}) {
  const isAllowedOrigin = createOriginCheck(allowedOrigins);

  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1); // behind Render / nginx
  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    if (process.env.NODE_ENV === 'production') {
      res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    }
    next();
  });
  app.use(
    cors((req, callback) =>
      callback(null, {
        origin: isAllowedOrigin(req),
        methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
        allowedHeaders: ['Content-Type', 'Authorization'],
        credentials: true,
      })
    )
  );
  app.use(express.json({ limit: '1mb' })); // allow Letterboxd CSV uploads

  const httpServer = http.createServer(app);
  const io = new Server(httpServer, {
    cors: { origin: [...allowedOrigins], credentials: true },
    // CORS only covers HTTP polling; WebSocket upgrades must be origin-checked explicitly.
    allowRequest: (req, callback) => callback(null, isAllowedOrigin(req)),
  });

  let broadcastRoom = () => {};
  let broadcastConsensus = () => {};
  let isUserOnline = () => false;
  let notifyUser = () => false;
  const manager = createRoomManager({
    store,
    localMedia,
    timings,
    onRoomChange: (code) => broadcastRoom(code),
    onConsensus: (code, consensus) => broadcastConsensus(code, consensus),
  });
  ({ broadcastRoom, broadcastConsensus, isUserOnline, notifyUser } = registerGameHandlers(io, manager, {
    voteRate,
    logger,
    accountStore,
    sessionSecret,
  }));

  const soloRouter = createSoloRouter({ store, localMedia });
  const partyRouter = createPartyRouter({ store });
  const authRouter = createAuthRouter({
    store,
    accountStore,
    sessionSecret,
    isUserOnline: (uid) => isUserOnline(uid),
    notifyUser: (uid, ev, payload) => notifyUser(uid, ev, payload),
  });
  app.use('/api', soloRouter);
  app.use('/api', partyRouter);
  app.use('/api', authRouter);
  app.use('/api/tmdb', tmdbRoutes);
  app.get('/api/health', (req, res) => {
    res.json({
      status: 'ok',
      version: 2,
      catalogCount: store.count,
      model: store.model,
      storageMode: accountStore.mode,
      timestamp: new Date(),
    });
  });

  async function close() {
    soloRouter.close();
    partyRouter.close();
    manager.close();
    await accountStore.close();
    await io.close(); // also closes httpServer
  }

  return { app, httpServer, io, manager, store, accountStore, close };
}
