// players.js — the ten players: who they are, who the user controls, and the AI.
// One clear job: create both squads, move the controlled outfield player from
// the keyboard, and run the brains of everyone else — teammates making runs,
// opponents pressing, tackling, passing and shooting, and goalkeepers who
// position and dive. It never owns the clock, the score or the screen.

const Players = (function buildPlayers() {
  const squads = { blue: [], red: [] };
  let controlled = null; // the blue outfield player the user drives
  let switchCooldown = 0;
  let autoSwitchArmed = true;

  function makePlayer(teamKey, def, x, y) {
    return {
      team: teamKey,
      num: def.num,
      name: def.name,
      role: def.role,
      x, y,
      homeX: x, homeY: y,
      vx: 0, vy: 0,
      facing: TEAMS[teamKey].attacksRight ? 0 : Math.PI,
      stamina: 100,
      tackleTimer: 0,
      passTimer: 0,
      diveTimer: 0,
      aiTarget: null, // where the AI wants this player to run to
      speedBoost: 0,
    };
  }

  function resetSquads(kickoffTeam) {
    squads.blue.length = 0;
    squads.red.length = 0;
    TEAMS.blue.players.forEach((def, i) => {
      const f = FORMATION_BLUE[i];
      squads.blue.push(makePlayer('blue', def, f[0], f[1]));
    });
    TEAMS.red.players.forEach((def, i) => {
      const f = FORMATION_RED[i];
      squads.red.push(makePlayer('red', def, f[0], f[1]));
    });
    // The kickoff taker stands on the ball; the other forward waits beside it.
    const taker = squads[kickoffTeam][4];
    taker.x = PITCH_CX - (kickoffTeam === 'blue' ? 16 : -16);
    taker.y = PITCH_CY;
    taker.homeX = taker.x;
    taker.homeY = taker.y;
    controlled = nearestOutfieldToBall('blue');
    switchCooldown = 0;
    autoSwitchArmed = true;
  }

  function allPlayers() {
    return squads.blue.concat(squads.red);
  }

  function outfield(teamKey) {
    return squads[teamKey].filter((p) => p.role !== 'GK');
  }

  function goalkeeper(teamKey) {
    return squads[teamKey][0];
  }

  function nearestOutfieldToBall(teamKey) {
    let best = null;
    let bestD = Infinity;
    for (const p of outfield(teamKey)) {
      const d = dist(p.x, p.y, Ball.ball.x, Ball.ball.y);
      if (d < bestD) {
        bestD = d;
        best = p;
      }
    }
    return best;
  }

  // Pick the blue outfield player nearest the ball as the controlled one.
  // Auto-switch only when the ball is clearly nearer another player, or when
  // possession changes, so the ring does not flicker mid-run.
  function autoSwitch(dt) {
    if (!autoSwitchArmed) return;
    switchCooldown -= dt;
    if (switchCooldown > 0) return;
    const best = nearestOutfieldToBall('blue');
    if (!best || best === controlled) return;
    const dBest = dist(best.x, best.y, Ball.ball.x, Ball.ball.y);
    const dCur = controlled ? dist(controlled.x, controlled.y, Ball.ball.x, Ball.ball.y) : Infinity;
    const ballOwnedByBlue = Ball.ball.owner && Ball.ball.owner.team === 'blue';
    if (ballOwnedByBlue && Ball.ball.owner !== controlled) {
      controlled = Ball.ball.owner;
      switchCooldown = 0.5;
    } else if (dBest < dCur - 30) {
      controlled = best;
      switchCooldown = 0.5;
    }
  }

  function cycleControlled() {
    const list = outfield('blue');
    if (!controlled) {
      controlled = list[0];
      return;
    }
    const i = list.indexOf(controlled);
    controlled = list[(i + 1) % list.length];
    autoSwitchArmed = false; // manual pick: stop auto-switch until the ball changes hands
    switchCooldown = 1.2;
  }

  function rearmAutoSwitch() {
    autoSwitchArmed = true;
    switchCooldown = 0;
  }

  // --- the controlled player ------------------------------------------------

  function moveControlled(dt) {
    const p = controlled;
    if (!p) return;
    const mv = Input.moveVector();
    const sprint = Input.sprinting() && p.stamina > 8 && (mv.x !== 0 || mv.y !== 0);
    const speed = (sprint ? SPRINT_SPEED : WALK_SPEED) + p.speedBoost;
    p.x += mv.x * speed * dt;
    p.y += mv.y * speed * dt;
    if (mv.x !== 0 || mv.y !== 0) p.facing = Math.atan2(mv.y, mv.x);
    if (sprint) p.stamina = Math.max(0, p.stamina - SPRINT_DRAIN * dt);
    else p.stamina = Math.min(100, p.stamina + STAMINA_REGEN * dt);
    clampToPitch(p, 8);
  }

  function clampToPitch(p, margin) {
    p.x = clamp(p.x, PITCH.x0 - margin, PITCH.x1 + margin);
    p.y = clamp(p.y, PITCH.y0 - margin, PITCH.y1 + margin);
  }

  // --- tackling and collecting ----------------------------------------------

  function tryTackle(p, dt) {
    p.tackleTimer -= dt;
    const b = Ball.ball;
    if (!b.owner || b.owner === p || b.owner.team === p.team) return false;
    if (p.tackleTimer > 0) return false;
    // Right after a kickoff or a restart, tackles wait a beat.
    if (performance.now() < Match.state.calmUntil) return false;
    if (dist(p.x, p.y, b.owner.x, b.owner.y) > TACKLE_RANGE) return false;
    // A tackle knocks the ball loose; the tackler's team is favourite to win it.
    p.tackleTimer = TACKLE_COOLDOWN;
    const carrier = b.owner;
    const a = Math.random() * Math.PI * 2;
    Ball.kick(b.x + Math.cos(a) * 30, b.y + Math.sin(a) * 30, 0.12, 0.05, carrier);
    b.lastTouch = p.team;
    AudioSys.kick(0.25);
    return true;
  }

  function tryCollect(p) {
    const b = Ball.ball;
    if (b.owner || b.z > 26 || Ball.speed() > 520) return;
    // The player who just kicked it may not snatch it straight back.
    if (b.kickBy === p && performance.now() / 1000 - b.kickAt < 0.3) return;
    if (dist(p.x, p.y, b.x, b.y) < PLAYER_RADIUS + BALL_RADIUS + 3) {
      b.owner = p;
      b.lastTouch = p.team;
      b.vx = 0;
      b.vy = 0;
      if (p.team === 'blue') rearmAutoSwitch();
    }
  }

  // --- AI --------------------------------------------------------------------

  // Where an outfield player should stand when their team has the ball:
  // spread wide, one runner ahead of the ball, the rest supporting behind it.
  function supportSpot(p, teamHasBall) {
    const b = Ball.ball;
    const dir = TEAMS[p.team].attacksRight ? 1 : -1;
    const ahead = teamHasBall ? 1 : 0;
    const sx = clamp(p.homeX + (b.x - PITCH_CX) * 0.3 + dir * ahead * 90, PITCH.x0 + 30, PITCH.x1 - 30);
    const sy = clamp(p.homeY + (b.y - PITCH_CY) * 0.25, PITCH.y0 + 30, PITCH.y1 - 30);
    return { x: sx, y: sy };
  }

  function steer(p, tx, ty, speed, dt) {
    const d = dist(p.x, p.y, tx, ty);
    if (d < 4) return;
    const a = angleTo(p.x, p.y, tx, ty);
    p.x += Math.cos(a) * speed * dt;
    p.y += Math.sin(a) * speed * dt;
    p.facing = a;
    clampToPitch(p, 8);
  }

  function aiPasser(carrier) {
    // The most open teammate ahead of the carrier, weighted to the attack.
    const dir = TEAMS[carrier.team].attacksRight ? 1 : -1;
    let best = null;
    let bestScore = -Infinity;
    for (const mate of outfield(carrier.team)) {
      if (mate === carrier) continue;
      const ahead = (mate.x - carrier.x) * dir;
      const d = dist(carrier.x, carrier.y, mate.x, mate.y);
      if (d < 40 || d > 520) continue;
      let pressure = 0;
      for (const opp of outfield(carrier.team === 'blue' ? 'red' : 'blue')) {
        if (dist(opp.x, opp.y, mate.x, mate.y) < 60) pressure += 1;
      }
      const score = ahead * 0.8 - d * 0.25 - pressure * 90;
      if (score > bestScore) {
        bestScore = score;
        best = mate;
      }
    }
    return best;
  }

  function aiShoot(carrier) {
    const gx = Ball.attackGoalX(carrier.team);
    const gy = PITCH_CY + (Math.random() < 0.5 ? -1 : 1) * (GOAL_HALF - 22);
    const power = 0.55 + Math.random() * 0.35;
    Ball.kick(gx, gy, power, 0.35 + Math.random() * 0.4, carrier);
    Ball.ball.lastTouch = carrier.team;
    AudioSys.kick(power);
  }

  function aiPass(carrier, mate) {
    const leadX = mate.x + mate.vx * 0.25;
    const leadY = mate.y + mate.vy * 0.25;
    const d = dist(carrier.x, carrier.y, leadX, leadY);
    Ball.kick(leadX, leadY, clamp(d / 700, 0.15, 0.6), 0.08, carrier);
    Ball.ball.lastTouch = carrier.team;
    AudioSys.kick(0.35);
  }

  function updateAIPlayer(p, dt) {
    p.passTimer -= dt;
    const b = Ball.ball;
    const myTeamHasBall = b.owner && b.owner.team === p.team;
    const oppTeam = p.team === 'blue' ? 'red' : 'blue';

    if (p.role === 'GK') {
      updateGoalkeeper(p, dt);
      return;
    }

    if (b.owner === p) {
      // With the ball: dribble at goal, pass if pressed, shoot in range.
      const gx = Ball.attackGoalX(p.team);
      const goalD = dist(p.x, p.y, gx, PITCH_CY);
      let presserNear = false;
      for (const opp of outfield(oppTeam)) {
        if (dist(opp.x, opp.y, p.x, p.y) < 55) presserNear = true;
      }
      if (goalD < 250 && p.passTimer <= 0) {
        aiShoot(p);
        p.passTimer = 1.2;
      } else if (presserNear && p.passTimer <= 0) {
        const mate = aiPasser(p);
        if (mate) {
          aiPass(p, mate);
          p.passTimer = 1.0;
        } else {
          steer(p, gx, PITCH_CY + (Math.random() - 0.5) * 120, WALK_SPEED * 0.9, dt);
        }
      } else {
        // Dribble toward goal, veering away from the nearest presser.
        let ty = PITCH_CY;
        let nearest = null;
        let nd = Infinity;
        for (const opp of outfield(oppTeam)) {
          const d = dist(opp.x, opp.y, p.x, p.y);
          if (d < nd) {
            nd = d;
            nearest = opp;
          }
        }
        if (nearest && nd < 90) ty = p.y + (p.y > nearest.y ? 60 : -60);
        steer(p, gx, clamp(ty, PITCH.y0 + 20, PITCH.y1 - 20), WALK_SPEED * 0.85, dt);
      }
      return;
    }

    if (myTeamHasBall) {
      // Support: run into space ahead of the ball.
      const spot = supportSpot(p, true);
      steer(p, spot.x, spot.y, WALK_SPEED * 0.8, dt);
      return;
    }

    // Defending: the two nearest outfielders press the carrier; the rest mark.
    // Right after a kickoff or a restart, everyone holds their shape instead.
    const carrier = b.owner;
    const calm = performance.now() < Match.state.calmUntil;
    const pressers = outfield(p.team)
      .slice()
      .sort((a, c) => dist(a.x, a.y, b.x, b.y) - dist(c.x, c.y, b.x, b.y))
      .slice(0, 2);
    if (carrier && pressers.includes(p) && !calm) {
      const speed = p.role === 'FW' ? WALK_SPEED * 1.02 : WALK_SPEED * 0.95;
      steer(p, b.x, b.y, speed, dt);
    } else if (b.owner === null && Ball.speed() > 60) {
      // Loose ball: chase it if it is the closest.
      const closest = outfield(p.team).reduce((best, q) =>
        dist(q.x, q.y, b.x, b.y) < dist(best.x, best.y, b.x, b.y) ? q : best, outfield(p.team)[0]);
      if (closest === p) steer(p, b.x + b.vx * 0.2, b.y + b.vy * 0.2, WALK_SPEED, dt);
      else {
        const spot = supportSpot(p, false);
        steer(p, spot.x, spot.y, WALK_SPEED * 0.7, dt);
      }
    } else {
      const spot = supportSpot(p, false);
      steer(p, spot.x, spot.y, WALK_SPEED * 0.7, dt);
    }
  }

  function updateGoalkeeper(p, dt) {
    const b = Ball.ball;
    // A keeper who has collected the ball clears it upfield to a teammate
    // after a beat, instead of standing on it for the rest of the match.
    if (b.owner === p) {
      if (p.passTimer <= 0) {
        const mate = aiPasser(p);
        if (mate) {
          aiPass(p, mate);
        } else {
          const dir = TEAMS[p.team].attacksRight ? 1 : -1;
          Ball.kick(p.x + dir * 500, PITCH_CY + (Math.random() - 0.5) * 200, 0.55, 0.15, p);
          b.lastTouch = p.team;
          AudioSys.kick(0.5);
        }
        p.passTimer = 2;
      }
      return;
    }
    const gx = Ball.defendGoalX(p.team);
    const dir = p.team === 'blue' ? 1 : -1; // stand just off the line
    const baseX = gx + dir * 34;
    // Track the ball's line: stand between the ball and the centre of the goal.
    const t = clamp((b.x - gx) / (PITCH_W * 0.6), -1, 1);
    const targetY = clamp(PITCH_CY + (b.y - PITCH_CY) * 0.55, PITCH_CY - GOAL_HALF + 6, PITCH_CY + GOAL_HALF - 6);
    const targetX = baseX + (1 - Math.abs(t)) * dir * 10;

    p.diveTimer -= dt;
    const ballIncoming = !b.owner && Ball.speed() > 380 &&
      ((p.team === 'blue' && b.vx < 0) || (p.team === 'red' && b.vx > 0)) &&
      dist(b.x, b.y, gx, PITCH_CY) < 300;
    if (ballIncoming && p.diveTimer <= 0) {
      // Dive: burst toward where the ball will cross the line.
      const timeToLine = Math.abs((gx - b.x) / (b.vx || 1));
      const crossY = clamp(b.y + b.vy * timeToLine, PITCH.y0, PITCH.y1);
      steer(p, gx + dir * 6, crossY, 430, dt);
      p.diveTimer = 1.1;
      if (dist(p.x, p.y, b.x, b.y) < PLAYER_RADIUS + BALL_RADIUS + 6 && b.z < 30) {
        // Smothered: the keeper kills the shot and the ball pops loose.
        Ball.kick(b.x + dir * 60, b.y + (Math.random() - 0.5) * 120, 0.2, 0.15, p);
        b.lastTouch = p.team;
        AudioSys.kick(0.4);
      }
      return;
    }
    steer(p, targetX, targetY, GK_SPEED, dt);
    clampToPitch(p, 0);
    p.x = clamp(p.x, Math.min(gx, gx + dir * 60), Math.max(gx, gx + dir * 60));
  }

  // Keep players from standing on top of each other. The ball carrier holds
  // their ground: a presser bounces off them instead of shoving them around.
  function separate(dt) {
    const list = allPlayers();
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        const a = list[i];
        const b = list[j];
        const d = dist(a.x, a.y, b.x, b.y);
        const min = PLAYER_RADIUS * 2 - 2;
        if (d > 0.01 && d < min) {
          const push = (min - d) / 2;
          const nx = (b.x - a.x) / d;
          const ny = (b.y - a.y) / d;
          if (Ball.ball.owner === a) {
            b.x += nx * push * 2;
            b.y += ny * push * 2;
          } else if (Ball.ball.owner === b) {
            a.x -= nx * push * 2;
            a.y -= ny * push * 2;
          } else {
            a.x -= nx * push;
            a.y -= ny * push;
            b.x += nx * push;
            b.y += ny * push;
          }
        }
      }
    }
  }

  function update(dt) {
    autoSwitch(dt);
    moveControlled(dt);
    for (const p of allPlayers()) {
      if (p === controlled) continue;
      updateAIPlayer(p, dt);
      if (p !== controlled) {
        p.stamina = Math.min(100, p.stamina + STAMINA_REGEN * dt * 0.5);
      }
    }
    for (const p of allPlayers()) {
      tryTackle(p, dt);
      tryCollect(p);
    }
    separate(dt);
  }

  return {
    squads, resetSquads, allPlayers, outfield, goalkeeper,
    update, autoSwitch, cycleControlled, rearmAutoSwitch,
    nearestOutfieldToBall, supportSpot,
    get controlled() { return controlled; },
    set controlled(p) { controlled = p; },
  };
})();
