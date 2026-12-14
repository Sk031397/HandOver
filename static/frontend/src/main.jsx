import { createRoot } from 'react-dom/client'
import App from './App.jsx'
import { view } from "@forge/bridge";
import './index.css';
import { StrictMode } from 'react';

view.theme.enable().catch(() => {});
createRoot(document.getElementById('root')).render(
    <StrictMode>
        <App/>
    </StrictMode>
)