import {zip,unzip,type Zippable,type Unzipped} from 'fflate';
import {readFile,unlink,stat} from 'node:fs/promises';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
import {z} from 'zod';
import {QuizSchema,questionMedia,type Quiz} from '../shared/contracts.js';
import {saveMedia,MAX_MEDIA_BYTES} from './media.js';
import type {QuizLibrary} from './library.js';

export const MAX_PACKAGE_BYTES=100*1024*1024;
const local=/^\/media\/([a-f0-9-]{36}\.(png|jpg|gif|webp|mp3|wav|ogg|mp4|webm))$/;
const archiveMedia=/^media\/[a-f0-9-]{36}\.(png|jpg|gif|webp|mp3|wav|ogg|mp4|webm)$/;
const mime:Record<string,string>={png:'image/png',jpg:'image/jpeg',gif:'image/gif',webp:'image/webp',mp3:'audio/mpeg',wav:'audio/wav',ogg:'audio/ogg',mp4:'video/mp4',webm:'video/webm'};
export const PackageManifestSchema=z.object({formatVersion:z.literal(1),quizId:z.string(),title:z.string(),description:z.string().default(''),createdAt:z.string().datetime(),modifiedAt:z.string().datetime(),minimumAppVersion:z.literal('0.3.0'),media:z.array(z.string().regex(archiveMedia)).max(400)});
const encode=(value:unknown)=>Buffer.from(JSON.stringify(value,null,2));
export async function exportPackage(quiz:Quiz,mediaDirectory:string,modified:string,created=modified){
 const files:Zippable={'quiz.json':encode(quiz)};let size=(files['quiz.json'] as Uint8Array).length;const references=[...new Set(quiz.questions.flatMap(questionMedia).filter(media=>local.test(media.src)).map(media=>media.src.slice(1)))];
 for(const path of references){const file=join(mediaDirectory,path.slice(6)),length=(await stat(file)).size;size+=length;if(length>MAX_MEDIA_BYTES||size>MAX_PACKAGE_BYTES-65536)throw Error('Het pakket is te groot (maximaal 100 MB).');files[path]=await readFile(file);}
 files['manifest.json']=encode({formatVersion:1,quizId:quiz.id,title:quiz.title,description:'',createdAt:created,modifiedAt:modified,minimumAppVersion:'0.3.0',media:references});
 return new Promise<Uint8Array>((resolve,reject)=>zip(files,{level:0},(error,result)=>error?reject(error):resolve(result)));
}
async function unpack(data:Buffer){
 let total=0,count=0,invalid=false;const seen=new Set<string>();
 const files=await new Promise<Unzipped>((resolve,reject)=>unzip(data,{filter:f=>{
  const allowed=f.name==='manifest.json'||f.name==='quiz.json'||archiveMedia.test(f.name);
  total+=f.originalSize;count++;if(!allowed||seen.has(f.name)||count>402||f.originalSize>(archiveMedia.test(f.name)?MAX_MEDIA_BYTES:1024*1024)||total>MAX_PACKAGE_BYTES||![0,8].includes(f.compression)||(f.attrs>>>16&0xf000)===0xa000){invalid=true;return false;}seen.add(f.name);return true;
 }},(error,result)=>error?reject(error):resolve(result)));
 if(invalid||!files['quiz.json']||!files['manifest.json'])throw Error('Ongeldig of te groot quizpakket.');
 const manifest=PackageManifestSchema.parse(JSON.parse(Buffer.from(files['manifest.json']).toString('utf8'))),quiz=QuizSchema.parse(JSON.parse(Buffer.from(files['quiz.json']).toString('utf8')));
 const refs=[...new Set(quiz.questions.flatMap(questionMedia).filter(media=>local.test(media.src)).map(media=>media.src.slice(1)))];
 if(manifest.quizId!==quiz.id||manifest.title!==quiz.title||new Set(manifest.media).size!==manifest.media.length||refs.length!==manifest.media.length||refs.some(ref=>!manifest.media.includes(ref)||!files[ref])||Object.keys(files).some(path=>path!=='quiz.json'&&path!=='manifest.json'&&!refs.includes(path)))throw Error('Media en manifest komen niet overeen.');
 return {quiz,files};
}
export async function importQuiz(data:Buffer,packaged:boolean,library:QuizLibrary,mediaDirectory:string){
 if(!data.length||data.length>(packaged?MAX_PACKAGE_BYTES:1024*1024))throw Error('Kies een JSON-bestand tot 1 MB of een .pquiz tot 100 MB.');
 const content=packaged?await unpack(data):{quiz:QuizSchema.parse(JSON.parse(data.toString('utf8'))),files:{} as Unzipped};
 const quiz=content.quiz;if(!quiz.title.trim()||quiz.title.length>120||new Set(quiz.questions.map(q=>q.id)).size!==quiz.questions.length)throw Error('Controleer de quiznaam en unieke vraag-ID’s.');
 quiz.id=randomUUID();quiz.questions=quiz.questions.map(q=>({...q,id:randomUUID()}));const created:string[]=[],mapped=new Map<string,Awaited<ReturnType<typeof saveMedia>>>();
 try{
  if(packaged)for(const q of quiz.questions)for(const key of ['media','answerImage'] as const){const source=q[key];if(!source||!local.test(source.src))continue;const path=source.src.slice(1);let media=mapped.get(path);if(!media){media=await saveMedia(Buffer.from(content.files[path]),mime[path.split('.').at(-1)!],mediaDirectory);created.push(join(mediaDirectory,media.src.slice(7)));mapped.set(path,media);}if(media.kind!==source.kind)throw Error('Het mediatype klopt niet.');q[key]=media;}
  return await library.save(quiz);
 }catch(error){await Promise.all(created.map(path=>unlink(path).catch(()=>{})));throw error;}
}
