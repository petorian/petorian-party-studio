import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
import {io,type Socket} from 'socket.io-client';
import {Engine} from '../src/server/engine.js';
import {starterQuiz} from '../src/server/starter-quiz.js';
import {QuizLibrary} from '../src/server/library.js';
import {createApp} from '../src/server/app.js';
import {checkpoint,restoreCheckpoint} from '../src/server/checkpoints.js';

test('quizkeuze/voorbereiding wijzigen geen sessie; expliciete lobby tot volledige meerkeuze/buzzerafsluiting',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'pps-host-flow-')),library=new QuizLibrary(dir),quiz={...starterQuiz,id:randomUUID(),title:'Regietafeltest',autoReveal:false,questions:[{...starterQuiz.questions[0],seconds:60},{...starterQuiz.questions[0],id:randomUUID(),type:'buzzer' as const,seconds:60}]};await library.save(quiz);
 const e=new Engine(starterQuiz);e.lobbyOpen=false;const server=createApp({engine:e,library,saveHistory:false,tieWindowMs:0}),sockets:Socket[]=[];await new Promise<void>(r=>server.listen(0,'127.0.0.1',r));const base=`http://127.0.0.1:${(server.address() as {port:number}).port}`;
 const connect=async(role:string,token?:string)=>{const s=io(base,{auth:{role,...(token?{token}:{})},transports:['websocket'],reconnection:false});sockets.push(s);await new Promise<void>((r,j)=>{s.once('state:sync',()=>r());s.once('connect_error',j);});return s;};
 const emit=(s:Socket,event:string,payload:unknown)=>s.timeout(3000).emitWithAck(event,payload);
 const waitFor=(socket:Socket,event:string,predicate:(v:any)=>boolean)=>new Promise<void>((resolve,reject)=>{const timeout=setTimeout(()=>{socket.off(event,handler);reject(Error('Update ontbreekt: '+event));},3000);function handler(v:any){if(predicate(v)){clearTimeout(timeout);socket.off(event,handler);resolve();}}socket.on(event,handler);});
 try{
  const token=(await(await fetch(base+'/api/host-session',{method:'POST'})).json() as {token:string}).token,host=await connect('host',token),stage=await connect('stage'),one=await connect('player'),two=await connect('player');const initial=e.session;
  const diagnostics=await emit(host,'diagnostics:get',{});
  assert.equal(diagnostics.playerConnections,2);
  assert.equal(diagnostics.players,0);
  assert.equal((await emit(one,'player:join',{name:'Ada',avatar:'star'})).ok,false);
  for(const path of ['/api/quizzes','/api/quizzes/'+quiz.id])assert.equal((await fetch(base+path)).status,200);assert.equal(e.session,initial);assert.equal(e.lobbyOpen,false);assert.equal(e.quiz.id,starterQuiz.id);
  const lobby=await fetch(base+'/api/quizzes/'+quiz.id+'/use',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({openLobby:true})});assert.equal(lobby.status,200);assert.equal(e.lobbyOpen,true);
  const a=await emit(one,'player:join',{name:'Ada',avatar:'star'}),b=await emit(two,'player:join',{name:'Bob',avatar:'moon'});assert.equal(a.ok,true);assert.equal(b.ok,true);
  const hostUpdates:any[]=[],publicUpdates:any[]=[],publicCounts:any[]=[];host.on('host:answers',v=>hostUpdates.push(v));stage.on('state:sync',v=>publicUpdates.push(v));one.on('state:sync',v=>publicUpdates.push(v));stage.on('question:counts',v=>publicCounts.push(v));
  const command=async(action:string,extra={})=>{await new Promise(r=>setTimeout(r,110));assert.equal((await emit(host,'host:command',{id:randomUUID(),action,...extra})).ok,true,action);};
  await command('preview');await command('start');const answer=()=>({id:randomUUID(),session:e.session,round:e.round,value:e.question.correct});const distributionReady=waitFor(host,'host:answers',v=>v.round===e.round&&v.distribution[e.question.correct]===1);assert.equal((await emit(one,'player:answer',answer())).ok,true);await distributionReady;assert.equal(e.phase,'QUESTION_ACTIVE');assert.equal(hostUpdates.at(-1).distribution[e.question.correct],1);assert.ok(publicCounts.every(v=>v.distribution===undefined));assert.ok(publicUpdates.every(v=>v.distribution===undefined&&v.rundown===undefined));assert.equal(e.snapshot(true).rundown?.length,2);
  await command('pause');await command('resume');const closed=waitFor(host,'state:sync',s=>s.round===e.round&&s.phase==='QUESTION_LOCKED');assert.equal((await emit(two,'player:answer',answer())).ok,true);await closed;assert.equal(e.phase,'QUESTION_LOCKED');await command('reveal');await command('next');await command('start');
  assert.equal((await emit(one,'player:buzz',{id:randomUUID(),session:e.session,round:e.round})).ok,true);await new Promise(r=>setTimeout(r,20));const order=e.snapshot(true).buzzOrder!;assert.equal(order[0].id,a.player.id);assert.ok(Number.isFinite(order[0].reactionMs)&&order[0].reactionMs>=0);await command('lock');await command('judge',{player:a.player.id,correct:true});await command('reveal');await command('next');assert.equal(e.phase,'FINISHED');assert.ok(e.players.get(a.player.id)!.score>=500);
 }finally{sockets.forEach(s=>s.disconnect());await new Promise<void>(r=>server.close(()=>r()));await rm(dir,{recursive:true,force:true});}
});
test('lobbytoegang herstelt zonder automatisch openen van een nieuwe sessie',()=>{
 const e=new Engine(starterQuiz);e.lobbyOpen=false;const r=restoreCheckpoint(checkpoint(e));try{assert.equal(r.lobbyOpen,false);assert.equal(r.phase,'LOBBY');assert.equal(r.session,e.session);}finally{e.dispose();r.dispose();}
});
