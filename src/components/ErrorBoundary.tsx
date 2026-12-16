import { Component, type ReactNode } from 'react'
import { exportJson, resetAll } from '../lib/store'

/** 예상 못 한 오류가 나도 흰 화면 대신 백업/초기화를 할 수 있게 */
export class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null }

  static getDerivedStateFromError(error: Error) {
    return { error }
  }

  render() {
    if (!this.state.error) return this.props.children
    const backup = () => {
      const a = document.createElement('a')
      a.href = URL.createObjectURL(new Blob([exportJson()], { type: 'application/json' }))
      a.download = '보카탐라-진도-백업.json'
      a.click()
    }
    return (
      <div className="empty" style={{ paddingTop: 80 }}>
        <h2>앗, 문제가 생겼어요</h2>
        <p>새로고침하면 대부분 해결돼요. 계속 이 화면이 나오면 진도를 백업한 뒤 초기화해 주세요.</p>
        <div style={{ display: 'grid', gap: 10 }}>
          <button className="btn blue lg" onClick={() => location.reload()}>
            새로고침
          </button>
          <button className="btn line lg" onClick={backup}>
            진도 백업 파일 받기
          </button>
          <button
            className="btn line lg"
            style={{ color: 'var(--like)' }}
            onClick={() => {
              if (confirm('모든 진도를 지울까요? 되돌릴 수 없어요.')) {
                resetAll()
                location.reload()
              }
            }}
          >
            초기화
          </button>
        </div>
        <p style={{ marginTop: 16, fontSize: 12 }}>{String(this.state.error.message).slice(0, 200)}</p>
      </div>
    )
  }
}
