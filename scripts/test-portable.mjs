import assert from 'node:assert/strict';
import {mkdtemp,readFile,readdir,rm,access} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve,relative,isAbsolute} from 'node:path';
import {spawn,spawnSync} from 'node:child_process';
import {createServer} from 'node:net';
import {randomUUID} from 'node:crypto';
import {createHash} from 'node:crypto';
import {io} from 'socket.io-client';
const {version}=JSON.parse(await readFile(new URL('../package.json',import.meta.url),'utf8'));
const zip=resolve(process.argv[2]??`release/Party-Studio-${version}-windows-x64.zip`);
await access(zip+'.sha256');
assert.equal(createHash('sha256').update(await readFile(zip)).digest('hex'),(await readFile(zip+'.sha256','utf8')).split(/\s/)[0]);
const portProbe=createServer();
const port=await new Promise((resolve,reject)=>{
 portProbe.once('error',reject);portProbe.listen(0,'127.0.0.1',()=>{const {port}=portProbe.address();portProbe.close(error=>error?reject(error):resolve(port));});
});
const temp=await mkdtemp(join(tmpdir(),'petorian-portable-test-')),root=join(temp,'Party Studio'),base=`http://127.0.0.1:${port}`;
let launcher,exited;const sockets=[];
const env={...process.env};for(const key of Object.keys(env))if(['PATH','NODE_PATH','NODE_OPTIONS'].includes(key.toUpperCase()))delete env[key];env.Path=join(process.env.SystemRoot,'System32');env.PORT=String(port);env.PPS_NO_BROWSER='1';
async function start(){let log='';launcher=spawn(join(env.Path,'cmd.exe'),['/d','/s','/c','""Start Party Studio.cmd""'],{cwd:root,env,windowsHide:true,windowsVerbatimArguments:true,stdio:['pipe','pipe','pipe']});exited=new Promise(r=>launcher.once('exit',r));const ready=new Promise((yes,no)=>{const timer=setTimeout(()=>no(Error('Starttimeout: '+log)),15000);const receive=data=>{log+=data;if(log.includes(`Petorian Party Studio: http://localhost:${port}`)){clearTimeout(timer);yes();}};launcher.stdout.on('data',receive);launcher.stderr.on('data',receive);launcher.once('error',no);launcher.once('exit',code=>{clearTimeout(timer);no(Error('Startfout '+code+': '+log));});});await ready;}
async function stop(){sockets.splice(0).forEach(s=>s.disconnect());launcher.stdin.write('\n');const code=await Promise.race([exited,new Promise((_,no)=>setTimeout(()=>no(Error('Veilig afsluiten duurde te lang')),8000))]);assert.equal(code,0);launcher=undefined;}
async function connect(role,token){const s=io(base,{auth:{role,...(token?{token}:{})},transports:['websocket'],reconnection:false});sockets.push(s);await new Promise((yes,no)=>{s.once('state:sync',state=>{s.initialState=state;yes();});s.once('connect_error',no);});return s;}
try{
 const extraction=spawnSync('powershell.exe',['-NoProfile','-NonInteractive','-Command',"$ErrorActionPreference='Stop'; Add-Type -AssemblyName System.IO.Compression.FileSystem; [System.IO.Compression.ZipFile]::ExtractToDirectory($env:PPS_ZIP,$env:PPS_EXTRACT)"],{env:{...process.env,PPS_ZIP:zip,PPS_EXTRACT:temp},windowsHide:true,encoding:'utf8'});assert.equal(extraction.status,0,extraction.stderr);
 assert.deepEqual(await readdir(join(root,'data')),['quizzes']);assert.ok((await readFile(join(root,'runtime','LICENSE.txt'),'utf8')).includes('Node.js'));
 assert.ok((await readFile(join(root,'LICENSE'),'utf8')).includes('PolyForm Noncommercial License 1.0.0'));
 assert.equal(await access(join(root,'node_modules','typescript')).then(()=>true,()=>false),false);
 await start();
 for(const path of ['/','/studio','/host','/play','/stage','/assets/finale.js','/assets/audio/finale-victory.wav'])assert.equal((await fetch(base+path)).status,200,path);
 const quizzes=await(await fetch(base+'/api/quizzes')).json();assert.deepEqual(quizzes.map(item=>item.id),['demo']);
 const studioHtml=await (await fetch(base+'/studio')).text();
 assert.match(studioHtml,/<title>Party Studio<\/title>/);
 const build=JSON.parse(await readFile(join(root,'BUILD.json'),'utf8'));
 assert.ok(studioHtml.includes('title="Appversie">v'+build.version+'</small>'));
 assert.doesNotMatch(studioHtml,/operator-appearance|Quizthema volgen/);
 const imageResponse=await fetch(base+'/api/media',{method:'POST',headers:{'Content-Type':'image/png'},body:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Wl6pQAAAABJRU5ErkJggg==','base64')});assert.equal(imageResponse.status,200);const answerImage=await imageResponse.json();
 const original=await(await fetch(base+'/api/quizzes/demo')).json(),quiz={...original,id:randomUUID(),title:'Portabletest',questions:[{...original.questions[0],seconds:60,shuffleAnswers:false,explanation:'Toelichting bij het voorbeeldantwoord.',answerImage}]};
 assert.equal((await fetch(base+'/api/quizzes',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(quiz)})).status,200);
 const saved=await(await fetch(base+'/api/quizzes/'+quiz.id)).json();assert.equal(saved.questions[0].shuffleAnswers,false);assert.equal(saved.questions[0].explanation,quiz.questions[0].explanation);assert.deepEqual(saved.questions[0].answerImage,answerImage);
 const preview=await(await fetch(base+'/api/preview',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({question:saved.questions[0],reveal:true})})).json();assert.equal(preview.stage.question.explanation,quiz.questions[0].explanation);assert.deepEqual(preview.stage.question.answerImage,answerImage);assert.equal(preview.mobile.question.answerImage,undefined);
 assert.equal((await fetch(base+'/api/quizzes/'+quiz.id+'/use',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({openLobby:true})})).status,200);
 const token=(await(await fetch(base+'/api/host-session',{method:'POST'})).json()).token,host=await connect('host',token),player=await connect('player');
 assert.equal(host.initialState.question.options[host.initialState.question.correct],quiz.questions[0].options[quiz.questions[0].correct]);
 assert.deepEqual(host.initialState.question.options,quiz.questions[0].options);
 const joined=await player.timeout(3000).emitWithAck('player:join',{name:'Portable speler',avatar:'a02'});assert.equal(joined.ok,true);
 for(const action of ['preview','start'])assert.equal((await host.timeout(3000).emitWithAck('host:command',{id:randomUUID(),action})).ok,true);
 assert.equal((await player.timeout(3000).emitWithAck('player:answer',{id:randomUUID(),session:joined.state.session,round:joined.state.round,value:host.initialState.question.correct})).ok,true);
 await stop();
 const checkpoint=JSON.parse(await readFile(join(root,'data','sessions','current.json'),'utf8'));assert.equal(checkpoint.players[0].name,'Portable speler');assert.ok(checkpoint.players[0].score>=500);
 await start();const returning=await connect('player');const restored=await returning.timeout(3000).emitWithAck('player:reconnect',{id:joined.player.id,token:joined.token});assert.equal(restored.ok,true);assert.equal(restored.player.id,joined.player.id);
 const nextToken=(await(await fetch(base+'/api/host-session',{method:'POST'})).json()).token,returningHost=await connect('host',nextToken);
 const result=await returningHost.timeout(3000).emitWithAck('host:question-results',quiz.questions[0].id);assert.equal(result.ok,true);assert.equal(result.result.rows[0].correct,true);assert.equal(result.result.rows[0].points,checkpoint.players[0].score);
 assert.equal((await returning.timeout(3000).emitWithAck('host:question-results',quiz.questions[0].id)).ok,false);
 await stop();
 console.log('Portable ZIP geslaagd: geïsoleerd uitpakken, gebundelde runtime zonder Node/npm in PATH, pagina’s/audio, quizopslag, WebSocket-deelname, antwoord/scoring, Enter-afsluiting en sessieherstel.');
}finally{
 sockets.forEach(s=>s.disconnect());if(launcher){launcher.stdin.write('\n');await Promise.race([exited,new Promise(r=>setTimeout(r,6000))]);if(launcher.exitCode===null)spawnSync('taskkill.exe',['/PID',String(launcher.pid),'/T','/F'],{windowsHide:true,stdio:'ignore'});}
 const location=relative(tmpdir(),temp);if(!isAbsolute(location)&&!location.startsWith('..')&&location.startsWith('petorian-portable-test-'))await rm(temp,{recursive:true,force:true});
}
