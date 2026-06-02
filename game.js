(() => {
  "use strict";

  // ---- Constants ----
  const COLS = 10;
  const ROWS = 20;
  const CELL = 30; // px, board canvas is 300x600

  const COLORS = {
    I: "#43e0ff",
    O: "#ffd23f",
    T: "#b06cff",
    S: "#5cff7a",
    Z: "#ff5c7a",
    J: "#4a6bff",
    L: "#ff9b3f",
    ghost: "rgba(255,255,255,0.12)",
    grid: "#191b30",
  };

  // Tetromino definitions as rotation states (4x4 relative coords per state).
  // Using SRS spawn orientations. Each shape lists [x, y] of filled cells per rotation 0-3.
  const SHAPES = {
    I: [
      [[0, 1], [1, 1], [2, 1], [3, 1]],
      [[2, 0], [2, 1], [2, 2], [2, 3]],
      [[0, 2], [1, 2], [2, 2], [3, 2]],
      [[1, 0], [1, 1], [1, 2], [1, 3]],
    ],
    J: [
      [[0, 0], [0, 1], [1, 1], [2, 1]],
      [[1, 0], [2, 0], [1, 1], [1, 2]],
      [[0, 1], [1, 1], [2, 1], [2, 2]],
      [[1, 0], [1, 1], [0, 2], [1, 2]],
    ],
    L: [
      [[2, 0], [0, 1], [1, 1], [2, 1]],
      [[1, 0], [1, 1], [1, 2], [2, 2]],
      [[0, 1], [1, 1], [2, 1], [0, 2]],
      [[0, 0], [1, 0], [1, 1], [1, 2]],
    ],
    O: [
      [[1, 0], [2, 0], [1, 1], [2, 1]],
      [[1, 0], [2, 0], [1, 1], [2, 1]],
      [[1, 0], [2, 0], [1, 1], [2, 1]],
      [[1, 0], [2, 0], [1, 1], [2, 1]],
    ],
    S: [
      [[1, 0], [2, 0], [0, 1], [1, 1]],
      [[1, 0], [1, 1], [2, 1], [2, 2]],
      [[1, 1], [2, 1], [0, 2], [1, 2]],
      [[0, 0], [0, 1], [1, 1], [1, 2]],
    ],
    T: [
      [[1, 0], [0, 1], [1, 1], [2, 1]],
      [[1, 0], [1, 1], [2, 1], [1, 2]],
      [[0, 1], [1, 1], [2, 1], [1, 2]],
      [[1, 0], [0, 1], [1, 1], [1, 2]],
    ],
    Z: [
      [[0, 0], [1, 0], [1, 1], [2, 1]],
      [[2, 0], [1, 1], [2, 1], [1, 2]],
      [[0, 1], [1, 1], [1, 2], [2, 2]],
      [[1, 0], [0, 1], [1, 1], [0, 2]],
    ],
  };

  // SRS wall-kick offsets. JLSTZ share one table, I has its own, O never kicks.
  const KICKS_JLSTZ = {
    "0>1": [[0, 0], [-1, 0], [-1, 1], [0, -2], [-1, -2]],
    "1>0": [[0, 0], [1, 0], [1, -1], [0, 2], [1, 2]],
    "1>2": [[0, 0], [1, 0], [1, -1], [0, 2], [1, 2]],
    "2>1": [[0, 0], [-1, 0], [-1, 1], [0, -2], [-1, -2]],
    "2>3": [[0, 0], [1, 0], [1, 1], [0, -2], [1, -2]],
    "3>2": [[0, 0], [-1, 0], [-1, -1], [0, 2], [-1, 2]],
    "3>0": [[0, 0], [-1, 0], [-1, -1], [0, 2], [-1, 2]],
    "0>3": [[0, 0], [1, 0], [1, 1], [0, -2], [1, -2]],
  };

  const KICKS_I = {
    "0>1": [[0, 0], [-2, 0], [1, 0], [-2, -1], [1, 2]],
    "1>0": [[0, 0], [2, 0], [-1, 0], [2, 1], [-1, -2]],
    "1>2": [[0, 0], [-1, 0], [2, 0], [-1, 2], [2, -1]],
    "2>1": [[0, 0], [1, 0], [-2, 0], [1, -2], [-2, 1]],
    "2>3": [[0, 0], [2, 0], [-1, 0], [2, 1], [-1, -2]],
    "3>2": [[0, 0], [-2, 0], [1, 0], [-2, -1], [1, 2]],
    "3>0": [[0, 0], [1, 0], [-2, 0], [1, -2], [-2, 1]],
    "0>3": [[0, 0], [-1, 0], [2, 0], [-1, 2], [2, -1]],
  };

  // Gravity in ms per row by level (classic-ish curve).
  const GRAVITY = [
    0, 1000, 793, 618, 473, 355, 262, 190, 135, 94, 64, 43, 28, 18, 11, 7,
  ];

  // ---- Canvas setup ----
  const boardCanvas = document.getElementById("board");
  const bctx = boardCanvas.getContext("2d");
  const nextCanvas = document.getElementById("next");
  const nctx = nextCanvas.getContext("2d");
  const holdCanvas = document.getElementById("hold");
  const hctx = holdCanvas.getContext("2d");

  const scoreEl = document.getElementById("score");
  const linesEl = document.getElementById("lines");
  const levelEl = document.getElementById("level");
  const overlay = document.getElementById("overlay");
  const overlayTitle = document.getElementById("overlay-title");
  const overlayText = document.getElementById("overlay-text");
  const startLevelInput = document.getElementById("start-level");
  const startLevelValue = document.getElementById("start-level-value");

  // ---- Game state ----
  let grid, current, nextQueue, bag, holdPiece, canHold;
  let score, lines, level, startLevel;
  let dropTimer, lastTime, running, paused, gameOver;

  function emptyGrid() {
    return Array.from({ length: ROWS }, () => Array(COLS).fill(null));
  }

  function refillBag() {
    const pieces = ["I", "J", "L", "O", "S", "T", "Z"];
    for (let i = pieces.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [pieces[i], pieces[j]] = [pieces[j], pieces[i]];
    }
    bag.push(...pieces);
  }

  function nextType() {
    if (bag.length === 0) refillBag();
    return bag.shift();
  }

  function spawn(type) {
    const t = type || nextType();
    return { type: t, rot: 0, x: 3, y: t === "I" ? -1 : -1 };
  }

  function cellsOf(piece, rot = piece.rot, x = piece.x, y = piece.y) {
    return SHAPES[piece.type][((rot % 4) + 4) % 4].map(([cx, cy]) => [
      x + cx,
      y + cy,
    ]);
  }

  function collides(piece, rot = piece.rot, x = piece.x, y = piece.y) {
    return cellsOf(piece, rot, x, y).some(([cx, cy]) => {
      if (cx < 0 || cx >= COLS || cy >= ROWS) return true;
      if (cy >= 0 && grid[cy][cx]) return true;
      return false;
    });
  }

  function lockPiece() {
    cellsOf(current).forEach(([cx, cy]) => {
      if (cy >= 0 && cy < ROWS && cx >= 0 && cx < COLS) {
        grid[cy][cx] = current.type;
      }
    });
    clearLines();
    current = spawn(nextQueue.shift());
    nextQueue.push(nextType());
    canHold = true;
    if (collides(current)) {
      endGame();
    }
  }

  function clearLines() {
    let cleared = 0;
    for (let y = ROWS - 1; y >= 0; y--) {
      if (grid[y].every((c) => c)) {
        grid.splice(y, 1);
        grid.unshift(Array(COLS).fill(null));
        cleared++;
        y++; // recheck shifted row
      }
    }
    if (cleared > 0) {
      const points = [0, 100, 300, 500, 800][cleared] * level;
      score += points;
      lines += cleared;
      const newLevel = Math.floor(lines / 10) + startLevel;
      if (newLevel !== level) level = Math.min(newLevel, GRAVITY.length - 1);
      updateStats();
    }
  }

  function move(dx, dy) {
    if (!collides(current, current.rot, current.x + dx, current.y + dy)) {
      current.x += dx;
      current.y += dy;
      return true;
    }
    return false;
  }

  function rotate(dir) {
    if (current.type === "O") return;
    const from = current.rot;
    const to = ((from + dir) % 4 + 4) % 4;
    const table = current.type === "I" ? KICKS_I : KICKS_JLSTZ;
    const key = `${from}>${to}`;
    const kicks = table[key] || [[0, 0]];
    for (const [kx, ky] of kicks) {
      // SRS y is up-positive; our grid y is down-positive, so invert ky.
      const nx = current.x + kx;
      const ny = current.y - ky;
      if (!collides(current, to, nx, ny)) {
        current.rot = to;
        current.x = nx;
        current.y = ny;
        return;
      }
    }
  }

  function hardDrop() {
    let dist = 0;
    while (move(0, 1)) dist++;
    score += dist * 2;
    updateStats();
    lockPiece();
    resetDropTimer();
  }

  function softDrop() {
    if (move(0, 1)) {
      score += 1;
      updateStats();
    }
  }

  function hold() {
    if (!canHold) return;
    const cur = current.type;
    if (holdPiece) {
      current = spawn(holdPiece);
      holdPiece = cur;
    } else {
      holdPiece = cur;
      current = spawn(nextQueue.shift());
      nextQueue.push(nextType());
    }
    canHold = false;
    drawHold();
  }

  function ghostY() {
    let y = current.y;
    while (!collides(current, current.rot, current.x, y + 1)) y++;
    return y;
  }

  // ---- Rendering ----
  function drawCell(ctx, x, y, color, size = CELL) {
    ctx.fillStyle = color;
    ctx.fillRect(x * size, y * size, size, size);
    ctx.fillStyle = "rgba(255,255,255,0.12)";
    ctx.fillRect(x * size, y * size, size, size * 0.18);
    ctx.strokeStyle = "rgba(0,0,0,0.35)";
    ctx.lineWidth = 1;
    ctx.strokeRect(x * size + 0.5, y * size + 0.5, size - 1, size - 1);
  }

  function drawBoard() {
    bctx.clearRect(0, 0, boardCanvas.width, boardCanvas.height);

    // grid lines
    bctx.strokeStyle = COLORS.grid;
    bctx.lineWidth = 1;
    for (let x = 1; x < COLS; x++) {
      bctx.beginPath();
      bctx.moveTo(x * CELL + 0.5, 0);
      bctx.lineTo(x * CELL + 0.5, ROWS * CELL);
      bctx.stroke();
    }
    for (let y = 1; y < ROWS; y++) {
      bctx.beginPath();
      bctx.moveTo(0, y * CELL + 0.5);
      bctx.lineTo(COLS * CELL, y * CELL + 0.5);
      bctx.stroke();
    }

    // settled blocks
    for (let y = 0; y < ROWS; y++) {
      for (let x = 0; x < COLS; x++) {
        if (grid[y][x]) drawCell(bctx, x, y, COLORS[grid[y][x]]);
      }
    }

    if (!current) return;

    // ghost
    const gy = ghostY();
    cellsOf(current, current.rot, current.x, gy).forEach(([cx, cy]) => {
      if (cy >= 0) drawCell(bctx, cx, cy, COLORS.ghost);
    });

    // active piece
    cellsOf(current).forEach(([cx, cy]) => {
      if (cy >= 0) drawCell(bctx, cx, cy, COLORS[current.type]);
    });
  }

  function drawMini(ctx, canvas, type, slot = 0) {
    const size = 26;
    const shape = SHAPES[type][0];
    const xs = shape.map((c) => c[0]);
    const ys = shape.map((c) => c[1]);
    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    const minY = Math.min(...ys);
    const maxY = Math.max(...ys);
    const w = (maxX - minX + 1) * size;
    const h = (maxY - minY + 1) * size;
    const offX = (canvas.width - w) / 2 - minX * size;
    const offY = slot * 80 + (80 - h) / 2 - minY * size;
    shape.forEach(([cx, cy]) => {
      ctx.fillStyle = COLORS[type];
      const px = offX + cx * size;
      const py = offY + cy * size;
      ctx.fillRect(px, py, size, size);
      ctx.fillStyle = "rgba(255,255,255,0.12)";
      ctx.fillRect(px, py, size, size * 0.18);
      ctx.strokeStyle = "rgba(0,0,0,0.35)";
      ctx.strokeRect(px + 0.5, py + 0.5, size - 1, size - 1);
    });
  }

  function drawNext() {
    nctx.clearRect(0, 0, nextCanvas.width, nextCanvas.height);
    nextQueue.slice(0, 4).forEach((type, i) => drawMini(nctx, nextCanvas, type, i));
  }

  function drawHold() {
    hctx.clearRect(0, 0, holdCanvas.width, holdCanvas.height);
    if (holdPiece) {
      const saved = hctx.globalAlpha;
      hctx.globalAlpha = canHold ? 1 : 0.4;
      drawMini(hctx, holdCanvas, holdPiece, 0);
      hctx.globalAlpha = saved;
    }
  }

  function updateStats() {
    scoreEl.textContent = score;
    linesEl.textContent = lines;
    levelEl.textContent = level;
  }

  // ---- Loop ----
  function resetDropTimer() {
    dropTimer = 0;
  }

  function gravityInterval() {
    return GRAVITY[level] || GRAVITY[GRAVITY.length - 1];
  }

  function tick(time) {
    if (!running) return;
    const dt = time - lastTime;
    lastTime = time;

    if (!paused && !gameOver) {
      dropTimer += dt;
      if (dropTimer >= gravityInterval()) {
        dropTimer = 0;
        if (!move(0, 1)) {
          lockPiece();
        }
      }
      drawBoard();
      drawNext();
    }
    requestAnimationFrame(tick);
  }

  // ---- Game control ----
  function startGame() {
    startLevel = Math.min(
      Math.max(parseInt(startLevelInput.value, 10) || 1, 1),
      GRAVITY.length - 1
    );
    grid = emptyGrid();
    bag = [];
    nextQueue = [];
    for (let i = 0; i < 5; i++) nextQueue.push(nextType());
    current = spawn(nextQueue.shift());
    nextQueue.push(nextType());
    holdPiece = null;
    canHold = true;
    score = 0;
    lines = 0;
    level = startLevel;
    dropTimer = 0;
    lastTime = performance.now();
    running = true;
    paused = false;
    gameOver = false;

    updateStats();
    drawHold();
    drawNext();
    hideOverlay();
    requestAnimationFrame(tick);
  }

  function endGame() {
    gameOver = true;
    showOverlay("GAME OVER", `Score ${score} — Press Enter to retry`);
  }

  function togglePause() {
    if (gameOver || !running) return;
    paused = !paused;
    if (paused) {
      showOverlay("PAUSED", "Press P to resume");
    } else {
      hideOverlay();
      lastTime = performance.now();
    }
  }

  function showOverlay(title, text) {
    overlayTitle.textContent = title;
    overlayText.textContent = text;
    overlay.classList.remove("hidden");
  }

  function hideOverlay() {
    overlay.classList.add("hidden");
  }

  // ---- Input ----
  document.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      if (!running || gameOver) startGame();
      return;
    }
    if (e.key === "p" || e.key === "P") {
      togglePause();
      return;
    }
    if (!running || paused || gameOver) return;

    switch (e.key) {
      case "ArrowLeft":
        move(-1, 0);
        break;
      case "ArrowRight":
        move(1, 0);
        break;
      case "ArrowDown":
        softDrop();
        break;
      case "ArrowUp":
      case "x":
      case "X":
        rotate(1);
        break;
      case "z":
      case "Z":
        rotate(-1);
        break;
      case "c":
      case "C":
        hold();
        break;
      case " ":
        e.preventDefault();
        hardDrop();
        break;
      default:
        return;
    }
    if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", " ", "x", "X", "z", "Z", "c", "C"].includes(e.key)) {
      drawBoard();
    }
  });

  // Prevent space/arrows from scrolling the page.
  window.addEventListener("keydown", (e) => {
    if ([" ", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.key)) {
      e.preventDefault();
    }
  });

  // Live-update the start-speed label as the slider moves.
  startLevelInput.addEventListener("input", () => {
    startLevelValue.textContent = startLevelInput.value;
  });

  // Initial overlay state.
  showOverlay("TETRIS", "Press Enter to start");
})();
