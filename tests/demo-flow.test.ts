import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import {io,type Socket} from 'socket.io-client';
import {QuizSchema,type Question,type SubmissionValue} from '../src/shared/contracts.js';
import {createApp} from '../src/server/app.js';
import {Engine} from '../src/server/engine.js';
import {QuizLibrary} from '../src/server/library.js';

function exampleAnswer(question:Question,otherPlayer:string):SubmissionValue {
 switch(question.type){
  case 'multiple': return question.correctValues!;
  case 'ranking': return question.correctValues??question.options.map((_,index)=>index);
  case 'text': return question.manual?'Een dolfijn':question.accepted![0];
  case 'numeric':
  case 'estimate': return question.numeric!.answer;
  case 'vote': return otherPlayer;
  case 'word': return 'Zon';
  default: return question.correct;
 }
}

test('de volledige voorbeeldquiz speelt van gesloten lobby tot persoonlijke finale',async()=>{
 const filename='data/quizzes/e110aa00-1e34-4cf5-9498-8024af60c644.json';
 const quiz=QuizSchema.parse(JSON.parse(await readFile(filename,'utf8')));
 const dir=await mkdtemp(join(tmpdir(),'pps-demo-flow-'));
 const library=new QuizLibrary(dir);
 await library.save(quiz);
 const engine=new Engine(quiz);
 engine.lobbyOpen=false;
 const server=createApp({engine,library,tieWindowMs:0,saveHistory:false});
 const sockets:Socket[]=[];
 await new Promise<void>(resolve=>server.listen(0,'127.0.0.1',resolve));
 const url='http://127.0.0.1:'+(server.address() as {port:number}).port;
 const connect=async(role:string,token?:string)=>{
  const socket=io(url,{auth:{role,token},transports:['websocket'],reconnection:false,timeout:3000});
  sockets.push(socket);
  await new Promise<void>((resolve,reject)=>{socket.once('state:sync',()=>resolve());socket.once('connect_error',reject);});
  return socket;
 };
 const send=(socket:Socket,event:string,payload:unknown)=>socket.timeout(4000).emitWithAck(event,payload);
 try{
  const response=await fetch(url+'/api/host-session',{method:'POST'});
  const host=await connect('host',(await response.json()).token);
  const stage=await connect('stage');
  const players=await Promise.all([connect('player'),connect('player')]);
  const stageUpdates:any[]=[];
  stage.on('state:sync',state=>stageUpdates.push(state));
  const command=async(action:string,extra={})=>{
   await delay(110);
   const reply=await send(host,'host:command',{id:randomUUID(),action,...extra});
   assert.equal(reply.ok,true,`${action}: ${reply.error??''}`);
  };
  const open=await fetch(url+'/api/quizzes/'+quiz.id+'/use',{
   method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({openLobby:true}),
  });
  assert.equal(open.status,200);
  const identities=await Promise.all(players.map((socket,index)=>send(socket,'player:join',{name:'Speler '+(index+1),avatar:'star'})));
  assert.ok(identities.every(reply=>reply.ok));
  await command('preview');
  for(const [index,question] of quiz.questions.entries()){
   assert.equal(engine.index,index);
   await command('start');
   const payload={session:engine.session,round:engine.round};
   if(question.type==='buzzer'){
    const reply=await send(players[0],'player:buzz',{...payload,id:randomUUID()});
    assert.equal(reply.ok,true,question.title);
    if(engine.snapshot(true).phase==='QUESTION_ACTIVE')await command('lock');
    await command('judge',{player:identities[0].player.id,correct:true});
   }else{
    const replies=await Promise.all(players.map((socket,i)=>send(socket,'player:answer',{
     ...payload,id:randomUUID(),value:exampleAnswer(question,identities[1-i].player.id),
    })));
    assert.ok(replies.every(reply=>reply.ok),question.title);
    if(question.type==='text'&&question.manual){
     for(const identity of identities)await command('judge',{player:identity.player.id,correct:true});
    }
   }
   if(engine.snapshot(true).phase==='QUESTION_LOCKED')await command('reveal');
   assert.equal(engine.snapshot(true).phase,'ANSWER_REVEAL',question.title);
   if(index===0)await command('leaderboard');
   await command('next');
  }
  assert.equal(engine.snapshot(true).phase,'FINISHED');
  const results=engine.snapshot().finalResults;
  assert.equal(results?.length,2);
  for(const identity of identities){
   assert.ok(results?.some(result=>result.id===identity.player.id&&result.score>0&&result.correctAnswers>0));
  }
  await command('finaleStart');
  await command('finaleSkip');
  await command('finaleBoard');
  // The host acknowledgement and the stage snapshot travel on different sockets.
  await new Promise<void>((resolve,reject)=>{
   if(stageUpdates.some(state=>state.finale?.mode==='board')){resolve();return;}
   const timeout=setTimeout(()=>{
    stage.off('state:sync',check);
    reject(Error('Het podium heeft het eindklassement niet ontvangen.'));
   },3000);
   function check(state:{finale?:{mode:string}}){
    if(state.finale?.mode!=='board')return;
    clearTimeout(timeout);
    stage.off('state:sync',check);
    resolve();
   }
   stage.on('state:sync',check);
  });
  assert.ok(stageUpdates.some(state=>state.phase==='LEADERBOARD'));
  assert.ok(stageUpdates.some(state=>state.finale?.mode==='board'));
  assert.ok(stageUpdates.every(state=>state.next===undefined&&state.review===undefined));
 }finally{
  sockets.forEach(socket=>socket.disconnect());
  engine.dispose();
  await new Promise<void>(resolve=>server.close(()=>resolve()));
  await rm(dir,{recursive:true,force:true});
 }
});
