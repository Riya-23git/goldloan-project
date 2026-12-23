import React from "react";

/**
 * Catches render/lifecycle errors anywhere below it.
 *
 * Without this, any thrown error unmounts the whole React tree and the user
 * sees a completely blank page with no clue what happened — which is exactly
 * what makes these bugs so slow to diagnose. With it, the error, the component
 * stack, and a reload button are shown on screen and logged to the console.
 */
class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { error: null, info: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    // Keep the full stack in the console for copy/paste.
    console.error("💥 React render error:", error, info);
    this.setState({ info });
  }

  handleReset = () => {
    this.setState({ error: null, info: null });
  };

  render() {
    const { error, info } = this.state;
    if (!error) return this.props.children;

    return (
      <div
        style={{
          minHeight: "100vh",
          padding: "32px",
          fontFamily: "ui-monospace, Menlo, Consolas, monospace",
          background: "#FDF8EE",
          color: "#161821",
          overflow: "auto",
        }}
      >
        <div
          style={{
            maxWidth: 900,
            margin: "0 auto",
            background: "var(--ds-surface, #FFFFFF)",
            border: "1px solid #EAD299",
            borderRadius: 16,
            overflow: "hidden",
            boxShadow: "0 10px 30px -8px rgba(42,30,92,0.18)",
          }}
        >
          <div
            style={{
              padding: "14px 20px",
              background: "linear-gradient(135deg,#2A1E5C,#7B1E3A)",
              color: "#F5E9CC",
              fontWeight: 800,
              letterSpacing: "0.12em",
              textTransform: "uppercase",
              fontSize: 12,
            }}
          >
            Something broke on this screen
          </div>

          <div style={{ padding: 20 }}>
            <p style={{ margin: "0 0 12px", fontWeight: 700, color: "var(--ds-bad, #9B2226)" }}>
              {String(error?.message || error)}
            </p>

            {error?.stack && (
              <pre
                style={{
                  background: "#FBF3E2",
                  border: "1px solid #EAD9B4",
                  borderRadius: 10,
                  padding: 12,
                  fontSize: 11,
                  lineHeight: 1.5,
                  whiteSpace: "pre-wrap",
                  wordBreak: "break-word",
                  maxHeight: 240,
                  overflow: "auto",
                  margin: "0 0 12px",
                }}
              >
                {error.stack}
              </pre>
            )}

            {info?.componentStack && (
              <details style={{ marginBottom: 14 }}>
                <summary
                  style={{ cursor: "pointer", fontWeight: 700, fontSize: 12 }}
                >
                  Component stack
                </summary>
                <pre
                  style={{
                    background: "#F6F6F4",
                    borderRadius: 10,
                    padding: 12,
                    fontSize: 11,
                    lineHeight: 1.5,
                    whiteSpace: "pre-wrap",
                    maxHeight: 200,
                    overflow: "auto",
                  }}
                >
                  {info.componentStack}
                </pre>
              </details>
            )}

            <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
              <button
                onClick={this.handleReset}
                style={{
                  padding: "9px 18px",
                  borderRadius: 10,
                  border: "none",
                  cursor: "pointer",
                  fontWeight: 700,
                  color: "#3A2606",
                  background:
                    "linear-gradient(135deg,#F0C060 0%,#E3B04B 45%,#A9741A 100%)",
                }}
              >
                Try again
              </button>
              <button
                onClick={() => window.location.reload()}
                style={{
                  padding: "9px 18px",
                  borderRadius: 10,
                  border: "1px solid #d1d5db",
                  cursor: "pointer",
                  fontWeight: 700,
                  background: "var(--ds-surface, #FFFFFF)",
                  color: "#374151",
                }}
              >
                Reload page
              </button>
            </div>

            <p style={{ marginTop: 14, fontSize: 11, color: "#6b7280" }}>
              The full error is also in the browser console (F12).
            </p>
          </div>
        </div>
      </div>
    );
  }
}

export default ErrorBoundary;
