/* Window-control easter eggs: Snake (minimize), Minesweeper (maximize), fake BSOD (close). */
(function () {
  var overlay = document.getElementById("eggOverlay");
  var titleEl = document.getElementById("eggTitle");
  var closeBtn = document.getElementById("eggClose");
  var panels = {
    mines: document.getElementById("panel-mines"),
    snake: document.getElementById("panel-snake"),
    bsod: document.getElementById("panel-bsod")
  };
  var titles = { mines: "minesweeper.exe", snake: "snake.exe", bsod: "FATAL_ERROR.EXE" };
  var current = null;
  var lastOpener = null;

  function openEgg(name, opener) {
    current = name;
    lastOpener = opener;
    titleEl.textContent = titles[name];
    Object.keys(panels).forEach(function (key) { panels[key].hidden = key !== name; });
    overlay.hidden = false;
    document.body.style.overflow = "hidden";
    if (name === "snake") drawSnake();
    if (name === "bsod") resetRunaway();
    closeBtn.focus();
  }
  function closeEgg() {
    overlay.hidden = true;
    document.body.style.overflow = "";
    stopSnake();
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
        function (el) { return el.offsetParent !== null; }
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

  /* ---------- Fake BSOD + runaway button (close) ---------- */
  var arena = document.getElementById("bsodArena");
  var runaway = document.getElementById("runaway");
  var bsodStatus = document.getElementById("bsodStatus");
  var dodges = 0, tired = false;
  var taunts = [
    "Dodges: 1 — so close.",
    "Dodges: 2 — it has been practicing.",
    "Dodges: 3 — this is its whole job.",
    "Dodges: 4 — getting winded, maybe.",
    "Dodges: 5 — one more should do it."
  ];
  function resetRunaway() {
    dodges = 0; tired = false;
    runaway.textContent = "Close for real";
    runaway.style.left = "50%";
    runaway.style.top = "50%";
    runaway.style.transform = "translate(-50%,-50%)";
    bsodStatus.textContent = "Dodges: 0";
  }
  function dodge(fromX, fromY) {
    if (tired) return;
    dodges++;
    if (dodges >= 6) {
      tired = true;
      runaway.textContent = "Fine. Close it.";
      bsodStatus.textContent = "Dodges: 6 — okay, okay, you win. Click it.";
      return;
    }
    var maxX = Math.max(0, arena.clientWidth - runaway.offsetWidth - 4);
    var maxY = Math.max(0, arena.clientHeight - runaway.offsetHeight - 4);
    var arenaRect = arena.getBoundingClientRect();
    var x = 0, y = 0;
    for (var attempt = 0; attempt < 10; attempt++) {
      x = Math.round(Math.random() * maxX);
      y = Math.round(Math.random() * maxY);
      if (fromX === undefined) break;
      var cx = arenaRect.left + x + runaway.offsetWidth / 2;
      var cy = arenaRect.top + y + runaway.offsetHeight / 2;
      if (Math.hypot(fromX - cx, fromY - cy) > 110) break;
    }
    runaway.style.transform = "none";
    runaway.style.left = x + "px";
    runaway.style.top = y + "px";
    bsodStatus.textContent = taunts[dodges - 1];
  }
  arena.addEventListener("pointermove", function (event) {
    if (tired || event.pointerType === "touch") return;
    var rect = runaway.getBoundingClientRect();
    var cx = rect.left + rect.width / 2, cy = rect.top + rect.height / 2;
    if (Math.hypot(event.clientX - cx, event.clientY - cy) < 72) {
      dodge(event.clientX, event.clientY);
    }
  });
  runaway.addEventListener("pointerdown", function (event) {
    if (!tired) { dodge(event.clientX, event.clientY); event.preventDefault(); }
  });
  runaway.addEventListener("click", function (event) {
    if (tired) { closeEgg(); return; }
    /* Keyboard Enter/Space (detail 0) counts as a chase attempt. Pointer
       clicks already dodged on pointerdown, and the button has moved away,
       so this normally only fires for keyboard or synthetic clicks. */
    if (event.detail === 0) dodge();
  });
  document.getElementById("bsodReturn").addEventListener("click", closeEgg);
})();
