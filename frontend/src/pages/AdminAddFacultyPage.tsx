import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { facultyApi } from '../services/apiService';

export default function AdminAddFacultyPage() {
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !email.trim()) return;
    setLoading(true);
    setError('');
    try {
      await facultyApi.create(email.trim(), name.trim());
      navigate('/faculty-management');
    } catch {
      setError('Failed to add faculty member');
    } finally {
      setLoading(false);
    }
  };

  const inputStyle: React.CSSProperties = {
    width: '100%',
    padding: '12px 14px',
    border: '1px solid var(--line)',
    borderRadius: 'var(--radius-md)',
    fontSize: 14,
    fontFamily: 'inherit',
    background: 'var(--surface)',
    color: 'var(--ink)',
    outline: 'none',
    transition: 'border-color .15s',
  };

  const labelStyle: React.CSSProperties = {
    fontWeight: 600,
    fontSize: 13,
    color: 'var(--ink-soft)',
    marginBottom: 6,
    display: 'block',
  };

  return (
    <div style={{ paddingBottom: 8 }}>
      <button
        className="hive-icon-btn ghost"
        onClick={() => navigate(-1)}
        aria-label="Go back"
        style={{ marginBottom: 12 }}
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" style={{ width: 20, height: 20 }} aria-hidden="true"><polyline points="15 6 9 12 15 18" /></svg>
      </button>

      {error && (
        <div className="hive-alert-error" role="alert" style={{ marginBottom: 12 }}>
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit}>
        <div style={{ marginBottom: 16 }}>
          <label htmlFor="fac-name" style={labelStyle}>Full Name</label>
          <input
            id="fac-name"
            type="text"
            placeholder="Enter full name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
            style={inputStyle}
            onFocus={(e) => { e.currentTarget.style.borderColor = 'var(--primary)'; }}
            onBlur={(e) => { e.currentTarget.style.borderColor = 'var(--line)'; }}
          />
        </div>

        <div style={{ marginBottom: 16 }}>
          <label htmlFor="fac-email" style={labelStyle}>Email</label>
          <input
            id="fac-email"
            type="email"
            placeholder="faculty@vnrvjiet.in"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            style={inputStyle}
            onFocus={(e) => { e.currentTarget.style.borderColor = 'var(--primary)'; }}
            onBlur={(e) => { e.currentTarget.style.borderColor = 'var(--line)'; }}
          />
        </div>

        <button
          type="submit"
          className="hive-primary-btn"
          disabled={loading || !name.trim() || !email.trim()}
        >
          {loading ? 'Adding...' : 'Add Faculty Member'}
        </button>
      </form>
    </div>
  );
}
