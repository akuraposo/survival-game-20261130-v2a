// Whiteout Station rules and state: the clock, the storm, the wolves, the
// vitals (health / hunger / warmth), gathering, building and winning. No
// drawing and no browser in here — step() advances one fixed step and returns
// what happened as bit flags, so the caller can play sounds and announce it.

import {
  CYCLE_SECONDS, DAY_SECONDS, NIGHTS_TO_WIN, NIGHT_SECONDS, PLAYER,
  STORM, VITALS, WOLF, WORLD,
} from './config.js';
import { createPlayer, startSwing, updatePlayer } from './player.js';
import { canAfford, payCost, buildSpotCheck, costText } from './craft.js';
import { createRandom, intBetween } from './random.js';

export const EVENT_PICKUP = 1;
export const EVENT_HURT = 2;
export const EVENT_WOLF_DIE = 4;
export const EVENT_WIN = 8;
export const EVENT_LOSE = 16;
export const EVENT_BUILD = 32;
export const EVENT_EAT = 64;
export const EVENT_HOWL = 128;
export const EVENT_CHOP = 256;
export const EVENT_DENY = 512;

const NODE_RADIUS = { pine: 26, crate: 24, ice: 28 };
const STATION = { x: WORLD.width / 2, y: WORLD.height / 2, halfW: 150, halfH: 100 };

function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

/** Scatter nodes with a minimum gap, clear of the station clearing. */
function scatterNodes(random) {
  const nodes = [];
  const kinds = [];
  for (let i = 0; i < 26; i += 1) kinds.push('pine');
  for (let i = 0; i < 10; i += 1) kinds.push('crate');
  for (let i = 0; i < 13; i += 1) kinds.push('ice');
  let id = 1;
  for (const kind of kinds) {
    for (let attempt = 0; attempt < 40; attempt += 1) {
      const x = 90 + random() * (WORLD.width - 180);
      const y = 90 + random() * (WORLD.height - 180);
      if (dist(x, y, STATION.x, STATION.y) < 330) continue;
      if (nodes.some((n) => dist(n.x, n.y, x, y) < 130)) continue;
      nodes.push({ id: id++, kind, x, y, hits: 3, maxHits: 3, alive: true, regrowDay: 0, wobble: random() * Math.PI * 2 });
      break;
    }
  }
  // Crate nodes take fewer hits; set hits per kind after scatter.
  for (const node of nodes) node.maxHits = node.kind === 'crate' ? 2 : 3;
  for (const node of nodes) node.hits = node.maxHits;
  return nodes;
}

function scatterDrifts(random) {
  const drifts = [];
  for (let i = 0; i < 70; i += 1) {
    drifts.push({
      x: random() * WORLD.width, y: random() * WORLD.height,
      rx: 40 + random() * 110, ry: 14 + random() * 30,
      shade: 0.5 + random() * 0.5,
    });
  }
  return drifts;
}

