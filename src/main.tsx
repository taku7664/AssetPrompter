import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './ui/App.tsx';
import { CharacterWorkspace } from './ui/CharacterWorkspace.tsx';
import { CostumeWorkspace } from './ui/CostumeWorkspace.tsx';
import { WeightedGuideWorkspace } from './ui/WeightedGuideWorkspace.tsx';
import { SceneWorkspace } from './ui/SceneWorkspace.tsx';
import './ui/styles.css';
import './ui/reference-theme.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {location.pathname === '/legacy' ? (
      <App />
    ) : location.pathname === '/scene' ? (
      <SceneWorkspace />
    ) : location.pathname === '/guides' ? (
      <WeightedGuideWorkspace />
    ) : location.pathname === '/costume' ? (
      <CostumeWorkspace />
    ) : (
      <CharacterWorkspace />
    )}
  </StrictMode>,
);
