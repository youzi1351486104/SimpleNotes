import { useEffect, useState } from 'react';
import { jianji } from './bridge';
import { FloatingShell } from './components/FloatingShell';
import { MainWindow } from './components/MainWindow';
import { SettingsView } from './components/SettingsView';
import { TrashView } from './components/TrashView';

function route(): string {
  return window.location.hash.replace(/^#/, '') || '/main';
}

export function App() {
  const [current, setCurrent] = useState(route);

  useEffect(() => {
    const onHashChange = () => setCurrent(route());
    window.addEventListener('hashchange', onHashChange);
    const cleanupRoute = jianji.events?.onRouteChange?.((nextRoute) => {
      window.location.hash = nextRoute;
      setCurrent(nextRoute);
    });
    return () => {
      window.removeEventListener('hashchange', onHashChange);
      cleanupRoute?.();
    };
  }, []);

  if (current === '/floating') return <FloatingShell />;
  if (current === '/settings') return <SettingsView />;
  if (current === '/trash') return <TrashView />;
  return <MainWindow />;
}
