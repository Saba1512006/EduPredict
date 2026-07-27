import React, { useState, useEffect } from 'react';
import { useAuth } from '../App';

function AnalyticsReports() {
  const { authToken, API_BASE, triggerAlert } = useAuth();
  
  const [studentsList, setStudentsList] = useState([]);
  const [loading, setLoading] = useState(false);

  // Filters state
  const [deptFilter, setDeptFilter] = useState('All');
  const [riskFilter, setRiskFilter] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');

  // Saved Presets state
  const [presets, setPresets] = useState(() => {
    const stored = localStorage.getItem('reports_presets');
    return stored ? JSON.parse(stored) : [
      { name: '🔥 CS High Risk Alert', dept: 'Computer Science', risk: 'High Risk' },
      { name: '⚖️ SE Medium Risk Sweep', dept: 'Software Engineering', risk: 'Medium Risk' }
    ];
  });

  const [newPresetName, setNewPresetName] = useState('');
  const [showPresetModal, setShowPresetModal] = useState(false);

  const getRiskLevel = (gpa, attendance) => {
    if (gpa < 2.5 || attendance < 75) return 'High Risk';
    if (gpa < 3.0 || attendance < 85) return 'Medium Risk';
    return 'Low Risk';
  };

  const fetchStudents = async () => {
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE}/users/students`, {
        headers: { 'Authorization': `Bearer ${authToken}` }
      });
      const data = await res.json();
      if (data.status === 'success') {
        const list = data.students.map(s => ({
          id: s.student_id,
          name: s.name,
          dept: s.department || 'Software Engineering',
          attendance: s.attendance || 85,
          gpa: s.gpa || 3.0,
          risk: getRiskLevel(s.gpa || 3.0, s.attendance || 85)
        }));
        setStudentsList(list);
      }
    } catch (e) {
      console.error("Error loading students list:", e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchStudents();
    // eslint-disable-next-line
  }, []);

  // Filtered List calculation
  const filteredStudents = studentsList.filter(s => {
    const matchesDept = deptFilter === 'All' || s.dept === deptFilter;
    const matchesRisk = riskFilter === 'All' || s.risk === riskFilter;
    const matchesSearch = s.name.toLowerCase().includes(searchQuery.toLowerCase()) || s.id.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesDept && matchesRisk && matchesSearch;
  });

  const handleSavePreset = (e) => {
    e.preventDefault();
    if (!newPresetName.trim()) return;
    
    const duplicate = presets.find(p => p.name.toLowerCase() === newPresetName.toLowerCase());
    if (duplicate) {
      triggerAlert('A preset view with this name already exists!', 'danger');
      return;
    }

    const updated = [
      ...presets,
      {
        name: newPresetName,
        dept: deptFilter,
        risk: riskFilter
      }
    ];
    setPresets(updated);
    localStorage.setItem('reports_presets', JSON.stringify(updated));
    setNewPresetName('');
    setShowPresetModal(false);
    triggerAlert('Reports custom view preset saved successfully!', 'success');
  };

  const handleLoadPreset = (preset) => {
    setDeptFilter(preset.dept);
    setRiskFilter(preset.risk);
    triggerAlert(`Loaded filter preset view: "${preset.name}"`, 'success');
  };

  const handleDeletePreset = (name) => {
    const updated = presets.filter(p => p.name !== name);
    setPresets(updated);
    localStorage.setItem('reports_presets', JSON.stringify(updated));
    triggerAlert('Filter preset deleted.', 'info');
  };

  const handleExportPDF = () => {
    const printWindow = window.open('', '_blank');
    const rows = filteredStudents.map(s => {
      const isHigh = s.risk === 'High Risk';
      const badgeClass = isHigh ? 'badge-high' : 'badge-medium';
      return `
        <tr style="border-bottom: 1px solid #cbd5e1;">
          <td style="padding: 12px 16px; font-weight: bold; color: #0f172a;">${s.id}</td>
          <td style="padding: 12px 16px; font-weight: 500;">${s.name}</td>
          <td style="padding: 12px 16px; color: #475569;">${s.dept}</td>
          <td style="padding: 12px 16px; font-weight: 700; color: ${isHigh ? '#ef4444' : '#d97706'}">${s.attendance}%</td>
          <td style="padding: 12px 16px; font-weight: 700; color: ${isHigh ? '#ef4444' : '#d97706'}">${s.gpa}</td>
          <td style="padding: 12px 16px; text-align: right;"><span class="badge ${badgeClass}">${s.risk}</span></td>
        </tr>
      `;
    }).join('');

    printWindow.document.write(`
      <html>
        <head>
          <title>Retention Diagnostics Report - ${new Date().toLocaleDateString()}</title>
          <link rel="preconnect" href="https://fonts.googleapis.com">
          <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
          <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap" rel="stylesheet">
          <style>
            body { font-family: 'Plus Jakarta Sans', sans-serif; padding: 50px; color: #0f172a; line-height: 1.6; }
            .header-bar { display: flex; justify-content: space-between; align-items: center; border-bottom: 3px solid #ef4444; padding-bottom: 20px; margin-bottom: 30px; }
            .branding { font-size: 1.8rem; font-weight: 800; color: #1e3a8a; letter-spacing: -0.03em; margin: 0; }
            .branding span { color: #3b82f6; }
            .tagline { font-size: 0.7rem; text-transform: uppercase; letter-spacing: 0.12em; color: #64748b; font-weight: 700; margin-top: 2px; }
            .meta-block { display: flex; justify-content: space-between; background-color: #f8fafc; border: 1px solid #e2e8f0; padding: 16px 20px; border-radius: 8px; margin-bottom: 30px; font-size: 0.86rem; color: #475569; }
            table { width: 100%; border-collapse: collapse; margin-top: 10px; }
            th { background-color: #0f172a; color: #ffffff; font-weight: 700; font-size: 0.8rem; text-transform: uppercase; letter-spacing: 0.05em; text-align: left; padding: 12px 16px; }
            td { padding: 12px 16px; font-size: 0.88rem; border-bottom: 1px solid #e2e8f0; color: #334155; }
            tr:nth-child(even) td { background-color: #f8fafc; }
            .badge { display: inline-block; padding: 4px 10px; border-radius: 12px; font-size: 0.74rem; font-weight: 700; text-transform: uppercase; }
            .badge-high { background-color: #fee2e2; color: #ef4444; }
            .badge-medium { background-color: #fef3c7; color: #d97706; }
            .footer { border-top: 1px solid #e2e8f0; padding-top: 20px; text-align: center; font-size: 0.74rem; color: #94a3b8; font-weight: 500; margin-top: 60px; }
          </style>
        </head>
        <body>
          <div class="header-bar">
            <div>
              <div class="branding">Edu<span>Predict</span></div>
              <div class="tagline">ML Dropout Prediction Diagnostics Roster</div>
            </div>
            <div style="text-align: right;">
              <div style="font-size: 0.86rem; font-weight: 800; color: #ef4444;">RISK CATEGORY LEDGER</div>
              <div style="font-size: 0.74rem; color: #94a3b8; margin-top: 4px;">Active Record Set Count: ${filteredStudents.length} Students</div>
            </div>
          </div>

          <div class="meta-block">
            <span><strong>Department Scope:</strong> ${deptFilter}</span>
            <span><strong>System Threshold Restriction:</strong> ${riskFilter}</span>
            <span><strong>Timestamp:</strong> ${new Date().toLocaleString()}</span>
          </div>

          <table>
            <thead>
              <tr>
                <th style="padding: 12px 16px;">Student ID</th>
                <th style="padding: 12px 16px;">Name</th>
                <th style="padding: 12px 16px;">Department</th>
                <th style="padding: 12px 16px;">Attendance</th>
                <th style="padding: 12px 16px;">GPA</th>
                <th style="padding: 12px 16px; text-align: right;">Risk Category</th>
              </tr>
            </thead>
            <tbody>
              ${rows}
            </tbody>
          </table>

          <div class="footer">
            CONFIDENTIAL - Internal Student Success & Advising Operations ledger record. Distributed by EduPredict Diagnostic Platform.
          </div>
          <script>
            setTimeout(function() {
              window.print();
              window.close();
            }, 350);
          </script>
        </body>
      </html>
    `);
    printWindow.document.close();
    triggerAlert('Filtered analytics report generated in print format.', 'success');
  };

  const handleExportExcel = () => {
    const headers = ['Student ID', 'Name', 'Department', 'Attendance %', 'GPA', 'Risk Category'];
    const rows = filteredStudents.map(s => [
      `"${s.id.replace(/"/g, '""')}"`,
      `"${s.name.replace(/"/g, '""')}"`,
      `"${s.dept.replace(/"/g, '""')}"`,
      `"${s.attendance}%"`,
      `"${s.gpa}"`,
      `"${s.risk}"`
    ]);
    
    const csvContent = "\uFEFF" + [headers.join(','), ...rows.map(e => e.join(','))].join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    link.setAttribute("download", `edupredict_retention_report_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    triggerAlert('Filtered records exported as Excel/CSV successfully.', 'success');
  };

  return (
    <div className="fade-in" style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
      <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '16px' }}>
        <div>
          <h2 style={{ fontSize: '1.8rem', fontWeight: '800', color: 'var(--text-main)', letterSpacing: '-0.03em' }}>Analytics & Reports</h2>
          <p style={{ color: 'var(--text-muted)', marginTop: '4px', fontWeight: '500', fontSize: '0.92rem' }}>Export diagnostics worksheets, review high-risk student clusters, and compile academic summaries.</p>
        </div>
        <div style={{ display: 'flex', gap: '12px' }}>
          <button className="custom-button secondary" onClick={handleExportExcel}>📥 Export CSV</button>
          <button className="custom-button" onClick={handleExportPDF}>🖨️ Export PDF Report</button>
        </div>
      </header>

      {/* Preset Custom Views Header section */}
      <div className="dashboard-card" style={{ padding: '16px 24px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
          <span style={{ fontSize: '0.74rem', color: 'var(--text-muted)', fontWeight: '800', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
            Saved Filters / Custom Views Presets
          </span>
          <button className="custom-button" style={{ padding: '6px 14px', fontSize: '0.76rem' }} onClick={() => setShowPresetModal(true)}>
            💾 Save Current View Filter
          </button>
        </div>
        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
          {presets.map((preset, idx) => (
            <div
              key={idx}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '8px',
                padding: '6px 14px',
                borderRadius: '20px',
                border: '1px solid var(--border-color)',
                backgroundColor: (deptFilter === preset.dept && riskFilter === preset.risk) ? 'var(--primary-glow)' : 'var(--search-bg)',
                cursor: 'pointer',
                transition: 'var(--transition-smooth)'
              }}
            >
              <span onClick={() => handleLoadPreset(preset)} style={{ fontSize: '0.78rem', fontWeight: '750', color: (deptFilter === preset.dept && riskFilter === preset.risk) ? 'var(--primary)' : 'var(--text-dark)' }}>
                {preset.name}
              </span>
              <button
                onClick={() => handleDeletePreset(preset.name)}
                style={{
                  background: 'none',
                  border: 'none',
                  color: 'var(--text-muted)',
                  cursor: 'pointer',
                  fontSize: '0.86rem',
                  padding: '0 2px'
                }}
                title="Delete preset"
              >
                ✕
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* Roster Cards KPI */}
      <div className="content-grid-3" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '20px' }}>
        <div className="dashboard-card" style={{ padding: '20px' }}>
          <span style={{ fontSize: '0.74rem', color: 'var(--text-muted)', fontWeight: '800', textTransform: 'uppercase' }}>Academic Retention Index</span>
          <h3 style={{ fontSize: '1.8rem', fontWeight: '800', marginTop: '6px', color: 'var(--primary)' }}>86.4%</h3>
        </div>
        <div className="dashboard-card" style={{ padding: '20px' }}>
          <span style={{ fontSize: '0.74rem', color: 'var(--text-muted)', fontWeight: '800', textTransform: 'uppercase' }}>Department GPA Leader</span>
          <h3 style={{ fontSize: '1.8rem', fontWeight: '800', marginTop: '6px' }}>3.24 <span style={{ fontSize: '0.8rem', color: 'var(--text-dark)' }}>(Software Eng)</span></h3>
        </div>
        <div className="dashboard-card" style={{ padding: '20px' }}>
          <span style={{ fontSize: '0.74rem', color: 'var(--text-muted)', fontWeight: '800', textTransform: 'uppercase' }}>Total Flagged Anomalies</span>
          <h3 style={{ fontSize: '1.8rem', fontWeight: '800', marginTop: '6px', color: 'var(--danger)' }}>3 Alerts</h3>
        </div>
      </div>

      {/* Filter Parameters Form bar */}
      <div className="dashboard-card" style={{ padding: '20px', display: 'flex', flexWrap: 'wrap', gap: '16px', alignItems: 'center' }}>
        <div className="input-group" style={{ marginBottom: 0, flex: '1 1 200px' }}>
          <label className="input-label">Search Roster</label>
          <input
            type="text"
            placeholder="e.g. Zainab"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="custom-input"
          />
        </div>
        <div className="input-group" style={{ marginBottom: 0, flex: '1 1 200px' }}>
          <label className="input-label">Filter Department</label>
          <select value={deptFilter} onChange={e => setDeptFilter(e.target.value)} className="custom-input" style={{ cursor: 'pointer' }}>
            <option value="All">All Departments</option>
            <option value="Software Engineering">Software Engineering</option>
            <option value="Computer Science">Computer Science</option>
            <option value="Data Science">Data Science</option>
            <option value="Information Technology">Information Technology</option>
          </select>
        </div>
        <div className="input-group" style={{ marginBottom: 0, flex: '1 1 200px' }}>
          <label className="input-label">Filter Risk Level</label>
          <select value={riskFilter} onChange={e => setRiskFilter(e.target.value)} className="custom-input" style={{ cursor: 'pointer' }}>
            <option value="All">All Categories</option>
            <option value="High Risk">High Risk Only</option>
            <option value="Medium Risk">Medium Risk Only</option>
          </select>
        </div>
      </div>

      {/* Roster lists */}
      <div className="dashboard-card" style={{ padding: '24px' }}>
        <h3 style={{ fontSize: '1.05rem', fontWeight: '800', marginBottom: '16px', color: 'var(--text-main)' }}>High-Risk Student Interventions Registry</h3>
        <div className="table-container">
          <table className="custom-table">
            <thead>
              <tr>
                <th>Student ID</th>
                <th>Full Name</th>
                <th>Department</th>
                <th>Class Attendance</th>
                <th>Term GPA</th>
                <th>Risk Level</th>
              </tr>
            </thead>
            <tbody>
              {filteredStudents.length === 0 ? (
                <tr>
                  <td colSpan={6} style={{ textAlign: 'center', padding: '30px', color: 'var(--text-muted)' }}>
                    No student records match the active filter criteria.
                  </td>
                </tr>
              ) : (
                filteredStudents.map((s, idx) => (
                  <tr key={idx}>
                    <td style={{ fontWeight: '800', color: 'var(--primary)' }}>{s.id}</td>
                    <td style={{ fontWeight: '750' }}>{s.name}</td>
                    <td style={{ fontWeight: '600' }}>{s.dept}</td>
                    <td style={{ fontWeight: '850', color: s.attendance < 70 ? 'var(--danger)' : 'var(--warning)' }}>{s.attendance}%</td>
                    <td style={{ fontWeight: '850', color: s.gpa < 2.5 ? 'var(--danger)' : 'var(--warning)' }}>{s.gpa}</td>
                    <td>
                      <span className={`badge ${s.risk === 'High Risk' ? 'danger' : 'warning'}`}>
                        {s.risk}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Saved View Preset Modal */}
      {showPresetModal && (
        <div style={{
          position: 'fixed', top: 0, left: 0, width: '100%', height: '100vh',
          backgroundColor: 'rgba(15, 23, 42, 0.4)', backdropFilter: 'blur(4px)',
          display: 'flex', justifyContent: 'center', alignItems: 'center', zIndex: 2000
        }}>
          <form onSubmit={handleSavePreset} className="glass-panel fade-in" style={{ width: '100%', maxWidth: '400px', padding: '24px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid var(--border-color)', paddingBottom: '10px' }}>
              <h3 style={{ fontSize: '1.05rem', fontWeight: '850', color: 'var(--text-main)' }}>Save Active View Preset</h3>
              <button type="button" onClick={() => setShowPresetModal(false)} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', fontSize: '1.2rem', cursor: 'pointer' }}>✕</button>
            </div>
            
            <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', lineHeight: '1.4' }}>
              Save current parameters (Dept: <strong>{deptFilter}</strong>, Risk: <strong>{riskFilter}</strong>) as a custom view.
            </p>

            <div className="input-group" style={{ marginBottom: 0 }}>
              <label className="input-label">Preset View Name</label>
              <input
                type="text"
                placeholder="e.g. Data Science High Risk Views"
                value={newPresetName}
                onChange={e => setNewPresetName(e.target.value)}
                className="custom-input"
                required
              />
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '10px' }}>
              <button type="button" className="custom-button secondary" onClick={() => setShowPresetModal(false)}>Cancel</button>
              <button type="submit" className="custom-button">Save Preset</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

export default AnalyticsReports;
