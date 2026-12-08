// render.js — everything the eye sees in Sunday League: Rooftop Cup.
// One clear job: draw the pitch, the crowd, the players, the ball, the
// scoreboard and every screen (title, half-time, goal, full-time) onto the
// canvas. It reads Match.state, Players and Ball, and changes nothing.

const Render = (function buildRender() {
  let ctx = null;
  let time = 0;
  const crowd = [];
  let playAgainRect = null; // set while the result screen is drawn

  // main.js hands the canvas context over once, at boot.
  function init(c) {
    ctx = c;
  }

  // Crowd dots around the pitch, placed once from a fixed seed so the stands
  // look the same in every run and every screenshot.
  function buildCrowd() {
    const rand = mulberry32(20261207);
    crowd.length = 0;
    const palette = ['#f8fafc', '#fbbf24', '#f87171', '#60a5fa', '#a7f3d0', '#f9a8d4', '#fef08a'];
    function addDot(x, y) {
      crowd.push({
        x, y,
        r: 3.5 + rand() * 3,
        color: palette[Math.floor(rand() * palette.length)],
        phase: rand() * Math.PI * 2,
        speed: 6 + rand() * 6,
      });
    }
    for (let x = 40; x <= 1240; x += 17) {
      addDot(x + rand() * 8, 34 + rand() * 26); // top stand
      addDot(x + rand() * 8, 668 + rand() * 26); // bottom stand
    }
    for (let y = 130; y <= 600; y += 19) {
      addDot(28 + rand() * 22, y); // left stand
      addDot(1232 + rand() * 22, y); // right stand
    }
  }

  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function drawPitch() {
    // Surround: dark stands floor.
    ctx.fillStyle = '#17251c';
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
    // Mowing stripes.
    const stripeW = PITCH_W / 12;
    for (let i = 0; i < 12; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#2f9e44' : '#2b8f3e';
      ctx.fillRect(PITCH.x0 + i * stripeW, PITCH.y0, stripeW + 1, PITCH_H);
    }
    // Rooftop flavour: a thin lit roof edge beyond the touchlines.
    ctx.fillStyle = 'rgba(250, 204, 21, 0.16)';
    ctx.fillRect(0, 22, CANVAS_W, 3);
    ctx.fillRect(0, 695, CANVAS_W, 3);
    // Lines.
    ctx.strokeStyle = 'rgba(255,255,255,0.92)';
    ctx.lineWidth = 3;
    ctx.strokeRect(PITCH.x0, PITCH.y0, PITCH_W, PITCH_H);
    ctx.beginPath();
    ctx.moveTo(PITCH_CX, PITCH.y0);
    ctx.lineTo(PITCH_CX, PITCH.y1);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(PITCH_CX, PITCH_CY, 78, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(PITCH_CX, PITCH_CY, 4, 0, Math.PI * 2);
    ctx.fill();
    // Penalty boxes, six-yard boxes, spots and corner arcs, both ends.
    for (const side of [0, 1]) {
      const xEdge = side === 0 ? PITCH.x0 : PITCH.x1;
      const dir = side === 0 ? 1 : -1;
      ctx.strokeRect(
        Math.min(xEdge, xEdge + dir * 150), PITCH_CY - 150, 150, 300,
      );
      ctx.strokeRect(
        Math.min(xEdge, xEdge + dir * 56), PITCH_CY - 78, 56, 156,
      );
      ctx.beginPath();
      ctx.arc(xEdge + dir * 108, PITCH_CY, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(xEdge + dir * 150, PITCH_CY, 46, -Math.PI / 2.4, Math.PI / 2.4);
      ctx.stroke();
    }
    const corners = [
      { cx: PITCH.x0, cy: PITCH.y0, a0: 0, a1: Math.PI / 2 },
      { cx: PITCH.x1, cy: PITCH.y0, a0: Math.PI / 2, a1: Math.PI },
      { cx: PITCH.x0, cy: PITCH.y1, a0: Math.PI * 1.5, a1: Math.PI * 2 },
      { cx: PITCH.x1, cy: PITCH.y1, a0: Math.PI, a1: Math.PI * 1.5 },
    ];
    for (const c of corners) {
      ctx.beginPath();
      ctx.arc(c.cx, c.cy, 14, c.a0, c.a1);
      ctx.stroke();
    }
  }

  function drawGoals() {
    for (const side of [0, 1]) {
      const xEdge = side === 0 ? PITCH.x0 : PITCH.x1;
      const dir = side === 0 ? -1 : 1;
      const top = PITCH_CY - GOAL_HALF;
      const bottom = PITCH_CY + GOAL_HALF;
      // Net, drawn as a light grid so the goal reads at a glance.
      ctx.fillStyle = 'rgba(255,255,255,0.16)';
      ctx.fillRect(
        Math.min(xEdge, xEdge + dir * GOAL_DEPTH), top, GOAL_DEPTH, GOAL_HALF * 2,
      );
      ctx.strokeStyle = 'rgba(255,255,255,0.45)';
      ctx.lineWidth = 1;
      for (let gx = 0; gx <= GOAL_DEPTH; gx += 8) {
        ctx.beginPath();
        ctx.moveTo(xEdge + dir * gx, top);
        ctx.lineTo(xEdge + dir * gx, bottom);
        ctx.stroke();
      }
      for (let gy = top; gy <= bottom; gy += 12) {
        ctx.beginPath();
        ctx.moveTo(xEdge, gy);
        ctx.lineTo(xEdge + dir * GOAL_DEPTH, gy);
        ctx.stroke();
      }
      // Posts and crossbar.
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(xEdge, top);
      ctx.lineTo(xEdge + dir * GOAL_DEPTH, top);
      ctx.lineTo(xEdge + dir * GOAL_DEPTH, bottom);
      ctx.lineTo(xEdge, bottom);
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(xEdge, top, 5, 0, Math.PI * 2);
      ctx.arc(xEdge, bottom, 5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawCrowd() {
    const excite = Match.state.crowdExcite;
    for (const d of crowd) {
      const jump = excite > 0.02
        ? Math.abs(Math.sin(time * d.speed + d.phase)) * excite * 7
        : Math.sin(time * 1.2 + d.phase) * 0.8;
      ctx.fillStyle = d.color;
      ctx.beginPath();
      ctx.arc(d.x, d.y - jump, d.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawBall() {
    const b = Ball.ball;
    // Motion trail: fading white ghosts behind a moving ball.
    for (let i = 0; i < b.trail.length; i++) {
      const t = b.trail[i];
      const a = 0.22 * (1 - i / b.trail.length);
      if (a <= 0.01) continue;
      ctx.fillStyle = 'rgba(255,255,255,' + a.toFixed(2) + ')';
      ctx.beginPath();
      ctx.arc(t.x, t.y - t.z * 0.6, BALL_RADIUS * (1 - i * 0.05), 0, Math.PI * 2);
      ctx.fill();
    }
    // Shadow stays on the grass and shrinks as the ball rises.
    const hScale = clamp(1 - b.z / 160, 0.45, 1);
    ctx.fillStyle = 'rgba(0,0,0,0.30)';
    ctx.beginPath();
    ctx.ellipse(b.x, b.y + 4, BALL_RADIUS * 1.15 * hScale, BALL_RADIUS * 0.45 * hScale, 0, 0, Math.PI * 2);
    ctx.fill();
    // The ball itself, lifted by its height so a shot visibly rises.
    const by = b.y - b.z * 0.6;
    const br = BALL_RADIUS * (1 + b.z / 260);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(b.x, by, br, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#1f2937';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    // Pentagon patch and seams, rotating with the ball's spin.
    ctx.fillStyle = '#1f2937';
    ctx.beginPath();
    ctx.arc(b.x + Math.cos(b.spin) * 3, by + Math.sin(b.spin) * 3, 2.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(b.x - Math.cos(b.spin + 1.2) * 5, by - Math.sin(b.spin + 1.2) * 5, 1.8, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawPlayer(p) {
    const team = TEAMS[p.team];
    const isControlled = p === Players.controlled && Match.state.phase !== 'title';
    const isCarrier = Ball.ball.owner === p;
    // Controlled ring and arrow: the user always knows who they drive.
    if (isControlled) {
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(p.x, p.y, PLAYER_RADIUS + 6, 0, Math.PI * 2);
      ctx.stroke();
      const bob = Math.sin(time * 5) * 2;
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.moveTo(p.x, p.y - PLAYER_RADIUS - 16 + bob);
      ctx.lineTo(p.x - 7, p.y - PLAYER_RADIUS - 26 + bob);
      ctx.lineTo(p.x + 7, p.y - PLAYER_RADIUS - 26 + bob);
      ctx.closePath();
      ctx.fill();
    }
    if (isCarrier) {
      ctx.strokeStyle = 'rgba(255,255,255,0.85)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(p.x, p.y, PLAYER_RADIUS + 3, 0, Math.PI * 2);
      ctx.stroke();
    }
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.beginPath();
    ctx.ellipse(p.x, p.y + PLAYER_RADIUS - 2, PLAYER_RADIUS, PLAYER_RADIUS * 0.4, 0, 0, Math.PI * 2);
    ctx.fill();
    // Kit: circle, darker ring, white number.
    ctx.fillStyle = team.kit;
    ctx.beginPath();
    ctx.arc(p.x, p.y, PLAYER_RADIUS, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = team.kitDark;
    ctx.lineWidth = 2.5;
    ctx.stroke();
    // Goalkeeper wears a bright bib colour so they stand out.
    if (p.role === 'GK') {
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.arc(p.x, p.y, PLAYER_RADIUS - 5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = p.role === 'GK' ? '#1f2937' : '#ffffff';
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(p.num), p.x, p.y + 0.5);
    // Facing tick.
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(p.x + Math.cos(p.facing) * (PLAYER_RADIUS - 2), p.y + Math.sin(p.facing) * (PLAYER_RADIUS - 2));
    ctx.lineTo(p.x + Math.cos(p.facing) * (PLAYER_RADIUS + 4), p.y + Math.sin(p.facing) * (PLAYER_RADIUS + 4));
    ctx.stroke();
  }

  function drawScoreboard() {
    const s = Match.state;
    const w = 470;
    const h = 54;
    const x = (CANVAS_W - w) / 2;
    const y = 14;
    ctx.fillStyle = 'rgba(10, 18, 14, 0.88)';
    roundRect(x, y, w, h, 10);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    // Team chips.
    ctx.fillStyle = TEAMS.blue.kit;
    roundRect(x + 10, y + 12, 34, 30, 6);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('BLU', x + 27, y + 28);
    ctx.fillStyle = TEAMS.red.kit;
    roundRect(x + w - 44, y + 12, 34, 30, 6);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.fillText('RAV', x + w - 27, y + 28);
    // Names and score.
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 17px system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText('Blues', x + 150, y + 21);
    ctx.textAlign = 'left';
    ctx.fillText('Ravens', x + w - 150, y + 21);
    ctx.font = 'bold 26px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(s.score.blue + ' - ' + s.score.red, x + w / 2, y + 22);
    // Clock and half, under the score.
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.fillStyle = '#facc15';
    const label = s.phase === 'end' ? 'FULL-TIME' : formatClock(s.clock) + '  ·  ' + Match.halfLabel();
    ctx.fillText(label, x + w / 2, y + 44);
    // Half label sits left of the board on wide screens; keep it inside here.
    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.font = '11px system-ui, sans-serif';
    ctx.fillText('ROOFTOP CUP', x + 10, y + 48);
  }

  function drawHud() {
    const s = Match.state;
    const p = Players.controlled;
    // Stamina bar for the controlled player, bottom left.
    if (p && s.phase !== 'title' && s.phase !== 'end') {
      const x = 24;
      const y = CANVAS_H - 58;
      ctx.fillStyle = 'rgba(10, 18, 14, 0.8)';
      roundRect(x - 6, y - 6, 220, 44, 8);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 12px system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText('YOU — ' + p.name + '  #' + p.num, x, y + 7);
      ctx.fillStyle = 'rgba(255,255,255,0.25)';
      roundRect(x, y + 18, 180, 8, 4);
      ctx.fill();
      ctx.fillStyle = p.stamina > 30 ? '#4ade80' : '#f87171';
      roundRect(x, y + 18, 180 * (p.stamina / 100), 8, 4);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.8)';
      ctx.font = '11px system-ui, sans-serif';
      ctx.fillText('STAMINA', x + 186, y + 22);
    }
    // Shot power meter while charging.
    const power = Input.shotPower;
    if (power > 0 && s.phase === 'play') {
      const w = 200;
      const h = 12;
      const x = (CANVAS_W - w) / 2;
      const y = CANVAS_H - 96;
      ctx.fillStyle = 'rgba(10, 18, 14, 0.85)';
      roundRect(x - 8, y - 20, w + 16, 44, 8);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 12px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(power > 0.85 ? 'POWER SHOT!' : 'SHOT POWER', CANVAS_W / 2, y - 8);
      ctx.fillStyle = 'rgba(255,255,255,0.25)';
      roundRect(x, y + 2, w, h, 6);
      ctx.fill();
      ctx.fillStyle = power > 0.85 ? '#f87171' : power > 0.5 ? '#facc15' : '#4ade80';
      roundRect(x, y + 2, w * power, h, 6);
      ctx.fill();
    }
    // Help bar, bottom centre.
    if (s.phase === 'play' || s.phase === 'goal' || s.phase === 'half') {
      ctx.fillStyle = 'rgba(10, 18, 14, 0.72)';
      const help = 'WASD / Arrows — move    Click / Space — pass (hold to charge a shot)    Shift — sprint    Tab — switch player    P — pause';
      ctx.font = '12px system-ui, sans-serif';
      const tw = ctx.measureText(help).width;
      roundRect((CANVAS_W - tw) / 2 - 12, CANVAS_H - 26, tw + 24, 20, 10);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      ctx.textAlign = 'center';
      ctx.fillText(help, CANVAS_W / 2, CANVAS_H - 16);
    }
    // Restart note, briefly after a throw-in or goal kick.
    if (s.restartTimer > 0 && s.restartNote) {
      ctx.fillStyle = 'rgba(10, 18, 14, 0.8)';
      ctx.font = 'bold 14px system-ui, sans-serif';
      const tw = ctx.measureText(s.restartNote).width;
      roundRect((CANVAS_W - tw) / 2 - 12, 84, tw + 24, 28, 8);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'center';
      ctx.fillText(s.restartNote, CANVAS_W / 2, 98);
    }
  }

  function drawConfetti() {
    for (const c of Match.state.confetti) {
      ctx.fillStyle = c.color;
      ctx.globalAlpha = clamp(c.life, 0, 1);
      ctx.fillRect(c.x - c.size / 2, c.y - c.size / 2, c.size, c.size * 0.6);
    }
    ctx.globalAlpha = 1;
  }

  function drawBanner() {
    const s = Match.state;
    if (!s.banner) return;
    const pulse = 1 + Math.sin(time * 4) * 0.03;
    ctx.save();
    ctx.translate(CANVAS_W / 2, 300);
    ctx.scale(pulse, pulse);
    ctx.font = 'bold 84px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 12;
    ctx.strokeStyle = 'rgba(0,0,0,0.55)';
    ctx.strokeText(s.banner, 0, 0);
    ctx.fillStyle = s.banner === 'GOAL!' ? '#facc15' : '#ffffff';
    ctx.fillText(s.banner, 0, 0);
    if (s.bannerSub) {
      ctx.font = 'bold 24px system-ui, sans-serif';
      ctx.lineWidth = 6;
      ctx.strokeText(s.bannerSub, 0, 64);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(s.bannerSub, 0, 64);
    }
    ctx.restore();
  }

  function drawTitle() {
    // Dim the pitch behind the title, then the name and the rules.
    ctx.fillStyle = 'rgba(8, 20, 13, 0.72)';
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#facc15';
    ctx.font = 'bold 26px system-ui, sans-serif';
    ctx.fillText('SUNDAY LEAGUE', CANVAS_W / 2, 150);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 72px system-ui, sans-serif';
    ctx.fillText('ROOFTOP CUP', CANVAS_W / 2, 212);
    ctx.fillStyle = '#4ade80';
    ctx.font = 'bold 22px system-ui, sans-serif';
    ctx.fillText('5-a-side soccer on the roof — Blues vs Ravens, 3 minutes, winner takes the cup', CANVAS_W / 2, 262);
    // Controls card.
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    roundRect(CANVAS_W / 2 - 330, 300, 660, 190, 14);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 18px system-ui, sans-serif';
    ctx.fillText('HOW TO PLAY', CANVAS_W / 2, 330);
    ctx.font = '16px system-ui, sans-serif';
    const lines = [
      'Move — WASD or arrow keys (you control the ringed Blue, nearest the ball)',
      'Pass — click toward a teammate, or press Space',
      'Shoot — hold click / Space to charge, release to fire (it rises!)',
      'Sprint — hold Shift (drains stamina)    Switch player — Tab    Pause — P',
      'First to the most goals in 3 minutes wins. Half-time at 1:30.',
    ];
    lines.forEach((line, i) => {
      ctx.fillText(line, CANVAS_W / 2, 362 + i * 26);
    });
    // Start prompt, blinking.
    if (Math.floor(time * 2) % 2 === 0) {
      ctx.fillStyle = '#facc15';
      ctx.font = 'bold 24px system-ui, sans-serif';
      ctx.fillText('CLICK OR PRESS ENTER TO KICK OFF', CANVAS_W / 2, 540);
    }
    ctx.fillStyle = 'rgba(255,255,255,0.6)';
    ctx.font = '13px system-ui, sans-serif';
    ctx.fillText('An original game — no real teams, no real players. Sound on for the crowd.', CANVAS_W / 2, 580);
  }

  function drawResult() {
    const s = Match.state;
    ctx.fillStyle = 'rgba(8, 20, 13, 0.78)';
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#facc15';
    ctx.font = 'bold 24px system-ui, sans-serif';
    ctx.fillText('FULL-TIME', CANVAS_W / 2, 110);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 56px system-ui, sans-serif';
    ctx.fillText(Match.resultText(), CANVAS_W / 2, 168);
    ctx.font = 'bold 64px system-ui, sans-serif';
    ctx.fillText('Blues ' + s.score.blue + ' — ' + s.score.red + ' Ravens', CANVAS_W / 2, 248);
    // Goalscorers.
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 18px system-ui, sans-serif';
    ctx.fillText('GOALSCORERS', CANVAS_W / 2, 316);
    ctx.font = '17px system-ui, sans-serif';
    const lines = s.scorers.length > 0
      ? s.scorers.map((g) => g.name + '  ' + g.minute + '  (' + TEAMS[g.team].name + ')')
      : ['No goals — a goalless classic on the roof.'];
    lines.forEach((line, i) => {
      ctx.fillText(line, CANVAS_W / 2, 348 + i * 28);
    });
    // Play Again button.
    const by = 348 + lines.length * 28 + 30;
    ctx.fillStyle = '#facc15';
    roundRect(CANVAS_W / 2 - 130, by, 260, 56, 12);
    ctx.fill();
    ctx.fillStyle = '#1f2937';
    ctx.font = 'bold 22px system-ui, sans-serif';
    ctx.fillText('PLAY AGAIN', CANVAS_W / 2, by + 29);
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.font = '15px system-ui, sans-serif';
    ctx.fillText('or press R — same teams, fresh 3 minutes', CANVAS_W / 2, by + 84);
    // Keep the button hitbox discoverable for input handling.
    playAgainRect = { x: CANVAS_W / 2 - 130, y: by, w: 260, h: 56 };
  }

  function drawPaused() {
    ctx.fillStyle = 'rgba(8, 20, 13, 0.66)';
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 56px system-ui, sans-serif';
    ctx.fillText('PAUSED', CANVAS_W / 2, 320);
    ctx.font = '20px system-ui, sans-serif';
    ctx.fillText('Press P or Esc to carry on', CANVAS_W / 2, 380);
  }

  function draw(dt) {
    time += dt;
    drawPitch();
    drawGoals();
    drawCrowd();
    // Players behind the ball read better: draw reds, then blues, then ball.
    for (const p of Players.squads.red) drawPlayer(p);
    for (const p of Players.squads.blue) drawPlayer(p);
    drawBall();
    drawConfetti();
    drawScoreboard();
    drawHud();
    drawBanner();
    const phase = Match.state.phase;
    if (phase === 'title') drawTitle();
    else if (phase === 'end') drawResult();
    else if (phase === 'paused') drawPaused();
  }

  return {
    draw, buildCrowd, init,
    get time() { return time; },
    get playAgainRect() { return playAgainRect; },
  };
})();
