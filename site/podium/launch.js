const preview = document.querySelector('#podium-preview');

for (const link of document.querySelectorAll('[data-podium-example]')) {
  link.addEventListener('click', event => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    const player = document.createElement('iframe');
    player.src = link.href;
    player.title = link.dataset.podiumExample;
    player.allowFullscreen = true;
    preview.replaceChildren(player);
  });
}
