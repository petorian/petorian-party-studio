import {Engine} from '../src/server/engine.js';
import {starterQuiz} from '../src/server/starter-quiz.js';
import {QuestionSchema} from '../src/shared/contracts.js';
import {createApp} from '../src/server/app.js';
import {startCheckpointing} from '../src/server/checkpoints.js';
import {io,type Socket} from 'socket.io-client';
import {randomUUID} from 'node:crypto';
import {mkdtemp,rm,mkdir,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import assert from 'node:assert/strict';
const base=starterQuiz.questions[0];
const config=[{type:'truefalse',options:['Waar','Onwaar'],correct:0},{type:'multiple',correctValues:[0,1],partial:true},{type:'text',options:[],accepted:['Amsterdam','amstelstad']},{type:'numeric',options:[],numeric:{answer:1.5,tolerance:.1,unit:'km'}},{type:'estimate',options:[],numeric:{answer:100,tolerance:0,unit:'m'}},{type:'ranking',correctValues:[2,0,1],partial:true},{type:'vote',options:[]},{type:'poll'},{type:'majority'},{type:'minority'},{type:'word',options:[]},{type:'text',options:[],manual:true}];
const questions=config.map((c,i)=>QuestionSchema.parse({...base,...c,id:'load-type-'+i,seconds:60}));
const results=[];
for(const size of [20,50]){
 const dir=await mkdtemp(join(tmpdir(),'pps-types-')),engine=new Engine({...starterQuiz,autoReveal:true,questions}),server=createApp({engine,saveHistory:false}),store=startCheckpointing(engine,join(dir,'session.json'));
 await new Promise<void>(r=>server.listen(0,'127.0.0.1',r));const url=`http://127.0.0.1:${(server.address() as {port:number}).port}`,sockets:Socket[]=[],rtts:number[]=[],answerRtts:number[]=[],joinRtts:number[]=[];
 const connect=async(auth:any)=>{const s=io(url,{auth,transports:['websocket'],reconnection:false});sockets.push(s);await new Promise<void>((r,j)=>{s.once('state:sync',()=>r());s.once('connect_error',j);});return s;};
 const typeRtts=new Map<string,number[]>();
 const emit=async(s:Socket,event:string,payload:unknown)=>{const t=performance.now();const result=await s.timeout(5000).emitWithAck(event,payload);const elapsed=performance.now()-t;rtts.push(elapsed);if(event==='player:answer'){answerRtts.push(elapsed);const key=engine.question.type+(engine.question.manual?'-manual':'');const rows=typeRtts.get(key)||[];rows.push(elapsed);typeRtts.set(key,rows);}if(event==='player:join')joinRtts.push(elapsed);return result;};
 try{
 const token=(await(await fetch(url+'/api/host-session',{method:'POST'})).json() as {token:string}).token,host=await connect({role:'host',token}),stage=await connect({role:'stage'});let stageState:any;stage.on('state:sync',s=>stageState=s);
 const cmd=async(action:string,extra={})=>{await new Promise(r=>setTimeout(r,110));assert.equal((await emit(host,'host:command',{id:randomUUID(),action,...extra})).ok,true);};
 const players=await Promise.all(Array.from({length:size},()=>connect({role:'player'}))),identities=await Promise.all(players.map((s,i)=>emit(s,'player:join',{name:'Tester '+i,avatar:'a'+String(i%96).padStart(2,'0')})));assert.ok(identities.every(r=>r.ok));await cmd('preview');let valid=0;
 for(const q of questions){await cmd('start');const values=players.map((_,i)=>q.type==='truefalse'?i%2:q.type==='multiple'?[1,0]:q.type==='text'?q.manual?'Handmatig '+i:'  AMSTERDAM  ':q.type==='numeric'?1.5:q.type==='estimate'?95+i:q.type==='ranking'?[2,0,1]:q.type==='vote'?identities[(i+1)%size].player.id:q.type==='word'?'Feest '+i:i%3);
 const actions=values.map(value=>({id:randomUUID(),session:engine.session,round:engine.round,value}));
 const replies=await Promise.all(players.map((s,i)=>emit(s,'player:answer',actions[i])));assert.ok(replies.every(r=>r.ok),JSON.stringify(replies));valid+=size;
 assert.equal((await emit(players[0],'player:answer',actions[0])).duplicate,true);
 await new Promise(r=>setTimeout(r,60));if(q.manual){assert.equal(engine.phase,'QUESTION_LOCKED');for(const identity of identities)await cmd('judge',{player:identity.player.id,correct:true});}
 assert.equal(engine.phase,'ANSWER_REVEAL');await new Promise<void>((resolve,reject)=>{if(stageState?.stageData?.result?.round===engine.round){resolve();return;}const timer=setTimeout(()=>{stage.off('state:sync',check);reject(Error('Stage-uitkomst niet ontvangen'));},3000);function check(s:any){if(s.stageData?.result?.round===engine.round){clearTimeout(timer);stage.off('state:sync',check);resolve();}}stage.on('state:sync',check);});assert.equal(engine.answers.size,size);assert.equal(stageState.stageData.result.submitted,size);assert.equal(stageState.stageData.standings.length,size);
 if(q.type==='multiple'){players[0].disconnect();const replacement=await connect({role:'player'}),restore=await emit(replacement,'player:reconnect',{id:identities[0].player.id,token:identities[0].token});assert.equal(restore.ok,true);assert.deepEqual(restore.feedback.selected,[0,1]);assert.equal(restore.feedback.isCorrect,true);players[0]=replacement;}
 if(engine.index+1<questions.length)await cmd('next');
 }
 await cmd('next');assert.equal(engine.phase,'FINISHED');const diag=await emit(host,'diagnostics:get',{});rtts.sort((a,b)=>a-b);answerRtts.sort((a,b)=>a-b);joinRtts.sort((a,b)=>a-b);results.push({players:size,types:questions.length,validAnswers:valid,lostValidActions:0,p95RoundTripMs:rtts[Math.ceil(rtts.length*.95)-1],p95JoinRoundTripMs:joinRtts[Math.ceil(joinRtts.length*.95)-1],p95AnswerRoundTripMs:answerRtts[Math.ceil(answerRtts.length*.95)-1],p95HandlerRegistrationMs:diag.processingP95Ms,stageConnected:true,checkpointing:true,eventLoopP95Ms:diag.eventLoopP95Ms,answerP95ByType:Object.fromEntries([...typeRtts].map(([type,values])=>[type,values.sort((a,b)=>a-b)[Math.ceil(values.length*.95)-1]]))});
 }finally{sockets.forEach(s=>s.disconnect());await new Promise<void>(r=>server.close(()=>r()));await store.close();await rm(dir,{recursive:true,force:true});}
}
await mkdir('docs',{recursive:true});await writeFile('docs/performance-types.json',JSON.stringify({environment:'localhost; geen fysieke WiFi of media-afspeelbelasting',date:new Date().toISOString(),results},null,2));console.log(JSON.stringify(results,null,2));
