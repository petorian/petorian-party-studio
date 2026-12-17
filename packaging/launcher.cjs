const {fork,spawn}=require('node:child_process');
const {readFileSync}=require('node:fs');
const path=require('node:path');
const readline=require('node:readline');
const root=__dirname;
let port;
try{port=Number(process.env.PORT??JSON.parse(readFileSync(path.join(root,'config.json'),'utf8')).port);if(!Number.isInteger(port)||port<1||port>65535)throw Error('Ongeldige poort');}
catch(error){console.error('Controleer config.json: '+error.message);process.exit(1);}
console.log('\nPetorian Party Studio\nLaat dit venster open tijdens het spelen.\n');
const child=fork(path.join(root,'dist','server','index.js'),[],{cwd:root,execPath:process.execPath,env:{...process.env,PORT:String(port)},stdio:['ignore','pipe','pipe','ipc'],windowsHide:true});
let ready=false,stopping=false,buffer='';
const input=readline.createInterface({input:process.stdin,output:process.stdout});
function stop(){if(stopping)return;stopping=true;console.log('\nSpel veilig opslaan en afsluiten...');if(child.connected)child.send('pps:shutdown');}
input.on('line',stop);process.on('SIGINT',stop);process.on('SIGTERM',stop);
child.stdout.on('data',data=>{process.stdout.write(data);buffer=(buffer+data).slice(-4096);if(!ready&&buffer.includes(`Petorian Party Studio: http://localhost:${port}`)){ready=true;console.log('\nDruk op ENTER in dit venster om veilig af te sluiten.\n');if(process.env.PPS_NO_BROWSER!=='1'){const browser=spawn('cmd.exe',['/d','/c','start','',`http://localhost:${port}`],{windowsHide:true,stdio:'ignore'});browser.on('error',()=>console.log(`Open zelf http://localhost:${port}`));}}});
child.stderr.on('data',data=>process.stderr.write(data));
child.on('error',error=>{console.error('Starten mislukt: '+error.message);input.close();process.exitCode=1;});
child.on('exit',code=>{input.close();process.exitCode=code??1;if(!ready)console.error('Starten is niet gelukt. Is de poort al in gebruik?');});
