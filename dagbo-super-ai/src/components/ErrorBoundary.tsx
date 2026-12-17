import React from "react";

interface ErrorBoundaryProps {
  children: React.ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false, message: "" };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, message: error?.message || "An unexpected error occurred." };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error("DAGBO SUPER AI render error:", error, info.componentStack);
  }

  render() {
    if (this.state.hasError) {
      return (
        <main role="alert" style={{ minHeight: "100vh", display: "grid", placeItems: "center", padding: 24, background: "#080b0a", color: "#f5f7f6", fontFamily: "system-ui, sans-serif" }}>
          <section style={{ width: "min(100%, 520px)", padding: 28, border: "1px solid #26332d", borderRadius: 18, background: "#101613" }}>
            <p style={{ color: "#6ee7a8", fontWeight: 700, letterSpacing: ".12em", fontSize: 12 }}>DAGBO SUPER AI</p>
            <h1 style={{ margin: "8px 0", fontSize: 24 }}>Something went wrong</h1>
            <p style={{ color: "#aab7b0", lineHeight: 1.6 }}>{this.state.message}</p>
            <button onClick={() => window.location.reload()} style={{ marginTop: 12, border: 0, borderRadius: 10, padding: "12px 16px", background: "#6ee7a8", color: "#07110b", fontWeight: 700, cursor: "pointer" }}>Reload app</button>
          </section>
        </main>
      );
    }
    return this.props.children;
  }
}
