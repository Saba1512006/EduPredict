import React, { useState, useRef, useEffect } from 'react';
import { useAuth } from '../App';

function StudentDashboard({ activeTab }) {
  const { authToken, user, API_BASE, triggerAlert, setActiveTab, theme, toggleTheme } = useAuth();

  const getStudentId = () => {
    if (!user) return 'ST1001';
    if (user.student_id) return user.student_id;
    if (user.email && user.email.toLowerCase() === 'student@edupredict.com') return 'ST1001';
    return user.email.split('@')[0].toUpperCase();
  };

  // --- NEW MODULE STATES (EXAMS, PEER, WELLNESS, GPA GOAL) ---
  const [studentExams, setStudentExams] = useState([]);
  const [loadingStudentExams, setLoadingStudentExams] = useState(false);
  const [targetCGPAGoal, setTargetCGPAGoal] = useState('3.50');
  const [peerStats, setPeerStats] = useState(null);
  const [loadingPeer, setLoadingPeer] = useState(false);
  const [wellnessFeeling, setWellnessFeeling] = useState(3);
  const [wellnessStress, setWellnessStress] = useState(3);
  const [wellnessNeedsSupport, setWellnessNeedsSupport] = useState(false);
  const [submittingWellness, setSubmittingWellness] = useState(false);
  const [wellnessFeedbackMsg, setWellnessFeedbackMsg] = useState('');
  const [feedbackSubTab, setFeedbackSubTab] = useState('evaluation'); // 'evaluation' or 'wellness'
  const [peerOptOut, setPeerOptOut] = useState(false);

  // Core academic state parameters (synced from Hadoop data pipelines)
  const [attendance, setAttendance] = useState(85);
  const [studyHours, setStudyHours] = useState(15);
  const [prevGpa, setPrevGpa] = useState(3.12);
  const [lmsLogins, setLmsLogins] = useState(62);
  const [semester] = useState('Semester 3');

  // Database uploads & state persistence
  const [photoUrl, setPhotoUrl] = useState('');
  const [dbSubmissions, setDbSubmissions] = useState([]);

  // Assignment Submission modal states
  const [activeSubmitAsg, setActiveSubmitAsg] = useState(null);
  const [honestyClaim, setHonestyClaim] = useState(false);
  const [submittingAsgFile, setSubmittingAsgFile] = useState(null);

  // --- MULTI-SEMESTER TRANCRIPT STATES ---
  const [studentTranscript, setStudentTranscript] = useState(null);
  const [loadingTranscript, setLoadingTranscript] = useState(false);
  const [expandedSemester, setExpandedSemester] = useState(null);

  // Simulator Prediction outputs
  const [simResults, setSimResults] = useState({
    risk: 'Low Risk',
    predictedGpa: 3.18,
    loading: false
  });

  // Profiler details
  const [contactNo] = useState('+92 321 4567890');
  const [address] = useState('DHA Phase 5, Lahore, Pakistan');
  const [guardianName] = useState('Muhammad Tariq');
  const [guardianContact] = useState('+92 333 9876543');

  // Leave / Excuse Request modal state
  const [showExcuseModal, setShowExcuseModal] = useState(false);
  const [excuseSubject, setExcuseSubject] = useState('Software Architecture Lab');
  const [excuseReason, setExcuseReason] = useState('');
  const [excuseDate, setExcuseDate] = useState('');
  const [excuseFile, setExcuseFile] = useState(null);

  // GPA Calculator dynamic inputs
  const [calcCourses, setCalcCourses] = useState([
    { name: 'Software Architecture', credits: 3, grade: 'A' },
    { name: 'Distributed Systems', credits: 4, grade: 'B+' },
    { name: 'Data Warehousing', credits: 3, grade: 'A-' },
    { name: 'Technical Writing', credits: 2, grade: 'B' }
  ]);

  // Support Tickets
  const [tickets, setTickets] = useState([
    { id: 'TKT-902', subject: 'LMS quiz submission failure', priority: 'High', status: 'Resolved', date: '2026-06-25' },
    { id: 'TKT-954', subject: 'Excused attendance not reflected', priority: 'Medium', status: 'In Progress', date: '2026-06-28' }
  ]);
  const [newTicketSubject, setNewTicketSubject] = useState('');
  const [newTicketPriority, setNewTicketPriority] = useState('Medium');

  // Password reset settings
  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');

  // Personalization Widget Visibility toggles
  const [showPerformanceMetrics, setShowPerformanceMetrics] = useState(true);
  const [showTodaySchedule, setShowTodaySchedule] = useState(true);
  const [showAnnouncementsBlock, setShowAnnouncementsBlock] = useState(true);
  const [showActivityRoster, setShowActivityRoster] = useState(true);

  // Charts Hover tooltip states
  const [hoveredBar, setHoveredBar] = useState(null);

  // Assignments roster
  const [assignments, setAssignments] = useState([
    { code: 'CS-302', name: 'Lab 4: Hadoop HDFS Block Storage Map', due: '2026-07-02 23:59', status: 'Pending', daysLeft: 2, priority: 'High' },
    { code: 'CS-310', name: 'Quiz 2: Distributed consensus algorithms', due: '2026-07-04 12:00', status: 'Pending', daysLeft: 4, priority: 'Medium' },
    { code: 'SE-308', name: 'Assignment 1: UML Statechart Designs', due: '2026-06-28 23:59', status: 'Submitted', daysLeft: 0, priority: 'Low' }
  ]);

  // SQL Persistence fetch pipelines
  useEffect(() => {
    fetchStudentProfile();
    fetchAssignments();
    // eslint-disable-next-line
  }, []);

  const fetchStudentProfile = async () => {
    try {
      const res = await fetch(`${API_BASE}/students/my-profile`, {
        headers: { 'Authorization': `Bearer ${authToken}` }
      });
      const data = await res.json();
      if (data.status === 'success' && data.profile) {
        const p = data.profile;
        setAttendance(p.attendance ?? 85);
        setStudyHours(p.study_hours ?? 15);
        setPrevGpa(p.gpa ?? 3.12);
        setLmsLogins(p.lms_logins ?? 62);
        if (p.photo_url) {
          setPhotoUrl(`${API_BASE.replace('/api', '')}${p.photo_url}`);
        }
      }
    } catch (e) {
      console.error("Error loading student profile from db:", e);
    }
  };

  const fetchAssignments = async () => {
    try {
      const studentId = getStudentId();
      
      // 1. Fetch active assignments catalog configured by teachers
      const resCatalog = await fetch(`${API_BASE}/assignments/catalog`, {
        headers: { 'Authorization': `Bearer ${authToken}` }
      });
      const dataCatalog = await resCatalog.json();
      const catalogItems = dataCatalog.status === 'success' ? dataCatalog.catalog : [];

      // 2. Fetch existing submissions for this student
      const resSub = await fetch(`${API_BASE}/students/assignments/${studentId}`, {
        headers: { 'Authorization': `Bearer ${authToken}` }
      });
      const dataSub = await resSub.json();
      const submissions = dataSub.status === 'success' ? dataSub.submissions : [];
      setDbSubmissions(submissions);

      // 3. Merge catalog configurations with submission status records
      const merged = catalogItems.map(item => {
        const sub = submissions.find(s => s.course_code === item.course_code && s.assignment_name === item.assignment_name);
        
        let daysLeft = 0;
        try {
          const due = new Date(item.due_date);
          const diff = due - new Date();
          daysLeft = Math.max(0, Math.ceil(diff / (1000 * 60 * 60 * 24)));
        } catch(e) {
          daysLeft = 2;
        }

        return {
          code: item.course_code,
          name: item.assignment_name,
          due: item.due_date,
          requiredFormat: item.required_format,
          priority: item.priority || 'Medium',
          status: sub ? 'Submitted' : 'Pending',
          submittedAt: sub ? sub.submitted_at : null,
          fileName: sub ? sub.file_name : null,
          daysLeft: daysLeft
        };
      });

      setAssignments(merged);
    } catch (e) {
      console.error("Error loading assignments catalog & status:", e);
    }
  };

  const handleConfirmAssignmentSubmit = async (e) => {
    e.preventDefault();
    if (!activeSubmitAsg || !submittingAsgFile) {
      triggerAlert('Please select a file to submit.', 'warning');
      return;
    }
    if (!honestyClaim) {
      triggerAlert('You must declare and verify the academic honesty claim check.', 'warning');
      return;
    }

    // Client-side file extension check
    const requiredFormat = activeSubmitAsg.requiredFormat;
    const fileName = submittingAsgFile.name;
    const ext = fileName.split('.').pop().toLowerCase();
    if (requiredFormat && ext !== requiredFormat.toLowerCase()) {
      triggerAlert(`File format restriction: This assignment requires a .${requiredFormat} file. Your file is .${ext}.`, 'danger');
      return;
    }

    const formData = new FormData();
    formData.append('course_code', activeSubmitAsg.code);
    formData.append('assignment_name', activeSubmitAsg.name);
    formData.append('file', submittingAsgFile);

    try {
      const res = await fetch(`${API_BASE}/students/assignments/submit`, {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${authToken}` },
        body: formData
      });
      const data = await res.json();
      if (data.status === 'success') {
        triggerAlert('Assignment submitted and locked successfully! Deletion or resubmission is disabled.', 'success');
        setActiveSubmitAsg(null);
        setSubmittingAsgFile(null);
        setHonestyClaim(false);
        fetchAssignments();
      } else {
        triggerAlert(data.message, 'danger');
      }
    } catch (err) {
      console.error(err);
      triggerAlert('Failed to submit assignment.', 'danger');
    }
  };

  const fetchStudentTranscript = async () => {
    setLoadingTranscript(true);
    try {
      const studentId = getStudentId();
      const res = await fetch(`${API_BASE}/v1/enrollments/${studentId}`, {
        headers: { 'Authorization': `Bearer ${authToken}` }
      });
      const data = await res.json();
      if (data.success) {
        setStudentTranscript(data.data);
        // Sync GPA to home KPI
        if (data.data.summary && data.data.summary.cgpa) {
          setPrevGpa(data.data.summary.cgpa);
        }
        
        // Find first in-progress semester
        const activeSem = data.data.transcript.find(s => s.courses.some(c => c.status === 'In Progress'));
        if (activeSem) {
          setExpandedSemester(activeSem.semester_id);
        } else if (data.data.transcript.length > 0) {
          setExpandedSemester(data.data.transcript[data.data.transcript.length - 1].semester_id);
        }
      }
    } catch (e) {
      console.error("Error loading transcript:", e);
    } finally {
      setLoadingTranscript(false);
    }
  };

  const fetchStudentExams = async () => {
    setLoadingStudentExams(true);
    try {
      const studentId = getStudentId();
      const res = await fetch(`${API_BASE}/v1/exams/student/${studentId}`, {
        headers: { 'Authorization': `Bearer ${authToken}` }
      });
      const data = await res.json();
      if (data.success) {
        setStudentExams(data.data || []);
      }
    } catch (e) {
      console.error("Error loading student exams:", e);
    } finally {
      setLoadingStudentExams(false);
    }
  };

  const fetchPeerStats = async () => {
    setLoadingPeer(true);
    try {
      const studentId = getStudentId();
      const res = await fetch(`${API_BASE}/v1/analytics/student/${studentId}/peer-comparison`, {
        headers: { 'Authorization': `Bearer ${authToken}` }
      });
      const data = await res.json();
      if (data.success) {
        setPeerStats(data.data);
      }
    } catch (e) {
      console.error("Error loading peer stats:", e);
    } finally {
      setLoadingPeer(false);
    }
  };

  const handleWellnessSubmit = async (e) => {
    e.preventDefault();
    setSubmittingWellness(true);
    setWellnessFeedbackMsg('');
    try {
      const res = await fetch(`${API_BASE}/v1/students/wellness`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${authToken}`
        },
        body: JSON.stringify({
          feeling_score: wellnessFeeling,
          stress_level: wellnessStress,
          needs_support: wellnessNeedsSupport ? 1 : 0
        })
      });
      const data = await res.json();
      if (data.success) {
        setWellnessFeedbackMsg("Thank you! Your wellness indicators have been registered successfully. If you requested counseling support, an advisor will connect with you shortly.");
      } else {
        setWellnessFeedbackMsg(data.error.message || "Failed to submit wellness check-in.");
      }
    } catch (err) {
      console.error(err);
      setWellnessFeedbackMsg("Failed to connect to campus wellness gateway.");
    } finally {
      setSubmittingWellness(false);
    }
  };

  const handlePrintAdmitCard = () => {
    const studentId = getStudentId();
    const printWindow = window.open('', '_blank');
    
    const rowsHtml = studentExams.map(ex => 
      '<tr>' +
        '<td><strong>' + ex.course_code + '</strong></td>' +
        '<td>' + ex.course_name + '</td>' +
        '<td>' + ex.exam_date + '</td>' +
        '<td>' + ex.start_time + ' - ' + ex.end_time + '</td>' +
        '<td><strong>' + ex.room_allocated + '</strong></td>' +
        '<td><span class="badge" style="background:#ccfbf1; color:#0f766e;">' + ex.seat_number + '</span></td>' +
      '</tr>'
    ).join('');

    printWindow.document.write(`
      <html>
        <head>
          <title>Exam Admit Card - EP-${studentId}</title>
          <style>
            body { font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; padding: 40px; color: #1e293b; }
            .badge { display: inline-block; padding: 4px 8px; border-radius: 4px; background: #e2e8f0; font-size: 0.75rem; font-weight: bold; }
            .header { display: flex; justify-content: space-between; border-bottom: 2px solid #0d9488; padding-bottom: 16px; margin-bottom: 24px; }
            .title { font-size: 1.6rem; font-weight: 800; color: #0d9488; }
            .info-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; background: #f8fafc; padding: 20px; border-radius: 8px; border: 1px solid #e2e8f0; margin-bottom: 24px; }
            table { width: 100%; border-collapse: collapse; margin-top: 16px; }
            th { background: #1e293b; color: white; padding: 12px; text-align: left; font-size: 0.85rem; text-transform: uppercase; }
            td { padding: 12px; border-bottom: 1px solid #e2e8f0; font-size: 0.88rem; }
            .footer { margin-top: 60px; text-align: center; border-top: 1px solid #e2e8f0; padding-top: 20px; font-size: 0.8rem; color: #64748b; }
            .sig { margin-top: 40px; display: flex; justify-content: space-between; }
            .sig-line { border-top: 1px dashed #cbd5e1; width: 200px; text-align: center; padding-top: 8px; font-size: 0.8rem; }
          </style>
        </head>
        <body>
          <div class="header">
            <div>
              <div class="title">EduPredict University</div>
              <div style="font-size: 0.8rem; color: #64748b; margin-top: 2px;">Office of the Controller of Examinations</div>
            </div>
            <div style="text-align: right;">
              <span class="badge">Official Admit Card</span>
              <div style="font-size: 0.8rem; color: #64748b; margin-top: 4px;">Date: ${new Date().toLocaleDateString()}</div>
            </div>
          </div>

          <div class="info-grid">
            <div><strong>Student Name:</strong> ${user.name}</div>
            <div><strong>Registration Roll No:</strong> ${studentId}</div>
            <div><strong>Academic Department:</strong> ${user.department || 'Computer Science'}</div>
            <div><strong>Active Semester:</strong> ${semester}</div>
          </div>

          <h3>Registered Examination Schedules</h3>
          <table>
            <thead>
              <tr>
                <th>Course Code</th>
                <th>Course Name</th>
                <th>Exam Date</th>
                <th>Time Slot</th>
                <th>Allocated Room</th>
                <th>Assigned Seat</th>
              </tr>
            </thead>
            <tbody>
              ${rowsHtml}
            </tbody>
          </table>

          <div class="sig">
            <div class="sig-line">Student Signature</div>
            <div class="sig-line">Controller of Examinations</div>
          </div>

          <div class="footer">
            EduPredict Examination Management System. All rights reserved.
          </div>
          <script>window.print();</script>
        </body>
      </html>
    `);
    printWindow.document.close();
  };

  useEffect(() => {
    if (activeTab === 'student_courses' || activeTab === 'student_dashboard') {
      fetchStudentTranscript();
    }
    if (activeTab === 'student_schedule') {
      fetchStudentExams();
    }
    if (activeTab === 'student_insights' || activeTab === 'student_dashboard') {
      fetchPeerStats();
    }
  }, [activeTab]);

  // Dynamic advisories generation
  const getAIAdvisories = () => {
    const alerts = [];
    if (attendance < 75) {
      alerts.push({
        id: 1,
        type: 'danger',
        title: '🔴 Critical Attendance Threshold Warning',
        message: `Your attendance is ${attendance}%, which falls below the mandatory 75% bar. You are at risk of course debarment.`
      });
    } else if (attendance < 85) {
      alerts.push({
        id: 2,
        type: 'warning',
        title: '⚠️ Attendance Improvement Advisory',
        message: `Your class attendance is currently ${attendance}%. Tweak your schedule to boost it above 85% to maintain grade consistency.`
      });
    }

    if (studyHours < 12) {
      alerts.push({
        id: 3,
        type: 'danger',
        title: '🔴 Study Dedication Review',
        message: 'Your weekly self-study is under 12 hours. ML trends show high correlation with next-semester GPA drop. Raise to 15+ hours.'
      });
    }

    if (lmsLogins < 35) {
      alerts.push({
        id: 4,
        type: 'warning',
        title: '⚠️ LMS Interaction Drop',
        message: 'LMS portal checkins are low. Review learning materials weekly to avoid falling behind on project milestones.'
      });
    }

    if (simResults.risk === 'High Risk') {
      alerts.push({
        id: 5,
        type: 'danger',
        title: '🔴 AI Flagged Dropout Risk Alert',
        message: 'Random Forest classifiers predict a high dropout risk profile. Please schedule an advisory appointment with your HOD.'
      });
    }

    return alerts.length > 0 ? alerts : [{
      id: 6,
      type: 'success',
      title: '🟢 Academic Indicators Normal',
      message: 'All engagement indices are within safe boundaries. Maintain your current lecture attendance and study habits.'
    }];
  };

  const timerRef = useRef(null);

  // Debounced ML predictive scoring
  const runPrediction = async (att = attendance, hrs = studyHours, gpa = prevGpa, logins = lmsLogins) => {
    setSimResults(prev => ({ ...prev, loading: true }));
    try {
      const res = await fetch(`${API_BASE}/predict/single`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${authToken}`
        },
        body: JSON.stringify({
          student_id: getStudentId(),
          attendance: parseFloat(att),
          study_hours: parseFloat(hrs),
          prev_gpa: parseFloat(gpa),
          lms_logins: parseInt(logins)
        })
      });
      const data = await res.json();
      if (data.status === 'success') {
        setSimResults({
          risk: data.prediction.dropout_risk,
          predictedGpa: data.prediction.predicted_gpa,
          loading: false
        });
      }
    } catch (err) {
      console.error(err);
      setSimResults(prev => ({ ...prev, loading: false }));
    }
  };

  const handleSliderChange = (setter, val) => {
    setter(val);
    if (timerRef.current) clearTimeout(timerRef.current);
    
    let freshAtt = attendance;
    let freshHrs = studyHours;
    let freshGpa = prevGpa;
    let freshLogins = lmsLogins;

    if (setter === setAttendance) freshAtt = val;
    if (setter === setStudyHours) freshHrs = val;
    if (setter === setPrevGpa) freshGpa = val;
    if (setter === setLmsLogins) freshLogins = val;

    timerRef.current = setTimeout(() => {
      runPrediction(freshAtt, freshHrs, freshGpa, freshLogins);
    }, 300);
  };

  // Unofficial transcripts PDF download generator
  const handleDownloadTranscript = () => {
    const printWindow = window.open('', '_blank');
    printWindow.document.write(`
      <html>
        <head>
          <title>Academic Transcript - ${user.name}</title>
          <link rel="preconnect" href="https://fonts.googleapis.com">
          <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
          <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap" rel="stylesheet">
          <style>
            body { font-family: 'Plus Jakarta Sans', sans-serif; padding: 50px; color: #0f172a; line-height: 1.6; }
            .header-bar { display: flex; justify-content: space-between; align-items: center; border-bottom: 3px solid #3b82f6; padding-bottom: 20px; margin-bottom: 30px; }
            .branding { font-size: 1.8rem; font-weight: 800; color: #1e3a8a; letter-spacing: -0.03em; margin: 0; }
            .branding span { color: #3b82f6; }
            .tagline { font-size: 0.7rem; text-transform: uppercase; letter-spacing: 0.12em; color: #64748b; font-weight: 700; margin-top: 2px; }
            .meta-block { display: grid; grid-template-columns: 1fr 1fr; gap: 20px; background-color: #f8fafc; border: 1px solid #e2e8f0; padding: 20px; border-radius: 8px; margin-bottom: 30px; }
            .meta-item { font-size: 0.88rem; color: #475569; }
            .meta-item strong { color: #0f172a; }
            table { width: 100%; border-collapse: collapse; margin-top: 20px; margin-bottom: 40px; }
            th { background-color: #0f172a; color: #ffffff; font-weight: 700; font-size: 0.84rem; text-transform: uppercase; letter-spacing: 0.05em; text-align: left; padding: 12px 16px; border: 1px solid #0f172a; }
            td { padding: 14px 16px; font-size: 0.88rem; border-bottom: 1px solid #e2e8f0; color: #334155; }
            tr:nth-child(even) td { background-color: #f8fafc; }
            .badge { display: inline-block; padding: 4px 10px; border-radius: 12px; font-size: 0.74rem; font-weight: 700; text-transform: uppercase; }
            .badge-cleared { background-color: #dcfce7; color: #15803d; }
            .badge-progress { background-color: #dbeafe; color: #1d4ed8; }
            .footer { border-top: 1px solid #e2e8f0; padding-top: 20px; text-align: center; font-size: 0.74rem; color: #94a3b8; font-weight: 500; margin-top: 60px; }
            .signature-area { display: flex; justify-content: space-between; margin-top: 50px; padding: 0 10px; }
            .sig-line { width: 200px; border-top: 1px dashed #cbd5e1; margin-top: 40px; text-align: center; font-size: 0.78rem; color: #64748b; padding-top: 8px; }
          </style>
        </head>
        <body>
          <div class="header-bar">
            <div>
              <div class="branding">Edu<span>Predict</span></div>
              <div class="tagline">Official Academic Record Ledger</div>
            </div>
            <div style="text-align: right;">
              <div style="font-size: 0.86rem; font-weight: 800; color: #0f172a;">UNOFFICIAL TRANSCRIPT</div>
              <div style="font-size: 0.74rem; color: #94a3b8; margin-top: 4px;">System ID: EP-${getStudentId()}</div>
            </div>
          </div>

          <div class="meta-block">
            <div>
              <div class="meta-item"><strong>Student Name:</strong> ${user.name}</div>
              <div class="meta-item" style="margin-top: 6px;"><strong>Registration Email:</strong> ${user.email}</div>
            </div>
            <div>
              <div class="meta-item"><strong>Academic Department:</strong> ${user.department || 'Computer Science'}</div>
              <div class="meta-item" style="margin-top: 6px;"><strong>Active Semester:</strong> ${semester}</div>
            </div>
          </div>

          <h3 style="font-size: 1.05rem; font-weight: 700; color: #0f172a; margin: 0 0 10px 0; border-bottom: 2px solid #cbd5e1; padding-bottom: 6px;">Semester-Wise Progress Report</h3>
          <table>
            <thead>
              <tr>
                <th>Academic Session</th>
                <th>CGPA / GPA Achieved</th>
                <th>LMS Attendance Rate</th>
                <th>Academic Status</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>Semester 1</td>
                <td><strong>3.05</strong></td>
                <td>88%</td>
                <td><span class="badge badge-cleared">Cleared</span></td>
              </tr>
              <tr>
                <td>Semester 2</td>
                <td><strong>3.20</strong></td>
                <td>84%</td>
                <td><span class="badge badge-cleared">Cleared</span></td>
              </tr>
              <tr>
                <td>Semester 3 (Current)</td>
                <td><strong>${prevGpa}</strong></td>
                <td>${attendance}%</td>
                <td><span class="badge badge-progress">In Progress</span></td>
              </tr>
            </tbody>
          </table>

          <div class="signature-area">
            <div class="sig-line">
              Prepared By (Registrar Office)
            </div>
            <div class="sig-line">
              Academic Advisor Signature
            </div>
          </div>

          <div class="footer">
            EduPredict SQLite Database Synchronization Record. This transcript is generated for advisory and verification purposes.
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
    triggerAlert('Unofficial academic transcript downloaded successfully.', 'success');
  };

  const handleExcuseSubmit = (e) => {
    e.preventDefault();
    if (excuseFile) {
      console.log('Absence evidence attachment uploaded:', excuseFile.name);
    }
    triggerAlert(`Excuse request submitted for ${excuseSubject}. HOD review pending.`, 'success');
    setShowExcuseModal(false);
    setExcuseReason('');
  };

  const handleCreateTicket = (e) => {
    e.preventDefault();
    if (!newTicketSubject.trim()) return;
    const newT = {
      id: `TKT-${Math.floor(100 + Math.random() * 900)}`,
      subject: newTicketSubject,
      priority: newTicketPriority,
      status: 'Open',
      date: new Date().toISOString().split('T')[0]
    };
    setTickets([newT, ...tickets]);
    setNewTicketSubject('');
    triggerAlert('Support ticket logged in administrative channel.', 'success');
  };

  const handlePasswordReset = (e) => {
    e.preventDefault();
    triggerAlert('Security password updated. Session re-verified.', 'success');
    setOldPassword('');
    setNewPassword('');
  };

  const gradePoints = { 'A': 4.0, 'A-': 3.7, 'B+': 3.3, 'B': 3.0, 'B-': 2.7, 'C+': 2.3, 'C': 2.0, 'F': 0.0 };
  const calculatedCGPA = () => {
    let totalCredits = 0;
    let weightedPoints = 0;
    calcCourses.forEach(c => {
      totalCredits += c.credits;
      weightedPoints += c.credits * (gradePoints[c.grade] || 4.0);
    });
    return (weightedPoints / totalCredits).toFixed(2);
  };

  return (
    <div className="fade-in" style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
      
      {/* 1. STUDENT OVERVIEW DASHBOARD */}
      {activeTab === 'student_dashboard' && (
        <>
          {/* Custom Greeting with Snapshot & Sync Status */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '16px', borderBottom: '1px solid var(--border-color)', paddingBottom: '16px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
              {photoUrl ? (
                <img
                  src={photoUrl}
                  alt="Profile"
                  style={{ width: '42px', height: '42px', borderRadius: '50%', objectFit: 'cover', border: '1px solid var(--primary)' }}
                />
              ) : (
                <div style={{
                  width: '42px', height: '42px', borderRadius: '50%', backgroundColor: 'var(--primary-glow)', border: '1px solid var(--primary)',
                  display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '1.2rem', fontWeight: 'bold', color: 'var(--primary)'
                }}>
                  {user.name.charAt(0)}
                </div>
              )}
              <div>
                <h2 style={{ fontSize: '1.25rem', fontWeight: '600', color: 'var(--text-main)', margin: 0 }}>
                  Welcome back, {user.name.split(' ')[0]}
                </h2>
                <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', display: 'flex', gap: '8px', alignItems: 'center', marginTop: '2px' }}>
                  <span>{user.department || 'Computer Science'}</span>
                  <span>•</span>
                  <span>{semester}</span>
                </div>
              </div>
            </div>
            
            <div style={{ textAlign: 'right' }}>
              <span className="badge success" style={{ fontSize: '0.68rem', padding: '4px 8px' }}>
                🟢 Last Sync: 2 hours ago
              </span>
              <p style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: '4px' }}>
                Hadoop Data Pipeline Status
              </p>
            </div>
          </div>

          {/* Conditional Predictive Risk & Advice Banner */}
          {(attendance < 75 || simResults.risk.includes('Risk') || prevGpa < 2.5) && (
            <div style={{
              backgroundColor: 'var(--danger-glow)',
              color: 'var(--danger)',
              padding: '16px 20px',
              borderRadius: 'var(--radius-md)',
              border: '1px solid rgba(239, 68, 68, 0.15)',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: '12px'
            }}>
              <div>
                <h4 style={{ fontSize: '0.86rem', fontWeight: '600', display: 'flex', alignItems: 'center', gap: '6px', margin: 0 }}>
                  <span>⚠️</span> AI Risk Alert: Elevated Dropout Risk Detected
                </h4>
                <p style={{ fontSize: '0.78rem', marginTop: '4px', opacity: 0.9, lineHeight: '1.4' }}>
                  Contributing factors: Current attendance index ({attendance}%) is low and study commit parameters are under recommended boundaries.
                </p>
              </div>
              <button
                onClick={() => setActiveTab('student_insights')}
                className="custom-button"
                style={{ padding: '6px 14px', fontSize: '0.76rem', backgroundColor: 'var(--danger)', color: '#ffffff' }}
              >
                View ML Recommendations
              </button>
            </div>
          )}

          {/* Dynamic Clickable KPI Summary Cards Row */}
          <div className="stats-grid">
            {/* Card 1: Attendance */}
            <div
              onClick={() => setActiveTab('student_attendance')}
              className="dashboard-card"
              style={{
                borderLeft: '4px solid',
                borderLeftColor: attendance >= 80 ? 'var(--success)' : attendance >= 70 ? 'var(--warning)' : 'var(--danger)',
                cursor: 'pointer'
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span className="input-label" style={{ fontSize: '0.72rem' }}>Attendance Rate</span>
                <span style={{ fontSize: '0.78rem', color: attendance >= 80 ? 'var(--success)' : 'var(--danger)' }}>
                  {attendance >= 80 ? '↑ Normal' : '↓ Warning'}
                </span>
              </div>
              <h3 style={{ fontSize: '1.5rem', marginTop: '6px', fontWeight: '600', color: attendance >= 80 ? 'var(--success)' : attendance >= 70 ? 'var(--warning)' : 'var(--danger)' }}>
                {attendance}%
              </h3>
              <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>Click to submit leaves</span>
            </div>

            {/* Card 2: GPA */}
            <div
              onClick={() => setActiveTab('student_grades')}
              className="dashboard-card"
              style={{ borderLeft: '4px solid var(--primary)', cursor: 'pointer' }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span className="input-label" style={{ fontSize: '0.72rem' }}>Cumulative CGPA</span>
                <span style={{ fontSize: '0.78rem', color: 'var(--primary)' }}>Sem: {prevGpa}</span>
              </div>
              <h3 style={{ fontSize: '1.5rem', marginTop: '6px', fontWeight: '600', color: 'var(--text-main)' }}>
                {prevGpa}
              </h3>
              <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>Click to load GPA calculator</span>
            </div>

            {/* Card 3: Risk Level */}
            <div
              onClick={() => setActiveTab('student_insights')}
              className="dashboard-card"
              style={{
                borderLeft: '4px solid',
                borderLeftColor: simResults.risk.includes('Risk') ? 'var(--danger)' : 'var(--success)',
                cursor: 'pointer'
              }}
            >
              <span className="input-label" style={{ fontSize: '0.72rem' }}>Predictive Risk</span>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '6px' }}>
                <span className={`badge ${simResults.risk.includes('Risk') ? 'danger' : 'success'}`} style={{ fontSize: '0.8rem' }}>
                  {simResults.risk}
                </span>
              </div>
              <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)', display: 'block', marginTop: '8px' }}>Click to run ML simulator</span>
            </div>

            {/* Card 4: Assignments */}
            <div
              onClick={() => setActiveTab('student_assignments')}
              className="dashboard-card"
              style={{ borderLeft: '4px solid #a855f7', cursor: 'pointer' }}
            >
              <span className="input-label" style={{ fontSize: '0.72rem' }}>Due Homeworks</span>
              <h3 style={{ fontSize: '1.5rem', marginTop: '6px', fontWeight: '600', color: 'var(--text-main)' }}>
                {assignments.filter(a => a.status === 'Pending').length} Pending
              </h3>
              <span style={{ fontSize: '0.7rem', color: 'var(--danger)', fontWeight: '500' }}>
                ⏰ Next due in 2 days
              </span>
            </div>
          </div>

          {/* Quick Actions Panel Bar */}
          <div className="dashboard-card" style={{ padding: '16px 20px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <span className="input-label" style={{ fontSize: '0.72rem' }}>Instant Shortcut Tasks</span>
            <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
              <button className="custom-button secondary" style={{ padding: '6px 14px', fontSize: '0.76rem' }} onClick={() => setShowExcuseModal(true)}>
                📅 Apply Leave Request
              </button>
              <button className="custom-button secondary" style={{ padding: '6px 14px', fontSize: '0.76rem' }} onClick={() => triggerAlert('Academic advisor counselor notified. Meeting invite sent.', 'success')}>
                💬 Contact Coordinator Advisor
              </button>
              <button className="custom-button secondary" style={{ padding: '6px 14px', fontSize: '0.76rem' }} onClick={handleDownloadTranscript}>
                📄 Export Academic Transcript
              </button>
              <button className="custom-button secondary" style={{ padding: '6px 14px', fontSize: '0.76rem' }} onClick={() => setActiveTab('student_feedback')}>
                🎟️ Open Helpdesk Ticket
              </button>
            </div>
          </div>

          <div className="content-grid-2">
            {/* Left side: charts & personalization toggles */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
              
              {/* Personalization control checklist */}
              <div className="dashboard-card" style={{ padding: '16px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span className="input-label" style={{ fontSize: '0.72rem' }}>Personalize View Layout</span>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <span style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>Theme:</span>
                    <button className="custom-button secondary" style={{ padding: '4px 10px', fontSize: '0.72rem' }} onClick={toggleTheme}>
                      {theme === 'light' ? '🌙 Dark' : '☀️ Light'}
                    </button>
                  </div>
                </div>
                <div style={{ display: 'flex', gap: '14px', flexWrap: 'wrap', marginTop: '10px' }}>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.76rem', cursor: 'pointer' }}>
                    <input type="checkbox" checked={showPerformanceMetrics} onChange={e => setShowPerformanceMetrics(e.target.checked)} style={{ cursor: 'pointer' }} />
                    Performance Charts
                  </label>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.76rem', cursor: 'pointer' }}>
                    <input type="checkbox" checked={showTodaySchedule} onChange={e => setShowTodaySchedule(e.target.checked)} style={{ cursor: 'pointer' }} />
                    Today's Schedule
                  </label>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.76rem', cursor: 'pointer' }}>
                    <input type="checkbox" checked={showAnnouncementsBlock} onChange={e => setShowAnnouncementsBlock(e.target.checked)} style={{ cursor: 'pointer' }} />
                    Announcements
                  </label>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.76rem', cursor: 'pointer' }}>
                    <input type="checkbox" checked={showActivityRoster} onChange={e => setShowActivityRoster(e.target.checked)} style={{ cursor: 'pointer' }} />
                    Activity Log
                  </label>
                </div>
              </div>

              {/* Proactive Advisories card */}
              <div className="dashboard-card" style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                <h4 style={{ fontSize: '0.9rem', fontWeight: '600', color: 'var(--text-main)', margin: 0 }}>
                  💡 Proactive AI Advisories
                </h4>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  {getAIAdvisories().map((adv, idx) => (
                    <div
                      key={idx}
                      style={{
                        padding: '10px 14px',
                        borderRadius: '8px',
                        border: '1px solid var(--border-color)',
                        backgroundColor: 'var(--search-bg)',
                        borderLeft: `3px solid ${adv.type === 'danger' ? 'var(--danger)' : adv.type === 'warning' ? 'var(--warning)' : 'var(--success)'}`
                      }}
                    >
                      <strong style={{ fontSize: '0.8rem', display: 'block', color: adv.type === 'danger' ? 'var(--danger)' : 'var(--text-main)' }}>{adv.title}</strong>
                      <span style={{ fontSize: '0.74rem', color: 'var(--text-muted)', display: 'block', marginTop: '2px', lineHeight: '1.4' }}>{adv.message}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Performance visualization widget graphs */}
              {showPerformanceMetrics && (
                <div className="dashboard-card" style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                  <h4 style={{ fontSize: '0.9rem', fontWeight: '600', color: 'var(--text-main)', margin: 0 }}>
                    Subject-wise Grades & Trajectory Map
                  </h4>
                  
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                    {[
                      { name: 'Software Architecture', val: 91, label: 'A', color: 'var(--success)' },
                      { name: 'Distributed Systems', val: 78, label: 'B+', color: 'var(--primary)' },
                      { name: 'Data Warehousing & Mining', val: 58, label: 'C-', color: 'var(--danger)' }
                    ].map((subject, idx) => (
                      <div
                        key={idx}
                        onMouseEnter={() => setHoveredBar(idx)}
                        onMouseLeave={() => setHoveredBar(null)}
                        style={{ display: 'flex', flexDirection: 'column', gap: '4px', cursor: 'pointer', position: 'relative' }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.76rem' }}>
                          <span style={{ fontWeight: '500' }}>{subject.name}</span>
                          <span style={{ color: subject.color, fontWeight: '600' }}>{subject.val}% ({subject.label})</span>
                        </div>
                        <div style={{ width: '100%', height: '8px', backgroundColor: 'var(--search-bg)', borderRadius: '4px', overflow: 'hidden' }}>
                          <div style={{ width: `${subject.val}%`, height: '100%', backgroundColor: subject.color, transition: 'width 0.4s ease' }}></div>
                        </div>
                        {hoveredBar === idx && (
                          <div style={{
                            position: 'absolute', top: '-30px', right: 0, backgroundColor: 'var(--text-main)', color: 'var(--surface-color)',
                            fontSize: '0.7rem', padding: '4px 8px', borderRadius: '4px', zIndex: 10, fontWeight: '500'
                          }}>
                            ML Forecast Predicts {subject.val >= 70 ? 'Satisfactory Outcome' : 'Underperformance Warning'}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>

                  <div style={{ marginTop: '16px', borderTop: '1px solid var(--border-color)', paddingTop: '16px' }}>
                    <span className="input-label" style={{ fontSize: '0.72rem', display: 'block', marginBottom: '12px' }}>LMS Attendance Trend (Last 8 Weeks)</span>
                    <div style={{ display: 'flex', justifyContent: 'space-between', height: '60px', alignItems: 'flex-end', padding: '0 8px' }}>
                      {[85, 88, 86, 82, 79, 74, 80, 85].map((val, idx) => (
                        <div key={idx} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', flex: 1, gap: '6px', height: '100%', justifyContent: 'flex-end' }}>
                          <div style={{
                            width: '12px',
                            height: `${val}%`,
                            backgroundColor: val >= 80 ? 'var(--primary)' : 'var(--warning)',
                            borderRadius: '2px'
                          }}></div>
                          <span style={{ fontSize: '0.62rem', color: 'var(--text-muted)' }}>W{idx+1}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Right side: timelines, announcements and schedule */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
              
              {/* Today's schedule timeline layout */}
              {showTodaySchedule && (
                <div className="dashboard-card" style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <h4 style={{ fontSize: '0.9rem', fontWeight: '600', color: 'var(--text-main)', margin: 0 }}>
                      🕒 Today's Timetable Schedule
                    </h4>
                    <span style={{ fontSize: '0.74rem', color: 'var(--primary)', fontWeight: '600' }}>
                      Next class: in 20 mins
                    </span>
                  </div>
                  
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                    <div style={{ padding: '10px 14px', borderRadius: '8px', backgroundColor: 'var(--primary-glow)', borderLeft: '3px solid var(--primary)' }}>
                      <span style={{ fontSize: '0.7rem', color: 'var(--primary)', fontWeight: '600', display: 'block' }}>09:00 - 10:30 (Ongoing)</span>
                      <strong style={{ fontSize: '0.84rem', color: 'var(--text-main)', display: 'block', marginTop: '2px' }}>Software Architecture Lecture</strong>
                      <span style={{ fontSize: '0.74rem', color: 'var(--text-muted)', display: 'block', marginTop: '2px' }}>Room 204, Block C • Dr. Adnan Zaidi</span>
                    </div>

                    <div style={{ padding: '10px 14px', borderRadius: '8px', backgroundColor: 'var(--search-bg)', borderLeft: '3px solid var(--border-color)' }}>
                      <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)', fontWeight: '600', display: 'block' }}>11:00 - 13:00 (Upcoming)</span>
                      <strong style={{ fontSize: '0.84rem', color: 'var(--text-main)', display: 'block', marginTop: '2px' }}>Distributed Database Systems</strong>
                      <span style={{ fontSize: '0.74rem', color: 'var(--text-muted)', display: 'block', marginTop: '2px' }}>Lab 3, Block A • Prof. Saima Khan</span>
                    </div>
                  </div>
                </div>
              )}

              {/* Assignments list due checklist card */}
              <div className="dashboard-card" style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                <h4 style={{ fontSize: '0.9rem', fontWeight: '600', color: 'var(--text-main)', margin: 0 }}>
                  📝 Upcoming Deadlines
                </h4>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  {assignments.map((asg, i) => (
                    <div key={i} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px', borderRadius: '6px', border: '1px solid var(--border-color)' }}>
                      <div>
                        <strong style={{ fontSize: '0.8rem', display: 'block' }}>{asg.name}</strong>
                        <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>Due: {asg.due}</span>
                      </div>
                      
                      {asg.status === 'Pending' ? (
                        <button
                          className="custom-button"
                          style={{ padding: '4px 10px', fontSize: '0.72rem' }}
                          onClick={() => {
                            setActiveSubmitAsg(asg);
                            setSubmittingAsgFile(null);
                            setHonestyClaim(false);
                          }}
                        >
                          Submit
                        </button>
                      ) : (
                        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '2px' }}>
                          <span style={{ fontSize: '0.72rem', color: 'var(--success)', fontWeight: '700' }}>✓ Submitted</span>
                          <span style={{ fontSize: '0.62rem', color: 'var(--text-muted)' }}>Security Locked</span>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              {/* Announcements block banner */}
              {showAnnouncementsBlock && (
                <div className="dashboard-card" style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                  <h4 style={{ fontSize: '0.9rem', fontWeight: '600', color: 'var(--text-main)', margin: 0 }}>
                    📢 Campus Announcements
                  </h4>
                  <div style={{ padding: '12px', borderRadius: '8px', border: '1px solid var(--border-color)', backgroundColor: 'var(--search-bg)' }}>
                    <span style={{ fontSize: '0.8rem', fontWeight: '600', color: 'var(--primary)' }}>Mid-terms Timetable Reschedule</span>
                    <p style={{ fontSize: '0.76rem', color: 'var(--text-dark)', marginTop: '4px', lineHeight: '1.4', margin: 0 }}>
                      All mid-term schedules are moved forward by 1 week in accordance with board directives. Verify revised sheets in Calendar tab.
                    </p>
                  </div>
                </div>
              )}

              {/* Recent Activity Timeline logs */}
              {showActivityRoster && (
                <div className="dashboard-card" style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                  <h4 style={{ fontSize: '0.9rem', fontWeight: '600', color: 'var(--text-main)', margin: 0 }}>
                    ⏱️ Recent Activity Logs
                  </h4>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                    <div style={{ display: 'flex', gap: '8px' }}>
                      <span>🔹</span>
                      <div>
                        <strong>Grade posted:</strong> Software Architecture Lab Quiz 3 (Today, 10:24 AM)
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: '8px' }}>
                      <span>🔹</span>
                      <div>
                        <strong>Attendance marked present:</strong> Distributed Database Systems (Today, 9:15 AM)
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: '8px' }}>
                      <span>🔹</span>
                      <div>
                        <strong>New assignment added:</strong> Data Warehousing & Mining (Yesterday)
                      </div>
                    </div>
                  </div>
                </div>
              )}

            </div>
          </div>
        </>
      )}

      {/* 2. ACADEMIC PROFILE */}
      {activeTab === 'student_profile' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
          <div>
            <h2 style={{ fontSize: '1.4rem', fontWeight: '600' }}>My Profile Details</h2>
            <p style={{ fontSize: '0.86rem', color: 'var(--text-muted)', marginTop: '4px' }}>Review details and generate official student records.</p>
          </div>

          <div className="content-grid-2">
            <div className="dashboard-card" style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
              <h4 style={{ fontSize: '0.96rem', fontWeight: '600', borderBottom: '1px solid var(--border-color)', paddingBottom: '8px' }}>Personal Data</h4>
              
              <div style={{ display: 'flex', alignItems: 'center', gap: '16px', marginBottom: '10px' }}>
                {photoUrl ? (
                  <img
                    src={photoUrl}
                    alt="Profile"
                    style={{ width: '64px', height: '64px', borderRadius: '50%', objectFit: 'cover', border: '2px solid var(--primary)' }}
                  />
                ) : (
                  <div style={{
                    width: '64px', height: '64px', borderRadius: '50%', backgroundColor: 'var(--primary-glow)', border: '2px solid var(--primary)',
                    display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '1.6rem', fontWeight: 'bold', color: 'var(--primary)'
                  }}>
                    {user.name.charAt(0)}
                  </div>
                )}
                <div>
                  <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontWeight: '500' }}>Official Profile Picture</span>
                  <p style={{ fontSize: '0.72rem', color: 'var(--text-muted)', margin: '2px 0 0 0' }}>Managed exclusively by Academic Admin</p>
                </div>
              </div>

              <div className="input-group">
                <label className="input-label">Registration ID</label>
                <input type="text" className="custom-input" value={getStudentId()} disabled />
              </div>
              <div className="input-group">
                <label className="input-label">Student Name</label>
                <input type="text" className="custom-input" value={user.name} disabled />
              </div>
              <div className="input-group">
                <label className="input-label">Academic Department</label>
                <input type="text" className="custom-input" value={user.department || 'Computer Science'} disabled />
              </div>
              <div className="input-group">
                <label className="input-label">Active Semester</label>
                <input type="text" className="custom-input" value={semester} disabled />
              </div>
            </div>

            <div className="dashboard-card" style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
              <h4 style={{ fontSize: '0.96rem', fontWeight: '600', borderBottom: '1px solid var(--border-color)', paddingBottom: '8px' }}>Contact & Guardians</h4>
              
              <div className="input-group">
                <label className="input-label">Contact Address</label>
                <input type="text" className="custom-input" value={address} disabled={true} />
              </div>
              <div className="input-group">
                <label className="input-label">Personal Mobile Phone</label>
                <input type="text" className="custom-input" value={contactNo} disabled={true} />
              </div>
              <div className="input-group">
                <label className="input-label">Emergency Guardian Name</label>
                <input type="text" className="custom-input" value={guardianName} disabled={true} />
              </div>
              <div className="input-group">
                <label className="input-label">Guardian Contact Number</label>
                <input type="text" className="custom-input" value={guardianContact} disabled={true} />
              </div>

              <div style={{ display: 'flex', gap: '10px', marginTop: '10px' }}>
                <button type="button" className="custom-button secondary" onClick={handleDownloadTranscript} style={{ width: '100%' }}>
                  🖨️ Download Official Transcript PDF
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 3. COURSES & ENROLLMENT */}
      {activeTab === 'student_courses' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
          <div>
            <h2 style={{ fontSize: '1.4rem', fontWeight: '600' }}>Academic Audit & Semester Ledger</h2>
            <p style={{ fontSize: '0.86rem', color: 'var(--text-muted)', marginTop: '4px' }}>Complete academic syllabus catalog mapping from Semester 1 to present.</p>
          </div>

          {loadingTranscript ? (
            <div style={{ textAlign: 'center', padding: '40px', color: 'var(--text-muted)' }}>Querying Apache Hadoop student registry database...</div>
          ) : studentTranscript ? (
            <>
              {/* Summary KPIs banner */}
              <div className="stats-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))' }}>
                <div className="dashboard-card" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center' }}>
                  <span style={{ fontSize: '1.4rem' }}>📚</span>
                  <h3 style={{ fontSize: '1.4rem', fontWeight: '800', marginTop: '8px', color: 'var(--primary)' }}>{studentTranscript.summary.cgpa}</h3>
                  <p style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '2px' }}>Cumulative CGPA</p>
                </div>
                <div className="dashboard-card" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center' }}>
                  <span style={{ fontSize: '1.4rem' }}>✅</span>
                  <h3 style={{ fontSize: '1.4rem', fontWeight: '800', marginTop: '8px', color: 'var(--success)' }}>{studentTranscript.summary.total_credits_earned}</h3>
                  <p style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '2px' }}>Credits Earned</p>
                </div>
                <div className="dashboard-card" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center' }}>
                  <span style={{ fontSize: '1.4rem' }}>🚨</span>
                  <h3 style={{ fontSize: '1.4rem', fontWeight: '800', marginTop: '8px', color: studentTranscript.summary.backlogs_count > 0 ? 'var(--danger)' : 'var(--text-dark)' }}>
                    {studentTranscript.summary.backlogs_count}
                  </h3>
                  <p style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '2px' }}>Failed Backlog Courses</p>
                </div>
                <div className="dashboard-card" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center' }}>
                  <span style={{ fontSize: '1.4rem' }}>🛡️</span>
                  <h3 style={{ fontSize: '0.94rem', fontWeight: '800', marginTop: '14px', color: studentTranscript.summary.academic_standing.includes('Good') ? 'var(--success)' : 'var(--danger)' }}>
                    {studentTranscript.summary.academic_standing}
                  </h3>
                  <p style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '6px' }}>Academic Standing</p>
                </div>
              </div>

              {/* Degree Audit & Graduation Tracker */}
              <div className="dashboard-card" style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid var(--border-color)', paddingBottom: '10px' }}>
                  <div>
                    <h3 style={{ fontSize: '0.98rem', fontWeight: '800', color: 'var(--text-main)', margin: 0 }}>Degree Completion Progress (B.S. Software Engineering)</h3>
                    <p style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '2px', margin: 0 }}>Required Target: 130 Credit Hours minimum</p>
                  </div>
                  <span className="badge primary" style={{ fontSize: '0.72rem', padding: '6px 12px' }}>
                    Graduation Pace: {Math.round((studentTranscript.summary.total_credits_earned / 130) * 100)}%
                  </span>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 300px', gap: '24px', alignItems: 'center' }}>
                  {/* Left: Progress slider & details */}
                  <div>
                    <div style={{ width: '100%', height: '12px', backgroundColor: 'var(--border-color)', borderRadius: '6px', overflow: 'hidden' }}>
                      <div style={{
                        width: `${Math.min(100, (studentTranscript.summary.total_credits_earned / 130) * 100)}%`,
                        height: '100%',
                        backgroundColor: 'var(--primary)',
                        borderRadius: '6px',
                        transition: 'width 0.4s ease'
                      }}></div>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.76rem', color: 'var(--text-muted)', marginTop: '6px', fontWeight: '500' }}>
                      <span>{studentTranscript.summary.total_credits_earned} Credits Earned</span>
                      <span>{Math.max(0, 130 - studentTranscript.summary.total_credits_earned)} Credits Remaining</span>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginTop: '16px' }}>
                      <div style={{ padding: '10px', borderRadius: '6px', backgroundColor: 'var(--search-bg)', border: '1px solid var(--border-color)' }}>
                        <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>Estimated Graduation</span>
                        <div style={{ fontSize: '0.86rem', fontWeight: '750', color: 'var(--text-main)', marginTop: '2px' }}>Spring Semester 2027</div>
                      </div>
                      <div style={{ padding: '10px', borderRadius: '6px', backgroundColor: 'var(--search-bg)', border: '1px solid var(--border-color)' }}>
                        <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>Required GPA Standing</span>
                        <div style={{ fontSize: '0.86rem', fontWeight: '750', color: 'var(--success)', marginTop: '2px' }}>Good Academic Standing</div>
                      </div>
                    </div>
                  </div>

                  {/* Right: Core Course Checklist */}
                  <div style={{ borderLeft: '1px solid var(--border-color)', paddingLeft: '24px' }}>
                    <span style={{ fontSize: '0.78rem', fontWeight: '800', color: 'var(--text-main)', display: 'block', marginBottom: '10px' }}>Core Requirements Audit</span>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                      {[
                        { code: 'CS-302', label: 'Database Systems (3 Cr.)' },
                        { code: 'CS-310', label: 'Distributed Systems (4 Cr.)' },
                        { code: 'SE-308', label: 'Software Architecture (3 Cr.)' },
                        { code: 'EE-101', label: 'Basic Electrical Eng. (4 Cr.)' }
                      ].map(item => {
                        const status = (() => {
                          if (!studentTranscript || !studentTranscript.transcript) return 'Unregistered';
                          for (let sem of studentTranscript.transcript) {
                            const course = sem.courses.find(c => c.course_code === item.code);
                            if (course) return course.status;
                          }
                          return 'Unregistered';
                        })();
                        let badgeColor = 'var(--text-muted)';
                        let icon = '⭕';
                        if (status === 'Cleared') {
                          badgeColor = 'var(--success)';
                          icon = '✅';
                        } else if (status === 'In Progress') {
                          badgeColor = 'var(--primary)';
                          icon = '⚡';
                        } else if (status === 'Failed') {
                          badgeColor = 'var(--danger)';
                          icon = '❌';
                        }
                        return (
                          <div key={item.code} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.74rem' }}>
                            <span style={{ color: 'var(--text-dark)', fontWeight: '600' }}>{icon} {item.code}: {item.label}</span>
                            <span style={{ color: badgeColor, fontWeight: '700', fontSize: '0.7rem' }}>{status}</span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>

              {/* Semester accordions */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                {studentTranscript.transcript.map(sem => {
                  const isExpanded = expandedSemester === sem.semester_id;
                  
                  // Compute semester status badge
                  const inProgress = sem.courses.some(c => c.status === 'In Progress');
                  const hasFailed = sem.courses.some(c => c.status === 'Failed');
                  
                  let badgeText = "Cleared";
                  let badgeClass = "success";
                  if (inProgress) {
                    badgeText = "In Progress";
                    badgeClass = "warning";
                  } else if (hasFailed) {
                    badgeText = "Failed Backlogs";
                    badgeClass = "danger";
                  }

                  return (
                    <div key={sem.semester_id} style={{ border: '1px solid var(--border-color)', borderRadius: 'var(--radius-md)', backgroundColor: 'var(--surface-color)', overflow: 'hidden', boxShadow: 'var(--shadow-small)' }}>
                      <div 
                        onClick={() => setExpandedSemester(isExpanded ? null : sem.semester_id)}
                        style={{ padding: '16px 20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', cursor: 'pointer', backgroundColor: 'var(--search-bg)', borderBottom: isExpanded ? '1px solid var(--border-color)' : 'none', transition: 'background-color 0.2s' }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                          <span style={{ fontSize: '1.1rem', transform: isExpanded ? 'rotate(90deg)' : 'none', transition: 'transform 0.2s', display: 'inline-block' }}>▶</span>
                          <strong style={{ fontSize: '0.92rem', color: 'var(--text-main)' }}>{sem.label}</strong>
                          <span className={`badge ${badgeClass}`} style={{ fontSize: '0.66rem', padding: '3px 8px' }}>{badgeText}</span>
                        </div>
                        <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontWeight: '600' }}>
                          GPA: <span style={{ color: 'var(--primary)', fontWeight: '800' }}>{sem.gpa}</span> • Credits: {sem.credits_earned} / {sem.credits_attempted}
                        </div>
                      </div>

                      {isExpanded && (
                        <div style={{ padding: '16px 20px', overflowX: 'auto' }}>
                          <table className="custom-table" style={{ fontSize: '0.82rem' }}>
                            <thead>
                              <tr>
                                <th>Code</th>
                                <th>Course Title</th>
                                <th>Credit Weight</th>
                                <th>Academic Grade</th>
                                <th>Marks Obtained</th>
                                <th>Completion Status</th>
                              </tr>
                            </thead>
                            <tbody>
                              {sem.courses.map(c => (
                                <tr key={c.course_code}>
                                  <td style={{ fontWeight: '800', color: 'var(--primary)' }}>{c.course_code}</td>
                                  <td>
                                    {c.course_name}
                                    {c.is_repeat && <span className="badge danger" style={{ fontSize: '0.55rem', padding: '2px 4px', marginLeft: '6px' }}>Repeat {c.repeat_count}</span>}
                                  </td>
                                  <td style={{ fontWeight: '600' }}>{c.credits} Cr Hrs</td>
                                  <td style={{ fontWeight: '750' }}>{c.grade}</td>
                                  <td>{c.marks_obtained !== null ? `${c.marks_obtained}%` : '-'}</td>
                                  <td>
                                    <span className={`badge ${c.status === 'Cleared' ? 'success' : c.status === 'Failed' ? 'danger' : c.status === 'In Progress' ? 'warning' : 'secondary'}`}>
                                      {c.status}
                                    </span>
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </>
          ) : (
            <div style={{ textAlign: 'center', padding: '40px', color: 'var(--text-muted)' }}>No student academic transcripts found.</div>
          )}
        </div>
      )}

      {/* 4. ATTENDANCE TRACKER */}
      {activeTab === 'student_attendance' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
            <div>
              <h2 style={{ fontSize: '1.4rem', fontWeight: '600' }}>Subject-wise Attendance Roster</h2>
              <p style={{ fontSize: '0.86rem', color: 'var(--text-muted)', marginTop: '4px' }}>Hadoop synced timestamps verify present/absent states.</p>
            </div>
            <button className="custom-button" onClick={() => setShowExcuseModal(true)}>
              📁 Submit Leave / Excuse Request
            </button>
          </div>

          <div className="table-container">
            <table className="custom-table">
              <thead>
                <tr>
                  <th>Course Code</th>
                  <th>Subject</th>
                  <th>Lectures Present</th>
                  <th>Lectures Absent</th>
                  <th>Attendance %</th>
                  <th>Status State</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td style={{ fontWeight: '500', color: 'var(--primary)' }}>CS-302</td>
                  <td>Software Architecture</td>
                  <td>22</td>
                  <td>2</td>
                  <td style={{ fontWeight: '500', color: 'var(--primary)' }}>91.6%</td>
                  <td><span className="badge success">Safe</span></td>
                </tr>
                <tr>
                  <td style={{ fontWeight: '500', color: 'var(--primary)' }}>CS-310</td>
                  <td>Distributed Database Systems</td>
                  <td>18</td>
                  <td>6</td>
                  <td style={{ fontWeight: '500', color: 'var(--warning)' }}>75.0%</td>
                  <td><span className="badge warning">Borderline</span></td>
                </tr>
                <tr>
                  <td style={{ fontWeight: '500', color: 'var(--primary)' }}>SE-308</td>
                  <td>Data Warehousing & Mining</td>
                  <td>14</td>
                  <td>10</td>
                  <td style={{ fontWeight: '500', color: 'var(--danger)' }}>58.3%</td>
                  <td><span className="badge danger">De-barred Warning</span></td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 5. GRADES & CGPA CALCULATOR */}
      {activeTab === 'student_grades' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
          <div>
            <h2 style={{ fontSize: '1.4rem', fontWeight: '600' }}>Grades Registry & GPA Simulator</h2>
            <p style={{ fontSize: '0.86rem', color: 'var(--text-muted)', marginTop: '4px' }}>Track semester marks transcripts and simulate projected CGPA boundaries.</p>
          </div>

          <div className="content-grid-2">
            <div className="dashboard-card" style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <h4 style={{ fontSize: '0.96rem', fontWeight: '600' }}>Active Semester Evaluated Marks</h4>
              <div className="table-container">
                <table className="custom-table" style={{ fontSize: '0.84rem' }}>
                  <thead>
                    <tr>
                      <th>Course</th>
                      <th>Quiz</th>
                      <th>Midterm</th>
                      <th>Finals</th>
                      <th>Grade</th>
                    </tr>
                  </thead>
                  <tbody>
                    {calcCourses.map((c, i) => (
                      <tr key={i}>
                        <td style={{ fontWeight: '500' }}>{c.name}</td>
                        <td>88%</td>
                        <td>82%</td>
                        <td>84%</td>
                        <td><span className="badge success">{c.grade}</span></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="dashboard-card" style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <h4 style={{ fontSize: '0.96rem', fontWeight: '600' }}>Predictive CGPA Calculator</h4>
              <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>Simulate changes to grades to see what target CGPA is expected.</p>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                {calcCourses.map((course, idx) => (
                  <div key={idx} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px' }}>
                    <span style={{ fontSize: '0.82rem', color: 'var(--text-dark)', flex: 2 }}>{course.name}</span>
                    <select
                      value={course.grade}
                      onChange={(e) => {
                        const updated = [...calcCourses];
                        updated[idx].grade = e.target.value;
                        setCalcCourses(updated);
                      }}
                      className="custom-input"
                      style={{ flex: 1, padding: '6px 12px', fontSize: '0.8rem' }}
                    >
                      {Object.keys(gradePoints).map(g => (
                        <option key={g} value={g}>{g}</option>
                      ))}
                    </select>
                  </div>
                ))}
              </div>

              <div style={{
                marginTop: '16px',
                padding: '16px',
                borderRadius: '8px',
                backgroundColor: 'var(--primary-glow)',
                border: '1px solid rgba(13, 148, 136, 0.1)',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center'
              }}>
                <span style={{ fontSize: '0.84rem', fontWeight: '600' }}>Simulated Semester GPA:</span>
                <span style={{ fontSize: '1.3rem', fontWeight: '600', color: 'var(--primary)' }}>{calculatedCGPA()}</span>
              </div>
            </div>

            {/* GPA Goal Solver Widget */}
            <div className="dashboard-card" style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <h4 style={{ fontSize: '0.96rem', fontWeight: '600' }}>GPA Goal Solver & Scenario Calculator</h4>
              <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>Set your desired CGPA target at graduation and see what average semester GPA you must maintain.</p>

              <div className="input-group" style={{ marginBottom: 0 }}>
                <label className="input-label" style={{ fontSize: '0.74rem' }}>Target Graduation CGPA</label>
                <div style={{ display: 'flex', gap: '12px', alignItems: 'center' }}>
                  <input
                    type="range"
                    min="2.00"
                    max="4.00"
                    step="0.05"
                    value={targetCGPAGoal}
                    onChange={e => setTargetCGPAGoal(e.target.value)}
                    style={{ flex: 1, accentColor: 'var(--primary)' }}
                  />
                  <span style={{ fontSize: '1.1rem', fontWeight: '800', color: 'var(--primary)', minWidth: '45px', textAlign: 'right' }}>{parseFloat(targetCGPAGoal).toFixed(2)}</span>
                </div>
              </div>

              {(() => {
                const target = parseFloat(targetCGPAGoal) || 3.50;
                const currentCGPA = studentTranscript?.summary?.cgpa || 3.24;
                const earnedCredits = studentTranscript?.summary?.total_credits_earned || 36;
                const totalCreditsNeeded = 130;
                const remainingCredits = totalCreditsNeeded - earnedCredits;
                
                let solutionStatus = 'achievable';
                let solutionMessage = '';
                
                if (remainingCredits <= 0) {
                  solutionStatus = 'completed';
                  solutionMessage = 'You have completed all degree credits!';
                } else {
                  const neededPoints = (target * totalCreditsNeeded) - (currentCGPA * earnedCredits);
                  const neededGPA = neededPoints / remainingCredits;
                  
                  if (neededGPA > 4.0) {
                    solutionStatus = 'impossible';
                    solutionMessage = `Mathematically Impossible: To reach a CGPA of ${target.toFixed(2)}, you would need a GPA of ${neededGPA.toFixed(2)} in all remaining credits, which exceeds the max 4.0 GPA scale.`;
                  } else if (neededGPA < 0) {
                    solutionStatus = 'easily_achievable';
                    solutionMessage = `Easily Achievable: Your current GPA is high enough that you can score 0.00 average in remaining credits and still exceed your target CGPA of ${target.toFixed(2)}.`;
                  } else {
                    solutionStatus = 'achievable';
                    solutionMessage = `Achievable: You need to maintain an average GPA of ${neededGPA.toFixed(2)} in your remaining ${remainingCredits} credits to achieve a CGPA of ${target.toFixed(2)}.`;
                  }
                }
                
                let bgColor = 'var(--search-bg)';
                let textColor = 'var(--text-main)';
                let borderColor = 'var(--border-color)';
                
                if (solutionStatus === 'impossible') {
                  bgColor = 'rgba(239, 68, 68, 0.08)';
                  textColor = 'var(--danger)';
                  borderColor = 'rgba(239, 68, 68, 0.15)';
                } else if (solutionStatus === 'achievable') {
                  bgColor = 'var(--primary-glow)';
                  textColor = 'var(--primary)';
                  borderColor = 'rgba(13, 148, 136, 0.1)';
                } else {
                  bgColor = 'rgba(34, 197, 94, 0.08)';
                  textColor = 'var(--success)';
                  borderColor = 'rgba(34, 197, 94, 0.15)';
                }
                
                return (
                  <div style={{
                    padding: '16px',
                    borderRadius: '8px',
                    backgroundColor: bgColor,
                    border: `1px solid ${borderColor}`,
                    color: textColor,
                    fontSize: '0.82rem',
                    lineHeight: '1.5',
                    fontWeight: '600'
                  }}>
                    {solutionStatus === 'impossible' ? '🚨 ' : '🎯 '}
                    {solutionMessage}
                  </div>
                );
              })()}
            </div>
          </div>
        </div>
      )}

      {/* 6. PREDICTIVE INSIGHTS */}
      {activeTab === 'student_insights' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
          <div>
            <h2 style={{ fontSize: '1.4rem', fontWeight: '600' }}>AI Advisories & ML Dropout Predictor</h2>
            <p style={{ fontSize: '0.86rem', color: 'var(--text-muted)', marginTop: '4px' }}>Tweak your study indicators to simulate how they impact Random Forest predictions.</p>
          </div>

          <div className="content-grid-2">
            <div className="dashboard-card" style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
              <h4 style={{ fontSize: '0.96rem', fontWeight: '600' }}>Dynamic Engagement Controls</h4>
              
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.82rem', marginBottom: '4px' }}>
                  <span>Simulated Attendance</span>
                  <span style={{ color: 'var(--primary)', fontWeight: '500' }}>{attendance}%</span>
                </div>
                <input
                  type="range" min="40" max="100" value={attendance}
                  onChange={(e) => handleSliderChange(setAttendance, e.target.value)}
                  className="custom-slider"
                />
              </div>

              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.82rem', marginBottom: '4px' }}>
                  <span>Weekly Self Study Hours</span>
                  <span style={{ color: 'var(--primary)', fontWeight: '500' }}>{studyHours} hrs</span>
                </div>
                <input
                  type="range" min="2" max="40" value={studyHours}
                  onChange={(e) => handleSliderChange(setStudyHours, e.target.value)}
                  className="custom-slider"
                />
              </div>

              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.82rem', marginBottom: '4px' }}>
                  <span>Last Term CGPA Reference</span>
                  <span style={{ color: 'var(--primary)', fontWeight: '500' }}>{prevGpa}</span>
                </div>
                <input
                  type="range" min="1.00" max="4.00" step="0.05" value={prevGpa}
                  onChange={(e) => handleSliderChange(setPrevGpa, e.target.value)}
                  className="custom-slider"
                />
              </div>

              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.82rem', marginBottom: '4px' }}>
                  <span>Weekly LMS Login Logs</span>
                  <span style={{ color: 'var(--primary)', fontWeight: '500' }}>{lmsLogins} logins</span>
                </div>
                <input
                  type="range" min="5" max="150" value={lmsLogins}
                  onChange={(e) => handleSliderChange(setLmsLogins, e.target.value)}
                  className="custom-slider"
                />
              </div>
            </div>

            <div className="dashboard-card" style={{ display: 'flex', flexDirection: 'column', gap: '20px', backgroundColor: 'var(--primary-glow)', border: '1px dashed rgba(13, 148, 136, 0.2)', justifyContent: 'center', alignItems: 'center', padding: '40px', textAlign: 'center' }}>
              {simResults.loading ? (
                <div style={{ color: 'var(--text-muted)', fontSize: '0.86rem' }}>Calculating ensemble Random Forest branches predictions...</div>
              ) : (
                <div className="fade-in" style={{ width: '100%' }}>
                  <span style={{ fontSize: '2rem' }}>🤖</span>
                  <h4 style={{ fontSize: '0.86rem', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.04em', marginTop: '12px' }}>AI Predicted Dropout Risk</h4>
                  <div style={{ marginTop: '8px' }}>
                    <span className={`badge ${simResults.risk.includes('Risk') ? 'danger' : 'success'}`} style={{ fontSize: '1.1rem', padding: '6px 18px' }}>
                      {simResults.risk}
                    </span>
                  </div>

                  <h4 style={{ fontSize: '0.86rem', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.04em', marginTop: '28px' }}>Predicted Term GPA Forecast</h4>
                  <h2 style={{ fontSize: '3.2rem', fontWeight: '600', color: 'var(--text-main)', marginTop: '4px' }}>{simResults.predictedGpa}</h2>

                  <div style={{ marginTop: '24px', fontSize: '0.74rem', color: 'var(--text-muted)', backgroundColor: 'var(--surface-color)', padding: '8px 12px', borderRadius: '6px', border: '1px solid var(--border-color)', display: 'inline-block' }}>
                    📈 Model evidence: <strong>Review verified metrics in the training registry</strong>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Peer Performance Comparison */}
          <div className="dashboard-card" style={{ marginTop: '24px', padding: '20px' }}>
            <h3 style={{ fontSize: '1.05rem', fontWeight: '800', marginBottom: '16px', color: 'var(--text-main)', borderBottom: '1px solid var(--border-color)', paddingBottom: '10px', margin: 0 }}>
              👥 Anonymous Class Peer Comparison
            </h3>

            {peerOptOut ? (
              <div style={{ padding: '24px', textAlign: 'center', backgroundColor: 'var(--search-bg)', border: '1px dashed var(--border-color)', borderRadius: '8px', color: 'var(--text-muted)', fontSize: '0.86rem', marginTop: '16px' }}>
                🧘 Peer Comparison is hidden because you have activated <strong>Mental Wellness Mode</strong>. Your focus is strictly set to personal progress. You can modify this option under Account Preferences.
              </div>
            ) : loadingPeer || !peerStats ? (
              <div style={{ textAlign: 'center', padding: '24px', color: 'var(--text-muted)', fontSize: '0.86rem', marginTop: '16px' }}>Querying class performance benchmarks...</div>
            ) : (
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '32px', marginTop: '16px' }}>
                {/* Left: Overall GPAs */}
                <div>
                  <h4 style={{ fontSize: '0.88rem', fontWeight: '700', marginBottom: '12px', margin: 0 }}>Overall GPA & Attendance Benchmarks</h4>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', marginTop: '12px' }}>
                    <div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem', marginBottom: '4px' }}>
                        <span>Your GPA vs Class Average</span>
                        <strong>{peerStats.student_gpa} / {peerStats.class_avg_gpa}</strong>
                      </div>
                      <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                        <div style={{ flex: 1, height: '8px', backgroundColor: 'var(--border-color)', borderRadius: '4px', overflow: 'hidden', position: 'relative' }}>
                          <div style={{ position: 'absolute', left: 0, width: `${(peerStats.student_gpa / 4.0) * 100}%`, height: '100%', backgroundColor: 'var(--primary)' }}></div>
                          <div style={{ position: 'absolute', left: `${(peerStats.class_avg_gpa / 4.0) * 100}%`, width: '2px', height: '100%', backgroundColor: 'var(--danger)' }}></div>
                        </div>
                      </div>
                    </div>

                    <div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem', marginBottom: '4px' }}>
                        <span>Your Attendance vs Class Average</span>
                        <strong>{peerStats.student_attendance}% / {peerStats.class_avg_attendance}%</strong>
                      </div>
                      <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                        <div style={{ flex: 1, height: '8px', backgroundColor: 'var(--border-color)', borderRadius: '4px', overflow: 'hidden', position: 'relative' }}>
                          <div style={{ position: 'absolute', left: 0, width: `${peerStats.student_attendance}%`, height: '100%', backgroundColor: 'var(--success)' }}></div>
                          <div style={{ position: 'absolute', left: `${peerStats.class_avg_attendance}%`, width: '2px', height: '100%', backgroundColor: 'var(--danger)' }}></div>
                        </div>
                      </div>
                    </div>

                    <div style={{ marginTop: '10px', fontSize: '0.8rem', padding: '12px', backgroundColor: 'var(--primary-glow)', borderRadius: '6px', border: '1px solid rgba(13, 148, 136, 0.1)', color: 'var(--primary)' }}>
                      🎉 Your academic score stands higher than <strong>{peerStats.percentile_rank}%</strong> of active students in this cohort session.
                    </div>
                  </div>
                </div>

                {/* Right: Subject-wise Marks */}
                <div>
                  <h4 style={{ fontSize: '0.88rem', fontWeight: '700', marginBottom: '12px', margin: 0 }}>Subject-wise Midterm/Finals Evaluated Marks</h4>
                  {peerStats.subjects.length === 0 ? (
                    <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', textAlign: 'center', padding: '20px', marginTop: '12px' }}>No active graded subjects recorded this term.</div>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginTop: '12px' }}>
                      {peerStats.subjects.map(s => (
                        <div key={s.course_code}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.78rem', marginBottom: '4px' }}>
                            <span>{s.course_code}: {s.course_name}</span>
                            <span>My Marks: <strong>{s.marks_obtained}%</strong> (Class Avg: {s.class_avg_marks}%)</span>
                          </div>
                          <div style={{ height: '6px', backgroundColor: 'var(--border-color)', borderRadius: '3px', overflow: 'hidden', position: 'relative' }}>
                            <div style={{ position: 'absolute', left: 0, width: `${s.marks_obtained}%`, height: '100%', backgroundColor: 'var(--primary)' }}></div>
                            <div style={{ position: 'absolute', left: `${s.class_avg_marks}%`, width: '2px', height: '100%', backgroundColor: 'var(--danger)' }}></div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* 7. ASSIGNMENTS */}
      {activeTab === 'student_assignments' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
          <div>
            <h2 style={{ fontSize: '1.4rem', fontWeight: '600' }}>Assignments & Homework Checklist</h2>
            <p style={{ fontSize: '0.86rem', color: 'var(--text-muted)', marginTop: '4px' }}>Submit completed work files and view grading reviews.</p>
          </div>

          <div className="table-container">
            <table className="custom-table">
              <thead>
                <tr>
                  <th>Course Code</th>
                  <th>Assignment Task</th>
                  <th>Due Date Deadline</th>
                  <th>Countdown Tracker</th>
                  <th>Submission Status</th>
                  <th style={{ textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {assignments.map((asg, i) => (
                  <tr key={i}>
                    <td style={{ fontWeight: '500', color: 'var(--primary)' }}>{asg.code}</td>
                    <td>{asg.name}</td>
                    <td style={{ fontFamily: 'monospace', fontSize: '0.84rem' }}>{asg.due}</td>
                    <td>
                      {asg.daysLeft > 0 ? (
                        <span style={{ color: 'var(--warning)', fontWeight: '500' }}>⏰ {asg.daysLeft} days remaining</span>
                      ) : asg.status === 'Submitted' ? (
                        <span style={{ color: 'var(--success)' }}>✓ Submitted</span>
                      ) : (
                        <span style={{ color: 'var(--danger)' }}>❌ Closed</span>
                      )}
                    </td>
                    <td>
                      <span className={`badge ${asg.status === 'Pending' ? 'warning' : 'success'}`}>{asg.status}</span>
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      {asg.status === 'Pending' ? (
                        <button
                          className="custom-button"
                          style={{ padding: '4px 10px', fontSize: '0.74rem' }}
                          onClick={() => {
                            setActiveSubmitAsg(asg);
                            setSubmittingAsgFile(null);
                            setHonestyClaim(false);
                          }}
                        >
                          Submit
                        </button>
                      ) : (
                        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '2px' }}>
                          <span style={{ fontSize: '0.72rem', color: 'var(--success)', fontWeight: '700' }}>✓ Submitted</span>
                          <span style={{ fontSize: '0.62rem', color: 'var(--text-muted)' }}>Security Locked</span>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {dbSubmissions.length > 0 && (
            <div style={{ marginTop: '20px' }}>
              <h3 style={{ fontSize: '1.05rem', fontWeight: '600', color: 'var(--text-main)', marginBottom: '12px' }}>
                🗄️ Database Recorded Submissions Log
              </h3>
              <div className="table-container">
                <table className="custom-table" style={{ fontSize: '0.82rem' }}>
                  <thead>
                    <tr>
                      <th>Course</th>
                      <th>Assignment Title</th>
                      <th>Uploaded Filename</th>
                      <th>Submitted Timestamp</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {dbSubmissions.map((sub, idx) => (
                      <tr key={idx}>
                        <td style={{ fontWeight: '500', color: 'var(--primary)' }}>{sub.course_code}</td>
                        <td>{sub.assignment_name}</td>
                        <td>
                          <a href={`${API_BASE.replace('/api', '')}${sub.file_path}`} target="_blank" rel="noopener noreferrer" style={{ color: 'var(--primary)', textDecoration: 'underline' }}>
                            {sub.file_name}
                          </a>
                        </td>
                        <td style={{ fontFamily: 'monospace' }}>{sub.submitted_at}</td>
                        <td><span className="badge success">{sub.status}</span></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* 8. CLASS SCHEDULE */}
      {activeTab === 'student_schedule' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
          <div>
            <h2 style={{ fontSize: '1.4rem', fontWeight: '600' }}>Active Semester Timetable</h2>
            <p style={{ fontSize: '0.86rem', color: 'var(--text-muted)', marginTop: '4px' }}>Review class locations and lecture timings details.</p>
          </div>

          <div className="dashboard-card" style={{ padding: '24px' }}>
            <div style={{ display: 'grid', gridTemplateColumns: '80px 1fr', gap: '16px', borderBottom: '1px solid var(--border-color)', paddingBottom: '12px', marginBottom: '12px' }}>
              <div style={{ fontWeight: '500', color: 'var(--primary)' }}>MONDAY</div>
              <div>
                <div style={{ padding: '10px', borderRadius: '6px', backgroundColor: 'var(--search-bg)', marginBottom: '8px' }}>
                  <strong style={{ fontSize: '0.86rem' }}>09:00 - 10:30</strong>: Software Architecture (Room 204, Block C)
                </div>
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '80px 1fr', gap: '16px', borderBottom: '1px solid var(--border-color)', paddingBottom: '12px', marginBottom: '12px' }}>
              <div style={{ fontWeight: '500', color: 'var(--primary)' }}>TUESDAY</div>
              <div>
                <div style={{ padding: '10px', borderRadius: '6px', backgroundColor: 'var(--search-bg)', marginBottom: '8px' }}>
                  <strong style={{ fontSize: '0.86rem' }}>11:00 - 13:00</strong>: Distributed Database Systems (Lab 3, Block A)
                </div>
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '80px 1fr', gap: '16px', borderBottom: '1px solid var(--border-color)', paddingBottom: '12px', marginBottom: '12px' }}>
              <div style={{ fontWeight: '500', color: 'var(--primary)' }}>WEDNESDAY</div>
              <div>
                <div style={{ padding: '10px', borderRadius: '6px', backgroundColor: 'var(--search-bg)', marginBottom: '8px' }}>
                  <strong style={{ fontSize: '0.86rem' }}>09:00 - 10:30</strong>: Software Architecture (Room 204, Block C)
                </div>
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '80px 1fr', gap: '16px', borderBottom: '1px solid var(--border-color)', paddingBottom: '12px', marginBottom: '12px' }}>
              <div style={{ fontWeight: '500', color: 'var(--primary)' }}>THURSDAY</div>
              <div>
                <div style={{ padding: '10px', borderRadius: '6px', backgroundColor: 'var(--search-bg)', marginBottom: '8px' }}>
                  <strong style={{ fontSize: '0.86rem' }}>11:00 - 13:00</strong>: Distributed Database Systems (Lab 3, Block A)
                </div>
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '80px 1fr', gap: '16px' }}>
              <div style={{ fontWeight: '500', color: 'var(--primary)' }}>FRIDAY</div>
              <div>
                <div style={{ padding: '10px', borderRadius: '6px', backgroundColor: 'var(--search-bg)', marginBottom: '8px' }}>
                  <strong style={{ fontSize: '0.86rem' }}>09:00 - 12:00</strong>: Data Warehousing & Mining (Room 102, Block B)
                </div>
              </div>
            </div>
          </div>

          {/* Personal Exam Timetable & Admit Card */}
          <div className="dashboard-card" style={{ padding: '24px', marginTop: '24px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid var(--border-color)', paddingBottom: '12px', marginBottom: '16px' }}>
              <div>
                <h3 style={{ fontSize: '1.05rem', fontWeight: '800', color: 'var(--text-main)', margin: 0 }}>Official Personal Examination Schedule</h3>
                <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: '2px', margin: 0 }}>Download admit card and view allocated exam seating plans.</p>
              </div>
              {studentExams.length > 0 && (
                <button onClick={handlePrintAdmitCard} className="custom-button" style={{ padding: '8px 16px', fontSize: '0.82rem' }}>
                  🖨️ Download Admit Card PDF
                </button>
              )}
            </div>

            {loadingStudentExams ? (
              <div style={{ textAlign: 'center', padding: '30px', color: 'var(--text-muted)' }}>Querying exam seating registries...</div>
            ) : studentExams.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '30px', color: 'var(--text-muted)', fontSize: '0.86rem' }}>
                No active exam slots scheduled for your enrolled courses this semester.
              </div>
            ) : (
              <div className="table-container">
                <table className="custom-table" style={{ fontSize: '0.84rem' }}>
                  <thead>
                    <tr>
                      <th>Course Code</th>
                      <th>Course Name</th>
                      <th>Exam Date</th>
                      <th>Time Slot</th>
                      <th>Allocated Hall</th>
                      <th>My Seat Code</th>
                      <th>Invigilator</th>
                    </tr>
                  </thead>
                  <tbody>
                    {studentExams.map((ex, i) => (
                      <tr key={i}>
                        <td style={{ fontWeight: '800', color: 'var(--primary)' }}>{ex.course_code}</td>
                        <td style={{ fontWeight: '600' }}>{ex.course_name}</td>
                        <td>{ex.exam_date}</td>
                        <td>{ex.start_time} - {ex.end_time}</td>
                        <td style={{ fontWeight: '700' }}>{ex.room_allocated}</td>
                        <td>
                          <span className="badge success" style={{ fontSize: '0.74rem', padding: '4px 10px' }}>
                            {ex.seat_number}
                          </span>
                        </td>
                        <td>{ex.invigilator_name || 'Assigned Instructor'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* 9. SUPPORT & FAQS GLOSSARY */}
      {activeTab === 'student_feedback' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
          <div>
            <h2 style={{ fontSize: '1.4rem', fontWeight: '600' }}>Student Helpdesk & Terms FAQ</h2>
            <p style={{ fontSize: '0.86rem', color: 'var(--text-muted)', marginTop: '4px' }}>Log support tickets and review definitions dictionary glossary.</p>
          </div>

          <div className="content-grid-2">
            <div className="dashboard-card" style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <h4 style={{ fontSize: '0.96rem', fontWeight: '600' }}>Log Support Ticket</h4>
              
              <form onSubmit={handleCreateTicket} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                <div className="input-group" style={{ marginBottom: 0 }}>
                  <label className="input-label">Ticket Subject Description</label>
                  <input
                    type="text"
                    value={newTicketSubject}
                    onChange={e => setNewTicketSubject(e.target.value)}
                    className="custom-input"
                    placeholder="e.g. Grades not updated in profile"
                    required
                  />
                </div>

                <div className="input-group" style={{ marginBottom: 0 }}>
                  <label className="input-label">Priority Level</label>
                  <select value={newTicketPriority} onChange={e => setNewTicketPriority(e.target.value)} className="custom-input" style={{ cursor: 'pointer' }}>
                    <option value="High">High Priority</option>
                    <option value="Medium">Medium Priority</option>
                    <option value="Low">Low Priority</option>
                  </select>
                </div>

                <button type="submit" className="custom-button" style={{ marginTop: '6px' }}>
                  🎟️ Open Support Ticket
                </button>
              </form>

              <h4 style={{ fontSize: '0.96rem', fontWeight: '600', marginTop: '14px' }}>My Active Tickets History</h4>
              <div className="table-container">
                <table className="custom-table" style={{ fontSize: '0.8' }}>
                  <thead>
                    <tr>
                      <th>ID</th>
                      <th>Subject</th>
                      <th>Priority</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {tickets.map((t, idx) => (
                      <tr key={idx}>
                        <td style={{ fontWeight: '500', color: 'var(--primary)' }}>{t.id}</td>
                        <td>{t.subject}</td>
                        <td>{t.priority}</td>
                        <td>
                          <span className={`badge ${t.status === 'Resolved' ? 'success' : 'warning'}`}>{t.status}</span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
            {/* Weekly Wellness & Stress Check-in */}
            <div className="dashboard-card" style={{ display: 'flex', flexDirection: 'column', gap: '16px', border: '1px solid var(--primary)', backgroundColor: 'var(--primary-glow)' }}>
              <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
                <span style={{ fontSize: '1.4rem' }}>🧘</span>
                <div>
                  <h4 style={{ fontSize: '0.96rem', fontWeight: '800', color: 'var(--primary)', margin: 0 }}>Weekly Wellness Check-in</h4>
                  <p style={{ fontSize: '0.74rem', color: 'var(--text-muted)', margin: '2px 0 0 0' }}>Help us adjust support pacing. Data is kept fully private.</p>
                </div>
              </div>

              <form onSubmit={handleWellnessSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '12px', marginTop: '4px' }}>
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.78rem', marginBottom: '4px', fontWeight: '600' }}>
                    <span>How are you feeling this week?</span>
                    <span style={{ color: 'var(--primary)' }}>{['😢 Very Low', '🙁 Low', '😐 Neutral', '🙂 Good', '🤩 Excellent'][wellnessFeeling - 1]}</span>
                  </div>
                  <input
                    type="range" min="1" max="5" value={wellnessFeeling}
                    onChange={e => setWellnessFeeling(parseInt(e.target.value))}
                    style={{ width: '100%', accentColor: 'var(--primary)' }}
                  />
                </div>

                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.78rem', marginBottom: '4px', fontWeight: '600' }}>
                    <span>Current Stress Level:</span>
                    <span style={{ color: 'var(--primary)' }}>{['None', 'Low', 'Moderate', 'High', 'Severe'][wellnessStress - 1]}</span>
                  </div>
                  <input
                    type="range" min="1" max="5" value={wellnessStress}
                    onChange={e => setWellnessStress(parseInt(e.target.value))}
                    style={{ width: '100%', accentColor: 'var(--primary)' }}
                  />
                </div>

                <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.76rem', cursor: 'pointer', marginTop: '4px' }}>
                  <input
                    type="checkbox"
                    checked={wellnessNeedsSupport}
                    onChange={e => setWellnessNeedsSupport(e.target.checked)}
                    style={{ transform: 'scale(1.1)', cursor: 'pointer' }}
                  />
                  I would like to request confidential advisor outreach support
                </label>

                <button type="submit" className="custom-button" style={{ width: '100%', padding: '8px', marginTop: '6px' }} disabled={submittingWellness}>
                  {submittingWellness ? 'Submitting Check-in...' : 'Submit Private Check-in'}
                </button>
              </form>

              {wellnessFeedbackMsg && (
                <div style={{
                  padding: '10px 12px',
                  borderRadius: '6px',
                  backgroundColor: 'var(--surface-color)',
                  border: '1px solid var(--border-color)',
                  fontSize: '0.74rem',
                  lineHeight: '1.4',
                  color: 'var(--primary)',
                  fontWeight: '600'
                }}>
                  {wellnessFeedbackMsg}
                </div>
              )}
            </div>

            <div className="dashboard-card" style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <h4 style={{ fontSize: '0.96rem', fontWeight: '600' }}>Data Dictionary Terms</h4>
              
              <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                <div>
                  <span style={{ fontSize: '0.86rem', fontWeight: '600', color: 'var(--primary)', display: 'block' }}>🤖 How is my Dropout Risk Score derived?</span>
                  <span style={{ fontSize: '0.78rem', color: 'var(--text-dark)', lineHeight: '1.4', display: 'block', marginTop: '2px' }}>
                    Our machine learning classifier weights inputs (Attendance, Study hours, GPA, and LMS logins) based on historically graduated cohort data profiles.
                  </span>
                </div>

                <div>
                  <span style={{ fontSize: '0.86rem', fontWeight: '600', color: 'var(--primary)', display: 'block' }}>🔐 Is my grading information private?</span>
                  <span style={{ fontSize: '0.78rem', color: 'var(--text-dark)', lineHeight: '1.4', display: 'block', marginTop: '2px' }}>
                    Yes. All database pipelines are fully compliance encrypted. Only assigned department instructors and Super Admins hold access authorizations.
                  </span>
                </div>

                <div>
                  <span style={{ fontSize: '0.86rem', fontWeight: '600', color: 'var(--primary)', display: 'block' }}>🖨️ How do I correct attendance recording failures?</span>
                  <span style={{ fontSize: '0.78rem', color: 'var(--text-dark)', lineHeight: '1.4', display: 'block', marginTop: '2px' }}>
                    Submit an attendance excuse leave request form with verified coordinator attachments within 3 working days.
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
      )}

      {/* 10. SETTINGS */}
      {activeTab === 'student_settings' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
          <div>
            <h2 style={{ fontSize: '1.4rem', fontWeight: '600' }}>Account Security & Preferences</h2>
            <p style={{ fontSize: '0.86rem', color: 'var(--text-muted)', marginTop: '4px' }}>Update access passwords and change dashboard settings preferences.</p>
          </div>

          <div className="content-grid-2">
            <div className="dashboard-card" style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
              <h4 style={{ fontSize: '0.96rem', fontWeight: '600', borderBottom: '1px solid var(--border-color)', paddingBottom: '8px' }}>Security Settings</h4>
              <form onSubmit={handlePasswordReset} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                <div className="input-group" style={{ marginBottom: 0 }}>
                  <label className="input-label">Current Active Password</label>
                  <input
                    type="password"
                    value={oldPassword}
                    onChange={e => setOldPassword(e.target.value)}
                    className="custom-input"
                    required
                  />
                </div>
                <div className="input-group" style={{ marginBottom: 0 }}>
                  <label className="input-label">New Password Selection</label>
                  <input
                    type="password"
                    value={newPassword}
                    onChange={e => setNewPassword(e.target.value)}
                    className="custom-input"
                    required
                  />
                </div>
                <button type="submit" className="custom-button">
                  🔐 Update Security Password
                </button>
              </form>
            </div>

            <div className="dashboard-card" style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <h4 style={{ fontSize: '0.96rem', fontWeight: '600', borderBottom: '1px solid var(--border-color)', paddingBottom: '8px' }}>System Preferences & Privacy</h4>
              
              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: '10px', fontSize: '0.84rem', cursor: 'pointer' }}>
                  <input type="checkbox" defaultChecked style={{ transform: 'scale(1.15)', cursor: 'pointer' }} />
                  Receive automated email notifications for debarment warning thresholds
                </label>

                <label style={{ display: 'flex', alignItems: 'center', gap: '10px', fontSize: '0.84rem', cursor: 'pointer' }}>
                  <input type="checkbox" defaultChecked style={{ transform: 'scale(1.15)', cursor: 'pointer' }} />
                  Allow counselor access to simulated ML GPA outcomes logs
                </label>

                <label style={{ display: 'flex', alignItems: 'center', gap: '10px', fontSize: '0.84rem', cursor: 'pointer' }}>
                  <input type="checkbox" defaultChecked style={{ transform: 'scale(1.15)', cursor: 'pointer' }} />
                  Enforce data encryption protocols on public network access points
                </label>

                <label style={{ display: 'flex', alignItems: 'center', gap: '10px', fontSize: '0.84rem', cursor: 'pointer', color: 'var(--primary)' }}>
                  <input
                    type="checkbox"
                    checked={peerOptOut}
                    onChange={e => {
                      setPeerOptOut(e.target.checked);
                      triggerAlert(e.target.checked ? "Opted out from peer scores comparisons view (Mental Wellness Mode activated)." : "Opted back into anonymous peer scores ranking.", "info");
                    }}
                    style={{ transform: 'scale(1.15)', cursor: 'pointer' }}
                  />
                  <strong>Mental Wellness Mode:</strong> Opt-out from anonymous peer performance comparisons
                </label>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Excuse Request Modal Form */}
      {showExcuseModal && (
        <div style={{
          position: 'fixed', top: 0, left: 0, width: '100%', height: '100vh',
          backgroundColor: 'rgba(15, 23, 42, 0.4)', backdropFilter: 'blur(4px)',
          display: 'flex', justifyContent: 'center', alignItems: 'center', zIndex: 2000
        }}>
          <form onSubmit={handleExcuseSubmit} className="glass-panel" style={{ width: '100%', maxWidth: '450px', padding: '24px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid var(--border-color)', paddingBottom: '10px' }}>
              <h3 style={{ fontSize: '1.05rem', fontWeight: '600' }}>Submit Leave / Excuse Request</h3>
              <button type="button" onClick={() => setShowExcuseModal(false)} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', fontSize: '1.2rem', cursor: 'pointer' }}>✕</button>
            </div>
            
            <div className="input-group">
              <label className="input-label">Select Course</label>
              <select value={excuseSubject} onChange={e => setExcuseSubject(e.target.value)} className="custom-input" style={{ cursor: 'pointer' }}>
                <option value="Software Architecture Lab">Software Architecture Lab</option>
                <option value="Distributed Database Systems">Distributed Database Systems</option>
                <option value="Data Warehousing & Mining">Data Warehousing & Mining</option>
              </select>
            </div>

            <div className="input-group">
              <label className="input-label">Date of Absence</label>
              <input type="date" value={excuseDate} onChange={e => setExcuseDate(e.target.value)} className="custom-input" required />
            </div>

            <div className="input-group">
              <label className="input-label">Excuse Reason / Description</label>
              <textarea value={excuseReason} onChange={e => setExcuseReason(e.target.value)} className="custom-input" rows={3} required placeholder="State reason (medical, emergency...)" />
            </div>

            <div className="input-group">
              <label className="input-label">Attach Supporting Document (PDF/Image)</label>
              <input type="file" onChange={e => setExcuseFile(e.target.files[0])} className="custom-input" style={{ border: 'dashed 1.5px var(--border-color)', padding: '10px' }} />
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '10px' }}>
              <button type="button" className="custom-button secondary" onClick={() => setShowExcuseModal(false)}>Cancel</button>
              <button type="submit" className="custom-button">Submit Excuse</button>
            </div>
          </form>
        </div>
      )}
      {/* Secure Assignment Submission Modal */}
      {activeSubmitAsg && (
        <div style={{
          position: 'fixed', top: 0, left: 0, width: '100%', height: '100vh',
          backgroundColor: 'rgba(15, 23, 42, 0.4)', backdropFilter: 'blur(4px)',
          display: 'flex', justifyContent: 'center', alignItems: 'center', zIndex: 2000
        }}>
          <form onSubmit={handleConfirmAssignmentSubmit} className="glass-panel fade-in" style={{ width: '100%', maxWidth: '480px', padding: '28px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid var(--border-color)', paddingBottom: '12px' }}>
              <h3 style={{ fontSize: '1.05rem', fontWeight: '800', color: 'var(--text-main)' }}>🔒 Secure Assignment Submission</h3>
              <button type="button" onClick={() => { setActiveSubmitAsg(null); setSubmittingAsgFile(null); setHonestyClaim(false); }} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', fontSize: '1.2rem', cursor: 'pointer' }}>✕</button>
            </div>

            <div style={{ backgroundColor: 'var(--primary-glow)', padding: '12px 16px', borderRadius: '8px', borderLeft: '3px solid var(--primary)', fontSize: '0.84rem' }}>
              <span style={{ display: 'block', fontWeight: '750', color: 'var(--text-main)' }}>{activeSubmitAsg.name}</span>
              <span style={{ display: 'block', color: 'var(--text-muted)', fontSize: '0.78rem', marginTop: '2px' }}>Course: {activeSubmitAsg.code} • Due: {activeSubmitAsg.due}</span>
            </div>

            <div style={{ backgroundColor: '#fffbeb', padding: '10px 14px', borderRadius: '6px', borderLeft: '3px solid #d97706', fontSize: '0.78rem', color: '#b45309', fontWeight: '500' }}>
              ⚠️ File Extension Requirement: Only <strong>.${activeSubmitAsg.requiredFormat}</strong> files are accepted for this assignment submission.
            </div>

            <div className="input-group" style={{ marginBottom: 0 }}>
              <label className="input-label">Select Document File</label>
              <input 
                type="file" 
                accept={`.${activeSubmitAsg.requiredFormat}`}
                onChange={(e) => setSubmittingAsgFile(e.target.files[0])} 
                className="custom-input" 
                style={{ border: 'dashed 1.5px var(--border-color)', padding: '10px' }}
                required 
              />
            </div>

            <label style={{ display: 'flex', alignItems: 'flex-start', gap: '10px', fontSize: '0.78rem', color: 'var(--text-dark)', lineHeight: '1.4', cursor: 'pointer', padding: '8px 0' }}>
              <input 
                type="checkbox" 
                checked={honestyClaim} 
                onChange={(e) => setHonestyClaim(e.target.checked)} 
                style={{ marginTop: '3px', transform: 'scale(1.15)', cursor: 'pointer', accentColor: 'var(--primary)' }} 
              />
              <span>
                <strong>Honor Pledge:</strong> I declare that this assignment represents my own authentic academic work. I verify that this file belongs to me and has not been plagiarized, shared, or copied. Once submitted, I acknowledge that this file is locked and cannot be resubmitted, deleted, or rolled back.
              </span>
            </label>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px', marginTop: '10px' }}>
              <button 
                type="button" 
                className="custom-button secondary" 
                onClick={() => { setActiveSubmitAsg(null); setSubmittingAsgFile(null); setHonestyClaim(false); }}
              >
                Cancel
              </button>
              <button 
                type="submit" 
                className="custom-button"
                disabled={!honestyClaim || !submittingAsgFile}
              >
                🔒 Confirm Submission
              </button>
            </div>
          </form>
        </div>
      )}

    </div>
  );
}

export default StudentDashboard;
