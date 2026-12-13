/* Window-control easter eggs: Snake (minimize), Minesweeper (maximize), tic-tac-toe (close).
   Overlay markup lives here (injected on load) so pages only carry the
   titlebar buttons. Egg styles are in assets/fun.css. */
(function () {
  if (!document.getElementById("eggOverlay")) {
    var holder = document.createElement("div");
    holder.innerHTML = "<div class=\"egg-overlay\" id=\"eggOverlay\" hidden>\n  <div class=\"egg-window\" role=\"dialog\" aria-modal=\"true\" aria-labelledby=\"eggTitle\">\n    <div class=\"egg-titlebar\">\n      <span id=\"eggTitle\">minesweeper.exe</span>\n      <button type=\"button\" class=\"egg-x\" id=\"eggClose\" aria-label=\"Close this window\">\u00d7</button>\n    </div>\n    <div class=\"egg-body\">\n\n      <section class=\"egg-panel\" id=\"panel-mines\" aria-label=\"Minesweeper game\">\n        <div class=\"egg-row\">\n          <span class=\"egg-stat\" id=\"mineCount\">Mines: 10</span>\n          <button type=\"button\" class=\"retro-btn\" id=\"mineReset\">New game</button>\n          <button type=\"button\" class=\"retro-btn\" id=\"flagMode\" aria-pressed=\"false\">Flag: off</button>\n        </div>\n        <div class=\"mine-grid\" id=\"mineGrid\" role=\"group\" aria-label=\"Minesweeper board, 8 by 8, 10 mines\"></div>\n        <p class=\"egg-status\" id=\"mineStatus\" role=\"status\">Click a square \u2014 the first click is always safe.</p>\n        <p class=\"egg-help\">Right-click a square (or press F while it's focused) to plant a flag. On touch, turn Flag on, then tap squares.</p>\n      </section>\n\n      <section class=\"egg-panel\" id=\"panel-snake\" aria-label=\"Snake game\" hidden>\n        <div class=\"egg-row\">\n          <span class=\"egg-stat\" id=\"snakeScore\">Score: 0</span>\n          <button type=\"button\" class=\"retro-btn\" id=\"snakeToggle\">Start</button>\n        </div>\n        <canvas id=\"snakeCanvas\" width=\"300\" height=\"300\" aria-label=\"Snake game board\"></canvas>\n        <p class=\"egg-status\" id=\"snakeStatus\" role=\"status\">The snake has been minimized. Press Start, then steer with arrow keys, WASD, a swipe, or the pad.</p>\n        <div class=\"dpad\" role=\"group\" aria-label=\"Snake direction pad\">\n          <button type=\"button\" class=\"retro-btn d-up\" data-dir=\"up\" aria-label=\"Steer up\">\u25b2</button>\n          <button type=\"button\" class=\"retro-btn d-left\" data-dir=\"left\" aria-label=\"Steer left\">\u25c0</button>\n          <button type=\"button\" class=\"retro-btn d-down\" data-dir=\"down\" aria-label=\"Steer down\">\u25bc</button>\n          <button type=\"button\" class=\"retro-btn d-right\" data-dir=\"right\" aria-label=\"Steer right\">\u25b6</button>\n        </div>\n      </section>\n\n      <section class=\"egg-panel\" id=\"panel-ttt\" aria-label=\"Tic-tac-toe game\" hidden>\n        <p class=\"egg-status ttt-status\" id=\"tttStatus\" role=\"status\">Win to close.</p>\n        <div class=\"ttt-grid\" id=\"tttGrid\" role=\"group\" aria-label=\"Tic-tac-toe board\"></div>\n        <div class=\"ttt-row\">\n          <button type=\"button\" class=\"retro-btn\" id=\"tttReset\">Play again</button>\n        </div>\n      </section>\n\n    </div>\n  </div>\n";
    document.body.appendChild(holder.firstChild);
  }
})();

