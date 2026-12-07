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

export const AUTOMATIC_CRITERIA = Object.freeze([
  'killEnemy', 'snipeSkeleton', 'portal', 'theEnd', 'overpowered',
])
