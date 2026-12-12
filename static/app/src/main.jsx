import { createRoot } from 'react-dom/client'
import App from './App.jsx'
import { view } from "@forge/bridge";
import "./styles.css";

view.theme.enable().catch(() => {});
createRoot(document.getElementById('root')).render(<App/>)