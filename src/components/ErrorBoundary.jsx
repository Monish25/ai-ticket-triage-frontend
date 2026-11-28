import { Component } from "react";
import { RotateCw, TriangleAlert } from "lucide-react";

// Catches an error thrown while a screen renders, so one broken screen shows a message and a
// way out instead of a blank page. `resetKey` (the route) clears it when the person moves on.
export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { error: null, resetKey: props.resetKey };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  static getDerivedStateFromProps(props, state) {
    if (props.resetKey !== state.resetKey) return { error: null, resetKey: props.resetKey };
    return null;
  }

  componentDidCatch(error, info) {
    if (import.meta.env.DEV) console.error("[screen error]", error, info?.componentStack);
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <section role="alert" className="sheet mx-auto mt-10 max-w-lg p-6">
        <div className="flex items-start gap-3">
          <TriangleAlert size={20} className="mt-1 shrink-0 text-danger" aria-hidden="true" />
          <div>
            <h1 className="text-section font-semibold text-ink">This screen ran into a problem</h1>
            <p className="mt-1.5 text-body text-ink-2">
              Reload to try again, or go back to your home screen. If it keeps happening, tell the help desk team which screen it was.
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              <button type="button" onClick={() => window.location.reload()} className="stock stock--primary inline-flex h-9 items-center gap-1.5 rounded-ctl px-4 font-semibold">
                <RotateCw size={15} aria-hidden="true" />
                Reload
              </button>
              <a href="/" className="stock inline-flex h-9 items-center rounded-ctl px-4 font-semibold">Go to home</a>
            </div>
          </div>
        </div>
      </section>
    );
  }
}
