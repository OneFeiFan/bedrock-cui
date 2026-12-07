// Legacy Java IMob mobs and their Bedrock names/variants. Modern mobs are
// deliberately absent: adding them would change the historical criterion.
const LEGACY_MONSTERS = new Set([
  'minecraft:blaze', 'minecraft:cave_spider', 'minecraft:creeper',
  'minecraft:elder_guardian', 'minecraft:ender_dragon', 'minecraft:enderman',
  'minecraft:endermite', 'minecraft:evocation_illager', 'minecraft:ghast',
  'minecraft:guardian', 'minecraft:husk', 'minecraft:magma_cube',
  'minecraft:shulker', 'minecraft:silverfish', 'minecraft:skeleton',
  'minecraft:slime', 'minecraft:spider', 'minecraft:stray', 'minecraft:vex',
  'minecraft:vindicator', 'minecraft:witch', 'minecraft:wither',
  'minecraft:wither_skeleton', 'minecraft:zombie', 'minecraft:zombie_pigman',
  'minecraft:zombie_villager', 'minecraft:zombie_villager_v2',
])

export function isLegacyMonster(typeId) { return LEGACY_MONSTERS.has(typeId) }

// In the official 1.11.2 client, the death criterion belongs to AbstractSkeleton,
// inherited by ordinary skeletons, strays and wither skeletons.
const SKELETON_TYPES = new Set(['minecraft:skeleton', 'minecraft:stray', 'minecraft:wither_skeleton'])

export function qualifiesForSniper(victimType, projectileType, victimPosition, playerPosition) {
  if (!SKELETON_TYPES.has(victimType) || projectileType !== 'minecraft:arrow') return false
  const coordinates = [victimPosition?.x, victimPosition?.z, playerPosition?.x, playerPosition?.z]
  if (!coordinates.every(Number.isFinite)) return false
  return (victimPosition.x - playerPosition.x) ** 2 + (victimPosition.z - playerPosition.z) ** 2 >= 2500
}

export function criterionForDimension(dimensionId) {
  return dimensionId === 'minecraft:nether' ? 'portal' : dimensionId === 'minecraft:the_end' ? 'theEnd' : null
}

export function criterionForCompleteUse(itemType) {
  return itemType === 'minecraft:enchanted_golden_apple' ? 'overpowered' : null
}

// Only species represented by Java 1.11.2 log/log2. Modern stems and logs do
// not silently expand the original item-pickup criterion.
const LOGS = new Set(['oak', 'spruce', 'birch', 'jungle', 'acacia', 'dark_oak'].map(wood => `minecraft:${wood}_log`))
export function criterionForPickup(itemType) {
  if (LOGS.has(itemType)) return 'mineWood'
  return ({ 'minecraft:leather': 'killCow', 'minecraft:diamond': 'diamonds', 'minecraft:blaze_rod': 'blazeRod' })[itemType] ?? null
}

export function blockPosition(position) {
  return { x: Math.floor(position.x), y: Math.floor(position.y), z: Math.floor(position.z) }
}

// Java stores a BlockPos at the first moving minecart tick and compares its
// squared 3D distance to the current floored player position, not track length.
export function railDistance(start, position) {
  const end = blockPosition(position)
  return Math.hypot(end.x - start.x, end.y - start.y, end.z - start.z)
}

export function intersectsExpandedBox(playerBox, box, horizontal, vertical = horizontal) {
  return Math.abs(playerBox.center.x - box.center.x) < playerBox.extent.x + box.extent.x + horizontal &&
    Math.abs(playerBox.center.y - box.center.y) < playerBox.extent.y + box.extent.y + vertical &&
    Math.abs(playerBox.center.z - box.center.z) < playerBox.extent.z + box.extent.z + horizontal
}

export function isReflectedGhastKill(victimType, projectileType, cause) {
  return victimType === 'minecraft:ghast' && projectileType === 'minecraft:fireball' &&
    (cause === 'projectile' || cause === 'entityExplosion')
}

export const AUTOMATIC_CRITERIA = Object.freeze([
  'openInventory', 'mineWood', 'killCow', 'diamonds', 'blazeRod', 'diamondsToYou',
  'onARail', 'ghast', 'killWither',
  'killEnemy', 'snipeSkeleton', 'portal', 'theEnd', 'overpowered',
])
