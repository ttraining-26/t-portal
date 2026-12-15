import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import './styles.css';

// Old invite links (/t-typing/?room=CODE) still reach the trainee join flow while it lives at classic/.
const roomInvite = new URLSearchParams(window.location.search).get('room');
if (roomInvite && /^[A-Za-z0-9_-]{3,40}$/.test(roomInvite)) {
  window.location.replace(`classic/?room=${encodeURIComponent(roomInvite)}`);
}

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
