import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
import {Engine,now} from '../src/server/engine.js';
import {starterQuiz as originalQuiz} from '../src/server/starter-quiz.js';
const starterQuiz={...originalQuiz,autoReveal:false};
import {checkpoint,restoreCheckpoint,startCheckpointing,loadCheckpoint} from '../src/server/checkpoints.js';
import {Sessions} from '../src/server/sessions.js';
const cmd=(e:Engine,action:any)=>e.command({id:randomUUID(),action});
test('herstel behoudt identiteit, token, antwoorden, tijd en eenmalige scores',()=>{
 const e=new Engine(starterQuiz);let restored:Engine|undefined;
 try{
 const p=e.join('Ada','star');cmd(e,'preview');cmd(e,'start');
 e.submit(p.id,{id:randomUUID(),session:e.session,round:e.round,value:e.question.correct},now());
 restored=restoreCheckpoint(checkpoint(e));assert.equal(restored.phase,'PAUSED');assert.ok(restored.remaining>0);
 const sessions=new Sessions(restored);assert.equal(restored.players.get(p.id)?.online,false);
 const {player}=sessions.reconnect(p.id,p.token,'new-socket');assert.equal(player.id,p.id);assert.equal(restored.answers.size,1);
 cmd(restored,'lock');cmd(restored,'reveal');const score=player.score;assert.ok(score>=500);
 const second=restoreCheckpoint(checkpoint(restored));
 try{assert.equal(second.players.get(p.id)?.score,score);assert.throws(()=>cmd(second,'reveal'));assert.equal(second.players.get(p.id)?.score,score);assert.equal(JSON.stringify(second.snapshot()).includes(p.token),false);}finally{second.dispose();}
 }finally{e.dispose();restored?.dispose();}
});
test('herstel van onderbroken buzzer sluit met dezelfde gelijkspelgroep',()=>{
 const e=new Engine({...starterQuiz,questions:[{...starterQuiz.questions[0],type:'buzzer'}]});let r:Engine|undefined;
 try{const a=e.join('A','star'),b=e.join('B','moon');cmd(e,'preview');cmd(e,'start');const t=now();
 for(const [p,delta] of [[a,0],[b,3]] as const)e.submit(p.id,{id:randomUUID(),session:e.session,round:e.round},t+delta,true);
 r=restoreCheckpoint(checkpoint(e));assert.equal(r.phase,'QUESTION_LOCKED');assert.deepEqual(r.ties,[a.id,b.id]);
 }finally{e.dispose();r?.dispose();}
});
test('atomische opslag, afsluitflush en corrupte opslag behouden',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'pps-checkpoint-')),file=join(dir,'current.json'),e=new Engine(starterQuiz);
 const store=startCheckpointing(e,file,10000);
 try{
 assert.equal(await loadCheckpoint(file),undefined);
 const p=e.join('A','star');await store.save();
 e.players.get(p.id)!.score=731;await store.close();
 const r=await loadCheckpoint(file);assert.equal(r?.players.get(p.id)?.score,731);r?.dispose();
 await writeFile(file,'invalid');await assert.rejects(loadCheckpoint(file),/Sessieherstel mislukt/);assert.equal(await readFile(file,'utf8'),'invalid');
 assert.throws(()=>restoreCheckpoint({...checkpoint(e),index:999}));
 assert.throws(()=>restoreCheckpoint({...checkpoint(e),version:999}));
 }finally{e.dispose();await rm(dir,{recursive:true,force:true});}
});
test('nieuwe spelavond is expliciet en wist oude identiteit en antwoorden',()=>{
 const e=new Engine(starterQuiz);try{
 const old=e.session;e.join('A','star');assert.throws(()=>cmd(e,'newGame'));
 cmd(e,'finish');cmd(e,'newGame');assert.notEqual(e.session,old);assert.equal(e.phase,'LOBBY');assert.equal(e.players.size,0);assert.equal(e.answers.size,0);
 const r=restoreCheckpoint(checkpoint(e));assert.equal(r.phase,'LOBBY');assert.equal(r.players.size,0);r.dispose();
 }finally{e.dispose();}
});
import {io,type Socket} from 'socket.io-client';
import {createApp} from '../src/server/app.js';
test('herstart via Socket.IO herstelt token, score, status en geaccepteerd antwoord',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'pps-restart-')),file=join(dir,'current.json');
 const e=new Engine(starterQuiz),p=e.join('Ada','star');cmd(e,'preview');cmd(e,'start');e.submit(p.id,{id:randomUUID(),session:e.session,round:e.round,value:e.question.correct},now());cmd(e,'lock');cmd(e,'reveal');
 const storage=startCheckpointing(e,file);await storage.close();e.dispose();
 const restored=(await loadCheckpoint(file))!;
 const server=createApp({engine:restored,saveHistory:false});let socket:Socket|undefined;
 await new Promise<void>(r=>server.listen(0,'127.0.0.1',r));
 try{
 socket=io(`http://127.0.0.1:${(server.address() as {port:number}).port}`,{auth:{role:'player'},transports:['websocket'],reconnection:false});
 await new Promise<void>((r,j)=>{socket!.once('connection:ready',()=>r());socket!.once('connect_error',j);});
 const reply=await socket.timeout(4000).emitWithAck('player:reconnect',{id:p.id,token:p.token});
 assert.equal(reply.ok,true);assert.equal(reply.accepted,true);assert.equal(reply.player.score,p.score);assert.equal(reply.state.phase,'ANSWER_REVEAL');assert.notEqual(reply.state.instance,e.instance);
 assert.equal(JSON.stringify(reply.state).includes(p.token),false);
 cmd(restored,'finish');cmd(restored,'newGame');
 assert.equal((await socket.timeout(4000).emitWithAck('player:join',{name:'Ada',avatar:'star'})).ok,false);
 restored.lobbyOpen=true;restored.changed(); // De nieuwe lobby wordt expliciet geopend.
 const fresh=await socket.timeout(4000).emitWithAck('player:join',{name:'Ada',avatar:'star'});
 assert.equal(fresh.ok,true);assert.notEqual(fresh.player.id,p.id);assert.equal(fresh.player.score,0);
 }finally{socket?.disconnect();await new Promise<void>(r=>server.close(()=>r()));await rm(dir,{recursive:true,force:true});}
});
