type Design = {
  sections: Array<{
    id: string
    children?: Array<any>
  }>
}

type BuiltComponents = {
  components: string[]
  files: Record<string, string> // relative path -> content
}

// Helpers
function twForFontSize(px?: number): string {
  if (!px) return ''
  if (px >= 48) return 'text-4xl md:text-6xl'
  if (px <= 20) return 'text-base md:text-lg'
  return 'text-xl md:text-2xl'
}

function twColor(hex?: string): string {
  if (!hex) return ''
  return `text-[${hex}]`
}

function pxToRounded(px?: number): number | null {
  if (!px && px !== 0) return null
  // simple rounding to nearest 4px for radius
  return Math.round((px as number) / 4) * 4
}

function pickFirst<T>(arr: T[] | undefined, pred: (x: T) => boolean): T | undefined {
  if (!arr) return undefined
  for (const x of arr) if (pred(x)) return x
  return undefined
}

export function buildComponentsFromDesign(design: Design): BuiltComponents {
  const files: Record<string, string> = {}
  const components: string[] = []

  const hero = design.sections?.find(s => s.id === 'hero')
  if (hero) {
    const heroTitle = pickFirst(hero.children, c => c.type === 'text' && /hero-title/.test(c.name || c.id || ''))
    const heroSub = pickFirst(hero.children, c => c.type === 'text' && /hero-sub/.test(c.name || c.id || ''))
    const heroImg = pickFirst(hero.children, c => c.type === 'image')

    const titleClass = [twForFontSize(heroTitle?.size), twColor(heroTitle?.color), 'font-bold'].filter(Boolean).join(' ')
    const subClass = [twForFontSize(heroSub?.size), twColor(heroSub?.color)].filter(Boolean).join(' ')

    const imgRadius = pxToRounded(heroImg?.radius) ?? 0
    const aspect = heroImg?.w && heroImg?.h ? `aspect-[${heroImg.w}/${heroImg.h}]` : 'aspect-video'
    const imgSrcBase = (heroImg?.src || '').replace(/^.*[\\/]/, '').replace(/\.png$/i, '')

    const code = `"use client";
import Image from "next/image";

export default function Hero() {
  return (
    <section className="py-24">
      <div className="container mx-auto px-6 grid md:grid-cols-2 gap-10 items-center">
        <div className="space-y-6">
          ${heroTitle ? `<h1 className="${titleClass}">${heroTitle.content ?? 'タイトル'}</h1>` : ''}
          ${heroSub ? `<p className="${subClass}">${heroSub.content ?? ''}</p>` : ''}
          {/* TODO: Button mapping */}
        </div>
        <div>
          ${heroImg ? `<div className="${aspect}">
            <Image src={"/${imgSrcBase}.webp"} alt={"hero"} fill className="object-cover rounded-[${imgRadius}px]"/>
          </div>` : ''}
        </div>
      </div>
    </section>
  )
}
`
    files['components/Hero.tsx'] = code
    components.push('Hero')
  }

  // Features (very simple MVP; no repeat detection beyond name)
  const features = design.sections?.find(s => s.id === 'features')
  if (features) {
    const code = `export default function Features() {
  return (
    <section className="py-20">
      <div className="container mx-auto px-6">
        <div className="grid md:grid-cols-3 gap-8">
          {[0,1,2].map(i => (
            <div key={i} className="p-6 rounded-2xl border bg-white/50">
              <h3 className="font-semibold text-xl mb-2">Feature {String(i+1)}</h3>
              <p className="text-slate-600">説明テキストのダミーです。</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
`
    files['components/Features.tsx'] = code
    components.push('Features')
  }

  const cta = design.sections?.find(s => s.id === 'cta')
  if (cta) {
    const code = `export default function CTA() {
  return (
    <section className="py-20">
      <div className="container mx-auto px-6 text-center">
        <h2 className="text-3xl md:text-4xl font-bold mb-4">今すぐはじめましょう</h2>
        <p className="text-slate-600 mb-6">短い説明文をここに。</p>
        <button className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-slate-900 text-white">申し込む</button>
      </div>
    </section>
  )
}
`
    files['components/CTA.tsx'] = code
    components.push('CTA')
  }

  const footer = design.sections?.find(s => s.id === 'footer')
  if (footer) {
    const code = `export default function Footer() {
  return (
    <footer className="py-16 border-t">
      <div className="container mx-auto px-6 text-sm text-slate-600">© ${new Date().getFullYear()} Your Company</div>
    </footer>
  )
}
`
    files['components/Footer.tsx'] = code
    components.push('Footer')
  }

  return { components, files }
}

export function buildAppFiles(input: { design: Design; components: string[] }): Record<string, string> {
  const imports = input.components.map(c => `import ${c} from "../components/${c}"`).join('\n')
  const used = input.components.map(c => `<${c} />`).join('\n        ')

  const page = `export default function Page() {
  return (
    <main className="min-h-dvh bg-white">
      ${used || '<div className="py-24 container">No sections found.</div>'}
    </main>
  )
}
`

  const pageFile = `${imports}\n\n${page}`

  const layout = `import type { Metadata } from "next"
import "./globals.css"

export const metadata: Metadata = {
  title: "LP",
  description: "Generated from Photoshop via MCP",
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ja">
      <body>{children}</body>
    </html>
  )
}
`

  const globals = `@tailwind base;\n@tailwind components;\n@tailwind utilities;\n\n:root {\n  color-scheme: light;\n}\nbody {\n  background: white;\n}\n.container {\n  max-width: 1120px;\n}`

  const tw = `import type { Config } from "tailwindcss"

export default {
  content: [
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {},
  },
  plugins: [],
} satisfies Config
`

  return {
    'app/page.tsx': pageFile,
    'app/layout.tsx': layout,
    'app/globals.css': globals,
    'tailwind.config.ts': tw,
    'postcss.config.js': `module.exports = { plugins: { tailwindcss: {}, autoprefixer: {}, }, }`,
    'package.json': JSON.stringify({
      name: 'lp-site',
      private: true,
      version: '0.0.0',
      scripts: {
        dev: 'next dev',
        build: 'next build',
        start: 'next start'
      },
      dependencies: {
        next: '14.2.7',
        react: '18.3.1',
        'react-dom': '18.3.1'
      },
      devDependencies: {
        tailwindcss: '^3.4.10',
        postcss: '^8.4.41',
        autoprefixer: '^10.4.20'
      }
    }, null, 2),
  }
}
