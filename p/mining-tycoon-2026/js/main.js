// --- Boot & main loop --------------------------------------------------------

(function () {
  const canvas = document.getElementById('gameCanvas');
  const game = new Game();
  const renderer = new Renderer(canvas, game);
  window.game = game;           // handy for debugging
  window.renderer = renderer;

  setupUI(game, renderer);
  renderer.resize();
  window.addEventListener('resize', () => renderer.resize());

  let last = performance.now();
  let reportShown = false;

  function frame(now) {
    const dt = Math.min((now - last) / 1000, 0.1);
    last = now;

    game.update(dt);

    if (game.phase === Phase.REPORT && !reportShown) {
      reportShown = true;
      game.onReport();
    }
    if (game.phase !== Phase.REPORT) reportShown = false;

    renderer.draw(dt);
    updateSidebar(game);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})();
