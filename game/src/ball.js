// ball.js — the ball: physics, trail, posts, goals and restarts.
// One clear job: own the ball's position, velocity and height, move it every
// frame, bounce it off the posts, and say when it has crossed the line for a
// goal, a miss over the bar, or a ball out of play. It never decides the
// score or the match state — match.js does that from what this file reports.

const Ball = (function buildBall() {
  // The ball. z is height above the pitch (a shot rises); vz its vertical speed.
  const ball = {
    x: PITCH_CX, y: PITCH_CY, z: 0,
    vx: 0, vy: 0, vz: 0,
    owner: null, // the player dribbling it, or null when it is loose
    lastTouch: null, // 'blue' | 'red' | null, for restart possession
    kickBy: null, // the player who last kicked it (may not re-collect at once)
    kickAt: -10, // seconds (performance.now) of the last kick
    trail: [], // recent positions, drawn as a fading motion trail
    spin: 0,
  };

  function resetAt(x, y) {
    ball.x = x;
    ball.y = y;
    ball.z = 0;
    ball.vx = 0;
    ball.vy = 0;
    ball.vz = 0;
    ball.owner = null;
    ball.kickBy = null;
    ball.kickAt = -10;
    ball.trail.length = 0;
  }

  function kick(tx, ty, power, lift, kicker) {
    // power 0..1 maps to a pass/shoot speed; lift 0..1 adds height (a shot rises).
    const speed = 260 + power * 620;
    const a = angleTo(ball.x, ball.y, tx, ty);
    ball.vx = Math.cos(a) * speed;
    ball.vy = Math.sin(a) * speed;
    ball.vz = lift * (140 + power * 260);
    ball.owner = null;
    ball.kickBy = kicker || null;
    ball.kickAt = performance.now() / 1000;
    ball.spin = (Math.random() - 0.5) * 8;
  }

  function speed() {
    return Math.sqrt(ball.vx * ball.vx + ball.vy * ball.vy);
  }

  // Move the ball one frame. Returns one of:
  //   null            — still in play
  //   {type:'goal', team} — crossed a goal line inside the mouth, under the bar
  //   {type:'over'}   — crossed a goal line inside the mouth but over the bar
  //   {type:'out'}    — crossed a touchline or a goal line outside the mouth
  function update(dt) {
    if (ball.owner) {
      // Dribbled: ride just ahead of the carrier, in the direction they face.
      const o = ball.owner;
      ball.x = o.x + Math.cos(o.facing) * 20;
      ball.y = o.y + Math.sin(o.facing) * 20;
      ball.z = 0;
      ball.vx = 0;
      ball.vy = 0;
      ball.vz = 0;
    } else {
      ball.x += ball.vx * dt;
      ball.y += ball.vy * dt;
      ball.z += ball.vz * dt;
      if (ball.z > 0) ball.vz -= 520 * dt; // gravity pulls a rising shot down
      if (ball.z <= 0) {
        ball.z = 0;
        if (ball.vz < 0) ball.vz = 0;
      }
      const decay = Math.max(0, 1 - BALL_FRICTION * dt);
      ball.vx *= decay;
      ball.vy *= decay;
      if (speed() < BALL_STOP && ball.z === 0) {
        ball.vx = 0;
        ball.vy = 0;
      }
      ball.spin += speed() * dt * 0.02;
    }

    // Motion trail: keep the last few positions, newest first.
    ball.trail.unshift({ x: ball.x, y: ball.y, z: ball.z });
    if (ball.trail.length > 10) ball.trail.pop();

    // Posts: the two uprights of each goal bounce the ball back.
    const posts = [
      { x: PITCH.x0, y: PITCH_CY - GOAL_HALF },
      { x: PITCH.x0, y: PITCH_CY + GOAL_HALF },
      { x: PITCH.x1, y: PITCH_CY - GOAL_HALF },
      { x: PITCH.x1, y: PITCH_CY + GOAL_HALF },
    ];
    for (const p of posts) {
      const d = dist(ball.x, ball.y, p.x, p.y);
      if (d < BALL_RADIUS + 5 && d > 0.01) {
        const nx = (ball.x - p.x) / d;
        const ny = (ball.y - p.y) / d;
        const dot = ball.vx * nx + ball.vy * ny;
        if (dot < 0) {
          ball.vx -= 2 * dot * nx;
          ball.vy -= 2 * dot * ny;
          ball.vx *= 0.75;
          ball.vy *= 0.75;
        }
        ball.x = p.x + nx * (BALL_RADIUS + 5);
        ball.y = p.y + ny * (BALL_RADIUS + 5);
      }
    }

    // Goal lines and touchlines.
    const inMouth = ball.y > PITCH_CY - GOAL_HALF && ball.y < PITCH_CY + GOAL_HALF;
    if (ball.x < PITCH.x0 - GOAL_DEPTH) {
      if (inMouth && ball.z < CROSSBAR_Z) return { type: 'goal', team: 'red' };
      if (inMouth) return { type: 'over', team: 'red' };
      return { type: 'out', side: 'left' };
    }
    if (ball.x > PITCH.x1 + GOAL_DEPTH) {
      if (inMouth && ball.z < CROSSBAR_Z) return { type: 'goal', team: 'blue' };
      if (inMouth) return { type: 'over', team: 'blue' };
      return { type: 'out', side: 'right' };
    }
    if (ball.y < PITCH.y0 - 4 || ball.y > PITCH.y1 + 4) {
      return { type: 'out', side: ball.y < PITCH_CY ? 'top' : 'bottom' };
    }
    return null;
  }

  // The goal a team attacks: blue attacks right, red attacks left.
  function attackGoalX(team) {
    return TEAMS[team].attacksRight ? PITCH.x1 : PITCH.x0;
  }

  function defendGoalX(team) {
    return TEAMS[team].attacksRight ? PITCH.x0 : PITCH.x1;
  }

  return { ball, resetAt, kick, speed, update, attackGoalX, defendGoalX };
})();
