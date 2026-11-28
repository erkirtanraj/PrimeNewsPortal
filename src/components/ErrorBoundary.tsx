import React from 'react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error?.message || 'An unexpected rendering error occurred.',
    };
  }

  componentDidCatch(error: Error) {
    console.error('Portal ErrorBoundary caught:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-[#F9F9F8] dark:bg-[#0B0E14] px-6">
          <div className="max-w-lg w-full border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#131823] p-8">
            <h1 className="font-editorial text-2xl font-bold text-neutral-900 dark:text-neutral-100">
              Something interrupted this page
            </h1>
            <p className="mt-3 text-sm text-neutral-600 dark:text-neutral-400 leading-relaxed">
              We logged the issue automatically. Reload to return to the latest news desk.
            </p>
            <button
              type="button"
              onClick={() => window.location.assign('/')}
              className="mt-6 px-5 py-2.5 text-sm font-semibold text-white bg-[#b91c1c] hover:bg-[#991b1b] transition-colors"
            >
              Return to Front Page
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
