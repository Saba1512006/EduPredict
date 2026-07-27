import React from 'react'
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { Toaster } from 'react-hot-toast'
import ProtectedRoute from './components/layout/ProtectedRoute'
import LandingPage from './pages/public/LandingPage'
import AboutPage from './pages/public/AboutPage'
import FeaturesPage from './pages/public/FeaturesPage'
import ArchitecturePage from './pages/public/ArchitecturePage'
import ContactPage from './pages/public/ContactPage'
import LoginPage from './pages/public/LoginPage'
import ScrollToTop from './components/layout/ScrollToTop'

const DemoPage = React.lazy(() => import('./pages/public/DemoPage'))
import { AccessDeniedPage, NotFoundPage } from './pages/shared/RouteStatePage'
import { LEGACY_REDIRECTS } from './navigation/navigationConfig'

const AdminDashboard = React.lazy(() => import('./pages/admin/AdminDashboard'))
const AdminDirectory = React.lazy(() => import('./pages/admin/AdminDirectory'))
const DepartmentManagement = React.lazy(() => import('./pages/admin/DepartmentManagement'))
const SubjectManagement = React.lazy(() => import('./pages/admin/SubjectManagement'))
const ClassManagement = React.lazy(() => import('./pages/admin/ClassManagement'))
const MyProfile = React.lazy(() => import('./pages/shared/MyProfile'))
const HadoopHub = React.lazy(() => import('./pages/admin/HadoopHub'))
const MLModelRegistry = React.lazy(() => import('./pages/admin/MLModelRegistry'))
const AlertsNotifications = React.lazy(() => import('./pages/admin/AlertsNotifications'))
const DatasetManagement = React.lazy(() => import('./pages/admin/DatasetManagement'))
const SupportInbox = React.lazy(() => import('./pages/admin/SupportInbox'))
const AuditTrail = React.lazy(() => import('./pages/admin/AuditTrailEnhanced'))
const MapReduceJobs = React.lazy(() => import('./components/mapreduce/MapReduceJobs'))

const TeacherDashboard = React.lazy(() => import('./pages/teacher/TeacherDashboard'))
const MyClasses = React.lazy(() => import('./pages/teacher/MyClasses'))
const ClassRoster = React.lazy(() => import('./pages/teacher/ClassRoster'))
const AttendanceManagement = React.lazy(() => import('./pages/teacher/AttendanceManagement'))
const Gradebook = React.lazy(() => import('./pages/teacher/Gradebook'))
const MLInsightsTeacher = React.lazy(() => import('./pages/teacher/MLInsights'))

const StudentDashboard = React.lazy(() => import('./pages/student/StudentDashboard'))
const AcademicProfile = React.lazy(() => import('./pages/student/AcademicProfile'))
const AttendanceTracker = React.lazy(() => import('./pages/student/AttendanceTracker'))
const PredictiveInsightsStudent = React.lazy(() => import('./pages/student/PredictiveInsights'))
const NotificationsStudent = React.lazy(() => import('./pages/student/Notifications'))
const SupportFeedback = React.lazy(() => import('./pages/student/SupportFeedback'))

const AnalystDashboard = React.lazy(() => import('./pages/analyst/AnalystDashboard'))
const MLModelCenter = React.lazy(() => import('./pages/analyst/MLModelCenter'))
const PredictiveWorkspace = React.lazy(() => import('./pages/analyst/PredictiveWorkspace'))
const HDFSObservatory = React.lazy(() => import('./pages/analyst/HDFSObservatory'))
const AnomalyDetection = React.lazy(() => import('./pages/analyst/AnomalyDetection'))
const StatisticalAnalysis = React.lazy(() => import('./pages/analyst/StatisticalAnalysis'))
const DataExploration = React.lazy(() => import('./pages/analyst/DataExploration'))
const PopulationRetention = React.lazy(() => import('./pages/analyst/PopulationRetention'))
function protectedPage(role, Component) {
  return <ProtectedRoute role={role}><Component /></ProtectedRoute>
}

function RouteFallback() {
  return <div role="status" style={{ padding: '32px', textAlign: 'center' }}>Loading page…</div>
}

