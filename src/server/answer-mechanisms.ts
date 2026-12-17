import type {Question,SubmissionValue} from '../shared/contracts.js';
export type RegisteredAnswer={value:SubmissionValue;at:number;points:number;isCorrect?:boolean;fraction?:number};
export const normalizeText=(text:string)=>text.normalize('NFKC').trim().replace(/\s+/gu,' ').toLocaleLowerCase('nl');
type Context={player:string;players:Set<string>;answers:Map<string,RegisteredAnswer>};
type Verdict={fraction:number;correct?:boolean};
type Mechanism={validate:(q:Question,value:SubmissionValue|undefined,c:Context)=>SubmissionValue;evaluate:(q:Question,value:SubmissionValue,c:Context)=>Verdict};
const fail=():never=>{throw Error('Controleer je antwoord en probeer opnieuw.');};
const choice=(q:Question,v:SubmissionValue|undefined)=>typeof v==='number'&&Number.isInteger(v)&&v>=0&&v<q.options.length?v:fail();
const list=(q:Question,v:SubmissionValue|undefined)=>Array.isArray(v)&&v.length>0&&new Set(v).size===v.length&&v.every(i=>Number.isInteger(i)&&i>=0&&i<q.options.length)?[...v]:fail();
const numeric=(_q:Question,v:SubmissionValue|undefined)=>typeof v==='number'&&Number.isFinite(v)&&Math.abs(v)<=1e15?v:fail();
const text=(_q:Question,v:SubmissionValue|undefined)=>typeof v==='string'&&v.trim().length>0&&v.length<=300&&!/[\p{C}]/u.test(v)?v.trim():fail();
const exact:Mechanism={validate:choice,evaluate:(q,v)=>({fraction:v===q.correct?1:0,correct:v===q.correct})};
const multiple:Mechanism={validate:(q,v)=>list(q,v).sort((a,b)=>a-b),evaluate:(q,v)=>{const a=v as number[],right=q.correctValues!;const hits=a.filter(i=>right.includes(i)).length,miss=a.length-hits,correct=hits===right.length&&!miss;return {fraction:q.partial?Math.max(0,(hits-miss)/right.length):correct?1:0,correct};}};
const ranking:Mechanism={validate:(q,v)=>{const a=list(q,v);return a.length===q.options.length?a:fail();},evaluate:(q,v)=>{const a=v as number[],hits=a.filter((value,i)=>value===q.correctValues![i]).length;return {fraction:q.partial?hits/a.length:hits===a.length?1:0,correct:hits===a.length};}};
const vote:Mechanism={validate:(q,v,c)=>typeof v==='string'&&c.players.has(v)&&(q.allowSelfVote||v!==c.player)?v:fail(),evaluate:()=>({fraction:0})};
const popular=(minority:boolean):Mechanism=>({validate:choice,evaluate:(_q,v,c)=>{const counts=new Map<number,number>();for(const a of c.answers.values())counts.set(a.value as number,(counts.get(a.value as number)??0)+1);const target=(minority?Math.min:Math.max)(...counts.values());const correct=counts.get(v as number)===target;return {fraction:correct?1:0,correct};}});
export const answerMechanisms:Record<Exclude<Question['type'],'buzzer'>,Mechanism>={
 choice:exact,truefalse:exact,poll:{validate:choice,evaluate:()=>({fraction:0})},multiple,ranking,vote,majority:popular(false),minority:popular(true),
 text:{validate:text,evaluate:(q,v)=>{const correct=q.accepted?.some(answer=>normalizeText(answer)===normalizeText(v as string))??false;return {fraction:correct?1:0,correct};}},
 numeric:{validate:numeric,evaluate:(q,v)=>{const correct=Math.abs((v as number)-q.numeric!.answer)<=q.numeric!.tolerance+Number.EPSILON*Math.max(1,Math.abs(q.numeric!.answer))*4;return {fraction:correct?1:0,correct};}},
 estimate:{validate:numeric,evaluate:(q,v,c)=>{const distance=Math.abs((v as number)-q.numeric!.answer),best=Math.min(...[...c.answers.values()].map(a=>Math.abs((a.value as number)-q.numeric!.answer)));const correct=Math.abs(distance-best)<=Number.EPSILON*Math.max(1,best,distance)*4,fraction=correct?1:(best+1)/(distance+1);return {fraction,correct};}},
 word:{validate:(_q,v)=>{const value=text(_q,v);return value.length<=60?value:fail();},evaluate:()=>({fraction:0})}
};
export function validateAnswer(q:Question,value:SubmissionValue|undefined,context:Context){if(q.type==='buzzer')throw Error('Gebruik de buzzer voor deze vraag.');return answerMechanisms[q.type].validate(q,value,context);}
export function evaluateAnswer(q:Question,value:SubmissionValue,context:Context){if(q.type==='buzzer')return {fraction:0};return answerMechanisms[q.type].evaluate(q,value,context);}
export function solution(q:Question):SubmissionValue|undefined{if(q.type==='multiple'||q.type==='ranking')return q.correctValues;if(q.type==='text')return q.accepted?.[0];if(q.type==='numeric'||q.type==='estimate')return q.numeric?.answer;if(['choice','buzzer','truefalse'].includes(q.type))return q.correct;return undefined;}
export function answerLabel(q:Question,value:SubmissionValue|undefined,players?:Map<string,{name:string}>){if(value===undefined)return '';if(Array.isArray(value))return value.map(i=>q.options[i]).join(q.type==='ranking'?' → ':' · ');if(q.type==='vote')return players?.get(String(value))?.name??'Deelnemer';if(typeof value==='number'&&!['numeric','estimate'].includes(q.type))return q.options[value]??'';return String(value)+(q.numeric?.unit?' '+q.numeric.unit:'');}
