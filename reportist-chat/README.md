# Reportist Chat

A lightweight Toss-design-style web chat app for talking with OpenRouter's latest free (:free) AI models.

## ✨ Key features

1. **Live integration with 17 free OpenRouter models**:
   - `recursive/flint-v1.0:free`, `xingchen-agi/xing4.0-29b-a4b:free`, `nvidia/nemotron-3.5-super-vl:free`, etc.
   - The model picker popup shows at a glance the **release date (N days ago)**, **intelligence/architecture tier (MoE, flagship, multimodal)**, **parameter count (120B/12B, etc.)**, and **context window (256K, 1M)**.
2. **Per-level reasoning effort setting**:
   - `기본 (none)` Default, `낮음 (low)` Low, `중간 (medium)` Medium, `높음 (high)` High, `엑스트라 (extra)` Extra, `최대 (max)` Max
   - Switch instantly with the segmented control at the top.
3. **Real-time streaming with a separate reasoning/thinking view**:
   - Watch the model's thought process live in a collapsible accordion.
   - Answer text supports Markdown syntax highlighting and one-click code copy.
4. **Conversation session management**:
   - Persisted in localStorage, with support for creating/deleting conversations.
5. **Toss design guide applied**:
   - Pretendard font, `#3182f6` accent color, soft shadows, friendly polite "haeyo-che" copy.

## 🚀 How to run

### 1. Run the AI gateway
```bash
cd ../reportist-ai-gateway
bun run dev # http://localhost:3000
```

### 2. Run the chat frontend
```bash
cd reportist-chat
bun run dev # http://localhost:5174
```
Open `http://localhost:5174` in your browser to start chatting right away.
