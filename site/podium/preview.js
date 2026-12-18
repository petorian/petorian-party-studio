import {renderStage, tickStage} from './stage.js';
import snapshots from './snapshots.js';

const root = document.querySelector('#app');
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const scene = new URLSearchParams(location.search).get('scene');
const options = {media: () => '', network: () => ''};

if (scene === 'finale') {
  const start = performance.now() || 1;
  const state = {...snapshots.finale, serverNow:start, finale:{
    ...snapshots.finale.finale, startedAt:reduced ? start-16000 : start, mode:reduced ? 'complete' : 'playing'
  }};
  renderStage(root,state,options);
  if (!reduced) {
    const advance = time => {
      tickStage(time);
      if (time-start < 12000) requestAnimationFrame(advance);
    };
    requestAnimationFrame(advance);
  }
} else if (reduced) {
  renderStage(root,snapshots.ranking,options);
} else {
  renderStage(root,snapshots.reveal,options);
  setTimeout(() => renderStage(root,snapshots.ranking,options),1100);
}
