// CHESSFORMER_LEVEL_MAP_V1
// Android-only interactive map overlay. Original Scratch level scripts stay intact.
(() => {
  try {
    if (window.__chessformerLevelMap) return;
    const runtime = scaffolding && scaffolding.vm && scaffolding.vm.runtime;
    const stage = runtime && runtime.getTargetForStage();
    const enemy = runtime && runtime.getSpriteTargetByName("حریف");
    if (!runtime || !stage || !enemy) throw new Error("Scratch runtime targets unavailable.");

    const levelVariable = stage.lookupVariableById("jqJ!dN/q|+rzBIm2Z{LZ");
    const completedLevels = stage.lookupVariableById("U:Mhi3?Fp=i-Nt7{=O/#");
    const completedCount = stage.lookupVariableById("To2wa+)|db8,+G1UupsL");
    const maxUnlockedVariable = enemy.lookupVariableById("K,+Ys3er/lN7z{czh?r?");
    if (!levelVariable || !completedLevels || !completedCount || !maxUnlockedVariable) {
      throw new Error("Original Scratch level-selection data could not be found.");
    }

    const LEVELS = 48;
    const PER_PAGE = 6;
    const PAGE_COUNT = 8;
    const POSITIONS = [
      [14.9, 76.8], [31.6, 68.8], [43.4, 65.3],
      [56.6, 74.3], [70.0, 72.5], [85.3, 66.7]
    ];

    const style = document.createElement("style");
    style.textContent = [
      "#chessformer-level-map{position:fixed;inset:0;z-index:2147483000;display:none;overflow:hidden;color:#fff;direction:rtl;touch-action:manipulation;background:#071226 url('level-map.svg') center center/100% 100% no-repeat;font-family:system-ui,'Noto Sans Arabic',Roboto,sans-serif;-webkit-user-select:none;user-select:none}",
      "#chessformer-level-map *{box-sizing:border-box}",
      "#chessformer-level-map:before{content:'';position:absolute;inset:0;pointer-events:none;background:linear-gradient(180deg,rgba(3,8,20,.60),rgba(4,9,20,.02) 28%,rgba(3,7,17,.06) 65%,rgba(2,7,17,.60))}",
      "#chessformer-level-map .top{position:absolute;z-index:4;top:max(12px,env(safe-area-inset-top));left:18px;right:18px;height:clamp(44px,9vh,70px);display:flex;align-items:center;justify-content:space-between;pointer-events:none}",
      "#chessformer-level-map .top button,#chessformer-level-map .progress,#chessformer-level-map .heading{pointer-events:auto}",
      "#chessformer-level-map .back{width:clamp(42px,6vh,58px);height:clamp(42px,6vh,58px);border-radius:50%;border:1.5px solid rgba(255,208,104,.9);color:#ffcf61;background:linear-gradient(145deg,rgba(21,34,58,.96),rgba(4,10,23,.94));box-shadow:0 0 15px rgba(255,179,51,.24),inset 0 1px 5px rgba(255,255,255,.12);display:grid;place-items:center;font-size:clamp(22px,3.2vh,30px);cursor:pointer}",
      "#chessformer-level-map .heading{position:absolute;left:50%;transform:translateX(-50%);min-width:clamp(190px,24vw,310px);padding:9px 22px 11px;border:1.5px solid #d99a37;border-radius:12px;background:linear-gradient(180deg,rgba(9,17,34,.94),rgba(4,9,20,.88));box-shadow:0 0 18px rgba(255,175,48,.20),inset 0 0 14px rgba(255,215,130,.08);text-align:center;white-space:nowrap}",
      "#chessformer-level-map .crown{color:#ffd16b;margin-left:9px;font-size:1.2em;text-shadow:0 0 9px #f7a82b}",
      "#chessformer-level-map .heading strong{font-size:clamp(15px,2.4vh,23px);font-weight:800;letter-spacing:.2px}",
      "#chessformer-level-map .progress{display:flex;align-items:center;gap:7px;direction:ltr;padding:9px 14px;min-width:clamp(90px,11vw,138px);justify-content:center;border-radius:999px;border:1px solid rgba(255,198,85,.72);background:linear-gradient(180deg,rgba(8,15,30,.94),rgba(3,8,19,.9));box-shadow:0 4px 14px rgba(0,0,0,.3);font-weight:800;font-size:clamp(12px,1.9vh,17px)}",
      "#chessformer-level-map .progress .star{color:#ffd15a;font-size:1.3em;text-shadow:0 0 8px #f7a62e}",
      "#chessformer-level-map .progress small{color:#c6d1e1;font-weight:600}",
      "#chessformer-level-map .nodes{position:absolute;inset:0;z-index:3;pointer-events:none}",
      "#chessformer-level-map .node{position:absolute;width:clamp(43px,6.3vw,78px);aspect-ratio:1;transform:translate(-50%,-50%);border-radius:50%;display:grid;place-items:center;padding:0;border:3px solid #efb84c;color:#fff5d5;cursor:pointer;pointer-events:auto;font-size:clamp(17px,2.7vw,29px);font-weight:900;line-height:1;text-shadow:0 2px 3px #111,0 0 8px rgba(255,204,82,.35);background:radial-gradient(circle at 34% 23%,#455776 0%,#1a2b47 43%,#060d1b 80%);box-shadow:0 0 0 3px rgba(7,14,28,.76),0 0 17px rgba(246,175,46,.55),inset 0 2px 7px rgba(255,255,255,.27),inset 0 -7px 12px rgba(0,0,0,.55);transition:transform .14s ease,filter .14s ease,box-shadow .14s ease}",
      "#chessformer-level-map .node:active{transform:translate(-50%,-50%) scale(.91)}",
      "#chessformer-level-map .node.unlocked{border-color:#ffe08c;color:#fff8df;background:radial-gradient(circle at 34% 22%,#657792 0%,#263852 42%,#081325 82%)}",
      "#chessformer-level-map .node.done{border-color:#fff0a7;color:#fff4c4;box-shadow:0 0 0 3px rgba(7,14,28,.76),0 0 22px rgba(255,190,57,.8),inset 0 2px 7px rgba(255,255,255,.36),inset 0 -7px 12px rgba(0,0,0,.55)}",
      "#chessformer-level-map .node.current{border-color:#fff5bd;background:radial-gradient(circle at 35% 20%,#fff0ac 0%,#e0a13b 34%,#754012 73%,#1b1420 100%);color:#24150a;text-shadow:0 1px 1px rgba(255,255,255,.5);box-shadow:0 0 0 4px rgba(9,16,30,.8),0 0 27px 8px rgba(255,185,55,.62),inset 0 2px 7px rgba(255,255,255,.7);animation:chessformer-pulse 2.2s ease-in-out infinite}",
      "#chessformer-level-map .node.locked{color:#aab8ca;border-color:#77869b;cursor:default;opacity:.96;background:radial-gradient(circle at 35% 20%,#49556b 0%,#172339 56%,#070d19 100%);box-shadow:0 0 0 3px rgba(5,11,23,.78),0 5px 13px rgba(0,0,0,.52),inset 0 2px 7px rgba(255,255,255,.2)}",
      "#chessformer-level-map .node .lock{font-size:clamp(19px,2.8vw,30px);filter:drop-shadow(0 2px 3px #000)}",
      "#chessformer-level-map .node .done-star{position:absolute;top:-8px;right:-8px;width:22px;height:22px;border-radius:50%;display:grid;place-items:center;color:#3e2608;background:linear-gradient(#fff0a5,#e5a436);border:1px solid #fff3bd;font-size:13px;box-shadow:0 2px 8px #0008}",
      "#chessformer-level-map .bottom{position:absolute;z-index:4;left:50%;bottom:max(10px,env(safe-area-inset-bottom));transform:translateX(-50%);display:flex;align-items:center;gap:clamp(12px,2.4vw,30px);padding:7px 14px;border:1px solid rgba(230,178,86,.48);border-radius:18px;background:linear-gradient(180deg,rgba(5,12,25,.82),rgba(3,8,17,.78));box-shadow:0 5px 22px rgba(0,0,0,.35);backdrop-filter:blur(8px)}",
      "#chessformer-level-map .nav{width:clamp(36px,5.5vh,52px);height:clamp(36px,5.5vh,52px);border-radius:50%;display:grid;place-items:center;border:1.5px solid #d9a13f;color:#ffd36b;background:linear-gradient(145deg,#172b49,#050d1c);font-size:clamp(22px,3vh,28px);font-weight:800;cursor:pointer;box-shadow:0 0 12px rgba(255,181,54,.22),inset 0 1px 6px #ffffff20}",
      "#chessformer-level-map .nav:disabled{opacity:.28;cursor:default;filter:grayscale(1)}",
      "#chessformer-level-map .page-info{min-width:clamp(140px,18vw,220px);text-align:center}",
      "#chessformer-level-map .range{display:block;font-size:clamp(11px,1.7vh,15px);color:#f7d58d;font-weight:800;margin-bottom:5px}",
      "#chessformer-level-map .dots{display:flex;justify-content:center;gap:8px;direction:ltr}",
      "#chessformer-level-map .dot{width:8px;height:8px;padding:0;border:1px solid #aeb9ca;border-radius:50%;background:#536078;cursor:pointer;opacity:.86}",
      "#chessformer-level-map .dot.active{width:20px;border-radius:8px;border-color:#ffe08c;background:#ffbe48;box-shadow:0 0 9px #efae36;opacity:1}",
      "@keyframes chessformer-pulse{0%,100%{filter:brightness(1);transform:translate(-50%,-50%) scale(1)}50%{filter:brightness(1.2);transform:translate(-50%,-50%) scale(1.06)}}",
      "@media(max-height:430px){#chessformer-level-map .top{height:40px}#chessformer-level-map .heading{padding:6px 18px}#chessformer-level-map .bottom{padding:4px 10px}#chessformer-level-map .node{width:clamp(39px,6vw,63px);border-width:2px}}"
    ].join("\n");

    const root = document.createElement("div");
    root.id = "chessformer-level-map";
    root.innerHTML =
      '<div class="top">' +
        '<button class="back" type="button" aria-label="بازگشت">‹</button>' +
        '<div class="heading"><span class="crown">♛</span><strong>انتخاب مرحله</strong></div>' +
        '<div class="progress"><span class="star">★</span><b id="chessformer-completed">0</b><small>/ 48</small></div>' +
      '</div>' +
      '<div class="nodes" id="chessformer-nodes"></div>' +
      '<div class="bottom">' +
        '<button class="nav" id="chessformer-prev" type="button" aria-label="بخش قبلی">‹</button>' +
        '<div class="page-info"><span class="range" id="chessformer-range">مراحل ۱ تا ۶</span><div class="dots" id="chessformer-dots"></div></div>' +
        '<button class="nav" id="chessformer-next" type="button" aria-label="بخش بعدی">›</button>' +
      '</div>';

    document.head.appendChild(style);
    document.body.appendChild(root);

    const nodesHost = root.querySelector("#chessformer-nodes");
    const completedHost = root.querySelector("#chessformer-completed");
    const rangeHost = root.querySelector("#chessformer-range");
    const dotsHost = root.querySelector("#chessformer-dots");
    const prevButton = root.querySelector("#chessformer-prev");
    const nextButton = root.querySelector("#chessformer-next");
    const backButton = root.querySelector(".back");
    let page = 0;
    let dismissed = false;
    let wasActive = false;
    let renderedKey = "";

    const fa = (value) => String(value).replace(/[0-9]/g, d => "۰۱۲۳۴۵۶۷۸۹"[Number(d)]);
    const readList = () => Array.isArray(completedLevels.value) ? completedLevels.value : [];
    const readMaxUnlocked = () => {
      const n = Number(maxUnlockedVariable.value);
      return Number.isFinite(n) ? Math.max(1, Math.min(LEVELS, Math.floor(n))) : 1;
    };
    const isUnlocked = (level) => {
      const entry = readList()[level - 1];
      if (entry === undefined || entry === null) return level <= readMaxUnlocked();
      return String(entry) === "?" || String(entry) === "$";
    };
    const isCompleted = (level) => String(readList()[level - 1]) === "$";

    function drawPage(force) {
      const maxUnlocked = readMaxUnlocked();
      const first = page * PER_PAGE + 1;
      const last = Math.min(LEVELS, first + PER_PAGE - 1);
      const count = Number(completedCount.value);
      const safeCount = Number.isFinite(count) ? Math.max(0, Math.min(LEVELS, Math.floor(count))) : 0;
      const status = [];
      for (let i = first; i <= last; i++) status.push(i + ":" + (isUnlocked(i) ? 1 : 0) + ":" + (isCompleted(i) ? 1 : 0));
      const key = [page,maxUnlocked,safeCount,status.join(",")].join("|");
      if (!force && key === renderedKey) return;
      renderedKey = key;

      completedHost.textContent = String(safeCount);
      rangeHost.textContent = "مراحل " + fa(first) + " تا " + fa(last) + "  •  بخش " + fa(page + 1) + " از " + fa(PAGE_COUNT);
      nodesHost.innerHTML = "";
      for (let slot = 0; slot < PER_PAGE; slot++) {
        const level = first + slot;
        if (level > LEVELS) continue;
        const pos = POSITIONS[slot];
        const unlocked = isUnlocked(level);
        const done = unlocked && isCompleted(level);
        const current = unlocked && level === maxUnlocked;
        const button = document.createElement("button");
        button.type = "button";
        button.className = "node " + (unlocked ? "unlocked" : "locked") + (done ? " done" : "") + (current ? " current" : "");
        button.style.left = pos[0] + "%";
        button.style.top = pos[1] + "%";
        button.setAttribute("aria-label", unlocked ? "مرحله " + level : "مرحله " + level + " قفل است");
        button.innerHTML = unlocked ? (String(level) + (done ? '<span class="done-star">★</span>' : "")) : '<span class="lock">🔒</span>';
        if (unlocked) {
          button.addEventListener("click", () => {
            if (!isUnlocked(level)) return;
            // Keep the existing Scratch loader and all original level logic.
            levelVariable.value = level;
            if (window.__chessformerSaveProgress) window.__chessformerSaveProgress();
          });
        }
        nodesHost.appendChild(button);
      }

      dotsHost.innerHTML = "";
      for (let i = 0; i < PAGE_COUNT; i++) {
        const dot = document.createElement("button");
        dot.type = "button";
        dot.className = "dot" + (i === page ? " active" : "");
        dot.setAttribute("aria-label", "بخش " + (i + 1));
        dot.addEventListener("click", () => { page = i; drawPage(true); });
        dotsHost.appendChild(dot);
      }
      prevButton.disabled = page === 0;
      nextButton.disabled = page === PAGE_COUNT - 1;
    }

    prevButton.addEventListener("click", () => { if (page > 0) { page--; drawPage(true); } });
    nextButton.addEventListener("click", () => { if (page < PAGE_COUNT - 1) { page++; drawPage(true); } });
    backButton.addEventListener("click", () => {
      if (page > 0) {
        page--;
        drawPage(true);
      } else {
        // Reveal the original Scratch selector as a safe fallback.
        dismissed = true;
        root.style.display = "none";
      }
    });

    const targetName = (target) => {
      const name = target && target.sprite && target.sprite.name;
      return typeof name === "string" ? name.trim() : "";
    };
    function isLevelSelectorActive() {
      if (Number(levelVariable.value) !== 51) return false;
      return runtime.targets.some((target) =>
        target &&
        target.isOriginal === false &&
        target.visible !== false &&
        (targetName(target) === "اعداد لول" || targetName(target) === "منو 2")
      );
    }

    function refresh() {
      const active = isLevelSelectorActive();
      if (!active && wasActive) dismissed = false;
      wasActive = active;
      if (active && !dismissed) {
        root.style.display = "block";
        drawPage(false);
      } else {
        root.style.display = "none";
      }
    }

    drawPage(true);
    refresh();
    window.setInterval(refresh, 220);
    window.__chessformerLevelMap = { refresh, root };
    console.log("[Chessformer] Interactive 48-level floating-island map is active.");
  } catch (error) {
    console.error("[Chessformer] Interactive level map could not start; original Scratch selector remains available.", error);
  }
})();
