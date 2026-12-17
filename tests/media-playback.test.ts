import {test} from 'node:test';
import assert from 'node:assert/strict';
import {embedPlaybackUrl} from '../public/media-playback.js';
import {mediaFromLink} from '../public/studio.js';
test('podium vraagt automatische YouTube-weergave zonder bedieningsbalk, preview blijft handmatig',()=>{
 const media=mediaFromLink('https://youtu.be/M7lc1UVf-VE'),url=new URL(embedPlaybackUrl(media.src,{stage:true}));
 assert.equal(url.origin,'https://www.youtube-nocookie.com');assert.equal(url.searchParams.get('autoplay'),'1');assert.equal(url.searchParams.get('controls'),'0');assert.equal(url.searchParams.get('disablekb'),'1');assert.equal(url.searchParams.get('playsinline'),'1');assert.equal(url.searchParams.get('fs'),'0');
 assert.equal(embedPlaybackUrl(media.src),media.src);assert.equal(media.src.includes('?'),false);
 assert.equal(url.searchParams.has('modestbranding'),false);assert.equal(url.searchParams.has('showinfo'),false);
});
test('presentatie-URL weigert onveilige of gewijzigde embedbronnen',()=>{
 for(const src of ['javascript:alert(1)','http://www.youtube-nocookie.com/embed/M7lc1UVf-VE','https://evil.example/embed/M7lc1UVf-VE','https://www.youtube-nocookie.com/embed/M7lc1UVf-VE?controls=1','https://user:pass@www.youtube-nocookie.com/embed/M7lc1UVf-VE'])assert.throws(()=>embedPlaybackUrl(src,{stage:true}));
 assert.equal(embedPlaybackUrl('https://player.vimeo.com/video/12345',{stage:true}),'https://player.vimeo.com/video/12345');
});
