# 🛡️ Telegram Anti-Spam Bot

A professional-grade Telegram bot designed to keep groups clean from spam, malicious links, and unwanted content using automated filtering logic.

---

## ✨ Key Features

- **🚫 Automated Spam Detection**: Instant identification and removal of spam messages.
- **🔗 Smart Link Filtering**: Blocks unauthorized external links to prevent phishing.
- **👤 User Discipline**: Automated warning and banning system for persistent offenders.
- **⚡ High Performance**: Optimized for fast response times in busy groups.

---

## 🛠️ Tech Stack

- **Language**: [TypeScript](https://typescriptlang.org) — for rock-solid type safety.
- **Framework**: [Telegraf](https://js.org) — the most powerful Telegram Bot API library.
- **Runtime**: [Node.js](https://nodejs.org) — scalable server-side execution.

---

## 🚀 Installation & Setup

1️ Сlone the Repository
git clone https://github.com
cd telegram-anti-spam-bot

2️⃣ Install Dependencies
npm install

3️⃣ Configure Environment
Create a .env file in the root directory and paste your token:
BOT_TOKEN=your_telegram_bot_token_here

4️⃣ Build & Launch

npm run build
npm start

📂 Project Architecture
src/ — 🧠 Core logic, middleware, and message handlers.
data/ — 📦 Local database and configuration files.
dist/ — 🏗️ Compiled JavaScript (production-ready code).
tsconfig.json — ⚙️ TypeScript compiler settings.
