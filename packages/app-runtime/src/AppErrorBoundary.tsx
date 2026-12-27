import { Component, type ErrorInfo, type ReactNode } from 'react';

export interface AppErrorBoundaryProps {
  children: ReactNode;
}

interface AppErrorBoundaryState {
  hasError: boolean;
}

export function AppErrorFallback() {
  return (
    <main role="alert" aria-live="assertive" className="app-error-fallback">
      <h1>Something went wrong</h1>
      <p>The application could not continue. Reload to try again.</p>
      <button type="button" onClick={() => window.location.reload()}>
        Reload application
      </button>
    </main>
  );
}

export class AppErrorBoundary extends Component<
  AppErrorBoundaryProps,
  AppErrorBoundaryState
> {
  override state: AppErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): AppErrorBoundaryState {
    return { hasError: true };
  }

  override componentDidCatch(_error: Error, _errorInfo: ErrorInfo): void {
    // The fallback intentionally avoids rendering internal error details to users.
  }

  override render() {
    if (this.state.hasError) {
      return <AppErrorFallback />;
    }

    return this.props.children;
  }
}
