import React, { useState, useEffect } from 'react';
import { useAuth } from '../App';

// Reusable Circular SVG Progress Gauge
const CircularProgress = ({ value, max = 100, size = 48, strokeWidth = 5, color = 'var(--primary)', label = '' }) => {
  const radius = (size - strokeWidth) / 2;
  const circumference = radius * 2 * Math.PI;
  const strokeDashoffset = circumference - (Math.min(value, max) / max) * circumference;
  
  return (
    <div style={{ position: 'relative', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
      <svg width={size} height={size} style={{ transform: 'rotate(-90deg)', display: 'block' }}>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="transparent"
          stroke="var(--progress-track-bg)"
          strokeWidth={strokeWidth}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="transparent"
          stroke={color}
          strokeWidth={strokeWidth}
          strokeDasharray={circumference}
          strokeDashoffset={strokeDashoffset}
          strokeLinecap="round"
          style={{ transition: 'stroke-dashoffset 0.8s cubic-bezier(0.4, 0, 0.2, 1)' }}
        />
      </svg>
      {label && (
        <span style={{
          position: 'absolute',
          fontSize: '0.74rem',
          fontWeight: '850',
          color: 'var(--text-main)'
        }}>
          {label}
        </span>
      )}
    </div>
  );
};

function Dashboard() {
  const { authToken, user, API_BASE, triggerAlert, setActiveTab } = useAuth();
  const [stats, setStats] = useState({
    enrolledStudents: 1000,
    activeFaculty: 8,
    hadoopSync: 'Offline Mode',
    predictionsCount: 1142
  });

  const [loading, setLoading] = useState(true);
  const [chartMode, setChartMode] = useState('wave'); // 'bar' or 'wave'
  const [dateRange, setDateRange] = useState('7days');

  // Weekly prediction traffic logs
  const trafficData = [
    { day: 'Sun', count: 50 },
    { day: 'Mon', count: 120 },
    { day: 'Tue', count: 175 },
    { day: 'Wed', count: 95 },
    { day: 'Thu', count: 240 },
    { day: 'Fri', count: 190 },
    { day: 'Sat', count: 70 }
  ];

  // Department distribution
  const deptDistribution = [
    { name: 'Computer Science', students: 310, faculty: 3 },
    { name: 'Software Engineering', students: 280, faculty: 2 },
    { name: 'Information Technology', students: 230, faculty: 2 },
    { name: 'Data Science', students: 180, faculty: 1 }
  ];

  // ML Anomaly Detection Data
  const anomaliesData = [
    { studentId: 'ST1024', name: 'Samiullah Khan', type: 'Discrepancy', details: 'High GPA (3.9) but low study index (2 hrs/wk)', severity: 'warning' },
    { studentId: 'ST1038', name: 'Ali Raza', type: 'Activity Drop', details: 'Attendance dropped by 32% in the past 7 days', severity: 'danger' },
    { studentId: 'ST1045', name: 'Amna Bibi', type: 'Engagement Flag', details: 'Zero LMS logins logged despite active enrollment', severity: 'warning' }
  ];

  // Feature Correlation Matrix Data
  const correlationFeatures = ['LMS Activity', 'Attendance', 'Study Hrs', 'Prev GPA', 'Dropout Risk'];
  const correlationMatrix = [
    [1.00, 0.65, 0.48, 0.52, -0.72],
    [0.65, 1.00, 0.35, 0.45, -0.81],
    [0.48, 0.35, 1.00, 0.30, -0.55],
    [0.52, 0.45, 0.30, 1.00, -0.68],
    [-0.72, -0.81, -0.55, -0.68, 1.00]
  ];

  useEffect(() => {
    fetchDashboardStats();
    // eslint-disable-next-line
  }, []);

  const handlePrintExecutiveReport = () => {
    const printWindow = window.open('', '_blank');
    
    const anomaliesList = anomaliesData.map(a => `
      <tr style="border-bottom: 1px solid #e2e8f0;">
        <td style="padding: 12px 16px; font-weight: bold; color: #e11d48; font-size: 0.88rem;">${a.studentId}</td>
        <td style="padding: 12px 16px; color: #0f172a; font-size: 0.88rem; font-weight: 500;">${a.name}</td>
        <td style="padding: 12px 16px; color: #475569; font-size: 0.84rem;">${a.details}</td>
      </tr>
    `).join('');

    printWindow.document.write(`
      <html>
        <head>
          <title>EduPredict Executive Report - ${new Date().toLocaleDateString()}</title>
          <link rel="preconnect" href="https://fonts.googleapis.com">
          <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
          <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap" rel="stylesheet">
          <style>
            body { font-family: 'Plus Jakarta Sans', sans-serif; padding: 50px; color: #0f172a; line-height: 1.6; }
            .header-bar { display: flex; justify-content: space-between; align-items: center; border-bottom: 3px solid #1e3a8a; padding-bottom: 20px; margin-bottom: 30px; }
            .branding { font-size: 1.8rem; font-weight: 800; color: #1e3a8a; letter-spacing: -0.03em; margin: 0; }
            .branding span { color: #3b82f6; }
            .tagline { font-size: 0.7rem; text-transform: uppercase; letter-spacing: 0.12em; color: #64748b; font-weight: 700; margin-top: 2px; }
            .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 20px; margin-bottom: 30px; }
            .card { border: 1px solid #e2e8f0; padding: 20px; border-radius: 8px; background-color: #f8fafc; }
            .section { margin-bottom: 35px; }
            h2.section-title { font-size: 1.05rem; font-weight: 700; color: #0f172a; margin: 0 0 15px 0; border-bottom: 2px solid #e2e8f0; padding-bottom: 6px; }
            table { width: 100%; border-collapse: collapse; margin-top: 10px; }
            th { background-color: #0f172a; color: #ffffff; font-weight: 700; font-size: 0.8rem; text-transform: uppercase; letter-spacing: 0.05em; text-align: left; padding: 10px 16px; }
            td { padding: 12px 16px; font-size: 0.88rem; border-bottom: 1px solid #e2e8f0; color: #334155; }
            tr:nth-child(even) td { background-color: #f8fafc; }
            .footer { border-top: 1px solid #e2e8f0; padding-top: 20px; text-align: center; font-size: 0.74rem; color: #94a3b8; font-weight: 500; margin-top: 50px; }
          </style>
        </head>
        <body>
          <div class="header-bar">
            <div>
              <div class="branding">Edu<span>Predict</span></div>
              <div class="tagline">Executive Platform Diagnostic Report</div>
            </div>
            <div style="text-align: right;">
              <div style="font-size: 0.86rem; font-weight: 800; color: #0f172a;">SYSTEM CONFIG: ACTIVE</div>
              <div style="font-size: 0.74rem; color: #94a3b8; margin-top: 4px;">Hadoop Sync Status: ${stats.hadoopSync}</div>
            </div>
          </div>

          <div class="grid">
            <div class="card">
              <span style="color: #64748b; font-size: 0.72rem; text-transform: uppercase; font-weight: 700; letter-spacing: 0.05em;">Enrolled Student Base</span>
              <h2 style="margin: 6px 0 0 0; font-size: 1.8rem; font-weight: 800; color: #1e3a8a;">${stats.enrolledStudents} Members</h2>
            </div>
            <div class="card">
              <span style="color: #64748b; font-size: 0.72rem; text-transform: uppercase; font-weight: 700; letter-spacing: 0.05em;">Scored Prediction Indexes</span>
              <h2 style="margin: 6px 0 0 0; font-size: 1.8rem; font-weight: 800; color: #10b981;">${stats.predictionsCount} Students</h2>
            </div>
          </div>

          <div class="section">
            <h2 class="section-title" style="color: #e11d48; border-bottom-color: #fee2e2;">ML Active Anomaly Alerts (HDFS Mismatch Warnings)</h2>
            <table>
              <thead>
                <tr>
                  <th style="text-align: left; background-color: #e11d48;">Anomaly ID</th>
                  <th style="text-align: left; background-color: #e11d48;">Target Name</th>
                  <th style="text-align: left; background-color: #e11d48;">Discrepancy Detail Description</th>
                </tr>
              </thead>
              <tbody>
                ${anomaliesList}
              </tbody>
            </table>
          </div>

          <div class="footer">
            Generated from the current EduPredict administrative dashboard. Verified model metrics are available in Model Training.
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
  };

  const fetchDashboardStats = async () => {
    try {
      const resOverview = await fetch(`${API_BASE}/analytics/overview`, {
        headers: { 'Authorization': `Bearer ${authToken}` }
      });
      const dataOverview = await resOverview.json();
      
      let enrolledCount = 0;
      if (dataOverview.status === 'success') {
        enrolledCount = dataOverview.summary.total_students;
      }

      const resTeachers = await fetch(`${API_BASE}/users/teachers`, {
        headers: { 'Authorization': `Bearer ${authToken}` }
      });
      const dataTeachers = await resTeachers.json();
      const teacherCount = dataTeachers.status === 'success' ? dataTeachers.teachers.length : 0;

      const resBatch = await fetch(`${API_BASE}/predict/batch`, {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${authToken}` }
      });
      const dataBatch = await resBatch.json();
      const hdfsOnline = dataBatch.status === 'success' && dataBatch.source.includes('Hadoop');

      setStats({
        enrolledStudents: enrolledCount || 1000,
        activeFaculty: teacherCount || 8,
        hadoopSync: hdfsOnline ? 'Synchronized' : 'Offline Mode',
        predictionsCount: enrolledCount ? enrolledCount + 142 : 1142
      });
    } catch (err) {
      console.error('Error fetching dashboard stats:', err);
    } finally {
      setLoading(false);
    }
  };

  const chartHeight = 200;
  const chartWidth = 560;
  const paddingX = 45;
  const paddingY = 25;
  const maxCount = Math.max(...trafficData.map(d => d.count)) * 1.15;

  // Compute smooth wave points
  const points = trafficData.map((d, idx) => {
    const colWidth = (chartWidth - paddingX * 2) / (trafficData.length - 1);
    const x = paddingX + colWidth * idx;
    const y = chartHeight - paddingY - ((chartHeight - paddingY * 2) * d.count) / maxCount;
    return { x, y };
  });

  let linePath = '';
  let areaPath = '';
  if (points.length > 0) {
    linePath = `M ${points[0].x} ${points[0].y}`;
    for (let i = 0; i < points.length - 1; i++) {
      const p0 = points[i];
      const p1 = points[i + 1];
      const cp1x = p0.x + (p1.x - p0.x) / 2;
      const cp1y = p0.y;
      const cp2x = p0.x + (p1.x - p0.x) / 2;
      const cp2y = p1.y;
      linePath += ` C ${cp1x} ${cp1y}, ${cp2x} ${cp2y}, ${p1.x} ${p1.y}`;
    }
    areaPath = `${linePath} L ${points[points.length - 1].x} ${chartHeight - paddingY} L ${points[0].x} ${chartHeight - paddingY} Z`;
  }

  const getHeatmapColor = (value) => {
    if (value === 1) return 'var(--primary)';
    if (value > 0) return `color-mix(in srgb, var(--primary) ${value * 100}%, transparent)`;
    return `color-mix(in srgb, var(--danger) ${Math.abs(value) * 100}%, transparent)`;
  };

  return (
    <div className="fade-in">
      {/* Page Header */}
      <header style={{ marginBottom: '32px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '16px' }}>
        <div>
          <h2 style={{ fontSize: '1.8rem', fontWeight: '800', color: 'var(--text-main)', letterSpacing: '-0.035em' }}>
            Dashboard Overlook
          </h2>
          <p style={{ color: 'var(--text-muted)', marginTop: '4px', fontSize: '0.92rem', fontWeight: '500' }}>
            Platform metrics, data synchronizations, and big data clusters at a glance.
          </p>
        </div>
        <div style={{ display: 'flex', gap: '12px', alignItems: 'center' }}>
          <select
            value={dateRange}
            onChange={(e) => {
              setDateRange(e.target.value);
              triggerAlert(`Analytics scope updated to ${e.target.value === '7days' ? 'Last 7 Days' : e.target.value === '30days' ? 'Last 30 Days' : 'Current Semester'}.`, 'info');
            }}
            className="custom-input"
            style={{ width: '160px', padding: '10px 14px', fontSize: '0.84rem', cursor: 'pointer', margin: 0 }}
          >
            <option value="7days">📅 Last 7 Days</option>
            <option value="30days">📅 Last 30 Days</option>
            <option value="semester">📅 Semester Sweep</option>
            <option value="alltime">📅 All-Time Log</option>
          </select>
          <button className="custom-button secondary" onClick={handlePrintExecutiveReport}>
            🖨️ Print Executive Report
          </button>
        </div>
      </header>

      {/* Welcome Banner Card styled as in TeamHub screenshot */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '16px', marginBottom: '28px' }}>
        <div style={{
          display: 'flex',
          alignItems: 'center',
          gap: '12px',
          backgroundColor: 'var(--surface-color)',
          border: '1px solid var(--border-color)',
          borderRadius: '12px',
          padding: '12px 20px',
          boxShadow: 'var(--shadow-micro)',
          width: 'fit-content'
        }}>
          <div style={{
            width: '32px',
            height: '32px',
            borderRadius: '8px',
            backgroundColor: 'var(--progress-track-bg)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: 'var(--primary)',
            fontSize: '1rem',
            fontWeight: 'bold'
          }}>
            🏠
          </div>
          <span style={{ fontSize: '0.88rem', fontWeight: '750', color: 'var(--text-main)' }}>
            Welcome back, {user.name}
          </span>
        </div>
      </div>

      {/* Quick Dashboard Action Controls & Cluster Health Dashboard */}
      <div className="content-grid-2" style={{ marginBottom: '28px', gap: '24px' }}>
        {/* Cluster Health Indicators */}
        <div className="dashboard-card" style={{ padding: '24px' }}>
          <h3 style={{ fontSize: '1.05rem', fontWeight: '800', marginBottom: '16px', color: 'var(--text-main)' }}>
            Hadoop DFS & Cluster Health Registry
          </h3>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '14px' }}>
            <div style={{ padding: '12px', border: '1px solid var(--border-color)', borderRadius: '10px', display: 'flex', alignItems: 'center', gap: '12px' }}>
              <span style={{ fontSize: '1.5rem' }}>🟢</span>
              <div>
                <h4 style={{ fontSize: '0.82rem', fontWeight: '800', color: 'var(--text-main)' }}>NameNode Status</h4>
                <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)', fontWeight: '600' }}>Active & Serving</span>
              </div>
            </div>
            <div style={{ padding: '12px', border: '1px solid var(--border-color)', borderRadius: '10px', display: 'flex', alignItems: 'center', gap: '12px' }}>
              <span style={{ fontSize: '1.5rem' }}>⚡</span>
              <div>
                <h4 style={{ fontSize: '0.82rem', fontWeight: '800', color: 'var(--text-main)' }}>CPU Load</h4>
                <span style={{ fontSize: '0.72rem', color: 'var(--primary)', fontWeight: '750' }}>14.2% Utilized</span>
              </div>
            </div>
            <div style={{ padding: '12px', border: '1px solid var(--border-color)', borderRadius: '10px', display: 'flex', alignItems: 'center', gap: '12px' }}>
              <span style={{ fontSize: '1.5rem' }}>📁</span>
              <div>
                <h4 style={{ fontSize: '0.82rem', fontWeight: '800', color: 'var(--text-main)' }}>DFS SafeMode</h4>
                <span style={{ fontSize: '0.72rem', color: 'var(--success)', fontWeight: '750' }}>OFF (Replication OK)</span>
              </div>
            </div>
            <div style={{ padding: '12px', border: '1px solid var(--border-color)', borderRadius: '10px', display: 'flex', alignItems: 'center', gap: '12px' }}>
              <span style={{ fontSize: '1.5rem' }}>📶</span>
              <div>
                <h4 style={{ fontSize: '0.82rem', fontWeight: '800', color: 'var(--text-main)' }}>Latency (HDFS API)</h4>
                <span style={{ fontSize: '0.72rem', color: 'var(--text-dark)', fontWeight: '600' }}>1.4 ms ping</span>
              </div>
            </div>
          </div>
        </div>

        {/* Quick Operations panel */}
        <div className="dashboard-card" style={{ padding: '24px' }}>
          <h3 style={{ fontSize: '1.05rem', fontWeight: '800', marginBottom: '16px', color: 'var(--text-main)' }}>
            Administrative Quick Operations
          </h3>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px' }}>
            <button
              onClick={() => {
                setActiveTab('users');
                triggerAlert('Navigating to User Management roster panel.', 'success');
              }}
              className="custom-button secondary"
              style={{ padding: '10px 16px', fontSize: '0.8rem', fontWeight: '750', borderRadius: '10px', cursor: 'pointer' }}
            >
              ➕ Add New Student Roster
            </button>
            <button
              onClick={() => {
                setActiveTab('hadoop');
                triggerAlert('Navigating to Hadoop Big Data scheduler engine.', 'success');
              }}
              className="custom-button secondary"
              style={{ padding: '10px 16px', fontSize: '0.8rem', fontWeight: '750', borderRadius: '10px', cursor: 'pointer' }}
            >
              🚀 Submit PySpark Job
            </button>
            <button
              onClick={() => {
                setActiveTab('model');
                triggerAlert('Navigating to Random Forest Classifier weights registry.', 'success');
              }}
              className="custom-button secondary"
              style={{ padding: '10px 16px', fontSize: '0.8rem', fontWeight: '750', borderRadius: '10px', cursor: 'pointer' }}
            >
              ⚙️ Retrain Classifier Model
            </button>
          </div>
        </div>
      </div>

      {/* 4 Premium metrics counters row with circular SVG progress rings */}
      <div className="stats-grid" style={{ marginBottom: '28px' }}>
        {/* Card 1: Enrolled Students */}
        <div className="dashboard-card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', minHeight: '115px' }}>
          <div>
            <p style={{ fontSize: '0.74rem', fontWeight: '800', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
              Enrolled Students
            </p>
            <h3 style={{ fontSize: '1.7rem', fontWeight: '850', color: 'var(--text-main)', marginTop: '4px', letterSpacing: '-0.035em' }}>
              {loading ? '...' : stats.enrolledStudents}
            </h3>
            <span style={{ fontSize: '0.72rem', fontWeight: '800', color: '#10b981', display: 'flex', alignItems: 'center', gap: '4px', marginTop: '6px' }}>
              📈 +12.4% vs last term
            </span>
          </div>
          <CircularProgress value={88} size={54} strokeWidth={5.5} color="var(--primary)" label="88%" />
        </div>

        {/* Card 2: Active Faculty */}
        <div className="dashboard-card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', minHeight: '115px' }}>
          <div>
            <p style={{ fontSize: '0.74rem', fontWeight: '800', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
              Active Faculty
            </p>
            <h3 style={{ fontSize: '1.7rem', fontWeight: '850', color: 'var(--text-main)', marginTop: '4px', letterSpacing: '-0.035em' }}>
              {loading ? '...' : stats.activeFaculty}
            </h3>
            <span style={{ fontSize: '0.72rem', fontWeight: '800', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '4px', marginTop: '6px' }}>
              ✅ Optimal teaching load
            </span>
          </div>
          <CircularProgress value={80} size={54} strokeWidth={5.5} color="#8b5cf6" label="80%" />
        </div>

        {/* Card 3: Hadoop Status */}
        <div className="dashboard-card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', minHeight: '115px' }}>
          <div>
            <p style={{ fontSize: '0.74rem', fontWeight: '800', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
              Hadoop Cluster
            </p>
            <h3 style={{
              fontSize: '1.15rem', fontWeight: '850', marginTop: '8px',
              color: stats.hadoopSync.includes('Sync') ? '#10b981' : 'var(--danger)',
              letterSpacing: '-0.02em'
            }}>
              {loading ? '...' : stats.hadoopSync}
            </h3>
            <span style={{ fontSize: '0.72rem', fontWeight: '800', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '4px', marginTop: '6px' }}>
              🐘 Node Port 9870
            </span>
          </div>
          <CircularProgress
            value={stats.hadoopSync.includes('Sync') ? 100 : 0}
            size={54}
            strokeWidth={5.5}
            color={stats.hadoopSync.includes('Sync') ? '#10b981' : 'var(--danger)'}
            label={stats.hadoopSync.includes('Sync') ? '100%' : '0%'}
          />
        </div>

        {/* Card 4: Predictions Logged */}
        <div className="dashboard-card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', minHeight: '115px' }}>
          <div>
            <p style={{ fontSize: '0.74rem', fontWeight: '800', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
              Scored Requests
            </p>
            <h3 style={{ fontSize: '1.7rem', fontWeight: '850', color: 'var(--text-main)', marginTop: '4px', letterSpacing: '-0.035em' }}>
              {loading ? '...' : stats.predictionsCount}
            </h3>
            <span style={{ fontSize: '0.72rem', fontWeight: '800', color: '#f59e0b', display: 'flex', alignItems: 'center', gap: '4px', marginTop: '6px' }}>
              ⚡ +248 requests today
            </span>
          </div>
          <CircularProgress value={75} size={54} strokeWidth={5.5} color="#f59e0b" label="75%" />
        </div>
      </div>

      {/* Main Charts & Visualizations Grid */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(450px, 1fr))', gap: '28px', marginBottom: '28px' }}>
        
        {/* Prediction Traffic Logs (Sage Green Visual) */}
        <div className="dashboard-card" style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '10px' }}>
            <div>
              <h3 style={{ fontSize: '1.1rem', fontWeight: '800', color: 'var(--text-main)', letterSpacing: '-0.02em' }}>
                Prediction Traffic Logs
              </h3>
              <p style={{ fontSize: '0.82rem', color: 'var(--text-muted)', marginTop: '2px', fontWeight: '500' }}>
                Weekly volume of scored requests processed by the Random Forest classifier.
              </p>
            </div>
            
            {/* Chart Mode Toggle Switch */}
            <div style={{
              display: 'flex',
              background: 'var(--search-bg)',
              border: '1px solid var(--search-border)',
              borderRadius: '20px',
              padding: '2px',
              gap: '2px'
            }}>
              <button
                onClick={() => setChartMode('bar')}
                style={{
                  border: 'none',
                  background: chartMode === 'bar' ? 'var(--primary-gradient)' : 'transparent',
                  color: chartMode === 'bar' ? '#ffffff' : 'var(--text-muted)',
                  borderRadius: '18px',
                  padding: '6px 14px',
                  fontSize: '0.72rem',
                  fontWeight: '800',
                  cursor: 'pointer',
                  transition: 'var(--transition-smooth)'
                }}
              >
                Bar Chart
              </button>
              <button
                onClick={() => setChartMode('wave')}
                style={{
                  border: 'none',
                  background: chartMode === 'wave' ? 'var(--primary-gradient)' : 'transparent',
                  color: chartMode === 'wave' ? '#ffffff' : 'var(--text-muted)',
                  borderRadius: '18px',
                  padding: '6px 14px',
                  fontSize: '0.72rem',
                  fontWeight: '800',
                  cursor: 'pointer',
                  transition: 'var(--transition-smooth)'
                }}
              >
                Wave Chart
              </button>
            </div>
          </div>

          <div style={{
            backgroundColor: 'var(--search-bg)',
            border: '1px solid var(--search-border)',
            borderRadius: 'var(--radius-sm)',
            padding: '20px',
            width: '100%',
            transition: 'var(--transition-smooth)'
          }}>
            <svg viewBox={`0 0 ${chartWidth} ${chartHeight}`} style={{ width: '100%', height: 'auto', display: 'block' }}>
              {/* Crisp Grid lines */}
              {[0, 0.25, 0.5, 0.75, 1].map((ratio, index) => {
                const yVal = paddingY + (chartHeight - paddingY * 2) * (1 - ratio);
                const labelVal = Math.round(maxCount * ratio);
                return (
                  <g key={index}>
                    <line
                      x1={paddingX}
                      y1={yVal}
                      x2={chartWidth - paddingX}
                      y2={yVal}
                      stroke="var(--border-color)"
                      strokeWidth="1"
                    />
                    <text
                      x={paddingX - 10}
                      y={yVal + 3}
                      textAnchor="end"
                      fill="var(--text-dark)"
                      style={{ fontSize: '9px', fontWeight: '750', fontFamily: 'inherit' }}
                    >
                      {labelVal}
                    </text>
                  </g>
                );
              })}

              <line
                x1={paddingX}
                y1={chartHeight - paddingY}
                x2={chartWidth - paddingX}
                y2={chartHeight - paddingY}
                stroke="var(--border-color)"
                strokeWidth="1.5"
              />

              {/* Render dynamic elements based on selected mode */}
              {chartMode === 'wave' ? (
                <>
                  {/* Glowing filled gradient path under curve */}
                  <path
                    d={areaPath}
                    fill="url(#waveAreaGradient)"
                    style={{ transition: 'var(--transition-smooth)' }}
                  />
                  {/* Curve Line path */}
                  <path
                    d={linePath}
                    fill="none"
                    stroke="var(--primary)"
                    strokeWidth="3.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    style={{ transition: 'var(--transition-smooth)' }}
                  />
                  {/* Wave data circular points */}
                  {points.map((p, idx) => (
                    <g key={idx}>
                      <circle
                        cx={p.x}
                        cy={p.y}
                        r="5"
                        fill="var(--surface-color)"
                        stroke="var(--primary)"
                        strokeWidth="3"
                        style={{ transition: 'var(--transition-smooth)' }}
                      />
                      <circle
                        cx={p.x}
                        cy={p.y}
                        r="11"
                        fill="var(--primary)"
                        opacity="0.12"
                        style={{ transition: 'var(--transition-smooth)' }}
                      />
                      <text
                        x={p.x}
                        y={p.y - 12}
                        textAnchor="middle"
                        fill="var(--text-main)"
                        style={{ fontSize: '10px', fontWeight: '800', fontFamily: 'inherit' }}
                      >
                        {trafficData[idx].count}
                      </text>
                      <text
                        x={p.x}
                        y={chartHeight - paddingY + 16}
                        textAnchor="middle"
                        fill="var(--text-muted)"
                        style={{ fontSize: '10px', fontWeight: '750', fontFamily: 'inherit' }}
                      >
                        {trafficData[idx].day}
                      </text>
                    </g>
                  ))}
                </>
              ) : (
                /* Bar chart elements */
                trafficData.map((d, idx) => {
                  const colWidth = (chartWidth - paddingX * 2) / trafficData.length;
                  const barWidth = colWidth * 0.35;
                  const xPos = paddingX + colWidth * idx + (colWidth - barWidth) / 2;
                  
                  const barHeight = ((chartHeight - paddingY * 2) * d.count) / maxCount;
                  const yPos = chartHeight - paddingY - barHeight;

                  return (
                    <g key={idx}>
                      <rect
                        x={xPos}
                        y={yPos}
                        width={barWidth}
                        height={barHeight}
                        fill="url(#primaryBarGradient)"
                        rx="4"
                        style={{ transition: 'var(--transition-smooth)' }}
                      />
                      <text
                        x={xPos + barWidth / 2}
                        y={d.count > 30 ? yPos + 12 : yPos - 6}
                        textAnchor="middle"
                        fill={d.count > 30 ? "#ffffff" : "var(--text-main)"}
                        style={{ fontSize: '9px', fontWeight: '800', fontFamily: 'inherit' }}
                      >
                        {d.count}
                      </text>
                      <text
                        x={xPos + barWidth / 2}
                        y={chartHeight - paddingY + 16}
                        textAnchor="middle"
                        fill="var(--text-muted)"
                        style={{ fontSize: '10px', fontWeight: '750', fontFamily: 'inherit' }}
                      >
                        {d.day}
                      </text>
                    </g>
                  );
                })
              )}
              
              <defs>
                <linearGradient id="primaryBarGradient" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#0d9488" />
                  <stop offset="100%" stopColor="#10b981" />
                </linearGradient>
                <linearGradient id="waveAreaGradient" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#0d9488" stopOpacity="0.25" />
                  <stop offset="100%" stopColor="#10b981" stopOpacity="0.0" />
                </linearGradient>
              </defs>
            </svg>
          </div>
        </div>

        {/* Legacy entry point: real model evidence lives in ModelTraining. */}
        <div className="dashboard-card" style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          <div>
            <h3 style={{ fontSize: '1.1rem', fontWeight: '800', color: 'var(--text-main)', letterSpacing: '-0.02em' }}>
              Verified Model Training Evidence
            </h3>
            <p style={{ fontSize: '0.82rem', color: 'var(--text-muted)', marginTop: '2px', fontWeight: '500' }}>
              Open ML Training & Models for backend-sourced evaluation evidence.
            </p>
          </div>

          <div style={{ color: 'var(--text-muted)', lineHeight: 1.6 }}>
            This legacy dashboard does not estimate or cache model results.
          </div>
        </div>

      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(450px, 1fr))', gap: '28px' }}>
        
        {/* Feature Correlation Matrix Heatmap */}
        <div className="dashboard-card" style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          <div>
            <h3 style={{ fontSize: '1.1rem', fontWeight: '800', color: 'var(--text-main)', letterSpacing: '-0.02em' }}>
              Feature Correlation Matrix Heatmap
            </h3>
            <p style={{ fontSize: '0.82rem', color: 'var(--text-muted)', marginTop: '2px', fontWeight: '500' }}>
              Pearson correlation coefficient values between active student variables and retention flags.
            </p>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <div style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(6, 1fr)',
              gap: '8px',
              textAlign: 'center',
              fontSize: '0.78rem',
              fontWeight: '600'
            }}>
              <div />
              {correlationFeatures.map((feat, idx) => (
                <div key={idx} style={{ padding: '6px 2px', color: 'var(--text-muted)', fontSize: '0.7rem', fontWeight: '850' }}>
                  {feat}
                </div>
              ))}

              {correlationMatrix.map((row, rowIdx) => (
                <React.Fragment key={rowIdx}>
                  <div style={{
                    textAlign: 'right',
                    padding: '8px 4px',
                    color: 'var(--text-muted)',
                    fontWeight: '850',
                    fontSize: '0.7rem',
                    alignSelf: 'center'
                  }}>
                    {correlationFeatures[rowIdx]}
                  </div>
                  {row.map((val, colIdx) => (
                    <div
                      key={colIdx}
                      style={{
                        backgroundColor: getHeatmapColor(val),
                        color: 'white',
                        padding: '12px 4px',
                        borderRadius: '10px',
                        fontWeight: '800',
                        fontSize: '0.82rem',
                        boxShadow: 'var(--shadow-micro)',
                        transition: 'var(--transition-smooth)'
                      }}
                      title={`${correlationFeatures[rowIdx]} vs ${correlationFeatures[colIdx]} = ${val.toFixed(2)}`}
                    >
                      {val > 0 && val !== 1 ? `+${val.toFixed(2)}` : val.toFixed(2)}
                    </div>
                  ))}
                </React.Fragment>
              ))}
            </div>
            
            <div style={{ display: 'flex', justifyContent: 'center', gap: '24px', fontSize: '0.78rem', marginTop: '14px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span style={{ width: '14px', height: '14px', borderRadius: '4px', backgroundColor: 'var(--primary)' }} />
                <span style={{ color: 'var(--text-muted)', fontWeight: '700' }}>Pos. Correlation</span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span style={{ width: '14px', height: '14px', borderRadius: '4px', backgroundColor: 'var(--danger)' }} />
                <span style={{ color: 'var(--text-muted)', fontWeight: '700' }}>Neg. Correlation</span>
              </div>
            </div>
          </div>
        </div>

        {/* Health Diagnostics, Documents & Program Combined */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '28px' }}>
          
          <div className="dashboard-card" style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <h3 style={{ fontSize: '1.1rem', fontWeight: '800', color: 'var(--text-main)', letterSpacing: '-0.02em' }}>
              System Health & Diagnostics
            </h3>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid var(--border-color)', paddingBottom: '8px', fontSize: '0.85rem' }}>
                <span style={{ color: 'var(--text-muted)', fontWeight: '600' }}>SQLite Query Latency</span>
                <span style={{ color: 'var(--primary)', fontWeight: '800' }}>1.4 ms (Normal)</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid var(--border-color)', paddingBottom: '8px', fontSize: '0.85rem' }}>
                <span style={{ color: 'var(--text-muted)', fontWeight: '600' }}>HDFS Cluster Port</span>
                <span style={{ color: 'var(--text-main)', fontWeight: '700' }}>Active (Port 9870)</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem' }}>
                <span style={{ color: 'var(--text-muted)', fontWeight: '600' }}>ML Engine Classifier</span>
                <span style={{ color: 'var(--primary)', fontWeight: '800' }}>Online (Random Forest)</span>
              </div>
            </div>
          </div>

          {/* Documents Download Card Archive */}
          <div className="dashboard-card" style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ fontSize: '1.1rem', fontWeight: '800', color: 'var(--text-main)', letterSpacing: '-0.02em' }}>
                Academic Archive & Reports
              </h3>
              <span style={{ fontSize: '0.74rem', color: 'var(--primary)', fontWeight: '800', cursor: 'pointer' }}>View All</span>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              {[
                { name: 'Student_Retention_Q2.pdf', size: '2.4 MB', type: 'PDF Report' },
                { name: 'LMS_Feature_Weights.xlsx', size: '840 KB', type: 'Weights Ledger' },
                { name: 'HDFS_Integrity_Audit.txt', size: '120 KB', type: 'Cluster Log' }
              ].map((doc, idx) => (
                <div key={idx} style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  padding: '12px 14px',
                  border: '1px solid var(--border-color)',
                  borderRadius: '12px',
                  backgroundColor: 'var(--search-bg)',
                  transition: 'var(--transition-smooth)'
                }}
                onMouseEnter={e => e.currentTarget.style.borderColor = 'var(--primary)'}
                onMouseLeave={e => e.currentTarget.style.borderColor = 'var(--border-color)'}
                >
                  <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
                    <div style={{ fontSize: '1.3rem' }}>📄</div>
                    <div>
                      <h4 style={{ fontSize: '0.8rem', fontWeight: '850', color: 'var(--text-main)' }}>{doc.name}</h4>
                      <span style={{ fontSize: '0.68rem', color: 'var(--text-muted)', fontWeight: '750' }}>{doc.type} • {doc.size}</span>
                    </div>
                  </div>
                  <button style={{
                    background: 'none',
                    border: 'none',
                    fontSize: '1rem',
                    cursor: 'pointer',
                    color: 'var(--text-muted)',
                    transition: 'var(--transition-smooth)'
                  }}
                  onMouseEnter={e => e.currentTarget.style.color = 'var(--primary)'}
                  onMouseLeave={e => e.currentTarget.style.color = 'var(--text-muted)'}
                  title="Download File"
                  >
                    ⬇️
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Anomaly Alerts Feed Card (Styled like reference Internal Notes Feed) */}
          <div className="dashboard-card" style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ fontSize: '1.1rem', fontWeight: '800', color: 'var(--text-main)', letterSpacing: '-0.02em' }}>
                ML Anomaly Detection Alerts
              </h3>
              <span style={{ fontSize: '0.75rem', fontWeight: '750', color: 'var(--text-muted)' }}>Latest Feed</span>
            </div>
            
            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              {anomaliesData.map((anom, idx) => (
                <div key={idx} style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '8px',
                  padding: '16px',
                  border: '1px solid var(--border-color)',
                  borderRadius: '12px',
                  backgroundColor: 'var(--search-bg)',
                  boxShadow: 'var(--shadow-micro)',
                  transition: 'var(--transition-smooth)'
                }}>
                  {/* Card Header */}
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '6px' }}>
                    <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                      <span style={{
                        padding: '4px 10px',
                        borderRadius: '20px',
                        fontSize: '0.68rem',
                        fontWeight: '800',
                        textTransform: 'uppercase',
                        backgroundColor: anom.severity === 'danger' ? 'var(--danger-glow)' : 'var(--primary-glow)',
                        color: anom.severity === 'danger' ? 'var(--danger)' : 'var(--primary)',
                        border: `1px solid ${anom.severity === 'danger' ? 'rgba(239, 68, 68, 0.15)' : 'var(--border-color)'}`
                      }}>
                        {anom.type}
                      </span>
                      <span style={{ fontSize: '0.72rem', color: 'var(--text-dark)', fontWeight: '700' }}>29 June 2026</span>
                    </div>
                    <span style={{ fontSize: '0.72rem', fontWeight: '800', color: 'var(--text-muted)' }}>{anom.studentId}</span>
                  </div>
                  
                  {/* Card Body */}
                  <h4 style={{ fontSize: '0.88rem', fontWeight: '800', color: 'var(--text-main)' }}>
                    {anom.name}
                  </h4>
                  <p style={{ fontSize: '0.76rem', color: 'var(--text-muted)', lineHeight: '1.45', fontWeight: '600' }}>
                    {anom.details}
                  </p>
                </div>
              ))}
            </div>
          </div>

          {/* Department breakdown Card */}
          <div className="dashboard-card" style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <h3 style={{ fontSize: '1.1rem', fontWeight: '800', color: 'var(--text-main)', letterSpacing: '-0.02em' }}>
              Active Program Distribution
            </h3>

            <div className="table-container">
              <table className="custom-table" style={{ fontSize: '0.8rem' }}>
                <thead>
                  <tr>
                    <th>Department Major</th>
                    <th style={{ textAnchor: 'middle', textAlign: 'center' }}>Students</th>
                    <th style={{ textAnchor: 'end', textAlign: 'right' }}>Faculty</th>
                  </tr>
                </thead>
                <tbody>
                  {deptDistribution.map((dept, idx) => (
                    <tr key={idx}>
                      <td style={{ fontWeight: '700', color: 'var(--text-main)' }}>{dept.name}</td>
                      <td style={{ textAlign: 'center', fontWeight: '600' }}>{dept.students}</td>
                      <td style={{ textAlign: 'right', fontWeight: '700', color: 'var(--primary)' }}>{dept.faculty}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

        </div>

      </div>
    </div>
  );
}

export default Dashboard;
