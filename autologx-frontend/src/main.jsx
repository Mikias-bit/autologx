import React from 'react';
import { createRoot } from 'react-dom/client';
import AuthGate from './AuthGate';
import WorkspaceApp from './WorkspaceApp';

createRoot(document.getElementById('root')).render(
  <AuthGate>{({ session, logout }) => <WorkspaceApp session={session} logout={logout}/>}</AuthGate>
);
