import { z } from 'zod';
export const MediaSchema=z.object({kind:z.enum(['image','audio','video','embed']),src:z.string().max(2048)}).refine(media=>{
 if(/^\/media\/[a-f0-9-]{36}\.(png|jpg|gif|webp|mp3|wav|ogg|mp4|webm)$/.test(media.src))return media.kind!=='embed';
 try{const u=new URL(media.src);if(u.protocol!=='https:'||u.username||u.password||u.port)return false;
 if(media.kind==='embed')return (u.hostname==='www.youtube-nocookie.com'&&/^\/embed\/[A-Za-z0-9_-]{11}$/.test(u.pathname)||u.hostname==='player.vimeo.com'&&/^\/video\/[0-9]+$/.test(u.pathname))&&!u.search&&!u.hash;
 return media.kind==='image';}catch{return false;}
},{message:'Kies een lokale upload, HTTPS-afbeelding of een ondersteunde videolink.'});
export const QuestionTypes=['choice','buzzer','truefalse','multiple','text','numeric','estimate','ranking','vote','poll','majority','minority','word'] as const;
export const SubmissionValueSchema=z.custom<number|string|number[]>(value=>typeof value==='number'?Number.isFinite(value):typeof value==='string'?value.length<=300:Array.isArray(value)&&value.length<=6&&value.every(v=>typeof v==='number'&&Number.isInteger(v)&&v>=0&&v<=5));
export type SubmissionValue=z.infer<typeof SubmissionValueSchema>;
export const QuestionSchema=z.object({id:z.string(),round:z.string(),title:z.string().min(1).max(500),type:z.enum(QuestionTypes),options:z.array(z.string().min(1).max(300)).max(6).default([]),correct:z.number().int().min(0).default(0),seconds:z.number().min(1).max(300),base:z.number().min(0).max(100000),bonus:z.number().min(0).max(100000),media:MediaSchema.optional(),
 shuffleAnswers:z.boolean().optional(),explanation:z.string().max(1000).optional(),answerImage:MediaSchema.refine(media=>media.kind==='image',{message:'Kies een afbeelding voor de antwoordonthulling.'}).optional(),
 correctValues:z.array(z.number().int().min(0).max(5)).max(6).optional(),accepted:z.array(z.string().trim().min(1).max(300)).max(30).optional(),manual:z.boolean().optional(),partial:z.boolean().optional(),numeric:z.object({answer:z.number().finite(),tolerance:z.number().finite().min(0).default(0),unit:z.string().max(24).default('')}).optional(),allowSelfVote:z.boolean().optional(),presentation:z.enum(['standard','pixel','blur','zoom']).optional(),template:z.enum([...QuestionTypes,'picture','music','sound','video','pixel','blur','zoom','odd','higherlower']).optional(),effect:z.object({strength:z.number().min(0).max(1),speed:z.number().min(0.25).max(3)}).optional(),memorySeconds:z.number().min(1).max(30).optional()
}).superRefine((q,ctx)=>{
 const bad=(message:string)=>ctx.addIssue({code:'custom',message});
 const mediaKind=q.template&&({picture:'image',music:'audio',sound:'audio',video:'video',pixel:'image',blur:'image',zoom:'image'} as Record<string,string>)[q.template];if(mediaKind&&(q.type!=='choice'||!q.media||(mediaKind==='video'?!['video','embed'].includes(q.media.kind):q.media.kind!==mediaKind)))bad('Voeg de juiste media voor dit vraagtemplate toe.');
 if(['choice','buzzer','truefalse','multiple','ranking','poll','majority','minority'].includes(q.type)&&q.options.length<2)bad('Vul minimaal twee antwoordmogelijkheden in.');
 if(['choice','buzzer','truefalse'].includes(q.type)&&q.correct>=q.options.length)bad('Kies een geldig juist antwoord.');
 if(q.template==='higherlower'&&q.options.length!==2)bad('Hoger/lager heeft precies twee antwoorden.');
 if(q.type==='truefalse'&&q.options.length!==2)bad('Waar/onwaar heeft precies twee antwoorden.');
 if(q.type==='multiple'&&(!q.correctValues?.length||new Set(q.correctValues).size!==q.correctValues.length||q.correctValues.some(i=>i>=q.options.length)))bad('Kies de juiste antwoorden zonder dubbele waarden.');
 if(q.type==='ranking'&&(!q.correctValues||q.correctValues.length!==q.options.length||new Set(q.correctValues).size!==q.options.length||q.correctValues.some(i=>i>=q.options.length)))bad('Geef de volledige juiste volgorde op.');
 if(q.type==='text'&&!q.manual&&!q.accepted?.length)bad('Geef geldige antwoorden op of kies handmatig beoordelen.');
 if(['numeric','estimate'].includes(q.type)&&!q.numeric)bad('Vul het juiste getal en de tolerantie in.');
 if(q.presentation&&q.presentation!=='standard'&&q.media?.kind!=='image')bad('Dit presentatie-effect vereist een afbeelding.');
});
export const QuizSchema=z.object({id:z.string(),title:z.string(),autoReveal:z.boolean().optional(),questions:z.array(QuestionSchema).min(1).max(200)});
export type Quiz=z.infer<typeof QuizSchema>;
export type Question=z.infer<typeof QuestionSchema>;
export const questionMedia=(question:Question)=>[question.media,question.answerImage].filter((media):media is NonNullable<typeof media>=>!!media);
export type Phase='LOBBY'|'QUESTION_PREVIEW'|'QUESTION_ARMED'|'QUESTION_ACTIVE'|'QUESTION_LOCKED'|'ANSWER_REVEAL'|'LEADERBOARD'|'PAUSED'|'FINISHED';
export const JoinSchema=z.object({name:z.string().trim().min(1).max(24),avatar:z.string().max(8),code:z.string().length(6)});
export const ActionSchema=z.object({id:z.string().uuid(),session:z.string().uuid(),round:z.string().uuid(),value:SubmissionValueSchema.optional()});
export const CommandSchema=z.object({id:z.string().uuid(),action:z.enum(['finaleStart','finaleSkip','finaleBoard','typeIntros','buzzerMode','newGame','preview','arm','start','pause','resume','addTime','lock','reveal','next','skipQuestion','invalidateQuestion','leaderboard','finish','lobbyLock','judge','reopen']),round:z.string().uuid().optional(),enabled:z.boolean().optional(),mode:z.enum(['first','queue']).optional(),player:z.string().optional(),correct:z.boolean().optional()});
export type Action=z.infer<typeof ActionSchema>;
export type Command=z.infer<typeof CommandSchema>;
export type Ack={ok:boolean;error?:string;[key:string]:unknown};
