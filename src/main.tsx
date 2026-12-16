import React from 'react';
import {createRoot} from 'react-dom/client';
import {createBrowserRouter,RouterProvider} from 'react-router-dom';
import App from './App';
import './tailwind.css';
import './styles/index.css';
import {watchForNewVersion} from './auto-update';
const router=createBrowserRouter([{path:'*',element:<App/>,errorElement:<div className="login"><h1>We couldn’t open this page</h1><p>Your saved records are safe. Reload the workspace to continue.</p><button className="button primary" onClick={()=>location.reload()}>Reload workspace</button></div>}]);
const root=createRoot(document.getElementById('root')!);
// DEV-only scene stage for recording and checking BlobField; the branch is dropped from production builds.
const scene=import.meta.env.DEV&&new URLSearchParams(location.search).get('scene');
if(scene)void import('./scene/SceneHarness').then(({SceneHarness})=>root.render(<SceneHarness scene={scene}/>));
else root.render(<React.StrictMode><RouterProvider router={router}/></React.StrictMode>);


// Production builds can reopen previously visited shared boards without a network.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  void navigator.serviceWorker.register('/shared-offline.js').then(async registration => {
    await navigator.serviceWorker.ready;
    const warm = () => {
      const urls = performance.getEntriesByType('resource').map(entry => entry.name);
      (registration.active || navigator.serviceWorker.controller)?.postMessage({ type: 'cache-shared-shell', urls });
    };
    warm();
    window.addEventListener('load', warm, { once: true });
    const resources = new PerformanceObserver(warm);
    resources.observe({ type: 'resource', buffered: true });
  }).catch(() => { /* IndexedDB editing remains available in the current tab. */ });
}

// Reload every open tab after a deployment so nobody keeps running an old bundle against the new server.
if (import.meta.env.PROD) watchForNewVersion();
