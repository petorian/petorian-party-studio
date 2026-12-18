import {cp, mkdir, readFile, writeFile} from 'node:fs/promises';
import {Engine} from '../dist/server/engine.js';

const engine = new Engine({id:'demo', title:'De Grote Vriendenquiz', autoReveal:false, questions:[{
  id:'example', type:'choice', round:'Algemene kennis', title:'Welke planeet noemen we de rode planeet?',
  options:['Mars','Venus','Jupiter'], correct:0, seconds:20, base:600, bonus:400
}]});
const command = action => engine.command({id:crypto.randomUUID(), action});
let snapshots;
try {
  const players = [['Milo','a24',2650],['Sam','a02',2550],['Rosa','a01',2450],['Finn','a04',2350],['Noor','a00',2250],['Nova','a29',2100],['Luna','a07',1800],['Tess','a05',1600]].map(([name,avatar,score]) => {
    const player = engine.join(name,avatar);
    player.score = score;
    return player;
  });
  command('preview');
  command('start');
  for (const player of players) {
    const correct = ['Nova','Finn','Noor'].includes(player.name);
    engine.submit(player.id,{id:crypto.randomUUID(),session:engine.session,round:engine.round,value:correct?0:1},
      engine.started+(player.name==='Nova'?500:18000));
  }
  command('lock');
  command('reveal');
  const reveal = engine.snapshot(false,true);
  command('leaderboard');
  const ranking = engine.snapshot(false,true);
  command('finish');
  snapshots = {reveal,ranking,finale:engine.snapshot(false,true)};
} finally {
  engine.dispose();
}

await mkdir('_site/podium',{recursive:true});
for (const name of ['index.html','preview.js','launch.js']) await cp('site/podium/'+name,'_site/podium/'+name);
for (const name of ['style.css','finale.css','avatars.js','media-playback.js','finale.js']) await cp('public/'+name,'_site/podium/'+name);
const stage = (await readFile('public/stage.js','utf8')).replaceAll("from '/assets/","from './").replace('PETORIAN PARTY STUDIO','PARTY STUDIO');
await writeFile('_site/podium/stage.js',stage);
await writeFile('_site/podium/snapshots.js','export default '+JSON.stringify(snapshots)+';\n');
