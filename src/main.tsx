import {createRoot} from 'react-dom/client';
import {registerSW} from 'virtual:pwa-register';
import '@fontsource-variable/dm-sans';
import '@fontsource-variable/outfit';
import App from './App.tsx';
import './index.css';
import {isNativeApp, restoreSavedData} from './utils/platform';

async function start() {
  if (!isNativeApp) registerSW({immediate: true});
  await restoreSavedData();
  createRoot(document.getElementById('root')!).render(<App />);
}

void start();
