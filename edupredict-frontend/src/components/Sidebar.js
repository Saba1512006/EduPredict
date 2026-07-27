import React from 'react';
import { useAuth } from '../App';

function Sidebar({ activeTab, setActiveTab, collapsed, setCollapsed }) {
  const { user, logout } = useAuth();

  // Navigation config based on user role
  const getNavItems = () => {
    if (user.role === 'super_admin') {
      return [
        {
          id: 'overview',
          name: 'Dashboard Overlook',
          icon: (
            <svg style={{ width: '18px', height: '18px' }} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5">
              <path strokeLinecap="round" strokeLinejoin="round" d="M4 6a2 2 0 012-2h2a2 2 0 012 2v4a2 2 0 01-2 2H6a2 2 0 01-2-2V6zM14 6a2 2 0 012-2h2a2 2 0 012 2v4a2 2 0 01-2 2h-2a2 2 0 01-2-2V6zM4 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2v-2zM14 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2v-2z" />
            </svg>
          )
        },
        {
          id: 'users',
          name: 'User Management',
          icon: (
            <svg style={{ width: '18px', height: '18px' }} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5">
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z" />
            </svg>
          )
        },
        {
          id: 'hadoop',
          name: 'Hadoop Cluster Hub',
          icon: (
            <svg style={{ width: '18px', height: '18px' }} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5">
              <path strokeLinecap="round" strokeLinejoin="round" d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10" />
            </svg>
          )
        },
        {
          id: 'model',
          name: 'ML Model Registry',
          icon: (
            <svg style={{ width: '18px', height: '18px' }} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5">
              <path strokeLinecap="round" strokeLinejoin="round" d="M19.428 15.428a2 2 0 00-1.022-.547l-2.387-.477a6 6 0 00-3.86.517l-.318.158a6 6 0 01-3.86.517L6.05 15.21a2 2 0 00-1.806.547M8 4h8l-1 1v5.172a2 2 0 00.586 1.414l5 5c1.26 1.26.367 3.414-1.415 3.414H4.828c-1.782 0-2.674-2.154-1.414-3.414l5-5A2 2 0 009 10.172V5L8 4z" />
            </svg>
          )
        },
        {
          id: 'reports',
          name: 'Analytics & Reports',
          icon: (
            <svg style={{ width: '18px', height: '18px' }} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5">
              <path strokeLinecap="round" strokeLinejoin="round" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
            </svg>
          )
        },
        {
          id: 'alerts',
          name: 'Alerts & Warnings',
          icon: (
            <svg style={{ width: '18px', height: '18px' }} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5">
              <path strokeLinecap="round" strokeLinejoin="round" d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
            </svg>
          )
        },
        {
          id: 'monitor',
          name: 'Diagnostic Monitor',
          icon: (
            <svg style={{ width: '18px', height: '18px' }} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5">
              <path strokeLinecap="round" strokeLinejoin="round" d="M9 19M12 5v14m0-14L8 9m4-4l4 4M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
          )
        },
        {
          id: 'support',
          name: 'Feedback & Support',
          icon: (
            <svg style={{ width: '18px', height: '18px' }} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5">
              <path strokeLinecap="round" strokeLinejoin="round" d="M18.364 5.636l-3.536 3.536m0 5.656l3.536 3.536M9.172 9.172L5.636 5.636m3.536 9.192l-3.536 3.536M21 12a9 9 0 11-18 0 9 9 0 0118 0zm-5 0a4 4 0 11-8 0 4 4 0 018 0z" />
            </svg>
          )
        },
        {
          id: 'settings',
          name: 'Portal Settings',
          icon: (
            <svg style={{ width: '18px', height: '18px' }} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5">
              <path strokeLinecap="round" strokeLinejoin="round" d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
              <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
            </svg>
          )
        },
        {
          id: 'manuals',
          name: 'Docs & Glossary',
          icon: (
            <svg style={{ width: '18px', height: '18px' }} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5">
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" />
            </svg>
          )
        }
      ];
    } else if (user.role === 'faculty_teacher') {
      return [
        { id: 'teacher_overview', name: 'Overview Dashboard', icon: '🏫' },
        { id: 'teacher_classes', name: 'My Classes & Roster', icon: '📚' },
        { id: 'teacher_attendance', name: 'Attendance Engine', icon: '📅' },
        { id: 'teacher_gradebook', name: 'Gradebook Manager', icon: '📝' },
        { id: 'teacher_assignments', name: 'Assignment Builder', icon: '📂' },
        { id: 'teacher_ml_insights', name: 'ML Student Insights', icon: '🧠' },
        { id: 'teacher_reports', name: 'Class Reports', icon: '📈' },
        { id: 'teacher_communication', name: 'Communication Center', icon: '💬' },
        { id: 'teacher_exams', name: 'Exams & Invigilation', icon: '✍️' },
        { id: 'teacher_materials', name: 'Materials Repository', icon: '📁' },
        { id: 'teacher_leaves', name: 'Leave Excuse Review', icon: '✉️' },
        { id: 'teacher_evaluations', name: 'Course Evaluations', icon: '⭐' },
        { id: 'teacher_profile', name: 'Professional Profile', icon: '👤' }
      ];
    } else if (user.role === 'analyst_agent' || user.role === 'analyst') {
      return [
        { id: 'analyst_dashboard', name: 'Command Center', icon: '🎛️' },
        { id: 'analyst_exploration', name: 'Exploration Studio', icon: '🔍' },
        { id: 'analyst_ml_performance', name: 'ML Model Registry', icon: '🧠' },
        { id: 'analyst_predictive', name: 'Predictive Workspace', icon: '🔮' },
        { id: 'analyst_population', name: 'Population Analytics', icon: '👥' },
        { id: 'analyst_institutional', name: 'Institutional Health', icon: '🏛️' },
        { id: 'analyst_pipeline', name: 'Pipeline Monitor', icon: '🔄' },
        { id: 'analyst_hdfs', name: 'Hadoop/HDFS Obs.', icon: '🐘' },
        { id: 'analyst_anomalies', name: 'Anomaly Center', icon: '🚨' },
        { id: 'analyst_reports', name: 'Custom Report Builder', icon: '📊' },
        { id: 'analyst_insights', name: 'Research Repository', icon: '📚' },
        { id: 'analyst_exports', name: 'Data Export Hub', icon: '📥' },
        { id: 'analyst_stats', name: 'Statistical Toolkit', icon: '📐' },
        { id: 'analyst_settings', name: 'Settings & Profile', icon: '⚙️' }
      ];
    } else {
      return [
        {
          id: 'student_dashboard',
          name: 'Student Overview',
          icon: (
            <svg style={{ width: '18px', height: '18px' }} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5">
              <path strokeLinecap="round" strokeLinejoin="round" d="M4 6a2 2 0 012-2h2a2 2 0 012 2v4a2 2 0 01-2 2H6a2 2 0 01-2-2V6zM14 6a2 2 0 012-2h2a2 2 0 012 2v4a2 2 0 01-2 2h-2a2 2 0 01-2-2V6zM4 16a2 2 0 012-2h2a2 2 0 012 2v4a2 2 0 01-2 2H6a2 2 0 01-2-2v-4zM14 16a2 2 0 012-2h2a2 2 0 012 2v4a2 2 0 01-2 2h-2a2 2 0 01-2-2v-4z" />
            </svg>
          )
        },
        {
          id: 'student_profile',
          name: 'My Profile',
          icon: (
            <svg style={{ width: '18px', height: '18px' }} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5">
              <path strokeLinecap="round" strokeLinejoin="round" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
            </svg>
          )
        },
        {
          id: 'student_courses',
          name: 'Courses & Catalog',
          icon: (
            <svg style={{ width: '18px', height: '18px' }} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5">
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" />
            </svg>
          )
        },
        {
          id: 'student_attendance',
          name: 'Attendance Track',
          icon: (
            <svg style={{ width: '18px', height: '18px' }} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5">
              <path strokeLinecap="round" strokeLinejoin="round" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
            </svg>
          )
        },
        {
          id: 'student_grades',
          name: 'Grades & GPA',
          icon: (
            <svg style={{ width: '18px', height: '18px' }} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5">
              <path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4M7.835 4.697a3.42 3.42 0 001.946-.806 3.42 3.42 0 014.438 0 3.42 3.42 0 001.946.806 3.42 3.42 0 013.138 3.138 3.42 3.42 0 00.806 1.946 3.42 3.42 0 010 4.438 3.42 3.42 0 00-.806 1.946 3.42 3.42 0 01-3.138 3.138 3.42 3.42 0 00-1.946.806 3.42 3.42 0 01-4.438 0 3.42 3.42 0 00-1.946-.806 3.42 3.42 0 01-3.138-3.138 3.42 3.42 0 00-.806-1.946 3.42 3.42 0 010-4.438 3.42 3.42 0 00.806-1.946 3.42 3.42 0 013.138-3.138z" />
            </svg>
          )
        },
        {
          id: 'student_insights',
          name: 'Predictive Insights',
          icon: (
            <svg style={{ width: '18px', height: '18px' }} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5">
              <path strokeLinecap="round" strokeLinejoin="round" d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z" />
            </svg>
          )
        },
        {
          id: 'student_assignments',
          name: 'Assignments',
          icon: (
            <svg style={{ width: '18px', height: '18px' }} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5">
              <path strokeLinecap="round" strokeLinejoin="round" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-3 7h3m-3 4h3m-6-4h.01M9 16h.01" />
            </svg>
          )
        },
        {
          id: 'student_schedule',
          name: 'Class Schedule',
          icon: (
            <svg style={{ width: '18px', height: '18px' }} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5">
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
          )
        },
        {
          id: 'student_feedback',
          name: 'Support & FAQs',
          icon: (
            <svg style={{ width: '18px', height: '18px' }} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5">
              <path strokeLinecap="round" strokeLinejoin="round" d="M18.364 5.636l-3.536 3.536m0 5.656l3.536 3.536M9.172 9.172L5.636 5.636m3.536 9.192l-3.536 3.536M21 12a9 9 0 11-18 0 9 9 0 0118 0zm-5 0a4 4 0 11-8 0 4 4 0 018 0z" />
            </svg>
          )
        },
        {
          id: 'student_settings',
          name: 'Settings',
          icon: (
            <svg style={{ width: '18px', height: '18px' }} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5">
              <path strokeLinecap="round" strokeLinejoin="round" d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
              <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
            </svg>
          )
        }
      ];
    }
  };

  const navItems = getNavItems();

  return (
    <div style={{
      width: collapsed ? '88px' : 'var(--sidebar-width)',
      height: '100vh',
      backgroundColor: 'var(--sidebar-bg)',
      display: 'flex',
      flexDirection: 'column',
      justifyContent: 'space-between',
      padding: collapsed ? '30px 14px' : '30px 24px',
      flexShrink: 0,
      boxShadow: 'var(--sidebar-shadow)',
      borderRight: '1px solid var(--border-color)',
      transition: 'var(--transition-smooth)'
    }}>
      <div className="sidebar-scrollable-container" style={{
        overflowY: 'auto',
        flex: 1,
        marginBottom: '20px',
        paddingRight: '4px'
      }}>
        {/* Brand Header: Collapsible Toggle */}
        <div style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: collapsed ? 'center' : 'space-between',
          marginBottom: '32px',
          padding: '0 8px',
          position: 'relative'
        }}>
          {!collapsed ? (
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <svg style={{ width: '32px', height: '32px', color: 'var(--sidebar-logo-color)' }} viewBox="0 0 24 24" fill="currentColor">
                  <path d="M12 2L4 10h16L12 2z" opacity="0.6"/>
                  <path d="M12 22l8-8H4l8 8z" opacity="0.8"/>
                  <path d="M2 12l8 8V4L2 12z" opacity="0.4"/>
                  <path d="M22 12l-8-8v16l8-8z" opacity="0.9"/>
                </svg>
              </div>
              <h1 style={{
                fontSize: '1.25rem',
                fontWeight: '800',
                letterSpacing: '-0.03em',
                color: 'var(--text-main)',
                lineHeight: '1.2'
              }}>
                EduPredict
              </h1>
            </div>
          ) : (
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }} onClick={() => setCollapsed(false)}>
              <svg style={{ width: '32px', height: '32px', color: 'var(--sidebar-logo-color)' }} viewBox="0 0 24 24" fill="currentColor">
                <path d="M12 2L4 10h16L12 2z" opacity="0.6"/>
                <path d="M12 22l8-8H4l8 8z" opacity="0.8"/>
                <path d="M2 12l8 8V4L2 12z" opacity="0.4"/>
                <path d="M22 12l-8-8v16l8-8z" opacity="0.9"/>
              </svg>
            </div>
          )}
          
          <button
            onClick={() => setCollapsed(!collapsed)}
            title={collapsed ? "Expand Menu" : "Collapse Menu"}
            style={{
              background: 'var(--search-bg)',
              border: '1px solid var(--search-border)',
              borderRadius: '50%',
              width: '24px',
              height: '24px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
              fontSize: '0.74rem',
              color: 'var(--text-main)',
              transition: 'var(--transition-smooth)',
              boxShadow: 'var(--shadow-micro)',
              marginLeft: collapsed ? '8px' : 'auto'
            }}
          >
            {collapsed ? '▶' : '◀'}
          </button>
        </div>

        {/* Quick Links Section in Sidebar */}
        {collapsed ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', alignItems: 'center', marginBottom: '28px' }}>
            <div onClick={() => setActiveTab('model')} style={{
              width: '36px', height: '36px', borderRadius: '50%',
              backgroundColor: 'var(--search-bg)', border: '1px solid var(--search-border)',
              color: 'var(--text-main)', display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontSize: '0.95rem', cursor: 'pointer', transition: 'var(--transition-smooth)'
            }} title="ML Model Registry" onMouseEnter={e => e.currentTarget.style.transform='scale(1.1)'} onMouseLeave={e => e.currentTarget.style.transform='scale(1)'}>
              🏆
            </div>
            <div onClick={() => setActiveTab('settings')} style={{
              width: '36px', height: '36px', borderRadius: '50%',
              backgroundColor: 'var(--search-bg)', border: '1px solid var(--search-border)',
              color: 'var(--text-main)', display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontSize: '0.95rem', cursor: 'pointer', transition: 'var(--transition-smooth)'
            }} title="Portal Settings" onMouseEnter={e => e.currentTarget.style.transform='scale(1.1)'} onMouseLeave={e => e.currentTarget.style.transform='scale(1)'}>
              ⚙️
            </div>
            <div onClick={() => setActiveTab('hadoop')} style={{
              width: '36px', height: '36px', borderRadius: '50%',
              backgroundColor: 'var(--search-bg)', border: '1px solid var(--search-border)',
              color: 'var(--text-main)', display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontSize: '0.95rem', cursor: 'pointer', transition: 'var(--transition-smooth)'
            }} title="Hadoop Cluster Hub" onMouseEnter={e => e.currentTarget.style.transform='scale(1.1)'} onMouseLeave={e => e.currentTarget.style.transform='scale(1)'}>
              📁
            </div>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginBottom: '28px' }}>
            <span style={{
              fontSize: '0.7rem',
              color: 'var(--text-muted)',
              textTransform: 'uppercase',
              letterSpacing: '0.08em',
              fontWeight: '800',
              paddingLeft: '8px'
            }}>
              Quick Links
            </span>
            
            <div style={{ display: 'flex', gap: '10px', paddingLeft: '8px' }}>
              <div onClick={() => setActiveTab('model')} style={{
                width: '36px', height: '36px', borderRadius: '50%',
                backgroundColor: 'var(--search-bg)', border: '1px solid var(--search-border)',
                color: 'var(--text-main)', display: 'flex', alignItems: 'center', justifyContent: 'center',
                fontSize: '0.95rem', cursor: 'pointer', transition: 'var(--transition-smooth)'
              }} title="ML Model Registry" onMouseEnter={e => e.currentTarget.style.transform='scale(1.1)'} onMouseLeave={e => e.currentTarget.style.transform='scale(1)'}>
                🏆
              </div>
              <div onClick={() => setActiveTab('settings')} style={{
                width: '36px', height: '36px', borderRadius: '50%',
                backgroundColor: 'var(--search-bg)', border: '1px solid var(--search-border)',
                color: 'var(--text-main)', display: 'flex', alignItems: 'center', justifyContent: 'center',
                fontSize: '0.95rem', cursor: 'pointer', transition: 'var(--transition-smooth)'
              }} title="Portal Settings" onMouseEnter={e => e.currentTarget.style.transform='scale(1.1)'} onMouseLeave={e => e.currentTarget.style.transform='scale(1)'}>
                ⚙️
              </div>
              <div onClick={() => setActiveTab('hadoop')} style={{
                width: '36px', height: '36px', borderRadius: '50%',
                backgroundColor: 'var(--search-bg)', border: '1px solid var(--search-border)',
                color: 'var(--text-main)', display: 'flex', alignItems: 'center', justifyContent: 'center',
                fontSize: '0.95rem', cursor: 'pointer', transition: 'var(--transition-smooth)'
              }} title="Hadoop Cluster Hub" onMouseEnter={e => e.currentTarget.style.transform='scale(1.1)'} onMouseLeave={e => e.currentTarget.style.transform='scale(1)'}>
                📁
              </div>
            </div>
          </div>
        )}

        {/* Dynamic Navigation Links */}
        <nav style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
          {navItems.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setActiveTab(item.id)}
                title={collapsed ? item.name : undefined}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: collapsed ? 'center' : 'flex-start',
                  gap: collapsed ? '0' : '14px',
                  width: '100%',
                  padding: collapsed ? '12px 0' : '12px 16px',
                  background: isActive ? 'var(--sidebar-bg-active)' : 'transparent',
                  border: 'none',
                  borderRadius: '8px',
                  color: isActive ? 'var(--sidebar-text-active)' : 'var(--sidebar-text)',
                  fontSize: '0.88rem',
                  fontWeight: isActive ? '700' : '600',
                  textAlign: collapsed ? 'center' : 'left',
                  cursor: 'pointer',
                  transition: 'var(--transition-smooth)',
                  boxShadow: isActive ? '0 4px 12px var(--primary-glow)' : 'none'
                }}
                onMouseEnter={(e) => {
                  if (!isActive) {
                    e.currentTarget.style.backgroundColor = 'var(--sidebar-hover-bg)';
                    e.currentTarget.style.color = 'var(--text-main)';
                  }
                }}
                onMouseLeave={(e) => {
                  if (!isActive) {
                    e.currentTarget.style.backgroundColor = 'transparent';
                    e.currentTarget.style.color = 'var(--sidebar-text)';
                  }
                }}
              >
                <span style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: isActive ? 'var(--sidebar-text-active)' : 'var(--sidebar-icon)',
                  flexShrink: 0,
                  transition: 'var(--transition-smooth)'
                }}>
                  {item.icon}
                </span>
                {!collapsed && (
                  <span style={{ whiteSpace: 'nowrap', textOverflow: 'ellipsis', overflow: 'hidden' }}>
                    {item.name}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>


      {/* Logout Action Section */}
      <button
        onClick={logout}
        title={collapsed ? "Sign Out" : undefined}
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: collapsed ? 'center' : 'flex-start',
          gap: collapsed ? '0' : '12px',
          width: '100%',
          padding: collapsed ? '12px 0' : '12px 16px',
          backgroundColor: 'var(--sidebar-logout-bg)',
          border: '1px solid var(--sidebar-logout-border)',
          borderRadius: 'var(--radius-sm)',
          color: 'var(--sidebar-text)',
          fontSize: '0.88rem',
          fontWeight: '700',
          textAlign: collapsed ? 'center' : 'left',
          cursor: 'pointer',
          transition: 'var(--transition-smooth)'
        }}
        onMouseEnter={(e) => {
          e.currentTarget.style.backgroundColor = 'var(--sidebar-logout-hover-bg)';
          e.currentTarget.style.color = 'var(--sidebar-logout-hover-color)';
          e.currentTarget.style.borderColor = 'var(--sidebar-logout-hover-border)';
        }}
        onMouseLeave={(e) => {
          e.currentTarget.style.backgroundColor = 'var(--sidebar-logout-bg)';
          e.currentTarget.style.color = 'var(--sidebar-text)';
          e.currentTarget.style.borderColor = 'var(--sidebar-logout-border)';
        }}
      >
        <span style={{ fontSize: '1.1rem' }}>🚪</span>
        {!collapsed && <span>Sign Out</span>}
      </button>
    </div>
  );
}

export default Sidebar;
