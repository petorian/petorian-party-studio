import {test} from 'node:test';
import assert from 'node:assert/strict';
import type {IncomingMessage} from 'node:http';
import {trustedLocalRequest} from '../src/server/realtime.js';
test('beheer op eigen LAN-adres blijft lokaal en controleert Host en Origin',()=>{
 const req=(remoteAddress:string,localAddress:string,host:string,origin?:string)=>({socket:{remoteAddress,localAddress},headers:{host,origin}} as IncomingMessage);
 assert.equal(trustedLocalRequest(req('192.0.2.10','192.0.2.10','192.0.2.10:3000','http://192.0.2.10:3000')),true);
 assert.equal(trustedLocalRequest(req('::ffff:192.0.2.10','192.0.2.10','192.0.2.10:3000')),true);
 assert.equal(trustedLocalRequest(req('192.0.2.11','192.0.2.10','192.0.2.10:3000')),false);
 assert.equal(trustedLocalRequest(req('192.0.2.10','192.0.2.10','evil.example:3000')),false);
 assert.equal(trustedLocalRequest(req('192.0.2.10','192.0.2.10','192.0.2.10:3000','http://evil.example')),false);
 assert.equal(trustedLocalRequest(req('127.0.0.1','127.0.0.1','localhost:3000')),true);
});
