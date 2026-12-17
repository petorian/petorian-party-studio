import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {io,type Socket} from 'socket.io-client';
import {Engine} from '../src/server/engine.js';
import {starterQuiz} from '../src/server/starter-quiz.js';
import {createApp} from '../src/server/app.js';
import {checkpoint,restoreCheckpoint} from '../src/server/checkpoints.js';
test('later aanmelden wacht veilig tot volgende vraag, blijft bewaard en geeft bruikbare fouten',async()=>{
 const engine=new Engine({...starterQuiz,autoReveal:true}),server=createApp({engine,saveHistory:false});
 await new Promise<void>(r=>server.listen(0,'127.0.0.1',r));const base=`http://127.0.0.1:${(server.address() as {port:number}).port}`,sockets:Socket[]=[];
 const connect=async()=>{const s=io(base,{auth:{role:'player'},transports:['websocket'],reconnection:false});sockets.push(s);await new Promise<void>((r,j)=>{s.once('state:sync',()=>r());s.once('connect_error',j);});return s;};
 const emit=(s:Socket,event:string,payload:unknown)=>s.timeout(3000).emitWithAck(event,payload);
 const cmd=(action:any)=>engine.command({id:randomUUID(),action});
 try{
 const a=await connect(),b=await connect();const one=await emit(a,'player:join',{name:'Vroeg',avatar:'star'});cmd('preview');cmd('start');
 const late=await emit(b,'player:join',{name:'Later',avatar:'moon'});assert.equal(late.ok,true);assert.equal(late.feedback.eligible,false);assert.equal(engine.participants.size,1);
 const action=()=>({id:randomUUID(),session:engine.session,round:engine.round,value:engine.question.correct});
 assert.match((await emit(b,'player:answer',action())).error,/volgende vraag/);assert.equal(engine.answers.size,0);
 const restored=restoreCheckpoint(checkpoint(engine));assert.equal(restored.players.get(late.player.id)?.eligibleFromIndex,1);restored.dispose();
 const c=await connect();assert.match((await emit(c,'player:join',{name:'Vroeg',avatar:'star'})).error,/naam is al gekozen/);
 cmd('lobbyLock');assert.match((await emit(c,'player:join',{name:'Ander',avatar:'star'})).error,/aanmelden gesloten/);cmd('lobbyLock');
 assert.equal((await emit(a,'player:answer',action())).ok,true);await new Promise(r=>setTimeout(r,60));assert.equal(engine.phase,'ANSWER_REVEAL');
 assert.ok(engine.players.get(one.player.id)!.score>0);assert.equal(engine.players.get(late.player.id)!.score,0);
 cmd('next');cmd('start');assert.equal(engine.participants.size,2);assert.equal(engine.playerFeedback(late.player.id)?.eligible,true);
 assert.equal((await emit(b,'player:answer',action())).ok,true);await new Promise(r=>setTimeout(r,20));assert.equal(engine.phase,'QUESTION_ACTIVE');
 assert.equal((await emit(a,'player:answer',action())).ok,true);await new Promise(r=>setTimeout(r,60));assert.equal(engine.phase,'ANSWER_REVEAL');assert.ok(engine.players.get(late.player.id)!.score>0);
 cmd('finish');assert.match((await emit(c,'player:join',{name:'Einde',avatar:'star'})).error,/afgelopen/);
 b.disconnect();const replacement=await connect();assert.equal((await emit(replacement,'player:reconnect',{id:late.player.id,token:late.token})).ok,true);
 }finally{sockets.forEach(s=>s.disconnect());await new Promise<void>(r=>server.close(()=>r()));}
});
