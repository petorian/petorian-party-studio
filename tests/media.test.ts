import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createApp} from '../src/server/app.js';
import {Engine} from '../src/server/engine.js';
import {starterQuiz as originalQuiz} from '../src/server/starter-quiz.js';
const starterQuiz={...originalQuiz,autoReveal:false};
import {QuestionSchema} from '../src/shared/contracts.js';
import {randomUUID} from 'node:crypto';
test('media upload valideert inhoud en rechten, serveert ranges en blijft weg van spelers',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'pps-media-')),server=createApp({mediaDirectory:dir,saveHistory:false});
 await new Promise<void>(r=>server.listen(0,'127.0.0.1',r));const base=`http://127.0.0.1:${(server.address() as {port:number}).port}`;
 const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Wl6pQAAAABJRU5ErkJggg==','base64');
 const upload=(body:Buffer,type:string,origin?:string)=>fetch(base+'/api/media',{method:'POST',headers:{'Content-Type':type,...(origin?{Origin:origin}:{})},body:new Uint8Array(body)});
 try{
 assert.equal((await upload(png,'image/png','http://evil.example')).status,403);
 assert.equal((await upload(Buffer.from('<script>alert(1)</script>'),'image/png')).status,400);
 assert.equal((await upload(Buffer.from('<svg></svg>'),'image/svg+xml')).status,400);
 const response=await upload(png,'image/png');assert.equal(response.status,200);const media=await response.json() as {kind:'image';src:string};
 const downloaded=await fetch(base+media.src);assert.equal(downloaded.headers.get('x-content-type-options'),'nosniff');assert.match(downloaded.headers.get('content-type')!,/image\/png/);
 assert.deepEqual(Buffer.from(await downloaded.arrayBuffer()),png);
 const partial=await fetch(base+media.src,{headers:{Range:'bytes=0-7'}});assert.equal(partial.status,206);assert.equal((await partial.arrayBuffer()).byteLength,8);
 assert.equal((await fetch(base+'/media/anything.svg')).status,404);
 const q={...starterQuiz.questions[0],media};assert.equal(QuestionSchema.safeParse({...q,media:{kind:'image',src:'https://example.com/image.png'}}).success,true);assert.equal(QuestionSchema.safeParse({...q,media:{kind:'image',src:'javascript:alert(1)'}}).success,false);
 const e=new Engine({...starterQuiz,questions:[q]});try{e.command({id:randomUUID(),action:'preview'});e.command({id:randomUUID(),action:'start'});assert.equal(e.snapshot().question?.media,undefined);assert.equal(e.snapshot(false,true).question?.media?.src,media.src);assert.equal(e.snapshot(true).question?.media?.src,media.src);}finally{e.dispose();}
 }finally{await new Promise<void>(r=>server.close(()=>r()));await rm(dir,{recursive:true,force:true});}
});

import {mediaFromLink} from '../public/studio.js';
test('videolinks worden veilige embeds; onveilige bronnen worden geweigerd',()=>{
 const q=starterQuiz.questions[0];
 const yt=mediaFromLink('https://www.youtube.com/watch?v=abcdefghijk');assert.deepEqual(yt,{kind:'embed',src:'https://www.youtube-nocookie.com/embed/abcdefghijk'});
 assert.equal(mediaFromLink('https://youtu.be/abcdefghijk').src,yt.src);
 const vimeo=mediaFromLink('https://vimeo.com/123456789');assert.equal(vimeo.src,'https://player.vimeo.com/video/123456789');
 for(const media of [yt,vimeo,mediaFromLink('https://example.com/image.jpg')])assert.equal(QuestionSchema.safeParse({...q,media}).success,true);
 for(const src of ['javascript:alert(1)','http://example.com/a.jpg','https://user:pass@example.com/a.jpg'])assert.throws(()=>mediaFromLink(src));
 assert.equal(QuestionSchema.safeParse({...q,media:{kind:'embed',src:'https://evil.example/embed/abcdefghijk'}}).success,false);
});
