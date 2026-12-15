import { useEffect, useState } from 'react';
import { Building2, Clock } from 'lucide-react';

export default function Header({ mode, onSwitchToAuto, onSwitchToManual }) {
  const [time, setTime] = useState(new Date());

  useEffect(() => {
    const timer = setInterval(() => setTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  const clock = time.toLocaleTimeString(undefined, {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });

  const isAuto = mode === 'auto';

  return (
    <header className="header">
      <div className="brand">
        <Building2 size={20} className="brand-icon" aria-hidden="true" />
        <div className="brand-text">
          <div className="brand-title">Intersection Control — Junction 04</div>
          <div className="brand-sub">4-Lane Intelligent Traffic Management System</div>
        </div>
      </div>

      <div className="header-controls">
        <div className="clock-card">
          <Clock size={16} className="clock-icon" aria-hidden="true" />
          <span className="clock-value">{clock}</span>
        </div>

        <div className="mode-badge">
          <span className={`mode-dot mode-${mode}`} aria-hidden="true" />
          <span className="mode-text">{isAuto ? 'AUTO' : 'MANUAL'}</span>
        </div>

        {isAuto ? (
          <button
            className="btn-switch-manual"
            onClick={onSwitchToManual}
            aria-label="Switch to Manual mode"
          >
            Switch to Manual
          </button>
        ) : (
          <button
            className="btn-switch-auto"
            onClick={onSwitchToAuto}
            aria-label="Switch to Auto mode"
          >
            Switch to Auto
          </button>
        )}
      </div>
    </header>
  );
}
