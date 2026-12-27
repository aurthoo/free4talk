import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

function resolveBasePath(value: string | undefined): string {
  const candidate = value?.trim() ?? '';
  if (!candidate || candidate === '/') return '/';
  if (!candidate.startsWith('/') || candidate.startsWith('//') || /[?#\\]/.test(candidate)) {
    throw new Error('VITE_APP_BASE_PATH must be a root-relative path without query, fragment, or backslash.');
  }
  const segments = candidate.split('/').filter(Boolean);
  if (segments.some((segment) => segment === '.' || segment === '..')) {
    throw new Error('VITE_APP_BASE_PATH cannot contain dot segments.');
  }
  return `/${segments.join('/')}/`;
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_');
  return {
    base: resolveBasePath(env.VITE_APP_BASE_PATH),
    plugins: [react(), tailwindcss()],
    server: { host: '0.0.0.0', port: 4175, strictPort: true },
    preview: { host: '0.0.0.0', port: 4275, strictPort: true },
    build: { target: 'es2022', sourcemap: true, outDir: 'dist', emptyOutDir: true },
  };
});
