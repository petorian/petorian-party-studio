import {cp,mkdir,mkdtemp,readFile,writeFile,rm,access} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {dirname,join,relative,isAbsolute} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
if(process.platform!=='win32')throw Error('Bouw dit pakket op Windows met de bedoelde Node-runtime.');
const workspace=dirname(dirname(fileURLToPath(import.meta.url))),pkg=JSON.parse(await readFile(join(workspace,'package.json'),'utf8'));
const run=(exe,args,options={})=>{const r=spawnSync(exe,args,{cwd:workspace,stdio:'inherit',windowsHide:true,...options});if(r.error||r.status!==0)throw r.error??Error(exe+' mislukte ('+r.status+')');};
run(process.execPath,[join(workspace,'node_modules','typescript','bin','tsc')]);
await mkdir(join(workspace,'.tools'),{recursive:true});await mkdir(join(workspace,'release'),{recursive:true});
const staging=await mkdtemp(join(workspace,'.tools','portable-build-')),root=join(staging,'Party Studio');
const zip=join(workspace,'release',`Party-Studio-${pkg.version}-windows-${process.arch}.zip`);
try{
 await mkdir(join(root,'runtime'),{recursive:true});
 for(const name of ['dist','public','package.json','package-lock.json','config.json','LICENSE'])await cp(join(workspace,name),join(root,name),{recursive:true});
 for(const name of ['launcher.cjs','Start Party Studio.cmd','LEESMIJ.txt'])await cp(join(workspace,'packaging',name),join(root,name));
 await cp(process.execPath,join(root,'runtime','node.exe'));
 let license;try{license=await readFile(join(dirname(process.execPath),'LICENSE'),'utf8');}catch{const response=await fetch(`https://raw.githubusercontent.com/nodejs/node/${process.version}/LICENSE`);if(!response.ok)throw Error('Node-licentie kon niet worden opgehaald.');license=await response.text();}
 if(!license.includes('Node.js')||!license.includes('Permission'))throw Error('Onverwachte Node-licentie; pakket niet gemaakt.');
 await writeFile(join(root,'runtime','LICENSE.txt'),license);
 const npmCli=join(dirname(process.execPath),'node_modules','npm','bin','npm-cli.js');await access(npmCli);
 run(process.execPath,[npmCli,'ci','--omit=dev','--ignore-scripts','--offline','--no-audit','--no-fund','--prefix',root]);
 const {starterQuiz}=await import(pathToFileURL(join(workspace,'dist','server','starter-quiz.js')).href);
 await mkdir(join(root,'data','quizzes'),{recursive:true});await writeFile(join(root,'data','quizzes','demo.json'),JSON.stringify(starterQuiz,null,2));
 const exampleId='e110aa00-1e34-4cf5-9498-8024af60c644';
 const example=JSON.parse(await readFile(join(workspace,'data','quizzes',exampleId+'.json'),'utf8'));
 await writeFile(join(root,'data','quizzes',exampleId+'.json'),JSON.stringify(example,null,2));
 await mkdir(join(root,'data','media'),{recursive:true});
 for(const filename of [
  'DEMO_MEDIA.md','e110aa00-1e34-4cf5-9498-8024af60c601.jpg',
  'e110aa00-1e34-4cf5-9498-8024af60c602.png','e110aa00-1e34-4cf5-9498-8024af60c603.png',
  'e110aa00-1e34-4cf5-9498-8024af60c604.png','e110aa00-1e34-4cf5-9498-8024af60c605.wav',
  'e110aa00-1e34-4cf5-9498-8024af60c606.wav','e110aa00-1e34-4cf5-9498-8024af60c607.mp4',
 ]) await cp(join(workspace,'data','media',filename),join(root,'data','media',filename));
 await writeFile(join(root,'BUILD.json'),JSON.stringify({product:pkg.name,version:pkg.version,platform:'windows',arch:process.arch,node:process.version,builtAt:new Date().toISOString(),includesUserData:false},null,2));
 run('powershell.exe',['-NoProfile','-NonInteractive','-Command',"$ErrorActionPreference='Stop'; Compress-Archive -LiteralPath $env:PPS_PACKAGE_ROOT -DestinationPath $env:PPS_PACKAGE_ZIP -CompressionLevel Optimal -Force"],{env:{...process.env,PPS_PACKAGE_ROOT:root,PPS_PACKAGE_ZIP:zip}});
 const bytes=await readFile(zip),hash=createHash('sha256').update(bytes).digest('hex');await writeFile(zip+'.sha256',hash+'  '+zip.split(/[\\/]/).at(-1)+'\n');
 // Also prepare the stable asset consumed by the existing release publisher.
 const stableName=`Party-Studio-0.3.0-windows-${process.arch}.zip`;
 const stableZip=join(workspace,'release',stableName);
 if(zip!==stableZip){
  await cp(zip,stableZip);
  await writeFile(stableZip+'.sha256',hash+'  '+stableName+'\n');
 }
 console.log(`Pakket: ${zip}\nGrootte: ${(bytes.length/1024/1024).toFixed(1)} MB\nSHA256: ${hash}`);
}finally{
 const location=relative(workspace,staging);if(!location.startsWith('..')&&!isAbsolute(location)&&location.startsWith('.tools'))await rm(staging,{recursive:true,force:true});
}
