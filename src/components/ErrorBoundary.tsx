import { Component, ReactNode } from 'react';
import { Button, Result } from 'antd';

export class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) { return { error }; }
  render() {
    if (this.state.error) {
      return <Result status="error" title="Something broke on this page" subTitle={this.state.error.message}
        extra={<Button type="primary" onClick={() => this.setState({ error: null })}>Try again</Button>} />;
    }
    return this.props.children;
  }
}
