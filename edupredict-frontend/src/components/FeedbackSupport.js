import React, { useState } from 'react';
import { useAuth } from '../App';

function FeedbackSupport() {
  const { triggerAlert } = useAuth();
  
  // Support ticket records
  const [tickets, setTickets] = useState([
    { id: 'TKT-1002', sender: 'teacher@edupredict.com', title: 'Latency on GPA Drop alerts sync', notes: 'The GPA sync logs show a latency of about 1 hour after CSV ingestion.', status: 'Open' },
    { id: 'TKT-1005', sender: 'student@edupredict.com', title: 'Advisory meeting links fail', notes: 'Cannot join the virtual Google Meet call link scheduled by my teacher.', status: 'Resolved' },
    { id: 'TKT-1011', sender: 'teacher@edupredict.com', title: 'Understanding held-out model metrics', notes: 'Please explain how to interpret verified training evidence in the model registry.', status: 'Open' }
  ]);

  const [selectedTicketId, setSelectedTicketId] = useState(tickets[0].id);
  const [responseNotes, setResponseNotes] = useState('');

  const handleResolveTicket = (e) => {
    e.preventDefault();
    if (!responseNotes) {
      triggerAlert('Please write support response guidelines.', 'warning');
      return;
    }

    setTickets(prev => prev.map(t => {
      if (t.id === selectedTicketId) {
        triggerAlert(`Ticket ${t.id} response dispatched and logged.`, 'success');
        return { ...t, status: 'Resolved' };
      }
      return t;
    }));
    setResponseNotes('');
  };

  return (
    <div className="fade-in">
      <header style={{ marginBottom: '32px' }}>
        <h2 style={{ fontSize: '1.8rem', fontWeight: '800', color: 'var(--text-main)', letterSpacing: '-0.03em' }}>Feedback & Support</h2>
        <p style={{ color: 'var(--text-muted)', marginTop: '4px', fontWeight: '500', fontSize: '0.92rem' }}>Resolve technical tickets filed by faculty users and coordinate database help files.</p>
      </header>

      <div className="content-grid-2" style={{ alignItems: 'start' }}>
        {/* Support list */}
        <div className="dashboard-card" style={{ padding: '24px' }}>
          <h3 style={{ fontSize: '1.05rem', fontWeight: '800', marginBottom: '16px', color: 'var(--text-main)' }}>Active Tickets Registry</h3>
          <div className="table-container">
            <table className="custom-table" style={{ fontSize: '0.82rem' }}>
              <thead>
                <tr>
                  <th>Ticket ID</th>
                  <th>User Email</th>
                  <th>Ticket Issue Title</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {tickets.map((t, idx) => (
                  <tr key={idx}>
                    <td style={{ fontWeight: '800', color: 'var(--primary)' }}>{t.id}</td>
                    <td style={{ fontWeight: '600' }}>{t.sender}</td>
                    <td style={{ color: 'var(--text-main)' }} title={t.notes}>{t.title}</td>
                    <td>
                      <span className={`badge ${t.status === 'Resolved' ? 'success' : 'warning'}`}>
                        {t.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Action reply form */}
        <div className="dashboard-card">
          <h3 style={{ fontSize: '1.05rem', fontWeight: '800', marginBottom: '16px', color: 'var(--primary)' }}>Respond to User Ticket</h3>
          <form onSubmit={handleResolveTicket} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <div className="input-group" style={{ marginBottom: 0 }}>
              <label className="input-label">Select Ticket ID</label>
              <select
                value={selectedTicketId}
                onChange={e => setSelectedTicketId(e.target.value)}
                className="custom-input"
                style={{ cursor: 'pointer' }}
              >
                {tickets.map(t => (
                  <option key={t.id} value={t.id}>{t.id} - {t.title}</option>
                ))}
              </select>
            </div>

            <div className="input-group" style={{ marginBottom: 0 }}>
              <label className="input-label">Technical Response Guidelines</label>
              <textarea
                value={responseNotes}
                onChange={e => setResponseNotes(e.target.value)}
                placeholder="Instruct user to clear browser HDFS cache staging paths..."
                className="custom-input"
                style={{ minHeight: '120px', resize: 'vertical' }}
                required
              />
            </div>

            <button type="submit" className="custom-button">
              <span>✉ Dispatch Support Solution</span>
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}

export default FeedbackSupport;
