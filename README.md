<div align="center">

<img src="build/icon.png" alt="GPT Manager Icon" width="96" height="96" />

# GPT Manager // ERIS Switchboard

**Менеджер аккаунтов ChatGPT и Codex CLI с трекингом реальных лимитов (5ч / 7д), переключением в 1 клик, шифрованием токенов и живым аниме-оператором Эрис.**

*Switch between multiple ChatGPT / OpenAI Codex CLI accounts in one click, monitor live 5-hour & 7-day rate limits, and let Eris keep your switchboard running.*

[![Release](https://img.shields.io/github/v/release/HappYDen-D/gpt-manager?style=for-the-badge&color=FF2A5F&label=RELEASE)](https://github.com/HappYDen-D/gpt-manager/releases/latest)
[![Platform](https://img.shields.io/badge/Windows-x64-C8FF2E?style=for-the-badge&logo=windows&logoColor=09090D)](https://github.com/HappYDen-D/gpt-manager/releases/latest)
[![License](https://img.shields.io/badge/License-MIT-252536?style=for-the-badge)](LICENSE)

</div>

---

![GPT Manager Preview](docs/preview.png)

---

## Зачем эта программа?

Когда активно работаешь с **OpenAI Codex CLI**, рано или поздно упираешься в 5-часовой или недельный лимит и приходится руками перелогиниваться между аккаунтами ChatGPT.

**GPT Manager** делает это за секунду — по аналогии с Antigravity Manager:
1. Добавляешь в программу все свои аккаунты ChatGPT (через OAuth, кнопку **Инкогнито**, Device Code или импорт `auth.json`).
2. Видишь **реальные остатки лимитов** (5-часовое окно, 7-дневный лимит, точное время сброса, тариф `Free` / `Plus` / `Pro` / `Team`, кредиты) по каждому аккаунту и обновляешь их одной кнопкой.
3. Когда текущий слот сгорел — жмёшь **«Поставить»** (или **«Свитч на лучший»** прямо из окна или системного трея), и Codex мгновенно переезжает на свежий аккаунт.

---

## Главные возможности

- **Живые лимиты без костылей:** читает квоты через нативный `codex app-server --stdio` (`account/rateLimits/read`) в изолированном `CODEX_HOME` — не сбивает текущую сессию, не ловит блокировки Cloudflare и сам обновляет истёкшие OAuth-токены.
- **Переключение Codex в 1 клик + «Свитч на лучший»:** атомарно обновляет `~/.codex/auth.json` (предварительно сохраняя свежие токены старого аккаунта обратно в хранилище) и при необходимости перезапускает `codex app-server daemon`.
- **Удобное добавление мультиаккаунтов:** при OAuth-авторизации программа перехватывает ссылку входа и даёт кнопку **«Открыть в Инкогнито (Edge/Chrome/Brave/Firefox)»**, чтобы браузер не логинил тебя повторно в старый аккаунт.
- **Системный трей Windows:** смотри остаток активного слота и переключай аккаунты прямо из трея, не открывая окно.
- **Privacy / Streamer Mode:** одна кнопка в шапке маскирует все email-адреса (`pi••••@example.com`) для скриншотов и демонстрации экрана.
- **Безопасность (Windows DPAPI):** все OAuth-токены хранятся локально в `%APPDATA%\GPT-Manager` и шифруются встроенным Windows DPAPI (`electron.safeStorage`). Никаких сторонних серверов и телеметрии.
- **Эрис (`ERIS // 09`):** живой интерактивный аниме-оператор с 6 состояниями (`welcome`, `idle`, `hyped`, `scanning`, `tease`, `burned`), 2.5D-параллаксом, реакцией на твои реальные лимиты, диалогами по клику и компактным режимом, если хочется просто сетку слотов.

<div align="center">
  <img src="docs/eris_expressions.png" alt="Eris Expressions" width="100%" />
</div>

---

## Установка и запуск (Windows)

### Готовая сборка (рекомендуется)
1. Перейди в раздел **[Releases](https://github.com/HappYDen-D/gpt-manager/releases/latest)**.
2. Скачай удобный вариант:
   - **`GPT-Manager-1.0.0-Portable.exe`** — просто запускай без установки;
   - **`GPT Manager Setup 1.0.0.exe`** — классический установщик с ярлыками.
3. Убедись, что у тебя установлен официальный [OpenAI Codex CLI](https://github.com/openai/codex) (`npm i -g @openai/codex`).
4. При первом запуске программа автоматически подхватит твой текущий аккаунт из `%USERPROFILE%\.codex\auth.json` и проверит его лимиты.

### Сборка из исходников
```bash
git clone https://github.com/HappYDen-D/gpt-manager.git
cd gpt-manager
npm install
npm run dev        # запуск в режиме разработки
npm test           # юнит-тесты (Vitest)
npm run build:exe  # сборка Portable + NSIS установщика в release/
```

---

## Как это работает под капотом

- **Изоляция:** при логине нового аккаунта и при обновлении квот запускается временный изолированный `CODEX_HOME` в системной temp-папке, которая сразу удаляется после завершения операции.
- **Атомарный свитч:** перед записью нового аккаунта в `~/.codex/auth.json` текущие токены активного аккаунта синхронизируются обратно в зашифрованный vault, затем новый `auth.json` пишется через временный файл и атомарный `rename`.
- **Стек:** Electron 35 · React 19 · TypeScript · Tailwind CSS v4 · Framer Motion · Zustand · Vitest.

---

## Лицензия

[MIT](LICENSE) — используй, форкай и кастомизируй свободно.
