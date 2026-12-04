import { useState, useEffect, useRef } from 'react';
import { useApp } from '../context/AppContext';

/**
 * Décor de Noël — autonome, sans dépendance externe.
 *  • Flocons de neige animés sur toute l'appli.
 *  • Message « Joyeux Noël » affiché à chaque connexion (1× par session).
 *  • S'active du 1er au 25 décembre, puis s'arrête tout seul (rien le 26+).
 */

// Fenêtre d'activation : décembre, jusqu'au 25 inclus.
function isXmasSeason() {
  const d = new Date();
  return d.getMonth() === 11 && d.getDate() <= 25; // mois 11 = décembre
}

const FLAKE_CHARS = ['❄', '❅', '❆', '•', '*'];

export default function ChristmasDecor() {
  const { state } = useApp();
  const user = state?.currentUser;

  const [active, setActive] = useState(isXmasSeason());
  const [greet, setGreet] = useState(false);
  const greetedRef = useRef(false);

  // Revérifie la date (si l'onglet reste ouvert jusqu'au 26 décembre, ça s'éteint).
  useEffect(() => {
    const id = setInterval(() => setActive(isXmasSeason()), 60 * 60 * 1000);
    return () => clearInterval(id);
  }, []);

  // Message de bienvenue à la connexion — une fois par session de navigateur.
  useEffect(() => {
    if (!active || !user || greetedRef.current) return;
    let seen = false;
    try {
      const key = 'ms_xmas_greet_' + new Date().getFullYear();
      seen = sessionStorage.getItem(key) === '1';
      if (!seen) sessionStorage.setItem(key, '1');
    } catch { /* sessionStorage indisponible : on affiche quand même */ }
    if (!seen) {
      greetedRef.current = true;
      setGreet(true);
      const t = setTimeout(() => setGreet(false), 8000);
      return () => clearTimeout(t);
    }
  }, [active, user]);

  if (!active) return null;

  // 45 flocons, propriétés aléatoires mais stables sur la durée de vie du composant.
  const flakes = Array.from({ length: 55 }, (_, i) => {
    const size = 11 + Math.random() * 18;           // 11–29 px
    const left = Math.random() * 100;               // position horizontale %
    const dur = 7 + Math.random() * 11;             // 7–18 s de chute
    const delay = -Math.random() * 18;              // démarrage décalé
    const drift = (Math.random() * 2 - 1) * 40;     // dérive latérale px
    const opacity = 0.7 + Math.random() * 0.3;
    const char = FLAKE_CHARS[i % FLAKE_CHARS.length];
    return (
      <span
        key={i}
        className="ms-flake"
        style={{
          left: left + 'vw',
          fontSize: size + 'px',
          opacity,
          animationDuration: dur + 's',
          animationDelay: delay + 's',
          '--ms-drift': drift + 'px',
        }}
      >
        {char}
      </span>
    );
  });

  return (
    <>
      <style>{`
        @keyframes ms-snowfall {
          0%   { transform: translate3d(0, -8vh, 0) rotate(0deg); }
          100% { transform: translate3d(var(--ms-drift, 0), 108vh, 0) rotate(360deg); }
        }
        @keyframes ms-greet-in {
          0%   { opacity: 0; transform: translate(-50%, -24px); }
          100% { opacity: 1; transform: translate(-50%, 0); }
        }
        .ms-snow-layer {
          position: fixed; inset: 0; overflow: hidden;
          pointer-events: none; z-index: 2147483000;
        }
        /* Bleu franc + contour clair : lisible sur fond clair (crème) ET sur fond sombre. */
        .ms-flake {
          position: absolute; top: 0;
          color: #4f86f0; will-change: transform;
          text-shadow:
            0 1px 3px rgba(20,60,150,.45),
            0 0 2px rgba(255,255,255,.9);
          animation-name: ms-snowfall;
          animation-timing-function: linear;
          animation-iteration-count: infinite;
        }
        /* En thème sombre déclaré par l'appli, on éclaircit légèrement. */
        :root[data-theme="dark"] .ms-flake,
        .dark .ms-flake,
        html.dark .ms-flake {
          color: #cfe0ff;
          text-shadow: 0 0 5px rgba(120,170,255,.7);
        }
        .ms-greet {
          position: fixed; top: 18px; left: 50%;
          transform: translate(-50%, 0);
          z-index: 2147483100; pointer-events: auto;
          max-width: 92vw;
          display: flex; align-items: center; gap: 10px;
          padding: 12px 18px; border-radius: 14px;
          background: linear-gradient(135deg, #b31217 0%, #7a0d10 55%, #0a5c2b 100%);
          color: #fff; font-weight: 600; font-size: 15px; line-height: 1.3;
          box-shadow: 0 10px 30px rgba(0,0,0,.35), inset 0 0 0 1px rgba(255,255,255,.15);
          animation: ms-greet-in .5s ease both;
        }
        .ms-greet b { color: #ffe08a; }
        .ms-greet .ms-close {
          margin-left: 6px; cursor: pointer; opacity: .8;
          background: rgba(255,255,255,.18); border: none; color: #fff;
          width: 24px; height: 24px; border-radius: 50%; font-size: 15px; line-height: 1;
        }
        .ms-greet .ms-close:hover { opacity: 1; }
        @media (prefers-reduced-motion: reduce) {
          .ms-flake { animation-duration: 30s !important; }
          .ms-greet { animation: none; }
        }
      `}</style>

      <div className="ms-snow-layer" aria-hidden="true">{flakes}</div>

      {greet && (
        <div className="ms-greet" role="status">
          <span style={{ fontSize: '20px' }}>🎄</span>
          <span>
            <b>Joyeux Noël&nbsp;!</b>&nbsp; Toute l'équipe Minsouah Immobilier vous souhaite de belles fêtes de fin d'année ✨
          </span>
          <button className="ms-close" onClick={() => setGreet(false)} aria-label="Fermer">×</button>
        </div>
      )}
    </>
  );
}
