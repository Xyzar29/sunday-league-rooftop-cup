// main.js — the entry point of Sunday League: Rooftop Cup.
// One clear job: boot the game, run the frame loop, and turn the user's
// input into soccer — click or Space to pass, hold to charge a shot, P to
// pause, R to play again. It wires the other files together and owns nothing
// else: the pitch lives in config.js, the players in players.js, the ball in
// ball.js, the match in match.js, the picture in render.js, the sound in
// audio.js.

(function bootSundayLeague() {
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  const params = new URLSearchParams(window.location.search);
  const shot = params.get('shot');
  const matchSeconds = parseInt(params.get('matchSeconds') || '', 10);

  Input.attach(canvas);
  Render.init(ctx);
  Render.buildCrowd();
  Match.reset();

  if (shot) {
    // Staged screenshot: pose one exact scene and hold it still.
    Match.poseShot(shot);
  } else if (Number.isFinite(matchSeconds) && matchSeconds > 0) {
    // Short match, for testing that a match can end (see ?matchSeconds=20).
    // The length survives startMatch's reset, so the test really is short.
    Match.state.matchLength = matchSeconds;
    Match.state.clock = matchSeconds;
    Match.state.phase = 'title';
  }

  let last = performance.now();
  let ignorePassUntil = 0; // a click that starts the match must not also pass

  // --- passing and shooting -------------------------------------------------
  // Click with the ball: a quick tap passes toward the mouse; hold to charge
  // and the release fires a shot that rises. Near the goal a tap shoots
  // straight away. Space is a quick pass toward the mouse. Without the ball
  // a click does nothing — the controlled player just keeps running at it.

  function bestPassTarget(controlled) {
    const mx = Input.mouse.x;
    const my = Input.mouse.y;
    const aim = angleTo(controlled.x, controlled.y, mx, my);
    let best = null;
    let bestScore = -Infinity;
    for (const mate of Players.outfield('blue')) {
      if (mate === controlled) continue;
      const d = dist(controlled.x, controlled.y, mate.x, mate.y);
      if (d < 30) continue;
      const a = angleTo(controlled.x, controlled.y, mate.x, mate.y);
      let diff = Math.abs(a - aim);
      if (diff > Math.PI) diff = Math.PI * 2 - diff;
      // Prefer a teammate in the mouse's direction, not too far away.
      const score = -diff * 3 - d * 0.002;
      if (score > bestScore) {
        bestScore = score;
        best = mate;
      }
    }
    return best;
  }

  function passOrShoot() {
    const controlled = Players.controlled;
    const b = Ball.ball;
    if (!controlled || b.owner !== controlled) return;
    const power = Input.updateCharge(performance.now());
    const gx = Ball.attackGoalX('blue');
    const goalD = dist(controlled.x, controlled.y, gx, PITCH_CY);
    const aimingAtGoal = Math.abs(angleTo(controlled.x, controlled.y, Input.mouse.x, Input.mouse.y) -
      angleTo(controlled.x, controlled.y, gx, PITCH_CY)) < 0.5;
    const wantShot = power > 0.35 || (goalD < 260 && aimingAtGoal);
    if (wantShot) {
      // Shoot at the far corner from the mouse's side, with a rising ball.
      const gy = PITCH_CY + (Input.mouse.y > PITCH_CY ? -1 : 1) * (GOAL_HALF - 24);
      const p = Math.max(0.45, power);
      Ball.kick(gx, gy, p, 0.3 + p * 0.5, controlled);
      b.lastTouch = 'blue';
      AudioSys.kick(p);
    } else {
      const mate = bestPassTarget(controlled);
      if (mate) {
        const leadX = mate.x + (mate.x - controlled.x) * 0.12;
        const leadY = mate.y + (mate.y - controlled.y) * 0.12;
        const d = dist(controlled.x, controlled.y, leadX, leadY);
        Ball.kick(leadX, leadY, clamp(d / 700, 0.15, 0.6), 0.08, controlled);
        b.lastTouch = 'blue';
        AudioSys.kick(0.35);
      }
    }
  }

  function handleClicks() {
    const s = Match.state;
    if (Input.mouse.clicked) {
      AudioSys.ensure();
      if (s.phase === 'title') {
        Match.startMatch();
        ignorePassUntil = performance.now() + 400;
      } else if (s.phase === 'end') {
        // The Play Again button, or anywhere else on the result screen.
        Match.startMatch();
        ignorePassUntil = performance.now() + 400;
      } else if (s.phase === 'play') {
        // A click is a pass or a shot; the charge builds while it is held,
        // and the shot is fired when the button is released.
      }
    }
    if (Input.mouse.released && s.phase === 'play') {
      if (performance.now() >= ignorePassUntil && Ball.ball.owner === Players.controlled) {
        passOrShoot();
      }
    }
    if (Input.wasPressed('Enter') && s.phase === 'title') Match.startMatch();
    if (Input.wasPressed('KeyR') && (s.phase === 'end' || s.phase === 'play')) Match.startMatch();
    if (Input.wasPressed('Space') && s.phase === 'play') {
      // Space is a quick pass toward the mouse; hold it to charge a shot.
      if (Ball.ball.owner === Players.controlled) passOrShoot();
    }
    if (Input.wasPressed('Tab') || Input.wasPressed('KeyQ')) {
      if (s.phase === 'play') Players.cycleControlled();
    }
    if (Input.wasPressed('KeyP') || Input.wasPressed('Escape')) {
      if (s.phase === 'play') {
        s.phaseBeforePause = 'play';
        s.phase = 'paused';
      } else if (s.phase === 'paused') {
        s.phase = s.phaseBeforePause;
      }
    }
  }

  // --- the frame loop ---------------------------------------------------------

  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    Input.updateCharge(now);
    handleClicks();
    if (Match.state.phase !== 'paused') {
      Match.update(dt);
    }
    AudioSys.updateCrowdBed();
    Render.draw(dt);
    Input.consume();
    requestAnimationFrame(frame);
  }

  // A tiny debug handle for automated play-testing: it can put the ball on
  // the goal line and read the match state back. It changes nothing a human
  // player sees, and the real game never calls it.
  window.__sundayLeagueDebug = {
    state: Match.state,
    ball: Ball.ball,
    players: Players,
    scoreGoal: function scoreGoal(team) {
      Ball.resetAt(Ball.attackGoalX(team) - (team === 'blue' ? 8 : -8), PITCH_CY);
      Ball.ball.vx = team === 'blue' ? 400 : -400;
      Ball.ball.lastTouch = team;
    },
    setClock: function setClock(seconds) {
      Match.state.clock = seconds;
    },
  };

  requestAnimationFrame(frame);
})();
