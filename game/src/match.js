// match.js — the match: states, clock, goals, restarts and the result.
// One clear job: own the match state machine (title, play, half-time, goal,
// full-time), run the clock, keep the score and the goalscorers, and restart
// play after a goal or a ball out of play. It never draws anything itself —
// render.js reads this state — and it never moves a player or the ball
// beyond placing them for a kickoff or a quick restart.

const Match = (function buildMatch() {
  const state = {
    phase: 'title', // title | play | half | goal | end | paused
    phaseBeforePause: 'play',
    matchLength: MATCH_SECONDS, // seconds in a full match (overridable for tests)
    clock: MATCH_SECONDS, // seconds left, counts down during play
    score: { blue: 0, red: 0 },
    scorers: [], // { team, name, minute }
    kickoffTeam: 'blue',
    phaseTimer: 0, // time left in a timed phase (goal banner, half-time)
    banner: '', // big centre text while a timed phase runs
    bannerSub: '',
    lastGoalTeam: null,
    restartNote: '', // small note shown briefly after a quick restart
    restartTimer: 0,
    demo: false, // staged-screenshot mode: cosmetic animation only, clock frozen
    crowdExcite: 0, // 0..1, drives the crowd's jumping and the noise level
    calmUntil: 0, // performance.now() until which opponents hold off pressing
    confetti: [], // {x,y,vx,vy,color,life}
    halfShown: false,
  };

  function reset() {
    state.phase = 'title';
    state.clock = state.matchLength;
    state.score.blue = 0;
    state.score.red = 0;
    state.scorers.length = 0;
    state.kickoffTeam = 'blue';
    state.phaseTimer = 0;
    state.banner = '';
    state.bannerSub = '';
    state.lastGoalTeam = null;
    state.restartNote = '';
    state.restartTimer = 0;
    state.demo = false;
    state.crowdExcite = 0;
    state.calmUntil = 0;
    state.confetti.length = 0;
    state.halfShown = false;
    Players.resetSquads('blue');
    Ball.resetAt(PITCH_CX, PITCH_CY);
  }

  function startMatch() {
    reset();
    state.phase = 'play';
    state.kickoffTeam = 'blue';
    Players.resetSquads('blue');
    Ball.resetAt(PITCH_CX, PITCH_CY);
    Ball.ball.owner = Players.squads.blue[4];
    Ball.ball.lastTouch = 'blue';
    state.calmUntil = performance.now() + 1500; // a beat to settle at kickoff
    AudioSys.ensure();
    AudioSys.whistle(1);
  }

  function kickoff(team) {
    state.kickoffTeam = team;
    Players.resetSquads(team);
    Ball.resetAt(PITCH_CX, PITCH_CY);
    Ball.ball.owner = Players.squads[team][4];
    Ball.ball.lastTouch = team;
    Players.rearmAutoSwitch();
    state.calmUntil = performance.now() + 1500; // a beat to settle at kickoff
    state.phase = 'play';
  }

  function recordGoal(team) {
    state.score[team] += 1;
    state.lastGoalTeam = team;
    const scorer = Ball.ball.lastTouch === team
      ? nearestScorerCandidate(team)
      : Players.squads[team][4];
    const elapsed = state.matchLength - state.clock;
    state.scorers.push({ team, name: scorer.name, minute: formatMinute(elapsed) });
    state.crowdExcite = 1;
    spawnConfetti(team);
    AudioSys.goalCheer();
    state.phase = 'goal';
    state.phaseTimer = 2.8;
    state.banner = 'GOAL!';
    state.bannerSub = TEAMS[team].name + ' — ' + scorer.name + ' ' + formatMinute(elapsed);
  }

  function nearestScorerCandidate(team) {
    // The scorer is the team's outfield player nearest the goal just scored in.
    const gx = Ball.attackGoalX(team);
    let best = Players.squads[team][4];
    let bestD = Infinity;
    for (const p of Players.outfield(team)) {
      const d = dist(p.x, p.y, gx, PITCH_CY);
      if (d < bestD) {
        bestD = d;
        best = p;
      }
    }
    return best;
  }

  function spawnConfetti(team) {
    const gx = Ball.attackGoalX(team);
    const gy = PITCH_CY;
    const colors = ['#facc15', '#ffffff', TEAMS[team].kit, '#f472b6', '#4ade80'];
    for (let i = 0; i < 160; i++) {
      state.confetti.push({
        x: gx + (Math.random() - 0.5) * 120,
        y: gy + (Math.random() - 0.5) * 120,
        vx: (Math.random() - 0.5) * 260,
        vy: -60 - Math.random() * 240,
        color: colors[i % colors.length],
        life: 1.6 + Math.random() * 1.2,
        size: 3 + Math.random() * 4,
      });
    }
  }

  // Quick restart after the ball leaves play: the team that did not touch it
  // last gets it, near where it went out, and play flows on.
  function quickRestart(out) {
    const b = Ball.ball;
    const giveTo = b.lastTouch === 'blue' ? 'red' : 'blue';
    let x;
    let y;
    if (out.side === 'top') {
      x = clamp(b.x, PITCH.x0 + 60, PITCH.x1 - 60);
      y = PITCH.y0 + 26;
    } else if (out.side === 'bottom') {
      x = clamp(b.x, PITCH.x0 + 60, PITCH.x1 - 60);
      y = PITCH.y1 - 26;
    } else if (out.side === 'left') {
      x = PITCH.x0 + 40;
      y = clamp(b.y, PITCH.y0 + 60, PITCH.y1 - 60);
    } else {
      x = PITCH.x1 - 40;
      y = clamp(b.y, PITCH.y0 + 60, PITCH.y1 - 60);
    }
    Ball.resetAt(x, y);
    // Nearest outfielder of the receiving team takes the restart.
    let best = null;
    let bestD = Infinity;
    for (const p of Players.outfield(giveTo)) {
      const d = dist(p.x, p.y, x, y);
      if (d < bestD) {
        bestD = d;
        best = p;
      }
    }
    if (best) {
      best.x = clamp(x + (giveTo === 'blue' ? -24 : 24), PITCH.x0 + 10, PITCH.x1 - 10);
      best.y = clamp(y, PITCH.y0 + 10, PITCH.y1 - 10);
      Ball.ball.owner = best;
    }
    Ball.ball.lastTouch = giveTo;
    state.calmUntil = performance.now() + 900; // a beat to settle at a restart
    state.restartNote = out.side === 'top' || out.side === 'bottom'
      ? 'Throw-in — ' + TEAMS[giveTo].name
      : 'Goal kick — ' + TEAMS[giveTo].name;
    state.restartTimer = 1.6;
    AudioSys.whistle(1, true);
  }

  function endMatch() {
    state.phase = 'end';
    state.clock = 0;
    state.banner = '';
    state.bannerSub = '';
    state.crowdExcite = state.score.blue === state.score.red ? 0.3 : 0.8;
    AudioSys.whistle(3);
  }

  function resultText() {
    if (state.score.blue > state.score.red) return 'ROOFTOP BLUES WIN THE CUP!';
    if (state.score.red > state.score.blue) return 'RED RAVENS TAKE IT';
    return "IT'S A DRAW — HONOURS EVEN";
  }

  function halfLabel() {
    return state.clock > state.matchLength / 2 ? '1ST HALF' : '2ND HALF';
  }

  // One frame of match logic. Returns nothing; render.js reads state.
  function update(dt) {
    state.crowdExcite = Math.max(0, state.crowdExcite - dt * 0.12);
    state.restartTimer = Math.max(0, state.restartTimer - dt);
    for (let i = state.confetti.length - 1; i >= 0; i--) {
      const c = state.confetti[i];
      c.x += c.vx * dt;
      c.y += c.vy * dt;
      c.vy += 320 * dt;
      c.vx *= 1 - 0.6 * dt;
      c.life -= dt;
      if (c.life <= 0) state.confetti.splice(i, 1);
    }

    if (state.demo) {
      // Staged shot: the scene is posed, nothing advances — except the
      // celebration, which keeps raining confetti so the moment stays alive.
      if ((state.phase === 'goal' || state.phase === 'end') && state.confetti.length < 60) {
        spawnConfetti(state.lastGoalTeam || 'blue');
      }
      return;
    }

    if (state.phase === 'goal') {
      state.phaseTimer -= dt;
      if (state.phaseTimer <= 0) {
        state.banner = '';
        kickoff(state.lastGoalTeam === 'blue' ? 'red' : 'blue');
      }
      return;
    }
    if (state.phase === 'half') {
      state.phaseTimer -= dt;
      if (state.phaseTimer <= 0) {
        state.banner = '';
        kickoff('red');
      }
      return;
    }
    if (state.phase !== 'play') return;

    state.clock -= dt;
    if (!state.halfShown && state.clock <= state.matchLength / 2) {
      state.halfShown = true;
      state.phase = 'half';
      state.phaseTimer = 3.0;
      state.banner = 'HALF-TIME';
      state.bannerSub = 'Blues ' + state.score.blue + ' — ' + state.score.red + ' Ravens';
      AudioSys.whistle(2);
      return;
    }
    if (state.clock <= 0) {
      endMatch();
      return;
    }

    const outcome = Ball.update(dt);
    if (outcome) {
      if (outcome.type === 'goal') {
        recordGoal(outcome.team);
      } else if (outcome.type === 'over') {
        state.restartNote = 'Over the bar! Goal kick — ' +
          TEAMS[outcome.team === 'blue' ? 'red' : 'blue'].name;
        state.restartTimer = 1.6;
        quickRestart({ side: outcome.team === 'blue' ? 'right' : 'left' });
      } else {
        quickRestart(outcome);
      }
    }
    Players.update(dt);
  }

  // --- staged screenshots ----------------------------------------------------
  // ?shot=kickoff|play|goal|end poses one exact scene for the screenshot.
  // These hooks only set the initial scene; they never touch real play.

  function poseShot(shot) {
    reset();
    state.demo = true;
    state.phase = 'play';
    if (shot === 'kickoff') {
      Players.resetSquads('blue');
      // The ball sits a step ahead of the taker, so it reads at a glance.
      Ball.resetAt(PITCH_CX + 20, PITCH_CY);
      Ball.ball.owner = Players.squads.blue[4];
      state.clock = MATCH_SECONDS;
    } else if (shot === 'play') {
      state.score.blue = 1;
      state.score.red = 0;
      state.clock = 107; // 1:47 left, second half of the first half
      state.scorers.push({ team: 'blue', name: 'J. Park', minute: "12'" });
      Players.resetSquads('blue');
      // Open play: blue stringing a pass across the middle, red pressing.
      const blue = Players.squads.blue;
      const red = Players.squads.red;
      blue[4].x = 700; blue[4].y = 300; // J. Park, about to receive
      blue[3].x = 560; blue[3].y = 400; // M. Tan, passing
      blue[1].x = 420; blue[1].y = 220;
      blue[2].x = 430; blue[2].y = 500;
      blue[0].x = 130; blue[0].y = 360;
      red[4].x = 660; red[4].y = 340;
      red[3].x = 600; red[3].y = 430;
      red[1].x = 880; red[1].y = 260;
      red[2].x = 900; red[2].y = 480;
      red[0].x = 1140; red[0].y = 350;
      Ball.resetAt(630, 350);
      Ball.ball.vx = 320; Ball.ball.vy = -60; // mid-pass, with a trail
      Ball.ball.trail.length = 0;
      for (let i = 0; i < 10; i++) {
        Ball.ball.trail.push({ x: 630 - i * 9, y: 350 + i * 1.7, z: 0 });
      }
      Ball.ball.lastTouch = 'blue';
      Players.controlled = blue[4];
    } else if (shot === 'goal') {
      state.score.blue = 2;
      state.score.red = 1;
      state.clock = 42; // 0:42 left
      state.scorers.push({ team: 'blue', name: 'J. Park', minute: "12'" });
      state.scorers.push({ team: 'red', name: 'D. Okafor', minute: "31'" });
      state.scorers.push({ team: 'blue', name: 'M. Tan', minute: "78'" });
      Players.resetSquads('blue');
      const blue = Players.squads.blue;
      const red = Players.squads.red;
      // Blues celebrate by the right goal; the keeper is beaten on the floor.
      blue[4].x = 1080; blue[4].y = 330;
      blue[3].x = 1020; blue[3].y = 300;
      blue[1].x = 980; blue[1].y = 420;
      blue[2].x = 900; blue[2].y = 260;
      blue[0].x = 130; blue[0].y = 360;
      red[0].x = 1150; red[0].y = 400;
      red[1].x = 1000; red[1].y = 480;
      red[2].x = 950; red[2].y = 200;
      red[3].x = 830; red[3].y = 470; // clear of the GOAL! sub-line
      red[4].x = 860; red[4].y = 300;
      Ball.resetAt(1190, 345);
      Ball.ball.lastTouch = 'blue';
      state.phase = 'goal';
      state.lastGoalTeam = 'blue';
      state.banner = 'GOAL!';
      state.bannerSub = 'Rooftop Blues — M. Tan 78\'';
      state.crowdExcite = 1;
      spawnConfetti('blue');
      Players.controlled = blue[4];
    } else if (shot === 'end') {
      state.score.blue = 3;
      state.score.red = 2;
      state.clock = 0;
      state.scorers.push({ team: 'blue', name: 'J. Park', minute: "12'" });
      state.scorers.push({ team: 'red', name: 'D. Okafor', minute: "31'" });
      state.scorers.push({ team: 'blue', name: 'M. Tan', minute: "58'" });
      state.scorers.push({ team: 'red', name: 'L. Fontaine', minute: "71'" });
      state.scorers.push({ team: 'blue', name: 'J. Park', minute: "86'" });
      Players.resetSquads('blue');
      const blue = Players.squads.blue;
      const red = Players.squads.red;
      blue[4].x = 640; blue[4].y = 330;
      blue[3].x = 580; blue[3].y = 400;
      blue[1].x = 480; blue[1].y = 260;
      blue[2].x = 480; blue[2].y = 480;
      blue[0].x = 130; blue[0].y = 360;
      red[4].x = 720; red[4].y = 300;
      red[3].x = 780; red[3].y = 420;
      red[1].x = 900; red[1].y = 260;
      red[2].x = 900; red[2].y = 480;
      red[0].x = 1140; red[0].y = 360;
      Ball.resetAt(PITCH_CX, PITCH_CY);
      state.phase = 'end';
      state.lastGoalTeam = 'blue';
      state.crowdExcite = 0.8;
      spawnConfetti('blue');
      Players.controlled = blue[4];
    }
  }

  return {
    state, reset, startMatch, kickoff, recordGoal, quickRestart,
    endMatch, resultText, halfLabel, update, poseShot,
  };
})();
