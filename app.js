(() => {
  const DATA = window.ASCII_DATA;
  if (!DATA || !DATA.frames || !DATA.frames.length) {
    console.error("ASCII_DATA missing. Make sure frames.js is loaded.");
    return;
  }

  const { cols, rows, fps, duration, charset, frames } = DATA;
  const totalFrames = frames.length;
  const CELL_W = 8;
  const CELL_H = 12;
  const BASE_W = cols * CELL_W;
  const BASE_H = rows * CELL_H;
  const REVEAL_FRAMES = Math.round(2.2 * fps);
  const ZOOM_START = Math.round((duration - 2.2) * fps);
  const ZOOM_CX = 0.56;
  const ZOOM_CY = 0.37;
  const BG = "#090a0c";
  const FG = "#f2eee0";

  const canvas = document.getElementById("asciiCanvas");
  const ctx = canvas.getContext("2d");
  canvas.width = BASE_W;
  canvas.height = BASE_H;

  // Offscreen canvas for crisp full-frame ASCII rendering & zoom
  const offCanvas = document.createElement("canvas");
  offCanvas.width = BASE_W;
  offCanvas.height = BASE_H;
  const offCtx = offCanvas.getContext("2d");

  const startOverlay = document.getElementById("startOverlay");
  const startBtn = document.getElementById("startBtn");
  const editBtn = document.getElementById("editBtn");
  const editVideo = document.getElementById("editVideo");
  const homeBtn = document.getElementById("homeBtn");
  const toggleBtn = document.getElementById("toggleBtn");
  const replayBtn = document.getElementById("replayBtn");
  const traceToggleBtn = document.getElementById("traceToggleBtn");
  const consolePanel = document.getElementById("consolePanel");
  const consoleBody = document.getElementById("consoleBody");
  const progressBar = document.getElementById("progressBar");
  const timeLabel = document.getElementById("timeLabel");

  // Map each character to its brightness [0..1]
  const charLum = new Map();
  const maxIdx = Math.max(1, charset.length - 1);
  for (let i = 0; i < charset.length; i++) {
    charLum.set(charset[i], i / maxIdx);
  }

  // Deterministic PRNG for scatter reveal
  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  const rand = mulberry32(42);
  const count = cols * rows;
  const maxSpread = Math.max(BASE_W, BASE_H) * 0.55;
  const dx = new Float32Array(count);
  const dy = new Float32Array(count);
  const thresh = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    dx[i] = (rand() * 2 - 1) * maxSpread;
    dy[i] = (rand() * 2 - 1) * maxSpread;
    thresh[i] = rand();
  }

  const traceLines = [];
  let liveTraceLine = "";

  function pushTrace(lineNo, msg) {
    traceLines.push(`[app.js:${String(lineNo).padStart(3, " ")}] ${msg}`);
    if (traceLines.length > 6) {
      traceLines.shift();
    }
    renderConsole();
  }

  function setLiveTrace(lineNo, msg) {
    liveTraceLine = `[app.js:${String(lineNo).padStart(3, " ")}] ${msg}`;
    renderConsole();
  }

  function renderConsole() {
    const out = liveTraceLine ? [...traceLines, liveTraceLine] : traceLines;
    consoleBody.textContent = out.join("\n");
    consoleBody.scrollTop = consoleBody.scrollHeight;
  }

  function easeOutCubic(t) {
    t = Math.max(0, Math.min(1, t));
    return 1 - Math.pow(1 - t, 3);
  }

  function easeInOutCubic(t) {
    t = Math.max(0, Math.min(1, t));
    return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  }

  function configureFont(targetCtx) {
    targetCtx.font = `bold ${CELL_H}px Consolas, "Cascadia Mono", "Courier New", monospace`;
    targetCtx.textAlign = "center";
    targetCtx.textBaseline = "middle";
  }

  function drawFullFrame(targetCtx, frameStr) {
    targetCtx.fillStyle = BG;
    targetCtx.fillRect(0, 0, BASE_W, BASE_H);
    configureFont(targetCtx);
    targetCtx.fillStyle = FG;

    for (let r = 0; r < rows; r++) {
      const y = r * CELL_H + CELL_H * 0.52;
      const rowOffset = r * cols;
      for (let c = 0; c < cols; c++) {
        const ch = frameStr[rowOffset + c];
        if (ch === " ") continue;
        const lum = charLum.get(ch) ?? 0.5;
        targetCtx.globalAlpha = 0.28 + 0.72 * lum;
        targetCtx.fillText(ch, c * CELL_W + CELL_W * 0.5, y);
      }
    }
    targetCtx.globalAlpha = 1;
  }

  function drawScatterFrame(frameStr, progress) {
    ctx.fillStyle = BG;
    ctx.fillRect(0, 0, BASE_W, BASE_H);
    configureFont(ctx);
    ctx.fillStyle = FG;

    const eased = easeOutCubic(progress);
    for (let r = 0; r < rows; r++) {
      const rowOffset = r * cols;
      const baseY = r * CELL_H + CELL_H * 0.52;
      for (let c = 0; c < cols; c++) {
        const i = rowOffset + c;
        const ch = frameStr[i];
        if (ch === " ") continue;
        if (progress < thresh[i] * 0.45) continue;

        const localP = Math.max(0, Math.min(1, (progress - thresh[i] * 0.35) / 0.65));
        const inv = 1 - Math.pow(1 - localP, 3);
        const rem = 1 - inv;
        const ang = rem * 1.4;
        const ox = (dx[i] * Math.cos(ang) - dy[i] * Math.sin(ang)) * rem;
        const oy = (dx[i] * Math.sin(ang) + dy[i] * Math.cos(ang)) * rem;

        const lum = charLum.get(ch) ?? 0.5;
        ctx.globalAlpha = (0.32 + 0.68 * lum) * (0.45 + 0.55 * inv);
        ctx.fillText(ch, c * CELL_W + CELL_W * 0.5 + ox, baseY + oy);
      }
    }
    ctx.globalAlpha = 1;

    if (eased > 0.72) {
      const blend = (eased - 0.72) / 0.28;
      drawFullFrame(offCtx, frameStr);
      ctx.globalAlpha = blend;
      ctx.drawImage(offCanvas, 0, 0);
      ctx.globalAlpha = 1;
    }
  }

  function drawIdleBackdrop() {
    ctx.fillStyle = BG;
    ctx.fillRect(0, 0, BASE_W, BASE_H);
    configureFont(ctx);
    ctx.fillStyle = FG;
    const sample = frames[0];
    for (let i = 0; i < count; i += 7) {
      const ch = sample[i];
      if (ch === " ") continue;
      const c = i % cols;
      const r = Math.floor(i / cols);
      ctx.globalAlpha = 0.12 + (rand() * 0.18);
      ctx.fillText(ch, c * CELL_W + CELL_W * 0.5, r * CELL_H + CELL_H * 0.52);
    }
    ctx.globalAlpha = 1;
  }

  let running = false;
  let paused = false;
  let frameIdx = 0;
  let lastPhase = null;
  let lastTick = 0;
  let rafId = null;
  const frameMs = 1000 / fps;

  function renderCurrentFrame() {
    const frameStr = frames[frameIdx];

    if (frameIdx < REVEAL_FRAMES) {
      if (lastPhase !== "scatter") {
        lastPhase = "scatter";
        pushTrace(125, "phase = 'SCATTER_REVEAL' -> drawScatterFrame(...)");
      }
      const p = frameIdx / Math.max(1, REVEAL_FRAMES - 1);
      drawScatterFrame(frameStr, p);
      setLiveTrace(142, `drawScatterFrame(frame=${frameIdx + 1}/${totalFrames}, progress=${(p * 100).toFixed(1)}%)`);
    } else if (frameIdx >= ZOOM_START) {
      if (lastPhase !== "zoom") {
        lastPhase = "zoom";
        pushTrace(209, "phase = 'CLOSEUP_ZOOM' -> ctx.drawImage(offCanvas, crop)");
      }
      drawFullFrame(offCtx, frameStr);
      const zp = easeInOutCubic((frameIdx - ZOOM_START) / Math.max(1, totalFrames - 1 - ZOOM_START));
      const zoom = 1 + 0.95 * zp;
      const cw = BASE_W / zoom;
      const ch = BASE_H / zoom;
      const cx = BASE_W * ZOOM_CX;
      const cy = BASE_H * ZOOM_CY;
      const sx = Math.max(0, Math.min(BASE_W - cw, cx - cw / 2));
      const sy = Math.max(0, Math.min(BASE_H - ch, cy - ch / 2));
      ctx.fillStyle = BG;
      ctx.fillRect(0, 0, BASE_W, BASE_H);
      ctx.drawImage(offCanvas, sx, sy, cw, ch, 0, 0, BASE_W, BASE_H);
      setLiveTrace(221, `zoomFrame(frame=${frameIdx + 1}/${totalFrames}, zoom=${zoom.toFixed(2)}x)`);
    } else {
      if (lastPhase !== "play") {
        lastPhase = "play";
        pushTrace(107, "phase = 'ASCII_PLAYBACK' -> drawFullFrame(ctx, frame)");
      }
      drawFullFrame(ctx, frameStr);
      setLiveTrace(118, `drawFullFrame(frame=${frameIdx + 1}/${totalFrames}, t=${(frameIdx / fps).toFixed(1)}s)`);
    }

    const pct = ((frameIdx + 1) / totalFrames) * 100;
    progressBar.style.width = `${pct.toFixed(2)}%`;
    timeLabel.textContent = `${(frameIdx / fps).toFixed(1)}s / ${duration.toFixed(1)}s`;
  }

  function loop(now) {
    if (!running || paused) return;
    if (now - lastTick >= frameMs) {
      lastTick = now - ((now - lastTick) % frameMs);
      renderCurrentFrame();
      if (frameIdx < totalFrames - 1) {
        frameIdx += 1;
      } else {
        running = false;
        toggleBtn.disabled = true;
        pushTrace(245, "Playback finished! Click Replay or press R.");
        setLiveTrace(246, "idle (awaiting user action)");
        return;
      }
    }
    rafId = requestAnimationFrame(loop);
  }

  function stopEditVideo() {
    if (!editVideo) return;
    editVideo.pause();
    editVideo.currentTime = 0;
    editVideo.classList.add("hidden");
  }

  function startPlayback() {
    if (rafId) cancelAnimationFrame(rafId);
    stopEditVideo();
    frameIdx = 0;
    lastPhase = null;
    paused = false;
    running = true;
    startOverlay.classList.add("hidden");
    toggleBtn.disabled = false;
    replayBtn.disabled = false;
    toggleBtn.textContent = "Pause";
    traceLines.length = 0;
    pushTrace(10, `Loaded window.ASCII_DATA (${cols}x${rows}, ${totalFrames} frames @ ${fps} fps)`);
    pushTrace(46, "mulberry32(42) -> scatter offsets initialized");
    lastTick = performance.now();
    renderCurrentFrame();
    rafId = requestAnimationFrame(loop);
  }

  function playEditVideo() {
    if (rafId) cancelAnimationFrame(rafId);
    running = false;
    paused = false;
    startOverlay.classList.add("hidden");
    toggleBtn.disabled = true;
    replayBtn.disabled = true;
    toggleBtn.textContent = "Pause";
    if (editVideo) {
      editVideo.classList.remove("hidden");
      editVideo.currentTime = 0;
      editVideo.play().catch(() => {});
    }
    pushTrace(295, "playEditVideo('udi_udi_edit.mp4') -> playing");
    setLiveTrace(296, "video mode active (use player controls or click Menu)");
  }

  function showMenu() {
    if (rafId) cancelAnimationFrame(rafId);
    running = false;
    paused = false;
    stopEditVideo();
    startOverlay.classList.remove("hidden");
    toggleBtn.disabled = true;
    replayBtn.disabled = true;
    toggleBtn.textContent = "Pause";
    drawIdleBackdrop();
    setLiveTrace(312, "Ready. Click START or EDIT.");
  }

  function togglePause() {
    if (!running) return;
    paused = !paused;
    toggleBtn.textContent = paused ? "Resume" : "Pause";
    pushTrace(265, `paused = ${paused}`);
    if (!paused) {
      lastTick = performance.now();
      rafId = requestAnimationFrame(loop);
    }
  }

  startBtn.addEventListener("click", startPlayback);
  if (editBtn) editBtn.addEventListener("click", playEditVideo);
  if (homeBtn) homeBtn.addEventListener("click", showMenu);
  replayBtn.addEventListener("click", startPlayback);
  toggleBtn.addEventListener("click", togglePause);

  traceToggleBtn.addEventListener("click", () => {
    const hidden = consolePanel.classList.toggle("hidden");
    traceToggleBtn.textContent = hidden ? "Show Trace" : "Hide Trace";
    traceToggleBtn.setAttribute("aria-expanded", String(!hidden));
  });

  window.addEventListener("keydown", (e) => {
    if (e.code === "Space" && running) {
      e.preventDefault();
      togglePause();
    } else if (e.key === "r" || e.key === "R") {
      if (!startOverlay.classList.contains("hidden")) return;
      startPlayback();
    }
  });

  drawIdleBackdrop();
  pushTrace(290, `Ready (${cols}x${rows} ASCII grid). Click START to run.`);
})();
