import { Truck, AlertTriangle, TrafficLight, AlertCircle } from 'lucide-react';

export default function StatsRow({ totalVehicles, avgCongestion, activeLane, emergencyStatus }) {
  const ICONS = {
    'Total Vehicles': Truck,
    'Average Congestion': AlertTriangle,
    'Active Green Lane': TrafficLight,
    'Emergency Alerts': AlertCircle,
  };

  const ICON_COLORS = {
    'Total Vehicles': '#1e3a5f',
    'Average Congestion': '#b91c1c',
    'Active Green Lane': '#16a34a',
    'Emergency Alerts': '#dc2626',
  };

  const cards = [
    { label: 'Total Vehicles', value: totalVehicles, suffix: '' },
    { label: 'Average Congestion', value: avgCongestion, suffix: '%' },
    { label: 'Active Green Lane', value: activeLane, suffix: '' },
    { label: 'Emergency Alerts', value: emergencyStatus.label, suffix: '', critical: emergencyStatus.critical },
  ];

  return (
    <div className="stats-row">
      {cards.map((card) => {
        const Icon = ICONS[card.label];
        const iconColor = ICON_COLORS[card.label];
        return (
          <div
            key={card.label}
            className={`stat-card${card.critical ? ' stat-card--alert' : ''}`}
          >
            <div className="stat-header">
              <div className="stat-icon" style={{ color: iconColor }}>
                <Icon size={14} strokeWidth={2} />
              </div>
              <div className="stat-label">{card.label}</div>
            </div>
            <div className="stat-value">
              {card.value}{card.suffix}
            </div>
          </div>
        );
      })}
    </div>
  );
}
