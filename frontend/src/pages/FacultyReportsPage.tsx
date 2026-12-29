import { useNavigate } from 'react-router-dom';

function rowKeyHandler(e: React.KeyboardEvent, action: () => void) {
  if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault();
    action();
  }
}

function showToast(msg: string) {
  let toast = document.getElementById('hive-toast');
  if (!toast) {
    toast = document.createElement('div');
    toast.id = 'hive-toast';
    toast.style.cssText = 'position:fixed;left:20px;right:20px;bottom:24px;background:#1C1832;color:#fff;padding:13px 16px;border-radius:11px;font-size:13.5px;font-weight:600;text-align:center;box-shadow:0 14px 30px -10px rgba(0,0,0,.35);transform:translateY(20px);opacity:0;pointer-events:none;transition:transform .28s cubic-bezier(.2,.8,.3,1),opacity .28s ease;z-index:40;font-family:var(--font-body)';
    document.body.appendChild(toast);
  }
  toast.textContent = msg;
  toast.style.transform = 'translateY(0)';
  toast.style.opacity = '1';
  clearTimeout((toast as any)._h);
  (toast as any)._h = setTimeout(() => {
    toast!.style.transform = 'translateY(20px)';
    toast!.style.opacity = '0';
  }, 2200);
}

export default function FacultyReportsPage() {
  const navigate = useNavigate();

  const tiles = [
    {
      label: 'Daily Summary',
      description: "View today's attendance summary",
      icon: (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><line x1="18" y1="20" x2="18" y2="10" /><line x1="12" y1="20" x2="12" y2="4" /><line x1="6" y1="20" x2="6" y2="14" /></svg>
      ),
      onClick: () => showToast('Daily Summary coming soon'),
    },
    {
      label: 'Attendance by Date',
      description: 'Analyze attendance on any date',
      icon: (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="18" rx="2" ry="2" /><line x1="16" y1="2" x2="16" y2="6" /><line x1="8" y1="2" x2="8" y2="6" /><line x1="3" y1="10" x2="21" y2="10" /></svg>
      ),
      onClick: () => navigate('/faculty-attendance-date'),
    },
    {
      label: 'Student Logs',
      description: 'View individual student logs',
      icon: (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><polyline points="14 2 14 8 20 8" /><line x1="16" y1="13" x2="8" y2="13" /><line x1="16" y1="17" x2="8" y2="17" /><polyline points="10 9 9 9 8 9" /></svg>
      ),
      onClick: () => navigate('/sessions'),
    },
    {
      label: 'Export Report',
      description: 'Download attendance data',
      icon: (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><line x1="12" y1="3" x2="12" y2="14" /><polyline points="7 10 12 15 17 10" /><path d="M4 19h16" /></svg>
      ),
      onClick: () => showToast('Export coming soon'),
    },
  ];

  return (
    <div>
      <div className="hive-stat-grid">
        {tiles.map((tile, i) => {
          const headingId = `report-tile-${i}`;
          return (
            <div
              key={i}
              className="hive-stat-tile hive-stat-tile-clickable"
              onClick={tile.onClick}
              onKeyDown={(e) => rowKeyHandler(e, tile.onClick)}
              tabIndex={0}
              role="button"
              aria-labelledby={headingId}
            >
              <div className="hive-stat-icon" style={{ background: 'var(--primary-tint)', color: 'var(--primary)' }}>
                {tile.icon}
              </div>
              <h4 id={headingId} style={{ fontSize: 14, fontWeight: 700, margin: '0 0 4px' }}>{tile.label}</h4>
              <p style={{ fontSize: 12, color: 'var(--ink-soft)', margin: 0, lineHeight: 1.4 }}>{tile.description}</p>
            </div>
          );
        })}
      </div>
    </div>
  );
}
