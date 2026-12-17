import {Engine} from '../src/server/engine.js';
import {starterQuiz} from '../src/server/starter-quiz.js';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {io} from 'socket.io-client';
import {createApp} from '../src/server/app.js';
test('sessie behoudt identiteit, weigert misbruik en vervangt oude verbinding',async()=>{
 const server=createApp({engine:new Engine(starterQuiz)});await new Promise<void>(r=>server.listen(0,'127.0.0.1',r));
 const url=`http://127.0.0.1:${(server.address() as {port:number}).port}`;
 const sockets:ReturnType<typeof io>[]=[];
 const connect=async(role='player')=>{const s=io(url,{auth:{role},transports:['websocket'],reconnection:false});sockets.push(s);await new Promise<void>((r,j)=>{s.once('connection:ready',()=>r());s.once('connect_error',j);});return s;};
 try {
  const a=await connect();const joined=await a.emitWithAck('player:join',{name:'Ada',avatar:'star'});
  assert.equal(joined.ok,true);assert.equal(joined.player.score,0);
  assert.equal((await a.emitWithAck('player:join',{name:'Extra',avatar:'star'})).ok,false);
  const b=await connect();
  assert.equal((await b.emitWithAck('player:join',{name:'ada',avatar:'moon'})).ok,false);
  assert.equal((await b.emitWithAck('player:join',{name:'<script>',avatar:'moon'})).ok,false);
  assert.equal((await b.emitWithAck('player:reconnect',{id:joined.player.id,token:'0'.repeat(64)})).ok,false);
  const disconnected=new Promise<void>(r=>a.once('disconnect',()=>r()));
  const restored=await b.emitWithAck('player:reconnect',{id:joined.player.id,token:joined.token});
  await disconnected;assert.deepEqual(restored.player,joined.player);assert.equal(restored.token,undefined);
  b.disconnect();const c=await connect();
  assert.equal((await c.emitWithAck('player:reconnect',{id:joined.player.id,token:joined.token})).player.id,joined.player.id);
  const stage=await connect('stage');assert.equal((await stage.emitWithAck('player:join',{name:'Stage',avatar:'star'})).ok,false);
 } finally {sockets.forEach(s=>s.disconnect());await new Promise<void>(r=>server.close(()=>r()));}
});
