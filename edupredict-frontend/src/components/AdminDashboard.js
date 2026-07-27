import React from 'react';
import Dashboard from './Dashboard';
import FacultyManager from './FacultyManager';
import StudentManager from './StudentManager';
import HadoopHub from './HadoopHub';
import AuditLogs from './AuditLogs';
import ModelRegistry from './ModelRegistry';
import SystemSettings from './SystemSettings';

function AdminDashboard({ activeTab }) {
  switch (activeTab) {
    case 'overview':
      return <Dashboard />;
    case 'faculty':
      return <FacultyManager />;
    case 'students':
      return <StudentManager />;
    case 'hadoop':
      return <HadoopHub />;
    case 'audit':
      return <AuditLogs />;
    case 'model':
      return <ModelRegistry />;
    case 'settings':
      return <SystemSettings />;
    default:
      return <Dashboard />;
  }
}

export default AdminDashboard;
