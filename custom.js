/* ==========================================================================
   EPS-TOPIK Master — External UI & Behavior Extensions (custom.js)
   1. Persistent Corner Study Timer across all screens
   2. Word List dual choice: "View All Words" vs "Listening Practice"
   3. Hands-free Auto-Pronouncing Listening Practice (3x Korean + Meaning + Auto-Next)
   4. "Random" card with two options: "Random Quiz" vs "Random Listening" (Ch 1–60)
   5. Natural Female Neural Voice (ko-KR-SunHiNeural) via repo MP3s + Full-Sentence
      문화 (Culture) playback + automatic live fallback for brand-new words
   ========================================================================== */

(function () {
  // --------------------------------------------------------------------------
  // 0. NATURAL FEMALE NEURAL AUDIO ENGINE (REPO MP3 + PRELOADED CONTINUOUS FLOW)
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

  // Kick off manifest fetch right away on page load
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
  }

  function mapNaturalRate(uiSpeed) {
    // Keep neural voice in a clear, natural human learner cadence (never robotic/dragged)
    if (uiSpeed <= 0.5) return 0.80;
    if (uiSpeed <= 0.65) return 0.92;
    return 1.02;
  }

  function playRepoMp3(relUrl, rate) {
    return new Promise((resolve) => {
      if (isAudioStopped()) return resolve(false);
      cleanupRepoAudioElement();
      repoActiveResolve = resolve;

      try {
        const key = relUrl.replace(/^\.\//, '');
        const audio = preloadedAudioMap[key] || new Audio('./' + key);
        delete preloadedAudioMap[key]; // consume preloaded instance

        const effectiveRate = mapNaturalRate(rate);
        audio.defaultPlaybackRate = effectiveRate;
        audio.playbackRate = effectiveRate;
        audio.onloadedmetadata = () => { audio.playbackRate = effectiveRate; };
        audio.onplaying = () => { audio.playbackRate = effectiveRate; };
        audio.onended = () => {
          repoActiveAudio = null;
          repoActiveResolve = null;
          resolve(true);
        };
        audio.onerror = () => {
          repoActiveAudio = null;
          repoActiveResolve = null;
          resolve(false);
        };
        repoActiveAudio = audio;
        const p = audio.play();
        if (p !== undefined) {
          p.catch(() => {
            repoActiveAudio = null;
            repoActiveResolve = null;
            resolve(false);
          });
        }
      } catch (e) {
        repoActiveResolve = null;
        resolve(false);
      }
    });
  }

  // Wrap hardStopAudio & requestStopAudio so repo MP3s also stop immediately
  if (typeof window.hardStopAudio === 'function') {
    const origHardStopAudio = window.hardStopAudio;
    window.hardStopAudio = function () {
      stopRepoAudio();
      origHardStopAudio.apply(this, arguments);
    };
  }
  if (typeof window.requestStopAudio === 'function') {
    const origRequestStopAudio = window.requestStopAudio;
    window.requestStopAudio = function () {
      stopRepoAudio();
      origRequestStopAudio.apply(this, arguments);
    };
  }

  // Override speakWordWithFallback: try repo female neural MP3 first, fallback to live TTS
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

  // Timeout-guarded external Google TTS fallback so a stalled stream never freezes playback
  function playTimedExternalTts(text, rate) {
    return new Promise((resolve) => {
      if (isAudioStopped()) return resolve(false);
      let settled = false;
      let audio = null;
      const done = (ok) => {
        if (settled) return;
        settled = true;
        clearTimeout(guard);
        if (audio) {
          try {
            audio.onended = null;
            audio.onerror = null;
            audio.pause();
          } catch (e) {}
        }
        resolve(ok);
      };

      const maxMs = Math.min(20000, Math.max(4500, text.length * 160));
      const guard = setTimeout(() => done(false), maxMs);

      try {
        const url = `https://translate.google.com/translate_tts?ie=UTF-8&tl=ko&client=tw-ob&q=${encodeURIComponent(text)}`;
        audio = new Audio(url);
        audio.playbackRate = Math.min(1.05, Math.max(0.75, rate));
        audio.onended = () => done(true);
        audio.onerror = () => done(false);
        const p = audio.play();
        if (p !== undefined) p.catch(() => done(false));
      } catch (e) {
        done(false);
      }
    });
  }

  // Get all sorted culture MP3 paths for a chapter (e.g., ch02_s00.mp3, ch02_s01.mp3, ...)
  function getChapterCultureMp3Paths(manifest, chId) {
    if (!manifest || !manifest.culture || !chId) return [];
    const prefix = 'ch' + String(chId).padStart(2, '0') + '_s';
    return Object.keys(manifest.culture)
      .filter(k => k.startsWith(prefix))
      .sort()
      .map(k => manifest.culture[k]);
  }

  // Speak a full Korean sentence smoothly (used for 문화 Culture passages)
  async function speakFullKoreanSentence(sentenceText, directRelPath, nextRelPath, rate) {
    const cleanSent = String(sentenceText || '').trim();
    if (!cleanSent && !directRelPath) return;

    if (nextRelPath) {
      preloadRepoMp3(nextRelPath);
    }

    if (directRelPath && !isAudioStopped()) {
      const ok = await playRepoMp3(directRelPath, rate);
      if (ok) return;
    }

    // Smooth full-sentence fallback if no repo MP3 exists for this chapter yet
    if (isAudioStopped() || !cleanSent) return;
    if ('speechSynthesis' in window) {
      const koVoice = (typeof getKoreanDeviceVoice === 'function') ? getKoreanDeviceVoice() : null;
      if (koVoice) {
        const spoke = await new Promise((resolve) => {
          try {
            let settled = false;
            const done = (ok) => { if (!settled) { settled = true; resolve(ok); } };
            const u = new SpeechSynthesisUtterance(cleanSent);
            u.lang = 'ko-KR';
            u.voice = koVoice;
            u.rate = mapNaturalRate(rate);
            const guard = setTimeout(() => done(false), Math.min(20000, Math.max(4500, cleanSent.length * 160)));
            u.onend = () => { clearTimeout(guard); done(true); };
            u.onerror = () => { clearTimeout(guard); done(false); };
            window.speechSynthesis.speak(u);
            setTimeout(() => {
              if (!settled && !window.speechSynthesis.speaking && !window.speechSynthesis.pending) {
                clearTimeout(guard);
                done(false);
              }
            }, 900);
          } catch (e) {
            resolve(false);
          }
        });
        if (spoke) return;
      }
    }

    // Timeout-guarded external TTS fallback (split into <= 160-char clauses)
    if (isAudioStopped()) return;
    const chunks = cleanSent.length <= 160
      ? [cleanSent]
      : (cleanSent.match(/[^,]+,?|[^,]+$/g) || [cleanSent]);
    for (const chunk of chunks) {
      if (isAudioStopped()) break;
      const trimmed = chunk.trim();
      if (!trimmed) continue;
      await playTimedExternalTts(trimmed, mapNaturalRate(rate));
    }
  }

  // Override speakCulturePassage so 문화 plays every chapter MP3 sequentially with smooth sentence highlights
  window.speakCulturePassage = async function (overrideRate) {
    if (typeof cultureSentencesList === 'undefined' || !cultureSentencesList.length) return;
    if (typeof hardStopAudio === 'function') hardStopAudio();
    repoStopFlag = false;
    if (typeof stopRequested !== 'undefined') {
      try { stopRequested = false; } catch (e) {}
    }
    const token = ++culturePlayToken;
    const rate = overrideRate || (typeof state !== 'undefined' && state.speed) || 0.65;
    if (typeof setListenHighlight === 'function') setListenHighlight(true);

    const manifest = await loadAudioManifest();
    const chId = (typeof currentChapterMeta !== 'undefined' && currentChapterMeta) ? currentChapterMeta.id : 0;
    const chapterMp3s = getChapterCultureMp3Paths(manifest, chId);

    // Drive the loop over whichever list has all tracks so no sentence is ever skipped or cut off
    const totalSteps = Math.max(cultureSentencesList.length, chapterMp3s.length);

    for (let i = 0; i < totalSteps; i++) {
      if (isAudioStopped() || token !== culturePlayToken) break;

      // Map highlight cleanly even if sentence splitting counts differ slightly
      const highlightIdx = cultureSentencesList.length > 0
        ? Math.min(cultureSentencesList.length - 1, Math.floor((i / totalSteps) * cultureSentencesList.length))
        : -1;
      const item = highlightIdx >= 0 ? cultureSentencesList[highlightIdx] : null;

      if (item) {
        document.querySelectorAll('.culture-sentence.speaking-now').forEach(el => el.classList.remove('speaking-now'));
        const el = document.getElementById(item.id);
        if (el) {
          el.classList.add('speaking-now');
          el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }
      }

      const directRelPath = chapterMp3s[i] || '';
      const nextRelPath = chapterMp3s[i + 1] || '';
      const fallbackText = (cultureSentencesList[i] && cultureSentencesList[i].text) || (item && item.text) || '';

      await speakFullKoreanSentence(fallbackText, directRelPath, nextRelPath, rate);

      if (isAudioStopped() || token !== culturePlayToken) break;
      if (typeof waitMs === 'function') await waitMs(180);
    }

    document.querySelectorAll('.culture-sentence.speaking-now').forEach(el => el.classList.remove('speaking-now'));
    if (token === culturePlayToken && typeof setListenHighlight === 'function') {
      setListenHighlight(false);
    }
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
  let vListenSource = 'chapter'; // 'chapter' | 'random'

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
    document.getElementById('vListenBadge').textContent = vListenSource === 'random'
      ? `🎲 Random${chNum ? ' · Ch ' + chNum : ''} · Listening`
      : `Ch ${chNum} · Listening Practice`;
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
    repoStopFlag = false;
    if (typeof stopRequested !== 'undefined') { try { stopRequested = false; } catch (e) {} }
    vListenPlaying = true;
    const token = ++vListenToken;

    const playBtn = document.getElementById('vListenPlayPauseBtn');
    if (playBtn) playBtn.textContent = '⏸ Pause';

    while (vListenPlaying && token === vListenToken && vListenIdx < vListenWords.length) {
      const w = vListenWords[vListenIdx];
      const rate = (state && state.speed) || 0.65;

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
      document.getElementById('vListenStatus').textContent = `Next word...`;
      await waitMs(1150);

      if (!vListenPlaying || token !== vListenToken) return;

      if (vListenIdx + 1 < vListenWords.length) {
        vListenIdx++;
      } else {
        vListenPlaying = false;
        document.getElementById('vListenStatus').textContent = vListenSource === 'random'
          ? '✅ Random Listening Complete!'
          : '✅ Chapter Listening Complete!';
        if (playBtn) playBtn.textContent = '↻ Replay';
        vListenIdx = 0;
        break;
      }
    }
  }

  function hideAllMainViews() {
    ['authView', 'homeView', 'poolView', 'setupView', 'studyView', 'cultureView', 'quizView', 'resultsView', 'randomChoiceView', 'vocabListenView'].forEach(v => {
      const el = document.getElementById(v);
      if (el) el.classList.add('hidden');
    });
  }

  window.startVocabListeningPractice = function () {
    if (!currentChapterWords || !currentChapterWords.length) {
      alert('No words loaded in this chapter.');
      return;
    }
    vListenSource = 'chapter';
    ensureVocabListenView();
    if (typeof syncSpeedButtons === 'function') syncSpeedButtons();
    const shuffleBtn = document.getElementById('vListenShuffleBtn');
    if (shuffleBtn) {
      shuffleBtn.classList.remove('hidden');
      shuffleBtn.textContent = vListenShuffle ? '🔀 Order: Shuffled' : '🔀 Order: List';
    }
    vListenWords = vListenShuffle ? shuffle(currentChapterWords) : currentChapterWords.slice();
    vListenIdx = 0;

    hideAllMainViews();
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
    if (vListenSource === 'random') {
      stopAnyPlayback();
      vListenWords = shuffle(vListenWords);
      vListenIdx = 0;
      runVocabListenLoop();
      return;
    }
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
      ch: w.ch || (currentChapterMeta ? currentChapterMeta.id : 0)
    });
    updateVListenCardUI(true);
  };

  window.exitVocabListen = function () {
    stopAnyPlayback();
    const sec = document.getElementById('vocabListenView');
    if (sec) sec.classList.add('hidden');
    if (vListenSource === 'random') {
      openRandomChoiceView();
      return;
    }
    if (typeof openChapterSetup === 'function' && currentChapterMeta) {
      openChapterSetup(currentChapterMeta);
    } else if (typeof goHome === 'function') {
      goHome();
    }
  };

  if (typeof window.showView === 'function') {
    const origShowView = window.showView;
    window.showView = function (id) {
      stopAnyPlayback();
      const vSec = document.getElementById('vocabListenView');
      if (vSec) vSec.classList.add('hidden');
      const rSec = document.getElementById('randomChoiceView');
      if (rSec) rSec.classList.add('hidden');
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

  // --------------------------------------------------------------------------
  // 4. "RANDOM" CARD: TWO OPTIONS ("RANDOM QUIZ" vs "RANDOM LISTENING", CH 1–60)
  // --------------------------------------------------------------------------
  function renameHomeRandomCard() {
    const card = document.querySelector('.top-action-card[onclick*="startRandomPracticeQuiz"]');
    if (!card) return;
    const titleEl = card.querySelector('.top-action-title');
    const subEl = card.querySelector('.top-action-sub');
    if (titleEl) titleEl.textContent = 'Random';
    if (subEl) subEl.textContent = 'Quiz or Listen';
  }

  function ensureRandomChoiceView() {
    let sec = document.getElementById('randomChoiceView');
    if (sec) return sec;
    const container = document.querySelector('.container');
    if (!container) return null;

    sec = document.createElement('section');
    sec.id = 'randomChoiceView';
    sec.className = 'hidden';
    sec.innerHTML = `
      <div class="setup-shell">
        <div class="card">
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px;">
            <h2 style="margin:0; font-size:20px;">🎲 Random (Ch 1–60)</h2>
            <button class="pill-btn" style="background:var(--card-2); color:#fff;" onclick="goHome()">← Back</button>
          </div>
          <div id="randomPoolSubtext" style="color:var(--muted); font-size:13px;">
            Practice or listen to random words mixed across all loaded chapters (Ch 1–60).
          </div>
          <div class="pool-choice-row">
            <button class="btn secondary" id="randomQuizChoiceBtn" onclick="launchRandomQuizDirect()">📝 Random Quiz</button>
            <button class="btn" id="randomListenChoiceBtn" onclick="startRandomListeningPractice()">🎧 Random Listening</button>
          </div>
        </div>
      </div>
    `;
    container.appendChild(sec);
    return sec;
  }

  async function loadAllAvailableChapterWords() {
    const avail = (typeof chaptersData !== 'undefined' ? chaptersData : []).filter(c => c.available && c.file && c.id >= 1 && c.id <= 60);
    const pool = [];
    for (const meta of avail) {
      try {
        const res = await fetch(`./${meta.file}?t=${Date.now()}`, { cache: 'no-store' });
        if (res.ok) {
          const d = await res.json();
          (d.words || []).forEach(w => pool.push({ ...w, ch: meta.id }));
        }
      } catch (e) {}
    }
    return { pool, chapterCount: avail.length };
  }

  function openRandomChoiceView() {
    ensureRandomChoiceView();
    const availCount = (typeof chaptersData !== 'undefined' ? chaptersData : []).filter(c => c.available && c.file && c.id >= 1 && c.id <= 60).length;
    const sub = document.getElementById('randomPoolSubtext');
    if (sub) {
      sub.textContent = availCount > 0
        ? `Random words from ${availCount} loaded chapter${availCount === 1 ? '' : 's'} (Ch 1–60). Choose Random Quiz or hands-free Random Listening.`
        : 'No chapters available yet.';
    }
    hideAllMainViews();
    document.getElementById('randomChoiceView').classList.remove('hidden');
    window.scrollTo(0, 0);
  }

  const origStartRandomPracticeQuiz = window.startRandomPracticeQuiz;
  window.startRandomPracticeQuiz = function () {
    openRandomChoiceView();
  };

  window.launchRandomQuizDirect = function () {
    if (typeof origStartRandomPracticeQuiz === 'function') {
      origStartRandomPracticeQuiz();
    }
  };

  window.startRandomListeningPractice = async function () {
    const btn = document.getElementById('randomListenChoiceBtn');
    const origText = btn ? btn.textContent : '🎧 Random Listening';
    if (btn) {
      btn.disabled = true;
      btn.textContent = '⏳ Loading Ch 1–60...';
    }
    try {
      const { pool } = await loadAllAvailableChapterWords();
      if (!pool.length) {
        alert('No words available across loaded chapters yet.');
        return;
      }
      vListenSource = 'random';
      vListenShuffle = true;
      currentChapterMeta = { id: 0, ko: '랜덤 듣기', en: 'Random Listening', np: 'अनियमित सुनाइ' };
      currentChapterWords = pool;

      ensureVocabListenView();
      if (typeof syncSpeedButtons === 'function') syncSpeedButtons();
      const shuffleBtn = document.getElementById('vListenShuffleBtn');
      if (shuffleBtn) {
        shuffleBtn.textContent = '🔀 Reshuffle';
      }

      vListenWords = shuffle(pool);
      vListenIdx = 0;

      hideAllMainViews();
      document.getElementById('vocabListenView').classList.remove('hidden');
      window.scrollTo(0, 0);

      runVocabListenLoop();
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.textContent = origText;
      }
    }
  };

  // Initialize enhancements immediately
  ensureCornerTimerPill();
  syncCornerTimer();
  ensureVocabListenView();
  ensureRandomChoiceView();
  renameHomeRandomCard();
  updateSetupActionButtons();
  injectWordListHeaderShortcut();
})();
