import {randomUUID} from 'node:crypto';
import {saveMedia,MAX_MEDIA_BYTES} from './media.js';
import {resolve} from 'node:path';
import {QuizLibrary} from './library.js';
import {Engine} from './engine.js';
import {starterQuiz} from './starter-quiz.js';
import {saveFinishedResults} from './results.js';
import { fileURLToPath } from 'node:url';
import QRCode from 'qrcode';
import express from 'express';
import { attachRealtime, trustedLocalRequest } from './realtime.js';
import { createServer } from 'node:http';
import { detectNetworks } from './network.js';
import {previewQuestion} from './preview.js';
import {exportPackage,importQuiz,MAX_PACKAGE_BYTES} from './quiz-package.js';

export function createApp(options: {tieWindowMs?:number;saveHistory?:boolean;engine?:Engine;library?:QuizLibrary;mediaDirectory?:string} = {}) {
  const app = express();
  app.disable('x-powered-by');
  const publicDir=fileURLToPath(new URL('../../public/',import.meta.url));
  app.use('/assets',express.static(publicDir,{index:false}));
  app.get(['/','/studio','/editor','/library','/host','/stage','/play','/diagnostics'],(req,res)=>{
    if(['/studio','/editor','/library','/host','/diagnostics'].includes(req.path)&&!trustedLocalRequest(req)){res.status(403).type('html').send('<!doctype html><html lang="nl"><meta charset="utf-8"><title>Open op de quizlaptop</title><h1>Open dit op de quizlaptop</h1><p>Studio en Quizmaster zijn beschikbaar op de laptop waarmee je de quiz organiseert.</p><p><a href="http://127.0.0.1:'+req.socket.localPort+req.path+'">Open op deze laptop</a></p><p><a href="/play">Ik wil meespelen</a></p></html>');return;}
    res.sendFile('index.html',{root:publicDir});
  });
  app.get('/api/network',(req,res)=>{
    if(!trustedLocalRequest(req)){res.sendStatus(403);return;}
    const port=req.socket.localPort!;
    res.json({port,interfaces:detectNetworks().map(n=>({...n,url:`http://${n.address}:${port}/play`}))});
  });
  app.get('/api/qr',async(req,res)=>{
    const address=String(req.query.address??'');
    if(!detectNetworks().some(n=>n.address===address)&&address!=='127.0.0.1'){res.sendStatus(400);return;}
    const url=`http://${address}:${req.socket.localPort}/play`;
    res.type('svg').send(await QRCode.toString(url,{type:'svg',margin:2}));
  });
  const mediaDirectory=options.mediaDirectory??'data/media';
  app.use('/media',(req,res,next)=>{res.setHeader('X-Content-Type-Options','nosniff');if(!/^\/[a-f0-9-]{36}\.(png|jpg|gif|webp|mp3|wav|ogg|mp4|webm)$/.test(req.path)){res.sendStatus(404);return;}next();},express.static(resolve(mediaDirectory),{index:false,maxAge:'1d'}));
  app.post('/api/media',(req,res,next)=>{if(!trustedLocalRequest(req)){res.sendStatus(403);return;}next();},express.raw({type:()=>true,limit:MAX_MEDIA_BYTES}),async(req,res)=>{try{res.json(await saveMedia(req.body,(req.get('Content-Type')??'').split(';')[0],mediaDirectory));}catch{res.status(400).json({error:'Kies een geldig mediabestand van maximaal 50 MB.'});}});
  app.use('/api/media',(error:{status?:number},_req:express.Request,res:express.Response,_next:express.NextFunction)=>{res.status(error.status===413?413:400).json({error:'Uploaden is niet gelukt. Kies een bestand van maximaal 50 MB.'});});
  app.get('/health', (_req, res) => res.json({ status: 'ok' }));
  app.post('/api/preview',(req,res,next)=>{if(!trustedLocalRequest(req)){res.sendStatus(403);return;}next();},express.json({limit:'64kb'}),(req,res)=>{
    res.setHeader('Cache-Control','no-store');
    try{res.json(previewQuestion(req.body));}catch{res.status(400).json({error:'Controleer de vraaginstellingen of je testantwoord.'});}
  });
  const server = createServer(app);
  const engine=options.engine??new Engine(starterQuiz);if(!options.engine)engine.lobbyOpen=false;
  const library=options.library??new QuizLibrary('data/quizzes',mediaDirectory);
  const activeQuiz=(id:string)=>engine.quiz.id===id&&(engine.lobbyOpen||engine.phase!=='LOBBY')&&engine.phase!=='FINISHED';
  app.post('/api/quizzes/import',(req,res,next)=>{if(!trustedLocalRequest(req)){res.sendStatus(403);return;}next();},express.raw({type:()=>true,limit:MAX_PACKAGE_BYTES}),async(req,res)=>{
    try{const packaged=req.get('Content-Type')==='application/x-petorian-quiz',quiz=await importQuiz(req.body,packaged,library,mediaDirectory);res.json({ok:true,id:quiz.id});}catch{res.status(400).json({error:'Importeren mislukt. Controleer het bestandsformaat, de versie, vragen en media (JSON tot 1 MB, .pquiz tot 100 MB).'});}
  });
  app.use('/api/quizzes/import',(error:{status?:number},_req:express.Request,res:express.Response,_next:express.NextFunction)=>{res.status(error.status===413?413:400).json({error:'Importeren mislukt. Kies een .pquiz tot 100 MB of JSON tot 1 MB.'});});
  app.use('/api/quizzes',(req,res,next)=>{if(!trustedLocalRequest(req)){res.sendStatus(403);return;}next();},express.json({limit:'1mb'}));
  app.get('/api/quizzes',async(_req,res)=>{res.setHeader('Cache-Control','no-store');res.json((await library.list()).map(q=>({...q,active:activeQuiz(q.id)})));});
  app.patch('/api/quizzes/:id',async(req,res)=>{try{await library.renameQuiz(req.params.id,req.body?.title);res.json({ok:true});}catch{res.status(400).json({error:'Naam wijzigen mislukt. Gebruik een naam van 1 tot 120 tekens.'});}});
  app.post('/api/quizzes/:id/duplicate',async(req,res)=>{try{const quiz=await library.duplicate(req.params.id);res.json({ok:true,id:quiz.id});}catch{res.status(400).json({error:'Deze quiz kon niet worden gedupliceerd.'});}});
  app.delete('/api/quizzes/:id',async(req,res)=>{try{await library.remove(req.params.id,()=>activeQuiz(req.params.id));res.json({ok:true});}catch{res.status(activeQuiz(req.params.id)?409:400).json({error:activeQuiz(req.params.id)?'Deze quiz is actief. Beëindig eerst de spelavond.':'De quiz kon niet worden verwijderd.'});}});
  app.get('/api/quizzes/:id/export',async(req,res)=>{try{const quiz=await library.get(req.params.id);res.setHeader('Cache-Control','no-store');if(req.query.format==='json'){res.attachment('quiz.json').json(quiz);return;}const dates=await library.dates(quiz.id);const bytes=await exportPackage(quiz,mediaDirectory,dates.modified,dates.created);res.attachment('quiz.pquiz').type('application/x-petorian-quiz').send(Buffer.from(bytes));}catch{res.status(400).json({error:'Exporteren mislukt. Controleer of alle lokale media aanwezig zijn. JSON-export blijft beschikbaar zonder media.'});}});
  app.get('/api/quizzes/:id',async(req,res)=>{try{res.json(await library.get(req.params.id));}catch{res.status(404).json({error:'Quiz niet gevonden.'});}});
  app.post('/api/quizzes',async(req,res)=>{try{const quiz=await library.save(req.body);res.json({ok:true,id:quiz.id});}catch{res.status(400).json({error:'Opslaan is niet gelukt. Controleer de vragen en antwoorden.'});}});
  app.post('/api/quizzes/:id/use',async(req,res)=>{
    try{await library.withQuiz(req.params.id,async quiz=>{
    if(!(await library.validate(quiz)).valid){res.status(400).json({error:'Controleer eerst de quiznaam, vragen en ontbrekende media.'});return;}
    const needsReset=engine.phase!=='LOBBY'||(engine.players.size>0&&engine.quiz.id!==quiz.id)||(req.body?.openLobby===true&&engine.lobbyOpen);
    if(needsReset){
      if(req.body?.replaceSession!==engine.session){res.status(409).json({error:'Er staat nog een spelavond open.',needsConfirmation:true,session:engine.session,title:engine.quiz.title,players:engine.players.size});return;}
      engine.command({id:randomUUID(),action:'finish'});
      engine.command({id:randomUUID(),action:'newGame'});
    }else if(req.body?.replaceSession&&req.body.replaceSession!==engine.session){res.status(409).json({error:'De spelavond is intussen gewijzigd. Probeer opnieuw.'});return;}
    engine.lobbyOpen=req.body?.openLobby===true;engine.selectQuiz(quiz);res.json({ok:true,session:engine.session});
    });}catch{res.status(404).json({error:'Quiz niet gevonden.'});}
  });
  engine.tieWindow=options.tieWindowMs??20;
  if(options.saveHistory!==false)saveFinishedResults(engine);
  const { io, issueHostToken } = attachRealtime(server,engine);
  server.on('pps:shutdown',()=>io.close());
  app.post('/api/host-session', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!trustedLocalRequest(req)) { res.sendStatus(403); return; }
    const token = issueHostToken();
    if (!token) { res.sendStatus(429); return; }
    res.json({ token });
  });
  return server;
}

export function parsePort(value: unknown): number {
  const port = typeof value === 'string' && /^\d+$/.test(value) ? Number(value) : value;
  if (typeof port !== 'number' || !Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('Ongeldige poort: gebruik een geheel getal van 1 tot 65535.');
  }
  return port;
}


