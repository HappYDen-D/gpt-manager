<div align="center">

<img src="build/icon.png" alt="GPT Manager Icon" width="96" height="96" />

# GPT Manager // ERIS Switchboard

**Менеджер аккаунтов ChatGPT и OpenAI Codex CLI с трекингом реальных лимитов (5ч / 7д), переключением в 1 клик, глобальным хоткеем, шифрованием Windows DPAPI и живым интерактивным оператором Эрис.**

*Switch between multiple ChatGPT / OpenAI Codex CLI accounts in one click (or via global hotkey), monitor live 5-hour & 7-day rate limits, and experience a tactile Persona-inspired switchboard led by Eris.*

[![Release](https://img.shields.io/github/v/release/HappYDen-D/gpt-manager?style=for-the-badge&color=FF2A5F&label=RELEASE)](https://github.com/HappYDen-D/gpt-manager/releases/latest)
[![Platform](https://img.shields.io/badge/Windows-x64-C8FF2E?style=for-the-badge&logo=windows&logoColor=09090D)](https://github.com/HappYDen-D/gpt-manager/releases/latest)
[![License](https://img.shields.io/badge/License-MIT-252536?style=for-the-badge)](LICENSE)

</div>

---

![GPT Manager Main Dashboard](docs/preview.png)

---

## Зачем эта программа?

Когда активно работаешь с **OpenAI Codex CLI**, рано или поздно упираешься в 5-часовой или недельный лимит и приходится руками перелогиниваться между аккаунтами ChatGPT.

**GPT Manager** закрывает это в одно нажатие:
1. Добавляешь все свои аккаунты ChatGPT (через OAuth с кнопкой **Инкогнито**, Device Code или импорт `auth.json`).
2. Видишь **реальные остатки лимитов** (5-часовое окно, 7-дневный лимит, точное время сброса, тариф `Free` / `Plus` / `Pro` / `Team`, кредиты) и обновляешь их одной кнопкой.
3. Когда текущий слот сгорел — жмёшь **«Поставить»**, **«Свитч на лучший»**, выбираешь слот в системном трее или просто нажимаешь глобальный хоткей **`Ctrl+Alt+S`** прямо из терминала или IDE.

---

## Атмосфера и интерактивность

<div align="center">
  <table>
    <tr>
      <td width="50%">
        <img src="docs/preview_cutin.png" alt="Switch Cut-In" />
        <br /><sub><b>Persona-style Switch Cut-In</b> — динамичная врезка со звуком силового тумблера при переключении слота</sub>
      </td>
      <td width="50%">
        <img src="docs/preview_modal.png" alt="Access Gate Modal" />
        <br /><sub><b>ERIS Access Gate</b> — безопасный изолированный OAuth-вход + кнопка «Открыть в Инкогнито»</sub>
      </td>
    </tr>
  </table>
</div>

**Эрис (`ERIS // 09`)** встроена в механику всего интерфейса, а не просто висит картинкой сбоку:
- **8 полноразмерных реактивных поз** (`welcome`, `idle`, `hyped`, `ready_switch`, `flirt`, `scanning`, `tease`, `burned`) + **4 взрослых портрета** для модалок и подтверждений + **2 кинематографичных Cut-In баннера**.
- **Живые реакции на действия:** наводишь на карточку аккаунта — Эрис комментирует именно этот слот; наводишь на «Поставить» — тянется к рубильнику; включаешь Privacy Mode — переходит в «секретный» режим `flirt`; кликаешь по ней — отвечает с искрами и флирт-серией.
- **Живое дыхание, 2.5D-параллакс, реактивный эквалайзер и процедурный звук пульта** (Web Audio API, настраиваемая громкость и мгновенный Mute в шапке).
- Есть **Компактный режим** в шапке, если нужна просто чистая сетка аккаунтов.

<div align="center">
  <img src="docs/eris_expressions.png" alt="Eris 8 Reactive States" width="100%" />
</div>

---

## Главные возможности

- **Живые лимиты без костылей:** читает квоты через нативный `codex app-server --stdio` (`account/rateLimits/read`) в изолированной временной `CODEX_HOME` — не сбивает текущую сессию, не ловит Cloudflare-таймауты и автоматически сохраняет обновлённые токены обратно в хранилище.
- **Переключение Codex в 1 клик + «Свитч на лучший»:** атомарно обновляет `~/.codex/auth.json` (предварительно синхронизируя токены старого аккаунта) и при необходимости перезапускает `codex app-server daemon`.
- **Глобальный хоткей (`Ctrl+Alt+S`) + уведомления Windows:** свитч на самый свежий слот прямо из редактора кода или терминала, не открывая окно.
- **Вкладка «Флот и лог»:** суммарный заряд 5ч/7д по всем аккаунтам, таймер ближайшего сброса лимита и живая история переключений.
- **Удобство на каждый день:** закрепление слотов (Pin), цветные метки и заметки, копирование email по клику, подсказка разницы `+Δ%` относительно активного слота, поиск `Ctrl+K`, автозапуск с Windows, системный трей и Privacy Mode.
- **100% локальные шрифты и безопасность Windows DPAPI:** OAuth-токены шифруются через `electron.safeStorage` и никогда не покидают твой ПК.

---

## Установка и запуск (Windows)

### Готовая сборка (рекомендуется)
1. Перейди в раздел **[Releases](https://github.com/HappYDen-D/gpt-manager/releases/latest)**.
2. Скачай удобный вариант:
   - **`GPT-Manager-1.1.0-Portable.exe`** — просто запускай без установки;
   - **`GPT Manager Setup 1.1.0.exe`** — классический установщик с ярлыками и поддержкой автозапуска.
3. Убедись, что установлен [OpenAI Codex CLI](https://github.com/openai/codex) (`npm i -g @openai/codex`).
4. При первом запуске программа сама подхватит твой текущий аккаунт из `%USERPROFILE%\.codex\auth.json` и проверит его лимиты.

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

## Лицензия

[MIT](LICENSE) — используй, форкай и кастомизируй свободно.