export function App() {
  React.useEffect(() => {
    const accent = localStorage.getItem('edu_theme_accent') || 'teal'
    const colors = {
      teal: ['#1D9E75', '#E1F5EE', '#0F6E56'],
      cobalt: ['#378ADD', '#E6F0FA', '#205E9F'],
      ruby: ['#D85A30', '#FDF0EC', '#A63F1D'],
      emerald: ['#10B981', '#ECFDF5', '#065F46']
    }
    const [primary, light, dark] = colors[accent] || colors.teal
    document.documentElement.style.setProperty('--accent-primary', primary)
    document.documentElement.style.setProperty('--accent-light', light)
    document.documentElement.style.setProperty('--accent-dark', dark)
  }, [])

  return (
    <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <ScrollToTop />
      <Toaster position="top-right" toastOptions={{ duration: 3400 }} />
      <React.Suspense fallback={<RouteFallback />}>
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/about" element={<AboutPage />} />
          <Route path="/features" element={<FeaturesPage />} />
          <Route path="/demo" element={<DemoPage />} />
          <Route path="/architecture" element={<ArchitecturePage />} />
          <Route path="/contact" element={<ContactPage />} />
          <Route path="/platform" element={<Navigate to="/architecture" replace />} />
          <Route path="/roles" element={<Navigate to="/features" replace />} />
          <Route path="/login" element={<LoginPage />} />

          <Route path="/admin" element={protectedPage('admin', AdminDashboard)} />
          <Route path="/admin/users" element={protectedPage('admin', AdminDirectory)} />
          <Route path="/admin/users/students" element={protectedPage('admin', AdminDirectory)} />
          <Route path="/admin/users/:tab" element={protectedPage('admin', AdminDirectory)} />
          <Route path="/admin/departments" element={protectedPage('admin', DepartmentManagement)} />
          <Route path="/admin/subjects" element={protectedPage('admin', SubjectManagement)} />
          <Route path="/admin/classes" element={protectedPage('admin', ClassManagement)} />
          <Route path="/admin/profile" element={protectedPage('admin', MyProfile)} />
          <Route path="/admin/storage" element={protectedPage('admin', HadoopHub)} />
          <Route path="/admin/mapreduce" element={protectedPage('admin', MapReduceJobs)} />
          <Route path="/admin/training" element={protectedPage('admin', MLModelRegistry)} />
          <Route path="/admin/predictions" element={protectedPage('admin', AlertsNotifications)} />
          <Route path="/admin/datasets" element={protectedPage('admin', DatasetManagement)} />
          <Route path="/admin/support" element={protectedPage('admin', SupportInbox)} />
          <Route path="/admin/anomalies" element={<ProtectedRoute role="admin"><AnomalyDetection role="admin" /></ProtectedRoute>} />
          <Route path="/admin/statistics" element={<ProtectedRoute role="admin"><StatisticalAnalysis role="admin" /></ProtectedRoute>} />
          <Route path="/admin/explore" element={<ProtectedRoute role="admin"><DataExploration role="admin" /></ProtectedRoute>} />
          <Route path="/admin/population" element={<ProtectedRoute role="admin"><PopulationRetention role="admin" /></ProtectedRoute>} />
          <Route path="/admin/audit" element={protectedPage('admin', AuditTrail)} />

          <Route path="/teacher" element={protectedPage('faculty_teacher', TeacherDashboard)} />
          <Route path="/teacher/classes" element={protectedPage('faculty_teacher', MyClasses)} />
          <Route path="/teacher/classes/:id/roster" element={protectedPage('faculty_teacher', ClassRoster)} />
          <Route path="/teacher/attendance" element={protectedPage('faculty_teacher', AttendanceManagement)} />
          <Route path="/teacher/gradebook" element={protectedPage('faculty_teacher', Gradebook)} />
          <Route path="/teacher/insights" element={protectedPage('faculty_teacher', MLInsightsTeacher)} />
          <Route path="/teacher/audit" element={protectedPage('faculty_teacher', AuditTrail)} />
          <Route path="/teacher/profile" element={protectedPage('faculty_teacher', MyProfile)} />

          <Route path="/student" element={protectedPage('student', StudentDashboard)} />
          <Route path="/student/profile" element={protectedPage('student', AcademicProfile)} />
          <Route path="/student/attendance" element={protectedPage('student', AttendanceTracker)} />
          <Route path="/student/insights" element={protectedPage('student', PredictiveInsightsStudent)} />
          <Route path="/student/notifications" element={protectedPage('student', NotificationsStudent)} />
          <Route path="/student/support" element={protectedPage('student', SupportFeedback)} />
          <Route path="/student/account" element={protectedPage('student', MyProfile)} />

          <Route path="/analyst" element={protectedPage('analyst', AnalystDashboard)} />
          <Route path="/analyst/training" element={protectedPage('analyst', MLModelCenter)} />
          <Route path="/analyst/predictions" element={protectedPage('analyst', PredictiveWorkspace)} />
          <Route path="/analyst/storage" element={protectedPage('analyst', HDFSObservatory)} />
          <Route path="/analyst/anomalies" element={protectedPage('analyst', AnomalyDetection)} />
          <Route path="/analyst/statistics" element={protectedPage('analyst', StatisticalAnalysis)} />
          <Route path="/analyst/explore" element={protectedPage('analyst', DataExploration)} />
          <Route path="/analyst/population" element={protectedPage('analyst', PopulationRetention)} />
          <Route path="/analyst/mapreduce" element={protectedPage('analyst', MapReduceJobs)} />
          <Route path="/analyst/datasets" element={protectedPage('analyst', DatasetManagement)} />
          <Route path="/analyst/audit" element={protectedPage('analyst', AuditTrail)} />
          <Route path="/analyst/profile" element={protectedPage('analyst', MyProfile)} />

          {Object.entries(LEGACY_REDIRECTS).map(([from, to]) => (
            <Route key={from} path={from} element={<Navigate to={to} replace />} />
          ))}

          <Route path="/403" element={<AccessDeniedPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </React.Suspense>
    </BrowserRouter>
  )
}

export default App
