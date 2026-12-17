import {Engine, type Player} from './engine.js';
export type PlayerSession = Player;
export class Sessions {
 private sockets=new Map<string,string>();
 constructor(private engine:Engine) {}
 join(name:string, avatar:string, socketId:string) {
  if(!this.engine.lobbyOpen)throw Error('De quizmaster opent zo de lobby.');
  const p=this.engine.join(name,avatar);this.sockets.set(p.id,socketId);return p;
 }
 reconnect(id:string,token:string,socketId:string) {
  const p=this.engine.players.get(id);
  if(!p||p.token!==token) throw Error('Ongeldige spelerssessie');
  const previous=this.sockets.get(id);this.sockets.set(id,socketId);p.online=true;
  this.engine.changed('roster');return {player:p,previous};
 }
 disconnect(id:string,socketId:string) {const p=this.engine.players.get(id);if(p&&this.sockets.get(id)===socketId){p.online=false;this.engine.changed('roster');}}
 snapshot(p:PlayerSession) {return {id:p.id,name:p.name,avatar:p.avatar,score:p.score,online:p.online};}
}
