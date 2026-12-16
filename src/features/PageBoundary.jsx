import { Component } from 'react'
import { Button } from '../components/ui'
import { Link } from 'react-router-dom'
export class PageBoundary extends Component {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  render() {
    if (!this.state.failed) return this.props.children
    return (
      <main className="adl wrap inner">
        <h1>This page couldn’t load.</h1>
        <Button onClick={() => window.location.reload()}>Try again</Button>
        <Link to="/">Back home</Link>
      </main>
    )
  }
}
