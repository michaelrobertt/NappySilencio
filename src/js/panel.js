/* NappySilencio — panel controller.
 *
 * The rule of this panel: only silence is cut. The analysis labels every
 * second of the chosen audio track, the plan is the set of long runs of
 * slices that carry no sound at all, and the host refuses a cut that would
 * make the kept audio shorter than the sounds it protects.
 */
(function () {
  'use strict';

  var cs = new CSInterface();
  var core = window.NappyCore;
  var hasNode = typeof require === 'function';
  var cp = null, fs = null, pathMod = null;
  if (hasNode) {
    cp = require('child_process');
    fs = require('fs');
    pathMod = require('path');
  }

  var PREF_KEY = 'nappy.prefs.v2';
  var DEFAULTS = {
    threshold: -40,
    sens: 5,
    minSilence: 0.6,
    padding: 150,
    merge: 200,
    minKeep: 300,
    includeGaps: true,
    backup: true,
    mode: 'general',
    safeTrack: true,
    ffmpeg: ''
  };

  var state = {
    seq: null,
    trackIndex: 0,
    recognition: [],
    gaps: [],
    plan: null,
    analyzing: false,
    applying: false,
    cancelled: false,
    busy: false,
    proc: null,
    ffmpeg: null,
    ffmpegOverride: "",
    lastApply: null,
    durations: {}
  };

  var el = {};
  window.NappyDebug = { state: state, params: params, readLevels: function () { return readLevels; }, el: null };

  // ---------------------------------------------------------------- boot

  document.addEventListener('DOMContentLoaded', init);

  function init() {
    cacheElements();
    bindEvents();
    restorePrefs();
    syncParamPairs();
    paintRanges();
    updateSensHint();
    if (!hasNode) { el.nodeWarning.classList.remove("hidden"); }
    checkFfmpeg(true, false);
    ensureHost()
      .then(function () { return refreshSequence(false); })
      .then(function () { return loadBackupsQuick(); })
      .catch(function (e) { log(e.message, 'err'); });
  }

  // Load jsx/host.jsx into ExtendScript. The ScriptPath entry of the manifest
  // is not honoured by every Premiere build, so the panel loads it itself.
  function ensureHost() {
    return new Promise(function (resolve) {
      var done = false;
      var finish = function () { if (!done) { done = true; resolve(); } };
      setTimeout(finish, 6000);
      cs.evalScript('typeof $._nappy !== "undefined" ? "ok" : "missing"', function (res) {
        if (res === 'ok') { finish(); return; }
        var host = hostScriptPath();
        cs.evalScript('$.evalFile(' + scriptStringLiteral(host) + '); typeof $._nappy !== "undefined" ? "ok" : "missing"', function (out) {
          if (out !== 'ok') { log('Não consegui carregar o host do Premiere.', 'err'); }
          finish();
        });
      });
    });
  }


  function cacheElements() {
    var ids = ["helpBtn", "settingsBtn", "nodeWarning", "seqDot", "seqName", "seqMeta", "refreshBtn",
      "audioTrack", "trackHint", "safeMode", "threshold", "thresholdNum", "minSilence",
      "minSilenceNum", "padding", "paddingNum", "sens", "sensNum", "sensHint", "mergeWithin",
      "mergeNum", "minKeep", "minKeepNum", "includeGaps", "backupOn", "analyzeBtn", "cancelBtn",
      "progressWrap", "progressBar", "progressText", "results", "statCuts", "statRemoved",
      "statPercent", "viz", "rangeList", "flagList", "markBtn", "applyBtn", "undoRow", "undoText",
      "undoBtn", "resultNote", "logBox", "clearLog", "modal", "modalSummary", "modalBackupNote",
      "modalCancel", "modalConfirm", "settingsModal", "ffmpegPath", "detectBtn", "ffmpegStatus",
      "backupList", "closeSettings", "saveSettings", "helpModal", "closeHelp"];
    ids.forEach(function (id) { el[id] = document.getElementById(id); });
    el.modes = document.querySelectorAll("input[name=mode]");
  }

  function bindEvents() {
    el.refreshBtn.addEventListener("click", function () { refreshSequence(false); });
    el.helpBtn.addEventListener("click", function () { openModal(el.helpModal); });
    el.closeHelp.addEventListener("click", function () { closeModal(el.helpModal); });
    el.settingsBtn.addEventListener("click", openSettings);
    el.modalCancel.addEventListener("click", function () { closeModal(el.modal); });
    el.modalConfirm.addEventListener("click", confirmApply);
    el.clearLog.addEventListener("click", function () { el.logBox.innerHTML = ""; });
    el.closeSettings.addEventListener("click", function () { closeModal(el.settingsModal); });
    el.saveSettings.addEventListener("click", saveSettings);
    el.detectBtn.addEventListener("click", function () { checkFfmpeg(false, false); });
    el.analyzeBtn.addEventListener("click", analyze);
    el.cancelBtn.addEventListener("click", cancelWork);
    el.markBtn.addEventListener("click", previewMarkers);
    el.applyBtn.addEventListener("click", openApplyModal);
    el.undoBtn.addEventListener("click", restoreOriginal);
    el.audioTrack.addEventListener("change", function () {
      state.trackIndex = Number(el.audioTrack.value);
      state.plan = null;
      el.results.classList.add("hidden");
      savePrefs();
      log("Faixa analisada: " + trackName(state.trackIndex) + ".");
    });
    var pairs = [["threshold", "thresholdNum"], ["minSilence", "minSilenceNum"], ["padding", "paddingNum"],
      ["sens", "sensNum"], ["mergeWithin", "mergeNum"], ["minKeep", "minKeepNum"]];
    pairs.forEach(function (pair) {
      var range = el[pair[0]];
      var num = el[pair[1]];
      range.addEventListener('input', function () {
        num.value = range.value;
        paintRanges();
        updateSensHint();
      });
      num.addEventListener('change', function () {
        range.value = num.value;
        if (num.value === "") { num.value = range.value; }
        paintRanges();
        updateSensHint();
        savePrefs();
      });
      range.addEventListener("change", function () { savePrefs(); });
    });
    el.modes.forEach(function (radio) {
      radio.addEventListener("change", function () { savePrefs(); });
    });
    ["includeGaps", "backupOn", "safeMode"].forEach(function (id) {
      el[id].addEventListener("change", function () { savePrefs(); });
    });
    window.addEventListener('error', function (evt) {
      log('Erro no painel: ' + (evt.message || evt), 'err');
    });
    document.addEventListener("keydown", function (evt) {
      if (evt.key !== "Escape") { return; }
      [el.modal, el.settingsModal, el.helpModal].forEach(function (m) {
        if (m && !m.classList.contains("hidden")) { closeModal(m); }
      });
    });
  }

  // ---------------------------------------------------------------- view

  function log(message, cls) {
    var line = document.createElement("div");
    line.className = "line" + (cls ? " " + cls : "");
    var now = new Date();
    var hh = ("0" + now.getHours()).slice(-2);
    var mm = ("0" + now.getMinutes()).slice(-2);
    var ss = ("0" + now.getSeconds()).slice(-2);
    var stamp = document.createElement("time");
    stamp.textContent = hh + ":" + mm + ":" + ss;
    var body = document.createElement("span");
    body.textContent = message;
    line.appendChild(stamp);
    line.appendChild(body);
    el.logBox.appendChild(line);
    el.logBox.scrollTop = el.logBox.scrollHeight;
  }

  function showProgress(pct, text) {
    el.progressWrap.classList.remove("hidden");
    el.progressBar.style.width = Math.max(0, Math.min(100, pct)) + "%";
    el.progressText.textContent = text;
  }

  function hideProgress() {
    el.progressWrap.classList.add("hidden");
    el.progressBar.style.width = "0%";
  }

  function setBusy(busy) {
    state.busy = busy;
    el.analyzeBtn.disabled = busy || !state.seq;
    el.cancelBtn.classList.toggle("hidden", !busy);
    el.audioTrack.disabled = busy || !state.seq || !state.seq.tracks.length;
    el.applyBtn.disabled = busy || !state.plan || !state.plan.ranges.length;
    el.markBtn.disabled = el.applyBtn.disabled;
  }

  function openModal(node) {
    node.classList.remove("hidden");
    var focusable = node.querySelector("button.primary, button.secondary, input");
    if (focusable) { focusable.focus(); }
  }

  function closeModal(node) {
    node.classList.add("hidden");
  }

  function fmt(seconds) { return core.duration(seconds); }

  function trackName(index) {
    if (!state.seq) { return "faixa " + index; }
    for (var i = 0; i < state.seq.tracks.length; i++) {
      if (state.seq.tracks[i].index === index) {
        return state.seq.tracks[i].label || ("Faixa " + index);
      }
    }
    return "Faixa " + index;
  }

  // ------------------------------------------------------------- host I/O

  function callHost(fn, arg) {
    return new Promise(function (resolve, reject) {
      var payload = arg === undefined ? "" : JSON.stringify(arg);
      var script = "$._nappy." + fn + "(" + JSON.stringify(payload) + ")";
      cs.evalScript(script, function (raw) {
        if (!raw || raw === 'EvalScript error.') {
          return reject(new Error('O host do Premiere não respondeu.'));
        }
        var res = null;
        try { res = JSON.parse(raw); } catch (e) {
          return reject(new Error('Resposta inválida do host: ' + String(raw).slice(0, 160)));
        }
        if (!res.ok) { return reject(new Error(res.error || "Erro no host.")); }
        resolve(res.data === undefined ? res : res.data);
      });
    });
  }

  function refreshSequence(silent) {
    return callHost("seqInfo")
      .then(function (info) {
        state.seq = info;
        el.seqDot.className = "dot " + (info.active ? "on" : "off");
        el.seqName.textContent = info.name || "Nenhuma sequência ativa";
        el.seqMeta.textContent = info.active
          ? fmt(info.duration) + " · " + Math.round(info.fps) + " fps · " +
            info.tracks.length + (info.tracks.length === 1 ? " faixa de áudio" : " faixas de áudio")
          : "Abra uma sequência na timeline";
        populateTracks(info.tracks || []);
        if (!silent) {
          log(info.active
            ? "Sequência ativa: " + info.name + " (" + fmt(info.duration) + ")."
            : "Nenhuma sequência ativa. Abra a timeline.",
            info.active ? "ok" : "warn");
        }
        setBusy(state.busy);
        return info;
      })
      .catch(function (e) {
        state.seq = null;
        el.seqDot.className = "dot off";
        el.seqName.textContent = "Sem conexão com o Premiere";
        el.seqMeta.textContent = e.message;
        setBusy(state.busy);
        if (!silent) { log(e.message, "err"); }
      });
  }

  function populateTracks(tracks) {
    var previous = Number(el.audioTrack.value);
    el.audioTrack.innerHTML = "";
    if (!tracks.length) {
      var empty = document.createElement("option");
      empty.textContent = "Nenhuma faixa de áudio";
      el.audioTrack.appendChild(empty);
      el.audioTrack.disabled = true;
      el.trackHint.textContent = "A sequência ativa não tem faixas de áudio.";
      return;
    }
    tracks.forEach(function (track) {
      var opt = document.createElement("option");
      opt.value = String(track.index);
      opt.textContent = track.label + (track.clips ? " · " + track.clips + " clipes" : " · vazia");
      el.audioTrack.appendChild(opt);
    });
    var chosen = tracks.some(function (t) { return t.index === state.trackIndex; })
      ? state.trackIndex
      : tracks.some(function (t) { return t.index === previous; }) ? previous : tracks[0].index;
    el.audioTrack.value = String(chosen);
    state.trackIndex = chosen;
    el.audioTrack.disabled = state.busy;
    el.trackHint.textContent = "O silêncio é medido nesta faixa. Os cortes mantêm o vídeo, as legendas e os zooms sincronizados.";
  }

  // ------------------------------------------------------------- params

  function mode() {
    for (var i = 0; i < el.modes.length; i++) {
      if (el.modes[i].checked) { return el.modes[i].value; }
    }
    return 'general';
  }

  function params() {
    var threshold = Number(el.threshold.value);
    var sens = Number(el.sens.value);
    return {
      threshold: threshold,
      sens: sens,
      effDb: core.effectiveThreshold(threshold, sens),
      minSilence: Number(el.minSilence.value),
      padding: Number(el.padding.value) / 1000,
      merge: Number(el.mergeWithin.value) / 1000,
      minKeep: Number(el.minKeep.value) / 1000,
      includeGaps: el.includeGaps.checked,
      backup: el.backupOn.checked,
      safeTrack: el.safeMode.checked,
      mode: mode()
    };
  }

  function updateSensHint() {
    var p = params();
    el.sensHint.textContent = "Limiar efetivo: " + p.effDb.toFixed(0) + " dB";
  }

  function syncParamPairs() {
    el.thresholdNum.value = el.threshold.value;
    el.sensNum.value = el.sens.value;
    el.minSilenceNum.value = el.minSilence.value;
    el.paddingNum.value = el.padding.value;
    el.mergeNum.value = el.mergeWithin.value;
    el.minKeepNum.value = el.minKeep.value;
  }

  // Fill the track of every range input so the filled part shows the value.
  function paintRanges() {
    ["threshold", "minSilence", "padding", "sens", "mergeWithin", "minKeep"].forEach(function (id) {
      var input = el[id];
      var min = Number(input.min);
      var max = Number(input.max);
      var pct = ((Number(input.value) - min) / (max - min)) * 100;
      input.style.setProperty("--fill", pct + "%");
    });
  }

  function savePrefs() {
    try {
      var p = params();
      localStorage.setItem(PREF_KEY, JSON.stringify({
        threshold: p.threshold, sens: p.sens, minSilence: p.minSilence,
        padding: p.padding * 1000, merge: p.merge * 1000, minKeep: p.minKeep * 1000,
        includeGaps: p.includeGaps, backup: p.backup, mode: p.mode, safeTrack: p.safeTrack,
        ffmpeg: state.ffmpegOverride || ""
      }));
    } catch (e) { /* storage unavailable */ }
  }

  function restorePrefs() {
    var saved = null;
    try { saved = JSON.parse(localStorage.getItem(PREF_KEY) || "null"); } catch (e) { saved = null; }
    var p = saved || {};
    var set = function (id, value) {
      if (value === undefined || value === null) { return; }
      el[id].value = value;
    };
    set("threshold", p.threshold !== undefined ? p.threshold : DEFAULTS.threshold);
    set("sens", p.sens !== undefined ? p.sens : DEFAULTS.sens);
    set("minSilence", p.minSilence !== undefined ? p.minSilence : DEFAULTS.minSilence);
    set("padding", p.padding !== undefined ? p.padding : DEFAULTS.padding);
    set("mergeWithin", p.merge !== undefined ? p.merge : DEFAULTS.merge);
    set("minKeep", p.minKeep !== undefined ? p.minKeep : DEFAULTS.minKeep);
    el.includeGaps.checked = p.includeGaps !== undefined ? !!p.includeGaps : DEFAULTS.includeGaps;
    el.backupOn.checked = p.backup !== undefined ? !!p.backup : DEFAULTS.backup;
    el.safeMode.checked = p.safeTrack !== undefined ? !!p.safeTrack : DEFAULTS.safeTrack;
    var wanted = p.mode || DEFAULTS.mode;
    el.modes.forEach(function (radio) { radio.checked = radio.value === wanted; });
    state.ffmpegOverride = p.ffmpeg || "";
  }

  // -------------------------------------------------------------- ffmpeg

  function candidates() {
    var list = [];
    if (state.ffmpegOverride) { list.push(state.ffmpegOverride); }
    list.push("C:\\AI\\ffmpeg\\ffmpeg.exe");
    list.push("C:\\ffmpeg\\bin\\ffmpeg.exe");
    list.push("C:\\Program Files\\ffmpeg\\bin\\ffmpeg.exe");
    list.push("C:\\Program Files (x86)\\ffmpeg\\bin\\ffmpeg.exe");
    list.push("C:\\ProgramData\\chocolatey\\bin\\ffmpeg.exe");
    return list;
  }

  function findFfmpeg() {
    if (!hasNode) { return null; }
    var list = candidates();
    for (var i = 0; i < list.length; i++) {
      try {
        if (fs.existsSync(list[i])) { return list[i]; }
      } catch (e) { /* keep looking */ }
    }
    try {
      var probe = cp.spawnSync("ffmpeg", ["-version"], { windowsHide: true, encoding: "utf8" });
      if (probe && probe.status === 0) { return "ffmpeg"; }
    } catch (e2) { /* not on PATH */ }
    return null;
  }

  function checkFfmpeg(silent, interactive) {
    state.ffmpeg = findFfmpeg();
    if (state.ffmpeg) {
      el.ffmpegStatus.textContent = "ffmpeg encontrado: " + state.ffmpeg;
      el.ffmpegStatus.className = "hint ok";
      if (!silent && interactive) { log("ffmpeg pronto.", "ok"); }
    } else {
      el.ffmpegStatus.textContent = "ffmpeg não encontrado. Informe o caminho completo do ffmpeg.exe.";
      el.ffmpegStatus.className = "hint err";
      if (!silent) { log("ffmpeg não encontrado. Ajuste o caminho nas configurações.", "err"); }
    }
    return !!state.ffmpeg;
  }

  // ffmpeg writes its log to stderr, which is where the progress and the
  // per-second levels come from.
  // ffmpeg writes everything it has to say (progress and the per-window levels)
  // to stderr, so each chunk is handed to the caller as it arrives.
  function runFfmpeg(args, onStderr) {
    return new Promise(function (resolve, reject) {
      if (!state.ffmpeg) { return reject(new Error("ffmpeg não encontrado.")); }
      var proc;
      try {
        proc = cp.spawn(state.ffmpeg, args, { windowsHide: true, stdio: ["ignore", "ignore", "pipe"] });
      } catch (e) {
        return reject(new Error("Não consegui iniciar o ffmpeg: " + e.message));
      }
      state.proc = proc;
      var text = "";
      proc.stderr.setEncoding("utf8");
      proc.stderr.on("data", function (chunk) {
        text += chunk;
        if (onStderr) { onStderr(chunk); }
      });
      proc.on("error", function (e) {
        state.proc = null;
        reject(new Error("ffmpeg falhou: " + e.message));
      });
      proc.on("close", function (code) {
        state.proc = null;
        if (state.cancelled) { return reject(new Error("cancelado")); }
        if (code !== 0) {
          return reject(new Error("ffmpeg saiu com código " + code + ": " +
            String(text).slice(-260).replace(/\s+/g, " ")));
        }
        resolve(text);
      });
    });
  }

  // Runs ffmpeg over the clip and reports one metadata line per window of audio,
  // so a single click does not pass as a sound. Windows are grouped by second and
  // the loudest one wins: a slice is silent only if nothing played in it.
  function readLevels(file, startInFile, duration, db, onWindow) {
    var window = 0.38;
    var filter = [
      "aformat=channel_layouts=mono",
      "asetnsamples=8000:p=1",
      "astats=metadata=1:reset=1:length=" + window,
      "ametadata=print:key=lavfi.astats.Overall.RMS_level"
    ].join(",");
    var args = [
      "-hide_banner", "-nostats", "-nostdin",
      "-ss", Number(startInFile).toFixed(3),
      "-i", file,
      "-t", Number(duration).toFixed(3),
      "-map", "0:a:0?",
      "-af", filter,
      "-f", "null", "-"
    ];
    var loudDb = Number(db) || -40;
    var windows = [];
    var current = null;
    var carry = "";

    return runFfmpeg(args, function (chunk) {
      var text = carry + String(chunk);
      var lines = text.split(/\r?\n/);
      carry = lines.pop();
      for (var i = 0; i < lines.length; i++) {
        var line = lines[i];
        var t = line.match(/pts_time:(-?[\d.]+)/);
        if (t) {
          if (current && current.rms !== null) { windows.push(current); }
          current = { time: Number(t[1]), rms: null };
          continue;
        }
        if (!current) { continue; }
        var rms = line.match(/RMS_level=(-?[\d.]+|-inf)/);
        if (rms) { current.rms = rms[1].indexOf("inf") >= 0 ? -100 : Number(rms[1]); }
      }
    }).then(function () {
      if (current && current.rms !== null) { windows.push(current); }
      var bySecond = {};
      for (var k = 0; k < windows.length; k++) {
        var sec = Math.floor(windows[k].time);
        var held = bySecond[sec];
        if (!held || windows[k].rms > held.rmsDb) {
          bySecond[sec] = { start: sec, end: Math.min(duration, sec + 1), rmsDb: windows[k].rms, peakDb: windows[k].rms };
        }
      }
      var out = [];
      for (var key in bySecond) {
        if (!bySecond.hasOwnProperty(key)) { continue; }
        var slice = bySecond[key];
        if (slice.rmsDb > loudDb) { slice.loud = true; }
        out.push(slice);
      }
      out.sort(function (a, b) { return a.start - b.start; });
      out.windows = windows.length;
      if (onWindow) { onWindow(out.length); }
      return out;
    });
  }

  // --------------------------------------------------------------- analysis

  function cancelWork() {
    state.cancelled = true;
    if (state.proc) { try { state.proc.kill(); } catch (e) { /* ignore */ } }
    log("Cancelando…", "warn");
  }

  async function analyze() {
    if (state.analyzing || !state.seq) { return; }
    var p = params();
    state.analyzing = true;
    state.cancelled = false;
    state.plan = null;
    state.recognition = [];
    el.results.classList.add("hidden");
    setBusy(true);
    showProgress(0, "Lendo a faixa de áudio…");
    try {
      if (!state.ffmpeg) {
        throw new Error("ffmpeg não encontrado. Abra as configurações e informe o caminho.");
      }
      var map = await callHost("trackClips", { trackIndex: state.trackIndex });
      if (!map.clips.length && !(map.gaps && map.gaps.length)) {
        throw new Error("A faixa escolhida não tem clipes nem lacunas para analisar.");
      }
      var total = map.clips.length || 1;
      var all = [];
      var skipped = 0;
      for (var i = 0; i < map.clips.length; i++) {
        var clip = map.clips[i];
        var clipDur = clip.end - clip.start;
        var label = "clipe " + (i + 1) + "/" + map.clips.length;
        if (state.cancelled) { throw new Error("cancelado"); }
        if (clipDur <= 0.4) { skipped++; continue; }
        if (!clip.path || !isFile(clip.path)) {
          log("Mídia offline, ignorando: " + (clip.path || clip.name) + ".", "warn");
          skipped++;
          continue;
        }
        if (Math.abs(Number(clip.speed) - 1) > 0.0001) {
          log("\"" + clip.name + "\" está a " + Number(clip.speed).toFixed(2) + "x; ignorado para não cortar no tempo errado.", "warn");
          skipped++;
          continue;
        }
        showProgress((i / total) * 90, "Lendo " + label + " (" + fmt(clipDur) + ")…");
        var slices = await readLevels(clip.path, clip.inPoint, clipDur, p.effDb, function (sec) {
          var pct = 90 * ((i + Math.min(1, sec / Math.max(1, clipDur))) / total);
          showProgress(pct, "Lendo " + label + "…");
        });
        var offset = clip.start - Number(clip.inPoint);
        Array.prototype.forEach.call(slices, function (slice) {
          slice.start = Math.max(clip.start, Math.min(clip.end, slice.start + offset));
          slice.end = Math.max(slice.start, Math.min(clip.end, slice.end + offset));
          all.push(slice);
        });
      }
      if (state.cancelled) { throw new Error("cancelado"); }
      showProgress(92, "Classificando o áudio…");
      all.sort(function (a, b) { return a.start - b.start; });
      state.recognition = core.classify(all, { mode: p.mode, thresholdDb: p.effDb, noiseDb: -63 });
      state.gaps = map.gaps || [];
      state.durations = {};
      map.clips.forEach(function (clip) { state.durations[clip.start] = clip.end; });
      showProgress(96, "Montando o plano…");
      state.plan = buildPlan(p);
      renderPlan(state.plan);
      log(state.plan.ranges.length
        ? "Análise concluída: " + state.plan.stats.count + " cortes, " + fmt(state.plan.stats.removed) +
          " de silêncio (" + skipped + " clipes ignorados)."
        : "Análise concluída: nenhum silêncio com esses critérios.",
        state.plan.ranges.length ? "ok" : "warn");
    } catch (e) {
      if (String(e.message) === "cancelado") {
        log("Análise cancelada.", "warn");
      } else {
        log("Falha na análise: " + e.message, "err");
      }
    } finally {
      state.analyzing = false;
      hideProgress();
      setBusy(false);
    }
  }

  function isFile(path) {
    if (!hasNode) { return true; }
    try { return fs.existsSync(path); } catch (e) { return false; }
  }

  function buildPlan(p) {
    var info = state.seq || { duration: 0, fps: 25 };
    return core.plan({
      recognition: state.recognition,
      gaps: p.includeGaps ? state.gaps : [],
      duration: Number(info.duration) || 0,
      fps: Number(info.fps) || 25,
      thresholdDb: p.effDb,
      minSilence: p.minSilence,
      padding: p.padding,
      mergeWithin: p.merge,
      minKeep: p.minKeep,
      includeGaps: p.includeGaps,
      mode: "auto"
    });
  }

  // -------------------------------------------------------------- preview

  function renderPlan(plan) {
    el.results.classList.remove("hidden");
    // The panel is taller than the frame: bring the result into view, otherwise
    // the click looks like it did nothing.
    try { el.results.scrollIntoView({ block: "nearest" }); } catch (e) { /* old CEF */ }
    el.statCuts.textContent = String(plan.stats.count);
    el.statRemoved.textContent = fmt(plan.stats.removed);
    el.statPercent.textContent = plan.stats.percent.toFixed(1).replace(".", ",") + "%";

    el.rangeList.innerHTML = "";
    var shown = Math.min(plan.ranges.length, 60);
    for (var i = 0; i < shown; i++) {
      var r = plan.ranges[i];
      var li = document.createElement("li");
      var when = document.createElement("span");
      when.className = "tc";
      when.textContent = core.timecode(r.start, state.seq ? state.seq.fps : 25) +
        "  →  " + core.timecode(r.end, state.seq ? state.seq.fps : 25);
      var dur = document.createElement("span");
      dur.className = "dur";
      dur.textContent = "-" + fmt(r.end - r.start);
      li.appendChild(when);
      li.appendChild(dur);
      el.rangeList.appendChild(li);
    }
    if (plan.ranges.length > shown) {
      var more = document.createElement("li");
      more.className = "hint";
      more.textContent = "+ " + (plan.ranges.length - shown) + " cortes não listados";
      el.rangeList.appendChild(more);
    }

    el.flagList.innerHTML = "";
    plan.warnings.forEach(function (text) {
      var box = document.createElement("div");
      box.className = "flag";
      box.innerHTML = '<svg class="ico" aria-hidden="true"><use href="#i-alert"></use></svg>';
      var span = document.createElement("span");
      span.textContent = text;
      box.appendChild(span);
      el.flagList.appendChild(box);
    });
    var protectedSeconds = 0;
    plan.ranges.forEach(function (r) { protectedSeconds += r.end - r.start; });
    el.resultNote.textContent = plan.ranges.length
      ? "A sequência termina com " + fmt(plan.stats.remaining) + ". Só silêncio é removido; nada que tenha som é cortado."
      : "";

    drawViz(plan, Number(state.seq ? state.seq.duration : 0));
    setBusy(state.busy);
    renderUndo();
  }

  function drawViz(plan, duration) {
    var canvas = el.viz;
    if (!canvas) { return; }
    var dpr = window.devicePixelRatio || 1;
    var cssW = canvas.clientWidth || 320;
    var cssH = 56;
    canvas.width = Math.max(1, Math.floor(cssW * dpr));
    canvas.height = Math.floor(cssH * dpr);
    var ctx = canvas.getContext("2d");
    if (!ctx) { return; }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cssW, cssH);
    var W = cssW, H = cssH;
    if (!duration || duration <= 0) { return; }
    var x = function (t) { return Math.max(0, Math.min(W, (t / duration) * W)); };

    // Waveform of what was recognised, one bar per second of the sequence.
    var rec = state.recognition || [];
    for (var i = 0; i < rec.length; i++) {
      var loud = Math.max(0, Math.min(1, (Number(rec[i].rmsDb) + 70) / 55));
      var h = Math.max(1, loud * (H - 20));
      ctx.fillStyle = rec[i].label === "silencio" ? "#334155" : "rgba(34,197,94,.75)";
      ctx.fillRect(x(rec[i].start), H - 10 - h, Math.max(1, x(rec[i].end) - x(rec[i].start) - 0.3), h);
    }

    // The cuts, over the baseline.
    ctx.fillStyle = "rgba(239,68,68,.9)";
    for (var k = 0; k < plan.ranges.length; k++) {
      var a = x(plan.ranges[k].start);
      var b = x(plan.ranges[k].end);
      ctx.fillRect(a, H - 10, Math.max(1, b - a), 5);
    }
    ctx.fillStyle = "rgba(148,163,184,.28)";
    ctx.fillRect(0, H - 5, W, 1);
  }

  function previewMarkers() {
    if (!state.plan) { return; }
    var ranges = state.plan.ranges.map(function (r) { return [r.start, r.end]; });
    callHost("markRanges", { ranges: ranges })
      .then(function (res) {
        log("Prévia na timeline: " + res.markers + " marcadores criados.", "ok");
      })
      .catch(function (e) { log(e.message, "err"); });
  }

  // ----------------------------------------------------------------- undo

  function renderUndo() {
    var last = state.lastApply;
    el.undoRow.classList.toggle("hidden", !last || !last.backup);
    if (!last || !last.backup) { return; }
    el.undoText.textContent = last.backupName
      ? "Original preservada como \"" + last.backupName + "\"."
      : "Backup salvo em " + (last.backupPath || last.backup.path);
  }

  function restoreOriginal() {
    var last = state.lastApply;
    if (!last || !last.backup) { return; }
    var backupPath = last.backupPath || (last.backup && last.backup.path) || "";
    log("Restaurando a sequência original…", "info");
    callHost("openSequence", { name: last.backupName || "", path: backupPath })
      .then(function (res) {
        log("Sequência original restaurada: " + (res.name || last.backupName) + ".", "ok");
        state.lastApply = null;
        renderUndo();
        return refreshSequence(true);
      })
      .catch(function (e) { log(e.message, "err"); });
  }

  // ----------------------------------------------------------------- apply

  function openApplyModal() {
    if (!state.plan || !state.plan.ranges.length) { return; }
    var p = params();
    el.modalSummary.textContent = state.plan.stats.count + " cortes removem " +
      fmt(state.plan.stats.removed) + ". A sequência vai de " + fmt(state.plan.stats.duration) +
      " para " + fmt(state.plan.stats.remaining) + ".";
    var notes = [];
    notes.push(p.backup ? "Um backup da sequência é criado antes dos cortes." : "Backup desativado: você depende do Ctrl+Z.");
    if (p.safeTrack) {
      notes.push("O áudio original é copiado para uma faixa extra abaixo, então dá para arrastar de volta qualquer trecho.");
    }
    el.modalBackupNote.textContent = notes.join(" ");
    el.modalBackupNote.className = "hint";
    openModal(el.modal);
  }

  function confirmApply() {
    closeModal(el.modal);
    if (state.applying || !state.plan) { return; }
    applyPlan(state.plan, params());
  }

  async function applyPlan(plan, p) {
    state.applying = true;
    setBusy(true);
    showProgress(0, "Preparando o corte…");
    var started = Date.now();
    var summary = { applied: 0, failed: 0, errors: [], removed: 0, backup: null, backupName: null, backupPath: null, safe: null };
    var safeCopyIndex = null;
    try {
      var info = await callHost("seqInfo");
      var drift = Math.abs(Number(info.duration) - Number(plan.stats.duration));
      if (drift > Math.max(0.2, 2 / Math.max(1, info.fps))) {
        throw new Error("A sequência mudou desde a análise. Analise de novo antes de aplicar.");
      }

      // Snapshot the pristine audio first; the copy is written after the cuts so
      // the ripple cannot take pieces of the backup with it.
      if (p.safeTrack) {
        showProgress(2, "Guardando o áudio original para o modo seguro…");
        summary.safePrep = await callHost("safeSnapshot", { trackIndex: state.trackIndex });
        if (summary.safePrep && !summary.safePrep.prepared) {
          log("Modo seguro não pôde ser preparado: " + (summary.safePrep.reason || "sem mídia") + ".", "warn");
        }
      }

      if (p.backup) {
        showProgress(4, "Criando backup da sequência…");
        var backup = await callHost("backupSequence");
        summary.backup = backup;
        summary.backupName = backup.backupName;
        summary.backupPath = backup.path;
        if (backup.imported) {
          log("Backup criado no projeto: " + backup.backupName + ".", "ok");
        } else {
          log("Backup salvo em " + backup.path + (backup.importError ? " (cópia no projeto falhou)" : "") + ".", "warn");
        }
      }

      var ranges = plan.ranges.slice().sort(function (a, b) { return b.start - a.start; })
        .map(function (r) { return [r.start, r.end]; });
      var chunkSize = 6;
      for (var i = 0; i < ranges.length; i += chunkSize) {
        var part = ranges.slice(i, i + chunkSize);
        var res = await callHost("applyCuts", {
          ranges: part,
          scope: "all",
          trackIndex: state.trackIndex,
          excludeTracks: safeCopyIndex === null ? [] : [safeCopyIndex],
          mode: p.mode
        });
        summary.applied += res.applied;
        summary.failed += res.failed;
        summary.removed += Number(res.removedSeconds) || 0;
        if (res.errors && res.errors.length) { summary.errors = summary.errors.concat(res.errors); }
        var done = Math.min(i + part.length, ranges.length);
        showProgress(8 + (done / ranges.length) * 90, "Aplicando cortes " + done + "/" + ranges.length + "…");
        if (res.failed) { break; }
      }

      if (p.safeTrack && summary.safePrep && summary.safePrep.prepared) {
        showProgress(97, "Copiando o áudio original para a faixa extra…");
        summary.safe = await callHost("safeTrack", { trackIndex: state.trackIndex });
        if (summary.safe.created) {
          safeCopyIndex = summary.safe.trackIndex;
          log("Áudio original copiado para " + summary.safe.label + " (modo seguro).", "ok");
        } else {
          log("Modo seguro não pôde ser aplicado: " + (summary.safe.reason || "sem faixa livre") + ".", "warn");
        }
      }

      state.lastApply = summary;
      var secs = ((Date.now() - started) / 1000).toFixed(1);
      if (summary.failed) {
        log("Parcial: " + summary.applied + " cortes aplicados, " + summary.failed + " falharam. " +
          (summary.errors[0] || ""), "err");
      } else {
        log("Corte concluído: " + summary.applied + " trechos · " + fmt(summary.removed) +
          " removidos em " + secs + "s.", "ok");
      }
      state.plan = null;
      el.results.classList.add("hidden");
      state.recognition = [];
      await refreshSequence(true);
    } catch (e) {
      log("Corte interrompido: " + e.message, "err");
      log("Use Ctrl+Z para desfazer o que já foi aplicado.", "warn");
    } finally {
      state.applying = false;
      hideProgress();
      setBusy(false);
      renderUndo();
    }
    return summary;
  }

  // ------------------------------------------------------------- settings

  function openSettings() {
    el.ffmpegPath.value = state.ffmpegOverride || "";
    checkFfmpeg(true, false);
    loadBackups();
    openModal(el.settingsModal);
  }

  function saveSettings() {
    state.ffmpegOverride = el.ffmpegPath.value.trim();
    checkFfmpeg(false, true);
    savePrefs();
    closeModal(el.settingsModal);
    log("Configurações salvas.", "ok");
  }

  function loadBackupsQuick() {
    return callHost("listBackups").catch(function () { return null; });
  }

  function loadBackups() {
    callHost("listBackups")
      .then(function (res) {
        el.backupList.innerHTML = "";
        if (!res.files.length) {
          el.backupList.innerHTML = '<div class="hint">Nenhum backup ainda.</div>';
          return;
        }
        for (var i = 0; i < Math.min(res.files.length, 10); i++) {
          var file = res.files[i];
          var row = document.createElement("div");
          row.className = "backupItem";
          var name = document.createElement("span");
          name.textContent = file.name;
          var btn = document.createElement("button");
          btn.className = "secondary small";
          btn.type = "button";
          btn.textContent = "Importar";
          btn.addEventListener("click", function () {
            callHost("importBackup", { path: file.path })
              .then(function (r) { log("Backup importado como sequência: " + r.name + ".", "ok"); })
              .catch(function (e) { log(e.message, "err"); });
          });
          row.appendChild(name);
          row.appendChild(btn);
          el.backupList.appendChild(row);
        }
      })
      .catch(function (e) {
        el.backupList.innerHTML = '<div class="hint">' + e.message + "</div>";
      });
  }

  // The panel script is not part of the extension manifest, so load the host
  // script itself. It is idempotent: re-evaluating it only resets state.
  function loadHost() {
    try {
      var hostPath = hostScriptPath();
      cs.evalScript("$.evalFile(" + scriptStringLiteral(hostPath) + ")");
    } catch (e) {
      log("Não consegui carregar o host do Premiere: " + e.message, "err");
    }
  }

  // ExtendScript's File/evalFile only resolves native (backslash) paths, so the
  // forward slashes returned by CEP must be converted back before use.
  // Builds a JS string literal for evalScript. JSON.stringify is avoided on
  // purpose: some Premiere builds hand back a broken string for backslashes.
  function scriptStringLiteral(value) {
    return '"' + String(value).replace(/\\/g, '\\\\').replace(/"/g, '\\"') + '"';
  }

  function hostScriptPath() {
    var ext = cs.getSystemPath(SystemPath.EXTENSION) || '';
    if (!ext) { throw new Error('caminho da extensão indisponível'); }
    return ext.replace(/\//g, '\\') + '\\jsx\\host.jsx';
  }

  loadHost();

}());
