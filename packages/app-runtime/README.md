# App Runtime

Shared React bootstrap primitives for independently deployed Free4Talk applications.

## Responsibilities

- Mount an app with React Strict Mode.
- Require an explicit `#root` element and fail with a clear setup error if it is missing.
- Wrap the application in a reusable React error boundary.
- Render an accessible, generic recovery screen without exposing internal exception details.

## Usage

Each standalone app keeps ownership of its entry point, app component, styles and deployment output:

```tsx
import { mountApp } from '@free4talk/app-runtime';
import { App } from './App';
import '@free4talk/ui/styles.css';
import './styles.css';

mountApp(document.getElementById('root'), App);
```

Do not move app-specific routing, host integration, game state or styles into this package. It is deliberately limited to cross-app startup and fatal render recovery.
