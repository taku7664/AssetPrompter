import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { TagWorkspace } from './ui/TagWorkspace.tsx';
import { CharacterWorkspace } from './ui/CharacterWorkspace.tsx';
import { CostumeWorkspace } from './ui/CostumeWorkspace.tsx';
import { GuideFlowWorkspace } from './ui/GuideFlowWorkspace.tsx';
import { SceneWorkspace } from './ui/SceneWorkspace.tsx';
import { TurnaroundWorkspace } from './ui/TurnaroundWorkspace.tsx';
import './ui/styles.css';
import './ui/reference-theme.css';
import './ui/product-theme.css';
import './ui/shared/workspace-shell.css';
import './ui/shared/flow-content.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {location.pathname === '/tags' || location.pathname === '/legacy' ? (
      <TagWorkspace />
    ) : location.pathname === '/scene' ? (
      <SceneWorkspace />
    ) : location.pathname === '/pose' || location.pathname === '/guides' ? (
      <GuideFlowWorkspace kind="pose_composition" />
    ) : location.pathname === '/expression' ? (
      <GuideFlowWorkspace kind="expression" />
    ) : location.pathname === '/style' ? (
      <GuideFlowWorkspace kind="style" />
    ) : location.pathname === '/costume' ? (
      <CostumeWorkspace />
    ) : location.pathname === '/turnaround' ? (
      <TurnaroundWorkspace />
    ) : (
      <CharacterWorkspace />
    )}
  </StrictMode>,
);
