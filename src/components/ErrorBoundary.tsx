import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';
import { FIREBASE_CONSOLE_UPGRADE_URL } from '../lib/firebase';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
  isQuota: boolean;
  isPermission: boolean;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    message: '',
    isQuota: false,
    isPermission: false,
  };

  public static getDerivedStateFromError(error: Error): State {
    const raw = error?.message || 'An unexpected application error occurred.';
    let parsedMessage = raw;
    try {
      const obj = JSON.parse(raw) as { error?: string; operationType?: string; path?: string };
      if (obj && typeof obj.error === 'string') {
        parsedMessage = `${obj.error}${obj.operationType ? ` (${obj.operationType}` : ''}${obj.path ? ` on ${obj.path})` : obj.operationType ? ')' : ''}`;
      }
    } catch {
      // Plain error message
    }
    const lower = parsedMessage.toLowerCase();
    return {
      hasError: true,
      message: parsedMessage,
      isQuota: lower.includes('quota exceeded') || lower.includes('resource-exhausted'),
      isPermission: lower.includes('permission') || lower.includes('insufficient'),
    };
  }

  public componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('RelayVault ErrorBoundary caught error:', error, info);
  }

  private handleReset = (): void => {
    this.setState({ hasError: false, message: '', isQuota: false, isPermission: false });
    window.location.reload();
  };

  public render(): ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-[#0B1120] p-6">
        <div className="w-full max-w-lg bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-8">
          <div className="flex items-center gap-3 text-rose-600 dark:text-rose-400 mb-4">
            <AlertTriangle className="w-5 h-5 shrink-0" aria-hidden="true" />
            <h1 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
              {this.state.isQuota
                ? 'Daily Database Quota Reached'
                : this.state.isPermission
                  ? 'Access Verification Needed'
                  : 'Something went wrong'}
            </h1>
          </div>

          <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed mb-4">
            {this.state.isQuota
              ? 'Your Firestore free-tier daily quota has been exceeded. Quotas reset daily at midnight Pacific Time.'
              : this.state.isPermission
                ? 'Firestore rejected this request due to security rules or an unverified session. Try signing out and back in.'
                : 'RelayVault encountered a runtime error while loading your workspace.'}
          </p>

          <div className="p-3 bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 rounded-lg font-mono text-xs text-slate-700 dark:text-slate-300 break-words mb-6">
            {this.state.message}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={this.handleReset}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-teal-600 hover:bg-teal-700 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" aria-hidden="true" />
              Reload workspace
            </button>

            {this.state.isQuota && (
              <a
                href={FIREBASE_CONSOLE_UPGRADE_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="text-sm font-medium text-teal-700 dark:text-teal-400 hover:underline whitespace-nowrap shrink-0"
              >
                Open Firebase console
              </a>
            )}
          </div>
        </div>
      </div>
    );
  }
}
