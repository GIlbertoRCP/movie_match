import express from 'express';
import http from 'http';
import { Server } from 'socket.io';
import cors from 'cors';
import tmdbRoutes from './routes/tmdbRoutes.js';
import { createSoloRouter } from './routes/soloRoutes.js';
import { createPartyRouter } from './routes/partyRoutes.js';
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
  timings,
  voteRate,
  logger = console,
} = {}) {
  const isAllowedOrigin = createOriginCheck(allowedOrigins);

  const app = express();
  app.set('trust proxy', 1); // behind Render / nginx
  app.use(
    cors((req, callback) =>
      callback(null, { origin: isAllowedOrigin(req), methods: ['GET', 'POST'] })
    )
  );
  app.use(express.json({ limit: '1mb' })); // allow Letterboxd CSV uploads

  const soloRouter = createSoloRouter({ store, localMedia });
  const partyRouter = createPartyRouter({ store });
  app.use('/api', soloRouter);
  app.use('/api', partyRouter);
  app.use('/api/tmdb', tmdbRoutes);
  app.get('/api/health', (req, res) => {
    res.json({
      status: 'ok',
      version: 2,
      catalogCount: store.count,
      model: store.model,
      timestamp: new Date(),
    });
  });

  const httpServer = http.createServer(app);
  const io = new Server(httpServer, {
    cors: { origin: [...allowedOrigins] },
    // CORS only covers HTTP polling; WebSocket upgrades must be origin-checked explicitly.
    allowRequest: (req, callback) => callback(null, isAllowedOrigin(req)),
  });

  let broadcastRoom = () => {};
  let broadcastConsensus = () => {};
  const manager = createRoomManager({
    store,
    localMedia,
    timings,
    onRoomChange: (code) => broadcastRoom(code),
    onConsensus: (code, consensus) => broadcastConsensus(code, consensus),
  });
  ({ broadcastRoom, broadcastConsensus } = registerGameHandlers(io, manager, { voteRate, logger }));

  async function close() {
    soloRouter.close();
    partyRouter.close();
    manager.close();
    await io.close(); // also closes httpServer
  }

  return { app, httpServer, io, manager, store, close };
}
