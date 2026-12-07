(() => {
  const board = document.getElementById('mouse-board');
  const status = document.getElementById('mouse-status');
  let visited = 0;
  let clicks = 0;

  function record(event, region) {
    status.textContent = `이 화면에서 방문한 칸 ${visited} / 9 · 클릭 ${clicks}회`;
    window.dataLayer.push({ event, region, place: 'peekit-web' });
  }

  for (const [row, rowLabel] of ['상단', '중단', '하단'].entries()) {
    for (const [column, columnLabel] of ['왼쪽', '가운데', '오른쪽'].entries()) {
      const button = document.createElement('button');
      const region = `r${row + 1}c${column + 1}`;
      const label = `${rowLabel} ${columnLabel}`;
      let cellClicks = 0;
      button.type = 'button';
      button.textContent = label;
      button.addEventListener('pointerenter', event => {
        if (event.pointerType !== 'mouse' || button.classList.contains('visited')) return;
        button.classList.add('visited');
        visited++;
        record('mouse_region_enter', region);
      });
      button.addEventListener('click', event => {
        clicks++;
        cellClicks++;
        button.textContent = `${label} · ${cellClicks}회`;
        record(event.pointerType === 'mouse' ? 'mouse_region_click' : 'region_activate', region);
      });
      board.append(button);
    }
  }
})();
