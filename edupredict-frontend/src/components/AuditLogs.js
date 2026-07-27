import React, { useState, useEffect } from 'react';
import { useAuth } from '../App';

function AuditLogs() {
  const { authToken, triggerAlert, API_BASE, globalSearch, setGlobalSearch } = useAuth();
  const [logs, setLogs] = useState([]);
  const [filteredLogs, setFilteredLogs] = useState([]);
  const [loading, setLoading] = useState(false);
  
  // Advanced Filter States
  const [selectedSeverity, setSelectedSeverity] = useState('All'); // All, Info, Warning, Error
  const [selectedCategory, setSelectedCategory] = useState('All'); // All, Auth, Ingest, Model, System

  useEffect(() => {
    fetchAuditLogs();
    // eslint-disable-next-line
  }, []);

  // Hydrate severity and category logs locally based on text matching
  const getLogMeta = (log) => {
    const details = (log.description || log.details || '').toLowerCase();
    const action = (log.action_type || '').toLowerCase();

    // Map severity
    let severity = 'Info';
    if (details.includes('fail') || details.includes('error') || details.includes('invalid') || action.includes('password') || action.includes('failed')) {
      severity = 'Error';
    } else if (details.includes('warning') || details.includes('offline') || details.includes('unsaved')) {
      severity = 'Warning';
    }

    // Map Category
    let category = 'System';
    if (action.includes('login') || action.includes('logout') || details.includes('session')) {
      category = 'Auth';
    } else if (action.includes('upload') || action.includes('ingest') || details.includes('hdfs') || details.includes('file')) {
      category = 'Ingest';
    } else if (action.includes('train') || action.includes('model') || details.includes('random forest') || details.includes('predict')) {
      category = 'Model';
    }

    return { severity, category };
  };

  useEffect(() => {
    let result = logs.map(log => {
      const meta = getLogMeta(log);
      return { ...log, severity: meta.severity, category: meta.category };
    });

    // Apply severity filter
    if (selectedSeverity !== 'All') {
      result = result.filter(log => log.severity === selectedSeverity);
    }

    // Apply category filter
    if (selectedCategory !== 'All') {
      result = result.filter(log => log.category === selectedCategory);
    }

    // Apply search filter
    if (globalSearch && globalSearch.trim() !== '') {
      const q = globalSearch.toLowerCase();
      result = result.filter(log => 
        (log.user_email && log.user_email.toLowerCase().includes(q)) ||
        ((log.description || log.details) && (log.description || log.details).toLowerCase().includes(q)) ||
        (log.action_type && log.action_type.toLowerCase().includes(q))
      );
    }

    setFilteredLogs(result);
  }, [globalSearch, selectedSeverity, selectedCategory, logs]);

  const fetchAuditLogs = async () => {
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE}/logs/audit`, {
        headers: { 'Authorization': `Bearer ${authToken}` }
      });
      const data = await res.json();
      if (data.status === 'success') {
        setLogs(data.logs);
        setFilteredLogs(data.logs);
      } else {
        triggerAlert(data.message, 'danger');
      }
    } catch (err) {
      console.error(err);
      triggerAlert('Failed to retrieve system audit trails from HDFS.', 'danger');
    } finally {
      setLoading(false);
    }
  };

  const severities = ['All', 'Info', 'Warning', 'Error'];
  const categories = ['All', 'Auth', 'Ingest', 'Model', 'System'];

  return (
    <div className="fade-in">
      <header style={{ marginBottom: '32px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '16px' }}>
        <div>
          <h2 style={{ fontSize: '1.8rem', fontWeight: '800', color: 'var(--text-main)', letterSpacing: '-0.03em' }}>Platform Audit Logs</h2>
          <p style={{ color: 'var(--text-muted)', marginTop: '4px', fontWeight: '500', fontSize: '0.92rem' }}>Immutable ledger tracking administrative operations preserved inside Apache Hadoop HDFS.</p>
        </div>
        <button className="custom-button" onClick={fetchAuditLogs} disabled={loading}>
          {loading ? 'Syncing...' : '🔄 Sync Audit Logs'}
        </button>
      </header>

      {/* Filter and Roster Container */}
      <div className="dashboard-card" style={{ padding: '24px' }}>
        
        {/* Controls Layout */}
        <div style={{
          display: 'flex',
          flexDirection: 'column',
          gap: '16px',
          marginBottom: '20px',
          paddingBottom: '20px',
          borderBottom: '1px solid var(--border-color)'
        }}>
          {/* Row 1: Search and Category select */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '16px', flexWrap: 'wrap' }}>
            <input
              type="text"
              placeholder="Search by Admin Email, action, or details..."
              value={globalSearch}
              onChange={(e) => setGlobalSearch(e.target.value)}
              className="custom-input"
              style={{ width: '100%', maxWidth: '380px', padding: '10px 14px', fontSize: '0.86rem' }}
            />

            {/* Category Filter Chips */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)', fontWeight: '800', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Category:</span>
              {categories.map(cat => (
                <button
                  key={cat}
                  onClick={() => setSelectedCategory(cat)}
                  style={{
                    padding: '6px 12px',
                    fontSize: '0.78rem',
                    fontWeight: '700',
                    borderRadius: '16px',
                    border: '1px solid',
                    borderColor: selectedCategory === cat ? 'var(--primary)' : 'var(--border-color)',
                    backgroundColor: selectedCategory === cat ? 'var(--primary-glow)' : 'transparent',
                    color: selectedCategory === cat ? 'var(--primary)' : 'var(--text-muted)',
                    cursor: 'pointer',
                    transition: 'var(--transition-smooth)'
                  }}
                >
                  {cat === 'All' ? 'All Modules' : cat}
                </button>
              ))}
            </div>
          </div>

          {/* Row 2: Severity level filter tags */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)', fontWeight: '800', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Severity:</span>
            {severities.map(sev => {
              let badgeColor = 'var(--text-muted)';
              let activeBg = 'var(--primary-glow)';
              let activeBorder = 'var(--primary)';
              let activeText = 'var(--primary)';
              
              if (sev === 'Warning') {
                activeBg = 'var(--warning-glow)';
                activeBorder = 'var(--warning)';
                activeText = 'var(--warning)';
              } else if (sev === 'Error') {
                activeBg = 'var(--danger-glow)';
                activeBorder = 'var(--danger)';
                activeText = 'var(--danger)';
              }

              const isSel = selectedSeverity === sev;

              return (
                <button
                  key={sev}
                  onClick={() => setSelectedSeverity(sev)}
                  style={{
                    padding: '6px 12px',
                    fontSize: '0.78rem',
                    fontWeight: '700',
                    borderRadius: '16px',
                    border: '1px solid',
                    borderColor: isSel ? activeBorder : 'var(--border-color)',
                    backgroundColor: isSel ? activeBg : 'transparent',
                    color: isSel ? activeText : badgeColor,
                    cursor: 'pointer',
                    transition: 'var(--transition-smooth)'
                  }}
                >
                  {sev === 'All' ? 'All Severities' : sev}
                </button>
              );
            })}
          </div>
        </div>

        {/* Audit Table */}
        {loading ? (
          <p style={{ textAlign: 'center', padding: '40px', color: 'var(--text-muted)', fontWeight: '600' }}>Reading audit trails from HDFS blocks...</p>
        ) : filteredLogs.length === 0 ? (
          <p style={{ textAlign: 'center', padding: '40px', color: 'var(--text-muted)', fontWeight: '600' }}>No matching audit logs found.</p>
        ) : (
          <div className="table-container">
            <table className="custom-table">
              <thead>
                <tr>
                  <th>Administrator</th>
                  <th>Audit Action</th>
                  <th>Activity Details</th>
                  <th>IP Source</th>
                  <th>Severity</th>
                  <th>Category</th>
                  <th>Timestamp (Local)</th>
                </tr>
              </thead>
              <tbody>
                {filteredLogs.map((log, idx) => {
                  let badgeClass = 'warning';
                  if (log.action_type.toLowerCase().includes('login')) badgeClass = 'success';
                  if (log.action_type.toLowerCase().includes('csv') || log.action_type.toLowerCase().includes('dataset')) badgeClass = 'primary';
                  if (log.action_type.toLowerCase().includes('password') || log.action_type.toLowerCase().includes('fail') || log.action_type.toLowerCase().includes('rollback')) badgeClass = 'danger';

                  // Severity class
                  let sevClass = 'success';
                  if (log.severity === 'Warning') sevClass = 'warning';
                  if (log.severity === 'Error') sevClass = 'danger';

                  const detailText = log.description || log.details || 'N/A';

                  return (
                    <tr key={idx}>
                      <td style={{ fontWeight: '750', color: 'var(--text-main)' }}>{log.user_email}</td>
                      <td>
                        <span className={`badge ${badgeClass}`} style={{ fontSize: '0.74rem', fontWeight: '700' }}>
                          {log.action_type}
                        </span>
                      </td>
                      <td style={{ color: 'var(--text-main)', maxWidth: '300px', textOverflow: 'ellipsis', overflow: 'hidden', whiteSpace: 'nowrap' }} title={detailText}>
                        {detailText}
                      </td>
                      <td style={{ fontFamily: 'monospace', fontSize: '0.8rem', color: 'var(--text-dark)' }}>
                        {log.ip_address || '127.0.0.1'}
                      </td>
                      <td>
                        <span className={`badge ${sevClass}`} style={{ fontSize: '0.7rem', fontWeight: '800' }}>
                          {log.severity}
                        </span>
                      </td>
                      <td>
                        <span className="badge" style={{ backgroundColor: 'var(--bg-color)', color: 'var(--text-muted)', fontWeight: '700', border: '1px solid var(--border-color)' }}>
                          {log.category}
                        </span>
                      </td>
                      <td style={{ color: 'var(--text-dark)', fontSize: '0.82rem', fontWeight: '600' }}>
                        {log.timestamp ? new Date(log.timestamp).toLocaleString() : 'N/A'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

export default AuditLogs;
