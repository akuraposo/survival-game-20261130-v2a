// Build recipes: what each structure costs, what it does, and whether a
// spot is free. The world owns the inventory; this module only knows the
// rules, so the HUD and the click handler share one source of truth.

export const RECIPES = {
  heater: {
    key: '1',
    name: 'Heater',
    cost: { wood: 4 },
    hp: 60,
    radius: 30,
    blurb: 'Burns firewood. Warms everyone nearby and lights the snow.',
  },
  wall: {
    key: '2',
    name: 'Ice Wall',
    cost: { ice: 3 },
    hp: 40,
    radius: 30,
    blurb: 'A block of packed ice. Wolves chew it instead of you.',
  },
  tent: {
    key: '3',
    name: 'Tent',
    cost: { wood: 3, cans: 2 },
    hp: 50,
    radius: 34,
    blurb: 'A canvas windbreak. Slowly heals anyone sheltering inside.',
  },
};

export const BUILD_ORDER = ['heater', 'wall', 'tent'];

/** Human-readable cost, e.g. "4 wood". */
export function costText(kind) {
  const cost = RECIPES[kind].cost;
  return Object.entries(cost).map(([resource, amount]) => `${amount} ${resource}`).join(' + ');
}

/** True when the inventory covers the recipe. */
export function canAfford(kind, inventory) {
  const cost = RECIPES[kind].cost;
  return Object.entries(cost).every(([resource, amount]) => (inventory[resource] ?? 0) >= amount);
}

/** Subtract the recipe cost from the inventory. Call only after canAfford. */
export function payCost(kind, inventory) {
  const cost = RECIPES[kind].cost;
  for (const [resource, amount] of Object.entries(cost)) inventory[resource] -= amount;
}

/**
 * Is (x, y) a legal build spot? Needs open ground: inside the world, clear
 * of the station, of resource nodes and of other structures.
 */
export function buildSpotCheck(kind, x, y, world) {
  const radius = RECIPES[kind].radius;
  if (x < radius + 20 || y < radius + 20 || x > world.width - radius - 20 || y > world.height - radius - 20) {
    return { ok: false, reason: 'Too close to the edge of the map' };
  }
  if (world.station && x > world.station.x - 190 && x < world.station.x + 190 && y > world.station.y - 140 && y < world.station.y + 140) {
    return { ok: false, reason: 'Too close to the station' };
  }
  for (const node of world.nodes) {
    if (!node.alive) continue;
    if (Math.hypot(node.x - x, node.y - y) < radius + 34) return { ok: false, reason: 'Blocked by a resource' };
  }
  for (const structure of world.structures) {
    if (Math.hypot(structure.x - x, structure.y - y) < radius + 44) return { ok: false, reason: 'Too close to another build' };
  }
  return { ok: true, reason: '' };
}
