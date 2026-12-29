import {isIP} from 'node:net';
import {reviewQuestion} from './question-results.js';
import { ActionSchema, CommandSchema } from '../shared/contracts.js';
import { monitorEventLoopDelay } from 'node:perf_hooks';
import { Engine, now } from './engine.js';
import { starterQuiz } from './starter-quiz.js';
import { Sessions } from './sessions.js';
import { PlayerJoinSchema, PlayerReconnectSchema, type SessionReply } from '../shared/network-contracts.js';
import { randomBytes } from 'node:crypto';
import { performance } from 'node:perf_hooks';
import { Server } from 'socket.io';
import type { Server as HttpServer, IncomingMessage } from 'node:http';
import { ConnectionSchema, TimeSyncSchema, type ClientEvents, type ServerEvents } from '../shared/network-contracts.js';

export const isLoopback = (address?: string) => ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(address ?? '');
export function trustedLocalRequest(req: IncomingMessage) {
  const normalize=(address?:string)=>(address??'').replace(/^::ffff:/,'');
  const local=normalize(req.socket.localAddress),remote=normalize(req.socket.remoteAddress);
  const ownAddress=isIP(local)!==0&&local===remote;
  if (!isLoopback(req.socket.remoteAddress)&&!ownAddress) return false;
  try {
    const host = new URL('http://' + req.headers.host);
    if (!['localhost', '127.0.0.1', '[::1]'].includes(host.hostname)&&!(ownAddress&&host.hostname===local)) return false;
    return !req.headers.origin || new URL(req.headers.origin).origin === host.origin;
  } catch { return false; }
}
export function attachRealtime(server: HttpServer, engine = new Engine(starterQuiz)) {
  const processing: number[]=[];
  const loop=monitorEventLoopDelay({resolution:20});loop.enable();
  const sessions = new Sessions(engine);
  const tokens = new Map<string, number>();
  const issueHostToken = () => {
    const now = performance.now();
    for (const [token, expiry] of tokens) if (expiry < now) tokens.delete(token);
    if (tokens.size >= 100) return undefined;
    const token = randomBytes(32).toString('hex');
    tokens.set(token, now + 60_000);
    return token;
  };
  const io = new Server<ClientEvents, ServerEvents>(server, {
    transports: ['websocket'], maxHttpBufferSize: 8192, perMessageDeflate: false,
    allowRequest: (req, done) => {
      try { done(null, !req.headers.origin || new URL(req.headers.origin).host === req.headers.host); }
      catch { done(null, false); }
    }
  });
  io.use((socket, next) => {
    const result = ConnectionSchema.safeParse(socket.handshake.auth);
    if (!result.success) return next(new Error('Ongeldige verbinding'));
    const {role, token} = result.data;
    if (role === 'host') {
      const expiry = token ? tokens.get(token) : undefined;
      if (!trustedLocalRequest(socket.request) || !expiry || expiry < performance.now()) return next(new Error('Niet geautoriseerd'));
      tokens.delete(token!);
    }
    socket.data.role = role;
    next();
  });
  let rosterTimer:NodeJS.Timeout|undefined;
  const publish = (scope?:'all'|'host'|'roster') => {
    if(scope==='roster'){if(!rosterTimer)rosterTimer=setTimeout(()=>{rosterTimer=undefined;publish();},40);return;}
    if(scope==='host'){io.to('hosts').emit('host:answers',{round:engine.round,review:engine.answerReview(),distribution:engine.hostDistribution(),buzzOrder:engine.hostBuzzOrder()});return;}
    clearTimeout(rosterTimer);rosterTimer=undefined;
    io.to('hosts').emit('state:sync', engine.snapshot(true));
    io.to('players').emit('state:sync', engine.snapshot(false));
    io.to('stages').emit('state:sync', engine.snapshot(false,true));
    for(const id of engine.players.keys())io.to('player:'+id).emit('player:feedback',engine.playerFeedback(id));
  };
  let countTimer:NodeJS.Timeout|undefined;
  const scheduleCounts=()=>{
    if(countTimer)return;
    countTimer=setTimeout(()=>{countTimer=undefined;io.to('hosts').emit('host:answers',{round:engine.round,review:engine.answerReview(),distribution:engine.hostDistribution(),buzzOrder:engine.hostBuzzOrder()});io.emit('question:counts',{round:engine.round,answerCount:engine.answers.size,buzzCount:engine.buzzes.size,...(engine.question.type==='buzzer'?{buzzOrder:engine.buzzerOrder()}:{})});},40);
  };
  engine.on('change', publish);
  server.once('close', () => { clearTimeout(countTimer);clearTimeout(rosterTimer);engine.off('change',publish); engine.dispose(); loop.disable(); });
  io.on('connection', socket => {
    const role = socket.data.role as 'host'|'stage'|'player';
    socket.join(role + 's');
    socket.emit('connection:ready', {role, protocol: 1});
    socket.emit('state:sync', engine.snapshot(role === 'host',role==='stage'));

    let windowStart = performance.now(), count = 0;
    let playerId: string | undefined;
    let boundSession=engine.session;
    const allowed = () => {
      const t=performance.now();
      if(t-windowStart>=1000){windowStart=t;count=0;}
      return ++count<=10;
    };
    socket.on('host:question-results',(id,ack)=>{
      if(typeof ack!=='function')return;
      if(role!=='host'||!allowed()||typeof id!=='string'||id.length>1024)return ack({ok:false,error:'Niet toegestaan.'});
      const result=reviewQuestion(engine,id);
      ack(result?{ok:true,result}:{ok:false,error:'Voor deze vraag zijn geen resultaten beschikbaar.'});
    });
    socket.on('host:command',(payload,ack)=>{
      if(typeof ack!=='function')return;
      if(role!=='host'||!allowed())return ack({ok:false,error:'Niet toegestaan of te veel berichten'});
      try{engine.command(CommandSchema.parse(payload));ack({ok:true});}
      catch(error){ack({ok:false,error:error instanceof Error?error.message:'Ongeldig commando'});}
    });
    const answer=(payload:unknown,ack:(r:any)=>void,buzz:boolean)=>{
      const received=now();
      if(typeof ack!=='function')return;
      if(role!=='player'||!playerId||!allowed())return ack({ok:false,error:'Niet aangemeld of te veel berichten'});
      try{
        const result=engine.submit(playerId,ActionSchema.parse(payload),received,buzz);
        processing.push(now()-received);if(processing.length>5000)processing.shift();
        ack({ok:true,...result});socket.emit('player:feedback',engine.playerFeedback(playerId));
        if(!result.duplicate){scheduleCounts();const session=engine.session,round=engine.round;setImmediate(()=>{if(engine.session===session&&engine.round===round)engine.completeIfAnswered();});}
      }catch(error){ack({ok:false,error:error instanceof Error?error.message:'Ongeldig antwoord'});}
    };
    socket.on('player:answer',(p,a)=>answer(p,a,false));
    socket.on('player:buzz',(p,a)=>answer(p,a,true));
    socket.on('diagnostics:get',(_payload,ack)=>{
      if(typeof ack!=='function')return;
      if(role!=='host'||!allowed())return ack({ok:false,error:'Niet toegestaan'});
      const sorted=[...processing].sort((a,b)=>a-b);
      ack({ok:true,connections:io.engine.clientsCount,playerConnections:io.sockets.adapter.rooms.get('players')?.size??0,players:engine.players.size,uptime:process.uptime(),memoryMB:process.memoryUsage().rss/1048576,eventLoopP95Ms:loop.percentile(95)/1e6,processingP95Ms:sorted[Math.max(0,Math.ceil(sorted.length*.95)-1)]??0,samples:sorted.length});
    });
    const sessionAction = (payload: unknown, ack: (reply: SessionReply) => void, reconnect: boolean) => {
      if (typeof ack !== 'function') return;
      const current = performance.now();
      if (current - windowStart >= 1000) {windowStart=current;count=0;}
      if (++count > 10) return ack({ok:false,error:'Te veel berichten'});
      if(boundSession!==engine.session){playerId=undefined;boundSession=engine.session;}
      if (role !== 'player' || playerId) return ack({ok:false,error:'Niet toegestaan'});
      try {
        if (reconnect) {
          const parsed = PlayerReconnectSchema.parse(payload);
          const {player,previous} = sessions.reconnect(parsed.id,parsed.token,socket.id);
          playerId=player.id;
          if(previous && previous!==socket.id) io.sockets.sockets.get(previous)?.disconnect(true);
          socket.join('player:'+player.id);
          ack({ok:true,player:sessions.snapshot(player),state:engine.snapshot(),feedback:engine.playerFeedback(player.id),accepted:engine.answers.has(player.id)||engine.buzzes.has(player.id)});
        } else {
          const validation=PlayerJoinSchema.safeParse(payload);if(!validation.success){ack({ok:false,error:'Gebruik een naam van 1 tot 24 tekens en kies een icoon.'});return;}const parsed=validation.data;
          const player=sessions.join(parsed.name,parsed.avatar,socket.id);
          playerId=player.id;socket.join('player:'+player.id);
          ack({ok:true,token:player.token,player:sessions.snapshot(player),state:engine.snapshot(),feedback:engine.playerFeedback(player.id)});
        }
      } catch(error){const message=error instanceof Error?error.message:'';const allowedMessages=['De quizmaster opent zo de lobby.','Deze quiz is afgelopen. Wacht op een nieuwe spelavond.','De quizmaster heeft aanmelden gesloten.','Deze naam is al gekozen. Kies een andere naam.','Deze quiz zit vol. Vraag de quizmaster om hulp.'];ack({ok:false,error:allowedMessages.includes(message)?message:reconnect?'Je vorige deelname is verlopen. Meld je opnieuw aan.':'Aanmelden is niet gelukt. Probeer het nog een keer.'});}
    };
    socket.on('player:join',(payload,ack)=>sessionAction(payload,ack,false));
    socket.on('player:reconnect',(payload,ack)=>sessionAction(payload,ack,true));
    socket.on('disconnect',()=>{if(playerId)sessions.disconnect(playerId,socket.id);});
    socket.on('time:sync', (payload, ack) => {
      const received = now();
      if (typeof ack !== 'function') return;
      if (performance.now() - windowStart >= 1000) { windowStart = performance.now(); count = 0; }
      if (++count > 10) return ack({ok:false,error:'Te veel berichten'});
      const parsed = TimeSyncSchema.safeParse(payload);
      if (!parsed.success) return ack({ok:false,error:'Ongeldig bericht'});
      ack({ok:true,id:parsed.data.id,serverNow:received});
    });
  });
  return {io, issueHostToken};
}



