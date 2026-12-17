import {Engine} from './engine.js';
import {starterQuiz} from './starter-quiz.js';
import {loadCheckpoint,startCheckpointing} from './checkpoints.js';
import {z} from 'zod';
import { readFile } from 'node:fs/promises';
import { createApp, parsePort } from './app.js';

async function main() {
  const config = z.object({port:z.number().int().min(1).max(65535),tieWindowMs:z.union([z.literal(0),z.literal(5),z.literal(10),z.literal(20),z.literal(50)]).default(20),saveHistory:z.boolean().default(true)}).parse(JSON.parse(await readFile('config.json', 'utf8')));
  const port = parsePort(process.env.PORT ?? config.port ?? 3000);
  const restored=await loadCheckpoint('data/sessions/current.json');const engine=restored??new Engine(starterQuiz);if(!restored)engine.lobbyOpen=false;
  const server = createApp({...config,engine});
  let persistence:ReturnType<typeof startCheckpointing>|undefined;
  server.on('error', (error: NodeJS.ErrnoException) => {
    console.error(error.code === 'EADDRINUSE' ? `Poort ${port} is al in gebruik.` : `Serverfout: ${error.message}`);
    process.exitCode = 1;
  });
  server.listen(port, '0.0.0.0', () => {persistence=startCheckpointing(engine,'data/sessions/current.json');console.log(`Petorian Party Studio: http://localhost:${port}`);});
  let stopping = false;
  const stop = async () => {
    if (stopping) return;
    stopping = true;
    server.emit('pps:shutdown');
    try{await persistence?.close();}catch(error){console.error('Afsluiten zonder nieuw herstelpunt:',(error as Error).message);}
    server.close(() => process.exit(0));
    setTimeout(() => { server.closeAllConnections(); process.exit(1); }, 5000).unref();
  };
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
  // Only the portable launcher's private parent/child channel can request this.
  process.on('message', message => { if (process.send && message === 'pps:shutdown') void stop(); });
}
main().catch((error: Error) => { console.error(`Starten mislukt: ${error.message}`); process.exitCode = 1; });
