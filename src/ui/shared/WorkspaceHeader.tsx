import { useEffect } from 'react';

/** 묶음이 바뀌는 자리에 구분선을 둡니다: 기준 자산 · 가이드 · 조합 · 태그. */
export const workspaces = [
  { href: '/', label: '캐릭터', group: 'asset' },
  { href: '/costume', label: '의상', group: 'asset' },
  { href: '/turnaround', label: '기본 4면도', group: 'asset' },
  { href: '/pose', label: '포즈·구도', group: 'guide' },
  { href: '/expression', label: '표정', group: 'guide' },
  { href: '/style', label: '스타일', group: 'guide' },
  { href: '/scene', label: '장면 조합', group: 'scene' },
  { href: '/tags', label: '태그', group: 'tags' },
];

/**
 * 화면마다 같은 자리에 이동 메뉴를 둡니다. 화면 이름은 메뉴의 현재 표시와 왼쪽 레일 제목이 맡으므로
 * 여기서 다시 적지 않습니다.
 */
export function WorkspaceHeader({ path, title }: { path: string; title: string }) {
  useEffect(() => {
    document.title = `AssetPrompter · ${workspaces.find((w) => w.href === path)?.label ?? title}`;
  }, [path, title]);
  return (
    <header className="workspace-header">
      <WorkspaceNav path={path} />
    </header>
  );
}

/** 모든 화면에서 같은 순서로 이동 링크를 보여 줍니다. */
export function WorkspaceNav({ path }: { path: string }) {
  return (
    <nav className="workspace-nav" aria-label="화면 이동">
      <div className="workspace-nav-links">
        {workspaces.map(({ href, label, group }, index) => (
          <a
            key={href}
            href={href}
            className={
              index && workspaces[index - 1].group !== group ? 'nav-group-start' : undefined
            }
            aria-current={path === href ? 'page' : undefined}
            onClick={path === href ? (event) => event.preventDefault() : undefined}
          >
            {label}
          </a>
        ))}
      </div>
      <select
        className="workspace-nav-select"
        aria-label="다른 화면으로 이동"
        value={path}
        onChange={(event) => {
          location.href = event.target.value;
        }}
      >
        {workspaces.map(({ href, label }) => (
          <option value={href} key={href}>
            {label}
          </option>
        ))}
      </select>
    </nav>
  );
}
