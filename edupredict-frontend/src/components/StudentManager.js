import React, { useState, useEffect } from 'react';
import { useAuth } from '../App';

function StudentManager() {
  const { authToken, triggerAlert, API_BASE, globalSearch, setGlobalSearch } = useAuth();
  const [students, setStudents] = useState([]);
  const [filteredStudents, setFilteredStudents] = useState([]);
  const [loading, setLoading] = useState(false);

  // Search & Filter state
  const [selectedDept, setSelectedDept] = useState('All');

  // Form states (Add Student Drawer)
  const [showDrawer, setShowDrawer] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [studentId, setStudentId] = useState('');
  const [department, setDepartment] = useState('Software Engineering');
  const [semester, setSemester] = useState('Semester 1');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Selected Student Details Modal State
  const [selectedStudent, setSelectedStudent] = useState(null);
  const [advisoryNotes, setAdvisoryNotes] = useState('');
  const [advisorySubject, setAdvisorySubject] = useState('');
  const [counselingSubmitting, setCounselingSubmitting] = useState(false);

  useEffect(() => {
    fetchStudents();
    // eslint-disable-next-line
  }, []);

  // Filter students based on search query and department tags
  useEffect(() => {
    let result = students;

    if (selectedDept !== 'All') {
      result = result.filter(s => s.department === selectedDept);
    }

    if (globalSearch && globalSearch.trim() !== '') {
      const q = globalSearch.toLowerCase();
      result = result.filter(s => 
        (s.name && s.name.toLowerCase().includes(q)) ||
        (s.email && s.email.toLowerCase().includes(q)) ||
        (s.student_id && s.student_id.toLowerCase().includes(q))
      );
    }

    setFilteredStudents(result);
  }, [globalSearch, selectedDept, students]);

  const fetchStudents = async () => {
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE}/users/students`, {
        headers: { 'Authorization': `Bearer ${authToken}` }
      });
      const data = await res.json();
      if (data.status === 'success') {
        const hydrated = data.students.map(s => ({
          ...s,
          student_id: s.student_id || s.email.split('@')[0].toUpperCase(),
          semester: s.semester || 'Semester 1'
        }));
        setStudents(hydrated);
        setFilteredStudents(hydrated);
      } else {
        triggerAlert(data.message, 'danger');
      }
    } catch (err) {
      console.error(err);
      triggerAlert('Could not fetch student directories.', 'danger');
    } finally {
      setLoading(false);
    }
  };

  const handleCreateStudent = async (e) => {
    e.preventDefault();
    if (!name || !email || !studentId || !password) {
      triggerAlert('Please complete all student credentials.', 'warning');
      return;
    }

    // Validation: Full name must only contain letters/dots/dashes
    const nameRegex = /^[a-zA-Z\s.-]+$/;
    if (!nameRegex.test(name)) {
      triggerAlert('Full Name should only contain alphabetic letters and spaces/dots.', 'danger');
      return;
    }

    // Validation: Email address format
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      triggerAlert('Please enter a valid email address.', 'danger');
      return;
    }

    // Validation: Minimum password length
    if (password.length < 12) {
      triggerAlert('Password must be at least 12 characters long.', 'danger');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch(`${API_BASE}/users/students`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${authToken}`
        },
        body: JSON.stringify({
          email,
          password,
          name,
          department,
          student_id: studentId,
          semester
        })
      });
      const data = await res.json();

      if (data.status === 'success') {
        triggerAlert('Student portal credentials provisioned successfully.', 'success');
        setName('');
        setEmail('');
        setStudentId('');
        setPassword('');
        setSemester('Semester 1');
        setShowDrawer(false);
        fetchStudents();
      } else {
        triggerAlert(data.message, 'danger');
      }
    } catch (err) {
      console.error(err);
      triggerAlert('Network error occurred while onboarding student.', 'danger');
    } finally {
      setSubmitting(false);
    }
  };

  const handleExportCSV = () => {
    if (filteredStudents.length === 0) {
      triggerAlert('No student records available to export.', 'warning');
      return;
    }

    const headers = ['Student ID', 'Full Name', 'Email', 'Program Major', 'Current Term'];
    const rows = filteredStudents.map(s => [
      s.student_id || '',
      s.name || '',
      s.email || '',
      s.department || '',
      s.semester || ''
    ]);

    const csvContent = "data:text/csv;charset=utf-8," 
      + [headers.join(','), ...rows.map(e => e.map(val => `"${val.replace(/"/g, '""')}"`).join(','))].join('\n');
    
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `student_roster_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    triggerAlert('Student roster CSV exported successfully!', 'success');
  };

  // Consistent hash for mock stats based on student_id
  const getStudentMockStats = (sId) => {
    let hash = 0;
    const str = sId || 'ST1000';
    for (let i = 0; i < str.length; i++) {
      hash = str.charCodeAt(i) + ((hash << 5) - hash);
    }
    const gpa = (2.2 + (Math.abs(hash) % 18) / 10).toFixed(2);
    const attendance = 65 + (Math.abs(hash) % 31);
    const lmsClicks = 80 + (Math.abs(hash) % 400);
    const isAtRisk = gpa < 2.9 || attendance < 75;
    
    return { gpa, attendance, lmsClicks, isAtRisk };
  };

  const handleCounselingSubmit = (e) => {
    e.preventDefault();
    if (!advisorySubject || !advisoryNotes) {
      triggerAlert('Please complete the subject and notes fields.', 'warning');
      return;
    }

    // Validation: Subject must not contain numeric digits
    const subjectRegex = /^[a-zA-Z\s.,'-]+$/;
    if (!subjectRegex.test(advisorySubject)) {
      triggerAlert('Intervention Subject should only contain alphabetic text letters.', 'danger');
      return;
    }

    setCounselingSubmitting(true);
    setTimeout(() => {
      setCounselingSubmitting(false);
      triggerAlert(`Counseling log submitted successfully for ${selectedStudent.name}.`, 'success');
      setAdvisorySubject('');
      setAdvisoryNotes('');
      setSelectedStudent(null);
    }, 800);
  };

  const departmentsList = ['All', 'Computer Science', 'Software Engineering', 'Information Technology', 'Data Science'];

  return (
    <div className="fade-in" style={{ position: 'relative', minHeight: 'calc(100vh - 80px)' }}>
      {/* Top Header */}
      <header style={{ marginBottom: '32px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '16px' }}>
        <div>
          <h2 style={{ fontSize: '1.8rem', fontWeight: '800', color: 'var(--text-main)', letterSpacing: '-0.03em' }}>Student Roster Coordinator</h2>
          <p style={{ color: 'var(--text-muted)', marginTop: '4px', fontWeight: '500', fontSize: '0.92rem' }}>Onboard individual accounts, query enrollments, and check program majors.</p>
        </div>
        <div style={{ display: 'flex', gap: '12px' }}>
          <button className="custom-button secondary" onClick={handleExportCSV}>
            📥 Export Roster CSV
          </button>
          <button className="custom-button" onClick={() => setShowDrawer(true)}>
            ➕ Onboard Student
          </button>
        </div>
      </header>

      {/* Filter Bar and Roster Card */}
      <div className="dashboard-card" style={{ padding: '24px' }}>
        
        {/* Action Row */}
        <div style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '20px',
          flexWrap: 'wrap',
          marginBottom: '24px',
          paddingBottom: '20px',
          borderBottom: '1px solid var(--border-color)'
        }}>
          
          {/* Search bar */}
          <div style={{ display: 'flex', gap: '8px', flex: 1, minWidth: '260px' }}>
            <input
              type="text"
              placeholder="Search Student ID, Name, or Email..."
              value={globalSearch}
              onChange={(e) => setGlobalSearch(e.target.value)}
              className="custom-input"
              style={{ width: '100%', maxWidth: '360px', padding: '10px 14px' }}
            />
          </div>

          {/* Department filter chips */}
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            {departmentsList.map(dept => {
              const isActive = selectedDept === dept;
              return (
                <button
                  key={dept}
                  onClick={() => setSelectedDept(dept)}
                  style={{
                    padding: '8px 14px',
                    fontSize: '0.8rem',
                    fontWeight: '700',
                    borderRadius: 'var(--radius-sm)',
                    border: '1px solid',
                    borderColor: isActive ? 'var(--primary)' : 'var(--border-color)',
                    backgroundColor: isActive ? 'var(--primary-glow)' : 'transparent',
                    color: isActive ? 'var(--primary)' : 'var(--text-muted)',
                    cursor: 'pointer',
                    transition: 'var(--transition-smooth)'
                  }}
                >
                  {dept === 'All' ? 'All Programs' : dept}
                </button>
              );
            })}
          </div>

        </div>

        {/* Tabular roster directory */}
        {loading ? (
          <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem', textAlign: 'center', padding: '40px' }}>Querying DB roster directories...</p>
        ) : filteredStudents.length === 0 ? (
          <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem', textAlign: 'center', padding: '40px' }}>No matching student profiles found.</p>
        ) : (
          <div className="table-container">
            <table className="custom-table">
              <thead>
                <tr>
                  <th>Student ID</th>
                  <th>Full Name</th>
                  <th>Institutional Email</th>
                  <th>Program Major</th>
                  <th>Current Term</th>
                  <th>ML Risk State</th>
                </tr>
              </thead>
              <tbody>
                {filteredStudents.map(s => {
                  const sStats = getStudentMockStats(s.student_id);
                  return (
                    <tr key={s.id} onClick={() => setSelectedStudent(s)} style={{ cursor: 'pointer' }}>
                      <td style={{ fontWeight: '800', color: 'var(--primary)' }}>{s.student_id}</td>
                      <td style={{ fontWeight: '750', color: 'var(--text-main)' }}>{s.name}</td>
                      <td style={{ color: 'var(--text-muted)' }}>{s.email}</td>
                      <td>
                        <span className="badge" style={{ backgroundColor: 'var(--bg-color)', color: 'var(--text-main)', border: '1px solid var(--border-color)', fontWeight: '700' }}>
                          {s.department}
                        </span>
                      </td>
                      <td>
                        <span className="badge warning" style={{ fontSize: '0.8rem' }}>{s.semester}</span>
                      </td>
                      <td>
                        <span className={`badge ${sStats.isAtRisk ? 'danger' : 'success'}`}>
                          {sStats.isAtRisk ? 'High Risk' : 'Low Risk'}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Side Slide-Out Onboarding Card (Drawer) */}
      {showDrawer && (
        <div style={{
          position: 'fixed',
          top: 0,
          right: 0,
          width: '430px',
          height: '100vh',
          backgroundColor: 'var(--surface-color)',
          borderLeft: '1px solid var(--border-color)',
          boxShadow: 'var(--shadow-medium)',
          zIndex: 1000,
          display: 'flex',
          flexDirection: 'column',
          animation: 'slideLeft 0.25s cubic-bezier(0.4, 0, 0.2, 1)'
        }}>
          {/* Header */}
          <div style={{
            padding: '24px',
            borderBottom: '1px solid var(--border-color)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center'
          }}>
            <h3 style={{ fontSize: '1.1rem', fontWeight: '800', color: 'var(--text-main)' }}>Onboard Student Roster</h3>
            <button
              onClick={() => setShowDrawer(false)}
              style={{
                background: 'none',
                border: 'none',
                color: 'var(--text-muted)',
                fontSize: '1.2rem',
                cursor: 'pointer'
              }}
            >
              ✕
            </button>
          </div>

          {/* Form Content */}
          <form onSubmit={handleCreateStudent} style={{ padding: '24px', overflowY: 'auto', flex: 1 }}>
            <div className="input-group">
              <label className="input-label">Full Name</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Samiullah Khan"
                className="custom-input"
                required
              />
            </div>

            <div className="input-group">
              <label className="input-label">Student ID</label>
              <input
                type="text"
                value={studentId}
                onChange={(e) => setStudentId(e.target.value)}
                placeholder="e.g. ST1020"
                className="custom-input"
                required
              />
            </div>

            <div className="input-group">
              <label className="input-label">Institutional Email</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="e.g. sami@edupredict.com"
                className="custom-input"
                required
              />
            </div>

            <div className="input-group">
              <label className="input-label">Program Major</label>
              <select
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                className="custom-input"
                style={{ cursor: 'pointer' }}
              >
                <option value="Computer Science">Computer Science</option>
                <option value="Software Engineering">Software Engineering</option>
                <option value="Information Technology">Information Technology</option>
                <option value="Data Science">Data Science</option>
              </select>
            </div>

            <div className="input-group">
              <label className="input-label">Current Academic Semester</label>
              <select
                value={semester}
                onChange={(e) => setSemester(e.target.value)}
                className="custom-input"
                style={{ cursor: 'pointer' }}
              >
                <option value="Semester 1">Semester 1</option>
                <option value="Semester 2">Semester 2</option>
                <option value="Semester 3">Semester 3</option>
                <option value="Semester 4">Semester 4</option>
              </select>
            </div>

            <div className="input-group" style={{ marginBottom: '32px' }}>
              <label className="input-label">Student Portal Password</label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimum 8 characters"
                className="custom-input"
                required
              />
            </div>

            <div style={{ display: 'flex', gap: '12px' }}>
              <button
                type="button"
                className="custom-button secondary"
                style={{ flex: 1 }}
                onClick={() => setShowDrawer(false)}
              >
                Cancel
              </button>
              <button type="submit" className="custom-button" style={{ flex: 2 }} disabled={submitting}>
                {submitting ? 'Onboarding...' : 'Onboard User'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Side Slide-Out Student Details & Counseling Notes Drawer */}
      {selectedStudent && (() => {
        const mockStats = getStudentMockStats(selectedStudent.student_id);
        return (
          <div style={{
            position: 'fixed',
            top: 0,
            right: 0,
            width: '460px',
            height: '100vh',
            backgroundColor: 'var(--surface-color)',
            borderLeft: '1px solid var(--border-color)',
            boxShadow: 'var(--shadow-medium)',
            zIndex: 1000,
            display: 'flex',
            flexDirection: 'column',
            animation: 'slideLeft 0.25s cubic-bezier(0.4, 0, 0.2, 1)'
          }}>
            {/* Header */}
            <div style={{
              padding: '24px',
              borderBottom: '1px solid var(--border-color)',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center'
            }}>
              <div>
                <h3 style={{ fontSize: '1.15rem', fontWeight: '800', color: 'var(--text-main)' }}>Student Profile Insights</h3>
                <span style={{ fontSize: '0.76rem', color: 'var(--text-muted)', fontWeight: '600' }}>ID: {selectedStudent.student_id}</span>
              </div>
              <button
                onClick={() => setSelectedStudent(null)}
                style={{
                  background: 'none',
                  border: 'none',
                  color: 'var(--text-muted)',
                  fontSize: '1.2rem',
                  cursor: 'pointer'
                }}
              >
                ✕
              </button>
            </div>

            {/* Profile Content */}
            <div style={{ padding: '24px', overflowY: 'auto', flex: 1, display: 'flex', flexDirection: 'column', gap: '20px' }}>
              
              {/* Profile Card */}
              <div style={{ display: 'flex', gap: '14px', alignItems: 'center' }}>
                <div style={{
                  width: '50px',
                  height: '50px',
                  borderRadius: '50%',
                  background: 'var(--primary-gradient)',
                  color: 'white',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontWeight: '800',
                  fontSize: '1rem'
                }}>
                  {selectedStudent.name.substring(0,2).toUpperCase()}
                </div>
                <div>
                  <h4 style={{ fontSize: '1rem', fontWeight: '800', color: 'var(--text-main)' }}>{selectedStudent.name}</h4>
                  <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontWeight: '600' }}>{selectedStudent.department} • {selectedStudent.semester}</p>
                </div>
              </div>

              {/* Performance Indicator Bars (Progress meters matching Nexus theme) */}
              <div className="dashboard-card" style={{ display: 'flex', flexDirection: 'column', gap: '14px', padding: '18px' }}>
                <h4 style={{ fontSize: '0.88rem', fontWeight: '800', color: 'var(--text-main)' }}>Academic Risk Indicators</h4>
                
                {/* GPA */}
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.82rem', marginBottom: '4px' }}>
                    <span style={{ color: 'var(--text-muted)', fontWeight: '600' }}>Term GPA</span>
                    <span style={{ color: 'var(--primary)', fontWeight: '800' }}>{mockStats.gpa} / 4.00</span>
                  </div>
                  <div style={{ height: '8px', backgroundColor: 'var(--progress-track-bg)', borderRadius: '4px', overflow: 'hidden' }}>
                    <div style={{ width: `${(mockStats.gpa / 4) * 100}%`, height: '100%', backgroundColor: 'var(--primary)' }} />
                  </div>
                </div>

                {/* Attendance */}
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.82rem', marginBottom: '4px' }}>
                    <span style={{ color: 'var(--text-muted)', fontWeight: '600' }}>Class Attendance</span>
                    <span style={{ color: mockStats.attendance < 75 ? 'var(--danger)' : 'var(--primary)', fontWeight: '800' }}>{mockStats.attendance}%</span>
                  </div>
                  <div style={{ height: '8px', backgroundColor: 'var(--progress-track-bg)', borderRadius: '4px', overflow: 'hidden' }}>
                    <div style={{ width: `${mockStats.attendance}%`, height: '100%', backgroundColor: mockStats.attendance < 75 ? 'var(--danger)' : 'var(--primary)' }} />
                  </div>
                </div>

                {/* LMS activity clicks */}
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.82rem', marginBottom: '4px' }}>
                    <span style={{ color: 'var(--text-muted)', fontWeight: '600' }}>LMS Log Clickstream</span>
                    <span style={{ color: 'var(--primary)', fontWeight: '800' }}>{mockStats.lmsClicks} Clicks</span>
                  </div>
                  <div style={{ height: '8px', backgroundColor: 'var(--progress-track-bg)', borderRadius: '4px', overflow: 'hidden' }}>
                    <div style={{ width: `${Math.min((mockStats.lmsClicks / 480) * 100, 100)}%`, height: '100%', backgroundColor: 'var(--primary)' }} />
                  </div>
                </div>
              </div>

              {/* Counseling log submissions form */}
              <form onSubmit={handleCounselingSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                <h4 style={{ fontSize: '0.88rem', fontWeight: '800', color: 'var(--text-main)' }}>Register Counseling Session Note</h4>
                
                <div className="input-group" style={{ marginBottom: 0 }}>
                  <label className="input-label">Intervention Subject</label>
                  <input
                    type="text"
                    value={advisorySubject}
                    onChange={(e) => setAdvisorySubject(e.target.value)}
                    placeholder="e.g. GPA Drop advisement meeting"
                    className="custom-input"
                    required
                  />
                </div>

                <div className="input-group" style={{ marginBottom: 0 }}>
                  <label className="input-label">Counseling Session Summary</label>
                  <textarea
                    value={advisoryNotes}
                    onChange={(e) => setAdvisoryNotes(e.target.value)}
                    placeholder="Discussed low LMS activities and mapped corrective study options."
                    className="custom-input"
                    style={{ minHeight: '100px', resize: 'vertical', fontSize: '0.88rem', padding: '12px' }}
                    required
                  />
                </div>

                <button type="submit" className="custom-button" disabled={counselingSubmitting} style={{ width: '100%', marginTop: '8px' }}>
                  {counselingSubmitting ? 'Registering session logs...' : '📝 Submit Counseling Log'}
                </button>
              </form>

            </div>
          </div>
        );
      })()}

      <style>{`
        @keyframes slideLeft {
          from { transform: translateX(100%); }
          to { transform: translateX(0); }
        }
      `}</style>
    </div>
  );
}

export default StudentManager;
