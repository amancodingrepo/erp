import React from 'react';
import {createRoot} from 'react-dom/client';
import '@fontsource-variable/instrument-sans';
import './bootstrap.min.css';
import './index.css';
import LibraryApp from './LibraryApp';
import {setWorkspaceSchool} from '../../api.js';
// Parent transmits only the already-authorized workspace scope in the frame URL.
setWorkspaceSchool(new URLSearchParams(location.search).get('workspaceSchool'));
createRoot(document.getElementById('root')!).render(<LibraryApp/>);
