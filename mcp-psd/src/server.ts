import express from 'express'
import path from 'node:path'
import fs from 'fs-extra'
import { fileURLToPath } from 'node:url'
import { generateProjectFromDesign } from './generators/nextTailwind'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

const app = express()
app.use(express.json({ limit: '10mb' }))

type Body = { designPath: string; outDir: string }

app.post('/photoshop-to-tailwind', async (req, res) => {
  const { designPath, outDir } = (req.body || {}) as Partial<Body>
  if (!designPath || !outDir) {
    return res.status(400).json({ error: 'Missing designPath or outDir' })
  }

  try {
    const cwd = process.cwd()
    const absDesign = path.resolve(cwd, designPath)
    const absOut = path.resolve(cwd, outDir)
    const assetsDir = path.resolve(path.dirname(absDesign), 'assets')

    if (!(await fs.pathExists(absDesign))) {
      return res.status(404).json({ error: `design.json not found: ${absDesign}` })
    }

    const raw = await fs.readFile(absDesign, 'utf8')
    const design = JSON.parse(raw)

    await generateProjectFromDesign({ design, assetsDir, outDir: absOut })

    return res.json({ ok: true, outDir: absOut })
  } catch (err: any) {
    console.error(err)
    return res.status(500).json({ error: err?.message || 'unknown error' })
  }
})

const PORT = process.env.PORT ? Number(process.env.PORT) : 8765

app.get('/healthz', (_req, res) => {
  res.json({ ok: true })
})

app.listen(PORT, () => {
  console.log(`[mcp-psd] listening on http://localhost:${PORT}`)
})