export function createWorld(random) {
  const state = {
    random,
    time: 0, // seconds since dawn of day 1
    day: 1,
    isNight: false,
    nightFactor: 0, // 0 = full day, 1 = full night (ramps at dusk/dawn)
    storm: 0, // 0..1 intensity
    stormTimer: 0,
    stormTonight: false,
    stormRolledForNight: 0,
    player: createPlayer(STATION.x, STATION.y + 170),
    hp: 100, hunger: 100, warmth: 100,
    inventory: { wood: 0, cans: 0, ice: 0 },
    gathered: { wood: 0, cans: 0, ice: 0 },
    nodes: [],
    structures: [],
    wolves: [],
    particles: [],
    floats: [],
    messages: [],
    drifts: [],
    station: STATION,
    width: WORLD.width, height: WORLD.height,
    selectedBuild: null,
    kills: 0,
    over: false, won: false, cause: '',
    wolfId: 1, structureId: 1,
    wolvesSpawnedTonight: 0,
    howled: false,
  };

  function reset() {
    state.time = 0;
    state.day = 1;
    state.isNight = false;
    state.nightFactor = 0;
    state.storm = 0;
    state.stormTimer = 0;
    state.stormTonight = false;
    state.stormRolledForNight = 0;
    state.player = createPlayer(STATION.x, STATION.y + 170);
    state.hp = 100;
    state.hunger = 100;
    state.warmth = 100;
    state.inventory = { wood: 0, cans: 0, ice: 0 };
    state.gathered = { wood: 0, cans: 0, ice: 0 };
    state.nodes = scatterNodes(state.random);
    state.structures = [];
    state.wolves = [];
    state.particles = [];
    state.floats = [];
    state.messages = [];
    state.drifts = scatterDrifts(state.random);
    state.selectedBuild = null;
    state.kills = 0;
    state.over = false;
    state.won = false;
    state.cause = '';
    state.wolfId = 1;
    state.structureId = 1;
    state.wolvesSpawnedTonight = 0;
    state.howled = false;
    pushMessage('Day 1 — gather firewood and cans before dark.');
    pushMessage('Build a heater (1) before the night cold bites.');
  }

  function pushMessage(text) {
    state.messages.push({ text, life: 5 });
    if (state.messages.length > 3) state.messages.shift();
  }

  function addFloat(x, y, text, color) {
    state.floats.push({ x, y, text, color: color ?? '#ffffff', life: 1.1 });
    if (state.floats.length > 24) state.floats.shift();
  }

  function burst(x, y, color, count, speed) {
    for (let i = 0; i < count; i += 1) {
      const angle = state.random() * Math.PI * 2;
      const v = speed * (0.4 + state.random() * 0.8);
      state.particles.push({
        x, y, vx: Math.cos(angle) * v, vy: Math.sin(angle) * v - 30,
        life: 0.5 + state.random() * 0.4, maxLife: 0.9, color, size: 2 + state.random() * 3,
      });
    }
  }

  /** Circle-vs-solid test used by the player and the wolves. */
  function collides(x, y, radius) {
    if (x < radius + 10 || y < radius + 10 || x > WORLD.width - radius - 10 || y > WORLD.height - radius - 10) return true;
    if (x > STATION.x - STATION.halfW - radius && x < STATION.x + STATION.halfW + radius
      && y > STATION.y - STATION.halfH - radius && y < STATION.y + STATION.halfH + radius) return true;
    for (const node of state.nodes) {
      if (!node.alive) continue;
      if (dist(x, y, node.x, node.y) < radius + NODE_RADIUS[node.kind] * 0.8) return true;
    }
    for (const s of state.structures) {
      if (dist(x, y, s.x, s.y) < radius + 26) return true;
    }
    return false;
  }

  function nearestNode(x, y, maxDist) {
    let best = null;
    let bestD = maxDist;
    for (const node of state.nodes) {
      if (!node.alive) continue;
      const d = dist(x, y, node.x, node.y) - NODE_RADIUS[node.kind];
      if (d < bestD) { bestD = d; best = node; }
    }
    return best;
  }

  function nearestWolf(x, y, maxDist) {
    let best = null;
    let bestD = maxDist;
    for (const wolf of state.wolves) {
      const d = dist(x, y, wolf.x, wolf.y);
      if (d < bestD) { bestD = d; best = wolf; }
    }
    return best;
  }

  function nearestHeater(x, y) {
    let best = null;
    let bestD = Infinity;
    for (const s of state.structures) {
      if (s.kind !== 'heater') continue;
      const d = dist(x, y, s.x, s.y);
      if (d < bestD) { bestD = d; best = s; }
    }
    return { structure: best, dist: bestD };
  }

  function spawnWolf() {
    const edge = intBetween(state.random, 0, 3);
    let x = 60;
    let y = 60;
    if (edge === 0) { x = 60 + state.random() * (WORLD.width - 120); y = 60; }
    else if (edge === 1) { x = 60 + state.random() * (WORLD.width - 120); y = WORLD.height - 60; }
    else if (edge === 2) { x = 60; y = 60 + state.random() * (WORLD.height - 120); }
    else { x = WORLD.width - 60; y = 60 + state.random() * (WORLD.height - 120); }
    state.wolves.push({
      id: state.wolfId++, x, y, hp: WOLF.hp,
      attackTimer: 0, chewTimer: 0, targetWall: null,
      wanderAngle: state.random() * Math.PI * 2, flash: 0,
    });
    state.wolvesSpawnedTonight += 1;
  }

  /** The click: swing at a wolf, chop a node, or place the selected build. */
  function interact(worldX, worldY) {
    if (state.over) return 0;
    const player = state.player;
    let events = 0;
    if (state.selectedBuild) {
      const check = buildSpotCheck(state.selectedBuild, worldX, worldY, state);
      if (dist(worldX, worldY, player.x, player.y) > 260) {
        pushMessage('Too far — build closer to yourself.');
        return EVENT_DENY;
      }
      if (!check.ok) {
        pushMessage(check.reason);
        return EVENT_DENY;
      }
      if (!canAfford(state.selectedBuild, state.inventory)) {
        pushMessage(`Need ${costText(state.selectedBuild)} — gather more.`);
        return EVENT_DENY;
      }
      payCost(state.selectedBuild, state.inventory);
      const recipe = { heater: 60, wall: 40, tent: 50 }[state.selectedBuild];
      state.structures.push({
        id: state.structureId++, kind: state.selectedBuild, x: worldX, y: worldY,
        hp: recipe, maxHp: recipe, lit: state.selectedBuild === 'heater',
      });
      burst(worldX, worldY, '#ffd9a0', 14, 90);
      addFloat(worldX, worldY - 30, `${state.selectedBuild === 'wall' ? 'Ice Wall' : state.selectedBuild === 'heater' ? 'Heater' : 'Tent'} built!`, '#ffb454');
      state.selectedBuild = null;
      return EVENT_BUILD;
    }
    if (!startSwing(player, worldX, worldY)) return 0;
    const wolf = nearestWolf(player.x, player.y, PLAYER.swingReach + WOLF.radius);
    if (wolf && dist(worldX, worldY, wolf.x, wolf.y) < 60) {
      wolf.hp -= PLAYER.attackDamage;
      wolf.flash = 0.18;
      const away = Math.atan2(wolf.y - player.y, wolf.x - player.x);
      wolf.x += Math.cos(away) * PLAYER.attackKnockback * 0.12;
      wolf.y += Math.sin(away) * PLAYER.attackKnockback * 0.12;
      burst(wolf.x, wolf.y, '#cfd8e3', 8, 110);
      if (wolf.hp <= 0) {
        state.wolves = state.wolves.filter((w) => w !== wolf);
        state.kills += 1;
        addFloat(wolf.x, wolf.y - 24, 'Wolf driven off!', '#ffd23c');
        events |= EVENT_WOLF_DIE;
      }
      return events | EVENT_CHOP;
    }
    const node = nearestNode(player.x, player.y, PLAYER.swingReach + 30);
    if (node) {
      node.hits -= 1;
      burst(node.x, node.y - 10, node.kind === 'pine' ? '#7fb08a' : node.kind === 'crate' ? '#d8a860' : '#bfe6f2', 10, 100);
      const yieldKind = { pine: 'wood', crate: 'cans', ice: 'ice' }[node.kind];
      state.inventory[yieldKind] += 1;
      state.gathered[yieldKind] += 1;
      addFloat(node.x, node.y - 44, `+1 ${yieldKind}`, '#ffffff');
      if (node.hits <= 0) {
        node.alive = false;
        node.regrowDay = state.day + 1;
        burst(node.x, node.y, '#ffffff', 18, 130);
        addFloat(node.x, node.y - 60, node.kind === 'pine' ? 'Tree felled' : node.kind === 'crate' ? 'Crate emptied' : 'Ice broken', '#e8f0f6');
      }
      return events | EVENT_CHOP | EVENT_PICKUP;
    }
    return events | EVENT_CHOP;
  }

  function eatCan() {
    if (state.over) return 0;
    if ((state.inventory.cans ?? 0) <= 0) {
      pushMessage('No canned food — search the supply crates.');
      return 0;
    }
    state.inventory.cans -= 1;
    state.hunger = Math.min(100, state.hunger + VITALS.eatCanHunger);
    state.hp = Math.min(100, state.hp + VITALS.eatCanHp);
    addFloat(state.player.x, state.player.y - 34, `+${VITALS.eatCanHunger} food`, '#f2a93b');
    return EVENT_EAT;
  }

  function cyclePosition() {
    return state.time % CYCLE_SECONDS;
  }

  /** Advance one fixed step. `dir` is the normalised move direction. */
  function step(dt, dir) {
    if (state.over) return 0;
    let events = 0;
    state.time += dt;
    const pos = cyclePosition();
    const wasNight = state.isNight;
    state.isNight = pos >= DAY_SECONDS;
    // Dawn: new day, nodes regrow, wolves flee.
    if (state.isNight === false && wasNight) {
      state.day += 1;
      state.wolvesSpawnedTonight = 0;
      state.howled = false;
      for (const node of state.nodes) {
        if (!node.alive && node.regrowDay <= state.day) {
          node.alive = true;
          node.hits = node.maxHits;
        }
      }
      if (state.day > NIGHTS_TO_WIN) {
        state.over = true;
        state.won = true;
        state.cause = `Survived ${NIGHTS_TO_WIN} nights at Whiteout Station.`;
        return EVENT_WIN;
      }
      pushMessage(`Day ${state.day} — the storm passed. Gather and rebuild.`);
    }
    // Dusk ramp: nightFactor eases 0->1 over the first 6 s of night, back at dawn.
    const targetNight = state.isNight ? 1 : 0;
    state.nightFactor += Math.max(-dt / 6, Math.min(dt / 6, targetNight - state.nightFactor));

    // Nightfall: roll the storm, spawn the wolves.
    if (state.isNight && !wasNight) {
      state.stormTonight = state.random() < STORM.nightChance;
      state.stormRolledForNight = state.day;
      if (state.stormTonight) {
        state.stormTimer = STORM.minSeconds + state.random() * (STORM.maxSeconds - STORM.minSeconds);
        pushMessage('Night falls — a blizzard is coming. Get to the heater!');
      } else {
        pushMessage(`Night ${state.day} — wolves hunt in the dark. Stay near light.`);
      }
      const count = Math.min(2 + state.day, 6);
      for (let i = 0; i < count; i += 1) spawnWolf();
      if (!state.howled) {
        state.howled = true;
        events |= EVENT_HOWL;
      }
    }
    // Storm ramps in and out; extra wolves ride in on a storm.
    if (state.stormTonight && state.stormTimer > 0) {
      state.stormTimer -= dt;
      state.storm = Math.min(1, state.storm + dt / 3);
      if (state.stormTimer <= 0) {
        state.stormTonight = false;
        pushMessage('The blizzard eases… for now.');
      }
    } else {
      state.storm = Math.max(0, state.storm - dt / 3);
    }
    if (state.isNight && state.storm > 0.6 && state.wolves.length < 6 && state.random() < dt * 0.05) spawnWolf();

    updatePlayer(state.player, dir, dt, collides);

    // Vitals.
    const heater = nearestHeater(state.player.x, state.player.y);
    const nearHeater = heater.structure !== null && heater.dist < VITALS.heaterRadius;
    const nearTent = state.structures.some((s) => s.kind === 'tent' && dist(state.player.x, state.player.y, s.x, s.y) < VITALS.tentRadius);
    state.hunger = Math.max(0, state.hunger - (state.isNight ? VITALS.hungerDrainNight : VITALS.hungerDrainDay) * dt);
    let warmthDrain = state.isNight ? VITALS.warmthDrainNight : VITALS.warmthDrainDay;
    warmthDrain += state.storm * VITALS.warmthDrainStorm;
    if (nearHeater) state.warmth = Math.min(100, state.warmth + VITALS.warmthNearHeater * dt);
    else state.warmth = Math.max(0, state.warmth - warmthDrain * dt);
    if (nearTent) state.warmth = Math.min(100, state.warmth + VITALS.warmthNearTent * dt);
    if (state.hunger <= 0) state.hp -= VITALS.starveHpPerSecond * dt;
    if (state.warmth <= 0) state.hp -= VITALS.freezeHpPerSecond * dt;
    if (nearTent && state.hp < 100) state.hp = Math.min(100, state.hp + VITALS.tentHealPerSecond * dt);

    // Wolves: chase, chew walls, attack.
    for (const wolf of [...state.wolves]) {
      if (wolf.flash > 0) wolf.flash -= dt;
      if (wolf.attackTimer > 0) wolf.attackTimer -= dt;
      if (wolf.chewTimer > 0) wolf.chewTimer -= dt;
      const dPlayer = dist(wolf.x, wolf.y, state.player.x, state.player.y);
      // A wall in the way gets chewed instead of the researcher.
      let wall = null;
      for (const s of state.structures) {
        if (s.kind !== 'wall') continue;
        if (dist(wolf.x, wolf.y, s.x, s.y) < 62 && dist(s.x, s.y, state.player.x, state.player.y) < dPlayer + 80) { wall = s; break; }
      }
      let tx = state.player.x;
      let ty = state.player.y;
      if (wall) { tx = wall.x; ty = wall.y; }
      else if (dPlayer > WOLF.senseRange) {
        wolf.wanderAngle += (state.random() - 0.5) * dt * 2;
        tx = wolf.x + Math.cos(wolf.wanderAngle) * 100;
        ty = wolf.y + Math.sin(wolf.wanderAngle) * 100;
      }
      const dTarget = dist(wolf.x, wolf.y, tx, ty);
      const stepLen = Math.min(WOLF.speed * dt, dTarget);
      if (dTarget > 1) {
        wolf.x += ((tx - wolf.x) / dTarget) * stepLen;
        wolf.y += ((ty - wolf.y) / dTarget) * stepLen;
      }
      wolf.x = Math.max(24, Math.min(WORLD.width - 24, wolf.x));
      wolf.y = Math.max(24, Math.min(WORLD.height - 24, wolf.y));
      if (wall && dist(wolf.x, wolf.y, wall.x, wall.y) < 52) {
        if (wolf.chewTimer <= 0) {
          wall.hp -= WOLF.chewDamage;
          wolf.chewTimer = WOLF.attackCooldown;
          burst(wall.x, wall.y - 10, '#bfe6f2', 6, 70);
          if (wall.hp <= 0) {
            state.structures = state.structures.filter((s) => s !== wall);
            addFloat(wall.x, wall.y - 30, 'Ice wall shattered!', '#bfe6f2');
          }
        }
      } else if (!wall && dPlayer < WOLF.attackRange + PLAYER.radius && wolf.attackTimer <= 0) {
        state.hp -= WOLF.damage;
        state.player.hurtTimer = PLAYER.hurtCooldown;
        wolf.attackTimer = WOLF.attackCooldown;
        const away = Math.atan2(state.player.y - wolf.y, state.player.x - wolf.x);
        state.player.x += Math.cos(away) * 26;
        state.player.y += Math.sin(away) * 26;
        addFloat(state.player.x, state.player.y - 34, `-${WOLF.damage} HP`, '#e5484d');
        burst(state.player.x, state.player.y, '#e5484d', 8, 90);
        events |= EVENT_HURT;
      }
    }

    // Heater smoke + glow particles.
    for (const s of state.structures) {
      if (s.kind === 'heater' && state.random() < dt * 6) {
        state.particles.push({
          x: s.x + (state.random() - 0.5) * 14, y: s.y - 18,
          vx: (state.random() - 0.5) * 8, vy: -34 - state.random() * 20,
          life: 0.9, maxLife: 0.9, color: '#ffb454', size: 2 + state.random() * 2,
        });
      }
    }

    // Particles and floating text age out.
    for (const p of state.particles) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;
    }
    state.particles = state.particles.filter((p) => p.life > 0);
    for (const f of state.floats) {
      f.y -= 26 * dt;
      f.life -= dt;
    }
    state.floats = state.floats.filter((f) => f.life > 0);
    for (const m of state.messages) m.life -= dt;
    state.messages = state.messages.filter((m) => m.life > 0);

    if (state.hp <= 0) {
      state.hp = 0;
      state.over = true;
      state.won = false;
      state.cause = state.warmth <= 0
        ? 'Froze in the whiteout.'
        : state.hunger <= 0 ? 'Starved at the station.' : 'Taken down by the snow wolves.';
      return events | EVENT_LOSE;
    }
    return events;
  }

  /** Clock text for the HUD: "Day 2 · 14:20" style, 24 h of game time per cycle. */  function clockText() {
    const pos = cyclePosition();
    const phase = state.isNight ? 'Night' : 'Day';
    const total = state.isNight ? pos - DAY_SECONDS : pos;
    const span = state.isNight ? NIGHT_SECONDS : DAY_SECONDS;
    const hour = state.isNight ? 18 + Math.floor((total / span) * 12) : 6 + Math.floor((total / span) * 12);
    const minute = Math.floor(((total / span) * 12 % 1) * 60);
    return `${phase} ${state.day} · ${String(hour % 24).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
  }

  function visibility() {
    if (state.storm > 0.4) return STORM.stormVisibility;
    if (state.isNight) return STORM.nightVisibility;
    return STORM.dayVisibility;
  }

  const api = {
    state,
    reset,
    step,
    interact,
    eatCan,
    collides,
    pushMessage,
    addFloat,
    clockText,
    visibility,
    costText: (kind) => {
      const c = { heater: '4 wood', wall: '3 ice', tent: '3 wood + 2 cans' }[kind];
      return c;
    },
  };
  reset();
  return api;
}
