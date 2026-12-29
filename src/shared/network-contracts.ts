import type {Engine} from '../server/engine.js';
import { z } from 'zod';
export const ConnectionSchema = z.object({ role: z.enum(['player', 'stage', 'host']), token: z.string().max(128).optional() }).strict();
export const TimeSyncSchema = z.object({ id: z.string().uuid() }).strict();
export type TimeReply = { ok: boolean; id?: string; serverNow?: number; error?: string };
export interface ClientEvents { 'host:question-results': (id:unknown,ack:(r:any)=>void)=>void; 'host:command': (payload: unknown, ack: (r:any)=>void)=>void; 'player:answer': (payload:unknown,ack:(r:any)=>void)=>void; 'player:buzz': (payload:unknown,ack:(r:any)=>void)=>void; 'diagnostics:get': (payload:unknown,ack:(r:any)=>void)=>void; 'player:join': (payload: unknown, ack: (reply: SessionReply) => void) => void; 'player:reconnect': (payload: unknown, ack: (reply: SessionReply) => void) => void; 'time:sync': (payload: unknown, ack: (reply: TimeReply) => void) => void }
export interface ServerEvents { 'player:feedback': (payload:ReturnType<Engine['playerFeedback']>)=>void; 'host:answers': (payload:{round:string;review:ReturnType<Engine['answerReview']>;distribution:number[];buzzOrder:ReturnType<Engine['hostBuzzOrder']>})=>void; 'question:counts': (payload:{round:string;answerCount:number;buzzCount:number;buzzOrder?:{id:string;position:number;offsetMs:number}[]})=>void; 'state:sync': (payload: ReturnType<Engine['snapshot']>) => void; 'connection:ready': (payload: { role: 'player' | 'stage' | 'host'; protocol: 1 }) => void }
export const PlayerJoinSchema = z.object({name:z.string().trim().min(1).max(24).regex(/^[^\p{C}<>]+$/u),avatar:z.string().regex(/^(star|moon|bolt|heart|a(?:[0-8][0-9]|9[0-5]))$/)}).strict();
export const PlayerReconnectSchema = z.object({id:z.string().uuid(),token:z.string().regex(/^[a-f0-9]{64}$/)}).strict();
export type SessionReply = {feedback?:ReturnType<Engine['playerFeedback']>;state?:ReturnType<Engine['snapshot']>;accepted?:boolean;ok:boolean;error?:string;token?:string;player?:{id:string;name:string;avatar:string;score:number;online:boolean}};


