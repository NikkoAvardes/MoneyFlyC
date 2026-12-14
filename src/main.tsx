import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { initDb } from './db';
import './index.css';

class AppErrorBoundary extends React.Component<
  React.PropsWithChildren,
  { hasError: boolean }
> {
  state = { hasError: false };

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error: Error) {
    console.error('Не удалось запустить приложение', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <main className="grid min-h-[100dvh] place-items-center bg-bg p-6 text-center text-ink">
          <div>
            <h1 className="text-xl font-bold">Не удалось загрузить данные</h1>
            <p className="mt-2 text-muted">
              Проверьте, что браузеру разрешено локальное хранилище, и обновите страницу.
            </p>
            <button
              className="mt-5 rounded-xl bg-head px-5 py-3 font-semibold text-white"
              onClick={() => window.location.reload()}
            >
              Обновить страницу
            </button>
          </div>
        </main>
      );
    }

    return this.props.children;
  }
}

initDb().catch((error) => console.error('Не удалось инициализировать базу данных', error));

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <AppErrorBoundary>
      <App />
    </AppErrorBoundary>
  </React.StrictMode>,
);
