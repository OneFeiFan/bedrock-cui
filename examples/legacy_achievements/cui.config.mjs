import { defineConfig } from 'bedrock-cui'
import achievements from './ui/achievements.screen.mjs'

export default defineConfig({
  namespace: 'legacy_achievements',
  screens: [achievements],
  textures: ['res'],
  preview: { viewport: [400, 280] },
})
