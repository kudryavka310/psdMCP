import fs from 'fs-extra'
import sharp from 'sharp'

export async function convertPngToWebpOrCopy(srcPng: string, destWebp: string, destPngFallback: string) {
  try {
    await sharp(srcPng).webp({ quality: 88 }).toFile(destWebp)
    return destWebp
  } catch (e) {
    // fallback: copy png
    await fs.copy(srcPng, destPngFallback)
    return destPngFallback
  }
}

