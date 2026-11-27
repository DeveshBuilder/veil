import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

/**
 * Isolates runtime errors inside the redaction studio so the rest of the
 * landing page remains usable and the user can recover with one click.
 */
export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'Unexpected studio error',
    };
  }

  handleReset = () => {
    this.setState({ hasError: false, message: '' });
  };

  render() {
    if (this.state.hasError) {
      return (
        <section
          id="app"
          className="mx-auto max-w-[1200px] px-4 py-12 sm:px-6 sm:py-16"
        >
          <div className="glass-surface-elevated flex flex-col items-center justify-center gap-4 p-10 text-center">
            <div className="inline-flex h-12 w-12 items-center justify-center rounded-full border border-[#F472B6]/40 bg-[#F472B6]/10 text-[#F472B6]">
              <AlertTriangle size={22} aria-hidden="true" />
            </div>
            <h2 className="font-display text-2xl font-bold text-[#F8FAFC]">
              Redaction Studio encountered an error
            </h2>
            <p className="max-w-md font-mono text-xs text-[#94A3B8]">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={this.handleReset}
              className="btn-primary px-5 py-2.5 text-sm"
            >
              <RotateCcw size={15} aria-hidden="true" />
              <span>Reset Studio</span>
            </button>
          </div>
        </section>
      );
    }

    return this.props.children;
  }
}
