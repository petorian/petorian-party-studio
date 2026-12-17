import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {io} from 'socket.io-client';
import {createApp} from '../src/server/app.js';

test('Socket.IO valideert rollen, hosttokens, tijdsberichten en rate limit', async () => {
 const server=createApp();
 await new Promise<void>(r=>server.listen(0,'127.0.0.1',r));
 const base=`http://127.0.0.1:${(server.address() as {port:number}).port}`;
 const sockets: ReturnType<typeof io>[]=[];
 const connect=(auth:object)=>{const s=io(base,{auth,transports:['websocket'],reconnection:false});sockets.push(s);return s;};
 const ready=(s:ReturnType<typeof io>)=>new Promise<any>((r,j)=>{s.once('connection:ready',r);s.once('connect_error',j);});
 try {
   const player=connect({role:'player'});assert.equal((await ready(player)).role,'player');
   assert.equal((await player.emitWithAck('time:sync',{id:randomUUID()})).ok,true);
   assert.equal((await player.emitWithAck('time:sync',{id:'bad'})).ok,false);
   for(let i=0;i<9;i++) await player.emitWithAck('time:sync',{id:randomUUID()});
   assert.equal((await player.emitWithAck('time:sync',{id:randomUUID()})).error,'Te veel berichten');
   await assert.rejects(ready(connect({role:'host'})));
   await assert.rejects(ready(connect({role:'admin'})));
   const denied=await fetch(base+'/api/host-session',{method:'POST',headers:{Origin:'http://evil.example'}});
   assert.equal(denied.status,403);
   const {token}=await (await fetch(base+'/api/host-session',{method:'POST'})).json() as {token:string};
   assert.equal((await ready(connect({role:'host',token}))).role,'host');
   await assert.rejects(ready(connect({role:'host',token})));
 } finally {sockets.forEach(s=>s.disconnect());await new Promise<void>(r=>server.close(()=>r()));}
});
