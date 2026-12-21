(() => {
  const canvas = document.getElementById('scene');
  const $ = (id) => document.getElementById(id);
  const scene = new StadiumScene(canvas);
  const clubs = [
    { name: 'NORTHBRIDGE FC', short: 'N', tier: 'LEAGUE TWO · ENGLAND', need: 0 },
    { name: 'HARBOR CITY', short: 'H', tier: 'CHAMPIONSHIP · ENGLAND', need: 10 },
    { name: 'ROYAL ATHLETIC', short: 'R', tier: 'PREMIER DIVISION · ENGLAND', need: 22 },
  ];
  const stored = JSON.parse(localStorage.getItem('lastline-save') || '{}');
  const state = {
    club: Math.min(stored.club || 0, clubs.length - 1), xp: stored.xp || 0,
    cleanSheets: stored.cleanSheets || 0, careerSaves: stored.careerSaves || 0,
    drills: stored.drills || 0, skills: Object.assign({ reflex: 0, reach: 0, composure: 0 }, stored.skills || {}),
    active: false, shot: 0, saves: 0, outcomes: [], dives: [], phase: 'idle', shotStart: 0, shotDuration: 2150,
    dive: null, target: null, rushUsed: false, rushCharge: 100, resultAward: 0,
    sound: true, keeperX: 0, ball: null, introSeen: false,
  };
  const targets = [
    { lane: -1, height: 0, tag: 'LEFT CHANNEL' },
    { lane: 1, height: 0, tag: 'RIGHT CHANNEL' },
    { lane: 0, height: 1, tag: 'ONE-ON-ONE' },
    { lane: -1, height: -1, tag: 'LOW LEFT' },
    { lane: 1, height: -1, tag: 'LOW RIGHT' },
  ];
  const diveVectors = {
    left: [-1, 0], right: [1, 0], up: [0, 1], down: [0, -1],
    'up-left': [-1, 1], 'up-right': [1, 1], 'down-left': [-1, -1], 'down-right': [1, -1],
  };
  let W = 0, H = 0, dpr = 1, lastFrame = 0, nextShotTimer = null, toastTimer = null, audioCtx;
  const rand = (seed) => { const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 1.7);
    W = canvas.clientWidth; H = canvas.clientHeight;
    scene.resize(W, H, dpr);
  }
  window.addEventListener('resize', resize); resize();
  function save() {
    localStorage.setItem('lastline-save', JSON.stringify({ club: state.club, xp: state.xp, cleanSheets: state.cleanSheets, careerSaves: state.careerSaves, drills: state.drills, skills: state.skills }));
  }
  function tone(freq = 440, duration = .08, type = 'sine') {
    if (!state.sound) return;
    try { audioCtx ||= new (window.AudioContext || window.webkitAudioContext)(); const o = audioCtx.createOscillator(), g = audioCtx.createGain(); o.type = type; o.frequency.value = freq; g.gain.setValueAtTime(.055, audioCtx.currentTime); g.gain.exponentialRampToValueAtTime(.001, audioCtx.currentTime + duration); o.connect(g); g.connect(audioCtx.destination); o.start(); o.stop(audioCtx.currentTime + duration); } catch (_) {}
  }
  function toast(message) {
    const el = $('toast'); el.textContent = message; el.classList.add('show'); clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove('show'), 1700);
  }
  function clubUI() {
    const club = clubs[state.club]; $('clubName').textContent = club.name; $('crest').textContent = club.short;
    $('cleanSheets').textContent = state.cleanSheets;
  }
  function updateDots() {
    $('shotDots').innerHTML = Array.from({ length: 5 }, (_, i) => `<i class="shot-dot ${state.outcomes[i] === true ? 'done' : state.outcomes[i] === false ? 'miss' : ''} ${i === state.shot && state.active ? 'current' : ''}"></i>`).join('');
    $('shotCaption').textContent = state.active ? `SAVE ${Math.min(state.shot + (state.phase === 'flight' ? 1 : 0), 5)} OF 5` : 'SAVE 1 OF 5';
  }
  function showCard(id) { document.querySelectorAll('.game-card').forEach(c => c.classList.add('hidden')); if (id) $(id).classList.remove('hidden'); }
  function setCallout(text, show = true) { $('calloutText').textContent = text; $('shotCallout').classList.toggle('show', show); }
  function startCareer() {
    if (state.active) return;
    state.active = true; state.shot = 0; state.saves = 0; state.outcomes = []; state.dives = []; state.phase = 'ready'; state.dive = null; state.keeperX = 0;
    document.body.classList.add('game-active'); showCard(null); $('keeperNameplate').classList.remove('is-hidden');
    $('coachTip').innerHTML = '<span class="tip-icon">✦</span><div><strong>READ THE STRIKER</strong><span>Arrow buttons to dive. Use RUSH OUT for the one-on-one.</span></div>';
    updateDots(); clubUI(); setCallout('THE STRIKER IS READY'); scheduleShot(1000); tone(520, .12);
  }
  function scheduleShot(delay = 800) {
    clearTimeout(nextShotTimer);
    if (!state.active) return;
    nextShotTimer = setTimeout(() => beginShot(), delay);
  }
  function beginShot() {
    if (!state.active || state.shot >= 5) return;
    state.phase = 'flight'; state.shotStart = performance.now(); state.shotDuration = Math.max(1680, 2180 - state.skills.reflex * 120);
    state.target = { ...targets[state.shot] }; state.dive = null; state.rushUsed = false;
    state.ball = { x: .5, y: .44, r: 1 };
    $('rushMeter').style.width = `${state.rushCharge}%`;
    const one = state.target.tag === 'ONE-ON-ONE';
    setCallout(one ? 'ONE-ON-ONE · RUSH OUT NOW' : 'SHOT COMING · TRACK THE BALL');
    updateDots(); tone(240, .07, 'triangle');
  }
  function dive(action) {
    if (!state.active || state.phase !== 'flight' || state.dive || state.rushUsed) return;
    const target = state.target;
    const [lane, height] = diveVectors[action] || [0, 0];
    const x = lane * .48;
    const horizontalHit = lane === target.lane;
    const heightHit = height === target.height;
    const reachBonus = state.skills.reach >= 2 && target.lane === 0 && lane !== 0;
    const saved = (horizontalHit || reachBonus) && heightHit && target.tag !== 'ONE-ON-ONE';
    state.keeperX = x;
    state.dive = { action, x, vertical: height, started: performance.now(), saved, resolved: false };
    document.querySelectorAll('.dpad-key').forEach(b => b.classList.toggle('active', b.dataset.action === action));
    setTimeout(() => document.querySelectorAll('.dpad-key').forEach(b => b.classList.remove('active')), 180);
    tone(saved ? 620 : 330, .09, 'sawtooth');
  }
  function rush() {
    const rushThreshold = 100 - state.skills.composure * 20;
    if (!state.active || state.phase !== 'flight' || state.rushUsed || state.rushCharge < rushThreshold) return;
    state.rushUsed = true; state.rushCharge = 0;
    const oneOnOne = state.target.tag === 'ONE-ON-ONE';
    const progress = (performance.now() - state.shotStart) / state.shotDuration;
    const timingWindow = .065 + state.skills.composure * .035;
    const idealTiming = .39;
    const timingGood = progress >= idealTiming - timingWindow && progress <= idealTiming + timingWindow * 1.5;
    const saved = oneOnOne && timingGood;
    state.dive = { action: 'rush', x: 0, vertical: 0, started: performance.now(), saved, resolved: false, timing: progress < idealTiming - timingWindow ? 'early' : 'late' };
    $('rushMeter').style.width = '0%'; $('rushButton').classList.add('active'); setTimeout(() => $('rushButton').classList.remove('active'), 300);
    setCallout(saved ? 'BRAVE! YOU OWN THE BOX' : oneOnOne ? `RUSHED ${state.dive.timing.toUpperCase()} · MISSED THE STRIKER` : 'COMMITTED TOO EARLY');
    tone(saved ? 780 : 180, .2, 'triangle');
  }
  function resolveShot() {
    if (state.phase !== 'flight') return;
    const saved = !!(state.dive && state.dive.saved);
    state.outcomes[state.shot] = saved;
    state.phase = 'result'; state.shot++;
    if (saved) { state.saves++; state.careerSaves++; setCallout('SAVED · WHAT A STOP'); tone(740, .14); }
    else {
      const rushNote = state.target.tag === 'ONE-ON-ONE' && state.dive?.action === 'rush'
        ? ` · RUSHED ${state.dive.timing.toUpperCase()}`
        : state.target.tag === 'ONE-ON-ONE' ? ' · RUSH OUT NEXT TIME' : ' · RESET AND REFLECT';
      setCallout(`GOAL${rushNote}`); tone(150, .28, 'triangle');
    }
    if (state.dive) { state.dive.savedAt = saved ? state.shot - 1 : undefined; state.dive.missedAt = saved ? undefined : state.shot - 1; }
    updateDots();
    if (state.shot >= 5) setTimeout(finishDrill, 1200); else scheduleShot(1350);
  }
  function finishDrill() {
    state.active = false; state.phase = 'idle'; state.drills++;
    if (state.saves >= 4) state.cleanSheets++;
    state.resultAward = 35 + state.saves * 15 + (state.saves >= 4 ? 25 : 0);
    state.xp += state.resultAward; save(); clubUI(); updateDots();
    $('resultSaves').textContent = state.saves; $('resultXp').textContent = state.resultAward;
    const best = state.saves >= 4;
    $('resultKicker').textContent = best ? 'A CLEAN SHEET IN THE MAKING' : 'DRILL COMPLETE';
    $('resultTitle').innerHTML = best ? 'WALL<br><span>BUILT.</span>' : 'BACK<br><span>STRONGER.</span>';
    $('resultMessage').textContent = state.saves >= 4 ? 'Outstanding. Your reputation is growing fast.' : state.saves >= 2 ? 'Good work. Every shot is another lesson.' : 'The best keepers learn from every goal. Hit the training ground.';
    showCard('resultCard'); setCallout('FULL TIME');
  }
  function continueCareer() { checkPromotion(); showCard('upgradeCard'); renderSkills(); }
  function renderSkills() {
    $('xpBank').textContent = `${state.xp} XP`;
    const skills = [
      ['reflex', '⚡', 'QUICK HANDS', 'More time to read the shot', 50],
      ['reach', '↗', 'WINGSPAN', 'A little more reach on dives', 60],
      ['composure', '◉', 'COMPOSURE', 'A steadier one-on-one rush', 70],
    ];
    $('skillList').innerHTML = skills.map(([key, icon, name, desc, cost]) => `<div class="skill-row"><span class="skill-icon">${icon}</span><div class="skill-info"><strong>${name}</strong><small>${desc}</small></div><div class="skill-level">${Array.from({ length: 3 }, (_, i) => `<i class="${i < state.skills[key] ? 'on' : ''}"></i>`).join('')}</div><button class="skill-buy" data-skill="${key}" data-cost="${cost}" ${state.xp < cost || state.skills[key] >= 3 ? 'disabled' : ''}>${state.skills[key] >= 3 ? 'MAX' : `${cost} XP`}</button></div>`).join('');
    $('skillList').querySelectorAll('.skill-buy').forEach(button => button.addEventListener('click', () => {
      const skill = button.dataset.skill, cost = Number(button.dataset.cost);
      if (state.xp < cost || state.skills[skill] >= 3) return;
      state.xp -= cost; state.skills[skill]++; save(); renderSkills(); toast(`${skill.toUpperCase()} UPGRADED`); tone(650, .12);
    }));
  }
  function renderClubs() {
    $('clubList').innerHTML = clubs.map((club, i) => {
      const unlocked = i <= state.club, current = i === state.club;
      return `<div class="club-row ${current ? 'current' : ''}"><div class="club-crest">${club.short}</div><div class="club-info"><strong>${club.name}</strong><small>${club.tier}</small></div><span class="club-status">${current ? 'YOUR CLUB' : unlocked ? 'UNLOCKED' : `${club.need} CAREER SAVES`}</span></div>`;
    }).join('');
  }
  function checkPromotion() {
    if (state.club < clubs.length - 1 && state.careerSaves >= clubs[state.club + 1].need) {
      state.club++; save(); clubUI(); toast(`TRANSFER OFFER · ${clubs[state.club].name}`); tone(880, .25);
    }
  }
  function playAgain() { showCard(null); startCareer(); }
  $('startCareer').addEventListener('click', startCareer);
  $('cardStart').addEventListener('click', startCareer);
  $('skipIntro').addEventListener('click', startCareer);
  $('continueButton').addEventListener('click', continueCareer);
  $('replayButton').addEventListener('click', () => { checkPromotion(); playAgain(); });
  $('trainingDone').addEventListener('click', () => { checkPromotion(); showCard(null); startCareer(); });
  $('clubJourney').addEventListener('click', () => { renderClubs(); showCard('clubCard'); });
  $('journeyDone').addEventListener('click', () => { showCard('upgradeCard'); renderSkills(); });
  document.querySelectorAll('.dpad-key').forEach(button => button.addEventListener('pointerdown', e => { e.preventDefault(); dive(button.dataset.action); }));
  $('rushButton').addEventListener('pointerdown', e => { e.preventDefault(); rush(); });
  $('soundToggle').addEventListener('click', () => { state.sound = !state.sound; $('soundToggle').innerHTML = `♫ <span>SOUND ${state.sound ? 'ON' : 'OFF'}</span>`; if (state.sound) tone(480, .08); });
  window.addEventListener('keydown', e => {
    const actions = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down', q: 'up-left', e: 'up-right', z: 'down-left', c: 'down-right' };
    if (actions[e.key.toLowerCase()]) { e.preventDefault(); dive(actions[e.key.toLowerCase()]); }
    if (e.code === 'Space') { e.preventDefault(); rush(); }
  }, { passive: false });
  $('keeperNameplate').classList.add('is-hidden');
  clubUI(); updateDots();

  function update(now) {
    if (state.phase === 'flight') {
      if (now - state.shotStart >= state.shotDuration) resolveShot();
      if (!state.rushUsed) {
        const recharge = state.phase === 'flight' ? 18 : 10;
        state.rushCharge = Math.min(100, state.rushCharge + recharge * (now - lastFrame) / 1000);
        $('rushMeter').style.width = `${state.rushCharge}%`;
      }
    }
  }
  function frame(now) {
    if (!W || !H) return;
    update(now);
    scene.render(now, state);
    lastFrame = now;
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})();
