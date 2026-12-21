(() => {
  const canvas = document.getElementById('scene');
  const ctx = canvas.getContext('2d');
  const $ = (id) => document.getElementById(id);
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
  let W = 0, H = 0, dpr = 1, lastFrame = 0, nextShotTimer = null, toastTimer = null, audioCtx;
  const rand = (seed) => { const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = canvas.clientWidth; H = canvas.clientHeight;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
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
    let x = state.keeperX, vertical = 0;
    if (action === 'left') x = -.48;
    if (action === 'right') x = .48;
    if (action === 'up') vertical = 1;
    if (action === 'down') vertical = -1;
    const horizontalHit = action === 'left' ? target.lane === -1 : action === 'right' ? target.lane === 1 : target.lane === 0;
    const heightHit = action === 'up' ? target.height === 1 : action === 'down' ? target.height === -1 : target.height === 0 || target.height === -1;
    const reachBonus = state.skills.reach >= 2 && target.lane === 0 && (action === 'left' || action === 'right');
    const saved = (horizontalHit || reachBonus) && heightHit && target.tag !== 'ONE-ON-ONE';
    state.keeperX = x;
    state.dive = { action, x, vertical, started: performance.now(), saved, resolved: false };
    document.querySelectorAll('.dpad-key').forEach(b => b.classList.toggle('active', b.dataset.action === action));
    setTimeout(() => document.querySelectorAll('.dpad-key').forEach(b => b.classList.remove('active')), 180);
    tone(saved ? 620 : 330, .09, 'sawtooth');
  }
  function rush() {
    const rushThreshold = 100 - state.skills.composure * 20;
    if (!state.active || state.phase !== 'flight' || state.rushUsed || state.rushCharge < rushThreshold) return;
    state.rushUsed = true; state.rushCharge = 0;
    const saved = state.target.tag === 'ONE-ON-ONE';
    state.dive = { action: 'rush', x: 0, vertical: 0, started: performance.now(), saved, resolved: false };
    $('rushMeter').style.width = '0%'; $('rushButton').classList.add('active'); setTimeout(() => $('rushButton').classList.remove('active'), 300);
    setCallout(saved ? 'BRAVE! YOU OWN THE BOX' : 'COMMITTED TOO EARLY');
    tone(saved ? 780 : 180, .2, 'triangle');
  }
  function resolveShot() {
    if (state.phase !== 'flight') return;
    const saved = !!(state.dive && state.dive.saved);
    state.outcomes[state.shot] = saved;
    state.phase = 'result'; state.shot++;
    if (saved) { state.saves++; state.careerSaves++; setCallout('SAVED · WHAT A STOP'); tone(740, .14); }
    else { setCallout(state.target.tag === 'ONE-ON-ONE' && !state.rushUsed ? 'GOAL · RUSH OUT NEXT TIME' : 'GOAL · RESET AND REFLECT'); tone(150, .28, 'triangle'); }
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
    const actions = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down' };
    if (actions[e.key]) { e.preventDefault(); dive(actions[e.key]); }
    if (e.code === 'Space') { e.preventDefault(); rush(); }
  }, { passive: false });
  $('keeperNameplate').classList.add('is-hidden');
  clubUI(); updateDots();

  function drawBackground(t) {
    const sky = ctx.createLinearGradient(0, 0, 0, H * .52); sky.addColorStop(0, '#101e1d'); sky.addColorStop(.52, '#29473b'); sky.addColorStop(1, '#54715a'); ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);
    // Stadium bowl and distant crowd.
    ctx.fillStyle = '#17251e'; ctx.beginPath(); ctx.moveTo(0, H * .16); ctx.lineTo(W * .5, H * .08); ctx.lineTo(W, H * .16); ctx.lineTo(W, H * .49); ctx.lineTo(0, H * .49); ctx.closePath(); ctx.fill();
    for (let row = 0; row < 13; row++) {
      const y = H * (.18 + row * .021), inset = Math.abs(row - 5) * W * .012;
      ctx.strokeStyle = row % 3 === 0 ? 'rgba(213,234,203,.13)' : 'rgba(0,0,0,.2)'; ctx.lineWidth = Math.max(1, H * .002);
      ctx.beginPath(); ctx.moveTo(inset, y); ctx.lineTo(W - inset, y); ctx.stroke();
      for (let n = 0; n < 135; n++) {
        const x = rand(row * 911 + n * 37) * W;
        if (x < inset || x > W - inset) continue;
        const s = 1 + rand(row * 88 + n * 19) * (W / 1000);
        const palette = ['#d3d9bb', '#db5b41', '#c4ca42', '#78a5a0', '#e3b879', '#394b3e'];
        ctx.fillStyle = palette[Math.floor(rand(n * 131 + row * 71) * palette.length)];
        ctx.globalAlpha = .14 + rand(row * 39 + n * 23) * .32; ctx.fillRect(x, y + rand(n * 35) * H * .014, s, s * 1.25);
      }
    }
    ctx.globalAlpha = 1;
    // Floodlights with soft glow.
    [-.03, .14, .86, 1.03].forEach((x, i) => {
      const lx = W * x, ly = H * (.19 + (i % 2) * .02); const glow = ctx.createRadialGradient(lx, ly, 1, lx, ly, W * .1);
      glow.addColorStop(0, 'rgba(241,255,205,.27)'); glow.addColorStop(1, 'rgba(241,255,205,0)'); ctx.fillStyle = glow; ctx.fillRect(lx - W * .1, ly - W * .1, W * .2, W * .2);
      ctx.fillStyle = '#f1f8d7'; for (let j = 0; j < 5; j++) ctx.fillRect(lx + (j - 2) * 5, ly, 2, 4);
    });
    // Pitch perspective plane.
    const pitch = ctx.createLinearGradient(0, H * .37, 0, H); pitch.addColorStop(0, '#527d4a'); pitch.addColorStop(1, '#173923');
    ctx.fillStyle = pitch; ctx.beginPath(); ctx.moveTo(W * .24, H * .35); ctx.lineTo(W * .76, H * .35); ctx.lineTo(W * 1.22, H); ctx.lineTo(-W * .22, H); ctx.closePath(); ctx.fill();
    for (let i = 0; i < 10; i++) {
      const y1 = H * (.37 + i * .065), y2 = H * (.435 + i * .065), width1 = W * (.52 + i * .13), width2 = W * (.66 + i * .14);
      ctx.fillStyle = i % 2 ? 'rgba(182,220,122,.035)' : 'rgba(0,0,0,.06)';
      ctx.beginPath(); ctx.moveTo(W / 2 - width1 / 2, y1); ctx.lineTo(W / 2 + width1 / 2, y1); ctx.lineTo(W / 2 + width2 / 2, y2); ctx.lineTo(W / 2 - width2 / 2, y2); ctx.closePath(); ctx.fill();
    }
    ctx.strokeStyle = 'rgba(234,244,203,.31)'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(W * .24, H * .35); ctx.lineTo(-W * .22, H); ctx.moveTo(W * .76, H * .35); ctx.lineTo(W * 1.22, H); ctx.stroke();
    // Far penalty arc and markings.
    ctx.beginPath(); ctx.ellipse(W / 2, H * .44, W * .105, H * .035, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = 'rgba(240,242,217,.6)'; ctx.beginPath(); ctx.arc(W / 2, H * .44, 2.2, 0, Math.PI * 2); ctx.fill();
    // Goal net volume behind the keeper.
    const gl = W * .115, gr = W * .885, gy = H * .145, gb = H * .79;
    ctx.fillStyle = 'rgba(224,238,214,.035)'; ctx.beginPath(); ctx.moveTo(gl, gy); ctx.lineTo(gr, gy); ctx.lineTo(gr * 1.02, gb); ctx.lineTo(gl * .98, gb); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(231,241,222,.2)'; ctx.lineWidth = 1;
    for (let i = 0; i <= 16; i++) { const x = gl + (gr - gl) * i / 16; ctx.beginPath(); ctx.moveTo(x, gy); ctx.lineTo(W / 2 + (x - W / 2) * 1.04, gb); ctx.stroke(); }
    for (let i = 0; i <= 14; i++) { const y = gy + (gb - gy) * i / 14; ctx.beginPath(); ctx.moveTo(gl, y); ctx.lineTo(gr, y); ctx.stroke(); }
    // Goal posts, rounded and dimensional.
    ctx.lineCap = 'square'; ctx.lineWidth = Math.max(5, W * .006); ctx.strokeStyle = 'rgba(0,0,0,.35)'; ctx.beginPath(); ctx.moveTo(gl + 4, gb); ctx.lineTo(gl + 4, gy + 3); ctx.lineTo(gr + 4, gy + 3); ctx.lineTo(gr + 4, gb); ctx.stroke();
    ctx.lineWidth = Math.max(4, W * .005); ctx.strokeStyle = '#f3f5e8'; ctx.beginPath(); ctx.moveTo(gl, gb); ctx.lineTo(gl, gy); ctx.lineTo(gr, gy); ctx.lineTo(gr, gb); ctx.stroke();
    ctx.lineWidth = 1.3; ctx.strokeStyle = 'rgba(255,255,255,.82)'; ctx.beginPath(); ctx.moveTo(gl - 3, gb); ctx.lineTo(gl - 3, gy - 2); ctx.lineTo(gr + 3, gy - 2); ctx.lineTo(gr + 3, gb); ctx.stroke();
    // Keeper's box near the goal line.
    ctx.strokeStyle = 'rgba(237,246,211,.42)'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(W * .18, H * .76); ctx.lineTo(W * .18, H * .63); ctx.lineTo(W * .82, H * .63); ctx.lineTo(W * .82, H * .76); ctx.stroke();
  }

  function drawShooter() {
    const x = W * .5, y = H * .45, sc = Math.max(.28, W / 1500);
    ctx.save(); ctx.translate(x, y); ctx.scale(sc, sc);
    ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.beginPath(); ctx.ellipse(0, 22, 14, 4, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#101915'; ctx.lineWidth = 5; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(-4, 4); ctx.lineTo(-7, 18); ctx.moveTo(4, 4); ctx.lineTo(7, 18); ctx.stroke();
    ctx.fillStyle = '#c84e39'; ctx.beginPath(); ctx.moveTo(-8, -8); ctx.lineTo(8, -8); ctx.lineTo(7, 5); ctx.lineTo(-7, 5); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#d6a177'; ctx.beginPath(); ctx.arc(0, -13, 5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#181a16'; ctx.beginPath(); ctx.arc(0, -15, 5, Math.PI, 0); ctx.fill();
    ctx.restore();
  }
  function drawKeeper(now) {
    const dive = state.dive, elapsed = dive ? Math.min(1, (now - dive.started) / 420) : 1;
    const ease = 1 - Math.pow(1 - elapsed, 3);
    const dx = (dive ? dive.x : state.keeperX) * W * .245;
    let x = W / 2 + dx, y = H * .805;
    const diving = dive && dive.action !== 'rush';
    const tilt = diving ? (dive.action === 'left' ? -.75 : dive.action === 'right' ? .75 : 0) : 0;
    if (dive && dive.action === 'up') y -= H * .07 * ease;
    if (dive && dive.action === 'down') y += H * .025 * ease;
    const s = Math.min(W / 960, H / 650) * 1.12;
    ctx.save(); ctx.translate(x, y); ctx.rotate(tilt * ease); ctx.scale(s, s);
    // Moving shadow, boot stance.
    ctx.fillStyle = 'rgba(0,0,0,.4)'; ctx.beginPath(); ctx.ellipse(0, 18, 30, 8, 0, 0, Math.PI * 2); ctx.fill();
    const suit = '#c5e941', dark = '#223228';
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    if (diving) {
      ctx.strokeStyle = dark; ctx.lineWidth = 10; ctx.beginPath(); ctx.moveTo(-5, 3); ctx.lineTo(-18, 17); ctx.moveTo(5, 3); ctx.lineTo(20, 17); ctx.stroke();
      ctx.fillStyle = '#ebeee4'; ctx.fillRect(-25, 14, 14, 5); ctx.fillRect(14, 14, 14, 5);
      ctx.fillStyle = suit; ctx.beginPath(); ctx.ellipse(0, -4, 13, 21, .22, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = suit; ctx.lineWidth = 7; ctx.beginPath(); ctx.moveTo(-8, -13); ctx.lineTo(-26, -27); ctx.lineTo(-42, -30); ctx.moveTo(8, -13); ctx.lineTo(24, -23); ctx.lineTo(38, -25); ctx.stroke();
      drawGlove(-44, -30); drawGlove(40, -25);
    } else {
      ctx.strokeStyle = dark; ctx.lineWidth = 9; ctx.beginPath(); ctx.moveTo(-6, 4); ctx.lineTo(-10, 17); ctx.moveTo(6, 4); ctx.lineTo(11, 17); ctx.stroke();
      ctx.fillStyle = '#eff1e8'; ctx.fillRect(-18, 14, 13, 5); ctx.fillRect(6, 14, 13, 5);
      ctx.fillStyle = suit; ctx.beginPath(); ctx.moveTo(-12, -22); ctx.quadraticCurveTo(0, -28, 12, -22); ctx.lineTo(11, 5); ctx.quadraticCurveTo(0, 11, -11, 5); ctx.closePath(); ctx.fill();
      const armLift = dive && dive.action === 'up' ? -11 : 0;
      ctx.strokeStyle = suit; ctx.lineWidth = 7; ctx.beginPath(); ctx.moveTo(-9, -18); ctx.lineTo(-18, -4 + armLift); ctx.lineTo(-19, -20 + armLift); ctx.moveTo(9, -18); ctx.lineTo(18, -4 + armLift); ctx.lineTo(19, -20 + armLift); ctx.stroke();
      drawGlove(-19, -22 + armLift); drawGlove(19, -22 + armLift);
    }
    ctx.fillStyle = '#c99069'; ctx.beginPath(); ctx.arc(0, -31, 8, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#1c211b'; ctx.beginPath(); ctx.arc(0, -34, 8, Math.PI, 0); ctx.fill();
    ctx.restore();
    function drawGlove(gx, gy) { ctx.fillStyle = '#f1f2df'; ctx.beginPath(); ctx.arc(gx, gy, 6, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = '#26352b'; ctx.lineWidth = 1.2; ctx.stroke(); }
  }

  function drawBall(now) {
    if (state.phase !== 'flight' || !state.target || !state.ball) return;
    const p = Math.min(1, (now - state.shotStart) / state.shotDuration);
    const ease = p * p * (3 - 2 * p), tx = W * (.5 + state.target.lane * .31);
    const ty = state.target.height > 0 ? H * .34 : state.target.height < 0 ? H * .68 : H * .57;
    const sx = W * .5, sy = H * .45;
    const x = sx + (tx - sx) * ease, y = sy + (ty - sy) * ease;
    const r = Math.max(3, W * (.006 + .023 * ease));
    const shadowY = H * (.802 - .12 * ease);
    ctx.fillStyle = `rgba(0,0,0,${.35 - ease * .15})`; ctx.beginPath(); ctx.ellipse(x + r * .3, shadowY, r * (.9 + ease * .75), r * .28, 0, 0, Math.PI * 2); ctx.fill();
    ctx.save(); ctx.translate(x, y); ctx.rotate(now * .0035); ctx.shadowColor = 'rgba(0,0,0,.4)'; ctx.shadowBlur = r * .8; ctx.shadowOffsetY = r * .25;
    const ballGrad = ctx.createRadialGradient(-r * .35, -r * .45, r * .1, 0, 0, r); ballGrad.addColorStop(0, '#fff'); ballGrad.addColorStop(.72, '#e8eadc'); ballGrad.addColorStop(1, '#a5aa97');
    ctx.fillStyle = ballGrad; ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill(); ctx.shadowColor = 'transparent';
    ctx.fillStyle = '#27312a';
    for (let i = 0; i < 5; i++) { const a = i * Math.PI * 2 / 5 - .35; ctx.beginPath(); ctx.arc(Math.cos(a) * r * .48, Math.sin(a) * r * .48, r * .17, 0, Math.PI * 2); ctx.fill(); }
    ctx.restore();
    if (p >= 1) resolveShot();
  }
  function update(now) {
    if (state.rushCharge < 100) state.rushCharge = Math.min(100, state.rushCharge + (now - lastFrame) * (.06 + state.skills.composure * .01));
    $('rushMeter').style.width = `${Math.max(0, state.rushCharge)}%`;
    if (state.phase === 'flight' && state.target?.tag === 'ONE-ON-ONE' && !state.rushUsed && now - state.shotStart > 100) setCallout('ONE-ON-ONE · RUSH OUT NOW');
    if (state.phase === 'flight' && state.dive?.saved && !state.dive.resolved) {
      const p = (now - state.shotStart) / state.shotDuration;
      if (p > .53) { state.dive.resolved = true; state.ball = null; state.phase = 'result'; state.shot++; state.saves++; state.careerSaves++; state.outcomes[state.shot - 1] = true; setCallout('SAVED · WHAT A STOP'); tone(740, .14); updateDots(); if (state.shot >= 5) setTimeout(finishDrill, 1100); else scheduleShot(1250); }
    }
  }
  function frame(now) {
    if (!W || !H) return;
    const t = now / 1000;
    ctx.clearRect(0, 0, W, H);
    drawBackground(t);
    if (state.phase === 'flight') drawShooter();
    drawBall(now);
    drawKeeper(now);
    update(now);
    lastFrame = now;
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})();
