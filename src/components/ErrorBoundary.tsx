import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    let readable = 'An unexpected error interrupted your notebook.';
    try {
      const parsed = JSON.parse(error.message) as { error?: string };
      if (parsed?.error) {
        if (parsed.error.includes('Quota exceeded')) {
          readable =
            'Daily database quota has been reached. Your entries are safe and quota resets at midnight Pacific.';
        } else if (parsed.error.includes('Missing or insufficient permissions')) {
          readable =
            'Your session could not verify database permissions. Please sign out and sign back in.';
        } else {
          readable = parsed.error;
        }
      }
    } catch {
      if (error.message) {
        readable = error.message;
      }
    }
    return { hasError: true, message: readable };
  }

  componentDidCatch(error: Error) {
    console.error('Application ErrorBoundary caught:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#F3EBD8] text-[#261C15] flex items-center justify-center px-6">
          <div className="max-w-lg w-full vintage-folio p-8">
            <p className="tabular-meta text-xs text-[#7C2D26] mb-2">Commonplace · Recovery</p>
            <h1 className="font-editorial text-2xl font-semibold text-[#261C15] mb-3">
              Something interrupted your session
            </h1>
            <p className="text-sm text-[#433529] leading-relaxed mb-6">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="btn-letterpress px-4 py-2 text-sm font-medium"
            >
              Reload notebook
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
