/* ==========================================================================
   EPS-TOPIK Master — External UI & Behavior Extensions (custom.js)
   1. Persistent Corner Study Timer across all screens
   2. Word List dual choice: "View All Words" vs "Listening Practice"
   3. Hands-free Auto-Pronouncing Listening Practice (3x Korean + Meaning + Auto-Next)
   ========================================================================== */

(function () {
  // --------------------------------------------------------------------------
  // 1. PERSISTENT FLOATING CORNER TIMER
  // --------------------------------------------------------------------------
  function ensureCornerTimerPill() {
    let pill = document.getElementById('cornerTimerPill');
    if (pill) return pill;
    pill = document.createElement('div');
    pill.id = 'cornerTimerPill';
    pill.className = 'corner-timer-pill hidden';
    pill.innerHTML = `
      <span style="font-size:13px;">⏱</span>
      <span class="corner-timer-time" id="cornerTimerTime">00:00</span>
      <span class="corner-timer-tag" id="cornerTimerTag"></span>
      <button class="corner-timer-btn" id="cornerTimerToggle" title="Pause / Resume" onclick="toggleTimer()">⏸</button>
    `;
    document.body.appendChild(pill);
    return pill;
  }

  function syncCornerTimer() {
    const pill = ensureCornerTimerPill();
    const timeEl = document.getElementById('cornerTimerTime');
    const tagEl = document.getElementById('cornerTimerTag');
    const btnEl = document.getElementById('cornerTimerToggle');
    const mainDisp = document.getElementById('timerDisplay');
    if (!pill || !timeEl || !mainDisp) return;

    const activeOrStarted = (typeof timerRunning !== 'undefined' && timerRunning) ||
                            (typeof timerElapsedSecs !== 'undefined' && timerElapsedSecs > 0);

    if (!activeOrStarted) {
      pill.classList.add('hidden');
      return;
    }

    pill.classList.remove('hidden');
    pill.classList.toggle('paused', !timerRunning);
    timeEl.textContent = mainDisp.textContent || '00:00';
    if (tagEl) {
      tagEl.textContent = (typeof timerGoalMins !== 'undefined' && timerGoalMins > 0)
        ? `${timerGoalMins}m`
        : '';
    }
    if (btnEl) {
      btnEl.textContent = timerRunning ? '⏸' : '▶';
    }
  }

  if (typeof window.updateTimerDisplay === 'function') {
    const origUpdateTimerDisplay = window.updateTimerDisplay;
    window.updateTimerDisplay = function () {
      origUpdateTimerDisplay.apply(this, arguments);
      syncCornerTimer();
    };
  }
  if (typeof window.toggleTimer === 'function') {
    const origToggleTimer = window.toggleTimer;
    window.toggleTimer = function () {
      origToggleTimer.apply(this, arguments);
      syncCornerTimer();
    };
  }
  if (typeof window.resetTimer === 'function') {
    const origResetTimer = window.resetTimer;
    window.resetTimer = function () {
      origResetTimer.apply(this, arguments);
      syncCornerTimer();
    };
  }

  // --------------------------------------------------------------------------
  // 2. HANDS-FREE LISTENING PRACTICE STATE & VIEW
  // --------------------------------------------------------------------------
  let vListenWords = [];
  let vListenIdx = 0;
  let vListenPlaying = false;
  let vListenToken = 0;
  let vListenShuffle = false;

  function ensureVocabListenView() {
    let sec = document.getElementById('vocabListenView');
    if (sec) return sec;
    const container = document.querySelector('.container');
    if (!container) return null;

    sec = document.createElement('section');
    sec.id = 'vocabListenView';
    sec.className = 'hidden';
    sec.innerHTML = `
      <div class="vlisten-shell">
        <div class="card">
          <div class="vlisten-topbar">
            <div>
              <span class="ch-num" id="vListenBadge">Ch 1 · Listening Practice</span>
              <span style="font-size:13px; color:var(--muted); margin-left:8px;" id="vListenCounter">1 / 1</span>
            </div>
            <div style="display:flex; gap:6px; align-items:center; flex-wrap:wrap;">
              <div class="speed-mini-group" aria-label="Listening practice speed">
                <button class="speed-mini-btn" data-speed="0.5" onclick="setSpeed(0.5)">0.5x</button>
                <button class="speed-mini-btn active" data-speed="0.65" onclick="setSpeed(0.65)">0.65x</button>
                <button class="speed-mini-btn" data-speed="0.8" onclick="setSpeed(0.8)">0.8x</button>
              </div>
              <button class="pill-btn" style="background:var(--card-2); color:#fff;" onclick="exitVocabListen()">← Back</button>
            </div>
          </div>

          <div class="progress-bar" style="margin-bottom:10px;">
            <div class="progress-fill" id="vListenProgress"></div>
          </div>

          <div class="vlisten-stage">
            <div class="vlisten-rep-dots" title="3x Korean pronunciation progress">
              <span class="vlisten-dot" id="vDot1"></span>
              <span class="vlisten-dot" id="vDot2"></span>
              <span class="vlisten-dot" id="vDot3"></span>
            </div>

            <div class="vlisten-ko" id="vListenKo">사과</div>

            <div class="vlisten-meaning-box dimmed" id="vListenMeaningBox">
              <div class="vlisten-mean-main" id="vListenMeanMain">Apple</div>
              <div class="vlisten-mean-sub" id="vListenMeanSub">स्याउ</div>
            </div>

            <div class="vlisten-status" id="vListenStatus">Ready</div>
          </div>

          <div class="vlisten-controls">
            <button class="btn secondary" onclick="vListenPrev()">⏮ Prev</button>
            <button class="btn" id="vListenPlayPauseBtn" onclick="toggleVocabListenPlay()">⏸ Pause</button>
            <button class="btn secondary" onclick="vListenNext()">Next ⏭</button>
            <button class="audio-btn" id="vListenSaveBtn" onclick="saveCurrentVListenWord()">☆ Save</button>
            <button class="audio-btn" id="vListenShuffleBtn" onclick="toggleVListenShuffle()">🔀 Order: List</button>
          </div>
        </div>
      </div>
    `;
    container.appendChild(sec);
    return sec;
  }

  function stopAnyPlayback() {
    vListenPlaying = false;
    vListenToken++;
    if (typeof hardStopAudio === 'function') {
      hardStopAudio();
    }
  }

  function speakMeaningEnglishOrNepali(wordObj, rate) {
    return new Promise((resolve) => {
      // Speak English meaning cleanly (or Nepali if EN-only is off and EN is empty)
      const textToSpeak = (wordObj.en || wordObj.np || '').replace(/\([^)]*\)/g, '').trim();
      if (!textToSpeak) return resolve();

      const langCode = wordObj.en ? 'en-US' : 'ne-NP';
      const ttsRate = Math.min(1.05, Math.max(0.75, rate + 0.15));

      if ('speechSynthesis' in window) {
        try {
          let settled = false;
          const done = () => { if (!settled) { settled = true; resolve(); } };
          const u = new SpeechSynthesisUtterance(textToSpeak);
          u.lang = langCode;
          u.rate = ttsRate;
          const guard = setTimeout(done, 4000);
          u.onend = () => { clearTimeout(guard); done(); };
          u.onerror = () => { clearTimeout(guard); done(); };
          window.speechSynthesis.speak(u);
          setTimeout(() => {
            if (!settled && !window.speechSynthesis.speaking && !window.speechSynthesis.pending) {
              clearTimeout(guard);
              // Fallback to Google TTS audio if browser speechSynthesis didn't start
              const url = `https://translate.google.com/translate_tts?ie=UTF-8&tl=${wordObj.en ? 'en' : 'ne'}&client=tw-ob&q=${encodeURIComponent(textToSpeak)}`;
              const a = new Audio(url);
              a.onended = done;
              a.onerror = done;
              a.play().catch(done);
            }
          }, 700);
          return;
        } catch (e) {}
      }
      resolve();
    });
  }

  function setRepDots(step) {
    // step: 0 = none, 1 = 1st ko, 2 = 2nd ko, 3 = 3rd ko, 4 = all 3 done (meaning phase)
    [1, 2, 3].forEach(n => {
      const dot = document.getElementById('vDot' + n);
      if (!dot) return;
      dot.classList.toggle('active', step === n);
      dot.classList.toggle('done', step > n);
    });
  }

  function updateVListenCardUI(revealMeaning) {
    const w = vListenWords[vListenIdx];
    if (!w) return;
    document.getElementById('vListenBadge').textContent = `Ch ${currentChapterMeta.id} · Listening Practice`;
    document.getElementById('vListenCounter').textContent = `${vListenIdx + 1} / ${vListenWords.length}`;
    document.getElementById('vListenProgress').style.width = `${((vListenIdx + 1) / vListenWords.length) * 100}%`;
    document.getElementById('vListenKo').textContent = w.ko;

    const m = (typeof formatMeaning === 'function')
      ? formatMeaning(w)
      : { main: w.en || '', sub: w.np || '' };
    document.getElementById('vListenMeanMain').textContent = m.main || w.en || '';
    const subEl = document.getElementById('vListenMeanSub');
    subEl.textContent = m.sub || '';
    subEl.classList.toggle('hidden', !m.sub);

    const mBox = document.getElementById('vListenMeaningBox');
    mBox.classList.toggle('dimmed', !revealMeaning);

    const isSaved = !!(state && state.savedWords && state.savedWords[w.ko.trim()]);
    const saveBtn = document.getElementById('vListenSaveBtn');
    if (saveBtn) {
      saveBtn.textContent = isSaved ? '★ Saved' : '☆ Save';
      saveBtn.style.borderColor = isSaved ? 'var(--accent)' : '';
    }
  }

  async function runVocabListenLoop() {
    if (!vListenWords.length) return;
    if (typeof hardStopAudio === 'function') hardStopAudio();
    window.stopRequested = false;
    vListenPlaying = true;
    const token = ++vListenToken;

    const playBtn = document.getElementById('vListenPlayPauseBtn');
    if (playBtn) playBtn.textContent = '⏸ Pause';

    while (vListenPlaying && token === vListenToken && vListenIdx < vListenWords.length) {
      const w = vListenWords[vListenIdx];
      const rate = (state && state.speed) || 0.65;

      updateVListenCardUI(false);
      setRepDots(0);

      // Pronounce Korean word 3 times
      for (let rep = 1; rep <= 3; rep++) {
        if (!vListenPlaying || token !== vListenToken) return;
        setRepDots(rep);
        document.getElementById('vListenStatus').textContent = `🔊 Korean (${rep} / 3)`;
        await speakWordWithFallback(w.ko, rate);
        if (!vListenPlaying || token !== vListenToken) return;
        await waitMs(rep < 3 ? 420 : 320);
      }

      if (!vListenPlaying || token !== vListenToken) return;

      // Reveal & pronounce meaning at the end
      setRepDots(4);
      updateVListenCardUI(true);
      document.getElementById('vListenStatus').textContent = `💡 Meaning`;
      await speakMeaningEnglishOrNepali(w, rate);

      if (!vListenPlaying || token !== vListenToken) return;
      document.getElementById('vListenStatus').textContent = `Next word...`;
      await waitMs(1150);

      if (!vListenPlaying || token !== vListenToken) return;

      if (vListenIdx + 1 < vListenWords.length) {
        vListenIdx++;
      } else {
        // Completed full chapter list
        vListenPlaying = false;
        document.getElementById('vListenStatus').textContent = '✅ Chapter Listening Complete!';
        if (playBtn) playBtn.textContent = '↻ Replay Chapter';
        vListenIdx = 0;
        break;
      }
    }
  }

  window.startVocabListeningPractice = function () {
    if (!currentChapterWords || !currentChapterWords.length) {
      alert('No words loaded in this chapter.');
      return;
    }
    ensureVocabListenView();
    if (typeof syncSpeedButtons === 'function') syncSpeedButtons();
    vListenWords = vListenShuffle ? shuffle(currentChapterWords) : currentChapterWords.slice();
    vListenIdx = 0;

    // Hide all standard views and show vocabListenView
    ['authView', 'homeView', 'poolView', 'setupView', 'studyView', 'cultureView', 'quizView', 'resultsView'].forEach(v => {
      const el = document.getElementById(v);
      if (el) el.classList.add('hidden');
    });
    document.getElementById('vocabListenView').classList.remove('hidden');
    window.scrollTo(0, 0);

    runVocabListenLoop();
  };

  window.toggleVocabListenPlay = function () {
    if (vListenPlaying) {
      stopAnyPlayback();
      const playBtn = document.getElementById('vListenPlayPauseBtn');
      const statusEl = document.getElementById('vListenStatus');
      if (playBtn) playBtn.textContent = '▶ Resume';
      if (statusEl) statusEl.textContent = 'Paused';
    } else {
      runVocabListenLoop();
    }
  };

  window.vListenNext = function () {
    if (!vListenWords.length) return;
    stopAnyPlayback();
    vListenIdx = (vListenIdx + 1) % vListenWords.length;
    runVocabListenLoop();
  };

  window.vListenPrev = function () {
    if (!vListenWords.length) return;
    stopAnyPlayback();
    vListenIdx = (vListenIdx - 1 + vListenWords.length) % vListenWords.length;
    runVocabListenLoop();
  };

  window.toggleVListenShuffle = function () {
    vListenShuffle = !vListenShuffle;
    const btn = document.getElementById('vListenShuffleBtn');
    if (btn) btn.textContent = vListenShuffle ? '🔀 Order: Shuffled' : '🔀 Order: List';
    if (currentChapterWords && currentChapterWords.length) {
      stopAnyPlayback();
      vListenWords = vListenShuffle ? shuffle(currentChapterWords) : currentChapterWords.slice();
      vListenIdx = 0;
      runVocabListenLoop();
    }
  };

  window.saveCurrentVListenWord = function () {
    const w = vListenWords[vListenIdx];
    if (!w || typeof toggleSaveWord !== 'function') return;
    toggleSaveWord({
      ko: w.ko,
      en: w.en,
      np: w.np,
      ch: currentChapterMeta ? currentChapterMeta.id : 0
    });
    updateVListenCardUI(true);
  };

  window.exitVocabListen = function () {
    stopAnyPlayback();
    const sec = document.getElementById('vocabListenView');
    if (sec) sec.classList.add('hidden');
    if (typeof openChapterSetup === 'function' && currentChapterMeta) {
      openChapterSetup(currentChapterMeta);
    } else if (typeof goHome === 'function') {
      goHome();
    }
  };

  // Ensure showView also hides vocabListenView & stops its loop when navigating elsewhere
  if (typeof window.showView === 'function') {
    const origShowView = window.showView;
    window.showView = function (id) {
      stopAnyPlayback();
      const vSec = document.getElementById('vocabListenView');
      if (vSec) vSec.classList.add('hidden');
      origShowView.apply(this, arguments);
    };
  }

  // --------------------------------------------------------------------------
  // 3. SETUP VIEW: REPLACE "START NOW" WITH TWO OPTIONS WHEN "WORD LIST" IS SELECTED
  // --------------------------------------------------------------------------
  function updateSetupActionButtons() {
    const setupView = document.getElementById('setupView');
    if (!setupView) return;
    const singleStartBtn = setupView.querySelector('button.btn.full[onclick="launchSession()"]');
    if (!singleStartBtn) return;

    let dualWrap = document.getElementById('wordListDualActions');
    if (!dualWrap) {
      dualWrap = document.createElement('div');
      dualWrap.id = 'wordListDualActions';
      dualWrap.className = 'wordlist-dual-actions hidden';
      dualWrap.innerHTML = `
        <button class="btn secondary full" onclick="launchSession()">📖 View All Words</button>
        <button class="btn full" onclick="startVocabListeningPractice()">🎧 Listening Practice</button>
      `;
      singleStartBtn.parentNode.insertBefore(dualWrap, singleStartBtn.nextSibling);
    }

    const isWordList = (typeof selectedMode !== 'undefined' && selectedMode === 'study');
    singleStartBtn.classList.toggle('hidden', isWordList);
    dualWrap.classList.toggle('hidden', !isWordList);
  }

  if (typeof window.selectMode === 'function') {
    const origSelectMode = window.selectMode;
    window.selectMode = function (mode) {
      origSelectMode.apply(this, arguments);
      updateSetupActionButtons();
    };
  }

  // Also add a quick "🎧 Listening Practice" button inside the Word List header bar
  function injectWordListHeaderShortcut() {
    const studyView = document.getElementById('studyView');
    if (!studyView) return;
    const backBtn = studyView.querySelector('button[onclick*="openChapterSetup"]');
    if (!backBtn || document.getElementById('studyViewListenShortcut')) return;

    const btnWrap = document.createElement('div');
    btnWrap.style.display = 'flex';
    btnWrap.style.gap = '8px';
    btnWrap.style.alignItems = 'center';

    const listenBtn = document.createElement('button');
    listenBtn.id = 'studyViewListenShortcut';
    listenBtn.className = 'audio-btn';
    listenBtn.style.padding = '6px 11px';
    listenBtn.textContent = '🎧 Listening Practice';
    listenBtn.onclick = () => startVocabListeningPractice();

    backBtn.parentNode.insertBefore(btnWrap, backBtn);
    btnWrap.appendChild(listenBtn);
    btnWrap.appendChild(backBtn);
  }

  // Initialize enhancements immediately (since custom.js loads at the end of <body>)
  ensureCornerTimerPill();
  syncCornerTimer();
  ensureVocabListenView();
  updateSetupActionButtons();
  injectWordListHeaderShortcut();
})();
