# MoneyDay — личный учёт доходов и расходов (PWA)

React + TypeScript + Vite + Tailwind + Dexie (IndexedDB). Работает офлайн, данные хранятся только на устройстве.

## Запуск
    npm install
    npm run dev      # разработка
    npm run build    # сборка в dist/

## Деплой на GitHub Pages
1. Создайте репозиторий и загрузите в него все файлы проекта (ветка `main`).
2. Settings → Pages → Source: **GitHub Actions**.
3. Дождитесь зелёной галочки во вкладке Actions.
4. Откройте `https://<username>.github.io/<repo-name>/` в Safari на iPhone → «Поделиться» → «На экран „Домой“».

## Облачная синхронизация (Supabase)
1. Создайте проект на supabase.com, выполните `supabase/schema.sql` в SQL Editor.
2. Authentication → Users → Add user (с галочкой Auto Confirm) для каждого члена семьи; в Sign In / Providers отключите регистрацию новых пользователей.
3. Впишите Project URL и anon (publishable) key в `src/config.ts`.
4. Закоммитьте изменения — сайт пересоберётся сам.
