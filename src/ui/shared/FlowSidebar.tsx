import { BrandMark } from './BrandMark.tsx';
import { CustomScrollArea } from './CustomScrollArea.tsx';
import './flow-sidebar.css';

export type FlowStep = { title: string; detail: string; heading: string; description: string };

/** 작업실의 진행 순서를 같은 번호·연결선·스크롤 구조로 보여 줍니다. */
export function FlowSidebar({
  title,
  description,
  steps,
  active,
  onSelect,
  className = '',
}: {
  title: string;
  description: string;
  steps: readonly Pick<FlowStep, 'title' | 'detail'>[];
  active: number;
  onSelect: (step: number) => void;
  className?: string;
}) {
  return (
    <aside className={`flow-rail ${className}`}>
      <div className="flow-brand">
        <BrandMark /> AssetPrompter
      </div>
      <div className="flow-rail-intro">
        <h1>{title}</h1>
        <p>{description}</p>
      </div>
      <CustomScrollArea className="flow-rail-scroll" label={`${title} 단계`}>
        <nav aria-label={`${title} 단계`}>
          <ol className="flow-steps">
            {steps.map((step, index) => (
              <li key={step.title}>
                <button
                  type="button"
                  className="flow-step"
                  aria-current={active === index ? 'step' : undefined}
                  onClick={() => onSelect(index)}
                >
                  <span className="flow-step-number">{index + 1}</span>
                  <span className="flow-step-copy">
                    <strong>{step.title}</strong>
                    <small>{step.detail}</small>
                  </span>
                </button>
              </li>
            ))}
          </ol>
        </nav>
      </CustomScrollArea>
    </aside>
  );
}
