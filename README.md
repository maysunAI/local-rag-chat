# local-rag-chat

A desktop knowledge-chat app with two modes: **cloud API key mode** (Claude / OpenAI / Gemini) and a **fully offline local RAG mode** (Ollama + a hand-written retrieval pipeline — no LangChain, no framework, just plain JS). Built with Electron.

This is the hand-written twin of [`local-rag-chat-langchain`](https://github.com/maysunAI/local-rag-chat-langchain), which reimplements the same app using LangChain.js — built side by side to compare a from-scratch RAG pipeline against a framework-based one.

Part of my personal AI-assisted engineering practice — built with [Claude Code](https://claude.com/claude-code).

## What it does

- Point it at a folder of your own documents (`.txt` / `.md` / `.pdf`).
- It chunks the text, embeds each chunk locally with Ollama's `nomic-embed-text`, and stores the vectors in a simple JSON file.
- Ask a question → it does in-memory cosine-similarity search over the vectors → feeds the top matches + your question to a local LLM (`qwen3:8b` by default) → answers with the source file cited.
- Flip a switch and it works the same way against a cloud API key instead — same UI, same flow, no local model required.

## Requirements

- [Ollama](https://ollama.com/) installed and running
- Node.js + npm
- ~6GB free disk space for the local models (smaller/larger model options below)

```bash
# pick a model based on your hardware
ollama pull nomic-embed-text          # embedding model, required either way
ollama pull qwen3:8b                  # chat model — 16GB RAM / no dedicated GPU
# ollama pull phi4-mini               # lighter option — 8GB RAM or less
# ollama pull qwen3:32b               # if you have 12GB+ VRAM
```

## Setup

```bash
npm install
npm start
```

(or double-click `start.bat` on Windows)

## Architecture

| File | Role |
|------|------|
| `main.js` / `preload.js` / `renderer.js` | Electron main / preload / renderer processes |
| `lib/chunker.js` | Splits documents into chunks |
| `lib/fileReader.js` | Reads `.txt` / `.md` / `.pdf` files |
| `lib/vectorStore.js` | Local vector store — JSON file + in-memory cosine similarity search |
| `lib/ollama.js` | Wraps local Ollama calls |
| `lib/cloudApi.js` | Wraps cloud API key calls (Claude / OpenAI / Gemini) |

## Known limitations

- CPU-only inference by default — response speed depends on your hardware.
- Vector search is brute-force cosine similarity in memory — fine for a personal knowledge base (hundreds to low thousands of chunks), not built for large-scale data.

## License

MIT

---

## 日本語

Electronで作った、2つのモードを切り替えられるデスクトップ知識チャットアプリです：**クラウドAPIキーモード**（Claude / OpenAI / Gemini）と、**完全オフラインのローカルRAGモード**（Ollama + 自作の検索パイプライン、LangChainなどのフレームワークは使わず素のJSで実装）。

こちらは手書き実装版です。同じアプリをLangChain.jsで再実装したもう一つのバージョン（[`local-rag-chat-langchain`](https://github.com/maysunAI/local-rag-chat-langchain)）もあり、「自作パイプライン vs フレームワーク採用」を比較するために並行して作りました。

[Claude Code](https://claude.com/claude-code) を使った、私個人のAI協働開発の一部です。

### できること

- 自分のドキュメント（`.txt` / `.md` / `.pdf`）が入ったフォルダを指定します。
- テキストをチャンク分割し、Ollamaの`nomic-embed-text`でローカル埋め込みし、ベクトルをシンプルなJSONファイルに保存します。
- 質問すると、メモリ上でコサイン類似度検索を行い、上位のチャンク＋質問をローカルLLM（デフォルト`qwen3:8b`）に渡し、出典ファイルを明記した上で回答します。
- 切り替えるだけでクラウドAPIキーでも同じ流れで動作します（ローカルモデル不要）。

### 必要環境

- [Ollama](https://ollama.com/) がインストール済みで起動していること
- Node.js + npm
- ローカルモデル用に約6GBの空きディスク容量（上記に軽量/大型モデルの選択肢あり）

### セットアップ

```bash
npm install
npm start
```

（Windowsなら `start.bat` をダブルクリックでも可）

### 既知の制限

- デフォルトではCPU推論のみ——応答速度はハードウェア次第です。
- ベクトル検索はメモリ上の総当たりコサイン類似度——個人規模の知識ベース（数百〜数千チャンク）向けで、大規模データ向けではありません。

### ライセンス

MIT
