/* ==========================================================================
   EPS-TOPIK Master — Complete Extended UI & Behavior (custom-v2.js)
   Features:
   1. Home Screen: Replace "Random" with "Vocabulary" Hub:
      - All Words (Ch 1–60 with Verbs / Others split + verb-first phrase rule)
      - Quiz (All Ch 1–60, Verbs only, or Others only)
      - Listening Practice (with Repeat toggle; default = Change / Auto-Next)
   2. Header Search Icon (🔍) — opens instant Global Search modal across Ch 1–60
   3. My Own Words inside Saved Words (Bookmarks) — auto-translates via built-in
      translator (Korean ↔ English/Nepali) and saves directly into state.savedWords
   4. Resume Where You Left Off — remembers last index per chapter (Listening & Word List)
      and asks "Start from Start" vs "Resume from Word X" when reopening
   5. Natural Female Neural Audio (ko-KR-SunHiNeural) + Persistent Corner Timer
   ========================================================================== */

(function () {
  const PROGRESS_KEY = 'eps_topik_ch_progress_v1';
  let chProgress = {};
  try {
    chProgress = JSON.parse(localStorage.getItem(PROGRESS_KEY) || '{}') || {};
  } catch (e) {
    chProgress = {};
  }

  function saveChProgress(chId, mode, idx) {
    if (!chId || chId < 1) return;
    if (!chProgress[chId]) chProgress[chId] = {};
    chProgress[chId][mode] = Math.max(0, idx | 0);
    chProgress[chId].updatedAt = Date.now();
    try { localStorage.setItem(PROGRESS_KEY, JSON.stringify(chProgress)); } catch (e) {}
  }

  function getChProgress(chId, mode) {
    if (!chId || !chProgress[chId]) return 0;
    return Math.max(0, chProgress[chId][mode] || 0);
  }

  function clearChProgress(chId, mode) {
    if (!chId || !chProgress[chId]) return;
    delete chProgress[chId][mode];
    try { localStorage.setItem(PROGRESS_KEY, JSON.stringify(chProgress)); } catch (e) {}
  }

  // --------------------------------------------------------------------------
  // VERB vs OTHER CLASSIFIER (Multi-word phrases with a verb -> "verb")
  // --------------------------------------------------------------------------
  const VERB_END_RE = /(하다|되다|지다|시키다|받다|주다|나다|오다|가다|보다|먹다|마시다|자다|일어나다|입다|신다|쓰다|벗다|타다|내리다|걷다|뛰다|앉다|서다|눕다|닫다|열다|켜다|끄다|밀다|당기다|잡다|놓다|두다|넣다|빼다|꺼내다|올리다|담다|쌓다|묶다|풀다|조이다|깎다|자르다|뚫다|박다|갈다|닦다|쓸다|씻다|뿌리다|치다|불다|그치다|얼다|녹다|데우다|태우다|굽다|삶다|끓이다|볶다|튀기다|찌다|썰다|베다|따다|뽑다|캐다|심다|재다|세우다|깔다|파다|메우다|채우다|누르다|돌리다|흔들다|꺾다|부수다|고치다|만들다|찾다|배우다|가르치다|묻다|물어보다|알다|모르다|잊다|기억하다|살다|죽다|다치다|아프다|붓다|끼다|걸리다|넘어지다|떨어지다|부러지다|찢어지다|꼬이다|접히다|흐르다|새다|삐다|데다|숨쉬다|참다|맞다|틀리다|크다|작다|많다|적다|길다|짧다|넓다|좁다|높다|낮다|깊다|얕다|무겁다|가볍다|빠르다|느리다|맵다|달다|짜다|싱겁다|시다|덥다|춥다|따뜻하다|시원하다|차갑다|뜨겁다|좋다|나쁘다|예쁘다|귀엽다|멋있다|재미있다|맛있다|맛없다|어렵다|쉽다|바쁘다|한가하다|피곤하다|기쁘다|슬프다|즐겁다|심심하다|무섭다|다르다|같다|이다|아니다|있다|없다|계시다|주무시다|드시다|말씀하시다|편찮으시다|보내다|부치다|버리다|주워다|줍다|나르다|옮기다|실다|싣다|내다|기다리다|만나다|헤어지다|도와주다|드리다|뵙다|치우다|덮다|씌우다|감다|매다|풀다|잠그다|꽂다|떼다|대다|붙이다|지키다|어기다|막다|줄이다|늘리다|높이다|낮추다|살피다|다지다|고르다|비우다|정하다|떠나다|머무르다|묵다|지내다|쉬다|놀다|울다|웃다|화나다|남다|생기다|사라지다|오르다|떨어지다|줄다|늘다|이루다|맡기다|받치다|숙이다|굽히다|얹다|덜다|씹다|퉤|뱉다|피우다|위반하다|흔들리다|변하다|익다|붉다|시들다|썩다|살펴보다|다루다|휘다|깨지다|엉키다|젓다|펴다|바르다|칠하다|섞다|거두다|겪다|이끌다|따르다|믿다|아끼다|놀리다|부르다|추다|그리다|듣다|찍다|앓다|낳다|지나가다|찾아가다|건너가다|내려가다|내려오다|올라가다|올라오다|들어가다|들어오다|나가다|나오다|갈아타다|갈아입다|돌아가다|다녀오다|가져오다|가져가다|알아보다|끄다|키다)$/;

  function classifyPos(wordObj) {
    if (wordObj && (wordObj.pos === 'verb' || wordObj.pos === 'other')) {
      return wordObj.pos;
    }
    const ko = String((wordObj && wordObj.ko) || '').replace(/\([^)]*\)/g, '').trim();
    if (!ko) return 'other';
    // Split on spaces/slashes and check if ANY token ends like a Korean verb/adjective
    const parts = ko.split(/[\s/]+/).filter(Boolean);
    for (const p of parts) {
      if (VERB_END_RE.test(p)) return 'verb';
    }
    return 'other';
  }

  // --------------------------------------------------------------------------
  // GLOBAL WORD CACHE (Ch 1–60 loaded once, instant search & Vocab Hub)
  // --------------------------------------------------------------------------
  let allWordsCache = null;
  let allWordsPromise = null;

  async function loadAllWordsCh1To60() {
    if (allWordsCache && allWordsCache.length) return allWordsCache;
    if (allWordsPromise) return allWordsPromise;
    allWordsPromise = (async () => {
      const avail = (typeof chaptersData !== 'undefined' ? chaptersData : [])
        .filter(c => c.available && c.file && c.id >= 1 && c.id <= 60);
      const fetches = avail.map(async (meta) => {
        try {
          const res = await fetch(`./${meta.file}?t=${Date.now()}`, { cache: 'no-store' });
          if (!res.ok) return [];
          const d = await res.json();
          return (d.words || []).map(w => ({
            ...w,
            ch: meta.id,
            pos: classifyPos(w)
          }));
        } catch (e) {
          return [];
        }
      });
      const chunks = await Promise.all(fetches);
      allWordsCache = chunks.flat();
      return allWordsCache;
    })();
    return allWordsPromise;
  }

  // --------------------------------------------------------------------------
  // 0. NATURAL FEMALE NEURAL AUDIO ENGINE (REPO MP3 + PRELOADED)
  // --------------------------------------------------------------------------
  let audioManifest = null;
  let manifestPromise = null;
  let repoActiveAudio = null;
  let repoActiveResolve = null;
  let preloadedAudioMap = {};
  let repoStopFlag = false;
  let culturePlayToken = 0;

  function isAudioStopped() {
    return repoStopFlag || (typeof stopRequested !== 'undefined' && !!stopRequested);
  }

  function cleanKoForAudio(text) {
    if (!text) return '';
    return String(text).replace(/\s*\([^)]*\)/g, '').trim() || String(text).trim();
  }

  function loadAudioManifest() {
    if (audioManifest) return Promise.resolve(audioManifest);
    if (manifestPromise) return manifestPromise;
    manifestPromise = fetch('./audio/manifest.json?t=' + Date.now(), { cache: 'no-store' })
      .then(res => (res.ok ? res.json() : null))
      .then(data => {
        audioManifest = data || { words: {}, culture: {} };
        return audioManifest;
      })
      .catch(() => {
        audioManifest = { words: {}, culture: {} };
        return audioManifest;
      });
    return manifestPromise;
  }
  loadAudioManifest();

  function preloadRepoMp3(relUrl) {
    if (!relUrl) return;
    const key = relUrl.replace(/^\.\//, '');
    if (preloadedAudioMap[key]) return;
    try {
      const a = new Audio('./' + key);
      a.preload = 'auto';
      preloadedAudioMap[key] = a;
    } catch (e) {}
  }

  function cleanupRepoAudioElement() {
    if (repoActiveAudio) {
      try {
        repoActiveAudio.onended = null;
        repoActiveAudio.onerror = null;
        repoActiveAudio.pause();
        repoActiveAudio.currentTime = 0;
      } catch (e) {}
      repoActiveAudio = null;
    }
    if (repoActiveResolve) {
      try { repoActiveResolve(false); } catch (e) {}
      repoActiveResolve = null;
    }
  }

  function stopRepoAudio() {
    repoStopFlag = true;
    culturePlayToken++;
    cleanupRepoAudioElement();
    if ('speechSynthesis' in window) {
      try { window.speechSynthesis.cancel(); } catch (e) {}
    }
  }

  function mapNaturalRate(uiSpeed) {
    return getEffectivePlaybackRate(uiSpeed);
  }

  function playRepoMp3(relUrl, rate) {
    return new Promise((resolve) => {
      if (isAudioStopped()) return resolve(false);
      cleanupRepoAudioElement();
      repoActiveResolve = resolve;
      try {
        const key = relUrl.replace(/^\.\//, '');
        const audio = preloadedAudioMap[key] || new Audio('./' + key);
        delete preloadedAudioMap[key];
        const effectiveRate = mapNaturalRate(rate);
        audio.defaultPlaybackRate = effectiveRate;
        audio.playbackRate = effectiveRate;
        audio.onloadedmetadata = () => { audio.playbackRate = effectiveRate; };
        audio.onplaying = () => { audio.playbackRate = effectiveRate; };
        audio.onended = () => { repoActiveAudio = null; repoActiveResolve = null; resolve(true); };
        audio.onerror = () => { repoActiveAudio = null; repoActiveResolve = null; resolve(false); };
        repoActiveAudio = audio;
        const p = audio.play();
        if (p !== undefined) p.catch(() => { repoActiveAudio = null; repoActiveResolve = null; resolve(false); });
      } catch (e) {
        repoActiveResolve = null;
        resolve(false);
      }
    });
  }

  const origHardStopAudio = window.hardStopAudio;
  window.hardStopAudio = function () {
    stopRepoAudio();
    if (typeof stopRequested !== 'undefined') { try { stopRequested = true; } catch (e) {} }
    if (typeof origHardStopAudio === 'function') origHardStopAudio.apply(this, arguments);
  };
  const origRequestStopAudio = window.requestStopAudio;
  window.requestStopAudio = function () {
    stopRepoAudio();
    if (typeof stopRequested !== 'undefined') { try { stopRequested = true; } catch (e) {} }
    if (typeof origRequestStopAudio === 'function') origRequestStopAudio.apply(this, arguments);
  };

  const origSpeakWordWithFallback = window.speakWordWithFallback;
  window.speakWordWithFallback = async function (word, rate) {
    repoStopFlag = false;
    const cleanWord = cleanKoForAudio(word);
    if (!cleanWord) return;
    const effectiveRate = rate || (typeof state !== 'undefined' && state.speed) || 0.65;
    const manifest = await loadAudioManifest();
    const relPath = manifest && manifest.words && manifest.words[cleanWord];
    if (relPath && !isAudioStopped()) {
      const ok = await playRepoMp3(relPath, effectiveRate);
      if (ok) return;
    }
    if (!isAudioStopped() && typeof origSpeakWordWithFallback === 'function') {
      await origSpeakWordWithFallback(cleanWord, effectiveRate);
    }
  };

  function getChapterCultureMp3Paths(manifest, chId) {
    if (!manifest || !manifest.culture || !chId) return [];
    const prefix = 'ch' + String(chId).padStart(2, '0') + '_s';
    return Object.keys(manifest.culture).filter(k => k.startsWith(prefix)).sort().map(k => manifest.culture[k]);
  }

  function playTimedExternalTts(text, rate) {
    return new Promise((resolve) => {
      if (isAudioStopped()) return resolve(false);
      let settled = false;
      let audio = null;
      const done = (ok) => {
        if (settled) return;
        settled = true;
        clearTimeout(guard);
        if (audio) { try { audio.onended = null; audio.onerror = null; audio.pause(); } catch (e) {} }
        resolve(ok);
      };
      const guard = setTimeout(() => done(false), Math.min(20000, Math.max(4500, text.length * 160)));
      try {
        const url = `https://translate.google.com/translate_tts?ie=UTF-8&tl=ko&client=tw-ob&q=${encodeURIComponent(text)}`;
        audio = new Audio(url);
        audio.playbackRate = Math.min(1.05, Math.max(0.75, rate));
        audio.onended = () => done(true);
        audio.onerror = () => done(false);
        const p = audio.play();
        if (p !== undefined) p.catch(() => done(false));
      } catch (e) { done(false); }
    });
  }

  async function speakFullKoreanSentence(sentenceText, directRelPath, nextRelPath, rate) {
    const cleanSent = String(sentenceText || '').trim();
    if (!cleanSent && !directRelPath) return;
    if (nextRelPath) preloadRepoMp3(nextRelPath);
    if (directRelPath && !isAudioStopped()) {
      const ok = await playRepoMp3(directRelPath, rate);
      if (ok) return;
    }
    if (isAudioStopped() || !cleanSent) return;
    const chunks = cleanSent.length <= 160 ? [cleanSent] : (cleanSent.match(/[^,]+,?|[^,]+$/g) || [cleanSent]);
    for (const chunk of chunks) {
      if (isAudioStopped()) break;
      if (chunk.trim()) await playTimedExternalTts(chunk.trim(), mapNaturalRate(rate));
    }
  }

  // Pure live Munhwa (문화) translator: bypasses static lookups, works for Ch 1-60
  window.liveTranslateKoreanWord = async function (cleanWord) {
    const stem = String(cleanWord || '').trim();
    if (!stem) return { ko: '', en: '', np: '' };
    const ov = CUSTOM_OVERRIDES[stem];
    if (ov) {
      return { ko: stem, en: ov.en || '', np: ov.np || '' };
    }
    const [en, np] = await Promise.all([
      translateTextAny(stem, 'en', 'ko'),
      lazyTranslateKoToNp(stem)
    ]);
    return { ko: stem, en: en || '', np: np || '' };
  };

  function collectCultureSentencesFallback() {
    const nodes = Array.from(document.querySelectorAll('#cultureBodyContainer .culture-sentence, #cultureBodyContainer .munhwa-para-box'));
    return nodes.map((el, idx) => ({
      id: el.id || ('culture_p_' + idx),
      text: (el.textContent || '').trim()
    })).filter(item => item.text.length > 0);
  }

  function speakKoreanDeviceFallback(text, rate) {
    return new Promise((resolve) => {
      if (!text || !('speechSynthesis' in window)) return resolve(false);
      try {
        let settled = false;
        const done = (ok) => {
          if (settled) return;
          settled = true;
          clearTimeout(guard);
          resolve(ok);
        };
        const u = new SpeechSynthesisUtterance(text);
        u.lang = 'ko-KR';
        const voices = (window.speechSynthesis.getVoices && window.speechSynthesis.getVoices()) || [];
        const koVoice = voices.find(v => v.lang && v.lang.toLowerCase().startsWith('ko'));
        if (koVoice) u.voice = koVoice;
        u.rate = Math.min(1.1, Math.max(0.7, rate || 0.9));
        const guard = setTimeout(() => done(false), Math.min(18000, Math.max(4000, text.length * 140)));
        u.onend = () => done(true);
        u.onerror = () => done(false);
        window.speechSynthesis.speak(u);
      } catch (e) {
        resolve(false);
      }
    });
  }

  let lastCultureIdx = 0;

  const SPEED_BASELINE = 0.96;
  function normalizeSpeedPreset(rate) {
    const r = parseFloat(rate);
    if (r <= 0.6) return 0.5;
    if (r >= 1.25) return 1.5;
    return 1;
  }
  function getEffectivePlaybackRate(preset) {
    const p = normalizeSpeedPreset(preset);
    if (p === 0.5) return SPEED_BASELINE * 0.7;
    if (p === 1.5) return SPEED_BASELINE * 1.3;
    return SPEED_BASELINE;
  }

  function getWordPauseMs(uiSpeed) {
    if (uiSpeed <= 0.5) return 520;
    if (uiSpeed <= 0.65) return 380;
    return 260;
  }

  function getClausePauseMs(uiSpeed, isSentenceEnd) {
    if (isSentenceEnd) {
      if (uiSpeed <= 0.5) return 460;
      if (uiSpeed <= 0.65) return 340;
      return 240;
    }
    if (uiSpeed <= 0.5) return 360;
    if (uiSpeed <= 0.65) return 260;
    return 180;
  }

  function mapPacedDeviceRate(uiSpeed) {
    return getEffectivePlaybackRate(uiSpeed);
  }

  window.speakCulturePassage = async function (overrideRate) {
    let list = (Array.isArray(window.cultureSentencesList) && window.cultureSentencesList.length)
      ? window.cultureSentencesList
      : ((typeof cultureSentencesList !== 'undefined' && Array.isArray(cultureSentencesList) && cultureSentencesList.length)
          ? cultureSentencesList
          : collectCultureSentencesFallback());
    if (!list || !list.length) return;

    // If already speaking, clicking Listen acts as Stop
    if (!isAudioStopped() && (('speechSynthesis' in window && window.speechSynthesis.speaking) || repoActiveAudio)) {
      window.hardStopAudio();
      return;
    }

    // Start from highlighted/selected paragraph if present, else remembered position
    let startIdx = 0;
    const selectedEl = document.querySelector('#cultureBodyContainer .selected-para, #cultureBodyContainer .speaking-now');
    if (selectedEl && selectedEl.id) {
      const found = list.findIndex(item => item && item.id === selectedEl.id);
      if (found >= 0) startIdx = found;
    } else if (lastCultureIdx > 0 && lastCultureIdx < list.length) {
      startIdx = lastCultureIdx;
    }

    window.hardStopAudio();
    repoStopFlag = false;
    if (typeof stopRequested !== 'undefined') { try { stopRequested = false; } catch (e) {} }
    const token = ++culturePlayToken;
    const rate = overrideRate || (typeof state !== 'undefined' && state.speed) || 0.65;
    if (typeof setListenHighlight === 'function') setListenHighlight(true);

    const manifest = await loadAudioManifest();
    const chId = (typeof currentChapterMeta !== 'undefined' && currentChapterMeta) ? currentChapterMeta.id : 0;
    const chapterMp3s = getChapterCultureMp3Paths(manifest, chId);

    for (let i = startIdx; i < list.length; i++) {
      if (isAudioStopped() || token !== culturePlayToken) break;
      lastCultureIdx = i;
      const item = list[i];
      document.querySelectorAll('.culture-sentence.speaking-now, .munhwa-para-box.speaking-now').forEach(el => el.classList.remove('speaking-now'));
      const el = item && item.id ? document.getElementById(item.id) : null;
      if (el) {
        el.classList.add('speaking-now');
        el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }

      const sentenceText = (item && item.text) || '';
      const mp3Path = chapterMp3s[i] || '';
      const nextMp3Path = chapterMp3s[i + 1] || '';
      if (nextMp3Path) preloadRepoMp3(nextMp3Path);

      let played = false;
      if (mp3Path && !isAudioStopped()) {
        played = await playRepoMp3(mp3Path, rate);
      }
      if (!played && !isAudioStopped() && sentenceText) {
        const sentences = sentenceText.match(/[^.!?]+[.!?]+["”’']?|[^.!?]+$/g) || [sentenceText];
        const devRate = mapPacedDeviceRate(rate);
        for (let s = 0; s < sentences.length; s++) {
          if (isAudioStopped() || token !== culturePlayToken) break;
          const sent = sentences[s].trim();
          if (!sent) continue;
          const clauses = sent.split(/([,،·…]+)/).filter(p => p && p.trim());
          for (let c = 0; c < clauses.length; c++) {
            if (isAudioStopped() || token !== culturePlayToken) break;
            const cl = clauses[c].trim();
            if (/^[,،·…]+$/.test(cl)) {
              if (typeof waitMs === 'function') await waitMs(280);
              continue;
            }
            let ok = await speakKoreanDeviceFallback(cl, devRate);
            if (!ok && !isAudioStopped()) {
              await playTimedExternalTts(cl, devRate);
            }
            if (isAudioStopped() || token !== culturePlayToken) break;
            const nextCl = clauses[c + 1] ? clauses[c + 1].trim() : '';
            if (/^[,،·…]+$/.test(nextCl)) {
              if (typeof waitMs === 'function') await waitMs(280);
            }
          }
          if (s < sentences.length - 1 && typeof waitMs === 'function') {
            await waitMs(520);
          }
        }
        played = true;
      }

      if (isAudioStopped() || token !== culturePlayToken) break;
      if (typeof waitMs === 'function') await waitMs(650);
    }

    if (token === culturePlayToken && !isAudioStopped()) {
      lastCultureIdx = 0;
    }
    document.querySelectorAll('.culture-sentence.speaking-now, .munhwa-para-box.speaking-now').forEach(el => el.classList.remove('speaking-now'));
    if (token === culturePlayToken && typeof setListenHighlight === 'function') setListenHighlight(false);
  };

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
    const active = (typeof timerRunning !== 'undefined' && timerRunning) || (typeof timerElapsedSecs !== 'undefined' && timerElapsedSecs > 0);
    if (!active) { pill.classList.add('hidden'); return; }
    pill.classList.remove('hidden');
    pill.classList.toggle('paused', !timerRunning);
    timeEl.textContent = mainDisp.textContent || '00:00';
    if (tagEl) tagEl.textContent = (typeof timerGoalMins !== 'undefined' && timerGoalMins > 0) ? `${timerGoalMins}m` : '';
    if (btnEl) btnEl.textContent = timerRunning ? '⏸' : '▶';
  }

  ['updateTimerDisplay', 'toggleTimer', 'resetTimer'].forEach(fn => {
    if (typeof window[fn] === 'function') {
      const orig = window[fn];
      window[fn] = function () { orig.apply(this, arguments); syncCornerTimer(); };
    }
  });

  // --------------------------------------------------------------------------
  // 2. HEADER SEARCH ICON (🔍) — GLOBAL SEARCH ACROSS CH 1–60
  // --------------------------------------------------------------------------
  function injectHeaderSearchIcon() {
    const controls = document.querySelector('header .controls-row');
    if (!controls || document.getElementById('globalSearchIconBtn')) return;
    const btn = document.createElement('button');
    btn.id = 'globalSearchIconBtn';
    btn.className = 'header-search-icon-btn';
    btn.title = 'Search vocabulary (Ch 1–60)';
    btn.setAttribute('aria-label', 'Search all vocabulary');
    btn.textContent = '🔍';
    btn.onclick = openGlobalSearchModal;
    controls.insertBefore(btn, controls.firstChild);
  }

  function ensureGlobalSearchModal() {
    let overlay = document.getElementById('globalSearchOverlay');
    if (overlay) return overlay;
    overlay = document.createElement('div');
    overlay.id = 'globalSearchOverlay';
    overlay.className = 'gsearch-overlay hidden';
    overlay.innerHTML = `
      <div class="gsearch-modal" onclick="event.stopPropagation()">
        <div class="gsearch-head">
          <strong style="font-size:16px;">🔍 Search All Vocabulary (Ch 1–60)</strong>
          <button class="pill-btn" style="background:var(--card-2); color:#fff;" onclick="closeGlobalSearchModal()">✕ Close</button>
        </div>
        <input type="text" id="globalSearchInput" class="gsearch-input" placeholder="Type Korean, English, or Nepali word..." oninput="renderGlobalSearchResults()" />
        <div id="globalSearchMeta" style="font-size:12px; color:var(--muted); margin-bottom:6px;"></div>
        <div id="globalSearchResults" class="gsearch-results"></div>
      </div>
    `;
    overlay.onclick = closeGlobalSearchModal;
    document.body.appendChild(overlay);
    return overlay;
  }

  window.openGlobalSearchModal = async function () {
    const overlay = ensureGlobalSearchModal();
    overlay.classList.remove('hidden');
    const input = document.getElementById('globalSearchInput');
    const meta = document.getElementById('globalSearchMeta');
    const resBox = document.getElementById('globalSearchResults');
    if (meta) meta.textContent = 'Loading chapters 1–60...';
    if (resBox && !allWordsCache) resBox.innerHTML = '<div style="padding:14px; color:var(--muted); font-size:13px;">Loading vocabulary index...</div>';
    if (input) setTimeout(() => input.focus(), 50);
    await loadAllWordsCh1To60();
    renderGlobalSearchResults();
  };

  window.closeGlobalSearchModal = function () {
    const overlay = document.getElementById('globalSearchOverlay');
    if (overlay) overlay.classList.add('hidden');
  };

  window.renderGlobalSearchResults = function () {
    const input = document.getElementById('globalSearchInput');
    const meta = document.getElementById('globalSearchMeta');
    const box = document.getElementById('globalSearchResults');
    if (!input || !box) return;
    const q = input.value.trim().toLowerCase();
    const list = allWordsCache || [];
    const custom = Object.values((typeof state !== 'undefined' && state.savedWords) || {});

    const combined = [...list];
    const seen = new Set(combined.map(w => w.ko));
    custom.forEach(w => { if (!seen.has(w.ko)) combined.push(w); });

    const matches = !q
      ? combined.slice(0, 40)
      : combined.filter(w =>
          (w.ko || '').toLowerCase().includes(q) ||
          (w.en || '').toLowerCase().includes(q) ||
          (w.np || '').toLowerCase().includes(q)
        ).slice(0, 80);

    if (meta) {
      meta.textContent = q
        ? `Showing ${matches.length} match${matches.length === 1 ? '' : 'es'} across ${combined.length} words`
        : `Ready across ${combined.length} words (showing first ${matches.length})`;
    }

    if (!matches.length) {
      box.innerHTML = '<div style="padding:16px; color:var(--muted); font-size:14px;">No matching words found.</div>';
      return;
    }

    box.innerHTML = matches.map(w => {
      const m = (typeof formatMeaning === 'function') ? formatMeaning(w) : { main: w.en || '', sub: w.np || '' };
      const isSaved = !!(state && state.savedWords && state.savedWords[w.ko]);
      const enc = encodeURIComponent(JSON.stringify({ ko: w.ko, en: w.en || '', np: w.np || '', ch: w.ch || 0 }));
      const chTag = w.ch ? `Ch ${w.ch}` : 'My Word';
      return `
        <div class="gsearch-item">
          <div>
            <div style="font-size:17px; font-weight:700;">
              ${w.ko}
              <span class="gsearch-ch-pill">${chTag}</span>
            </div>
            <div style="font-size:13px; color:var(--muted); margin-top:2px;">${m.main}${m.sub ? ' · ' + m.sub : ''}</div>
          </div>
          <div style="display:flex; gap:6px; align-items:center;">
            <button class="audio-btn" style="padding:5px 9px;" onclick="speakText('${w.ko.replace(/'/g, "\\'")}')">🔊</button>
            <button class="star-btn ${isSaved ? 'saved' : ''}" data-star-ko="${w.ko.replace(/"/g, '&quot;')}" onclick="toggleSaveFromEncoded(event, '${enc}')">${isSaved ? '★' : '☆'}</button>
          </div>
        </div>
      `;
    }).join('');
  };

  // --------------------------------------------------------------------------
  // 3. RESUME OR START FROM BEGINNING PROMPT
  // --------------------------------------------------------------------------
  function ensureResumeModal() {
    let overlay = document.getElementById('resumePromptOverlay');
    if (overlay) return overlay;
    overlay = document.createElement('div');
    overlay.id = 'resumePromptOverlay';
    overlay.className = 'gsearch-overlay hidden';
    overlay.style.alignItems = 'center';
    overlay.innerHTML = `
      <div class="resume-modal" onclick="event.stopPropagation()">
        <h3 style="margin:0 0 8px; font-size:19px;" id="resumeModalTitle">Resume Chapter?</h3>
        <p style="margin:0 0 16px; font-size:14px; color:var(--muted);" id="resumeModalText"></p>
        <div style="display:grid; grid-template-columns:1fr 1fr; gap:10px;">
          <button class="btn secondary full" id="resumeStartOverBtn">↻ Start Over</button>
          <button class="btn full" id="resumeContinueBtn">▶ Resume</button>
        </div>
      </div>
    `;
    overlay.onclick = () => overlay.classList.add('hidden');
    document.body.appendChild(overlay);
    return overlay;
  }

  function promptResumeOrRestart(title, message, onRestart, onResume) {
    const overlay = ensureResumeModal();
    document.getElementById('resumeModalTitle').textContent = title;
    document.getElementById('resumeModalText').textContent = message;
    const startBtn = document.getElementById('resumeStartOverBtn');
    const contBtn = document.getElementById('resumeContinueBtn');
    startBtn.onclick = () => { overlay.classList.add('hidden'); onRestart(); };
    contBtn.onclick = () => { overlay.classList.add('hidden'); onResume(); };
    overlay.classList.remove('hidden');
  }

  // --------------------------------------------------------------------------
  // 4. MY OWN WORDS (ADD & AUTO-TRANSLATE) INSIDE SAVED WORDS / BOOKMARKS
  // --------------------------------------------------------------------------
  let pendingCustomTranslation = null;

  function injectAddCustomWordUI() {
    const poolView = document.getElementById('poolView');
    if (!poolView || document.getElementById('addCustomWordBox')) return;
    const card = poolView.querySelector('.card');
    if (!card) return;
    const box = document.createElement('div');
    box.id = 'addCustomWordBox';
    box.className = 'add-custom-word-card hidden';
    box.innerHTML = `
      <div style="font-size:13px; font-weight:700; color:var(--accent); margin-bottom:8px;">
        ➕ Add Your Own Word (Auto-Translate to Korean)
      </div>
      <div class="add-custom-word-row">
        <input type="text" id="customWordInput" class="auth-input" style="margin-bottom:0;" placeholder="Enter Nepali, English, or Korean word..." />
        <button class="btn" style="padding:10px 14px; font-size:13px;" id="translateCustomWordBtn" onclick="translateCustomWord()">Translate</button>
      </div>
      <div id="customWordPreview" class="add-custom-preview hidden"></div>
    `;
    const wordsContainer = document.getElementById('poolWordsContainer');
    card.insertBefore(box, wordsContainer);
  }

  // House Rulebook: curated overrides for tricky / polysemous EPS-TOPIK words
  const CUSTOM_OVERRIDES = {
    '관심': { en: 'interest / attention', np: 'चासो' },
    '이자': { en: 'interest (on money)', np: 'ब्याज' },
    '다리': { en: 'leg / bridge', np: 'खुट्टा / पुल' },
    '확신하다': { en: 'to be sure / certain', np: 'निश्चित गर्नु / पक्का हुनु' },
    '배': { en: 'stomach / ship / pear', np: 'पेट / पानीजहाज / नासपाती' },
    '눈': { en: 'eye / snow', np: 'आँखा / हिउँ' },
    '말': { en: 'word / language / horse', np: 'शब्द / भाषा / घोडा' },
    '차': { en: 'car / tea', np: 'गाडी / चिया' },
    '사과': { en: 'apple / apology', np: 'स्याउ / माफी' }
  };

  const NP_CACHE_KEY = 'eps_topik_np_cache_v4';
  const NP_CACHE_MAX = 1500;
  let npCache = {};
  try {
    const rawCache = JSON.parse(localStorage.getItem(NP_CACHE_KEY) || '{}');
    if (rawCache && typeof rawCache === 'object') npCache = rawCache;
  } catch (e) {
    npCache = {};
  }

  function isBadTranslation(str) {
    if (!str) return true;
    const up = String(str).toUpperCase();
    return (
      up.includes('PLEASE SELECT TWO DISTINCT LANGUAGES') ||
      up.includes('MYMEMORY WARNING') ||
      up.includes('INVALID LANGUAGE PAIR') ||
      up.includes('QUERY LENGTH LIMIT')
    );
  }

  function detectSourceLang(text) {
    if (/[\uAC00-\uD7AF\u1100-\u11FF\u3130-\u318F]/.test(text)) return 'ko';
    if (/[\u0900-\u097F]/.test(text)) return 'ne';
    return 'en';
  }

  function getCachedNp(ko) {
    const key = String(ko || '').trim();
    if (!key) return '';
    if (CUSTOM_OVERRIDES[key] && CUSTOM_OVERRIDES[key].np) return CUSTOM_OVERRIDES[key].np;
    const entry = npCache[key];
    if (!entry) return '';
    const val = typeof entry === 'string' ? entry : entry.np;
    if (!val || isBadTranslation(val)) return '';
    npCache[key] = { np: val, ts: Date.now() };
    return val;
  }

  function setCachedNp(ko, np) {
    const key = String(ko || '').trim();
    const val = String(np || '').trim();
    if (!key || !val || isBadTranslation(val)) return;
    if (CUSTOM_OVERRIDES[key] && CUSTOM_OVERRIDES[key].np) return;
    npCache[key] = { np: val, ts: Date.now() };
    const keys = Object.keys(npCache);
    if (keys.length > NP_CACHE_MAX) {
      keys.sort((a, b) => ((npCache[a] && npCache[a].ts) || 0) - ((npCache[b] && npCache[b].ts) || 0));
      const excess = keys.length - NP_CACHE_MAX;
      for (let i = 0; i < excess; i++) delete npCache[keys[i]];
    }
    try { localStorage.setItem(NP_CACHE_KEY, JSON.stringify(npCache)); } catch (e) {}
  }

  window.clearNpCache = function () {
    npCache = {};
    try { localStorage.removeItem(NP_CACHE_KEY); } catch (e) {}
    if (typeof renderVocabAllWordsList === 'function') renderVocabAllWordsList();
    if (typeof renderGlobalSearchResults === 'function') renderGlobalSearchResults();
    alert('Nepali translation cache cleared (bookmarks & overrides kept).');
  };

  const inflightNpMap = new Map();
  async function lazyTranslateKoToNp(ko) {
    const key = String(ko || '').trim();
    if (!key) return '';
    const cached = getCachedNp(key);
    if (cached) return cached;
    if (inflightNpMap.has(key)) return inflightNpMap.get(key);
    const promise = (async () => {
      const translated = await translateTextAny(key, 'ne', 'ko');
      if (translated && !isBadTranslation(translated)) {
        setCachedNp(key, translated);
        return translated;
      }
      return '';
    })().finally(() => inflightNpMap.delete(key));
    inflightNpMap.set(key, promise);
    return promise;
  }

  async function translateTextAny(text, targetLang, forcedSourceLang) {
    const clean = (text || '').trim();
    if (!clean) return '';
    const srcLang = forcedSourceLang || detectSourceLang(clean);
    if (srcLang === targetLang) return clean;

    try {
      const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=${srcLang}&tl=${targetLang}&dt=t&q=${encodeURIComponent(clean)}`;
      const res = await fetch(url);
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data) && Array.isArray(data[0])) {
          const joined = data[0].map(s => (s && s[0]) ? s[0] : '').join('').trim();
          if (joined && !isBadTranslation(joined)) return joined;
        }
      }
    } catch (e) {}

    if (srcLang !== targetLang) {
      try {
        const url2 = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(clean)}&langpair=${srcLang}|${targetLang}`;
        const res2 = await fetch(url2);
        if (res2.ok) {
          const d2 = await res2.json();
          const t = d2 && d2.responseData && d2.responseData.translatedText;
          if (t && !isBadTranslation(t)) return t.trim();
        }
      } catch (e) {}
    }
    return '';
  }

  window.translateCustomWord = async function () {
    const input = document.getElementById('customWordInput');
    const preview = document.getElementById('customWordPreview');
    const btn = document.getElementById('translateCustomWordBtn');
    const raw = (input && input.value.trim()) || '';
    if (!raw || !preview) return;

    if (btn) { btn.disabled = true; btn.textContent = 'Translating...'; }
    preview.classList.remove('hidden');
    preview.innerHTML = 'Translating...';

    const srcLang = detectSourceLang(raw);
    const hasHangul = srcLang === 'ko';
    const override = CUSTOM_OVERRIDES[raw];

    let ko, en, np;
    if (override) {
      ko = raw;
      en = override.en;
      np = override.np;
    } else {
      [ko, en, np] = await Promise.all([
        hasHangul ? Promise.resolve(raw) : translateTextAny(raw, 'ko', srcLang),
        translateTextAny(raw, 'en', srcLang),
        translateTextAny(raw, 'ne', srcLang)
      ]);
      if (ko && np && !isBadTranslation(np)) setCachedNp(ko, np);
    }

    pendingCustomTranslation = {
      ko: (ko && !isBadTranslation(ko)) ? ko : raw,
      en: (en && !isBadTranslation(en)) ? en : '',
      np: (np && !isBadTranslation(np)) ? np : '',
      ch: 0,
      pos: classifyPos({ ko: (ko && !isBadTranslation(ko)) ? ko : raw }),
      custom: true
    };

    if (btn) { btn.disabled = false; btn.textContent = 'Translate'; }
    preview.innerHTML = `
      <div style="display:flex; justify-content:space-between; align-items:center; gap:10px; flex-wrap:wrap;">
        <div>
          <div style="font-size:18px; font-weight:800; color:#fff;">${pendingCustomTranslation.ko}</div>
          <div style="font-size:13px; color:var(--muted); margin-top:2px;">${pendingCustomTranslation.en} · ${pendingCustomTranslation.np}</div>
        </div>
        <div style="display:flex; gap:6px;">
          <button class="audio-btn" onclick="speakText('${pendingCustomTranslation.ko.replace(/'/g, "\'")}')">🔊</button>
          <button class="btn" style="padding:8px 14px; font-size:13px;" onclick="savePendingCustomWord()">★ Save Word</button>
        </div>
      </div>
    `;
  };

  window.savePendingCustomWord = function () {
    if (!pendingCustomTranslation || !pendingCustomTranslation.ko) return;
    const key = pendingCustomTranslation.ko.trim();
    state.savedWords[key] = { ...pendingCustomTranslation, ko: key };
    saveState();
    const input = document.getElementById('customWordInput');
    const preview = document.getElementById('customWordPreview');
    if (input) input.value = '';
    if (preview) {
      preview.innerHTML = `<span style="color:#4ade80; font-weight:700;">✅ Saved "${key}" to your bookmarks!</span>`;
    }
    pendingCustomTranslation = null;
    if (typeof renderPoolWordsList === 'function') renderPoolWordsList();
    const sub = document.getElementById('poolSubtext');
    if (sub) {
      const cnt = Object.keys(state.savedWords).length;
      sub.textContent = `${cnt} word${cnt === 1 ? '' : 's'} in this list. Choose to view them or take a quiz.`;
    }
  };

  if (typeof window.openPoolView === 'function') {
    const origOpenPoolView = window.openPoolView;
    window.openPoolView = function (type) {
      origOpenPoolView.apply(this, arguments);
      injectAddCustomWordUI();
      const box = document.getElementById('addCustomWordBox');
      if (box) box.classList.toggle('hidden', type !== 'saved');
    };
  }

  // --------------------------------------------------------------------------
  // 5. HANDS-FREE LISTENING PRACTICE (WITH REPEAT TOGGLE, DEFAULT = CHANGE)
  // --------------------------------------------------------------------------
  let vListenWords = [];
  let vListenIdx = 0;
  let vListenPlaying = false;
  let vListenToken = 0;
  let vListenShuffle = false;
  let vListenRepeatSingle = false; // DEFAULT: false ("Change" / auto-advance to next word)
  let vListenSource = 'chapter'; // 'chapter' | 'vocab'
  let vListenChId = 0;

  function ensureVocabListenView() {
    let sec = document.getElementById('vocabListenView');
    if (!sec) {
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
              <button class="audio-btn vlisten-repeat-btn" id="vListenRepeatBtn" onclick="toggleVListenRepeat()">🔁 Change</button>
              <button class="audio-btn" id="vListenSaveBtn" onclick="saveCurrentVListenWord()">☆ Save</button>
              <button class="audio-btn" id="vListenShuffleBtn" onclick="toggleVListenShuffle()">🔀 Order: List</button>
            </div>
          </div>
        </div>
      `;
      container.appendChild(sec);
    }
    return sec;
  }

  window.toggleVListenRepeat = function () {
    vListenRepeatSingle = !vListenRepeatSingle;
    const btn = document.getElementById('vListenRepeatBtn');
    if (btn) {
      btn.classList.toggle('repeat-on', vListenRepeatSingle);
      btn.textContent = vListenRepeatSingle ? '🔂 Repeat: ON' : '🔁 Change';
    }
  };

  function stopAnyPlayback() {
    vListenPlaying = false;
    vListenToken++;
    if (typeof hardStopAudio === 'function') hardStopAudio();
  }

  function speakMeaningEnglishOrNepali(wordObj, rate) {
    return new Promise((resolve) => {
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
          return;
        } catch (e) {}
      }
      resolve();
    });
  }

  function setRepDots(step) {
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
    const chNum = w.ch || (currentChapterMeta ? currentChapterMeta.id : 0);
    document.getElementById('vListenBadge').textContent = vListenSource === 'vocab'
      ? `Vocabulary${chNum ? ' · Ch ' + chNum : ''} · Listening`
      : `Ch ${chNum} · Listening Practice`;
    document.getElementById('vListenCounter').textContent = `${vListenIdx + 1} / ${vListenWords.length}`;
    document.getElementById('vListenProgress').style.width = `${((vListenIdx + 1) / vListenWords.length) * 100}%`;
    document.getElementById('vListenKo').textContent = w.ko;

    const m = (typeof formatMeaning === 'function') ? formatMeaning(w) : { main: w.en || '', sub: w.np || '' };
    document.getElementById('vListenMeanMain').textContent = m.main || w.en || '';
    const subEl = document.getElementById('vListenMeanSub');
    subEl.textContent = m.sub || '';
    subEl.classList.toggle('hidden', !m.sub);
    document.getElementById('vListenMeaningBox').classList.toggle('dimmed', !revealMeaning);

    const isSaved = !!(state && state.savedWords && state.savedWords[w.ko.trim()]);
    const saveBtn = document.getElementById('vListenSaveBtn');
    if (saveBtn) {
      saveBtn.textContent = isSaved ? '★ Saved' : '☆ Save';
      saveBtn.style.borderColor = isSaved ? 'var(--accent)' : '';
    }
    const repBtn = document.getElementById('vListenRepeatBtn');
    if (repBtn) {
      repBtn.classList.toggle('repeat-on', vListenRepeatSingle);
      repBtn.textContent = vListenRepeatSingle ? '🔂 Repeat: ON' : '🔁 Change';
    }
  }

  async function runVocabListenLoop() {
    if (!vListenWords.length) return;
    if (typeof hardStopAudio === 'function') hardStopAudio();
    repoStopFlag = false;
    if (typeof stopRequested !== 'undefined') { try { stopRequested = false; } catch (e) {} }
    vListenPlaying = true;
    const token = ++vListenToken;
    const playBtn = document.getElementById('vListenPlayPauseBtn');
    if (playBtn) playBtn.textContent = '⏸ Pause';

    while (vListenPlaying && token === vListenToken && vListenIdx < vListenWords.length) {
      const w = vListenWords[vListenIdx];
      const rate = (state && state.speed) || 0.65;
      if (vListenSource === 'chapter' && vListenChId > 0) {
        saveChProgress(vListenChId, 'listening', vListenIdx);
      }

      updateVListenCardUI(false);
      setRepDots(0);

      for (let rep = 1; rep <= 3; rep++) {
        if (!vListenPlaying || token !== vListenToken) return;
        setRepDots(rep);
        document.getElementById('vListenStatus').textContent = `🔊 Korean (${rep} / 3)`;
        await speakWordWithFallback(w.ko, rate);
        if (!vListenPlaying || token !== vListenToken) return;
        await waitMs(rep < 3 ? 420 : 320);
      }

      if (!vListenPlaying || token !== vListenToken) return;
      setRepDots(4);
      updateVListenCardUI(true);
      document.getElementById('vListenStatus').textContent = `💡 Meaning`;
      await speakMeaningEnglishOrNepali(w, rate);

      if (!vListenPlaying || token !== vListenToken) return;
      if (vListenRepeatSingle) {
        document.getElementById('vListenStatus').textContent = `🔂 Repeating same word...`;
        await waitMs(900);
        continue;
      }

      document.getElementById('vListenStatus').textContent = `Next word...`;
      await waitMs(1100);
      if (!vListenPlaying || token !== vListenToken) return;

      if (vListenIdx + 1 < vListenWords.length) {
        vListenIdx++;
      } else {
        vListenPlaying = false;
        if (vListenSource === 'chapter' && vListenChId > 0) clearChProgress(vListenChId, 'listening');
        document.getElementById('vListenStatus').textContent = '✅ Complete!';
        if (playBtn) playBtn.textContent = '↻ Replay';
        vListenIdx = 0;
        break;
      }
    }
  }

  function hideAllMainViews() {
    ['authView', 'homeView', 'poolView', 'setupView', 'studyView', 'cultureView', 'quizView', 'resultsView', 'vocabHubView', 'vocabAllWordsView', 'vocabListenView'].forEach(v => {
      const el = document.getElementById(v);
      if (el) el.classList.add('hidden');
    });
  }

  function launchChapterListeningAtIndex(startIdx) {
    vListenSource = 'chapter';
    vListenChId = currentChapterMeta ? currentChapterMeta.id : 0;
    vListenRepeatSingle = false; // default: Change
    ensureVocabListenView();
    if (typeof syncSpeedButtons === 'function') syncSpeedButtons();
    vListenWords = vListenShuffle ? shuffle(currentChapterWords) : currentChapterWords.slice();
    vListenIdx = Math.min(Math.max(0, startIdx), vListenWords.length - 1);
    hideAllMainViews();
    document.getElementById('vocabListenView').classList.remove('hidden');
    window.scrollTo(0, 0);
    runVocabListenLoop();
  }

  window.startVocabListeningPractice = function () {
    if (!currentChapterWords || !currentChapterWords.length) {
      alert('No words loaded in this chapter.');
      return;
    }
    const chId = currentChapterMeta ? currentChapterMeta.id : 0;
    const savedIdx = getChProgress(chId, 'listening');
    if (savedIdx > 0 && savedIdx < currentChapterWords.length) {
      promptResumeOrRestart(
        `Chapter ${chId} Listening`,
        `You previously stopped at word ${savedIdx + 1} of ${currentChapterWords.length}.`,
        () => { clearChProgress(chId, 'listening'); launchChapterListeningAtIndex(0); },
        () => launchChapterListeningAtIndex(savedIdx)
      );
      return;
    }
    launchChapterListeningAtIndex(0);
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
    if (vListenSource === 'chapter' && vListenChId > 0) saveChProgress(vListenChId, 'listening', vListenIdx);
    runVocabListenLoop();
  };

  window.vListenPrev = function () {
    if (!vListenWords.length) return;
    stopAnyPlayback();
    vListenIdx = (vListenIdx - 1 + vListenWords.length) % vListenWords.length;
    if (vListenSource === 'chapter' && vListenChId > 0) saveChProgress(vListenChId, 'listening', vListenIdx);
    runVocabListenLoop();
  };

  window.toggleVListenShuffle = function () {
    vListenShuffle = !vListenShuffle;
    const btn = document.getElementById('vListenShuffleBtn');
    if (btn) btn.textContent = vListenShuffle ? '🔀 Order: Shuffled' : '🔀 Order: List';
    stopAnyPlayback();
    vListenWords = shuffle(vListenWords);
    vListenIdx = 0;
    runVocabListenLoop();
  };

  window.saveCurrentVListenWord = function () {
    const w = vListenWords[vListenIdx];
    if (!w || typeof toggleSaveWord !== 'function') return;
    toggleSaveWord({ ko: w.ko, en: w.en, np: w.np, ch: w.ch || (currentChapterMeta ? currentChapterMeta.id : 0) });
    updateVListenCardUI(true);
  };

  window.exitVocabListen = function () {
    hideMunhwaPopup();
    stopAnyPlayback();
    const sec = document.getElementById('vocabListenView');
    if (sec) sec.classList.add('hidden');
    if (vListenSource === 'vocab') { openVocabularyHub(); return; }
    if (typeof openChapterSetup === 'function' && currentChapterMeta) openChapterSetup(currentChapterMeta);
    else if (typeof goHome === 'function') goHome();
  };

  if (typeof window.showView === 'function') {
    const origShowView = window.showView;
    window.showView = function (id) {
      hideMunhwaPopup();
      stopAnyPlayback();
      ['vocabListenView', 'vocabHubView', 'vocabAllWordsView'].forEach(vid => {
        const el = document.getElementById(vid);
        if (el) el.classList.add('hidden');
      });
      origShowView.apply(this, arguments);
    };
  }

  // --------------------------------------------------------------------------
  // 6. HOME SCREEN: REPLACE "RANDOM" WITH "VOCABULARY" HUB (All Words, Quiz, Listening)
  // --------------------------------------------------------------------------
  let vocabHubPosFilter = 'all'; // 'all' | 'verb' | 'other'

  function renameHomeRandomToVocabulary() {
    const card = document.querySelector('.top-action-card[onclick*="startRandomPracticeQuiz"]');
    if (!card) return;
    const numEl = card.querySelector('.top-action-num');
    const titleEl = card.querySelector('.top-action-title');
    const subEl = card.querySelector('.top-action-sub');
    if (numEl) numEl.textContent = '📚';
    if (titleEl) titleEl.textContent = 'Vocabulary';
    if (subEl) subEl.textContent = 'All Words · Quiz · Listen';
  }

  function ensureVocabHubView() {
    let sec = document.getElementById('vocabHubView');
    if (sec) return sec;
    const container = document.querySelector('.container');
    if (!container) return null;
    sec = document.createElement('section');
    sec.id = 'vocabHubView';
    sec.className = 'hidden';
    sec.innerHTML = `
      <div class="setup-shell">
        <div class="card">
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
            <h2 style="margin:0; font-size:21px;">📚 Vocabulary (Ch 1–60)</h2>
            <button class="pill-btn" style="background:var(--card-2); color:#fff;" onclick="goHome()">← Back</button>
          </div>
          <div style="font-size:13px; color:var(--muted); margin-bottom:10px;">
            Filter by <strong>Verbs</strong> or <strong>Others</strong> (phrases with a verb go to Verbs):
          </div>
          <div class="pos-filter-row" id="vocabHubPosRow" style="flex-wrap:wrap; gap:8px;">
            <button class="pill-btn active" data-pos="all" onclick="setVocabHubPos('all')">All</button>
            <button class="pill-btn" data-pos="verb" onclick="setVocabHubPos('verb')">Verbs</button>
            <button class="pill-btn" data-pos="other" onclick="setVocabHubPos('other')">Others</button>
            <select id="vocabHubChapterSelect" class="auth-input" style="width:auto; min-width:150px; margin-bottom:0; padding:6px 10px;" onchange="setVocabHubChapter(this.value)">
              <option value="all">All Chapters (1–60)</option>
            </select>
            <button class="pill-btn" style="background:var(--card-2); color:#fff;" onclick="clearNpCache()">🧹 Clear NP Cache</button>
          </div>
          <div class="vocab-hub-grid">
            <div class="vocab-hub-card" onclick="openVocabAllWords()">
              <div class="vocab-hub-icon">📖</div>
              <div class="vocab-hub-title">All Words</div>
              <div class="vocab-hub-sub">Browse Ch 1–60</div>
            </div>
            <div class="vocab-hub-card" onclick="startVocabHubQuiz()">
              <div class="vocab-hub-icon">📝</div>
              <div class="vocab-hub-title">Quiz</div>
              <div class="vocab-hub-sub">Mixed Ch 1–60</div>
            </div>
            <div class="vocab-hub-card" onclick="startVocabHubListening()">
              <div class="vocab-hub-icon">🎧</div>
              <div class="vocab-hub-title">Listening Practice</div>
              <div class="vocab-hub-sub">Audio + Repeat/Change</div>
            </div>
          </div>
        </div>
      </div>
    `;
    container.appendChild(sec);
    const sel = sec.querySelector('#vocabHubChapterSelect');
    if (sel && sel.options.length <= 1) {
      for (let i = 1; i <= 60; i++) {
        const opt = document.createElement('option');
        opt.value = String(i);
        opt.textContent = `Chapter ${i}`;
        sel.appendChild(opt);
      }
    }
    return sec;
  }

  window.setVocabHubPos = function (pos) {
    vocabHubPosFilter = pos;
    document.querySelectorAll('#vocabHubPosRow .pill-btn').forEach(b => {
      b.classList.toggle('active', b.dataset.pos === pos);
    });
  };

  window.openVocabularyHub = function () {
    ensureVocabHubView();
    hideAllMainViews();
    document.getElementById('vocabHubView').classList.remove('hidden');
    window.scrollTo(0, 0);
  };

  // Override home card click to open Vocabulary Hub
  window.startRandomPracticeQuiz = function () {
    openVocabularyHub();
  };

  function filterByPos(words) {
    if (vocabHubPosFilter === 'all') return words;
    return words.filter(w => classifyPos(w) === vocabHubPosFilter);
  }

  function ensureVocabAllWordsView() {
    let sec = document.getElementById('vocabAllWordsView');
    if (sec) return sec;
    const container = document.querySelector('.container');
    if (!container) return null;
    sec = document.createElement('section');
    sec.id = 'vocabAllWordsView';
    sec.className = 'hidden';
    sec.innerHTML = `
      <div class="card">
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px; gap:8px; flex-wrap:wrap;">
          <strong id="vocabAllWordsTitle">All Words (Ch 1–60)</strong>
          <button class="pill-btn" style="background:var(--card-2); color:#fff;" onclick="openVocabularyHub()">← Back</button>
        </div>
        <input type="text" class="search-input" id="vocabAllWordsSearch" placeholder="Search Korean, English, or Nepali..." oninput="renderVocabAllWordsList()" />
        <div id="vocabAllWordsContainer" class="study-grid"></div>
      </div>
    `;
    container.appendChild(sec);
    return sec;
  }

  window.openVocabAllWords = async function () {
    ensureVocabAllWordsView();
    hideAllMainViews();
    document.getElementById('vocabAllWordsView').classList.remove('hidden');
    document.getElementById('vocabAllWordsContainer').innerHTML = '<div style="padding:14px; color:var(--muted);">Loading all words...</div>';
    await loadAllWordsCh1To60();
    renderVocabAllWordsList();
  };

  let vocabHubChapterFilter = 'all';
  let vocabAllPage = 1;
  const VOCAB_PAGE_SIZE = 100;

  window.setVocabHubChapter = function (val) {
    vocabHubChapterFilter = val || 'all';
    vocabAllPage = 1;
    if (document.getElementById('vocabAllWordsView') && !document.getElementById('vocabAllWordsView').classList.contains('hidden')) {
      renderVocabAllWordsList();
    }
  };

  window.setVocabAllPage = function (p) {
    vocabAllPage = Math.max(1, p | 0);
    renderVocabAllWordsList();
    window.scrollTo(0, 0);
  };

  window.renderVocabAllWordsList = function () {
    const searchEl = document.getElementById('vocabAllWordsSearch');
    const q = (searchEl && searchEl.value || '').trim().toLowerCase();
    let baseList = filterByPos(allWordsCache || []);
    if (vocabHubChapterFilter !== 'all') {
      const cid = parseInt(vocabHubChapterFilter, 10);
      baseList = baseList.filter(w => w.ch === cid);
    }
    const filtered = !q ? baseList : baseList.filter(w =>
      (w.ko || '').toLowerCase().includes(q) || (w.en || '').toLowerCase().includes(q) || (w.np || '').toLowerCase().includes(q)
    );
    const totalPages = Math.max(1, Math.ceil(filtered.length / VOCAB_PAGE_SIZE));
    if (vocabAllPage > totalPages) vocabAllPage = totalPages;
    const start = (vocabAllPage - 1) * VOCAB_PAGE_SIZE;
    const pageItems = filtered.slice(start, start + VOCAB_PAGE_SIZE);

    const label = vocabHubPosFilter === 'all' ? 'All Words' : (vocabHubPosFilter === 'verb' ? 'Verbs' : 'Others');
    const chLabel = vocabHubChapterFilter === 'all' ? 'Ch 1–60' : `Ch ${vocabHubChapterFilter}`;
    const titleEl = document.getElementById('vocabAllWordsTitle');
    if (titleEl) titleEl.textContent = `${label} (${chLabel}) · ${filtered.length} words · Page ${vocabAllPage}/${totalPages}`;

    const container = document.getElementById('vocabAllWordsContainer');
    if (!container) return;

    const langMode = (typeof state !== 'undefined' && state.lang) || 'both';
    container.innerHTML = pageItems.map((w, i) => {
      const cachedNp = getCachedNp(w.ko) || '';
      const enTxt = w.en || '';
      const isSaved = !!(state && state.savedWords && state.savedWords[w.ko]);
      const enc = encodeURIComponent(JSON.stringify({ ko: w.ko, en: enTxt, np: cachedNp || w.np || '', ch: w.ch || 0 }));
      let meanHtml = enTxt;
      if (langMode === 'np') {
        meanHtml = cachedNp || '<span style="opacity:.65;">Tap word for Nepali</span>';
      } else if (cachedNp) {
        meanHtml = `${enTxt} · ${cachedNp}`;
      }

      return `
        <div class="study-item" id="vaw_item_${i}">
          <div style="flex:1; cursor:pointer;" onclick="translateVocabRowNepali(${i}, '${w.ko.replace(/'/g, "\\'")}', '${enTxt.replace(/'/g, "\\'")}', ${w.ch || 0})">
            <div class="study-ko">${w.ko} <span class="gsearch-ch-pill">Ch ${w.ch}</span></div>
            <div class="study-mean" id="vaw_mean_${i}">${meanHtml}</div>
          </div>
          <div style="display:flex; gap:6px; align-items:center;">
            <button class="audio-btn" onclick="event.stopPropagation(); speakText('${w.ko.replace(/'/g, "\\'")}')">🔊</button>
            <button class="star-btn ${isSaved ? 'saved' : ''}" data-star-ko="${w.ko.replace(/"/g, '&quot;')}" onclick="toggleSaveFromEncoded(event, '${enc}')">${isSaved ? '★ Saved' : '☆ Save'}</button>
          </div>
        </div>
      `;
    }).join('');

    let pager = document.getElementById('vocabAllPager');
    if (!pager) {
      pager = document.createElement('div');
      pager.id = 'vocabAllPager';
      pager.style.cssText = 'display:flex; justify-content:space-between; align-items:center; gap:10px; margin-top:14px; flex-wrap:wrap;';
      container.parentNode.appendChild(pager);
    }
    pager.innerHTML = `
      <button class="btn secondary" ${vocabAllPage <= 1 ? 'disabled' : ''} onclick="setVocabAllPage(${vocabAllPage - 1})">← Prev</button>
      <span style="font-size:13px; color:var(--muted);">Page ${vocabAllPage} of ${totalPages}</span>
      <button class="btn" ${vocabAllPage >= totalPages ? 'disabled' : ''} onclick="setVocabAllPage(${vocabAllPage + 1})">Next →</button>
    `;
  };

  window.translateVocabRowNepali = async function (idx, ko, enTxt, chId) {
    const el = document.getElementById('vaw_mean_' + idx);
    if (!el) return;
    const langMode = (typeof state !== 'undefined' && state.lang) || 'both';
    const existing = getCachedNp(ko);
    if (existing) {
      el.textContent = langMode === 'np' ? existing : (enTxt ? `${enTxt} · ${existing}` : existing);
      return;
    }
    el.innerHTML = `${enTxt ? enTxt + ' · ' : ''}<span style="opacity:.7;">Translating Nepali...</span>`;
    const np = await lazyTranslateKoToNp(ko);
    if (!np) {
      el.textContent = enTxt || 'Translation unavailable';
      return;
    }
    el.textContent = langMode === 'np' ? np : (enTxt ? `${enTxt} · ${np}` : np);
    if (state && state.savedWords && state.savedWords[ko]) {
      state.savedWords[ko].np = np;
      saveState();
    }
  };

  window.startVocabHubQuiz = async function () {
    const pool = filterByPos(await loadAllWordsCh1To60());
    if (pool.length < 4) { alert('Not enough words loaded yet for a quiz.'); return; }
    lastQuizKind = 'random';
    currentChapterMeta = { id: 0, ko: '어휘 퀴즈', en: 'Vocabulary Quiz', np: 'शब्द क्विज' };
    currentChapterWords = pool;
    selectedMode = 'reading';
    quizIndex = 0;
    quizScore = 0;
    sessionWrong = [];
    quizQueue = shuffle(pool).slice(0, Math.min(25, pool.length)).map(w => ({ ...w, isReview: false }));
    showView('quizView');
    renderQuestion();
  };

  window.startVocabHubListening = async function () {
    const pool = filterByPos(await loadAllWordsCh1To60());
    if (!pool.length) { alert('No words loaded yet.'); return; }
    vListenSource = 'vocab';
    vListenChId = 0;
    vListenShuffle = true;
    vListenRepeatSingle = false; // default: Change
    ensureVocabListenView();
    if (typeof syncSpeedButtons === 'function') syncSpeedButtons();
    vListenWords = shuffle(pool);
    vListenIdx = 0;
    hideAllMainViews();
    document.getElementById('vocabListenView').classList.remove('hidden');
    window.scrollTo(0, 0);
    runVocabListenLoop();
  };

  // --------------------------------------------------------------------------
  // 7. SETUP VIEW DUAL BUTTONS + CHAPTER STUDY RESUME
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
    window.selectMode = function (mode) { origSelectMode.apply(this, arguments); updateSetupActionButtons(); };
  }

  // Remember chapter study scroll/resume
  const origLaunchSession = window.launchSession;
  window.launchSession = function () {
    if (selectedMode === 'study' && currentChapterMeta && currentChapterMeta.id > 0) {
      const chId = currentChapterMeta.id;
      const savedIdx = getChProgress(chId, 'study');
      if (savedIdx > 0 && savedIdx < currentChapterWords.length) {
        promptResumeOrRestart(
          `Chapter ${chId} Word List`,
          `You previously stopped around word ${savedIdx + 1} of ${currentChapterWords.length}.`,
          () => {
            clearChProgress(chId, 'study');
            origLaunchSession.apply(this, arguments);
          },
          () => {
            origLaunchSession.apply(this, arguments);
            setTimeout(() => {
              const target = document.getElementById('sw_' + savedIdx);
              if (target) target.scrollIntoView({ behavior: 'smooth', block: 'center' });
            }, 120);
          }
        );
        return;
      }
    }
    origLaunchSession.apply(this, arguments);
  };

  // Track which word the user tapped in study list
  if (typeof window.renderStudyList === 'function') {
    const origRenderStudyList = window.renderStudyList;
    window.renderStudyList = function () {
      origRenderStudyList.apply(this, arguments);
      const chId = currentChapterMeta ? currentChapterMeta.id : 0;
      if (chId > 0) {
        document.querySelectorAll('#studyListContainer .study-item').forEach((row, idx) => {
          row.addEventListener('click', async () => {
            saveChProgress(chId, 'study', idx);
            const w = (typeof currentChapterWords !== 'undefined' && currentChapterWords[idx]);
            if (!w || !w.ko) return;
            const meanEl = row.querySelector('.study-mean');
            if (!meanEl) return;
            const cached = getCachedNp(w.ko);
            if (cached) {
              meanEl.textContent = w.en ? `${w.en} · ${cached}` : cached;
              return;
            }
            const prevText = meanEl.textContent;
            meanEl.innerHTML = `${w.en || ''} · <span style="opacity:.7;">Translating Nepali...</span>`;
            const np = await lazyTranslateKoToNp(w.ko);
            meanEl.textContent = np ? (w.en ? `${w.en} · ${np}` : np) : prevText;
          }, { passive: true });
        });
      }
    };
  }

  // Init all enhancements
  ensureCornerTimerPill();
  syncCornerTimer();
  injectHeaderSearchIcon();
  ensureGlobalSearchModal();
  ensureResumeModal();
  ensureVocabHubView();
  ensureVocabAllWordsView();
  ensureVocabListenView();
  renameHomeRandomToVocabulary();
  updateSetupActionButtons();

  // ==========================================================================
  // V5 UPGRADES:
  // 1. Kill blinking text cursor outside real inputs (caret-color: transparent)
  // 2. Fixed top-left sticky header Back button (←) + left-edge swipe-back
  // 3. Structured Munhwa (문화) blocks renderer (title, paragraph, image, image_grid)
  //    with clickable Korean words -> live ko->ne / ko->en translation
  // ==========================================================================

  // 1. Inject CSS for no blinking caret, fixed back button, and Munhwa blocks
  function injectV5Styles() {
    if (document.getElementById('epsV5Styles')) return;
    const style = document.createElement('style');
    style.id = 'epsV5Styles';
    style.textContent = `
      /* Prevent blinking caret outside real text inputs */
      *:not(input):not(textarea):not([contenteditable="true"]) {
        caret-color: transparent !important;
      }
      button, .btn, .pill-btn, .audio-btn, .star-btn, .ch-card, .top-action-card,
      .vocab-hub-card, .study-ko, .vlisten-ko, .munhwa-word {
        user-select: none;
        -webkit-user-select: none;
      }

      /* Fixed top-left Back button */
      #globalFixedBackBtn {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        background: var(--card-2, #1f2937);
        color: #fff;
        border: 1px solid rgba(255,255,255,0.12);
        border-radius: 10px;
        padding: 6px 11px;
        font-size: 16px;
        font-weight: 800;
        cursor: pointer;
        margin-right: 8px;
        transition: opacity 0.15s ease, transform 0.1s ease;
      }
      /* Speed popover button & panel */
      #headerSpeedBtn {
        background: var(--card-2, #1f2937);
        color: #fff;
        border: 1px solid rgba(255,255,255,0.14);
        border-radius: 10px;
        padding: 6px 10px;
        font-size: 12px;
        font-weight: 700;
        cursor: pointer;
      }
      #speedPopover {
        position: fixed;
        top: 62px;
        right: 16px;
        background: #13111c;
        border: 1px solid rgba(192,132,252,0.45);
        border-radius: 12px;
        padding: 10px;
        z-index: 9998;
        box-shadow: 0 12px 28px rgba(0,0,0,0.65);
        display: flex;
        flex-direction: column;
        gap: 6px;
        min-width: 150px;
      }
      #speedPopover.hidden { display: none !important; }
      .speed-pop-title { font-size: 11px; color: var(--muted, #a1a1aa); font-weight: 700; }
      .speed-pop-row { display: flex; gap: 4px; }
      #globalFixedBackBtn:active { transform: scale(0.95); }
      #globalFixedBackBtn.hidden { display: none !important; }

      /* Structured Munhwa (문화) blocks */
      .munhwa-block-wrap {
        display: flex;
        flex-direction: column;
        gap: 14px;
      }
      .munhwa-title-box {
        text-align: center;
        padding: 14px 16px;
        background: rgba(255,255,255,0.04);
        border: 1px solid rgba(255,255,255,0.12);
        border-radius: 12px;
      }
      .munhwa-title-ko {
        font-size: 20px;
        font-weight: 800;
        color: #fff;
      }
      .munhwa-title-num {
        color: var(--accent, #f97316);
        margin-right: 6px;
      }
      .munhwa-title-en {
        font-size: 13px;
        color: var(--muted, #9ca3af);
        margin-top: 4px;
      }
      .munhwa-para-box {
        padding: 14px 16px;
        background: rgba(255,255,255,0.03);
        border: 1px solid rgba(255,255,255,0.08);
        border-radius: 12px;
        line-height: 1.85;
        font-size: 16px;
        color: #f3f4f6;
      }
      .munhwa-para-box.speaking-now, .culture-sentence.speaking-now {
        border-color: var(--accent, #f97316);
        background: rgba(249,115,22,0.14);
      }
      .munhwa-para-box.selected-para, .culture-sentence.selected-para {
        border-color: #c084fc;
        background: rgba(168, 85, 247, 0.14);
      }
      .munhwa-word {
        cursor: pointer;
        border-radius: 4px;
        padding: 0 1px;
        transition: background 0.12s ease;
      }
      .munhwa-word:hover, .munhwa-word:active {
        background: rgba(249,115,22,0.22);
      }
      .munhwa-image-grid {
        display: grid;
        grid-template-columns: repeat(2, 1fr);
        gap: 10px;
        background: rgba(255,255,255,0.03);
        border: 1px solid rgba(255,255,255,0.08);
        border-radius: 12px;
        padding: 12px;
      }
      .munhwa-image-full {
        grid-column: 1 / -1;
        width: 100%;
        border-radius: 10px;
        display: block;
      }
      .munhwa-img-caption {
        font-size: 12px;
        color: var(--muted, #9ca3af);
        text-align: center;
        grid-column: 1 / -1;
        margin-top: 2px;
      }
      .munhwa-img-label-card {
        background: rgba(255,255,255,0.04);
        border-radius: 8px;
        padding: 6px 8px;
        text-align: center;
      }
      .munhwa-img-label-ko {
        font-size: 13px;
        font-weight: 700;
        color: #fff;
      }
      .munhwa-img-label-en {
        font-size: 11px;
        color: var(--muted, #9ca3af);
      }
      .munhwa-word-popup {
        position: fixed;
        bottom: 18px;
        left: 50%;
        transform: translateX(-50%);
        background: #111827;
        border: 1px solid rgba(255,255,255,0.18);
        border-radius: 14px;
        padding: 12px 16px;
        min-width: 240px;
        max-width: 92vw;
        box-shadow: 0 12px 32px rgba(0,0,0,0.5);
        z-index: 9999;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
      }
      .munhwa-word-popup.hidden { display: none !important; }
    `;
    document.head.appendChild(style);
  }

  // 2. Fixed Top-Left Back Button + Left-Edge Swipe-Back
  function isViewVisible(id) {
    const el = document.getElementById(id);
    return el && !el.classList.contains('hidden');
  }

  function hideMunhwaPopup() {
    const pop = document.getElementById('munhwaWordPopup');
    if (pop) pop.classList.add('hidden');
  }

  function handleSmartBack() {
    hideMunhwaPopup();
    if (isViewVisible('globalSearchOverlay')) { closeGlobalSearchModal(); return; }
    if (isViewVisible('resumePromptOverlay')) { document.getElementById('resumePromptOverlay').classList.add('hidden'); return; }
    if (isViewVisible('vocabListenView')) { exitVocabListen(); return; }
    if (isViewVisible('vocabAllWordsView')) { openVocabularyHub(); return; }
    if (isViewVisible('vocabHubView')) { if (typeof goHome === 'function') goHome(); return; }
    if (isViewVisible('studyView') || isViewVisible('cultureView') || isViewVisible('quizView') || isViewVisible('resultsView')) {
      if (typeof openChapterSetup === 'function' && typeof currentChapterMeta !== 'undefined' && currentChapterMeta && currentChapterMeta.id > 0) {
        openChapterSetup(currentChapterMeta);
      } else if (typeof goHome === 'function') {
        goHome();
      }
      return;
    }
    if (isViewVisible('setupView') || isViewVisible('poolView')) {
      if (typeof goHome === 'function') goHome();
      return;
    }
  }

  function ensureFixedHeaderBackBtn() {
    const header = document.querySelector('header');
    if (!header) return null;
    let btn = document.getElementById('globalFixedBackBtn');
    if (!btn) {
      btn = document.createElement('button');
      btn.id = 'globalFixedBackBtn';
      btn.className = 'hidden';
      btn.setAttribute('aria-label', 'Go back');
      btn.textContent = '← Back';
      btn.onclick = handleSmartBack;
      header.insertBefore(btn, header.firstChild);
    }
    return btn;
  }

  function syncFixedBackBtnVisibility() {
    const btn = ensureFixedHeaderBackBtn();
    if (!btn) return;
    const onHome = isViewVisible('homeView') || isViewVisible('authView');
    btn.classList.toggle('hidden', onHome);
  }

  // Hook showView / openVocabularyHub / openVocabAllWords / startVocabListeningPractice
  const _prevShowView = window.showView;
  if (typeof _prevShowView === 'function') {
    window.showView = function () {
      const r = _prevShowView.apply(this, arguments);
      setTimeout(syncFixedBackBtnVisibility, 0);
      return r;
    };
  }
  ['openVocabularyHub', 'openVocabAllWords', 'startVocabListeningPractice', 'startVocabHubListening'].forEach(fn => {
    if (typeof window[fn] === 'function') {
      const orig = window[fn];
      window[fn] = function () {
        const r = orig.apply(this, arguments);
        setTimeout(syncFixedBackBtnVisibility, 20);
        return r;
      };
    }
  });

  // Left-edge swipe-back for phones
  let swipeStartX = 0;
  let swipeStartY = 0;
  let swipeActive = false;
  document.addEventListener('touchstart', (e) => {
    if (!e.touches || !e.touches[0]) return;
    const t = e.touches[0];
    if (t.clientX <= 30) {
      swipeStartX = t.clientX;
      swipeStartY = t.clientY;
      swipeActive = true;
    } else {
      swipeActive = false;
    }
  }, { passive: true });

  document.addEventListener('touchend', (e) => {
    if (!swipeActive || !e.changedTouches || !e.changedTouches[0]) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - swipeStartX;
    const dy = Math.abs(t.clientY - swipeStartY);
    swipeActive = false;
    if (dx > 75 && dy < 60) {
      const onHome = isViewVisible('homeView') || isViewVisible('authView');
      if (!onHome) handleSmartBack();
    }
  }, { passive: true });

  // 3. Structured Munhwa (문화) Blocks Renderer + Live Clickable Word Popup
  function ensureMunhwaPopup() {
    let pop = document.getElementById('munhwaWordPopup');
    if (pop) return pop;
    pop = document.createElement('div');
    pop.id = 'munhwaWordPopup';
    pop.className = 'munhwa-word-popup hidden';
    document.body.appendChild(pop);
    return pop;
  }

  window.playMunhwaWordAudio = async function (cleanWord) {
    const w = String(cleanWord || '').trim();
    if (!w) return;
    if (typeof speakText === 'function') {
      await speakText(w);
      return;
    }
    repoStopFlag = false;
    if (typeof stopRequested !== 'undefined') { try { stopRequested = false; } catch (e) {} }
    await speakWordWithFallback(w, (typeof state !== 'undefined' && state.speed) || 0.65);
  };

  window.showMunhwaWordMeaning = async function (rawWord, el) {
    const clean = String(rawWord || '').replace(/[.,?!“”"'‘’()[\]{}:;·]/g, '').trim();
    if (!clean) return;

    // Highlight the paragraph containing the clicked word so Listen starts there
    document.querySelectorAll('.munhwa-para-box.selected-para, .culture-sentence.selected-para').forEach(p => p.classList.remove('selected-para'));
    const paraEl = el && el.closest ? el.closest('.munhwa-para-box, .culture-sentence') : null;
    if (paraEl) paraEl.classList.add('selected-para');

    const pop = ensureMunhwaPopup();
    const safeArg = clean.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
    pop.classList.remove('hidden');
    pop.innerHTML = `
      <div>
        <div style="font-size:17px; font-weight:800; color:#fff;">${clean}</div>
        <div style="font-size:13px; color:var(--muted);">Translating...</div>
      </div>
      <div style="display:flex; gap:6px;">
        <button class="audio-btn" onclick="playMunhwaWordAudio('${safeArg}')">▶</button>
        <button class="pill-btn" style="background:var(--card-2); color:#fff;" onclick="document.getElementById('munhwaWordPopup').classList.add('hidden')">✕</button>
      </div>
    `;
    const res = await window.liveTranslateKoreanWord(clean);
    const langMode = (typeof state !== 'undefined' && state.lang) || 'both';
    let meanText = '';
    if (langMode === 'en') meanText = res.en || res.np || '';
    else if (langMode === 'np') meanText = res.np || res.en || '';
    else meanText = [res.en, res.np].filter(Boolean).join(' · ');
    pop.innerHTML = `
      <div>
        <div style="font-size:17px; font-weight:800; color:#fff;">${clean}</div>
        <div style="font-size:13px; color:var(--muted); margin-top:2px;">${meanText || 'No translation found'}</div>
      </div>
      <div style="display:flex; gap:6px;">
        <button class="audio-btn" onclick="playMunhwaWordAudio('${safeArg}')">▶</button>
        <button class="pill-btn" style="background:var(--card-2); color:#fff;" onclick="document.getElementById('munhwaWordPopup').classList.add('hidden')">✕</button>
      </div>
    `;
  };

  function makeClickableKoreanHtml(text) {
    return String(text || '').split(/(\s+)/).map(tok => {
      if (/^\s+$/.test(tok)) return tok;
      const escaped = tok.replace(/'/g, "\\'").replace(/"/g, '&quot;');
      return `<span class="munhwa-word" onclick="showMunhwaWordMeaning('${escaped}', this)">${tok}</span>`;
    }).join('');
  }

  window.renderMunhwaBlocks = function (data, targetContainer) {
    if (!data || !Array.isArray(data.blocks) || !targetContainer) return false;
    window.cultureSentencesList = [];
    const parts = [];
    let pIdx = 0;

    for (const blk of data.blocks) {
      if (!blk || !blk.type) continue;
      if (blk.type === 'title') {
        parts.push(`
          <div class="munhwa-title-box">
            <div class="munhwa-title-ko">
              ${blk.number ? `<span class="munhwa-title-num">${blk.number}.</span>` : ''}${blk.ko || blk.text || ''}
            </div>
            ${blk.en ? `<div class="munhwa-title-en">${blk.en}</div>` : ''}
          </div>
        `);
      } else if (blk.type === 'paragraph') {
        const pid = `culture_p_${pIdx++}`;
        window.cultureSentencesList.push({ id: pid, text: blk.text || '' });
        parts.push(`
          <div class="munhwa-para-box culture-sentence" id="${pid}">
            ${makeClickableKoreanHtml(blk.text || '')}
          </div>
        `);
      } else if (blk.type === 'image' && blk.src) {
        parts.push(`
          <div class="munhwa-image-grid" style="grid-template-columns:1fr;">
            <img class="munhwa-image-full" src="./${blk.src}" alt="${blk.caption || ''}" onerror="this.closest('.munhwa-image-grid').style.display='none'" />
            ${blk.caption ? `<div class="munhwa-img-caption">${blk.caption}</div>` : ''}
          </div>
        `);
      } else if (blk.type === 'image_grid' && (blk.src || (Array.isArray(blk.items) && blk.items.length))) {
        const itemsHtml = Array.isArray(blk.items) ? blk.items.map(it => `
          <div class="munhwa-img-label-card">
            <div class="munhwa-img-label-ko">${it.label || ''}</div>
            ${it.en ? `<div class="munhwa-img-label-en">${it.en}</div>` : ''}
          </div>
        `).join('') : '';
        parts.push(`
          <div class="munhwa-image-grid">
            ${blk.src ? `<img class="munhwa-image-full" src="./${blk.src}" alt="${blk.caption || ''}" onerror="this.style.display='none'" />` : ''}
            ${itemsHtml}
            ${blk.caption ? `<div class="munhwa-img-caption">${blk.caption}</div>` : ''}
          </div>
        `);
      }
    }

    targetContainer.innerHTML = `<div class="munhwa-block-wrap">${parts.join('')}</div>`;
    return true;
  };


  function cleanupDuplicateBackButtons() {
    const selectors = [
      '#vocabHubView button[onclick*="goHome"]',
      '#vocabAllWordsView button[onclick*="openVocabularyHub"]',
      '#vocabListenView button[onclick*="exitVocabListen"]',
      '#poolView button[onclick*="goHome"]',
      '#setupView button[onclick*="goHome"]',
      '#studyView button[onclick*="openChapterSetup"]',
      '#cultureView button[onclick*="openChapterSetup"]'
    ];
    selectors.forEach(sel => {
      document.querySelectorAll(sel).forEach(btn => {
        if ((btn.textContent || '').includes('Back')) btn.remove();
      });
    });
  }

  function ensureHeaderSpeedPopover() {
    const controls = document.querySelector('header .controls-row');
    if (!controls) return;

    // Hide inline speed-mini-groups everywhere so speed stays tucked away until needed
    document.querySelectorAll('.speed-mini-group').forEach(g => { g.style.display = 'none'; });

    if (!document.getElementById('headerSpeedBtn')) {
      const btn = document.createElement('button');
      btn.id = 'headerSpeedBtn';
      btn.title = 'Playback speed';
      btn.onclick = (e) => {
        e.stopPropagation();
        const pop = document.getElementById('speedPopover');
        if (pop) pop.classList.toggle('hidden');
      };
      controls.insertBefore(btn, controls.firstChild);
    }

    if (!document.getElementById('speedPopover')) {
      const pop = document.createElement('div');
      pop.id = 'speedPopover';
      pop.className = 'hidden';
      pop.innerHTML = `
        <div class="speed-pop-title">Reading Speed</div>
        <div class="speed-pop-row">
          <button class="pill-btn" data-preset="0.5" onclick="applyGlobalSpeedPreset(0.5)">0.5x</button>
          <button class="pill-btn active" data-preset="1" onclick="applyGlobalSpeedPreset(1)">1x</button>
          <button class="pill-btn" data-preset="1.5" onclick="applyGlobalSpeedPreset(1.5)">1.5x</button>
        </div>
      `;
      document.body.appendChild(pop);
      document.addEventListener('click', (e) => {
        if (!e.target.closest('#speedPopover') && !e.target.closest('#headerSpeedBtn')) {
          pop.classList.add('hidden');
        }
      });
    }
    syncSpeedPopoverUI();
  }

  function syncSpeedPopoverUI() {
    const preset = normalizeSpeedPreset((typeof state !== 'undefined' && state.speed) || 1);
    const btn = document.getElementById('headerSpeedBtn');
    if (btn) btn.textContent = `⚡ ${preset}x`;
    document.querySelectorAll('#speedPopover .pill-btn').forEach(b => {
      b.classList.toggle('active', parseFloat(b.dataset.preset) === preset);
    });
  }

  window.applyGlobalSpeedPreset = function (preset) {
    const p = normalizeSpeedPreset(preset);
    if (typeof state !== 'undefined') {
      state.speed = p;
      if (typeof saveState === 'function') saveState();
    }
    syncSpeedPopoverUI();
    const pop = document.getElementById('speedPopover');
    if (pop) pop.classList.add('hidden');

    // If currently reading Munhwa, restart current/selected paragraph at new speed without 안녕하세요
    const activePara = document.querySelector('#cultureBodyContainer .speaking-now, #cultureBodyContainer .selected-para');
    if (activePara && typeof window.speakCulturePassage === 'function') {
      if (activePara.classList.contains('speaking-now')) {
        activePara.classList.add('selected-para');
      }
      window.hardStopAudio();
      repoStopFlag = false;
      if (typeof stopRequested !== 'undefined') { try { stopRequested = false; } catch (e) {} }
      window.speakCulturePassage(p);
    }
  };

  // Override global setSpeed so no 안녕하세요 test sound ever plays
  window.setSpeed = function (rate) {
    window.applyGlobalSpeedPreset(rate);
  };

  // Make header Back button arrow-only
  const fixedBack = ensureFixedHeaderBackBtn();
  if (fixedBack) fixedBack.textContent = '←';
  if (typeof state !== 'undefined' && (!state.speed || state.speed === 0.65)) {
    state.speed = 1;
  }
  cleanupDuplicateBackButtons();
  ensureHeaderSpeedPopover();
  const _prevSyncBack2 = syncFixedBackBtnVisibility;
  syncFixedBackBtnVisibility = function () {
    _prevSyncBack2();
    cleanupDuplicateBackButtons();
    ensureHeaderSpeedPopover();
  };

  // Boot V5 UI upgrades
  injectV5Styles();
  ensureFixedHeaderBackBtn();
  syncFixedBackBtnVisibility();
})();
