import React, { useState } from 'react';

function DocsGlossary() {
  const [activeTab, setActiveTab] = useState('dictionary'); // dictionary, changelog, help

  const glossaryItems = [
    {
      term: 'Dropout Risk Score',
      definition: 'The probability score (ranging from 0% to 100%) calculated by the Random Forest Classifier evaluating whether a student is likely to drop out of their degree. It heavily balances attendance rates, LMS logins frequency, study hours, and GPA parameters.',
      impact: 'High: Scores above 75% trigger instant automated warnings to faculty advisors.'
    },
    {
      term: 'Confidence Percentage',
      definition: 'The statistical probability accuracy index output by the ML inference engine representing the relative consensus strength of the decision trees branches during prediction execution.',
      impact: 'Medium: Higher confidence numbers (>80%) guarantee high precision recommendations.'
    },
    {
      term: 'HDFS SafeMode',
      definition: 'An administrative state of the Apache Hadoop NameNode where the distributed file system is read-only, preventing edits to blocks. Sync operations will queue until block replication reaches the threshold parity.',
      impact: 'Critical: SafeMode must be OFF for Spark staging jobs to write CSV datasets.'
    },
    {
      term: 'GPA Metric Weighting',
      definition: 'Standard academic grade point average scaled from 0.0 to 4.0. Lower GPAs increase the weight of dropout risk exponentially inside the classifier algorithm coefficients.',
      impact: 'High: Directly correlated with academic performance features.'
    },
    {
      term: 'LMS Activity Index',
      definition: 'A count tracking how frequently a student logs in to the learning management platform. Low login rates signal lack of engagement before grades start dropping.',
      impact: 'Low-Medium: Serves as an early indicator warning sign.'
    }
  ];

  const changelogItems = [
    {
      version: 'v1.2.0 (Stable Release)',
      date: 'June 30, 2026',
      changes: [
        'Reproducible Training: Added evidence-backed Random Forest training with held-out metrics and checksummed artifacts.',
        'Impersonation Gateway: Introduced client-side View As impersonation mode for Students and Teachers.',
        'SMS & SMTP Customizers: Added custom templating forms for notification dispatches.',
        'Reports Preset Manager: Enabled custom filter preset saving for retention analysts.'
      ]
    },
    {
      version: 'v1.1.0',
      date: 'June 15, 2026',
      changes: [
        'Database Restructuring: Completed SQL schema separation for student, teacher, and analyst profiles.',
        'Immutable Audit Trail: Integrated live actions logger connected directly to backend SQLite databases.',
        'Hadoop Hub Upgrades: Added PySpark job execution scheduler and log modalities.'
      ]
    },
    {
      version: 'v1.0.0 (Initial Beta)',
      date: 'May 01, 2026',
      changes: [
        'Inference Engine: Setup Random Forest ML pipeline for dropout risk estimation.',
        'HDFS Directory Monitors: Standard cluster health monitoring dashboard widgets.'
      ]
    }
  ];

  const faqItems = [
    {
      question: 'How do I add a new student or faculty member?',
      answer: 'Navigate to the "User Management" tab, choose the "Manage Students" or "Manage Teachers" sub-tab, and fill out the slide-out registration drawer with validated information.'
    },
    {
      question: 'How does the model version rollback feature work?',
      answer: 'In "ML Training & Models", only verified artifacts can be activated in the training registry. Connecting that active artifact to live predictions is intentionally deferred to the prediction phase.'
    },
    {
      question: 'What happens when I trigger a database backup restore?',
      answer: 'The system validates block parity checksums, comparing the active SQLite database with the backup archive before synchronizing. Active user sessions are preserved.'
    }
  ];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
      {/* Title & Introduction */}
      <div>
        <h2 style={{ fontSize: '1.4rem', fontWeight: '900', color: 'var(--text-main)', letterSpacing: '-0.02em' }}>
          Documentation Portal & Glossary
        </h2>
        <p style={{ fontSize: '0.86rem', color: 'var(--text-muted)', marginTop: '4px', fontWeight: '500' }}>
          Explore metrics specifications, platform updates history, and administrator help guidelines.
        </p>
      </div>

      {/* Tabs Selector Navigation */}
      <div style={{ display: 'flex', gap: '10px', borderBottom: '1px solid var(--border-color)', paddingBottom: '12px' }}>
        {[
          { id: 'dictionary', name: '📖 Data Glossary Dictionary' },
          { id: 'changelog', name: '⏱️ System Changelog & Versions' },
          { id: 'help', name: '❓ Help Desk & FAQs' }
        ].map(tab => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            style={{
              padding: '10px 20px',
              fontSize: '0.82rem',
              fontWeight: '750',
              borderRadius: '20px',
              border: '1px solid',
              borderColor: activeTab === tab.id ? 'var(--primary)' : 'transparent',
              backgroundColor: activeTab === tab.id ? 'var(--primary-glow)' : 'transparent',
              color: activeTab === tab.id ? 'var(--primary)' : 'var(--text-dark)',
              cursor: 'pointer',
              transition: 'var(--transition-smooth)'
            }}
          >
            {tab.name}
          </button>
        ))}
      </div>

      {/* Tab Panel Render Content */}
      <div className="fade-in">
        {activeTab === 'dictionary' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            {glossaryItems.map((item, idx) => (
              <div key={idx} className="dashboard-card" style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <h3 style={{ fontSize: '1.02rem', fontWeight: '850', color: 'var(--primary)' }}>{item.term}</h3>
                <p style={{ fontSize: '0.86rem', color: 'var(--text-dark)', lineHeight: '1.5', padding: '0', margin: '0', fontWeight: '600' }}>
                  {item.definition}
                </p>
                <div style={{
                  fontSize: '0.78rem',
                  color: 'var(--text-muted)',
                  backgroundColor: 'var(--search-bg)',
                  padding: '8px 12px',
                  borderRadius: '6px',
                  borderLeft: '3px solid var(--primary)',
                  fontWeight: '700',
                  marginTop: '8px'
                }}>
                  <strong>Operational Impact:</strong> {item.impact}
                </div>
              </div>
            ))}
          </div>
        )}

        {activeTab === 'changelog' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
            {changelogItems.map((log, idx) => (
              <div key={idx} className="dashboard-card" style={{ padding: '24px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px', borderBottom: '1px solid var(--border-color)', paddingBottom: '8px' }}>
                  <h3 style={{ fontSize: '1.05rem', fontWeight: '850', color: 'var(--text-main)', margin: '0' }}>{log.version}</h3>
                  <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)', fontWeight: '700' }}>Released: {log.date}</span>
                </div>
                <ul style={{ paddingLeft: '20px', display: 'flex', flexDirection: 'column', gap: '8px', margin: '0' }}>
                  {log.changes.map((change, cIdx) => (
                    <li key={cIdx} style={{ fontSize: '0.86rem', color: 'var(--text-dark)', fontWeight: '600', lineHeight: '1.4' }}>
                      {change}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        )}

        {activeTab === 'help' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            {faqItems.map((faq, idx) => (
              <div key={idx} className="dashboard-card" style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <h3 style={{ fontSize: '1rem', fontWeight: '850', color: 'var(--text-main)', display: 'flex', gap: '8px', alignItems: 'center', margin: '0' }}>
                  <span>❓</span> {faq.question}
                </h3>
                <p style={{ fontSize: '0.86rem', color: 'var(--text-dark)', lineHeight: '1.5', paddingLeft: '28px', margin: '0', fontWeight: '600' }}>
                  {faq.answer}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export default DocsGlossary;
