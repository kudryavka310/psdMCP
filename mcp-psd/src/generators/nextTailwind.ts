import path from 'node:path'
import fs from 'fs-extra'
import { convertPngToWebpOrCopy } from '../utils/webp'
import { buildAppFiles, buildComponentsFromDesign } from './templates'

type Design = {
  canvas?: { width: number; height: number }
  fonts?: Array<{ family: string; weights?: number[] }>
  sections: Array<{
    id: string
    bounds?: { x: number; y: number; w: number; h: number }
    children?: any[]
  }>
}

export async function generateProjectFromDesign(opts: {
  design: Design
  assetsDir: string
  outDir: string
}) {
  const { design, assetsDir, outDir } = opts
  // Ensure directories
  const appDir = path.join(outDir, 'app')
  const compsDir = path.join(outDir, 'components')
  const publicDir = path.join(outDir, 'public')
  await fs.ensureDir(appDir)
  await fs.ensureDir(compsDir)
  await fs.ensureDir(publicDir)

  // Convert all pngs in assetsDir to webp (fallback copy)
  if (await fs.pathExists(assetsDir)) {
    const files = await fs.readdir(assetsDir)
    for (const f of files) {
      if (!f.toLowerCase().endsWith('.png')) continue
      const src = path.join(assetsDir, f)
      const destBase = path.basename(f, path.extname(f))
      const destWebp = path.join(publicDir, `${destBase}.webp`)
      const destPng = path.join(publicDir, `${destBase}.png`)
      await convertPngToWebpOrCopy(src, destWebp, destPng)
    }
  }

  // Build components based on sections
  const compResults = buildComponentsFromDesign(design)
  for (const [relPath, content] of Object.entries(compResults.files)) {
    await fs.outputFile(path.join(outDir, relPath), content, 'utf8')
  }

  // Build app/layout/page/tailwind/globals
  const appFiles = buildAppFiles({ design, components: compResults.components })
  for (const [relPath, content] of Object.entries(appFiles)) {
    await fs.outputFile(path.join(outDir, relPath), content, 'utf8')
  }
}

