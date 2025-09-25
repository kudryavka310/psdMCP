# Photoshop → MCP → Next.js/Tailwind LP 自動生成

本リポジトリは、Photoshop(PSD)からレイヤ情報と画像アセットを抽出し、MCPサーバ経由で Next.js(App Router) + Tailwind CSS のLP骨格コードを自動生成する最小実装です。

- PSDのレイヤ命名規約に沿って `design.json` と画像(PNG)を書き出し
- MCPサーバのAPIに `design.json` を渡して LP プロジェクトを生成
- 生成結果は `lp-site/` に配置され、そのまま `next dev` で起動可能

詳細仕様は「仕様書.md」を参照してください。

---

## 目次

- 概要
- ディレクトリ構成
- 必要条件
- セットアップ（MCPサーバ）
- Photoshop からの書き出し
- コード生成の実行
- 生成物の構成と起動
- design.json の簡易スキーマ
- レイヤ命名規約（抜粋）
- トラブルシューティング
- 開発者向けメモ

---

## 概要

1. Photoshopで用意したPSDから、スクリプトで `export/design.json` と `export/assets/*.png` を生成
2. MCPサーバの `POST /photoshop-to-tailwind` に `designPath` と `outDir` を渡す
3. LP雛形（Next.js + Tailwind）とコンポーネント群を `outDir` に生成
4. `lp-site/` に移動して依存をインストールし、`npm run dev` で起動

---

## ディレクトリ構成

```
project-root/
├─ photoshop/
│  └─ export-psd-to-json.jsx        # Photoshop用スクリプト(JSX; MVP)
├─ mcp-psd/
│  ├─ package.json
│  ├─ tsconfig.json
│  └─ src/
│     ├─ server.ts                  # Express サーバ
│     ├─ generators/
│     │  ├─ nextTailwind.ts         # 生成フロー本体
│     │  └─ templates.ts            # コンポーネント/アプリのテンプレ生成
│     └─ utils/
│        └─ webp.ts                 # PNG→WebP変換(Sharp)/フォールバック
├─ export/                           # Photoshopスクリプトの出力先
│  ├─ design.json
│  └─ assets/*.png
└─ lp-site/                          # 生成されるNext.jsプロジェクト
   ├─ app/
   ├─ components/
   ├─ public/
   └─ tailwind.config.ts
```

---

## 必要条件

- Node.js 18+（推奨: 20+）
- npm 9+（またはpnpm/yarnでも可）
- Photoshop（ExtendScript(JSX)が動作する環境）

> 画像変換に `sharp` を使用します。環境によってはビルドが必要になることがあります。

---

## セットアップ（MCPサーバ）

```
cd mcp-psd
npm i
npm run dev   # http://localhost:8765 で待受
```

- ヘルスチェック: `GET http://localhost:8765/healthz` → `{ ok: true }`

---

## Photoshop からの書き出し

1. PhotoshopでPSDを開く
2. メニュー: ファイル > スクリプト > 参照… から `photoshop/export-psd-to-json.jsx` を実行
3. リポジトリ直下に `export/` が作成され、以下が出力されます
   - `export/design.json`
   - `export/assets/*.png`

> JSXはMVP実装です。高度なスタイルやフォント詳細は簡略化されています。

---

## コード生成の実行

MCPサーバ起動後、プロジェクトルートで下記を実行します。

```
curl -X POST http://localhost:8765/photoshop-to-tailwind \
  -H 'Content-Type: application/json' \
  -d '{"designPath":"./export/design.json","outDir":"./lp-site"}'
```

- 入力: `designPath` に JSON のパス、`outDir` に出力ディレクトリ
- 出力: `lp-site/` 以下に App Router + Tailwind の最小構成を生成
- 画像: `export/assets/*.png` は `lp-site/public/*.webp` へ変換（失敗時はPNGコピー）

---

## 生成物の構成と起動

生成後、`lp-site/` に移動して依存を導入します。

```
cd lp-site
npm i
npm run dev   # http://localhost:3000
```

主なファイル:

- `app/page.tsx` … 生成されたセクションコンポーネントを読み込み
- `app/layout.tsx` … メタデータと `globals.css` を適用
- `app/globals.css` … Tailwind初期化
- `tailwind.config.ts` … `content` に `./app/**/*`, `./components/**/*`
- `components/Hero.tsx` ほか … `sections` に応じて生成
- `public/*.webp` … アセット変換結果

---

## design.json の簡易スキーマ（MVP）

```json
{
  "canvas": { "width": 1440, "height": 4000 },
  "fonts": [{ "family": "Noto Sans JP", "weights": [400,600,700] }],
  "sections": [
    {
      "id": "hero",
      "bounds": { "x": 0, "y": 0, "w": 1440, "h": 800 },
      "children": [
        { "type": "text", "name": "hero-title", "content": "キャッチコピー", "font": "Noto Sans JP", "size": 56, "weight": 700, "color": "#0F172A", "x": 120, "y": 180 },
        { "type": "text", "name": "hero-sub",   "content": "短い説明文", "font": "Noto Sans JP", "size": 18,  "weight": 400, "color": "#334155", "x": 120, "y": 260 },
        { "type": "button", "name": "btn-primary:cta", "label": "今すぐ申し込む", "x": 120, "y": 320, "variant": "primary" },
        { "type": "image", "name": "hero-bg", "src": "assets/hero-bg.png", "x": 780, "y": 80, "w": 540, "h": 405, "fit": "cover", "radius": 24 }
      ]
    }
  ]
}
```

必須:
- `canvas.width/height`
- `sections[].id`
- `sections[].children[].type` in {`text`, `image`, `button`, `repeat`}

---

## レイヤ命名規約（抜粋）

- セクション: `section:hero`, `section:features`, `section:cta`, `section:footer`
- テキスト: `text:hero-title`, `text:hero-sub`, `text:feature-title`
- 画像: `img:hero-bg`, `img:feature-1`
- ボタン: `btn:primary:*` / `btn:secondary:*`
- 繰り返し: `repeat:feature-card`（子要素に `text:title`, `text:desc`, `img:icon` 等）

> 命名はマッピング精度に直結します。最小限でも `section:*` と `text:*`/`img:*` を推奨。

---

## トラブルシューティング

- ポート競合: `PORT=9000 npm run dev` などで回避（`mcp-psd`）
- sharpのビルド失敗: Nodeのバージョンを確認し、`npm rebuild sharp` を試す
- 画像が表示されない: `public/*.webp` が存在するか、パスが `/<basename>.webp` になっているか確認
- Tailwindが効かない: `tailwind.config.ts` の `content` に `./app/**/*` と `./components/**/*` が含まれているか確認
- `design.json` が見つからない: `POST` の `designPath` がプロジェクトルートからの相対/絶対で正しいか確認

---

## 開発者向けメモ

- エンドポイント: `mcp-psd/src/server.ts` (`POST /photoshop-to-tailwind`)
- 生成フロー: `mcp-psd/src/generators/nextTailwind.ts`
- テンプレ: `mcp-psd/src/generators/templates.ts`
- 画像変換: `mcp-psd/src/utils/webp.ts`

拡張アイデア:
- `repeat:*` の自動反復生成の強化
- フォント/行間/色のTailwindトークン化、丸め規則の導入
- UXP(モダンAPI)によるPhotoshopスクリプト実装

---

## ライセンス

プロジェクト内コードのライセンスは、必要に応じて追って明記予定です。

