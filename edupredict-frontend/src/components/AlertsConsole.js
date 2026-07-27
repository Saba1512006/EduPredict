import React, { useState, useEffect } from 'react';
import { useAuth } from '../App';

function AlertsConsole() {
  const { authToken, API_BASE, triggerAlert } = useAuth();
  const [warnings, setWarnings] = useState([]);
  const [loading, setLoading] = useState(false);

  const fetchAlerts = async () => {
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE}/v1/analyst/anomalies`, {
        headers: { 'Authorization': `Bearer ${authToken}` }
      });
      const data = await res.json();
      if (data.success) {
        // Map anomalies list to UI structure
        const list = (data.data.data || data.data || []).map(row => ({
          realId: row.id,
          id: `AL-${row.id}`,
          studentId: row.affected_segment || 'Global',
          name: row.title || 'System Flag',
          alertType: row.anomaly_type || 'Anomaly',
          details: row.description || 'Threshold boundary crossed.',
          status: row.status === 'new' ? 'Pending Interventions' : row.status === 'resolved' ? 'Resolved' : row.status,
          severity: row.severity
        }));
        setWarnings(list);
      }
    } catch (e) {
      console.error("Error fetching alerts:", e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAlerts();
    // eslint-disable-next-line
  }, []);

  const handleResolveAlert = async (id, name, realId) => {
    try {
      const res = await fetch(`${API_BASE}/v1/analyst/anomalies/${realId}/status`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${authToken}`
        },
        body: JSON.stringify({
          status: 'resolved',
          resolution_notes: 'Resolved by Admin via Alert Panel'
        })
      });
      const data = await res.json();
      if (data.success) {
        triggerAlert(`Threshold alarm for ${name} resolved and logged in DB.`, 'success');
        fetchAlerts();
      } else {
        triggerAlert(data.message || 'Failed to update alert status.', 'danger');
      }
    } catch (e) {
      console.error(e);
      triggerAlert('Failed to connect to anomalies service.', 'danger');
    }
  };

  return (
    <div className="fade-in">
      <header style={{ marginBottom: '32px' }}>
        <h2 style={{ fontSize: '1.8rem', fontWeight: '800', color: 'var(--text-main)', letterSpacing: '-0.03em' }}>Alerts & Notifications</h2>
        <p style={{ color: 'var(--text-muted)', marginTop: '4px', fontWeight: '500', fontSize: '0.92rem' }}>Review system alarms generated when student performance metrics cross predefined thresholds.</p>
      </header>

      {/* Warnings roster */}
      <div className="dashboard-card" style={{ padding: '24px' }}>
        <h3 style={{ fontSize: '1.05rem', fontWeight: '800', marginBottom: '16px', color: 'var(--text-main)' }}>Active System Alarms</h3>
        {loading ? (
          <div style={{ padding: '20px', textAlign: 'center', color: 'var(--text-muted)' }}>Loading active system alarms...</div>
        ) : warnings.length === 0 ? (
          <div style={{ padding: '20px', textAlign: 'center', color: 'var(--text-muted)' }}>No active warnings in registry.</div>
        ) : (
          <div className="table-container">
            <table className="custom-table">
              <thead>
                <tr>
                  <th>Alarm ID</th>
                  <th>Affected Segment</th>
                  <th>Alert Title</th>
                  <th>Category</th>
                  <th>Discrepancy Details</th>
                  <th>Status</th>
                  <th style={{ textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {warnings.map((w, idx) => (
                  <tr key={idx}>
                    <td style={{ fontWeight: '800', color: 'var(--danger)' }}>{w.id}</td>
                    <td style={{ fontWeight: '750', color: 'var(--primary)' }}>{w.studentId}</td>
                    <td style={{ fontWeight: '700' }}>{w.name}</td>
                    <td>
                      <span className={`badge ${w.severity === 'high' ? 'danger' : w.severity === 'medium' ? 'warning' : 'primary'}`} style={{ fontSize: '0.74rem' }}>{w.alertType}</span>
                    </td>
                    <td style={{ color: 'var(--text-main)', maxWidth: '300px', textOverflow: 'ellipsis', overflow: 'hidden', whiteSpace: 'nowrap' }} title={w.details}>
                      {w.details}
                    </td>
                    <td>
                      <span className={`badge ${w.status === 'Resolved' ? 'success' : w.status === 'Advisor Notified' ? 'primary' : 'warning'}`}>
                        {w.status}
                      </span>
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      {w.status !== 'Resolved' && (
                        <button
                          onClick={() => handleResolveAlert(w.id, w.name, w.realId)}
                          style={{
                            background: 'transparent',
                            border: '1px solid var(--border-color)',
                            color: 'var(--primary)',
                            padding: '5px 12px',
                            fontSize: '0.74rem',
                            fontWeight: '750',
                            borderRadius: '12px',
                            cursor: 'pointer',
                            transition: 'var(--transition-smooth)'
                          }}
                        >
                          Resolve Alert
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

export default AlertsConsole;