(function () {
  var overlay = document.getElementById("eggOverlay");
  var titleEl = document.getElementById("eggTitle");
  var closeBtn = document.getElementById("eggClose");
  var panels = {
    mines: document.getElementById("panel-mines"),
    snake: document.getElementById("panel-snake"),
    ttt: document.getElementById("panel-ttt")
  };
  var titles = { mines: "minesweeper.exe", snake: "snake.exe", ttt: "tic-tac-toe.exe" };
  var current = null;
  var lastOpener = null;

  function openEgg(name, opener) {
    current = name;
    lastOpener = opener;
    titleEl.textContent = titles[name];
    Object.keys(panels).forEach(function (key) { panels[key].hidden = key !== name; });
    overlay.hidden = false;
    document.body.style.overflow = "hidden";
    closeBtn.disabled = false;
    if (name === "snake") drawSnake();
    if (name === "ttt") { newTttGame(); tttCells[0].focus(); }
    else closeBtn.focus();
  }
  function closeEgg() {
    overlay.hidden = true;
    document.body.style.overflow = "";
    stopSnake();
    cancelTttMove();
    closeBtn.disabled = false;
    current = null;
    if (lastOpener) lastOpener.focus();
  }
  Array.prototype.forEach.call(document.querySelectorAll("[data-egg]"), function (btn) {
    btn.addEventListener("click", function () { openEgg(btn.getAttribute("data-egg"), btn); });
  });
  closeBtn.addEventListener("click", closeEgg);
  overlay.addEventListener("click", function (event) {
    if (event.target === overlay) closeEgg();
  });
  document.addEventListener("keydown", function (event) {
    if (overlay.hidden) return;
    if (event.key === "Escape") { closeEgg(); return; }
    if (event.key === "Tab") {
      var focusable = Array.prototype.filter.call(
        overlay.querySelectorAll("button"),
        function (el) { return el.offsetParent !== null && !el.disabled; }
      );
      if (!focusable.length) return;
      var first = focusable[0], last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) { last.focus(); event.preventDefault(); }
      else if (!event.shiftKey && document.activeElement === last) { first.focus(); event.preventDefault(); }
    }
    if (current === "snake") snakeKey(event);
  });

  /* ---------- Minesweeper-lite (maximize) ---------- */
  var MW = 8, MH = 8, MINES = 10;
  var gridEl = document.getElementById("mineGrid");
  var mineStatus = document.getElementById("mineStatus");
  var mineCountEl = document.getElementById("mineCount");
  var flagBtn = document.getElementById("flagMode");
  var cellEls = [], mineSet = {}, revealed = {}, flagged = {};
  var minesPlaced = false, mineOver = false, flagMode = false, revealedCount = 0;

  function neighbors(idx) {
    var x = idx % MW, y = Math.floor(idx / MW), out = [];
    for (var dy = -1; dy <= 1; dy++) for (var dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      var nx = x + dx, ny = y + dy;
      if (nx >= 0 && nx < MW && ny >= 0 && ny < MH) out.push(ny * MW + nx);
    }
    return out;
  }
  function cellLabel(idx) {
    var where = "Row " + (Math.floor(idx / MW) + 1) + ", column " + (idx % MW + 1);
    if (flagged[idx]) return where + ", flagged";
    if (!revealed[idx]) return where + ", hidden";
    if (mineSet[idx]) return where + ", mine";
    var n = neighbors(idx).filter(function (i) { return mineSet[i]; }).length;
    return where + (n ? ", " + n + " neighboring mine" + (n > 1 ? "s" : "") : ", clear");
  }
  function paintCell(idx) {
    var el = cellEls[idx];
    el.className = "mine-cell";
    el.textContent = "";
    if (flagged[idx] && !revealed[idx]) el.textContent = "⚑";
    if (revealed[idx]) {
      el.classList.add("open");
      if (mineSet[idx]) {
        el.textContent = "✹";
      } else {
        var n = neighbors(idx).filter(function (i) { return mineSet[i]; }).length;
        if (n) { el.textContent = n; el.classList.add("n" + n); }
      }
    }
    el.setAttribute("aria-label", cellLabel(idx));
  }
  function updateMineCount() {
    var flags = Object.keys(flagged).filter(function (k) { return flagged[k]; }).length;
    mineCountEl.textContent = "Mines: " + (MINES - flags);
  }
  function newMineGame() {
    mineSet = {}; revealed = {}; flagged = {};
    minesPlaced = false; mineOver = false; revealedCount = 0;
    for (var i = 0; i < MW * MH; i++) paintCell(i);
    updateMineCount();
    mineStatus.textContent = "Click a square — the first click is always safe.";
  }
  function placeMines(safeIdx) {
    var safe = {}; safe[safeIdx] = true;
    neighbors(safeIdx).forEach(function (i) { safe[i] = true; });
    var placed = 0;
    while (placed < MINES) {
      var idx = Math.floor(Math.random() * MW * MH);
      if (!safe[idx] && !mineSet[idx]) { mineSet[idx] = true; placed++; }
    }
    minesPlaced = true;
  }
  function reveal(idx) {
    var stack = [idx];
    while (stack.length) {
      var cur = stack.pop();
      if (revealed[cur] || flagged[cur]) continue;
      revealed[cur] = true; revealedCount++;
      paintCell(cur);
      var n = neighbors(cur).filter(function (i) { return mineSet[i]; }).length;
      if (n === 0 && !mineSet[cur]) {
        neighbors(cur).forEach(function (i) { if (!revealed[i]) stack.push(i); });
      }
    }
  }
  function toggleFlag(idx) {
    if (mineOver || revealed[idx]) return;
    flagged[idx] = !flagged[idx];
    paintCell(idx);
    updateMineCount();
  }
  function mineClick(idx) {
    if (mineOver) return;
    if (flagMode) { toggleFlag(idx); return; }
    if (flagged[idx] || revealed[idx]) return;
    if (!minesPlaced) placeMines(idx);
    if (mineSet[idx]) {
      mineOver = true;
      Object.keys(mineSet).forEach(function (k) {
        revealed[k] = true; flagged[k] = false; paintCell(+k);
      });
      cellEls[idx].classList.add("boom");
      mineStatus.textContent = "Boom. The homepage survives; your streak does not. New game?";
      return;
    }
    reveal(idx);
    if (revealedCount === MW * MH - MINES) {
      mineOver = true;
      mineStatus.textContent = "You cleared the field. Certified minesweeper, circa 1995.";
    } else {
      mineStatus.textContent = (MW * MH - MINES - revealedCount) + " safe squares to go.";
    }
  }
  for (var i = 0; i < MW * MH; i++) {
    (function (idx) {
      var btn = document.createElement("button");
      btn.type = "button";
      btn.addEventListener("click", function () { mineClick(idx); });
      btn.addEventListener("contextmenu", function (event) {
        event.preventDefault(); toggleFlag(idx);
      });
      btn.addEventListener("keydown", function (event) {
        if (event.key === "f" || event.key === "F") { toggleFlag(idx); event.preventDefault(); }
      });
      gridEl.appendChild(btn);
      cellEls.push(btn);
    })(i);
  }
  document.getElementById("mineReset").addEventListener("click", newMineGame);
  flagBtn.addEventListener("click", function () {
    flagMode = !flagMode;
    flagBtn.setAttribute("aria-pressed", String(flagMode));
    flagBtn.textContent = flagMode ? "Flag: on" : "Flag: off";
  });
  newMineGame();

  /* ---------- Snake (minimize) ---------- */
  var canvas = document.getElementById("snakeCanvas");
  var ctx = canvas.getContext("2d");
  var snakeScoreEl = document.getElementById("snakeScore");
  var snakeStatus = document.getElementById("snakeStatus");
  var snakeToggle = document.getElementById("snakeToggle");
  var GRID = 15, CELL = 20;
  var snake, dir, nextDir, food, score, snakeTimer = null, snakeAlive = true;

  function placeFood() {
    while (true) {
      var p = { x: Math.floor(Math.random() * GRID), y: Math.floor(Math.random() * GRID) };
      if (!snake.some(function (s) { return s.x === p.x && s.y === p.y; })) { food = p; return; }
    }
  }
  function resetSnake() {
    snake = [{ x: 7, y: 7 }, { x: 6, y: 7 }, { x: 5, y: 7 }];
    dir = { x: 1, y: 0 }; nextDir = dir;
    score = 0; snakeAlive = true;
    placeFood();
    snakeScoreEl.textContent = "Score: 0";
    snakeToggle.textContent = "Start";
    snakeStatus.textContent = "The snake has been minimized. Press Start, then steer with arrow keys, WASD, a swipe, or the pad.";
  }
  function drawSnake() {
    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, 300, 300);
    ctx.fillStyle = "#1a1a1a";
    for (var gx = 0; gx < GRID; gx++) for (var gy = 0; gy < GRID; gy++) {
      ctx.fillRect(gx * CELL + 9, gy * CELL + 9, 2, 2);
    }
    ctx.fillStyle = "#ff3333";
    ctx.fillRect(food.x * CELL + 3, food.y * CELL + 3, CELL - 6, CELL - 6);
    snake.forEach(function (seg, i) {
      ctx.fillStyle = i === 0 ? "#66ff66" : "#00cc44";
      ctx.fillRect(seg.x * CELL + 1, seg.y * CELL + 1, CELL - 2, CELL - 2);
    });
  }
  function stepSnake() {
    dir = nextDir;
    var head = { x: snake[0].x + dir.x, y: snake[0].y + dir.y };
    var hitWall = head.x < 0 || head.y < 0 || head.x >= GRID || head.y >= GRID;
    var hitSelf = snake.some(function (s) { return s.x === head.x && s.y === head.y; });
    if (hitWall || hitSelf) {
      snakeAlive = false;
      stopSnake();
      snakeToggle.textContent = "Play again";
      snakeStatus.textContent = "Game over — score " + score + ". The snake has been minimized.";
      return;
    }
    snake.unshift(head);
    if (head.x === food.x && head.y === food.y) {
      score++;
      snakeScoreEl.textContent = "Score: " + score;
      placeFood();
    } else {
      snake.pop();
    }
    drawSnake();
    snakeTimer = setTimeout(stepSnake, Math.max(80, 150 - score * 4));
  }
  function startSnake() {
    if (!snakeAlive) resetSnake();
    if (snakeTimer) return;
    snakeToggle.textContent = "Pause";
    snakeStatus.textContent = "Go! Eat the red squares, avoid yourself.";
    snakeTimer = setTimeout(stepSnake, Math.max(80, 150 - score * 4));
  }
  function stopSnake() {
    if (snakeTimer) { clearTimeout(snakeTimer); snakeTimer = null; }
    if (snakeAlive && snakeToggle.textContent === "Pause") snakeToggle.textContent = "Resume";
  }
  function setDir(x, y) {
    if (dir.x === -x && dir.y === -y) return;
    nextDir = { x: x, y: y };
  }
  function snakeKey(event) {
    var k = event.key.toLowerCase();
    var map = {
      arrowup: [0, -1], w: [0, -1], arrowdown: [0, 1], s: [0, 1],
      arrowleft: [-1, 0], a: [-1, 0], arrowright: [1, 0], d: [1, 0]
    };
    if (map[k]) { setDir(map[k][0], map[k][1]); event.preventDefault(); }
  }
  snakeToggle.addEventListener("click", function () {
    if (snakeTimer) { stopSnake(); snakeStatus.textContent = "Paused. The snake waits patiently."; }
    else startSnake();
  });
  Array.prototype.forEach.call(document.querySelectorAll(".dpad button"), function (btn) {
    btn.addEventListener("click", function () {
      var d = btn.getAttribute("data-dir");
      if (d === "up") setDir(0, -1);
      if (d === "down") setDir(0, 1);
      if (d === "left") setDir(-1, 0);
      if (d === "right") setDir(1, 0);
      if (!snakeTimer) startSnake();
    });
  });
  var touchStart = null;
  canvas.addEventListener("touchstart", function (event) {
    var t = event.changedTouches[0];
    touchStart = { x: t.clientX, y: t.clientY };
  }, { passive: true });
  canvas.addEventListener("touchend", function (event) {
    if (!touchStart) return;
    var t = event.changedTouches[0];
    var dx = t.clientX - touchStart.x, dy = t.clientY - touchStart.y;
    touchStart = null;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return;
    if (Math.abs(dx) > Math.abs(dy)) setDir(dx > 0 ? 1 : -1, 0);
    else setDir(0, dy > 0 ? 1 : -1);
    if (!snakeTimer) startSnake();
  }, { passive: true });
  resetSnake();

  /* ---------- Tic-tac-toe (close): perfect play, win to close ---------- */
  var tttGrid = document.getElementById("tttGrid");
  var tttStatus = document.getElementById("tttStatus");
  var tttCells = [];
  var tttBoard = [null, null, null, null, null, null, null, null, null];
  var tttOver = false, tttTimer = null;
  var TTT_LINES = [
    [0, 1, 2], [3, 4, 5], [6, 7, 8],
    [0, 3, 6], [1, 4, 7], [2, 5, 8],
    [0, 4, 8], [2, 4, 6]
  ];

  function tttWinner(board) {
    for (var i = 0; i < TTT_LINES.length; i++) {
      var line = TTT_LINES[i];
      var mark = board[line[0]];
      if (mark && mark === board[line[1]] && mark === board[line[2]]) {
        return { mark: mark, line: line };
      }
    }
    return null;
  }
  /* Perfect minimax for O: prefers the fastest win and the slowest loss,
     so X can draw at best. */
  function tttMinimax(board, isO, depth) {
    var winner = tttWinner(board);
    if (winner) return winner.mark === "O" ? 10 - depth : depth - 10;
    var best = isO ? -Infinity : Infinity, moved = false;
    for (var i = 0; i < 9; i++) {
      if (board[i]) continue;
      moved = true;
      board[i] = isO ? "O" : "X";
      var score = tttMinimax(board, !isO, depth + 1);
      board[i] = null;
      best = isO ? Math.max(best, score) : Math.min(best, score);
    }
    return moved ? best : 0;
  }
  function tttBestMove() {
    var best = -Infinity, move = -1;
    for (var i = 0; i < 9; i++) {
      if (tttBoard[i]) continue;
      tttBoard[i] = "O";
      var score = tttMinimax(tttBoard, false, 0);
      tttBoard[i] = null;
      if (score > best) { best = score; move = i; }
    }
    return move;
  }
  function paintTtt() {
    tttCells.forEach(function (cell, i) {
      var mark = tttBoard[i];
      cell.textContent = mark || "";
      cell.className = "ttt-cell" + (mark ? " " + mark.toLowerCase() : "");
      cell.setAttribute("aria-disabled", String(!!mark || tttOver));
      cell.setAttribute("aria-label",
        "Row " + (Math.floor(i / 3) + 1) + ", column " + (i % 3 + 1) + ", " + (mark || "empty"));
    });
  }
  function finishTtt() {
    var winner = tttWinner(tttBoard);
    var full = tttBoard.every(function (mark) { return mark; });
    if (!winner && !full) return false;
    tttOver = true;
    paintTtt();
    if (winner) {
      winner.line.forEach(function (i) { tttCells[i].classList.add("win"); });
    }
    if (winner && winner.mark === "X") {
      tttStatus.textContent = "You win.";
      closeBtn.disabled = false;
      closeBtn.focus();
    } else {
      tttStatus.textContent = winner ? "You lose." : "Draw.";
    }
    return true;
  }
  function cancelTttMove() {
    if (tttTimer) { clearTimeout(tttTimer); tttTimer = null; }
  }
  function newTttGame() {
    cancelTttMove();
    tttBoard = [null, null, null, null, null, null, null, null, null];
    tttOver = false;
    closeBtn.disabled = false;
    tttStatus.textContent = "Win to close.";
    paintTtt();
  }
  function tttClick(idx) {
    if (tttOver || tttTimer || tttBoard[idx]) return;
    tttBoard[idx] = "X";
    paintTtt();
    if (finishTtt()) return;
    tttTimer = setTimeout(function () {
      tttTimer = null;
      var move = tttBestMove();
      if (move >= 0) tttBoard[move] = "O";
      paintTtt();
      finishTtt();
    }, 300);
  }
  for (var t = 0; t < 9; t++) {
    (function (idx) {
      var btn = document.createElement("button");
      btn.type = "button";
      btn.addEventListener("click", function () { tttClick(idx); });
      tttGrid.appendChild(btn);
      tttCells.push(btn);
    })(t);
  }
  document.getElementById("tttReset").addEventListener("click", newTttGame);
  paintTtt();
})();
