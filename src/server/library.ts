import {readFile,readdir,mkdir,writeFile,rename,stat,unlink} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
import {join} from 'node:path';
import {QuizSchema,questionMedia,type Quiz} from '../shared/contracts.js';
export class QuizLibrary{
 private pending=Promise.resolve();
 constructor(private directory='data/quizzes',private mediaDirectory='data/media'){}
 private file(id:string){if(!/^(demo|[a-f0-9-]{36})$/.test(id))throw Error('Kies een geldige quiz.');return join(this.directory,id+'.json');}
 async get(id:string){const file=this.file(id);if((await stat(file)).size>1024*1024)throw Error('Quizbestand te groot.');const quiz=QuizSchema.parse(JSON.parse(await readFile(file,'utf8')));if(quiz.id!==id)throw Error('Quizidentificatie komt niet overeen.');return quiz;}
 async dates(id:string){const info=await stat(this.file(id));return {created:info.birthtime.toISOString(),modified:info.mtime.toISOString()};}
 async list(){await mkdir(this.directory,{recursive:true});const files=await readdir(this.directory);return Promise.all(files.filter(f=>/^(demo|[a-f0-9-]{36})\.json$/.test(f)).map(async f=>{
  const id=f.slice(0,-5),modified=(await stat(this.file(id))).mtime.toISOString();
  try{const q=await this.get(id),validation=await this.validate(q);return {id,title:q.title,questions:q.questions.length,rounds:new Set(q.questions.map(q=>q.round)).size,estimatedMinutes:Math.max(1,Math.ceil((q.questions.reduce((sum,q)=>sum+q.seconds+12,0)+new Set(q.questions.map(q=>q.round)).size*10)/60)),modified,cover:q.questions.find(q=>q.media?.kind==='image')?.media?.src??null,...validation};}
  catch{return {id,title:'Onleesbare quiz',questions:0,rounds:0,estimatedMinutes:0,modified,cover:null,valid:false,issues:['Het quizbestand kan niet worden gelezen.'],externalMedia:false};}
 }));}
 async validate(q:Quiz){const issues:string[]=[];if(!q.title.trim())issues.push('Geef de quiz een naam.');if(new Set(q.questions.map(q=>q.id)).size!==q.questions.length)issues.push('Vraag-ID’s zijn niet uniek.');const media=[...new Set(q.questions.flatMap(questionMedia).filter(media=>media.src.startsWith('/media/')).map(media=>media.src))];await Promise.all(media.map(async src=>{try{if(!(await stat(join(this.mediaDirectory,src.slice(7)))).isFile())throw Error();}catch{issues.push('Een lokaal mediabestand ontbreekt.');}}));return {valid:!issues.length,issues:[...new Set(issues)],externalMedia:q.questions.flatMap(questionMedia).some(media=>media.src.startsWith('https:'))};}
 private enqueue<T>(operation:()=>Promise<T>){const work=this.pending.then(operation);this.pending=work.then(()=>{},()=>{});return work;}
 async withQuiz<T>(id:string,operation:(quiz:Quiz)=>Promise<T>|T){return this.enqueue(async()=>operation(await this.get(id)));}
 async remove(id:string,active:()=>boolean=()=>false){const file=this.file(id);return this.enqueue(async()=>{if(active())throw Error('Deze quiz is actief. Beëindig eerst de spelavond.');await unlink(file);});}
 async renameQuiz(id:string,title:string){if(typeof title!=='string'||!title.trim()||title.trim().length>120)throw Error('Gebruik een naam van 1 tot 120 tekens.');return this.enqueue(async()=>{const quiz=await this.get(id);quiz.title=title.trim();await writeFile(this.file(id)+'.tmp',JSON.stringify(quiz,null,2));await rename(this.file(id)+'.tmp',this.file(id));return quiz;});}
 async duplicate(id:string){const quiz=await this.get(id);quiz.id=randomUUID();quiz.title=quiz.title.slice(0,110)+' — kopie';quiz.questions=quiz.questions.map(q=>({...q,id:randomUUID()}));return this.save(quiz);}
 async save(input:unknown){const quiz=QuizSchema.parse(input);if(quiz.id==='demo')throw Error('Bewaar een eigen kopie van de voorbeeldquiz.');const file=this.file(quiz.id);const operation=this.pending.then(async()=>{await mkdir(this.directory,{recursive:true});await writeFile(file+'.tmp',JSON.stringify(quiz,null,2));await rename(file+'.tmp',file);});this.pending=operation.catch(()=>{});await operation;return quiz;}
}
