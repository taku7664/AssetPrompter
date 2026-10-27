import { Images, Layers3, Tag, WandSparkles } from 'lucide-react';
import { GROUPS } from '../core/groups.ts';

export function App() {
  return (
    <main className="app">
      <header className="brandbar">
        <div className="brand">
          <Layers3 size={23} />
          <h1>AssetPrompter</h1>
          <span>태그 작업실</span>
        </div>
        <span className="local-badge">
          <i /> 내 컴퓨터에 저장
        </span>
      </header>
      <section className="workbar">
        <strong>새 작업</strong>
        <span className="muted">태그와 참조로 만들 이미지를 정리하세요</span>
      </section>
      <nav className="target-tabs" aria-label="적용 대상">
        <button className="active">장면</button>
      </nav>
      <div className="workspace">
        <section className="panel editor-panel">
          <div className="panel-title">
            <Tag size={18} />
            <h2>태그 편집</h2>
            <span className="muted">0개</span>
          </div>
          <div className="group-nav">
            {GROUPS.map((group) => (
              <span key={group.id} className="group-pill" style={{ color: group.color }}>
                {group.label}
              </span>
            ))}
          </div>
          <div className="empty-state">
            <Tag size={36} />
            <h3>이미지의 특징을 태그로 모으세요</h3>
            <p>참조에서 추출한 태그를 검토하고, 필요한 조건을 조합하는 공간입니다.</p>
          </div>
        </section>
        <aside className="side-panel">
          <section className="panel">
            <div className="panel-title">
              <Images size={18} />
              <h2>참조 이미지</h2>
            </div>
            <p className="muted">얼굴, 의상, 포즈처럼 이미지에서 가져올 부분을 연결합니다.</p>
          </section>
          <section className="panel">
            <div className="panel-title">
              <WandSparkles size={18} />
              <h2>제출 미리보기</h2>
            </div>
            <p className="muted">선택한 태그와 참조의 역할을 한 번에 확인합니다.</p>
          </section>
        </aside>
      </div>
      <footer className="app-footer">기준은 유지하고, 이번에 바꿀 조건만 분명하게.</footer>
    </main>
  );
}
