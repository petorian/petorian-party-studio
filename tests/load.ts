import {Engine} from '../src/server/engine.js';
import {starterQuiz as originalQuiz} from '../src/server/starter-quiz.js';
const starterQuiz={...originalQuiz,autoReveal:true};
import {startCheckpointing} from '../src/server/checkpoints.js';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createApp} from '../src/server/app.js';
import {io,type Socket} from 'socket.io-client';
import {randomUUID} from 'node:crypto';
import {performance} from 'node:perf_hooks';
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
const results=[];
for(const size of [20,50]){
 const dir=await mkdtemp(join(tmpdir(),'pps-load-'));const engine=new Engine(starterQuiz);engine.tieWindow=0;const store=startCheckpointing(engine,join(dir,'current.json'));
 const server=createApp({engine,saveHistory:false,tieWindowMs:0});await new Promise<void>(r=>server.listen(0,'127.0.0.1',r));
 const base=`http://127.0.0.1:${(server.address() as {port:number}).port}`;
 const sockets:Socket[]=[],rtts:number[]=[];let state:any;
 const open=async(auth:object)=>{const s=io(base,{auth,transports:['websocket'],reconnection:false});sockets.push(s);await new Promise<void>((r,j)=>{s.once('state:sync',v=>{(s as any).state=v;r();});s.once('connect_error',j);});s.on('state:sync',v=>(s as any).state=v);return s;};
 const emit=async(s:Socket,event:string,p:any)=>{const t=performance.now();const r=await s.timeout(5000).emitWithAck(event,p);rtts.push(performance.now()-t);return r;};
 try{
 const {token}=await(await fetch(base+'/api/host-session',{method:'POST'})).json() as any;
 const host=await open({role:'host',token});const stage=await open({role:'stage'});
 const cmd=async(action:string,extra={})=>{await new Promise(r=>setTimeout(r,120));assert.equal((await emit(host,'host:command',{id:randomUUID(),action,...extra})).ok,true);state=(host as any).state;};
 const players=await Promise.all(Array.from({length:size},()=>open({role:'player'})));
 const identities=await Promise.all(players.map((s,i)=>emit(s,'player:join',{name:`Bot ${i}`,avatar:'star'})));
 assert.ok(identities.every(r=>r.ok));
 assert.equal((await emit(players[0],'host:command',{id:randomUUID(),action:'start'})).ok,false);
 await cmd('preview');let valid=0,duplicates=0,buzzes=0;
 for(let q=0;q<30;q++){
  await cmd('start');if(q===0){await cmd('pause');assert.equal((await emit(players[1],'player:answer',{id:randomUUID(),session:state.session,round:state.round,value:0})).ok,false);await cmd('resume');}
  const payloads=players.map(()=>({id:randomUUID(),session:state.session,round:state.round,value:state.question.correct}));
  const event=state.question.type==='buzzer'?'player:buzz':'player:answer';
  const replies=await Promise.all(players.map((s,i)=>emit(s,event,payloads[i])));
  assert.ok(replies.every(r=>r.ok),JSON.stringify(replies));
  if(event==='player:answer'){
   valid+=size;const repeated=await emit(players[0],event,payloads[0]);assert.equal(repeated.duplicate,true);duplicates++;
   await new Promise(r=>setTimeout(r,40));state=(host as any).state;assert.equal(state.phase,'ANSWER_REVEAL');
  }else{
   buzzes+=size;await new Promise(r=>setTimeout(r,40));state=(host as any).state;if(state.phase==='QUESTION_ACTIVE')await cmd('lock');state=(host as any).state;assert.equal(state.phase,'QUESTION_LOCKED');assert.equal(state.buzzOrder.length,size);assert.ok(state.ties.length>0);
   const first=state.ties[0];await cmd('judge',{player:first,correct:false});if(state.ties.some((id:string)=>!state.judged.includes(id)))await cmd('judge',{player:state.ties.find((id:string)=>!state.judged.includes(id)),correct:true});
  }
  if(state.phase!=='ANSWER_REVEAL')await cmd('reveal');
  await new Promise(r=>setTimeout(r,10));assert.ok((players[0] as any).state.question.correct!==undefined);assert.equal((players[0] as any).state.stageData,undefined);assert.equal((stage as any).state.stageData.standings.length,size);if(event==='player:answer')assert.equal((stage as any).state.stageData.result.submitted,size);
  if(q===0){const identity=identities[0];players[0].disconnect();const replacement=await open({role:'player'});const restored=await emit(replacement,'player:reconnect',{id:identity.player.id,token:identity.token});assert.equal(restored.ok,true);assert.equal(restored.accepted,true);assert.ok(restored.player.score>=500);players[0]=replacement;}
  if(q<29){await cmd('next');assert.equal((await emit(players[1],'player:answer',payloads[1])).ok,false);}
 }
 await cmd('next');assert.equal(state.phase,'FINISHED');
 assert.equal(state.players.length,size);assert.ok(state.players.every((p:any)=>p.score>=10000));
 const diag=await emit(host,'diagnostics:get',{});rtts.sort((a,b)=>a-b);
 results.push({players:size,stageConnected:true,questions:30,autoReveal:true,tieWindowMs:engine.tieWindow,validAnswers:valid,validBuzzes:buzzes,duplicatesRejected:duplicates,lostValidActions:0,p95RoundTripMs:rtts[Math.ceil(rtts.length*.95)-1],p95HandlerRegistrationMs:diag.processingP95Ms,eventLoopP95Ms:diag.eventLoopP95Ms});
 }finally{sockets.forEach(s=>s.disconnect());await new Promise<void>(r=>server.close(()=>r()));await store.close();await rm(dir,{recursive:true,force:true});}
}
await mkdir('docs',{recursive:true});await writeFile('docs/performance.json',JSON.stringify({environment:'localhost met periodieke sessieopslag; geen fysieke WiFi of mediaweergave',date:new Date().toISOString(),results},null,2));
console.log(JSON.stringify(results,null,2));
