import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {io,type Socket} from 'socket.io-client';
import {Engine} from '../src/server/engine.js';
import {starterQuiz} from '../src/server/starter-quiz.js';
import {createApp} from '../src/server/app.js';
test('host ziet antwoordoverzicht; spelers krijgen alleen eigen keuze en uitslag, ook bij reconnect',async()=>{
 const engine=new Engine({...starterQuiz,autoReveal:false}),server=createApp({engine,saveHistory:false});
 await new Promise<void>(r=>server.listen(0,'127.0.0.1',r));const base=`http://127.0.0.1:${(server.address() as {port:number}).port}`;
 const sockets:Socket[]=[];
 const connect=async(role:string)=>{let token;if(role==='host')token=(await(await fetch(base+'/api/host-session',{method:'POST'})).json() as {token:string}).token;
 const s=io(base,{auth:{role,...(token?{token}:{})},transports:['websocket'],reconnection:false});sockets.push(s);await new Promise<void>((r,j)=>{s.once('state:sync',()=>r());s.once('connect_error',j);});return s;};
 const emit=(s:Socket,event:string,payload:unknown)=>s.timeout(3000).emitWithAck(event,payload);
 const cmd=(action:string)=>emit(host,'host:command',{id:randomUUID(),action});let host:Socket;
 try{
 host=await connect('host');const a=await connect('player'),b=await connect('player'),stage=await connect('stage');
 const one=await emit(a,'player:join',{name:'Goed','avatar':'star'}),two=await emit(b,'player:join',{name:'Fout',avatar:'moon'});
 const own:any[]=[],other:any[]=[],publicStates:any[]=[];a.on('player:feedback',f=>own.push(f));b.on('player:feedback',f=>other.push(f));stage.on('state:sync',s=>publicStates.push(s));
 await cmd('preview');await cmd('start');
 const action=(value:number)=>({id:randomUUID(),session:engine.session,round:engine.round,value});
 await emit(a,'player:answer',action(engine.question.correct));
 assert.equal(engine.snapshot().question?.correct,undefined);assert.equal(engine.snapshot(false,true).review,undefined);
 assert.equal(engine.playerFeedback(one.player.id)?.correct,undefined);assert.equal(engine.answerReview()[0].selected,undefined);
 await emit(b,'player:answer',action(0));await new Promise(r=>setTimeout(r,60));assert.equal(engine.phase,'QUESTION_LOCKED');
 await cmd('reveal');await new Promise(r=>setTimeout(r,20));
 assert.equal(own.at(-1).selected,engine.question.correct);assert.equal(own.at(-1).isCorrect,true);assert.ok(own.at(-1).points>=500);
 assert.equal(other.at(-1).selected,0);assert.equal(other.at(-1).isCorrect,false);assert.equal(other.at(-1).points,0);
 const review=engine.snapshot(true).review!;assert.equal(review.find(r=>r.id===one.player.id)?.isCorrect,true);assert.equal(review.find(r=>r.id===two.player.id)?.isCorrect,false);
 assert.ok(publicStates.every(s=>s.review===undefined));assert.ok(own.every(f=>!('review' in f)&&!('players' in f)));
 b.disconnect();const replacement=await connect('player');const restored=await emit(replacement,'player:reconnect',{id:two.player.id,token:two.token});
 assert.equal(restored.feedback.selected,0);assert.equal(restored.feedback.isCorrect,false);assert.equal(restored.feedback.correct,engine.question.correct);
 assert.equal(JSON.stringify(engine.snapshot(false,true)).includes(two.token),false);
 }finally{sockets.forEach(s=>s.disconnect());await new Promise<void>(r=>server.close(()=>r()));}
});
