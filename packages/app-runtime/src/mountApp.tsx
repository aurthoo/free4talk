import { StrictMode, createElement, type ComponentType } from 'react';
import { createRoot } from 'react-dom/client';
import { AppErrorBoundary } from './AppErrorBoundary';

export function mountApp(rootElement: HTMLElement | null, App: ComponentType) {
  if (!rootElement) {
    throw new Error('Application root element "#root" was not found.');
  }

  const root = createRoot(rootElement);
  root.render(
    createElement(
      StrictMode,
      null,
      createElement(AppErrorBoundary, null, createElement(App)),
    ),
  );

  return root;
}
