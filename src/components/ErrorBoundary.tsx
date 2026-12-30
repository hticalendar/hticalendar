import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';
import { getFirestoreUpgradeUrl, isQuotaExceededError, type FirestoreErrorInfo } from '../lib/firebase';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  errorMessage: string;
  parsedInfo: FirestoreErrorInfo | null;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    errorMessage: '',
    parsedInfo: null,
  };

  public static getDerivedStateFromError(error: Error): State {
    let parsedInfo: FirestoreErrorInfo | null = null;
    try {
      const candidate = JSON.parse(error.message) as FirestoreErrorInfo;
      if (candidate && candidate.operationType && candidate.error) {
        parsedInfo = candidate;
      }
    } catch {
      parsedInfo = null;
    }

    return {
      hasError: true,
      errorMessage: parsedInfo?.error || error.message || 'An unexpected error occurred.',
      parsedInfo,
    };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Uncaught error:', error, errorInfo);
  }

  private handleReload = () => {
    this.setState({ hasError: false, errorMessage: '', parsedInfo: null });
    window.location.reload();
  };

  public render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const quotaHit = isQuotaExceededError(this.state.errorMessage);
    const permissionDenied =
      this.state.errorMessage.toLowerCase().includes('permission') ||
      this.state.errorMessage.toLowerCase().includes('insufficient');

    return (
      <div className="min-h-screen bg-[#F6F7F9] flex items-center justify-center p-6">
        <div className="max-w-lg w-full bg-white border border-[#E2E6EC] rounded-xl p-8">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-lg bg-[#FEF2F2] border border-[#F5C2C4] flex items-center justify-center shrink-0">
              <AlertTriangle className="w-5 h-5 text-[#D92228]" />
            </div>
            <div className="min-w-0">
              <h1 className="font-display text-lg font-semibold text-[#181E2E]">
                {quotaHit
                  ? 'Daily database quota reached'
                  : permissionDenied
                  ? 'Access restricted'
                  : 'Unable to load clinic schedule'}
              </h1>
              <p className="mt-2 text-sm text-[#586276] leading-relaxed">
                {quotaHit
                  ? 'Your Firestore free-tier daily quota has been exceeded. Usage resets at midnight Pacific Time.'
                  : permissionDenied
                  ? 'Your account does not currently have permission for this action. Contact the clinic administrator if you expect access.'
                  : this.state.errorMessage}
              </p>
              {quotaHit && (
                <a
                  href={getFirestoreUpgradeUrl()}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-block mt-3 text-sm font-medium text-[#232C8A] underline underline-offset-4 hover:text-[#1A226F]"
                >
                  Open Firebase database usage
                </a>
              )}
              {this.state.parsedInfo && (
                <div className="mt-4 p-3 bg-[#F6F7F9] border border-[#E2E6EC] rounded-lg text-xs font-mono text-[#586276] break-all">
                  <div>Operation: {this.state.parsedInfo.operationType}</div>
                  {this.state.parsedInfo.path && <div>Path: {this.state.parsedInfo.path}</div>}
                  {this.state.parsedInfo.authInfo.email && (
                    <div>Account: {this.state.parsedInfo.authInfo.email}</div>
                  )}
                </div>
              )}
              <button
                type="button"
                onClick={this.handleReload}
                className="mt-6 inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#232C8A] hover:bg-[#1A226F] rounded-lg transition-colors whitespace-nowrap"
              >
                <RotateCcw className="w-4 h-4" />
                Reload Calendar
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }
}
