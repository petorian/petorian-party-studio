import {cp,mkdir,readFile,writeFile} from 'node:fs/promises';
import {questionTypeCount} from './build-question-gallery.mjs';
const repo=process.env.GITHUB_REPOSITORY||'petorian/petorian-party-studio';
if(!/^[a-z\d][a-z\d-]*\/[a-z\d_.-]+$/i.test(repo))throw Error('Ongeldige GitHub-repository');
const [owner,name]=repo.split('/');
const base=`https://${owner.toLowerCase()}.github.io/${name}/`;
const {version}=JSON.parse(await readFile('package.json','utf8'));
const windowsDownload=`https://github.com/${repo}/releases/download/v${version}-windows/Party-Studio-${version}-windows-x64.zip`;
await mkdir('_site/demo/shared',{recursive:true});
for(const name of ['index.html','demo/index.html','docs/index.html']){
  const page=name.replace('index.html','');
  const icon=page?'../social-preview.png':'./social-preview.png';
  const license=page?'../LICENSE':'./LICENSE';
  const url=base+page;
  const title=name==='index.html'?'Petorian Party Studio':page==='demo/'?'Quizdemo | Petorian Party Studio':'Handleiding | Petorian Party Studio';
  const meta=`<link rel="icon" href="${icon}"><link rel="canonical" href="${url}"><meta property="og:type" content="website"><meta property="og:url" content="${url}"><meta property="og:title" content="${title}"><meta property="og:image" content="${base}social-preview.png"><meta property="og:image:alt" content="Petorian Party Studio met de drie quizrollen"><meta name="twitter:card" content="summary_large_image">`;
  const html=(await readFile('site/'+name,'utf8')).replaceAll('__REPO_URL__','https://github.com/'+repo)
    .replaceAll('__WINDOWS_DOWNLOAD__',windowsDownload)
    .replace('__QUESTION_TYPE_COUNT__',String(questionTypeCount))
    .replace('<!-- metadata -->',meta)
    .replace('</footer>',` <a rel="license" href="${license}">Licentie</a></footer>`);
  await mkdir('_site/'+page,{recursive:true});
  await writeFile('_site/'+name,html);
}
for(const name of ['site.css','home.css','demo/demo.js','social-preview.png'])await cp('site/'+name,'_site/'+name);
await mkdir('_site/screenshots',{recursive:true});
for(const name of ['studio.jpg','quizmaster.jpg','stage.jpg','player.jpg','finale.jpg'])await cp('site/screenshots/'+name,'_site/screenshots/'+name);
await cp('public/question-ui.js','_site/demo/shared/question-ui.js');
await cp('dist/server/answer-mechanisms.js','_site/demo/shared/answer-mechanisms.js');
await cp('LICENSE','_site/LICENSE');
await writeFile('_site/.nojekyll','');

