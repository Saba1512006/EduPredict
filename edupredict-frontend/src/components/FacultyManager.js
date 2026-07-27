import React, { useState, useEffect } from 'react';
import { useAuth } from '../App';

function FacultyManager() {
  const { authToken, triggerAlert, API_BASE } = useAuth();
  const [teachers, setTeachers] = useState([]);
  const [loading, setLoading] = useState(false);

  // Form states
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [department, setDepartment] = useState('Computer Science');
  const [employeeId, setEmployeeId] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    fetchTeachers();
    // eslint-disable-next-line
  }, []);

  const fetchTeachers = async () => {
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE}/users/teachers`, {
        headers: { 'Authorization': `Bearer ${authToken}` }
      });
      const data = await res.json();
      if (data.status === 'success') {
        setTeachers(data.teachers);
      } else {
        triggerAlert(data.message, 'danger');
      }
    } catch (err) {
      console.error(err);
      triggerAlert('Could not fetch teacher directories.', 'danger');
    } finally {
      setLoading(false);
    }
  };

  const handleCreateTeacher = async (e) => {
    e.preventDefault();
    if (!name || !email || !employeeId || !password) {
      triggerAlert('Please complete all teacher account credentials.', 'warning');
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
      const res = await fetch(`${API_BASE}/users/teachers`, {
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
          employee_id: employeeId // Backend accepts payload, stores in database
        })
      });
      const data = await res.json();

      if (data.status === 'success') {
        triggerAlert('Teacher portal credentials provisioned successfully.', 'success');
        setName('');
        setEmail('');
        setEmployeeId('');
        setPassword('');
        setDepartment('Computer Science');
        fetchTeachers();
      } else {
        triggerAlert(data.message, 'danger');
      }
    } catch (err) {
      console.error(err);
      triggerAlert('Network error occurred while creating teacher.', 'danger');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fade-in">
      <header style={{ marginBottom: '32px' }}>
        <h2 style={{ fontSize: '1.8rem', fontWeight: '700', color: 'var(--text-main)' }}>Faculty Management</h2>
        <p style={{ color: 'var(--text-muted)', marginTop: '4px' }}>Register academic departments, manage teacher logins, and check employee directories.</p>
      </header>

      <div className="content-grid-2" style={{ alignItems: 'flex-start' }}>
        {/* Left Column: Teacher List */}
        <div className="dashboard-card" style={{ backgroundColor: 'var(--surface-color)', minHeight: '400px' }}>
          <h3 style={{ fontSize: '1.05rem', fontWeight: '650', marginBottom: '16px', color: 'var(--text-main)' }}>
            Active Faculty Roster
          </h3>

          {loading ? (
            <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>Querying DB directories...</p>
          ) : teachers.length === 0 ? (
            <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>No teacher credentials seed configured.</p>
          ) : (
            <div className="table-container">
              <table className="custom-table">
                <thead>
                  <tr>
                    <th>Faculty Name</th>
                    <th>Professional Email</th>
                    <th>Department</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {teachers.map(t => (
                    <tr key={t.id}>
                      <td style={{ fontWeight: '600', color: 'var(--text-main)' }}>{t.name}</td>
                      <td style={{ color: 'var(--text-muted)' }}>{t.email}</td>
                      <td>
                        <span className="badge" style={{ backgroundColor: 'var(--surface-color)', color: 'var(--primary)', border: '1px solid var(--border-color)' }}>
                          {t.department}
                        </span>
                      </td>
                      <td>
                        <span className="badge success">Active</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Right Column: Sticky Provisioning Form */}
        <div className="dashboard-card" style={{
          backgroundColor: 'var(--surface-color)',
          position: 'sticky',
          top: '20px',
          boxShadow: 'var(--shadow-medium)'
        }}>
          <h3 style={{ fontSize: '1.05rem', fontWeight: '650', marginBottom: '16px', color: 'var(--primary)' }}>
            Register New Faculty Member
          </h3>

          <form onSubmit={handleCreateTeacher}>
            <div className="input-group">
              <label className="input-label">Full Name</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Dr. Salman Khan"
                className="custom-input"
                required
              />
            </div>

            <div className="input-group">
              <label className="input-label">Professional Email</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="e.g. salman@edupredict.com"
                className="custom-input"
                required
              />
            </div>

            <div className="input-group">
              <label className="input-label">Academic Department</label>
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
              <label className="input-label">Employee ID</label>
              <input
                type="text"
                value={employeeId}
                onChange={(e) => setEmployeeId(e.target.value)}
                placeholder="e.g. EMP-2026-904"
                className="custom-input"
                required
              />
            </div>

            <div className="input-group" style={{ marginBottom: '24px' }}>
              <label className="input-label">Default Password</label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimum 8 characters"
                className="custom-input"
                required
              />
            </div>

            <button type="submit" className="custom-button" style={{ width: '100%' }} disabled={submitting}>
              {submitting ? 'Generating Faculty Session...' : 'Provision Teacher Account'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}

export default FacultyManager;
