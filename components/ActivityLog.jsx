const TYPE_LABELS = {
  transition: 'SIGNAL',
  override: 'OVERRIDE',
  emergency: 'EMERGENCY',
  stop: 'STOP',
  mode: 'MODE',
  system: 'SYSTEM',
};

const TYPE_COLORS = {
  transition: '#1e3a5f',
  override: '#1e3a5f',
  emergency: '#b91c1c',
  stop: '#b91c1c',
  mode: '#4b5563',
  system: '#4b5563',
};

export default function ActivityLog({ entries = [] }) {
  // Deduplicate: drop identical consecutive messages (same type + message)
  const deduped = entries.filter(
    (entry, index) =>
      index === 0 ||
      entry.type !== entries[index - 1].type ||
      entry.message !== entries[index - 1].message
  );

  const formatted = [...deduped].slice(0, 60);

  return (
    <div className="log-panel" aria-label="Activity log">
      <div className="log-header">
        <span>Activity Log</span>
        <span className="log-count">{formatted.length} events</span>
      </div>
      <div className="log-list">
        {formatted.length === 0 ? (
          <div className="log-empty">No recent events</div>
        ) : (
          formatted.map((entry) => {
            const typeLabel = TYPE_LABELS[entry.type] || entry.type.toUpperCase();
            return (
              <div
                key={entry.id}
                className={`log-entry log-entry--${entry.type}`}
              >
                <span className="log-time">{entry.time}</span>
                <span
                  className="log-tag"
                  style={{ color: TYPE_COLORS[entry.type] || '#4b5563' }}
                >
                  {typeLabel}
                </span>
                <span className="log-message">{entry.message}</span>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
