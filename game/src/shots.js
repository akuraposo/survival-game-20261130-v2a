// The screenshot scenes behind ?shot=day|storm|gather|craft. Each one sets
// the real game state — clock, vitals, inventory, structures, wolves, a swing
// in flight — then lets the renderer paint it, so the frame is what the game
// really looks like and the same seed always gives the same frame.

import { CYCLE_SECONDS, DAY_SECONDS } from './config.js';
import { SCREEN_PLAY } from './render.js';

function setClock(world, day, secondsIntoCycle) {
  world.state.time = (day - 1) * CYCLE_SECONDS + secondsIntoCycle;
  world.state.day = day;
  world.state.isNight = secondsIntoCycle >= DAY_SECONDS;
  world.state.nightFactor = world.state.isNight ? 1 : 0;
}

function placePlayer(world, x, y) {
  world.state.player.x = x;
  world.state.player.y = y;
  world.state.player.facing = -Math.PI / 2;
}

function clearMessages(world) {
  world.state.messages = [];
}

function addStructure(world, kind, x, y, hp) {
  const maxHp = kind === 'heater' ? 60 : kind === 'wall' ? 40 : 50;
  world.state.structures.push({
    id: world.state.structureId++, kind, x, y,
    hp: hp ?? maxHp, maxHp, lit: kind === 'heater',
  });
}

function addNode(world, kind, x, y) {
  const maxHits = kind === 'crate' ? 2 : 3;
  world.state.nodes.push({
    id: world.state.nodes.length + 100, kind, x, y,
    hits: maxHits, maxHits, alive: true, regrowDay: 0, wobble: 0.7,
  });
}

function addWolf(world, x, y, hp) {
  world.state.wolves.push({
    id: world.state.wolfId++, x, y, hp: hp ?? 30,
    attackTimer: 0, chewTimer: 0, targetWall: null,
    wanderAngle: 0, flash: 0,
  });
}

function setVitals(world, hp, hunger, warmth) {
  world.state.hp = hp;
  world.state.hunger = hunger;
  world.state.warmth = warmth;
}

function setInventory(world, wood, cans, ice) {
  world.state.inventory = { wood, cans, ice };
  world.state.gathered = { wood, cans, ice };
}

/**
 * Set `world` to the named scene (day, storm, gather or craft; anything else
 * is day) and return the screen to draw over it.
 */
export function stageShot(name, world) {
  world.reset();
  clearMessages(world);
  const station = world.state.station;
  if (name === 'storm') {
    // Night 3, blizzard at full strength, three snow wolves closing in on a
    // researcher sheltering by the heater, warmth already low.
    setClock(world, 3, DAY_SECONDS + 18);
    world.state.storm = 1;
    world.state.stormTonight = true;
    world.state.stormTimer = 14;
    // Researcher far east of the station, so the station sits left of the
    // HUD and the wolves close in around the heater light.
    placePlayer(world, station.x + 470, station.y + 180);
    setVitals(world, 62, 48, 34);
    setInventory(world, 3, 1, 2);
    addStructure(world, 'heater', station.x - 40, station.y + 150, 60);
    addStructure(world, 'wall', station.x + 130, station.y + 230, 16);
    addStructure(world, 'tent', station.x - 120, station.y + 300, 50);
    addWolf(world, station.x + 700, station.y + 120, 30);
    addWolf(world, station.x + 230, station.y + 270, 22);
    addWolf(world, station.x + 590, station.y + 400, 30);
    addNode(world, 'pine', station.x + 560, station.y + 40);
    addNode(world, 'ice', station.x + 430, station.y + 90);
    world.pushMessage('Night 3 — blizzard! Stay in the heater light.');
    return { screen: SCREEN_PLAY };
  }
  if (name === 'gather') {
    // Midday, Day 2: mid-swing on a frozen pine, wood already flying.
    setClock(world, 2, 34);
    placePlayer(world, station.x + 470, station.y + 180);
    const pine = { x: station.x + 540, y: station.y + 140 };
    addNode(world, 'pine', pine.x, pine.y);
    addNode(world, 'crate', station.x - 40, station.y + 420);
    addNode(world, 'ice', station.x - 60, station.y + 320);
    const node = world.state.nodes[world.state.nodes.length - 3];
    node.hits = 2;
    setVitals(world, 88, 71, 82);
    setInventory(world, 5, 2, 1);
    addStructure(world, 'heater', station.x + 60, station.y + 330, 60);
    const player = world.state.player;
    player.swing = 0.2;
    player.swingX = pine.x;
    player.swingY = pine.y;
    player.facing = Math.atan2(pine.y - player.y, pine.x - player.x);
    world.addFloat(pine.x, pine.y - 44, '+1 wood', '#ffffff');
    world.pushMessage('Chop the frozen pines — firewood keeps you alive.');
    return { screen: SCREEN_PLAY };
  }
  if (name === 'craft') {
    // Midday, Day 2: the build bar open with the heater selected, a ghost
    // preview on open snow, one heater and a tent already standing.
    setClock(world, 2, 44);
    placePlayer(world, station.x + 470, station.y + 180);
    setVitals(world, 94, 78, 90);
    setInventory(world, 7, 4, 5);
    addStructure(world, 'heater', station.x + 120, station.y + 320, 60);
    addStructure(world, 'tent', station.x - 40, station.y + 330, 50);
    addStructure(world, 'wall', station.x + 620, station.y + 60, 40);
    addNode(world, 'pine', station.x + 420, station.y + 80);
    addNode(world, 'crate', station.x + 380, station.y + 320);
    addNode(world, 'ice', station.x + 40, station.y + 420);
    world.state.selectedBuild = 'heater';
    world.pushMessage('Pick a build (1/2/3), then click the snow to place it.');
    return { screen: SCREEN_PLAY };
  }
  // Default: day — the cover. Bright midday, Day 2: the researcher by the
  // station with a heater, an ice wall, a tent, full HUD, and every resource
  // in frame.
  setClock(world, 2, 40);
  placePlayer(world, station.x + 470, station.y + 180);
  setVitals(world, 92, 76, 88);
  setInventory(world, 6, 3, 4);
  addStructure(world, 'heater', station.x + 80, station.y + 300, 60);
  addStructure(world, 'wall', station.x + 260, station.y + 260, 40);
  addStructure(world, 'wall', station.x - 120, station.y + 330, 40);
  addStructure(world, 'tent', station.x - 40, station.y + 200, 50);
  addNode(world, 'pine', station.x + 420, station.y + 60);
  addNode(world, 'pine', station.x + 340, station.y + 140);
  addNode(world, 'crate', station.x + 300, station.y + 380);
  addNode(world, 'ice', station.x - 120, station.y + 400);
  world.pushMessage('Day 2 — gather firewood and cans before dark.');
  return { screen: SCREEN_PLAY };
}
