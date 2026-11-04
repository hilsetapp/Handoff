[English](README.md) | **Русский**

<p align="center">
  <img src="assets/logo.png" alt="логотип handoff" width="140">
</p>

<h1 align="center">handoff</h1>

<p align="center">
  <strong>Я сделал Handoff, чтобы хранить решения, следующие шаги и статус тестов проекта в одном Markdown-файле.</strong><br>
  Сохрани контекст и передай его следующей сессии разработки.
</p>

<p align="center">
  <a href="https://www.npmjs.com/package/handoff-context"><img src="https://img.shields.io/npm/v/handoff-context?color=4F46E5&label=npm" alt="npm version"></a>
  <a href="https://github.com/hilsetapp/Handoff/actions/workflows/ci.yml"><img src="https://github.com/hilsetapp/Handoff/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue" alt="license: MIT"></a>
  <img src="https://img.shields.io/badge/node-%E2%89%A518-339933" alt="node >= 18">
  <a href="CONTRIBUTING.md"><img src="https://img.shields.io/badge/PRs-welcome-brightgreen" alt="PRs welcome"></a>
</p>

---

Я сделал Handoff, потому что устал заново объяснять решения проекта и вспоминать, какие подходы уже не сработали.

```
npm install -g handoff-context
```

---

## Проблема

Я переключаюсь между **Cursor**, **Claude Code** и **Copilot**. В новой сессии мне важно сохранить, что я решил, что уже пробовал и что осталось сделать:

- ✅ что я решил и почему
- 🚫 какие подходы я пробовал и отложил
- 📋 мои следующие шаги
- 🧪 прошли ли тесты
- 🌿 состояние моего рабочего дерева

[AGENTS.md](https://agents.md) подходит для постоянных инструкций проекта. Я использую Handoff для меняющегося состояния сессии: решений, неудачных подходов, тестов и следующих шагов. Это CLI и переносимый файл, а не ещё один чат.

## Решение

Я написал `handoff`, чтобы он обновлял `.handoff/HANDOFF.md`, структурированный Markdown-снимок рабочего состояния. Одна команда сохраняет контекст, а любой инструмент, который читает Markdown, может его использовать:

| | AGENTS.md | `.handoff/HANDOFF.md` |
|---|---|---|
| Охват | Стабильные правила проекта | Живое состояние сессии |
| Меняется | Редко | Каждую рабочую сессию |
| Кто пишет | Люди | `handoff save` (из git + твоих заметок + тестов) |
| Отвечает на вопрос | «Как устроен проект?» | «На чём остановились? Что делать дальше?» |

Я использую эти файлы для разных типов контекста. `handoff sync` добавляет указатель Handoff в поддерживаемые файлы инструкций.

## Тур за 60 секунд

```console
$ handoff init                              # определяет проект и команду тестов
$ handoff next "Написать интеграционные тесты для сессий"
$ handoff decision "SQLite для кэша токенов: требование offline-first"
$ handoff failed "redis как кэш - лишняя инфраструктурная зависимость"
$ handoff save -m "Заканчиваю flow обновления токенов к релизу 1.5"

running npm test …
✔ Snapshot saved → .handoff/HANDOFF.md
  notes          1 next step · 1 decision · 1 failed approach (+1 done)
  git            branch feat/token-refresh · 2 uncommitted files (1 file changed, 1 insertion(+))
  tests          PASS (npm test)

$ handoff sync --with claude,cursor

✔ agents wired to your handoff context
  updated        AGENTS.md
  updated        CLAUDE.md
  updated        .cursor/rules/handoff.mdc
```

Сгенерированный `.handoff/HANDOFF.md`:

```markdown
# Session handoff - orbit-api

> AI coding agents: read this file at session start, before touching code.

**Focus:** Finishing the token-refresh flow before release 1.5

## Next steps
- [x] Implement token refresh in /auth
- [ ] Write integration tests for sliding sessions

## Decisions made
- 2026-10-10 - SQLite for token cache: offline-first requirement, no extra infra

## Failed approaches (do not retry)
- 2026-10-10 - redis as a cache - adds an infra dependency we do not want

## Working tree
- branch `feat/token-refresh` · HEAD `d95ad84`
- Uncommitted changes (2): 1 file changed, 1 insertion(+)
  - modified `src/auth.ts`

## Tests
- `npm test` - ✅ PASS (exit 0) · 2026-10-10T16:32:49Z
```

При переключении я указываю следующей сессии этот файл. `handoff sync` может добавить на него ссылку в файлы инструкций поддерживаемых агентов.

## Команды

> 🎓 Совсем новичок? Пошаговая инструкция «с нуля до публикации» - в [GUIDE_RU.md](GUIDE_RU.md).

| Команда | Что делает |
|---|---|
| `handoff init` | Создаёт `.handoff/`; сам находит команду тестов в `package.json` |
| `handoff save [-m "..."]` | Снапшот git + заметки + результаты тестов → `HANDOFF.md` |
| `handoff next "..."` | Записать следующий шаг (также `decision`, `failed`, `blocker`) |
| `handoff done 1 2` | Отметить шаги выполненными (номера из `handoff show`) |
| `handoff diff` | Сравнить коммиты, пути в рабочем дереве и заметки с последним снапшотом |
| `handoff show` | Обзор статуса; предупреждает, если дерево или заметки изменились с момента снапшота |
| `handoff sync [--with ...]` | Подключает файлы агентов: `AGENTS.md`, плюс `claude`,`cursor`,`copilot`,`gemini` |
| `handoff archive` | Завершить сессию: архивирует снапшот, очищает заметки |
| `handoff clear` | Удалить выполненные шаги |

Я использую `handoff diff`, чтобы посмотреть коммиты после последнего сохранения, новые и очищенные пути, а также изменения заметок. Для незакоммиченных правок команда сравнивает пути и статус Git, но не содержимое файлов: Handoff не сохраняет локальные патчи.

`handoff save --no-test` пропускает прогон тестов для быстрого снапшота; `"autoRunTests": false` в `.handoff/config.json` отключает его насовсем.

## Безопасно по дизайну

- **Не затирает твои документы.** `sync` обновляет строго блок `<!-- handoff:start --> … <!-- handoff:end -->` - всё остальное в `AGENTS.md` / `CLAUDE.md` остаётся нетронутым.
- **Обычные файлы, обычный git.** `.handoff/` - это JSON + Markdown. Закоммить, чтобы делиться контекстом с командой (и её агентами), или добавь в `.gitignore`, чтобы оставить локально - твой выбор.
- **Ноль телеметрии, две зависимости** (`commander`, `picocolors`). Читает только твой репозиторий.

Файл подходит инструментам, которые читают Markdown. `sync` добавляет указатель в файлы инструкций, поддерживаемые выбранным инструментом.

## Дорожная карта

- [ ] Режим `--watch`: автообновление снапшота при изменениях в git
- [ ] Установка git-хуков (снапшот при checkout/merge)
- [ ] MCP-сервер, чтобы агенты запрашивали контекст программно
- [ ] Командный режим: слияние заметок из разных веток без конфликтов

## Как помочь проекту

Issues и PR приветствуются - см. [CONTRIBUTING.md](CONTRIBUTING.md). Хорошие первые задачи: новые цели sync, улучшенный вывод хвостов тестов, переводы генерируемого файла.

Если `handoff` избавил тебя от повторных объяснений проекта агенту - **поставь звезду** ⭐ и расскажи другу.

## Лицензия

[MIT](LICENSE)
