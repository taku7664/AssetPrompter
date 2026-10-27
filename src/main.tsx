import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './ui/App.tsx';
import { CharacterWorkspace } from './ui/CharacterWorkspace.tsx';
import './ui/styles.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>{location.pathname === '/legacy' ? <App /> : <CharacterWorkspace />}</StrictMode>,
);
