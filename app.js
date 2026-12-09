(() => {
  const STORAGE_KEY = 'toeic800_state_v1';

  // Persistent user progress
  let userState = loadState();
  // Loaded test data cache: { 1: {...}, 2: {...}, 3: {...}, 4: {...} }
  const testsCache = {};
  // Flat index of all 800 questions by qid
  const allQuestionsById = {};

  let selectedMode = 'practice'; // 'practice' | 'exam'
  let session = null;
  let timerInterval = null;

  // DOM refs
  const viewDashboard = document.getElementById('view-dashboard');
  const viewQuiz = document.getElementById('view-quiz');
  const testsGrid = document.getElementById('tests-grid');
  const partsGrid = document.getElementById('parts-grid');

  const audioBar = document.getElementById('audio-bar');
  const quizAudio = document.getElementById('quiz-audio');
  const audioPlayBtn = document.getElementById('audio-play');
  const audioRewBtn = document.getElementById('audio-rew');
  const audioFwdBtn = document.getElementById('audio-fwd');
  const audioSeek = document.getElementById('audio-seek');
  const audioTime = document.getElementById('audio-time');
  const audioSpeed = document.getElementById('audio-speed');
  const audioTestLabel = document.getElementById('audio-test-label');

  // ==================== INIT ====================
  init();

  async function init() {
    applyTheme();
    bindGlobalEvents();
    await loadAllTests();
    renderDashboard();
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        return {
          answers: parsed.answers || {},
          mistakes: Array.isArray(parsed.mistakes) ? parsed.mistakes : [],
          bookmarks: Array.isArray(parsed.bookmarks) ? parsed.bookmarks : [],
          darkMode: !!parsed.darkMode
        };
      }
    } catch (e) {
      console.error('Failed to load state', e);
    }
    return { answers: {}, mistakes: [], bookmarks: [], darkMode: false };
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(userState));
    } catch (e) {
      console.error('Failed to save state', e);
    }
    updateTopBadges();
  }

  function applyTheme() {
    document.body.classList.toggle('dark', userState.darkMode);
    document.getElementById('btn-theme').textContent = userState.darkMode ? '☀️' : '🌙';
  }

  async function loadAllTests() {
    const promises = [1, 2, 3, 4].map(async (t) => {
      const res = await fetch(`data/test${t}.json`);
      const data = await res.json();
      testsCache[t] = data;
      indexTestQuestions(t, data);
    });
    await Promise.all(promises);
  }

  function indexTestQuestions(t, data) {
    // Listening
    data.listening.part1.forEach(q => {
      const qid = `T${t}-L-Q${q.qNum}`;
      q.qid = qid; q.testNum = t; q.section = 'L';
      allQuestionsById[qid] = { q, testNum: t, section: 'L', part: 1, group: null };
    });
    data.listening.part2.forEach(q => {
      const qid = `T${t}-L-Q${q.qNum}`;
      q.qid = qid; q.testNum = t; q.section = 'L';
      allQuestionsById[qid] = { q, testNum: t, section: 'L', part: 2, group: null };
    });
    data.listening.part3.forEach(g => {
      g.questions.forEach(q => {
        const qid = `T${t}-L-Q${q.qNum}`;
        q.qid = qid; q.testNum = t; q.section = 'L';
        allQuestionsById[qid] = { q, testNum: t, section: 'L', part: 3, group: g };
      });
    });
    data.listening.part4.forEach(g => {
      g.questions.forEach(q => {
        const qid = `T${t}-L-Q${q.qNum}`;
        q.qid = qid; q.testNum = t; q.section = 'L';
        allQuestionsById[qid] = { q, testNum: t, section: 'L', part: 4, group: g };
      });
    });

    // Reading
    data.reading.part5.forEach(q => {
      const qid = `T${t}-R-Q${q.qNum}`;
      q.qid = qid; q.testNum = t; q.section = 'R';
      allQuestionsById[qid] = { q, testNum: t, section: 'R', part: 5, group: null };
    });
    data.reading.part6.forEach(g => {
      g.questions.forEach(q => {
        const qid = `T${t}-R-Q${q.qNum}`;
        q.qid = qid; q.testNum = t; q.section = 'R';
        allQuestionsById[qid] = { q, testNum: t, section: 'R', part: 6, group: g };
      });
    });
    data.reading.part7.forEach(g => {
      g.questions.forEach(q => {
        const qid = `T${t}-R-Q${q.qNum}`;
        q.qid = qid; q.testNum = t; q.section = 'R';
        allQuestionsById[qid] = { q, testNum: t, section: 'R', part: 7, group: g };
      });
    });
  }

  // ==================== GLOBAL EVENTS ====================
  function bindGlobalEvents() {
    document.getElementById('btn-home').addEventListener('click', goHome);
    document.getElementById('quiz-back-btn').addEventListener('click', goHome);

    document.getElementById('btn-theme').addEventListener('click', () => {
      userState.darkMode = !userState.darkMode;
      applyTheme();
      saveState();
    });

    document.getElementById('btn-reset').addEventListener('click', () => {
      if (confirm('確定要清除所有 800 題的作答紀錄、錯題本與收藏嗎？此動作無法復原。')) {
        userState = { answers: {}, mistakes: [], bookmarks: [], darkMode: userState.darkMode };
        saveState();
        if (viewDashboard.classList.contains('active')) renderDashboard();
        else goHome();
      }
    });

    document.querySelectorAll('.mode-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.mode-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        selectedMode = btn.dataset.mode;
      });
    });

    document.getElementById('btn-mistakes').addEventListener('click', startMistakesQuiz);
    document.getElementById('btn-bookmarks').addEventListener('click', startBookmarksQuiz);

    // Quiz controls
    document.getElementById('btn-prev').addEventListener('click', () => navigateUnit(-1));
    document.getElementById('btn-next').addEventListener('click', () => navigateUnit(1));
    document.getElementById('btn-nav-drawer').addEventListener('click', openNavModal);
    document.getElementById('close-nav-modal').addEventListener('click', () => {
      document.getElementById('nav-modal').classList.add('hidden');
    });
    document.querySelector('#nav-modal .modal-backdrop').addEventListener('click', () => {
      document.getElementById('nav-modal').classList.add('hidden');
    });

    document.getElementById('close-part-modal').addEventListener('click', () => {
      document.getElementById('part-modal').classList.add('hidden');
    });
    document.querySelector('#part-modal .modal-backdrop').addEventListener('click', () => {
      document.getElementById('part-modal').classList.add('hidden');
    });

    document.getElementById('toggle-blind').addEventListener('change', (e) => {
      if (!session) return;
      session.blindMode = e.target.checked;
      renderCurrentUnit();
    });

    document.getElementById('btn-submit-exam').addEventListener('click', submitExam);

    // Audio controls
    audioPlayBtn.addEventListener('click', toggleAudio);
    audioRewBtn.addEventListener('click', () => { quizAudio.currentTime = Math.max(0, quizAudio.currentTime - 5); });
    audioFwdBtn.addEventListener('click', () => { quizAudio.currentTime = Math.min(quizAudio.duration || 0, quizAudio.currentTime + 5); });
    audioSpeed.addEventListener('change', () => { quizAudio.playbackRate = parseFloat(audioSpeed.value); });
    audioSeek.addEventListener('input', () => {
      if (quizAudio.duration) {
        quizAudio.currentTime = (parseFloat(audioSeek.value) / 100) * quizAudio.duration;
      }
    });
    quizAudio.addEventListener('timeupdate', updateAudioUI);
    quizAudio.addEventListener('loadedmetadata', updateAudioUI);
    quizAudio.addEventListener('play', () => { audioPlayBtn.textContent = '⏸'; });
    quizAudio.addEventListener('pause', () => { audioPlayBtn.textContent = '▶'; });

    // Keyboard shortcuts
    document.addEventListener('keydown', handleKeyDown);
  }

  function handleKeyDown(e) {
    if (!viewQuiz.classList.contains('active') || !session) return;
    if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT' || e.target.tagName === 'TEXTAREA') return;

    const key = e.key.toUpperCase();
    if (key === 'ARROWLEFT') {
      e.preventDefault();
      navigateUnit(-1);
    } else if (key === 'ARROWRIGHT') {
      e.preventDefault();
      navigateUnit(1);
    } else if (key === ' ' && !audioBar.classList.contains('hidden')) {
      e.preventDefault();
      toggleAudio();
    } else if (['A', 'B', 'C', 'D', '1', '2', '3', '4'].includes(key)) {
      const map = { '1': 'A', '2': 'B', '3': 'C', '4': 'D' };
      const opt = map[key] || key;
      const unit = session.items[session.currentIndex];
      if (!unit) return;
      if (unit.type === 'single') {
        if (unit.question.options[opt] !== undefined) {
          selectOption(unit.question.qid, opt);
        }
      } else if (unit.type === 'group') {
        // Answer first unanswered question in group, or last if all answered
        const targetQ = unit.questions.find(q => !getSessionAnswer(q.qid)) || unit.questions[0];
        if (targetQ && targetQ.options[opt] !== undefined) {
          selectOption(targetQ.qid, opt);
        }
      }
    }
  }

  // ==================== DASHBOARD ====================
  function updateTopBadges() {
    document.getElementById('badge-mistakes').textContent = userState.mistakes.length;
    document.getElementById('badge-bookmarks').textContent = userState.bookmarks.length;
  }

  function renderDashboard() {
    updateTopBadges();

    // Calculate stats
    let totalAns = 0, totalCorrect = 0;
    let lAns = 0, lCorrect = 0;
    let rAns = 0, rCorrect = 0;

    for (const [qid, chosen] of Object.entries(userState.answers)) {
      const meta = allQuestionsById[qid];
      if (!meta) continue;
      totalAns++;
      const isRight = chosen === meta.q.answer;
      if (isRight) totalCorrect++;
      if (meta.section === 'L') {
        lAns++;
        if (isRight) lCorrect++;
      } else {
        rAns++;
        if (isRight) rCorrect++;
      }
    }

    document.getElementById('stat-answered').textContent = `${totalAns} / 800`;
    document.getElementById('stat-accuracy').textContent = totalAns ? `${Math.round((totalCorrect / totalAns) * 100)}%` : '0%';
    document.getElementById('stat-listening-acc').textContent = lAns ? `${Math.round((lCorrect / lAns) * 100)}%` : '--';
    document.getElementById('stat-reading-acc').textContent = rAns ? `${Math.round((rCorrect / rAns) * 100)}%` : '--';

    // Render 4 Test cards
    const chNum = ['', '一', '二', '三', '四'];
    testsGrid.innerHTML = [1, 2, 3, 4].map(t => {
      const lDone = countDone(t, 'L');
      const rDone = countDone(t, 'R');
      return `
        <div class="test-card">
          <div class="test-card-head">
            <span class="test-card-title">第 ${chNum[t]} 回模擬試題</span>
            <span class="test-card-sub">共 200 題</span>
          </div>

          <div class="sub-block">
            <div class="sub-block-top">
              <span>🎧 聽力測驗 (Part 1–4)</span>
              <span>${lDone} / 100</span>
            </div>
            <div class="progress-track">
              <div class="progress-fill" style="width: ${lDone}%"></div>
            </div>
            <div class="btn-row">
              <button class="btn-sm teal" onclick="window.__toeic.startTest(${t}, 'L')">開始聽力 100 題</button>
              <button class="btn-sm" onclick="window.__toeic.openPartSelector(${t}, 'L')">選大題</button>
            </div>
          </div>

          <div class="sub-block">
            <div class="sub-block-top">
              <span>📖 閱讀測驗 (Part 5–7)</span>
              <span>${rDone} / 100</span>
            </div>
            <div class="progress-track">
              <div class="progress-fill reading" style="width: ${rDone}%"></div>
            </div>
            <div class="btn-row">
              <button class="btn-sm primary" onclick="window.__toeic.startTest(${t}, 'R')">開始閱讀 100 題</button>
              <button class="btn-sm" onclick="window.__toeic.openPartSelector(${t}, 'R')">選大題</button>
            </div>
          </div>

          <button class="btn-full-mock" onclick="window.__toeic.startFullMock(${t})">
            🏆 第 ${t} 回全真 200 題模擬考
          </button>
        </div>
      `;
    }).join('');

    // Render Cross-test Part cards
    const partDefs = [
      { part: 1, sec: 'L', name: 'Part 1 照片描述', desc: '4 回共 24 題・看圖辨音' },
      { part: 2, sec: 'L', name: 'Part 2 應答問題', desc: '4 回共 100 題・直覺問答' },
      { part: 3, sec: 'L', name: 'Part 3 簡短對話', desc: '4 回共 156 題・52 組對話' },
      { part: 4, sec: 'L', name: 'Part 4 簡短獨白', desc: '4 回共 120 題・40 組演說' },
      { part: 5, sec: 'R', name: 'Part 5 句子填空', desc: '4 回共 120 題・文法單字' },
      { part: 6, sec: 'R', name: 'Part 6 段落填空', desc: '4 回共 64 題・16 篇短文' },
      { part: 7, sec: 'R', name: 'Part 7 閱讀理解', desc: '4 回共 216 題・單篇與多篇' }
    ];

    partsGrid.innerHTML = partDefs.map(p => `
      <button class="part-card" onclick="window.__toeic.startCrossPart(${p.part})">
        <span class="part-card-tag ${p.sec === 'L' ? 'l' : 'r'}">${p.sec === 'L' ? 'Listening' : 'Reading'}</span>
        <div class="part-card-name">${p.name}</div>
        <div class="part-card-count">${p.desc}</div>
      </button>
    `).join('');
  }

  function countDone(testNum, section) {
    let count = 0;
    for (let i = 1; i <= 100; i++) {
      if (userState.answers[`T${testNum}-${section}-Q${i}`]) count++;
    }
    return count;
  }

  // ==================== SESSION BUILDERS ====================
  function buildListeningUnits(testNum, parts = [1, 2, 3, 4]) {
    const l = testsCache[testNum].listening;
    const units = [];
    if (parts.includes(1)) {
      l.part1.forEach(q => units.push({ type: 'single', testNum, section: 'L', part: 1, question: q }));
    }
    if (parts.includes(2)) {
      l.part2.forEach(q => units.push({ type: 'single', testNum, section: 'L', part: 2, question: q }));
    }
    if (parts.includes(3)) {
      l.part3.forEach(g => units.push({ type: 'group', testNum, section: 'L', part: 3, group: g, questions: g.questions }));
    }
    if (parts.includes(4)) {
      l.part4.forEach(g => units.push({ type: 'group', testNum, section: 'L', part: 4, group: g, questions: g.questions }));
    }
    return units;
  }

  function buildReadingUnits(testNum, parts = [5, 6, 7]) {
    const r = testsCache[testNum].reading;
    const units = [];
    if (parts.includes(5)) {
      r.part5.forEach(q => units.push({ type: 'single', testNum, section: 'R', part: 5, question: q }));
    }
    if (parts.includes(6)) {
      r.part6.forEach(g => units.push({ type: 'group', testNum, section: 'R', part: 6, group: g, questions: g.questions }));
    }
    if (parts.includes(7)) {
      r.part7.forEach(g => units.push({ type: 'group', testNum, section: 'R', part: 7, group: g, questions: g.questions }));
    }
    return units;
  }

  function startTest(testNum, section, specificParts = null) {
    const units = section === 'L'
      ? buildListeningUnits(testNum, specificParts || [1, 2, 3, 4])
      : buildReadingUnits(testNum, specificParts || [5, 6, 7]);

    const partLabel = specificParts ? ` Part ${specificParts.join(',')}` : '';
    const title = `第 ${testNum} 回 ${section === 'L' ? '聽力測驗' : '閱讀測驗'}${partLabel}`;
    const examMinutes = specificParts ? 20 : (section === 'L' ? 45 : 75);

    launchSession({
      title,
      mode: selectedMode,
      items: units,
      examSeconds: examMinutes * 60,
      hasListening: section === 'L',
      defaultAudioTest: section === 'L' ? testNum : null
    });
  }

  function startFullMock(testNum) {
    const lUnits = buildListeningUnits(testNum);
    const rUnits = buildReadingUnits(testNum);
    launchSession({
      title: `第 ${testNum} 回 全真模擬考 (200 題)`,
      mode: 'exam',
      items: [...lUnits, ...rUnits],
      examSeconds: 120 * 60,
      hasListening: true,
      defaultAudioTest: testNum
    });
  }

  function startCrossPart(partNum) {
    const units = [];
    const isL = partNum <= 4;
    for (let t = 1; t <= 4; t++) {
      if (isL) units.push(...buildListeningUnits(t, [partNum]));
      else units.push(...buildReadingUnits(t, [partNum]));
    }
    launchSession({
      title: `Part ${partNum} 專項訓練 (4 回合輯)`,
      mode: selectedMode,
      items: units,
      examSeconds: 45 * 60,
      hasListening: isL,
      defaultAudioTest: isL ? 1 : null
    });
  }

  function startMistakesQuiz() {
    if (userState.mistakes.length === 0) {
      alert('目前錯題本是空的！答錯的題目會自動收錄在這裡。');
      return;
    }
    const units = [];
    let hasL = false;
    userState.mistakes.forEach(qid => {
      const meta = allQuestionsById[qid];
      if (!meta) return;
      if (meta.section === 'L') hasL = true;
      units.push({
        type: 'single',
        testNum: meta.testNum,
        section: meta.section,
        part: meta.part,
        group: meta.group,
        question: meta.q
      });
    });
    launchSession({
      title: `📕 錯題本複習 (${units.length} 題)`,
      mode: 'practice',
      items: units,
      examSeconds: 0,
      hasListening: hasL,
      defaultAudioTest: null,
      isMistakeReview: true
    });
  }

  function startBookmarksQuiz() {
    if (userState.bookmarks.length === 0) {
      alert('目前收藏夾是空的！作答時可點擊右上角「☆ 收藏」加入重點題目。');
      return;
    }
    const units = [];
    let hasL = false;
    userState.bookmarks.forEach(qid => {
      const meta = allQuestionsById[qid];
      if (!meta) return;
      if (meta.section === 'L') hasL = true;
      units.push({
        type: 'single',
        testNum: meta.testNum,
        section: meta.section,
        part: meta.part,
        group: meta.group,
        question: meta.q
      });
    });
    launchSession({
      title: `⭐ 收藏題庫 (${units.length} 題)`,
      mode: 'practice',
      items: units,
      examSeconds: 0,
      hasListening: hasL,
      defaultAudioTest: null
    });
  }

  function openPartSelector(testNum, section) {
    const modal = document.getElementById('part-modal');
    const title = document.getElementById('part-modal-title');
    const list = document.getElementById('part-modal-list');
    title.textContent = `第 ${testNum} 回 — 選擇${section === 'L' ? '聽力' : '閱讀'}大題`;

    const parts = section === 'L'
      ? [
          { p: 1, label: 'Part 1 照片描述', count: 'Q1 - Q6 (6 題)' },
          { p: 2, label: 'Part 2 應答問題', count: 'Q7 - Q31 (25 題)' },
          { p: 3, label: 'Part 3 簡短對話', count: 'Q32 - Q70 (39 題)' },
          { p: 4, label: 'Part 4 簡短獨白', count: 'Q71 - Q100 (30 題)' }
        ]
      : [
          { p: 5, label: 'Part 5 句子填空', count: 'Q1 - Q30 (30 題)' },
          { p: 6, label: 'Part 6 段落填空', count: 'Q31 - Q46 (16 題)' },
          { p: 7, label: 'Part 7 閱讀理解', count: 'Q47 - Q100 (54 題)' }
        ];

    list.innerHTML = parts.map(item => `
      <button class="part-modal-item" onclick="window.__toeic.startPartFromModal(${testNum}, '${section}', ${item.p})">
        <span>${item.label}</span>
        <span style="color:var(--text-muted); font-weight:500;">${item.count}</span>
      </button>
    `).join('');

    modal.classList.remove('hidden');
  }

  // ==================== LAUNCH & RUN QUIZ ====================
  function launchSession(cfg) {
    session = {
      title: cfg.title,
      mode: cfg.mode,
      items: cfg.items,
      currentIndex: 0,
      sessionAnswers: {},
      submitted: false,
      filterWrongOnly: false,
      blindMode: cfg.mode === 'exam',
      hasListening: cfg.hasListening,
      currentAudioTest: null,
      isMistakeReview: !!cfg.isMistakeReview,
      timerSeconds: cfg.mode === 'exam' ? cfg.examSeconds : 0
    };

    // Pre-fill answers in practice mode if not mistake review
    if (cfg.mode === 'practice' && !cfg.isMistakeReview) {
      getAllSessionQuestions().forEach(q => {
        if (userState.answers[q.qid]) {
          session.sessionAnswers[q.qid] = userState.answers[q.qid];
        }
      });
    }

    document.getElementById('quiz-title').textContent = session.title;
    document.getElementById('quiz-mode-badge').textContent = session.mode === 'exam' ? '模擬測驗模式' : '即時練習模式';
    document.getElementById('btn-submit-exam').classList.toggle('hidden', session.mode !== 'exam');
    document.getElementById('exam-result-banner').classList.add('hidden');
    document.getElementById('blind-mode-wrap').classList.toggle('hidden', !session.hasListening);
    document.getElementById('toggle-blind').checked = session.blindMode;

    viewDashboard.classList.remove('active');
    viewQuiz.classList.add('active');

    startTimer();
    renderCurrentUnit();
    window.scrollTo({ top: 0 });
  }

  function goHome() {
    stopTimer();
    quizAudio.pause();
    audioBar.classList.add('hidden');
    session = null;
    viewQuiz.classList.remove('active');
    viewDashboard.classList.add('active');
    renderDashboard();
  }

  function startTimer() {
    stopTimer();
    updateTimerUI();
    timerInterval = setInterval(() => {
      if (!session) return;
      if (session.mode === 'exam') {
        if (session.submitted) return;
        session.timerSeconds--;
        if (session.timerSeconds <= 0) {
          session.timerSeconds = 0;
          updateTimerUI();
          submitExam(true);
          return;
        }
      } else {
        session.timerSeconds++;
      }
      updateTimerUI();
    }, 1000);
  }

  function stopTimer() {
    if (timerInterval) {
      clearInterval(timerInterval);
      timerInterval = null;
    }
  }

  function updateTimerUI() {
    if (!session) return;
    const s = Math.max(0, session.timerSeconds);
    const hrs = Math.floor(s / 3600);
    const mins = Math.floor((s % 3600) / 60);
    const secs = s % 60;
    const str = hrs > 0
      ? `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
      : `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
    document.getElementById('quiz-timer').textContent = `⏱️ ${str}`;
  }

  function getAllSessionQuestions() {
    const list = [];
    session.items.forEach(u => {
      if (u.type === 'single') list.push(u.question);
      else list.push(...u.questions);
    });
    return list;
  }

  function getSessionAnswer(qid) {
    return session.sessionAnswers[qid] || null;
  }

  // ==================== AUDIO ====================
  function syncAudioForUnit(unit) {
    if (!unit || unit.section !== 'L') {
      if (!session.hasListening || unit.section === 'R') {
        audioBar.classList.add('hidden');
        quizAudio.pause();
      }
      return;
    }

    audioBar.classList.remove('hidden');
    if (session.currentAudioTest !== unit.testNum) {
      session.currentAudioTest = unit.testNum;
      const src = `audio/test${unit.testNum}.m4a`;
      quizAudio.src = src;
      quizAudio.playbackRate = parseFloat(audioSpeed.value);
      audioTestLabel.textContent = `第 ${unit.testNum} 回音檔`;
    }
  }

  function toggleAudio() {
    if (quizAudio.paused) quizAudio.play().catch(() => {});
    else quizAudio.pause();
  }

  function formatTime(sec) {
    if (!sec || isNaN(sec)) return '00:00';
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  function updateAudioUI() {
    const cur = quizAudio.currentTime || 0;
    const dur = quizAudio.duration || 0;
    audioTime.textContent = `${formatTime(cur)} / ${formatTime(dur)}`;
    if (dur > 0) {
      audioSeek.value = (cur / dur) * 100;
    } else {
      audioSeek.value = 0;
    }
  }

  // ==================== RENDER CURRENT UNIT ====================
  function renderCurrentUnit() {
    const unit = session.items[session.currentIndex];
    if (!unit) return;

    syncAudioForUnit(unit);

    // Update progress text & nav buttons
    const allQs = getAllSessionQuestions();
    const firstQ = unit.type === 'single' ? unit.question : unit.questions[0];
    const qPos = allQs.findIndex(q => q.qid === firstQ.qid) + 1;
    document.getElementById('quiz-progress-text').textContent = `${qPos}/${allQs.length}`;

    document.getElementById('btn-prev').disabled = session.currentIndex === 0;
    document.getElementById('btn-next').disabled = session.currentIndex === session.items.length - 1;

    const container = document.getElementById('quiz-content');
    if (unit.type === 'single') {
      if (unit.group) {
        // Single question from Mistake/Bookmark that belongs to a group (P3/P4/P6/P7)
        container.innerHTML = renderSplitLayout(unit, [unit.question], unit.group);
      } else {
        container.innerHTML = `<div class="single-wrap">${renderQuestionCard(unit.question, unit.part, unit.testNum)}</div>`;
      }
    } else {
      container.innerHTML = renderSplitLayout(unit, unit.questions, unit.group);
    }
  }

  function renderSplitLayout(unit, questions, group) {
    const isL = unit.section === 'L';
    const showAnswerDetails = session.mode === 'practice'
      ? questions.some(q => !!getSessionAnswer(q.qid))
      : session.submitted;

    // For Listening P3/P4: hide script if blindMode is on and not yet answered/submitted
    const hideScript = isL && session.blindMode && !showAnswerDetails;

    let leftHtml = '';
    if (isL) {
      leftHtml = `
        <div class="passage-pane">
          <div class="passage-header">
            <span class="passage-title">🎧 第 ${unit.testNum} 回 Part ${unit.part} (Q${group.startQ}–Q${group.endQ})</span>
            <button class="btn-sm" style="flex:0 0 auto;" onclick="window.__toeic.toggleScriptPane()">
              👁️ 顯示 / 隱藏原文與翻譯
            </button>
          </div>
          ${group.graphicImage ? `
            <div class="graphic-wrap">
              <img src="${group.graphicImage}" alt="Graphic" />
            </div>
          ` : ''}
          <div id="script-reveal-area" class="${hideScript ? 'hidden' : ''}">
            <div class="passage-text"><strong>【聽力原文】</strong>\n${escapeHtml(group.scriptEn)}</div>
            <div class="passage-zh"><strong>【中文翻譯】</strong>\n${escapeHtml(group.scriptZh)}</div>
            ${group.scriptVocab ? `<div class="passage-vocab">${escapeHtml(group.scriptVocab)}</div>` : ''}
          </div>
          ${hideScript ? `<div style="color:var(--text-muted); font-size:0.9rem; padding:12px 0;">🎧 盲聽模式中：作答後將自動解鎖聽力原文與中文翻譯（或點擊右上按鈕查看）。</div>` : ''}
        </div>
      `;
    } else {
      leftHtml = `
        <div class="passage-pane">
          <div class="passage-header">
            <span class="passage-title">📖 第 ${unit.testNum} 回 ${escapeHtml(group.title || `Part ${unit.part}`)}</span>
            <button class="btn-sm" style="flex:0 0 auto;" onclick="window.__toeic.toggleZhPane()">
              🌐 顯示 / 隱藏中文翻譯
            </button>
          </div>
          <div class="passage-text">${escapeHtml(group.en)}</div>
          <div id="zh-reveal-area" class="passage-zh ${showAnswerDetails ? '' : 'hidden'}">
            <strong>【全文中文翻譯】</strong>\n${escapeHtml(group.zh)}
          </div>
        </div>
      `;
    }

    const rightHtml = `
      <div class="questions-pane">
        ${questions.map(q => renderQuestionCard(q, unit.part, unit.testNum)).join('')}
      </div>
    `;

    return `<div class="split-layout">${leftHtml}${rightHtml}</div>`;
  }

  function renderQuestionCard(q, part, testNum) {
    const chosen = getSessionAnswer(q.qid);
    const isAnswered = !!chosen;
    const isRevealed = (session.mode === 'practice' && isAnswered) || session.submitted;
    const isBookmarked = userState.bookmarks.includes(q.qid);
    const hideOptionText = (part === 1 || part === 2) && session.blindMode && !isRevealed;

    const optKeys = part === 2 ? ['A', 'B', 'C'] : ['A', 'B', 'C', 'D'];

    const optionsHtml = optKeys.map(key => {
      const val = q.options[key] || '';
      let cls = 'option-btn';
      if (isRevealed) {
        if (key === q.answer) cls += ' correct';
        else if (key === chosen && chosen !== q.answer) cls += ' wrong';
      } else if (key === chosen) {
        cls += ' selected';
      }

      const displayText = hideOptionText
        ? `<span class="blind-mask">（盲聽隱藏中 — 請聽音檔作答）</span>`
        : `<span>${escapeHtml(val)}</span>`;

      return `
        <button class="${cls}" ${session.submitted ? 'disabled' : ''} onclick="window.__toeic.selectOption('${q.qid}', '${key}')">
          <span class="opt-key">(${key})</span>
          ${displayText}
        </button>
      `;
    }).join('');

    const stemHtml = q.stem
      ? (hideOptionText && part === 2
          ? `<div class="q-stem blind-mask">（Part 2 題目語音盲聽中… 作答後顯示題幹）</div>`
          : `<div class="q-stem">${escapeHtml(q.stem)}</div>`)
      : '';

    const photoHtml = (part === 1 && q.image)
      ? `<div class="p1-photo-wrap"><img src="${q.image}" alt="Part 1 Photo Q${q.qNum}" /></div>`
      : '';

    const expStatusCls = chosen ? (chosen === q.answer ? 'correct' : 'wrong') : '';
    const expHtml = isRevealed
      ? `<div class="exp-panel ${expStatusCls}">
           <div class="exp-panel-title">💡 正確答案：(${q.answer}) ${chosen ? (chosen === q.answer ? '✅ 答對了！' : `❌ 你選 (${chosen})`) : '⚪ 未作答'}</div>
           ${escapeHtml(q.explanation)}
         </div>`
      : '';

    return `
      <div class="q-card" id="card-${q.qid}">
        <div class="q-header">
          <div class="q-badges">
            <span class="q-num-pill">第 ${testNum} 回 ・ Part ${part} ・ Q${q.qNum}</span>
            ${q.tag ? `<span class="q-tag-pill">${escapeHtml(q.tag)}</span>` : ''}
          </div>
          <button class="bookmark-btn ${isBookmarked ? 'active' : ''}" onclick="window.__toeic.toggleBookmark('${q.qid}')">
            ${isBookmarked ? '★ 已收藏' : '☆ 收藏'}
          </button>
        </div>
        ${photoHtml}
        ${stemHtml}
        <div class="options-group">${optionsHtml}</div>
        ${expHtml}
      </div>
    `;
  }

  // ==================== INTERACTIONS ====================
  function selectOption(qid, optKey) {
    if (!session || session.submitted) return;

    session.sessionAnswers[qid] = optKey;

    if (session.mode === 'practice') {
      recordAnswerToState(qid, optKey);
    }

    renderCurrentUnit();
  }

  function recordAnswerToState(qid, optKey) {
    userState.answers[qid] = optKey;
    const meta = allQuestionsById[qid];
    if (meta) {
      const isCorrect = optKey === meta.q.answer;
      const idx = userState.mistakes.indexOf(qid);
      if (!isCorrect && idx === -1) {
        userState.mistakes.push(qid);
      } else if (isCorrect && idx !== -1 && !session.isMistakeReview) {
        // Keep in mistakes during mistake review until user navigates or explicitly practices, or remove on correct
        userState.mistakes.splice(idx, 1);
      } else if (isCorrect && idx !== -1 && session.isMistakeReview) {
        userState.mistakes.splice(idx, 1);
      }
    }
    saveState();
  }

  function toggleBookmark(qid) {
    const idx = userState.bookmarks.indexOf(qid);
    if (idx === -1) userState.bookmarks.push(qid);
    else userState.bookmarks.splice(idx, 1);
    saveState();
    renderCurrentUnit();
  }

  function navigateUnit(delta) {
    if (!session) return;
    const nextIdx = session.currentIndex + delta;
    if (nextIdx >= 0 && nextIdx < session.items.length) {
      session.currentIndex = nextIdx;
      renderCurrentUnit();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }

  function submitExam(auto = false) {
    if (!session || session.submitted) return;
    const allQs = getAllSessionQuestions();
    const unanswered = allQs.filter(q => !session.sessionAnswers[q.qid]).length;

    if (!auto && unanswered > 0) {
      if (!confirm(`還有 ${unanswered} 題尚未作答，確定要現在交卷批改嗎？`)) return;
    }

    session.submitted = true;
    stopTimer();
    quizAudio.pause();

    // Persist all answers and compute stats
    let lCorrect = 0, lTotal = 0;
    let rCorrect = 0, rTotal = 0;
    const partStats = {};

    allQs.forEach(q => {
      const chosen = session.sessionAnswers[q.qid];
      if (chosen) {
        recordAnswerToState(q.qid, chosen);
      }
      const meta = allQuestionsById[q.qid];
      const p = meta.part;
      if (!partStats[p]) partStats[p] = { correct: 0, total: 0 };
      partStats[p].total++;

      const isRight = chosen === q.answer;
      if (isRight) partStats[p].correct++;

      if (meta.section === 'L') {
        lTotal++;
        if (isRight) lCorrect++;
      } else {
        rTotal++;
        if (isRight) rCorrect++;
      }
    });

    // Rough TOEIC score conversion (5 to 495 per section)
    const lScore = lTotal > 0 ? Math.min(495, Math.max(5, Math.round((lCorrect / lTotal) * 490 / 5) * 5 + 5)) : 0;
    const rScore = rTotal > 0 ? Math.min(495, Math.max(5, Math.round((rCorrect / rTotal) * 490 / 5) * 5 + 5)) : 0;
    const totalScore = lScore + rScore;

    const totalCorrect = lCorrect + rCorrect;
    const banner = document.getElementById('exam-result-banner');
    banner.innerHTML = `
      <div class="result-top">
        <div>
          <div style="font-size:0.9rem; color:var(--text-muted); font-weight:700;">模擬測驗成績單</div>
          <div class="result-score-big">答對 ${totalCorrect} / ${allQs.length} 題 (${Math.round((totalCorrect / allQs.length) * 100)}%)</div>
          ${lTotal > 0 && rTotal > 0 ? `<div style="font-weight:700; color:var(--teal);">預估多益分數：${totalScore} 分 (聽力 ${lScore} ＋ 閱讀 ${rScore})</div>` : ''}
          ${lTotal > 0 && rTotal === 0 ? `<div style="font-weight:700; color:var(--teal);">預估聽力分數：${lScore} / 495 分</div>` : ''}
          ${rTotal > 0 && lTotal === 0 ? `<div style="font-weight:700; color:var(--primary);">預估閱讀分數：${rScore} / 495 分</div>` : ''}
        </div>
        <div class="btn-row" style="flex:0 0 auto;">
          <button class="btn-outline" onclick="window.__toeic.jumpToFirstWrong()">🔍 跳至第一題錯題</button>
        </div>
      </div>
      <div class="result-parts">
        ${Object.keys(partStats).sort().map(p => `
          <span class="result-part-chip">Part ${p}: ${partStats[p].correct} / ${partStats[p].total}</span>
        `).join('')}
      </div>
    `;
    banner.classList.remove('hidden');
    document.getElementById('btn-submit-exam').classList.add('hidden');
    renderCurrentUnit();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function jumpToFirstWrong() {
    if (!session) return;
    for (let i = 0; i < session.items.length; i++) {
      const u = session.items[i];
      const qs = u.type === 'single' ? [u.question] : u.questions;
      if (qs.some(q => session.sessionAnswers[q.qid] !== q.answer)) {
        session.currentIndex = i;
        renderCurrentUnit();
        return;
      }
    }
    alert('恭喜！本次測驗全部答對，沒有錯題！');
  }

  function openNavModal() {
    if (!session) return;
    const modal = document.getElementById('nav-modal');
    const grid = document.getElementById('nav-grid');

    const cells = [];
    session.items.forEach((u, idx) => {
      const qs = u.type === 'single' ? [u.question] : u.questions;
      qs.forEach(q => {
        const chosen = getSessionAnswer(q.qid);
        const isCurrent = idx === session.currentIndex;
        const isRevealed = (session.mode === 'practice' && !!chosen) || session.submitted;
        const isBookmarked = userState.bookmarks.includes(q.qid);

        let cls = 'nav-cell';
        if (isCurrent) cls += ' current';
        if (isBookmarked) cls += ' bookmarked';
        if (isRevealed && chosen) {
          cls += (chosen === q.answer ? ' correct' : ' wrong');
        } else if (chosen) {
          cls += ' answered';
        }
        cells.push(`<button class="${cls}" onclick="window.__toeic.jumpToUnit(${idx})">${q.qNum}</button>`);
      });
    });

    grid.innerHTML = cells.join('');
    modal.classList.remove('hidden');
  }

  function jumpToUnit(idx) {
    if (!session) return;
    session.currentIndex = idx;
    document.getElementById('nav-modal').classList.add('hidden');
    renderCurrentUnit();
    window.scrollTo({ top: 0 });
  }

  function escapeHtml(str) {
    if (!str) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  // Expose handlers for inline onclick
  window.__toeic = {
    startTest,
    startFullMock,
    startCrossPart,
    openPartSelector,
    startPartFromModal: (t, sec, p) => {
      document.getElementById('part-modal').classList.add('hidden');
      startTest(t, sec, [p]);
    },
    selectOption,
    toggleBookmark,
    jumpToUnit,
    jumpToFirstWrong,
    toggleScriptPane: () => {
      const el = document.getElementById('script-reveal-area');
      if (el) el.classList.toggle('hidden');
    },
    toggleZhPane: () => {
      const el = document.getElementById('zh-reveal-area');
      if (el) el.classList.toggle('hidden');
    }
  };
})();
