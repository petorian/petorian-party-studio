import {randomUUID} from 'node:crypto';
import {mkdir,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
const formats:Record<string,{ext:string;kind:'image'|'audio'|'video';valid:(b:Buffer)=>boolean}>={
 'image/png':{ext:'png',kind:'image',valid:b=>b.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))},
 'image/jpeg':{ext:'jpg',kind:'image',valid:b=>b[0]===255&&b[1]===216&&b[2]===255},
 'image/gif':{ext:'gif',kind:'image',valid:b=>/^GIF8[79]a$/.test(b.toString('ascii',0,6))},
 'image/webp':{ext:'webp',kind:'image',valid:b=>b.toString('ascii',0,4)==='RIFF'&&b.toString('ascii',8,12)==='WEBP'},
 'audio/mpeg':{ext:'mp3',kind:'audio',valid:b=>b.toString('ascii',0,3)==='ID3'||b[0]===255&&(b[1]&224)===224},
 'audio/wav':{ext:'wav',kind:'audio',valid:b=>b.toString('ascii',0,4)==='RIFF'&&b.toString('ascii',8,12)==='WAVE'},
 'audio/ogg':{ext:'ogg',kind:'audio',valid:b=>b.toString('ascii',0,4)==='OggS'},
 'video/mp4':{ext:'mp4',kind:'video',valid:b=>b.toString('ascii',4,8)==='ftyp'},
 'video/webm':{ext:'webm',kind:'video',valid:b=>b.subarray(0,4).equals(Buffer.from([26,69,223,163]))&&b.subarray(0,256).includes(Buffer.from('webm'))}
};
export const MAX_MEDIA_BYTES=50*1024*1024;
export async function saveMedia(bytes:Buffer,mime:string,directory='data/media'){
 const format=formats[mime];
 if(!format||!Buffer.isBuffer(bytes)||bytes.length<12||bytes.length>MAX_MEDIA_BYTES||!format.valid(bytes))throw Error('Kies een geldige afbeelding, audio- of videobestand van maximaal 50 MB.');
 const filename=randomUUID()+'.'+format.ext;await mkdir(directory,{recursive:true});await writeFile(join(directory,filename),bytes,{flag:'wx'});
 return {kind:format.kind,src:'/media/'+filename};
}
