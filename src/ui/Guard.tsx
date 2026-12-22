import { Component, type ComponentChildren } from "preact";

type Props = { children: ComponentChildren; fallback?: ComponentChildren; onFault?: () => void };

/** Keeps a fault in one part of the screen from taking the rest of the app with it. */
export class Guard extends Component<Props, { fault: boolean }> {
  override state = { fault: false };
  static getDerivedStateFromError() {
    return { fault: true };
  }
  override componentDidCatch(error: unknown) {
    console.error(error);
    this.props.onFault?.();
  }
  render() {
    return this.state.fault ? (this.props.fallback ?? null) : this.props.children;
  }
}
