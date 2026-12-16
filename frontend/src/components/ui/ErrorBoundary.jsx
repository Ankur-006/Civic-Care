import React from 'react';
import { AlertTriangle, RefreshCw, Home } from 'lucide-react';

export class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error) {
    return {
      hasError: true,
      errorMessage: error?.message || 'An unexpected UI error occurred.',
    };
  }

  componentDidUpdate(prevProps) {
    if (this.state.hasError && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ hasError: false, errorMessage: '' });
    }
  }

  render() {
    if (this.state.hasError) {
      return (
        <div role="alert" className="max-w-xl mx-auto my-12 px-6 py-8 rounded-2xl border border-red-200 dark:border-red-900 bg-white dark:bg-slate-900 shadow-sm text-center space-y-4">
          <AlertTriangle className="w-10 h-10 text-red-500 mx-auto" />
          <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100">
            Something went wrong while displaying this view
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            {this.state.errorMessage}
          </p>
          <div className="flex flex-wrap justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => this.setState({ hasError: false, errorMessage: '' })}
              className="inline-flex items-center gap-1.5 bg-civic-600 hover:bg-civic-700 text-white px-4 py-2 rounded-xl text-sm font-semibold"
            >
              <RefreshCw className="w-4 h-4" /> Try Again
            </button>
            <a
              href="/"
              className="inline-flex items-center gap-1.5 border border-slate-300 dark:border-slate-700 px-4 py-2 rounded-xl text-sm font-semibold"
            >
              <Home className="w-4 h-4" /> Return Home
            </a>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
