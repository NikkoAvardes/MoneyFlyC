import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { initDb } from './db';
import './index.css';

initDb()
  .catch(console.error)
  .finally(() => {
    ReactDOM.createRoot(document.getElementById('root')!).render(
      <React.StrictMode><App /></React.StrictMode>,
    );
  });
