import { Layers3 } from 'lucide-react';
import { useEffect } from 'react';

export const workspaces = [
  { href: '/', label: '캐릭터 작업실' },
  { href: '/costume', label: '의상 작업실' },
  { href: '/guides', label: '가중치 가이드' },
  { href: '/scene', label: '장면 조합' },
  { href: '/legacy', label: '기존 태그 작업실' },
];

/** 작업실마다 같은 순서로 이동 경로와 현재 위치를 표시합니다. */
export function WorkspaceHeader({
  path,
  title,
  description,
}: {
  path: string;
  title: string;
  description: string;
}) {
  useEffect(() => {
    document.title = `AssetPrompter · ${workspaces.find((w) => w.href === path)?.label ?? description}`;
  }, [path, description]);
  return (
    <header className="workspace-header">
      <div className="workspace-heading">
        <Layers3 size={23} aria-hidden="true" />
        <h1>{title}</h1>
        <p>{description}</p>
      </div>
      <WorkspaceNav path={path} />
    </header>
  );
}

/** 모든 작업실에서 같은 순서로 이동 링크를 보여 줍니다. */
export function WorkspaceNav({ path }: { path: string }) {
  return (
    <nav className="workspace-nav" aria-label="작업실 이동">
      {workspaces.map(({ href, label }) => (
        <a
          key={href}
          href={href}
          aria-current={path === href ? 'page' : undefined}
          onClick={path === href ? (event) => event.preventDefault() : undefined}
        >
          {label}
        </a>
      ))}
    </nav>
  );
}
