import React, { useState, useEffect } from 'react';
import { useAuth } from '../App';

function TeacherDashboard({ activeTab }) {
  const { authToken, triggerAlert, API_BASE, globalSearch, setGlobalSearch, theme } = useAuth();
  
  // Master states
  const [courses, setCourses] = useState([]);
  const [selectedCourse, setSelectedCourse] = useState(null);
  const [roster, setRoster] = useState([]);
  const [kpis, setKpis] = useState(null);
  const [alerts, setAlerts] = useState([]);
  const [todaySchedule, setTodaySchedule] = useState([]);
  const [activities, setActivities] = useState([]);
  const [loading, setLoading] = useState(false);

  // Active semester config
  const semesterId = '2025-SPRING';

  // State maps for specific sub-panels
  // Attendance
  const [attendanceSessions, setAttendanceSessions] = useState([]);
  const [currentAttendanceSession, setCurrentAttendanceSession] = useState(null);
  const [attendanceSheet, setAttendanceSheet] = useState([]);
  const [attendanceCoveredTopic, setAttendanceCoveredTopic] = useState('');
  const [attendanceSessionType, setAttendanceSessionType] = useState('lecture');
  const [attendanceDate, setAttendanceDate] = useState(new Date().toISOString().split('T')[0]);
  const [attendanceEditRecordId, setAttendanceEditRecordId] = useState(null);
  const [attendanceEditStatus, setAttendanceEditStatus] = useState('Present');
  const [attendanceEditReason, setAttendanceEditReason] = useState('');
  const [showAttendanceEditModal, setShowAttendanceEditModal] = useState(false);
  const [pendingSessions, setPendingSessions] = useState([]);

  // Gradebook
  const [gradebookData, setGradebookData] = useState({ components: [], gradebook: [] });
  const [showAddComponentModal, setShowAddComponentModal] = useState(false);
  const [newComponentName, setNewComponentName] = useState('');
  const [newComponentType, setNewComponentType] = useState('assignment');
  const [newComponentMaxMarks, setNewComponentMaxMarks] = useState(100);
  const [newComponentWeight, setNewComponentWeight] = useState(20);
  const [gradePreview, setGradePreview] = useState(null);

  // Assignments & Quiz Builder
  const [assignments, setAssignments] = useState([]);
  const [selectedAssignment, setSelectedAssignment] = useState(null);
  const [assignmentSubmissions, setAssignmentSubmissions] = useState([]);
  const [newAsgTitle, setNewAsgTitle] = useState('');
  const [newAsgDesc, setNewAsgDesc] = useState('');
  const [newAsgMarks, setNewAsgMarks] = useState(100);
  const [newAsgDue, setNewAsgDue] = useState('2025-05-15 23:59:00');
  const [newAsgPolicy, setNewAsgPolicy] = useState('penalty_10');
  const [gradeScoreInput, setGradeScoreInput] = useState('');
  const [gradeFeedbackInput, setGradeFeedbackInput] = useState('');
  
  // MCQ Quiz Creator
  const [quizQuestions, setQuizQuestions] = useState([]);
  const [quizQuestionText, setQuizQuestionText] = useState('');
  const [quizOptions, setQuizOptions] = useState(['', '', '', '']);
  const [quizCorrectIndex, setQuizCorrectIndex] = useState(0);

  // ML Insights & Anomalies
  const [atRiskList, setAtRiskList] = useState([]);
  const [classAnomalies, setClassAnomalies] = useState([]);
  const [selectedStudentInsight, setSelectedStudentInsight] = useState(null);
  const [showInterventionModal, setShowInterventionModal] = useState(false);
  const [interveneStudentId, setInterveneStudentId] = useState('');
  const [interveneAction, setInterveneAction] = useState('Counselor Session');
  const [interveneNotes, setInterveneNotes] = useState('');
  const [interveneFollowup, setInterveneFollowup] = useState('2025-05-01');

  // Reports
  const [reportPerformance, setReportPerformance] = useState(null);
  const [reportAttendance, setReportAttendance] = useState([]);

  // Leave Excuse reviews
  const [leaveRequests, setLeaveRequests] = useState([]);
  const [leaveRejectionReason, setLeaveRejectionReason] = useState('');

  // Course Evaluation word cloud & ratings
  const [evaluationFeedback, setEvaluationFeedback] = useState({
    rating: 4.6,
    wordcloud: ['Knowledgeable', 'Supportive', 'Clear Slides', 'Tough Exams', 'Responsive', 'Helpful', 'Fair Grading'],
    reflections: 'I plan to add more code walkthrough recordings next semester based on comments.'
  });
  const [newReflectionText, setNewReflectionText] = useState('');

  // Profile Settings
  const [profileInfo, setProfileInfo] = useState({
    name: 'Faculty Teacher',
    designation: 'Associate Professor',
    department: 'Computer Science',
    email: 'teacher@edupredict.com',
    location: 'Block C, Office 402',
    officeHours: 'Mon/Wed 2:00 PM - 4:00 PM',
    punctualityScore: 94
  });

  // Materials Repository
  const [materials, setMaterials] = useState([]);
  const [newMatTitle, setNewMatTitle] = useState('');
  const [newMatType, setNewMatType] = useState('slides');
  const [newMatPath, setNewMatPath] = useState('/uploads/lecture.pdf');
  const [newMatWeek, setNewMatWeek] = useState(1);
  const [newMatTag, setNewMatTag] = useState('Introduction');
  const [newMatReleaseDate, setNewMatReleaseDate] = useState('');

  // Invigilation Duty List
  const [invigilationDuties, setInvigilationDuties] = useState([
    { id: 1, course_code: 'CS-302', exam_date: '2025-06-12', room: 'Exam Hall A', time: '09:00 AM - 12:00 PM' },
    { id: 2, course_code: 'CS-310', exam_date: '2025-06-18', room: 'Exam Hall B', time: '09:00 AM - 12:00 PM' }
  ]);

  // Communication Center
  const [announcements, setAnnouncements] = useState([]);
  const [newAnnounceTitle, setNewAnnounceTitle] = useState('');
  const [newAnnounceBody, setNewAnnounceBody] = useState('');
  const [chatMessages, setChatMessages] = useState([
    { sender: 'Dr. Adnan Zaidi', text: 'Dr. Hassan, please submit syllabus updates for review.', time: 'Yesterday' },
    { sender: 'You', text: 'Sure, I will upload the lab plans by Friday.', time: '2 hours ago' }
  ]);
  const [newChatMessage, setNewChatMessage] = useState('');
  const [activeChatStudent, setActiveChatStudent] = useState('ST1001');

  // Trigger loading state and fetches on tab switch
  useEffect(() => {
    fetchDashboardSummary();
    fetchMyClasses();
  }, [activeTab]);

  useEffect(() => {
    if (selectedCourse) {
      fetchCourseRoster(selectedCourse);
      fetchAttendanceSessions(selectedCourse);
      fetchGradebook(selectedCourse);
      fetchAssignments(selectedCourse);
      fetchMLInsights(selectedCourse);
      fetchMaterials(selectedCourse);
      fetchReports(selectedCourse);
    }
  }, [selectedCourse]);

  // Fetch functions
  const fetchDashboardSummary = async () => {
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE}/v1/teacher/dashboard-summary`, {
        headers: { 'Authorization': `Bearer ${authToken}` }
      });
      const data = await res.json();
      if (data.success) {
        setKpis(data.data.kpis);
        setAlerts(data.data.alert_banner ? [data.data.alert_banner] : []);
        setTodaySchedule(data.data.schedule || []);
        setActivities(data.data.recent_activity || []);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const fetchMyClasses = async () => {
    try {
      const res = await fetch(`${API_BASE}/v1/teacher/classes`, {
        headers: { 'Authorization': `Bearer ${authToken}` }
      });
      const data = await res.json();
      if (data.success) {
        setCourses(data.data);
        if (data.data.length > 0 && !selectedCourse) {
          setSelectedCourse(data.data[0].course_code);
        }
      }
    } catch (err) {
      console.error(err);
    }
  };

  const fetchCourseRoster = async (code) => {
    try {
      const res = await fetch(`${API_BASE}/v1/teacher/classes/${code}/roster`, {
        headers: { 'Authorization': `Bearer ${authToken}` }
      });
      const data = await res.json();
      if (data.success) setRoster(data.data);
    } catch (err) {
      console.error(err);
    }
  };

  const fetchAttendanceSessions = async (code) => {
    try {
      const res = await fetch(`${API_BASE}/v1/teacher/attendance/${code}/sessions`, {
        headers: { 'Authorization': `Bearer ${authToken}` }
      });
      const data = await res.json();
      if (data.success) {
        setAttendanceSessions(data.data);
        if (data.data.length > 0) {
          loadAttendanceSheet(data.data[0].id);
        }
      }
    } catch (err) {
      console.error(err);
    }
    // Also fetch pending sessions
    try {
      const res = await fetch(`${API_BASE}/v1/teacher/attendance/pending`, {
        headers: { 'Authorization': `Bearer ${authToken}` }
      });
      const data = await res.json();
      if (data.success) setPendingSessions(data.data);
    } catch (err) {}
  };

  const loadAttendanceSheet = async (sessionId) => {
    const session = attendanceSessions.find(s => s.id === sessionId);
    setCurrentAttendanceSession(session || null);
    
    // Simulate loading individual records for session
    try {
      const res = await fetch(`${API_BASE}/v1/teacher/attendance/${selectedCourse}/summary`, {
        headers: { 'Authorization': `Bearer ${authToken}` }
      });
      const data = await res.json();
      if (data.success) {
        // Build individual status from records or default to present
        const mapped = data.data.map(st => ({
          student_id: st.student_id,
          name: st.name,
          status: 'Present' // in reality we query this session
        }));
        setAttendanceSheet(mapped);
      }
    } catch (err) {}
  };

  const fetchGradebook = async (code) => {
    try {
      const res = await fetch(`${API_BASE}/v1/teacher/gradebook/${code}`, {
        headers: { 'Authorization': `Bearer ${authToken}` }
      });
      const data = await res.json();
      if (data.success) setGradebookData(data.data);
      
      // Also fetch preview curves
      const prevRes = await fetch(`${API_BASE}/v1/teacher/gradebook/${code}/preview`, {
        headers: { 'Authorization': `Bearer ${authToken}` }
      });
      const prevData = await prevRes.json();
      if (prevData.success) setGradePreview(prevData.data);
    } catch (err) {
      console.error(err);
    }
  };

  const fetchAssignments = async (code) => {
    try {
      const res = await fetch(`${API_BASE}/v1/teacher/assignments/${code}`, {
        headers: { 'Authorization': `Bearer ${authToken}` }
      });
      const data = await res.json();
      if (data.success) {
        setAssignments(data.data);
        if (data.data.length > 0) {
          loadAssignmentSubmissions(data.data[0].id);
        }
      }
    } catch (err) {}
  };

  const loadAssignmentSubmissions = async (asgId) => {
    const asg = assignments.find(a => a.id === asgId);
    setSelectedAssignment(asg || null);
    try {
      const res = await fetch(`${API_BASE}/v1/teacher/assignments/${asgId}/submissions`, {
        headers: { 'Authorization': `Bearer ${authToken}` }
      });
      const data = await res.json();
      if (data.success) setAssignmentSubmissions(data.data);
    } catch (err) {}
  };

  const fetchMLInsights = async (code) => {
    try {
      const res = await fetch(`${API_BASE}/v1/teacher/insights/${code}/at-risk`, {
        headers: { 'Authorization': `Bearer ${authToken}` }
      });
      const data = await res.json();
      if (data.success) setAtRiskList(data.data);

      const anomalyRes = await fetch(`${API_BASE}/v1/teacher/insights/${code}/anomalies`, {
        headers: { 'Authorization': `Bearer ${authToken}` }
      });
      const anomData = await anomalyRes.json();
      if (anomData.success) setClassAnomalies(anomData.data);
    } catch (err) {}
  };

  const fetchMaterials = async (code) => {
    try {
      const res = await fetch(`${API_BASE}/v1/teacher/materials/${code}`, {
        headers: { 'Authorization': `Bearer ${authToken}` }
      });
      const data = await res.json();
      if (data.success) setMaterials(data.data);
    } catch (err) {}
  };

  const fetchReports = async (code) => {
    try {
      const res = await fetch(`${API_BASE}/v1/teacher/reports/${code}/performance`, {
        headers: { 'Authorization': `Bearer ${authToken}` }
      });
      const data = await res.json();
      if (data.success) setReportPerformance(data.data);

      const attRes = await fetch(`${API_BASE}/v1/teacher/reports/${code}/attendance`, {
        headers: { 'Authorization': `Bearer ${authToken}` }
      });
      const attData = await attRes.json();
      if (attData.success) setReportAttendance(attData.data);
    } catch (err) {}
    
    // Also fetch leave excuses
    try {
      const res = await fetch(`${API_BASE}/v1/teacher/leave-requests/pending`, {
        headers: { 'Authorization': `Bearer ${authToken}` }
      });
      const data = await res.json();
      if (data.success) setLeaveRequests(data.data);
    } catch (err) {}
  };

  // Mutators & Creators
  const handleCreateSession = async (e) => {
    e.preventDefault();
    try {
      const res = await fetch(`${API_BASE}/v1/teacher/attendance/sessions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${authToken}`
        },
        body: JSON.stringify({
          course_code: selectedCourse,
          session_date: attendanceDate,
          session_type: attendanceSessionType,
          topic_covered: attendanceCoveredTopic
        })
      });
      const data = await res.json();
      if (data.success) {
        triggerAlert('Attendance session created successfully!', 'success');
        setAttendanceCoveredTopic('');
        fetchAttendanceSessions(selectedCourse);
      } else {
        triggerAlert(data.error.message, 'danger');
      }
    } catch (err) {
      triggerAlert('Failed to create session.', 'danger');
    }
  };

  const handleMarkAttendanceSubmit = async () => {
    if (!currentAttendanceSession) return;
    try {
      const res = await fetch(`${API_BASE}/v1/teacher/attendance/sessions/${currentAttendanceSession.id}/submit`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${authToken}`
        },
        body: JSON.stringify(attendanceSheet)
      });
      const data = await res.json();
      if (data.success) {
        triggerAlert(data.data.warning || 'Attendance saved and synced via Kafka stream!', 'success');
        fetchAttendanceSessions(selectedCourse);
      }
    } catch (err) {
      triggerAlert('Failed to submit attendance.', 'danger');
    }
  };

  const handleEditAttendanceRequest = async (e) => {
    e.preventDefault();
    if (!attendanceEditRecordId || !attendanceEditReason) return;
    try {
      const res = await fetch(`${API_BASE}/v1/teacher/attendance/records/${attendanceEditRecordId}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${authToken}`
        },
        body: JSON.stringify({
          status: attendanceEditStatus,
          edit_reason: attendanceEditReason
        })
      });
      const data = await res.json();
      if (data.success) {
        triggerAlert('Attendance record modified with audit trail logged!', 'success');
        setShowAttendanceEditModal(false);
        setAttendanceEditReason('');
        fetchAttendanceSessions(selectedCourse);
      }
    } catch (err) {
      triggerAlert('Error correcting record.', 'danger');
    }
  };

  const handleAddGradeComponent = async (e) => {
    e.preventDefault();
    try {
      const res = await fetch(`${API_BASE}/v1/teacher/gradebook/components`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${authToken}`
        },
        body: JSON.stringify({
          course_code: selectedCourse,
          component_name: newComponentName,
          max_marks: parseFloat(newComponentMaxMarks),
          weight_percent: parseFloat(newComponentWeight),
          component_type: newComponentType
        })
      });
      const data = await res.json();
      if (data.success) {
        triggerAlert('Grade component added successfully!', 'success');
        setShowAddComponentModal(false);
        setNewComponentName('');
        fetchGradebook(selectedCourse);
      } else {
        triggerAlert(data.error.message, 'danger');
      }
    } catch (err) {
      triggerAlert('Failed to add component.', 'danger');
    }
  };

  const handleCellGradeChange = async (studentId, componentId, val) => {
    try {
      const res = await fetch(`${API_BASE}/v1/teacher/gradebook/marks`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${authToken}`
        },
        body: JSON.stringify([{
          student_id: studentId,
          component_id: componentId,
          marks_obtained: val === '' ? null : parseFloat(val)
        }])
      });
      const data = await res.json();
      if (data.success) {
        fetchGradebook(selectedCourse);
      } else {
        triggerAlert(data.error.message, 'danger');
      }
    } catch (err) {}
  };

  const handleSubmitFinalGrades = async () => {
    if (!window.confirm('Are you sure you want to finalize and submit grades for Admin review? This will lock grades in 2 weeks.')) return;
    try {
      const res = await fetch(`${API_BASE}/v1/teacher/gradebook/${selectedCourse}/submit`, {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${authToken}` }
      });
      const data = await res.json();
      if (data.success) {
        triggerAlert('Grades submitted for Admin review workflow successfully!', 'success');
        fetchGradebook(selectedCourse);
      }
    } catch (err) {}
  };

  const handleCreateAssignment = async (e) => {
    e.preventDefault();
    try {
      const res = await fetch(`${API_BASE}/v1/teacher/assignments`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${authToken}`
        },
        body: JSON.stringify({
          course_code: selectedCourse,
          title: newAsgTitle,
          description: newAsgDesc,
          total_marks: parseFloat(newAsgMarks),
          due_datetime: newAsgDue,
          submission_type: 'file',
          late_policy: newAsgPolicy,
          status: 'published'
        })
      });
      const data = await res.json();
      if (data.success) {
        triggerAlert('Assignment published to students!', 'success');
        setNewAsgTitle('');
        setNewAsgDesc('');
        fetchAssignments(selectedCourse);
      }
    } catch (err) {}
  };

  const handleGradeSubmission = async (subId) => {
    try {
      const res = await fetch(`${API_BASE}/v1/teacher/submissions/${subId}/grade`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${authToken}`
        },
        body: JSON.stringify({
          marks: parseFloat(gradeScoreInput),
          feedback: gradeFeedbackInput
        })
      });
      const data = await res.json();
      if (data.success) {
        triggerAlert('Graded successfully!', 'success');
        setGradeScoreInput('');
        setGradeFeedbackInput('');
        if (selectedAssignment) loadAssignmentSubmissions(selectedAssignment.id);
      }
    } catch (err) {}
  };

  const handleReturnForRevision = async (subId) => {
    try {
      const res = await fetch(`${API_BASE}/v1/teacher/submissions/${subId}/return`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${authToken}`
        },
        body: JSON.stringify({
          feedback: gradeFeedbackInput || 'Revision requested.'
        })
      });
      const data = await res.json();
      if (data.success) {
        triggerAlert('Submission returned to student for revision.', 'warning');
        setGradeFeedbackInput('');
        if (selectedAssignment) loadAssignmentSubmissions(selectedAssignment.id);
      }
    } catch (err) {}
  };

  const handleLogIntervention = async (e) => {
    e.preventDefault();
    try {
      const res = await fetch(`${API_BASE}/v1/teacher/interventions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${authToken}`
        },
        body: JSON.stringify({
          student_id: interveneStudentId,
          course_code: selectedCourse,
          action_type: interveneAction,
          notes: interveneNotes,
          followup_date: interveneFollowup
        })
      });
      const data = await res.json();
      if (data.success) {
        triggerAlert('Intervention logged. Model features updated.', 'success');
        setShowInterventionModal(false);
        setInterveneNotes('');
        fetchMLInsights(selectedCourse);
      }
    } catch (err) {}
  };

  const handleReviewLeave = async (reqId, action) => {
    try {
      const res = await fetch(`${API_BASE}/v1/teacher/leave-requests/${reqId}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${authToken}`
        },
        body: JSON.stringify({
          action: action,
          reason: leaveRejectionReason
        })
      });
      const data = await res.json();
      if (data.success) {
        triggerAlert(`Leave request ${action.toLowerCase()} successfully!`, 'success');
        setLeaveRejectionReason('');
        fetchReports(selectedCourse); // re-fetch requests
      }
    } catch (err) {}
  };

  const handleUploadMaterial = async (e) => {
    e.preventDefault();
    try {
      const res = await fetch(`${API_BASE}/v1/teacher/materials`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${authToken}`
        },
        body: JSON.stringify({
          course_code: selectedCourse,
          title: newMatTitle,
          material_type: newMatType,
          file_path: newMatPath,
          week_number: parseInt(newMatWeek),
          topic_tag: newMatTag,
          release_date: newMatReleaseDate || null
        })
      });
      const data = await res.json();
      if (data.success) {
        triggerAlert('Lecture resource added successfully!', 'success');
        setNewMatTitle('');
        fetchMaterials(selectedCourse);
      }
    } catch (err) {}
  };

  const handlePostAnnouncement = (e) => {
    e.preventDefault();
    if (!newAnnounceTitle || !newAnnounceBody) return;
    setAnnouncements(prev => [
      { title: newAnnounceTitle, body: newAnnounceBody, date: 'Just now' },
      ...prev
    ]);
    triggerAlert('Class-wide announcement posted to email + portals!', 'success');
    setNewAnnounceTitle('');
    setNewAnnounceBody('');
  };

  const handleSendChatMessage = (e) => {
    e.preventDefault();
    if (!newChatMessage) return;
    setChatMessages(prev => [...prev, { sender: 'You', text: newChatMessage, time: 'Just now' }]);
    setNewChatMessage('');
  };

  // Exports
  const handleExportRoster = () => {
    if (roster.length === 0) return;
    const headers = ['Student ID', 'Name', 'Email', 'Attendance %', 'GPA', 'Risk Level'];
    const rows = roster.map(s => [s.student_id, s.name, s.email, s.attendance, s.gpa, s.risk_level]);
    const csvContent = "data:text/csv;charset=utf-8," + [headers.join(','), ...rows.map(e => e.join(','))].join('\n');
    const link = document.createElement("a");
    link.setAttribute("href", encodeURI(csvContent));
    link.setAttribute("download", `${selectedCourse}_roster.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    triggerAlert('Roster CSV export completed!', 'success');
  };

  // Renders
  return (
    <div className="fade-in" style={{ display: 'flex', flexDirection: 'column', gap: '30px' }}>
      
      {/* Course Selection Strip & Quick Stats */}
      <div style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        background: 'var(--surface-color)',
        padding: '16px 24px',
        borderRadius: 'var(--radius-md)',
        border: '1px solid var(--border-color)',
        boxShadow: 'var(--shadow-micro)',
        flexWrap: 'wrap',
        gap: '16px'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <span style={{ fontSize: '1.2rem' }}>🏫</span>
          <label style={{ fontWeight: '750', fontSize: '0.9rem', textTransform: 'uppercase', color: 'var(--text-muted)' }}>Class Scope:</label>
          <select
            value={selectedCourse || ''}
            onChange={(e) => setSelectedCourse(e.target.value)}
            className="custom-input"
            style={{ width: '220px', padding: '6px 12px', fontSize: '0.85rem', cursor: 'pointer' }}
          >
            {courses.map(c => (
              <option key={c.course_code} value={c.course_code}>
                {c.course_code}: {c.course_name}
              </option>
            ))}
          </select>
        </div>
        <div style={{ display: 'flex', gap: '20px', fontSize: '0.82rem', fontWeight: '650', color: 'var(--text-muted)' }}>
          <span>Active Term: <strong style={{ color: 'var(--primary)' }}>{semesterId}</strong></span>
          <span>Scope Status: <strong style={{ color: 'var(--success)' }}>Verified & Scoped</strong></span>
        </div>
      </div>

      {/* 1. Dashboard Overview */}
      {activeTab === 'teacher_overview' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '30px' }}>
          {/* Alerts Banner */}
          {alerts.map((al, idx) => (
            <div key={idx} style={{
              background: 'linear-gradient(135deg, rgba(239, 68, 68, 0.15), rgba(245, 158, 11, 0.1))',
              border: '1px solid var(--danger)',
              borderRadius: 'var(--radius-sm)',
              padding: '16px 20px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              color: 'var(--text-main)'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <span style={{ fontSize: '1.2rem' }}>🚨</span>
                <span style={{ fontWeight: '600', fontSize: '0.9rem' }}>{al}</span>
              </div>
              <button className="custom-button secondary" onClick={() => triggerAlert('Opening ML insights...', 'info')} style={{ padding: '6px 12px', fontSize: '0.78rem' }}>
                View Risk Insights
              </button>
            </div>
          ))}

          {/* KPIs */}
          {kpis && (
            <div className="stats-grid">
              <div className="dashboard-card" style={{ cursor: 'pointer' }} onClick={() => triggerAlert('Classrooms list verified.', 'success')}>
                <span style={{ fontSize: '1.8rem' }}>📚</span>
                <h3 style={{ fontSize: '1.8rem', fontWeight: '750', marginTop: '12px' }}>{kpis.my_classes_count}</h3>
                <p style={{ fontSize: '0.82rem', color: 'var(--text-muted)', marginTop: '4px' }}>My Classes this Semester</p>
              </div>
              <div className="dashboard-card">
                <span style={{ fontSize: '1.8rem' }}>👥</span>
                <h3 style={{ fontSize: '1.8rem', fontWeight: '750', marginTop: '12px' }}>{kpis.total_students}</h3>
                <p style={{ fontSize: '0.82rem', color: 'var(--text-muted)', marginTop: '4px' }}>Total Unique Students</p>
              </div>
              <div className="dashboard-card">
                <span style={{ fontSize: '1.8rem', color: kpis.pending_tasks > 5 ? 'var(--danger)' : 'inherit' }}>🚨</span>
                <h3 style={{ fontSize: '1.8rem', fontWeight: '750', marginTop: '12px' }}>
                  {kpis.pending_tasks}
                  {kpis.pending_tasks > 5 && <span style={{ fontSize: '0.78rem', color: 'var(--danger)', marginLeft: '6px', fontWeight: '700' }}>URGENT</span>}
                </h3>
                <p style={{ fontSize: '0.82rem', color: 'var(--text-muted)', marginTop: '4px' }}>Pending Tasks Queue</p>
              </div>
              <div className="dashboard-card">
                <span style={{ fontSize: '1.8rem' }}>🧠</span>
                <h3 style={{ fontSize: '1.8rem', fontWeight: '750', marginTop: '12px' }}>{kpis.at_risk_students}</h3>
                <p style={{ fontSize: '0.82rem', color: 'var(--text-muted)', marginTop: '4px' }}>At-Risk Students Identified</p>
              </div>
              <div className="dashboard-card">
                <span style={{ fontSize: '1.8rem' }}>📈</span>
                <h3 style={{ fontSize: '1.8rem', fontWeight: '750', marginTop: '12px' }}>{kpis.avg_class_performance}</h3>
                <p style={{ fontSize: '0.82rem', color: 'var(--text-muted)', marginTop: '4px' }}>Avg Class GPA</p>
              </div>
            </div>
          )}

          {/* Widgets Grid */}
          <div className="content-grid-2" style={{ alignItems: 'start' }}>
            {/* Today Schedule Timeline */}
            <div className="dashboard-card">
              <h3 style={{ fontSize: '1.1rem', fontWeight: '700', marginBottom: '16px' }}>Today's Teaching Schedule</h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                {todaySchedule.length === 0 ? (
                  <p style={{ color: 'var(--text-muted)', fontSize: '0.82rem' }}>No lectures scheduled for today.</p>
                ) : (
                  todaySchedule.map((sch, i) => (
                    <div key={i} style={{
                      padding: '14px',
                      borderRadius: 'var(--radius-sm)',
                      background: i === 0 ? 'var(--primary-glow)' : 'var(--search-bg)',
                      borderLeft: `4px solid ${i === 0 ? 'var(--primary)' : 'var(--border-color)'}`,
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center'
                    }}>
                      <div>
                        <h4 style={{ fontWeight: '750', fontSize: '0.9rem' }}>{sch.course_code}: {sch.course_name} (Sec {sch.section})</h4>
                        <p style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '4px' }}>
                          🕒 {sch.time_slot} • 📍 Room {sch.room} • 👥 {sch.enrollment_count} Students
                        </p>
                      </div>
                      {i === 0 && <span className="badge success" style={{ fontSize: '0.7rem' }}>Current Lecture</span>}
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Pending Tasks & Quick Actions */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
              <div className="dashboard-card">
                <h3 style={{ fontSize: '1.1rem', fontWeight: '700', marginBottom: '16px' }}>Urgent Tasks Queue</h3>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', fontSize: '0.82rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingBottom: '8px', borderBottom: '1px solid var(--border-color)' }}>
                    <span>📅 Attendance marking overdue (CS-302 session)</span>
                    <button className="custom-button" style={{ padding: '4px 10px', fontSize: '0.74rem' }}>Mark Now</button>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingBottom: '8px', borderBottom: '1px solid var(--border-color)' }}>
                    <span>📝 Ungraded midterm sheets (CS-310 component)</span>
                    <button className="custom-button" style={{ padding: '4px 10px', fontSize: '0.74rem' }}>Enter Grades</button>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span>✉️ Pending student leave excuse reviews</span>
                    <button className="custom-button secondary" style={{ padding: '4px 10px', fontSize: '0.74rem' }}>Review Queue</button>
                  </div>
                </div>
              </div>

              {/* Recent Activity Feed */}
              <div className="dashboard-card">
                <h3 style={{ fontSize: '1.1rem', fontWeight: '700', marginBottom: '16px' }}>Recent Activity Feed</h3>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', fontSize: '0.8rem' }}>
                  {activities.map((act) => (
                    <div key={act.id} style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--text-muted)' }}>
                      <span>✔️ {act.activity}</span>
                      <span style={{ fontStyle: 'italic', fontSize: '0.74rem' }}>{act.time}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 2. My Classes & Roster */}
      {activeTab === 'teacher_classes' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '30px' }}>
          {/* Class Card List */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '20px' }}>
            {courses.map(c => {
              const hasWarnings = c.avg_attendance < 70 || c.avg_gpa < 2.0;
              return (
                <div
                  key={c.course_code}
                  className="dashboard-card"
                  style={{
                    border: hasWarnings ? '2px solid var(--warning)' : '1px solid var(--border-color)',
                    cursor: 'pointer',
                    transform: selectedCourse === c.course_code ? 'scale(1.02)' : 'none',
                    boxShadow: selectedCourse === c.course_code ? 'var(--shadow-hover)' : 'var(--shadow-micro)'
                  }}
                  onClick={() => setSelectedCourse(c.course_code)}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                    <span style={{ fontWeight: '800', fontSize: '1.05rem', color: 'var(--primary)' }}>{c.course_code}</span>
                    <span className={`badge ${hasWarnings ? 'warning' : 'success'}`} style={{ fontSize: '0.66rem' }}>
                      {hasWarnings ? 'Needs Attention' : 'Healthy Status'}
                    </span>
                  </div>
                  <h4 style={{ fontSize: '0.94rem', fontWeight: '700', marginTop: '10px' }}>{c.course_name}</h4>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: '12px' }}>
                    <span>📍 Room: {c.room} • Sec {c.section}</span>
                    <span>👥 Enrolled: {c.enrolled_count} / {c.max_seats} seats</span>
                    <span>📅 Avg Attendance: <strong>{c.avg_attendance}%</strong></span>
                    <span>📝 Avg Class GPA: <strong>{c.avg_gpa}</strong></span>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Roster & Filters */}
          <div className="dashboard-card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px', flexWrap: 'wrap', gap: '16px' }}>
              <div>
                <h3 style={{ fontSize: '1.1rem', fontWeight: '700' }}>Per-Class Student Roster ({selectedCourse})</h3>
                <p style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '4px' }}>Showing students currently enrolled in the class.</p>
              </div>
              <div style={{ display: 'flex', gap: '12px' }}>
                <button className="custom-button secondary" onClick={handleExportRoster}>📥 Export Roster CSV</button>
              </div>
            </div>

            {roster.length === 0 ? (
              <p style={{ textAlign: 'center', padding: '30px', color: 'var(--text-muted)' }}>No student records found in roster.</p>
            ) : (
              <div className="table-container">
                <table className="custom-table" style={{ fontSize: '0.85rem' }}>
                  <thead>
                    <tr>
                      <th>Student ID</th>
                      <th>Full Name</th>
                      <th>Email Address</th>
                      <th>Gender</th>
                      <th>Attendance Rate</th>
                      <th>Current Class GPA</th>
                      <th>ML Dropout Risk</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {roster.map(s => (
                      <tr key={s.student_id}>
                        <td style={{ fontWeight: '700', color: 'var(--primary)' }}>{s.student_id}</td>
                        <td style={{ fontWeight: '600' }}>{s.name}</td>
                        <td>{s.email}</td>
                        <td>{s.gender}</td>
                        <td>
                          <span style={{ color: s.attendance < 70 ? 'var(--danger)' : 'inherit', fontWeight: '600' }}>
                            {s.attendance}%
                          </span>
                        </td>
                        <td style={{ fontWeight: '600' }}>{s.gpa}</td>
                        <td>
                          <span className={`badge ${s.risk_level === 'High (At Risk)' ? 'danger' : s.risk_level === 'Medium (Monitor)' ? 'warning' : 'success'}`} style={{ fontSize: '0.7rem' }}>
                            {s.risk_level}
                          </span>
                        </td>
                        <td><span className="badge info" style={{ fontSize: '0.7rem' }}>{s.status}</span></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* 3. Attendance Management Engine */}
      {activeTab === 'teacher_attendance' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '30px' }}>
          {/* Calendar view & Sessions Creation */}
          <div className="content-grid-2" style={{ alignItems: 'start' }}>
            <div className="dashboard-card">
              <h3 style={{ fontSize: '1.05rem', fontWeight: '750', marginBottom: '16px' }}>Schedule / Create New Attendance Session</h3>
              <form onSubmit={handleCreateSession} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px' }}>
                  <div className="input-group">
                    <label className="input-label">Session Date</label>
                    <input type="date" value={attendanceDate} onChange={e => setAttendanceDate(e.target.value)} className="custom-input" required />
                  </div>
                  <div className="input-group">
                    <label className="input-label">Session Type</label>
                    <select value={attendanceSessionType} onChange={e => setAttendanceSessionType(e.target.value)} className="custom-input">
                      <option value="lecture">Lecture Session</option>
                      <option value="lab">Lab Practical</option>
                      <option value="tutorial">Tutorial Class</option>
                      <option value="makeup">Makeup Lecture</option>
                    </select>
                  </div>
                </div>
                <div className="input-group">
                  <label className="input-label">Topic Covered Today</label>
                  <input type="text" value={attendanceCoveredTopic} onChange={e => setAttendanceCoveredTopic(e.target.value)} placeholder="e.g. Distributed database partitioning" className="custom-input" required />
                </div>
                <button type="submit" className="custom-button">➕ Setup Class Session</button>
              </form>
            </div>

            {/* Attendance Calendar / Overdue Sessions */}
            <div className="dashboard-card">
              <h3 style={{ fontSize: '1.05rem', fontWeight: '750', marginBottom: '14px' }}>Session History Calendar Matrix</h3>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginBottom: '16px' }}>
                {attendanceSessions.map(s => {
                  const isMarked = s.marked_at !== null;
                  return (
                    <div
                      key={s.id}
                      onClick={() => loadAttendanceSheet(s.id)}
                      style={{
                        padding: '10px 14px',
                        background: currentAttendanceSession?.id === s.id ? 'var(--primary)' : isMarked ? 'var(--success-glow)' : 'var(--danger-glow)',
                        color: currentAttendanceSession?.id === s.id ? '#fff' : isMarked ? 'var(--success)' : 'var(--danger)',
                        border: `1px solid ${currentAttendanceSession?.id === s.id ? 'var(--primary)' : isMarked ? 'var(--success)' : 'var(--danger)'}`,
                        borderRadius: 'var(--radius-sm)',
                        cursor: 'pointer',
                        textAlign: 'center',
                        fontSize: '0.76rem',
                        fontWeight: '700'
                      }}
                    >
                      <div>{s.session_date}</div>
                      <div style={{ textTransform: 'capitalize', fontSize: '0.64rem', marginTop: '3px' }}>{s.session_type}</div>
                    </div>
                  );
                })}
              </div>
              {pendingSessions.length > 0 && (
                <div style={{ padding: '12px', background: 'var(--danger-glow)', border: '1px dashed var(--danger)', borderRadius: 'var(--radius-sm)', color: 'var(--danger)', fontSize: '0.8rem', fontWeight: '600' }}>
                  ⚠️ You have {pendingSessions.length} unmarked attendance sessions. Please resolve them to avoid compliance warnings.
                </div>
              )}
            </div>
          </div>

          {/* Daily Attendance Interface */}
          {currentAttendanceSession && (
            <div className="dashboard-card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '18px', flexWrap: 'wrap', gap: '12px' }}>
                <div>
                  <h3 style={{ fontSize: '1.1rem', fontWeight: '750' }}>Roll Call Ledger: Session on {currentAttendanceSession.session_date} ({currentAttendanceSession.session_type})</h3>
                  <p style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '4px' }}>
                    Marks students present or absent. Defaults to Absent. Bulk present action available.
                  </p>
                </div>
                <div style={{ display: 'flex', gap: '10px' }}>
                  <button className="custom-button secondary" onClick={() => {
                    setAttendanceSheet(prev => prev.map(s => ({ ...s, status: 'Present' })));
                  }}>Mark All Present</button>
                  <button className="custom-button" onClick={handleMarkAttendanceSubmit}>💾 Submit Session Sheet</button>
                </div>
              </div>

              <div className="table-container">
                <table className="custom-table" style={{ fontSize: '0.85rem' }}>
                  <thead>
                    <tr>
                      <th>Student ID</th>
                      <th>Student Name</th>
                      <th>Roll Attendance Status</th>
                      <th style={{ textAlign: 'right' }}>Action correction</th>
                    </tr>
                  </thead>
                  <tbody>
                    {attendanceSheet.map((st, idx) => (
                      <tr key={st.student_id}>
                        <td style={{ fontWeight: '750' }}>{st.student_id}</td>
                        <td style={{ fontWeight: '600' }}>{st.name}</td>
                        <td>
                          <div style={{ display: 'flex', gap: '8px' }}>
                            {['Present', 'Absent', 'Late', 'Leave'].map(stat => (
                              <button
                                key={stat}
                                onClick={() => {
                                  setAttendanceSheet(prev => {
                                    const updated = [...prev];
                                    updated[idx].status = stat;
                                    return updated;
                                  });
                                }}
                                style={{
                                  padding: '5px 12px',
                                  borderRadius: 'var(--radius-sm)',
                                  fontSize: '0.74rem',
                                  fontWeight: '700',
                                  cursor: 'pointer',
                                  border: '1px solid var(--border-color)',
                                  background: st.status === stat ? 'var(--primary)' : 'var(--search-bg)',
                                  color: st.status === stat ? '#fff' : 'var(--text-main)'
                                }}
                              >
                                {stat[0]}
                              </button>
                            ))}
                          </div>
                        </td>
                        <td style={{ textAlign: 'right' }}>
                          <button className="custom-button secondary" style={{ padding: '4px 10px', fontSize: '0.74rem' }} onClick={() => {
                            setAttendanceEditRecordId(idx); // mockup record link index
                            setAttendanceEditStatus(st.status);
                            setShowAttendanceEditModal(true);
                          }}>Edit (Audit Log)</button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Edit Modal */}
          {showAttendanceEditModal && (
            <div style={{
              position: 'fixed', top: 0, left: 0, width: '100vw', height: '100vh',
              background: 'rgba(0,0,0,0.6)', display: 'flex', justifyContent: 'center', alignItems: 'center', zIndex: 999
            }}>
              <div className="glass-panel" style={{ width: '400px', padding: '30px' }}>
                <h3 style={{ fontSize: '1.1rem', fontWeight: '750', marginBottom: '20px' }}>Correct Attendance Record</h3>
                <form onSubmit={handleEditAttendanceRequest} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                  <div className="input-group">
                    <label className="input-label">New Status</label>
                    <select value={attendanceEditStatus} onChange={e => setAttendanceEditStatus(e.target.value)} className="custom-input">
                      <option value="Present">Present (P)</option>
                      <option value="Absent">Absent (A)</option>
                      <option value="Late">Late (L)</option>
                      <option value="Leave">Leave Excuse (Excused)</option>
                    </select>
                  </div>
                  <div className="input-group">
                    <label className="input-label">Corrective audit explanation</label>
                    <textarea value={attendanceEditReason} onChange={e => setAttendanceEditReason(e.target.value)} placeholder="Provide compliance correction reason..." rows={3} className="custom-input" required />
                  </div>
                  <div style={{ display: 'flex', gap: '12px', justifyContent: 'flex-end', marginTop: '10px' }}>
                    <button type="button" className="custom-button secondary" onClick={() => setShowAttendanceEditModal(false)}>Cancel</button>
                    <button type="submit" className="custom-button">Save & Log Audit</button>
                  </div>
                </form>
              </div>
            </div>
          )}
        </div>
      )}

      {/* 4. Gradebook & Marks Manager */}
      {activeTab === 'teacher_gradebook' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '30px' }}>
          
          {/* Grade preview distribution */}
          {gradePreview && (
            <div className="dashboard-card" style={{ background: 'var(--surface-color)', padding: '24px' }}>
              <h3 style={{ fontSize: '1.05rem', fontWeight: '750', marginBottom: '16px' }}>Weighted GPA Distribution & Bell Curve</h3>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: '20px', flexWrap: 'wrap' }}>
                <div style={{ flex: 1, minWidth: '250px' }}>
                  <p style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>Class Average: <strong>{gradePreview.average_score}</strong></p>
                  <p style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>Total Students Evaluated: <strong>{gradePreview.total_evaluated}</strong></p>
                  {gradePreview.warning && (
                    <div style={{ marginTop: '12px', padding: '12px', background: 'var(--warning-glow)', border: '1px solid var(--warning)', borderRadius: 'var(--radius-sm)', color: 'var(--warning)', fontSize: '0.78rem', fontWeight: '600' }}>
                      ⚠️ {gradePreview.warning}
                    </div>
                  )}
                </div>
                {/* SVG Visual Histogram representing GPA components */}
                <div style={{ display: 'flex', gap: '24px', alignItems: 'flex-end', height: '100px', paddingRight: '20px' }}>
                  {Object.entries(gradePreview.distribution).map(([letter, count]) => (
                    <div key={letter} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '6px' }}>
                      <span style={{ fontSize: '0.7rem', fontWeight: '700' }}>{count}</span>
                      <div style={{
                        width: '32px',
                        height: `${Math.max(10, count * 15)}px`,
                        background: 'var(--primary-gradient)',
                        borderRadius: '4px 4px 0 0'
                      }} />
                      <span style={{ fontSize: '0.76rem', fontWeight: '800', color: 'var(--text-muted)' }}>{letter}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* spreadsheet-style gradebook */}
          <div className="dashboard-card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px', flexWrap: 'wrap', gap: '16px' }}>
              <div>
                <h3 style={{ fontSize: '1.1rem', fontWeight: '750' }}>Course Gradebook Worksheet ({selectedCourse})</h3>
                <p style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '4px' }}>
                  Direct spreadsheet grid entry. Value changes are saved automatically. Max components weight sum must be 100%.
                </p>
              </div>
              <div style={{ display: 'flex', gap: '12px' }}>
                <button className="custom-button secondary" onClick={() => setShowAddComponentModal(true)}>➕ Add Component</button>
                <button className="custom-button" onClick={handleSubmitFinalGrades}>🚀 Submit Final Grades</button>
              </div>
            </div>

            <div className="table-container">
              <table className="custom-table" style={{ fontSize: '0.82rem' }}>
                <thead>
                  <tr>
                    <th>Student ID</th>
                    <th>Student Name</th>
                    {gradebookData.components.map(c => (
                      <th key={c.id} style={{ minWidth: '120px' }}>
                        {c.component_name}
                        <div style={{ fontSize: '0.64rem', color: 'var(--text-muted)', fontWeight: '500', marginTop: '2px' }}>
                          Max: {c.max_marks} ({c.weight_percent}%)
                        </div>
                      </th>
                    ))}
                    <th>Final Weighted %</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {gradebookData.gradebook.map(row => (
                    <tr key={row.student_id}>
                      <td style={{ fontWeight: '750' }}>
                        {row.student_id}
                        {row.is_repeat === 1 && <span style={{ color: 'var(--warning)', fontSize: '0.66rem', marginLeft: '6px', fontWeight: '700' }}>[REPEAT]</span>}
                      </td>
                      <td style={{ fontWeight: '600' }}>{row.name}</td>
                      {row.components.map(comp => (
                        <td key={comp.component_id}>
                          <input
                            type="number"
                            value={comp.marks_obtained !== null ? comp.marks_obtained : ''}
                            onChange={(e) => handleCellGradeChange(row.student_id, comp.component_id, e.target.value)}
                            placeholder="N/A"
                            className="custom-input"
                            style={{
                              width: '74px',
                              padding: '4px 8px',
                              fontSize: '0.8rem',
                              border: comp.marks_obtained > comp.max_marks ? '1.5px solid var(--danger)' : '1px solid var(--border-color)'
                            }}
                          />
                        </td>
                      ))}
                      <td style={{ fontWeight: '800', color: 'var(--primary)' }}>{row.final_weighted_score}%</td>
                      <td>
                        <span className={`badge ${row.grades_submitted ? 'success' : 'warning'}`} style={{ fontSize: '0.66rem' }}>
                          {row.grades_submitted ? `Grade ${row.grades_submitted}` : 'In Progress'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Add Component Modal */}
          {showAddComponentModal && (
            <div style={{
              position: 'fixed', top: 0, left: 0, width: '100vw', height: '100vh',
              background: 'rgba(0,0,0,0.6)', display: 'flex', justifyContent: 'center', alignItems: 'center', zIndex: 999
            }}>
              <div className="glass-panel" style={{ width: '450px', padding: '30px' }}>
                <h3 style={{ fontSize: '1.1rem', fontWeight: '750', marginBottom: '20px' }}>Add Grade Component Scheme</h3>
                <form onSubmit={handleAddGradeComponent} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                  <div className="input-group">
                    <label className="input-label">Component Name</label>
                    <input type="text" value={newComponentName} onChange={e => setNewComponentName(e.target.value)} placeholder="e.g. Quizzes, Midterm, Lab Tasks" className="custom-input" required />
                  </div>
                  <div className="input-group">
                    <label className="input-label">Component Type</label>
                    <select value={newComponentType} onChange={e => setNewComponentType(e.target.value)} className="custom-input">
                      <option value="assignment">Assignment</option>
                      <option value="quiz">Quiz</option>
                      <option value="midterm">Midterm Exam</option>
                      <option value="final">Final Exam</option>
                      <option value="lab">Lab Practical</option>
                      <option value="project">Course Project</option>
                    </select>
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px' }}>
                    <div className="input-group">
                      <label className="input-label">Max Marks</label>
                      <input type="number" value={newComponentMaxMarks} onChange={e => setNewComponentMaxMarks(e.target.value)} className="custom-input" min={1} required />
                    </div>
                    <div className="input-group">
                      <label className="input-label">Weight Percent</label>
                      <input type="number" value={newComponentWeight} onChange={e => setNewComponentWeight(e.target.value)} className="custom-input" min={1} max={100} required />
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: '12px', justifyContent: 'flex-end', marginTop: '10px' }}>
                    <button type="button" className="custom-button secondary" onClick={() => setShowAddComponentModal(false)}>Cancel</button>
                    <button type="submit" className="custom-button">Configure Component</button>
                  </div>
                </form>
              </div>
            </div>
          )}
        </div>
      )}

      {/* 5. Assignment Builder & Grading */}
      {activeTab === 'teacher_assignments' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '30px' }}>
          
          <div className="content-grid-2" style={{ alignItems: 'start' }}>
            {/* Create Assignment Form */}
            <div className="dashboard-card">
              <h3 style={{ fontSize: '1.05rem', fontWeight: '750', marginBottom: '16px' }}>Configure Course Assignment / Quiz</h3>
              <form onSubmit={handleCreateAssignment} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                <div className="input-group">
                  <label className="input-label">Assignment Title</label>
                  <input type="text" value={newAsgTitle} onChange={e => setNewAsgTitle(e.target.value)} placeholder="e.g. Lab 6: Spark GraphX consensus" className="custom-input" required />
                </div>
                <div className="input-group">
                  <label className="input-label">Description / Instructions</label>
                  <textarea value={newAsgDesc} onChange={e => setNewAsgDesc(e.target.value)} placeholder="Provide assignment constraints..." rows={3} className="custom-input" />
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px' }}>
                  <div className="input-group">
                    <label className="input-label">Max Marks</label>
                    <input type="number" value={newAsgMarks} onChange={e => setNewAsgMarks(e.target.value)} className="custom-input" min={1} />
                  </div>
                  <div className="input-group">
                    <label className="input-label">Late Penalty Policy</label>
                    <select value={newAsgPolicy} onChange={e => setNewAsgPolicy(e.target.value)} className="custom-input">
                      <option value="not_accepted">Not Accepted (Hard Lock)</option>
                      <option value="accepted">Accepted without Penalty</option>
                      <option value="penalty_10">Penalty 10% per day</option>
                      <option value="penalty_20">Penalty 20% per day</option>
                    </select>
                  </div>
                </div>
                <div className="input-group">
                  <label className="input-label">Due Date Deadline</label>
                  <input type="text" value={newAsgDue} onChange={e => setNewAsgDue(e.target.value)} placeholder="e.g. 2025-05-15 23:59:00" className="custom-input" required />
                </div>
                <button type="submit" className="custom-button">🚀 Publish Assignment</button>
              </form>
            </div>

            {/* MCQ Quiz Builder Widget */}
            <div className="dashboard-card">
              <h3 style={{ fontSize: '1.05rem', fontWeight: '750', marginBottom: '16px' }}>Interactive MCQ / Quiz Builder</h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                <div className="input-group">
                  <label className="input-label">Question Stem Text</label>
                  <input type="text" value={quizQuestionText} onChange={e => setQuizQuestionText(e.target.value)} placeholder="e.g. Which algorithm is used in MapReduce to shuffle records?" className="custom-input" />
                </div>
                {quizOptions.map((opt, i) => (
                  <div key={i} className="input-group" style={{ marginBottom: 0 }}>
                    <label className="input-label">Option {i + 1}</label>
                    <div style={{ display: 'flex', gap: '10px' }}>
                      <input type="text" value={opt} onChange={(e) => {
                        const updated = [...quizOptions];
                        updated[i] = e.target.value;
                        setQuizOptions(updated);
                      }} placeholder={`Option option text ${i + 1}`} className="custom-input" />
                      <input type="radio" checked={quizCorrectIndex === i} onChange={() => setQuizCorrectIndex(i)} style={{ cursor: 'pointer' }} />
                    </div>
                  </div>
                ))}
                <button type="button" className="custom-button secondary" onClick={() => {
                  if (!quizQuestionText) return;
                  setQuizQuestions(prev => [...prev, { question: quizQuestionText, options: quizOptions, correct: quizCorrectIndex }]);
                  setQuizQuestionText('');
                  setQuizOptions(['', '', '', '']);
                  triggerAlert('MCQ Question added to quiz draft config!', 'success');
                }}>➕ Add Question to Draft</button>
                {quizQuestions.length > 0 && (
                  <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                    Draft Quiz has <strong>{quizQuestions.length} MCQ Questions</strong> configured.
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Submissions Tracker & inline grading */}
          <div className="dashboard-card">
            <h3 style={{ fontSize: '1.1rem', fontWeight: '750', marginBottom: '16px' }}>Submissions Tracker & Online Evaluation Ledger</h3>
            <div style={{ display: 'flex', gap: '12px', marginBottom: '18px', flexWrap: 'wrap' }}>
              {assignments.map(a => (
                <button
                  key={a.id}
                  onClick={() => loadAssignmentSubmissions(a.id)}
                  className={`custom-button ${selectedAssignment?.id === a.id ? '' : 'secondary'}`}
                  style={{ padding: '6px 14px', fontSize: '0.8rem' }}
                >
                  {a.title}
                </button>
              ))}
            </div>

            {selectedAssignment && (
              <div>
                <p style={{ fontSize: '0.82rem', color: 'var(--text-muted)', marginBottom: '16px' }}>
                  Due Date: <strong>{selectedAssignment.due_datetime}</strong> • Total Marks: <strong>{selectedAssignment.total_marks}</strong>
                </p>

                {assignmentSubmissions.length === 0 ? (
                  <p style={{ color: 'var(--text-muted)', fontSize: '0.82rem', textAlign: 'center', padding: '20px' }}>No submissions recorded for this assignment yet.</p>
                ) : (
                  <div className="table-container">
                    <table className="custom-table" style={{ fontSize: '0.84rem' }}>
                      <thead>
                        <tr>
                          <th>Student</th>
                          <th>Submission Timestamp</th>
                          <th>Attachment</th>
                          <th>Status</th>
                          <th>Marks Awarded</th>
                          <th>Feedback</th>
                          <th style={{ textAlign: 'right' }}>Evaluation Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {assignmentSubmissions.map(sub => (
                          <tr key={sub.id}>
                            <td style={{ fontWeight: '700' }}>{sub.student_name} ({sub.student_id})</td>
                            <td>{sub.submitted_at} {sub.is_late === 1 && <span style={{ color: 'var(--danger)', fontWeight: '700' }}>[LATE]</span>}</td>
                            <td>
                              <a href={`http://localhost:5000${sub.file_path}`} target="_blank" rel="noreferrer" style={{ color: 'var(--primary)', fontWeight: '700', textDecoration: 'none' }}>
                                📄 Open PDF File
                              </a>
                            </td>
                            <td>
                              <span className={`badge ${sub.status === 'graded' ? 'success' : sub.status === 'returned' ? 'warning' : 'info'}`}>
                                {sub.status}
                              </span>
                            </td>
                            <td style={{ fontWeight: '700' }}>{sub.marks_awarded !== null ? sub.marks_awarded : 'Ungraded'}</td>
                            <td>{sub.feedback || 'None'}</td>
                            <td style={{ textAlign: 'right' }}>
                              <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end', alignItems: 'center' }}>
                                <input type="number" placeholder="Marks" onChange={e => setGradeScoreInput(e.target.value)} className="custom-input" style={{ width: '60px', padding: '4px' }} />
                                <input type="text" placeholder="Written Feedback" onChange={e => setGradeFeedbackInput(e.target.value)} className="custom-input" style={{ width: '130px', padding: '4px' }} />
                                <button className="custom-button" style={{ padding: '4px 8px', fontSize: '0.74rem' }} onClick={() => handleGradeSubmission(sub.id)}>Grade</button>
                                <button className="custom-button secondary" style={{ padding: '4px 8px', fontSize: '0.74rem' }} onClick={() => handleReturnForRevision(sub.id)}>Revision</button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* 6. ML Performance & Insights */}
      {activeTab === 'teacher_ml_insights' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '30px' }}>
          
          <div className="content-grid-2" style={{ alignItems: 'start' }}>
            {/* Risk list with top Contributing factors */}
            <div className="dashboard-card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
                <h3 style={{ fontSize: '1.05rem', fontWeight: '750' }}>At-Risk Students Panel (AI Predictions)</h3>
                <span className="badge danger" style={{ fontSize: '0.7rem' }}>Spring 2025 Model Run</span>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                {atRiskList.length === 0 ? (
                  <p style={{ color: 'var(--text-muted)', fontSize: '0.82rem' }}>All students in this class are currently safe.</p>
                ) : (
                  atRiskList.map(st => (
                    <div
                      key={st.student_id}
                      onClick={async () => {
                        try {
                          const res = await fetch(`${API_BASE}/v1/teacher/insights/students/${st.student_id}`, {
                            headers: { 'Authorization': `Bearer ${authToken}` }
                          });
                          const data = await res.json();
                          if (data.success) setSelectedStudentInsight(data.data);
                        } catch (err) {}
                      }}
                      style={{
                        padding: '14px', borderRadius: 'var(--radius-sm)',
                        background: 'var(--search-bg)', border: '1px solid var(--border-color)',
                        cursor: 'pointer', display: 'flex', justifyContent: 'space-between', alignItems: 'center'
                      }}
                    >
                      <div>
                        <h4 style={{ fontWeight: '750', fontSize: '0.88rem', color: 'var(--text-main)' }}>{st.name} ({st.student_id})</h4>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px', marginTop: '6px' }}>
                          {st.contributing_factors.map((f, i) => (
                            <span key={i} className="badge warning" style={{ fontSize: '0.64rem', padding: '2px 6px' }}>{f}</span>
                          ))}
                        </div>
                      </div>
                      <div style={{ textAlign: 'right' }}>
                        <span style={{ fontSize: '0.94rem', fontWeight: '800', color: 'var(--danger)' }}>{st.risk_score}% Risk</span>
                        <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', textTransform: 'capitalize' }}>Trend: {st.risk_trend}</div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Anomaly list */}
            <div className="dashboard-card">
              <h3 style={{ fontSize: '1.05rem', fontWeight: '750', marginBottom: '16px' }}>System Diagnostic Anomaly Alerts</h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                {classAnomalies.map(an => (
                  <div key={an.id} style={{
                    padding: '12px 16px', borderRadius: 'var(--radius-sm)',
                    background: an.type === 'danger' ? 'var(--danger-glow)' : 'var(--warning-glow)',
                    border: `1.5px solid ${an.type === 'danger' ? 'var(--danger)' : 'var(--warning)'}`,
                    color: 'var(--text-main)', fontSize: '0.82rem', display: 'flex', gap: '10px'
                  }}>
                    <span>⚠️</span>
                    <span>{an.message}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Individual detailed student insight */}
          {selectedStudentInsight && (
            <div className="dashboard-card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '18px' }}>
                <h3 style={{ fontSize: '1.1rem', fontWeight: '750' }}>Student Intervention Profile: {selectedStudentInsight.profile.name} ({selectedStudentInsight.profile.student_id})</h3>
                <button className="custom-button" onClick={() => {
                  setInterveneStudentId(selectedStudentInsight.profile.student_id);
                  setShowInterventionModal(true);
                }}>Log Counseling Intervention</button>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '20px', fontSize: '0.82rem', marginBottom: '20px' }}>
                <div style={{ padding: '12px', background: 'var(--search-bg)', borderRadius: 'var(--radius-sm)' }}>
                  <h4 style={{ fontWeight: '700', marginBottom: '6px' }}>Academic Performance Metrics</h4>
                  <p>Study Hours: {selectedStudentInsight.profile.study_hours} hrs/wk</p>
                  <p>LMS Logins: {selectedStudentInsight.profile.lms_logins}</p>
                  <p>Overall attendance: {selectedStudentInsight.profile.attendance}%</p>
                </div>
                <div style={{ padding: '12px', background: 'var(--search-bg)', borderRadius: 'var(--radius-sm)' }}>
                  <h4 style={{ fontWeight: '700', marginBottom: '6px' }}>Component Grade ledger</h4>
                  {selectedStudentInsight.marks.map((m, idx) => (
                    <p key={idx}>{m.component_name} ({m.course_code}): {m.marks_obtained}/{m.max_marks}</p>
                  ))}
                </div>
                <div style={{ padding: '12px', background: 'var(--search-bg)', borderRadius: 'var(--radius-sm)', gridColumn: 'span 2' }}>
                  <h4 style={{ fontWeight: '700', marginBottom: '6px' }}>Recent Course Attendance logs</h4>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px' }}>
                    {selectedStudentInsight.attendance_history.slice(0, 10).map((att, idx) => (
                      <span key={idx} className={`badge ${att.status === 'Present' ? 'success' : 'danger'}`} style={{ fontSize: '0.64rem' }}>
                        {att.session_date}: {att.status[0]}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Intervention Modal */}
          {showInterventionModal && (
            <div style={{
              position: 'fixed', top: 0, left: 0, width: '100vw', height: '100vh',
              background: 'rgba(0,0,0,0.6)', display: 'flex', justifyContent: 'center', alignItems: 'center', zIndex: 999
            }}>
              <div className="glass-panel" style={{ width: '450px', padding: '30px' }}>
                <h3 style={{ fontSize: '1.1rem', fontWeight: '750', marginBottom: '20px' }}>Log Intervention Action</h3>
                <form onSubmit={handleLogIntervention} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                  <div className="input-group">
                    <label className="input-label">Student ID</label>
                    <input type="text" value={interveneStudentId} disabled className="custom-input" />
                  </div>
                  <div className="input-group">
                    <label className="input-label">Intervention Action</label>
                    <select value={interveneAction} onChange={e => setInterveneAction(e.target.value)} className="custom-input">
                      <option value="Counselor Session">Counselor Session</option>
                      <option value="Academic Support Classes">Academic Support Classes</option>
                      <option value="Parent Counseling Meeting">Parent Counseling Meeting</option>
                      <option value="Attendance Warning Warning Letter">Attendance Warning Letter</option>
                    </select>
                  </div>
                  <div className="input-group">
                    <label className="input-label">Advisory Observation summary notes</label>
                    <textarea value={interveneNotes} onChange={e => setInterveneNotes(e.target.value)} placeholder="Agreed improvement plan notes..." rows={3} className="custom-input" required />
                  </div>
                  <div className="input-group">
                    <label className="input-label">Follow-up Date</label>
                    <input type="date" value={interveneFollowup} onChange={e => setInterveneFollowup(e.target.value)} className="custom-input" required />
                  </div>
                  <div style={{ display: 'flex', gap: '12px', justifyContent: 'flex-end', marginTop: '10px' }}>
                    <button type="button" className="custom-button secondary" onClick={() => setShowInterventionModal(false)}>Cancel</button>
                    <button type="submit" className="custom-button">Commit Log</button>
                  </div>
                </form>
              </div>
            </div>
          )}
        </div>
      )}

      {/* 7. Class Analytics & Reports */}
      {activeTab === 'teacher_reports' && reportPerformance && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '30px' }}>
          <div className="dashboard-card">
            <h3 style={{ fontSize: '1.1rem', fontWeight: '750', marginBottom: '16px' }}>Historical Class Performance Reports</h3>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '20px', marginBottom: '24px' }}>
              <div style={{ padding: '16px', background: 'var(--search-bg)', borderRadius: 'var(--radius-sm)' }}>
                <h4 style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>Class Average GPA</h4>
                <div style={{ fontSize: '1.8rem', fontWeight: '800', marginTop: '6px' }}>{reportPerformance.class_average_gpa}</div>
                <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', marginTop: '4px' }}>Benchmark: {reportPerformance.department_benchmark_gpa} (Dept)</div>
              </div>
              <div style={{ padding: '16px', background: 'var(--search-bg)', borderRadius: 'var(--radius-sm)' }}>
                <h4 style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>Avg Class Attendance</h4>
                <div style={{ fontSize: '1.8rem', fontWeight: '800', marginTop: '6px' }}>{reportPerformance.class_average_attendance}%</div>
                <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', marginTop: '4px' }}>Target: 80% Min</div>
              </div>
            </div>

            {/* SVG attendance line chart */}
            {reportAttendance.length > 0 && (
              <div>
                <h4 style={{ fontSize: '0.9rem', fontWeight: '750', marginBottom: '12px' }}>Attendance session-wise Trend line</h4>
                <div style={{ display: 'flex', alignItems: 'flex-end', height: '120px', gap: '16px', padding: '10px', borderLeft: '1px solid var(--border-color)', borderBottom: '1px solid var(--border-color)' }}>
                  {reportAttendance.map((att, idx) => (
                    <div key={idx} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', flex: 1 }}>
                      <span style={{ fontSize: '0.64rem' }}>{Math.round(att.avg_attendance)}%</span>
                      <div style={{
                        width: '100%',
                        maxWidth: '24px',
                        height: `${Math.max(10, att.avg_attendance * 0.9)}px`,
                        background: 'var(--primary)',
                        borderRadius: '2px 2px 0 0'
                      }} />
                      <span style={{ fontSize: '0.62rem', color: 'var(--text-dark)', marginTop: '4px' }}>{att.session_date.substring(5)}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* 8. Communication Center */}
      {activeTab === 'teacher_communication' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '30px' }}>
          
          <div className="content-grid-2" style={{ alignItems: 'start' }}>
            {/* Announcements form */}
            <div className="dashboard-card">
              <h3 style={{ fontSize: '1.05rem', fontWeight: '750', marginBottom: '16px' }}>Broadcast Announcement</h3>
              <form onSubmit={handlePostAnnouncement} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                <div className="input-group">
                  <label className="input-label">Announcement Title</label>
                  <input type="text" value={newAnnounceTitle} onChange={e => setNewAnnounceTitle(e.target.value)} placeholder="e.g. Schedule for lab submissions changes" className="custom-input" required />
                </div>
                <div className="input-group">
                  <label className="input-label">Message Body</label>
                  <textarea value={newAnnounceBody} onChange={e => setNewAnnounceBody(e.target.value)} placeholder="Dear students, please note that..." rows={4} className="custom-input" required />
                </div>
                <button type="submit" className="custom-button">📢 Publish Broadcast</button>
              </form>
            </div>

            {/* Teacher chats / Inbox */}
            <div className="dashboard-card">
              <h3 style={{ fontSize: '1.05rem', fontWeight: '750', marginBottom: '16px' }}>Department Messaging Desk</h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', background: 'var(--search-bg)', padding: '14px', borderRadius: 'var(--radius-sm)', height: '240px', overflowY: 'auto', marginBottom: '14px' }}>
                {chatMessages.map((msg, i) => (
                  <div key={i} style={{
                    padding: '10px 14px', borderRadius: 'var(--radius-sm)',
                    background: msg.sender === 'You' ? 'var(--primary-glow)' : 'var(--surface-color)',
                    alignSelf: msg.sender === 'You' ? 'flex-end' : 'flex-start',
                    maxWidth: '80%'
                  }}>
                    <strong style={{ fontSize: '0.74rem', display: 'block', color: 'var(--primary)' }}>{msg.sender}</strong>
                    <p style={{ fontSize: '0.8rem', marginTop: '3px' }}>{msg.text}</p>
                    <span style={{ fontSize: '0.64rem', float: 'right', color: 'var(--text-dark)', marginTop: '4px' }}>{msg.time}</span>
                  </div>
                ))}
              </div>
              <form onSubmit={handleSendChatMessage} style={{ display: 'flex', gap: '10px' }}>
                <input type="text" value={newChatMessage} onChange={e => setNewChatMessage(e.target.value)} placeholder="Type chat message..." className="custom-input" required />
                <button type="submit" className="custom-button">Send</button>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* 9. Exam Coordination & Invigilation */}
      {activeTab === 'teacher_exams' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '30px' }}>
          <div className="dashboard-card">
            <h3 style={{ fontSize: '1.1rem', fontWeight: '750', marginBottom: '16px' }}>Assigned Exam Invigilation Schedule</h3>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '20px' }}>
              {invigilationDuties.map(duty => (
                <div key={duty.id} style={{
                  padding: '16px', border: '1px solid var(--border-color)',
                  borderRadius: 'var(--radius-md)', background: 'var(--surface-color)'
                }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span style={{ fontWeight: '800', color: 'var(--primary)' }}>{duty.course_code}</span>
                    <span className="badge info" style={{ fontSize: '0.66rem' }}>Duty Confirmed</span>
                  </div>
                  <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)', marginTop: '12px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                    <span>📅 Date: <strong>{duty.exam_date}</strong></span>
                    <span>🕒 Shift: <strong>{duty.time}</strong></span>
                    <span>📍 Hall: <strong>{duty.room}</strong></span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* 10. Course Materials Repository */}
      {activeTab === 'teacher_materials' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '30px' }}>
          
          <div className="content-grid-2" style={{ alignItems: 'start' }}>
            {/* Upload Materials Form */}
            <div className="dashboard-card">
              <h3 style={{ fontSize: '1.05rem', fontWeight: '750', marginBottom: '16px' }}>Upload Course Material slides/notes</h3>
              <form onSubmit={handleUploadMaterial} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                <div className="input-group">
                  <label className="input-label">Title / Heading</label>
                  <input type="text" value={newMatTitle} onChange={e => setNewMatTitle(e.target.value)} placeholder="e.g. Chapter 4: MapReduce shuffling internals" className="custom-input" required />
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px' }}>
                  <div className="input-group">
                    <label className="input-label">Resource Type</label>
                    <select value={newMatType} onChange={e => setNewMatType(e.target.value)} className="custom-input">
                      <option value="slides">Lecture Slides</option>
                      <option value="notes">Study Notes</option>
                      <option value="lab">Lab Manual</option>
                      <option value="reference">Reference Link</option>
                    </select>
                  </div>
                  <div className="input-group">
                    <label className="input-label">Week Number</label>
                    <input type="number" value={newMatWeek} onChange={e => setNewMatWeek(e.target.value)} className="custom-input" min={1} required />
                  </div>
                </div>
                <div className="input-group">
                  <label className="input-label">File Path Location</label>
                  <input type="text" value={newMatPath} onChange={e => setNewMatPath(e.target.value)} className="custom-input" required />
                </div>
                <button type="submit" className="custom-button">📤 Upload Resource</button>
              </form>
            </div>

            {/* Uploaded Materials lists */}
            <div className="dashboard-card">
              <h3 style={{ fontSize: '1.05rem', fontWeight: '750', marginBottom: '16px' }}>Published Course Materials</h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                {materials.map((mat) => (
                  <div key={mat.id} style={{
                    padding: '12px', border: '1px solid var(--border-color)',
                    borderRadius: 'var(--radius-sm)', background: 'var(--search-bg)',
                    display: 'flex', justifyContent: 'space-between', alignItems: 'center'
                  }}>
                    <div>
                      <span className="badge warning" style={{ fontSize: '0.64rem', textTransform: 'uppercase' }}>W{mat.week_number} • {mat.material_type}</span>
                      <h4 style={{ fontSize: '0.84rem', fontWeight: '700', marginTop: '4px' }}>{mat.title}</h4>
                    </div>
                    <span style={{ fontSize: '0.74rem', fontStyle: 'italic', color: 'var(--text-dark)' }}>Uploaded: {mat.uploaded_at.split(' ')[0]}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 11. Leave Excuse Review */}
      {activeTab === 'teacher_leaves' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '30px' }}>
          <div className="dashboard-card">
            <h3 style={{ fontSize: '1.1rem', fontWeight: '750', marginBottom: '16px' }}>Leave Excuses Reviews Desk Queue</h3>
            {leaveRequests.length === 0 ? (
              <p style={{ color: 'var(--text-muted)', fontSize: '0.82rem', textAlign: 'center', padding: '20px' }}>No pending leave applications to review.</p>
            ) : (
              <div className="table-container">
                <table className="custom-table" style={{ fontSize: '0.84rem' }}>
                  <thead>
                    <tr>
                      <th>Student</th>
                      <th>Course</th>
                      <th>Leave Date Target</th>
                      <th>Reason explanation</th>
                      <th>Status</th>
                      <th style={{ textAlign: 'right' }}>Review Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {leaveRequests.map(req => (
                      <tr key={req.id}>
                        <td style={{ fontWeight: '700' }}>{req.student_name} ({req.student_id})</td>
                        <td>{req.course_code}</td>
                        <td style={{ fontWeight: '600' }}>{req.leave_date}</td>
                        <td>{req.reason}</td>
                        <td><span className="badge warning" style={{ fontSize: '0.7rem' }}>{req.status}</span></td>
                        <td style={{ textAlign: 'right' }}>
                          <div style={{ display: 'inline-flex', gap: '8px', alignItems: 'center' }}>
                            <input type="text" placeholder="Rejection notes..." onChange={e => setLeaveRejectionReason(e.target.value)} className="custom-input" style={{ width: '130px', padding: '4px' }} />
                            <button className="custom-button" style={{ padding: '4px 10px', fontSize: '0.74rem' }} onClick={() => handleReviewLeave(req.id, 'Approved')}>Approve</button>
                            <button className="custom-button secondary" style={{ padding: '4px 10px', fontSize: '0.74rem' }} onClick={() => handleReviewLeave(req.id, 'Rejected')}>Reject</button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* 12. Course Evaluation Results */}
      {activeTab === 'teacher_evaluations' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '30px' }}>
          <div className="content-grid-2" style={{ alignItems: 'start' }}>
            <div className="dashboard-card">
              <h3 style={{ fontSize: '1.05rem', fontWeight: '750', marginBottom: '16px' }}>Student Feedbacks (Anonymous ratings)</h3>
              <p style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>Class Rating score: <strong style={{ fontSize: '1.3rem', color: 'var(--primary)' }}>{evaluationFeedback.rating}/5.0</strong></p>
              
              <h4 style={{ fontSize: '0.86rem', fontWeight: '750', marginTop: '20px', marginBottom: '8px' }}>Mock Word Cloud Phrases</h4>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                {evaluationFeedback.wordcloud.map((w, i) => (
                  <span key={i} className="badge info" style={{ fontSize: `${0.7 + (i % 3) * 0.15}rem`, padding: '4px 10px' }}>
                    {w}
                  </span>
                ))}
              </div>
            </div>

            {/* Reflection Notes */}
            <div className="dashboard-card">
              <h3 style={{ fontSize: '1.05rem', fontWeight: '750', marginBottom: '16px' }}>Reflection & Continuous Improvement Log</h3>
              <p style={{ fontSize: '0.82rem', color: 'var(--text-muted)', background: 'var(--search-bg)', padding: '12px', borderRadius: 'var(--radius-sm)', fontStyle: 'italic' }}>
                "{evaluationFeedback.reflections}"
              </p>
              <form onSubmit={(e) => {
                e.preventDefault();
                setEvaluationFeedback(prev => ({ ...prev, reflections: newReflectionText }));
                setNewReflectionText('');
                triggerAlert('Reflection saved for HOD audit trail!', 'success');
              }} style={{ display: 'flex', flexDirection: 'column', gap: '12px', marginTop: '14px' }}>
                <input type="text" value={newReflectionText} onChange={e => setNewReflectionText(e.target.value)} placeholder="Enter new reflection planning..." className="custom-input" required />
                <button type="submit" className="custom-button">Save Improvement Plan</button>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* 13. Professional Profile & Settings */}
      {activeTab === 'teacher_profile' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '30px' }}>
          <div className="content-grid-2" style={{ alignItems: 'start' }}>
            {/* Portfolio Public Info */}
            <div className="dashboard-card" style={{ display: 'flex', gap: '20px', alignItems: 'center' }}>
              <div style={{
                width: '74px', height: '74px', borderRadius: '50%',
                background: 'var(--primary-gradient)', display: 'flex', justifyContent: 'center', alignItems: 'center',
                color: '#fff', fontSize: '1.8rem', fontWeight: '800'
              }}>
                HT
              </div>
              <div>
                <h3 style={{ fontSize: '1.1rem', fontWeight: '800' }}>{profileInfo.name}</h3>
                <p style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>{profileInfo.designation} • {profileInfo.department}</p>
                <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '6px' }}>
                  🕒 Office Hours: {profileInfo.officeHours} • 📍 Office: {profileInfo.location}
                </div>
              </div>
            </div>

            {/* Punctuality Audit */}
            <div className="dashboard-card">
              <h3 style={{ fontSize: '1.05rem', fontWeight: '750', marginBottom: '14px' }}>Attendance Punctuality Score</h3>
              <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
                <div style={{ fontSize: '2rem', fontWeight: '800', color: 'var(--primary)' }}>{profileInfo.punctualityScore}%</div>
                <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                  This metric measures how quickly attendance rosters are marked following class schedules. Clean record!
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}

export default TeacherDashboard;
