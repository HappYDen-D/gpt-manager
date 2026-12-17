<div align="center">

<img src="build/icon.png" alt="GPT Manager Icon" width="96" height="96" />

# GPT Manager // SEREN & MIRA Switchboard

**Десктопный менеджер аккаунтов ChatGPT и OpenAI Codex CLI: реальные лимиты (5ч / 7д), переключение в 1 клик, глобальный хоткей, шифрование Windows DPAPI и две переключаемые напарницы пульта — Серен и Мира.**

*Manage multiple ChatGPT / OpenAI Codex CLI accounts in one place, track live 5-hour & 7-day rate limits, switch in one click (or via global hotkey), and pick your operator: Seren or Mira.*

[![Release](https://img.shields.io/github/v/release/HappYDen-D/gpt-manager?style=for-the-badge&color=38F2D6&label=RELEASE)](https://github.com/HappYDen-D/gpt-manager/releases/latest)
[![Platform](https://img.shields.io/badge/Windows-x64-FF3B6B?style=for-the-badge&logo=windows&logoColor=white)](https://github.com/HappYDen-D/gpt-manager/releases/latest)
[![License](https://img.shields.io/badge/License-MIT-252536?style=for-the-badge)](LICENSE)

</div>

---

![GPT Manager — Seren Mode](docs/preview.png)

---

## Зачем эта программа?

Когда плотно работаешь с **OpenAI Codex CLI**, 5-часовое или недельное окно рано или поздно заканчивается — и приходится вручную разлогиниваться и менять аккаунты.

**GPT Manager** делает это за секунду:
1. Добавляешь все свои аккаунты ChatGPT (через OAuth с кнопкой **Инкогнито**, Device Code или импорт `auth.json`).
2. Видишь **реальные остатки лимитов** (5-часовое окно, 7-дневный лимит, точный таймер сброса, тариф `Free` / `Plus` / `Pro` / `Team`, кредиты) и обновляешь их одной кнопкой.
3. Когда текущий слот выжжен — жмёшь **«Поставить»**, **«Свитч на лучший»**, выбираешь аккаунт из системного трея или нажимаешь глобальный хоткей **`Ctrl+Alt+S`** прямо из IDE или терминала.

---

## Две напарницы пульта: Серен ⇄ Мира

Переключаются в один клик прямо на сцене — вместе с героиней меняется **вся цветовая атмосфера приложения, все реплики, модалки и Cut-In при переключении**:

- **Серен (`SEREN // 01`)** — спокойная ночная эльфийка с тёплой кружкой кофе и сухим ироничным юмором. Палитра: обсидиан + ледяная мята `#38F2D6`.
- **Мира (`MIRA // 02`)** — энергичная техно-приколистка с красными очками и брелоком-котом. Палитра: обсидиан + малина `#FF3B6B` + лайм `#C8FF2E`.

<div align="center">
  <table>
    <tr>
      <td width="50%">
        <img src="docs/preview_mira.png" alt="Mira Mode" />
        <br /><sub><b>Переключение на Миру</b> — мгновенная смена темы, характера и всех реакций</sub>
      </td>
      <td width="50%">
        <img src="docs/preview_cutin.png" alt="Switch Cut-In" />
        <br /><sub><b>Persona-style Switch Cut-In</b> — свой баннер у каждой напарницы + звук силового тумблера</sub>
      </td>
    </tr>
  </table>
</div>

Обе реагируют на твои действия в реальном времени (наведение на карточки слотов, кнопку свитча, Privacy Mode, удаление, обновление квот):

<div align="center">
  <img src="docs/companions_showcase.png" alt="Seren and Mira Expressions" width="100%" />
</div>

---

## Главные возможности

- **Живые лимиты и сбросы (Reset Credits) без костылей:** опрос через нативный `codex app-server --stdio` (`account/rateLimits/read`) в изолированной временной `CODEX_HOME` — показывает 5ч/7д квоты, количество доступных сбросов лимита (`↻ ×N`) и позволяет применить сброс прямо с карточки в 2 клика (`account/rateLimitResetCredit/consume`).
- **Режим Split (`APP` / `CLI`):** держи один аккаунт в десктопном **Codex App** (оркестрант), а второй — для терминального `codex` / `codex exec` в CMD/PowerShell (исполнители), с независимым `config.toml` и мгновенным переключением CLI-слота без рестарта Codex App. Самоотключающийся Named-Pipe shim работает **только пока GPT Manager запущен** — при закрытии или удалении программы `codex` мгновенно возвращается на обычный `~/.codex`.
- **Переключение Codex в 1 клик + «Свитч на лучший»:** атомарная запись `~/.codex/auth.json` (с предварительной синхронизацией токенов старого слота), автоматический мягкий перезапуск десктопного **Codex App** (`OpenAI.Codex`) и опциональный рестарт `codex app-server daemon` — новый аккаунт подхватывается сразу без ручного перезапуска.
- **Обновление в 1 клик прямо из приложения:** один раз при запуске тихо проверяет последний релиз на GitHub (без спама); при выходе новой версии появляется кнопка `ОБНОВА vX.Y.Z` с окном изменений, прогресс-баром скачивания и автоматической заменой `Portable.exe` (или запуском `Setup.exe`).
- **Удобный вход для мультиаккаунтов:** встроенный OAuth + кнопка **«Открыть в Инкогнито (Edge/Chrome/Brave/Firefox)»**, Device Auth и импорт `auth.json`.
- **Глобальный хоткей (`Ctrl+Alt+S`) + уведомления Windows:** переключение на самый свежий слот прямо из редактора кода.
- **Вкладка «Флот и лог»:** суммарный 5ч/7д заряд всех аккаунтов, таймер ближайшего сброса лимита и живая история переключений.
- **Комфорт каждый день:** закрепление слотов (Pin), заметки и цвета, копирование email по клику, дельта `+Δ%`, тактические звуки пульта (Web Audio API с Mute и громкостью), Privacy Mode, Compact Mode, автозапуск с Windows, системный трей и 100% локальные шрифты.
- **Безопасность Windows DPAPI:** все OAuth-токены хранятся только локально в `%APPDATA%\GPT-Manager` и шифруются встроенным `electron.safeStorage`.

---

## Установка и запуск (Windows)

### Готовая сборка (рекомендуется)
1. Перейди в **[Releases](https://github.com/HappYDen-D/gpt-manager/releases/latest)**.
2. Скачай удобный вариант:
   - **`GPT-Manager-2.4.0-Portable.exe`** — портативная версия, запускай без установки;
   - **`GPT-Manager-2.4.0-Setup.exe`** — классический установщик с ярлыками и автозапуском.
3. Убедись, что установлен [OpenAI Codex CLI](https://github.com/openai/codex) (`npm i -g @openai/codex`).
4. При первом запуске программа сама подхватит твой текущий аккаунт из `%USERPROFILE%\.codex\auth.json` и проверит его квоты.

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

[MIT](LICENSE)
