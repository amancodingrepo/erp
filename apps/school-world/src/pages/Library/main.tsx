import React from 'react';
import {createRoot} from 'react-dom/client';
import '@fontsource-variable/instrument-sans';
import './bootstrap.min.css';
import './index.css';
import LibraryApp from './LibraryApp';
import {setWorkspaceSchool} from '../../api.js';
import {installCanonicalParent} from '../../navigation.js';
installCanonicalParent(location.href);
window.addEventListener('popstate', () => installCanonicalParent(location.href));
window.addEventListener('library:navigate', () => installCanonicalParent(location.href));
// Parent transmits only the already-authorized workspace scope in the frame URL.
setWorkspaceSchool(new URLSearchParams(location.search).get('workspaceSchool'));
createRoot(document.getElementById('root')!).render(<LibraryApp/>);
