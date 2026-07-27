import React, { useState, useEffect } from 'react';
import { useAuth } from '../App';

function UserManagement() {
  const { authToken, user, setUser, triggerAlert, API_BASE, globalSearch, impersonatingUser, setImpersonatingUser } = useAuth();

  const handleImpersonateUser = (targetUser, targetRole) => {
    if (impersonatingUser) {
      triggerAlert('Already in view-as impersonation session!', 'danger');
      return;
    }
    setImpersonatingUser(user);
    setUser({
      email: targetUser.email,
      name: targetUser.name,
      role: targetRole,
      department: targetUser.department
    });
    triggerAlert(`Initiated view-as session for ${targetUser.name}.`, 'success');
  };
  
  // Active Sub-Tab
  const [subTab, setSubTab] = useState('students'); // students, teachers, analysts

  // Data Lists State
  const [students, setStudents] = useState([]);
  const [filteredStudents, setFilteredStudents] = useState([]);
  const [teachers, setTeachers] = useState([]);
  const [filteredTeachers, setFilteredTeachers] = useState([]);
  const [analysts, setAnalysts] = useState([]);
  const [filteredAnalysts, setFilteredAnalysts] = useState([]);

  // Loaders
  const [loadingStudents, setLoadingStudents] = useState(false);
  const [loadingTeachers, setLoadingTeachers] = useState(false);
  // eslint-disable-next-line no-unused-vars
  const [loadingAnalysts, setLoadingAnalysts] = useState(false);

  // Form states (Add Student Drawer)
  const [showStudentDrawer, setShowStudentDrawer] = useState(false);
  const [studName, setStudName] = useState('');
  const [studEmail, setStudEmail] = useState('');
  const [studId, setStudId] = useState('');
  const [studGender, setStudGender] = useState('Male');
  const [studAge, setStudAge] = useState(20);
  const [studDept, setStudDept] = useState('Software Engineering');

  // Bulk and per-user/custom role states
  const [selectedIds, setSelectedIds] = useState([]);
  const [customRoles, setCustomRoles] = useState([]);
  const [showRoleModal, setShowRoleModal] = useState(false);
  const [newRoleName, setNewRoleName] = useState('');
  
  // Matrix states
  const [matrixState, setMatrixState] = useState({
    matrix: [],
    permissions: [],
    categories: {},
    loading: true,
    saving: {},
    auditLog: [],
    showAudit: false,
    showImpactModal: null
  });
  const [cloneFromRole, setCloneFromRole] = useState('');
  const [newRoleDescription, setNewRoleDescription] = useState('');
  const [newRoleColor, setNewRoleColor] = useState('#378ADD');
  const [newRolePerms, setNewRolePerms] = useState([]);
  const [submittingCustomRole, setSubmittingCustomRole] = useState(false);

  const [showUserLogModal, setShowUserLogModal] = useState(null);
  const [userLogs, setUserLogs] = useState([]);
  const [loadingUserLogs, setLoadingUserLogs] = useState(false);
  const [studSem, setStudSem] = useState('Semester 1');
  const [studAttendance, setStudAttendance] = useState(80);
  const [studGpa, setStudGpa] = useState(3.0);
  const [studLms, setStudLms] = useState(50);
  const [studHours, setStudHours] = useState(12);
  const [studStatus, setStudStatus] = useState('Active');
  const [studPass, setStudPass] = useState('');
  const [submittingStudent, setSubmittingStudent] = useState(false);

  // Form states (Add Teacher Drawer)
  const [showTeacherDrawer, setShowTeacherDrawer] = useState(false);
  const [teachName, setTeachName] = useState('');
  const [teachEmail, setTeachEmail] = useState('');
  const [teachId, setTeachId] = useState('');
  const [teachDept, setTeachDept] = useState('Computer Science');
  const [teachSubject, setTeachSubject] = useState('');
  const [teachClasses, setTeachClasses] = useState('');
  const [teachPass, setTeachPass] = useState('');
  const [submittingTeacher, setSubmittingTeacher] = useState(false);

  // Form states (Add Analyst Drawer)
  const [showAnalystDrawer, setShowAnalystDrawer] = useState(false);
  const [analystId, setAnalystId] = useState('');
  const [analystName, setAnalystName] = useState('');
  const [analystEmail, setAnalystEmail] = useState('');
  const [analystDept, setAnalystDept] = useState('Analytics Ops');
  const [analystStatus, setAnalystStatus] = useState('Active');
  const [analystPass, setAnalystPass] = useState('');
  const [submittingAnalyst, setSubmittingAnalyst] = useState(false);

  // Editing states & Forms
  const [editingStudent, setEditingStudent] = useState(null);
  const [editingTeacher, setEditingTeacher] = useState(null);
  const [editingAnalyst, setEditingAnalyst] = useState(null);

  const [editStudId, setEditStudId] = useState('');
  const [editStudName, setEditStudName] = useState('');
  const [editStudEmail, setEditStudEmail] = useState('');
  const [editStudGender, setEditStudGender] = useState('Male');
  const [editStudAge, setEditStudAge] = useState(20);
  const [editStudDept, setEditStudDept] = useState('Software Engineering');
  const [editStudSem, setEditStudSem] = useState('Semester 1');
  const [editStudAttendance, setEditStudAttendance] = useState(80);
  const [editStudGpa, setEditStudGpa] = useState(3.0);
  const [editStudLms, setEditStudLms] = useState(50);
  const [editStudHours, setEditStudHours] = useState(12);
  const [editStudStatus, setEditStudStatus] = useState('Active');

  // --- PRODUCTION-GRADE MULTI-SEMESTER LEDGER STATES ---
  const [activeDrawerTab, setActiveDrawerTab] = useState('basic'); // 'basic' or 'academic'
  const [academicTranscript, setAcademicTranscript] = useState(null);
  const [activeSemesters, setActiveSemesters] = useState([]);
  const [activeCourses, setActiveCourses] = useState([]);
  const [enrollSemesterId, setEnrollSemesterId] = useState('');
  const [enrollCourseCode, setEnrollCourseCode] = useState('');
  const [enrollGrade, setEnrollGrade] = useState('');
  const [enrollStatus, setEnrollStatus] = useState('In Progress');
  const [enrollMarks, setEnrollMarks] = useState('');
  const [eligibilityCheck, setEligibilityCheck] = useState(null);
  const [checkingEligibility, setCheckingEligibility] = useState(false);
  const [gradeChangeReason, setGradeChangeReason] = useState('Registrar grade correction');
  const [loadingTranscript, setLoadingTranscript] = useState(false);

  const fetchStudentAcademicLedger = async (studentId) => {
    setLoadingTranscript(true);
    try {
      const res = await fetch(`${API_BASE}/v1/enrollments/${studentId}`, {
        headers: { 'Authorization': `Bearer ${authToken}` }
      });
      const data = await res.json();
      if (data.success) {
        setAcademicTranscript(data.data);
      }
    } catch (e) {
      console.error("Error loading transcript:", e);
    } finally {
      setLoadingTranscript(false);
    }
  };

  const fetchSyllabusAndSemesters = async () => {
    try {
      const resSem = await fetch(`${API_BASE}/v1/semesters`, {
        headers: { 'Authorization': `Bearer ${authToken}` }
      });
      const dataSem = await resSem.json();
      if (dataSem.success) {
        setActiveSemesters(dataSem.data || []);
        if (dataSem.data && dataSem.data.length > 0) {
          setEnrollSemesterId(dataSem.data[0].semester_id);
        }
      }

      const resCour = await fetch(`${API_BASE}/v1/courses`, {
        headers: { 'Authorization': `Bearer ${authToken}` }
      });
      const dataCour = await resCour.json();
      if (dataCour.success) {
        setActiveCourses(dataCour.data || []);
        if (dataCour.data && dataCour.data.length > 0) {
          setEnrollCourseCode(dataCour.data[0].course_code);
        }
      }
    } catch (e) {
      console.error("Error loading syllabus/semesters:", e);
    }
  };

  const checkCourseEligibility = async (studentId, courseCode) => {
    if (!studentId || !courseCode) return;
    setCheckingEligibility(true);
    try {
      const res = await fetch(`${API_BASE}/v1/enrollments/${studentId}/eligibility/${courseCode}`, {
        headers: { 'Authorization': `Bearer ${authToken}` }
      });
      const data = await res.json();
      if (data.success) {
        setEligibilityCheck(data.data);
      }
    } catch (e) {
      console.error("Error checking course eligibility:", e);
    } finally {
      setCheckingEligibility(false);
    }
  };

  const handleEnrollStudentCourse = async (e) => {
    e.preventDefault();
    if (!editStudId || !enrollSemesterId || !enrollCourseCode) {
      triggerAlert("Please specify course, semester and student details.", "warning");
      return;
    }

    try {
      const res = await fetch(`${API_BASE}/v1/enrollments`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${authToken}`
        },
        body: JSON.stringify({
          student_id: editStudId,
          semester_id: enrollSemesterId,
          course_code: enrollCourseCode,
          grade: enrollGrade || null,
          status: enrollStatus,
          marks_obtained: enrollMarks ? parseFloat(enrollMarks) : null
        })
      });
      const data = await res.json();
      if (data.success) {
        triggerAlert("Student course enrollment completed successfully!", "success");
        setEnrollGrade('');
        setEnrollStatus('In Progress');
        setEnrollMarks('');
        setEligibilityCheck(null);
        fetchStudentAcademicLedger(editStudId);
      } else {
        triggerAlert(data.error.message || "Failed to enroll student", "danger");
      }
    } catch (e) {
      console.error(e);
      triggerAlert("Error submitting enrollment details.", "danger");
    }
  };

  const handleUpdateEnrollmentGrade = async (enrollmentId, grade, status, marks) => {
    try {
      const res = await fetch(`${API_BASE}/v1/enrollments/${enrollmentId}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${authToken}`
        },
        body: JSON.stringify({
          grade: grade || null,
          status: status,
          marks_obtained: marks ? parseFloat(marks) : null,
          change_reason: gradeChangeReason
        })
      });
      const data = await res.json();
      if (data.success) {
        triggerAlert("Student grade audit records updated successfully!", "success");
        fetchStudentAcademicLedger(editStudId);
      } else {
        triggerAlert(data.error.message || "Failed to update grade logs", "danger");
      }
    } catch (e) {
      console.error(e);
      triggerAlert("Error processing grade updates.", "danger");
    }
  };

  const [editTeachId, setEditTeachId] = useState('');
  const [editTeachName, setEditTeachName] = useState('');
  const [editTeachEmail, setEditTeachEmail] = useState('');
  const [editTeachDept, setEditTeachDept] = useState('Computer Science');
  const [editTeachSubject, setEditTeachSubject] = useState('');
  const [editTeachClasses, setEditTeachClasses] = useState('');

  const [editAnalystId, setEditAnalystId] = useState('');
  const [editAnalystName, setEditAnalystName] = useState('');
  const [editAnalystEmail, setEditAnalystEmail] = useState('');
  const [editAnalystDept, setEditAnalystDept] = useState('Analytics Ops');
  const [editAnalystStatus, setEditAnalystStatus] = useState('Active');

  // --- PRODUCTION-GRADE EXAM MANAGEMENT MODULE STATES ---
  const [examsList, setExamsList] = useState([]);
  const [loadingExams, setLoadingExams] = useState(false);
  const [examCourse, setExamCourse] = useState('');
  const [examSemester, setExamSemester] = useState('');
  const [examDate, setExamDate] = useState('');
  const [examStartTime, setExamStartTime] = useState('09:00');
  const [examEndTime, setExamEndTime] = useState('12:00');
  const [examRoom, setExamRoom] = useState('');
  const [examInvigilator, setExamInvigilator] = useState('');
  const [examShuffle, setExamShuffle] = useState('sequence');
  const [submittingExam, setSubmittingExam] = useState(false);
  const [showScheduleModal, setShowScheduleModal] = useState(false);

  const [viewSeatingExam, setViewSeatingExam] = useState(null);
  const [examSeatingPlan, setExamSeatingPlan] = useState([]);
  const [loadingSeating, setLoadingSeating] = useState(false);

  const fetchExamSeatingPlan = async (examId) => {
    setLoadingSeating(true);
    try {
      const res = await fetch(`${API_BASE}/v1/exams/${examId}/seating`, {
        headers: { 'Authorization': `Bearer ${authToken}` }
      });
      const data = await res.json();
      if (data.success) {
        setExamSeatingPlan(data.data || []);
      }
    } catch (e) {
      console.error("Error loading seating plan:", e);
    } finally {
      setLoadingSeating(false);
    }
  };

  const fetchExams = async () => {
    setLoadingExams(true);
    try {
      const res = await fetch(`${API_BASE}/v1/exams`, {
        headers: { 'Authorization': `Bearer ${authToken}` }
      });
      const data = await res.json();
      if (data.success) {
        setExamsList(data.data || []);
      }
    } catch (e) {
      console.error("Error loading exams:", e);
    } finally {
      setLoadingExams(false);
    }
  };

  const handleCreateExamSchedule = async (e) => {
    e.preventDefault();
    if (!examCourse || !examSemester || !examDate || !examStartTime || !examEndTime || !examRoom || !examInvigilator) {
      triggerAlert("Please complete all exam configuration parameters.", "warning");
      return;
    }

    setSubmittingExam(true);
    try {
      const res = await fetch(`${API_BASE}/v1/exams`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${authToken}`
        },
        body: JSON.stringify({
          course_code: examCourse,
          semester_id: examSemester,
          exam_date: examDate,
          start_time: examStartTime,
          end_time: examEndTime,
          room_allocated: examRoom,
          invigilator_id: parseInt(examInvigilator),
          shuffle_mode: examShuffle
        })
      });
      const data = await res.json();
      if (data.success) {
        triggerAlert("Exam scheduled and seating arrangement auto-generated successfully!", "success");
        setExamDate('');
        fetchExams();
      } else {
        triggerAlert(data.error.message || "Conflict detected: Exam scheduling rejected.", "danger");
      }
    } catch (err) {
      console.error(err);
      triggerAlert("Failed to submit exam schedule config.", "danger");
    } finally {
      setSubmittingExam(false);
    }
  };

  useEffect(() => {
    if (subTab === 'exams') {
      fetchExams();
      fetchSyllabusAndSemesters();
    }
    if (subTab === 'permissions') {
      fetchPermissionMatrix();
      fetchPermissionAudit();
    }
  }, [subTab]);

  useEffect(() => {
    if (subTab === 'exams') {
      if (activeCourses && activeCourses.length > 0 && !examCourse) {
        setExamCourse(activeCourses[0].course_code);
      }
      if (activeSemesters && activeSemesters.length > 0 && !examSemester) {
        setExamSemester(activeSemesters[0].semester_id);
      }
      if (teachers && teachers.length > 0 && !examInvigilator) {
        setExamInvigilator(teachers[0].id);
      }
    }
  }, [subTab, activeCourses, activeSemesters, teachers]);

  useEffect(() => {
    if (editingStudent) {
      setEditStudName(editingStudent.name || '');
      setEditStudEmail(editingStudent.email || '');
      setEditStudDept(editingStudent.department || 'Software Engineering');
      setEditStudSem(editingStudent.semester || 'Semester 1');
      setEditStudId(editingStudent.student_id || '');
      setEditStudGender(editingStudent.gender || 'Male');
      setEditStudAge(editingStudent.age || 20);
      setEditStudAttendance(editingStudent.attendance || 80);
      setEditStudGpa(editingStudent.gpa || 3.0);
      setEditStudLms(editingStudent.lms_logins || 50);
      setEditStudHours(editingStudent.study_hours || 12);
      setEditStudStatus(editingStudent.status || 'Active');

      // Initialize tabs & load ledger details
      setActiveDrawerTab('basic');
      fetchSyllabusAndSemesters();
      fetchStudentAcademicLedger(editingStudent.student_id);
    }
  }, [editingStudent]);

  useEffect(() => {
    if (editingStudent && enrollCourseCode) {
      checkCourseEligibility(editStudId, enrollCourseCode);
    }
  }, [enrollCourseCode, editStudId]);

  useEffect(() => {
    if (editingTeacher) {
      setEditTeachName(editingTeacher.name || '');
      setEditTeachEmail(editingTeacher.email || '');
      setEditTeachDept(editingTeacher.department || 'Computer Science');
      setEditTeachId(editingTeacher.employee_id || '');
      setEditTeachSubject(editingTeacher.subject || '');
      setEditTeachClasses(editingTeacher.classes || '');
    }
  }, [editingTeacher]);

  useEffect(() => {
    if (editingAnalyst) {
      setEditAnalystName(editingAnalyst.name || '');
      setEditAnalystEmail(editingAnalyst.email || '');
      setEditAnalystDept(editingAnalyst.department || 'Analytics Ops');
      setEditAnalystId(editingAnalyst.analyst_id || '');
      setEditAnalystStatus(editingAnalyst.status || 'Active');
    }
  }, [editingAnalyst]);

  const fetchUserLogs = async (email) => {
    setLoadingUserLogs(true);
    try {
      const res = await fetch(`${API_BASE}/logs/audit`, {
        headers: { 'Authorization': `Bearer ${authToken}` }
      });
      const data = await res.json();
      if (data.status === 'success') {
        const filtered = data.logs.filter(log => 
          log.user_email.toLowerCase() === email.toLowerCase() ||
          (log.description && log.description.toLowerCase().includes(email.toLowerCase()))
        );
        setUserLogs(filtered);
      }
    } catch (err) {
      console.error(err);
      triggerAlert('Failed to load activity logs for this user.', 'danger');
    } finally {
      setLoadingUserLogs(false);
    }
  };

  const fetchPermissionMatrix = async () => {
    setMatrixState(prev => ({ ...prev, loading: true }));
    try {
      const res = await fetch(`${API_BASE}/v1/permissions/matrix`, {
        headers: { 'Authorization': `Bearer ${authToken}` }
      });
      const data = await res.json();
      if (data.success) {
        setMatrixState(prev => ({
          ...prev,
          matrix: data.data.matrix || [],
          permissions: data.data.permissions || [],
          categories: data.data.categories || {},
          loading: false
        }));
      } else {
        setMatrixState(prev => ({ ...prev, loading: false }));
        triggerAlert(data.message || 'Failed to fetch permission matrix.', 'danger');
      }
    } catch (err) {
      console.error(err);
      setMatrixState(prev => ({ ...prev, loading: false }));
      triggerAlert('Failed to connect to access gateway.', 'danger');
    }
  };

  const fetchPermissionAudit = async () => {
    try {
      const res = await fetch(`${API_BASE}/v1/permissions/audit`, {
        headers: { 'Authorization': `Bearer ${authToken}` }
      });
      const data = await res.json();
      if (data.success) {
        setMatrixState(prev => ({
          ...prev,
          auditLog: data.data || []
        }));
      }
    } catch (err) {
      console.error(err);
    }
  };

  const togglePermission = async (roleId, permissionId, permKey, currentValue, userConfirmed = false) => {
    const role = matrixState.matrix.find(r => r.id === roleId);
    const perm = matrixState.permissions.find(p => p.id === permissionId);
    
    if (!role || !perm) return;

    if (!userConfirmed && (perm.risk_level === 'high' || perm.risk_level === 'critical')) {
      try {
        const res = await fetch(`${API_BASE}/v1/roles/${roleId}/users`, {
          headers: { 'Authorization': `Bearer ${authToken}` }
        });
        const rData = await res.json();
        const affectedUsers = rData.success ? rData.data : [];
        
        setMatrixState(prev => ({
          ...prev,
          showImpactModal: {
            roleId,
            roleName: role.display_name,
            permId: permissionId,
            permName: perm.display_name,
            permKey,
            currentValue,
            affectedUsers
          }
        }));
        return;
      } catch (err) {
        console.error(err);
      }
    }

    const newValue = !currentValue;
    const saveKey = `${roleId}-${permissionId}`;

    setMatrixState(prev => {
      const updatedMatrix = prev.matrix.map(r => {
        if (r.id !== roleId) return r;
        return {
          ...r,
          permissions: {
            ...r.permissions,
            [permKey]: { ...r.permissions[permKey], granted: newValue }
          }
        };
      });
      return {
        ...prev,
        matrix: updatedMatrix,
        saving: { ...prev.saving, [saveKey]: 'pending' }
      };
    });

    try {
      const res = await fetch(`${API_BASE}/v1/permissions/toggle`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${authToken}`
        },
        body: JSON.stringify({
          role_id: roleId,
          permission_id: permissionId,
          granted: newValue,
          reason: `Toggled via Access Control Panel`
        })
      });
      const data = await res.json();
      if (data.success) {
        setMatrixState(prev => {
          const saving = { ...prev.saving };
          saving[saveKey] = 'saved';
          return { ...prev, saving };
        });
        setTimeout(() => {
          setMatrixState(prev => {
            const saving = { ...prev.saving };
            delete saving[saveKey];
            return { ...prev, saving };
          });
        }, 1500);
        triggerAlert(`Access permission updated successfully!`, 'success');
      } else {
        throw new Error(data.message || 'Server error');
      }
    } catch (err) {
      console.error(err);
      setMatrixState(prev => {
        const rolledBackMatrix = prev.matrix.map(r => {
          if (r.id !== roleId) return r;
          return {
            ...r,
            permissions: {
              ...r.permissions,
              [permKey]: { ...r.permissions[permKey], granted: currentValue }
            }
          };
        });
        const saving = { ...prev.saving };
        saving[saveKey] = 'error';
        return {
          ...prev,
          matrix: rolledBackMatrix,
          saving
        };
      });
      setTimeout(() => {
        setMatrixState(prev => {
          const saving = { ...prev.saving };
          delete saving[saveKey];
          return { ...prev, saving };
        });
      }, 1500);
      triggerAlert(err.message || 'Failed to update access settings.', 'danger');
    }
  };

  const handleCreateRoleProfile = async (e) => {
    e.preventDefault();
    setSubmittingCustomRole(true);
    const roleKey = newRoleName.toLowerCase().replace(/\s+/g, '_').replace(/[^a-z0-9_]/g, '');
    try {
      const res = await fetch(`${API_BASE}/v1/roles`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${authToken}`
        },
        body: JSON.stringify({
          display_name: newRoleName,
          role_key: roleKey,
          description: newRoleDescription,
          color_hex: newRoleColor,
          clone_from_role_id: cloneFromRole || null,
          permissions: newRolePerms
        })
      });
      const data = await res.json();
      if (data.success) {
        triggerAlert(`Custom role "${newRoleName}" created successfully!`, 'success');
        setNewRoleName('');
        setNewRoleDescription('');
        setCloneFromRole('');
        setNewRolePerms([]);
        setShowRoleModal(false);
        fetchPermissionMatrix();
      } else {
        triggerAlert(data.error || 'Failed to build role profile.', 'danger');
      }
    } catch (err) {
      console.error(err);
      triggerAlert('Failed to compile role parameters.', 'danger');
    } finally {
      setSubmittingCustomRole(false);
    }
  };

  const handleDeleteRoleProfile = async (roleId) => {
    const role = matrixState.matrix.find(r => r.id === roleId);
    if (!role) return;
    if (!window.confirm(`Are you sure you want to deactivate and delete custom role "${role.display_name}"?`)) return;

    try {
      const res = await fetch(`${API_BASE}/v1/roles/${roleId}`, {
        method: 'DELETE',
        headers: { 'Authorization': `Bearer ${authToken}` }
      });
      const data = await res.json();
      if (data.success) {
        triggerAlert(`Role profile deleted successfully.`, 'success');
        fetchPermissionMatrix();
      } else {
        triggerAlert(data.error || 'Failed to delete role profile.', 'danger');
      }
    } catch (err) {
      console.error(err);
      triggerAlert('Failed to connect to user registry gate.', 'danger');
    }
  };

  const handleBulkDelete = async () => {
    if (selectedIds.length === 0) return;
    if (!window.confirm(`Are you sure you want to delete the ${selectedIds.length} selected users?`)) return;
    
    let deletedCount = 0;
    for (const uid of selectedIds) {
      try {
        const res = await fetch(`${API_BASE}/users/delete/${uid}`, {
          method: 'DELETE',
          headers: { 'Authorization': `Bearer ${authToken}` }
        });
        const data = await res.json();
        if (data.status === 'success') deletedCount++;
      } catch (err) {
        console.error(err);
      }
    }
    triggerAlert(`Successfully deleted ${deletedCount} users from NameNode block storage.`, 'success');
    setSelectedIds([]);
    fetchStudents();
    fetchTeachers();
    fetchAnalysts();
  };

  const toggleSelectUser = (id) => {
    setSelectedIds(prev => 
      prev.includes(id) ? prev.filter(item => item !== id) : [...prev, id]
    );
  };

  const handleSelectAll = (list) => {
    const listIds = list.map(item => item.id);
    const allSelected = listIds.every(id => selectedIds.includes(id));
    if (allSelected) {
      setSelectedIds(prev => prev.filter(id => !listIds.includes(id)));
    } else {
      setSelectedIds(prev => [...new Set([...prev, ...listIds])]);
    }
  };

  const handleUploadUserPhoto = async (targetUserId, file) => {
    if (!file) return;
    const formData = new FormData();
    formData.append('photo', file);

    try {
      const res = await fetch(`${API_BASE}/users/${targetUserId}/photo`, {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${authToken}` },
        body: formData
      });
      const data = await res.json();
      if (data.status === 'success') {
        triggerAlert('Profile photo updated in backend SQLite storage!', 'success');
        fetchStudents();
        fetchTeachers();
        fetchAnalysts();
      } else {
        triggerAlert(data.message, 'danger');
      }
    } catch (err) {
      console.error(err);
      triggerAlert('Failed to upload user profile photo.', 'danger');
    }
  };



  useEffect(() => {
    fetchStudents();
    fetchTeachers();
    fetchAnalysts();
    // eslint-disable-next-line
  }, []);

  // Filter lists based on global search
  useEffect(() => {
    const q = (globalSearch || '').toLowerCase();
    
    // Filter Students
    if (q.trim() === '') {
      setFilteredStudents(students);
    } else {
      setFilteredStudents(students.filter(s => 
        (s.name && s.name.toLowerCase().includes(q)) ||
        (s.student_id && s.student_id.toLowerCase().includes(q)) ||
        (s.email && s.email.toLowerCase().includes(q))
      ));
    }
  }, [globalSearch, students]);

  useEffect(() => {
    const q = (globalSearch || '').toLowerCase();
    
    // Filter Teachers
    if (q.trim() === '') {
      setFilteredTeachers(teachers);
    } else {
      setFilteredTeachers(teachers.filter(t => 
        (t.name && t.name.toLowerCase().includes(q)) ||
        (t.email && t.email.toLowerCase().includes(q))
      ));
    }
  }, [globalSearch, teachers]);

  useEffect(() => {
    const q = (globalSearch || '').toLowerCase();
    
    // Filter Analysts
    if (q.trim() === '') {
      setFilteredAnalysts(analysts);
    } else {
      setFilteredAnalysts(analysts.filter(a => 
        (a.name && a.name.toLowerCase().includes(q)) ||
        (a.department && a.department.toLowerCase().includes(q))
      ));
    }
  }, [globalSearch, analysts]);

  const fetchStudents = async () => {
    setLoadingStudents(true);
    try {
      const res = await fetch(`${API_BASE}/users/students`, {
        headers: { 'Authorization': `Bearer ${authToken}` }
      });
      const data = await res.json();
      if (data.status === 'success') {
        const mapped = data.students.map(s => ({
          ...s,
          student_id: s.student_id || `ST10${s.id}`,
          semester: s.semester || `Semester ${s.id % 4 + 1}`
        }));
        setStudents(mapped);
        setFilteredStudents(mapped);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoadingStudents(false);
    }
  };

  const fetchTeachers = async () => {
    setLoadingTeachers(true);
    try {
      const res = await fetch(`${API_BASE}/users/teachers`, {
        headers: { 'Authorization': `Bearer ${authToken}` }
      });
      const data = await res.json();
      if (data.status === 'success') {
        const mapped = data.teachers.map(t => ({
          ...t,
          employee_id: t.employee_id || `TCH-2026-${t.id}`
        }));
        setTeachers(mapped);
        setFilteredTeachers(mapped);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoadingTeachers(false);
    }
  };

  const fetchAnalysts = async () => {
    setLoadingAnalysts(true);
    try {
      const res = await fetch(`${API_BASE}/users/analysts`, {
        headers: { 'Authorization': `Bearer ${authToken}` }
      });
      const data = await res.json();
      if (data.status === 'success') {
        const mapped = data.analysts.map(a => ({
          ...a,
          analyst_id: a.analyst_id || `AN-2026-${a.id}`
        }));
        setAnalysts(mapped);
        setFilteredAnalysts(mapped);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoadingAnalysts(false);
    }
  };

  const getStudentMockProfile = (sId) => {
    let hash = 0;
    const str = sId || 'ST1000';
    for (let i = 0; i < str.length; i++) {
      hash = str.charCodeAt(i) + ((hash << 5) - hash);
    }
    const age = 19 + (Math.abs(hash) % 5);
    const gender = (Math.abs(hash) % 2 === 0) ? 'Male' : 'Female';
    const status = (Math.abs(hash) % 10 < 9) ? 'Active' : 'Inactive';
    const gpa = (2.2 + (Math.abs(hash) % 18) / 10).toFixed(2);
    const attendance = 65 + (Math.abs(hash) % 31);
    return { age, gender, status, gpa, attendance };
  };

  // eslint-disable-next-line no-unused-vars
  const getTeacherMockProfile = (tId) => {
    let hash = 0;
    const str = tId || 'TCH100';
    for (let i = 0; i < str.length; i++) {
      hash = str.charCodeAt(i) + ((hash << 5) - hash);
    }
    const subject = ['Advanced Analytics', 'Big Data Sharding', 'Spark Parallel Programming', 'Ensemble Decision Trees'][Math.abs(hash) % 4];
    const classes = ['SE-A, SE-B', 'CS-C', 'DS-A, DS-B', 'IT-B'][Math.abs(hash) % 4];
    return { subject, classes };
  };

  const handleCreateStudent = async (e) => {
    e.preventDefault();
    if (!studName || !studEmail || !studId || !studPass || !studGender || !studAge || !studDept || !studSem || studAttendance === '' || studGpa === '' || studLms === '' || studHours === '') {
      triggerAlert('Please complete all student information fields.', 'warning');
      return;
    }

    const nameRegex = /^[a-zA-Z\s.-]+$/;
    if (!nameRegex.test(studName)) {
      triggerAlert('Full Name should only contain alphabetic letters.', 'danger');
      return;
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(studEmail)) {
      triggerAlert('Please enter a valid email address.', 'danger');
      return;
    }

    if (studPass.length < 12) {
      triggerAlert('Password must be at least 12 characters long.', 'danger');
      return;
    }

    const ageVal = parseInt(studAge, 10);
    if (isNaN(ageVal) || ageVal < 15 || ageVal > 60) {
      triggerAlert('Age must be a valid integer between 15 and 60.', 'danger');
      return;
    }

    const attVal = parseInt(studAttendance, 10);
    if (isNaN(attVal) || attVal < 0 || attVal > 100) {
      triggerAlert('Attendance must be a valid integer between 0 and 100.', 'danger');
      return;
    }

    const gpaVal = parseFloat(studGpa);
    if (isNaN(gpaVal) || gpaVal < 0.0 || gpaVal > 4.0) {
      triggerAlert('GPA must be a valid decimal between 0.0 and 4.0.', 'danger');
      return;
    }

    const hoursVal = parseInt(studHours, 10);
    if (isNaN(hoursVal) || hoursVal < 0 || hoursVal > 168) {
      triggerAlert('Weekly study hours must be a valid integer between 0 and 168.', 'danger');
      return;
    }

    const lmsVal = parseInt(studLms, 10);
    if (isNaN(lmsVal) || lmsVal < 0) {
      triggerAlert('LMS Logins must be a non-negative integer.', 'danger');
      return;
    }

    setSubmittingStudent(true);
    try {
      const res = await fetch(`${API_BASE}/users/students`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${authToken}`
        },
        body: JSON.stringify({
          email: studEmail,
          password: studPass,
          name: studName,
          student_id: studId,
          gender: studGender,
          age: ageVal,
          department: studDept,
          semester: studSem,
          attendance: attVal,
          gpa: gpaVal,
          lms_logins: lmsVal,
          study_hours: hoursVal,
          status: studStatus
        })
      });
      const data = await res.json();
      if (data.status === 'success') {
        triggerAlert('Student onboarded successfully.', 'success');
        setStudName('');
        setStudEmail('');
        setStudId('');
        setStudPass('');
        setStudGender('Male');
        setStudAge(20);
        setStudAttendance(80);
        setStudGpa(3.0);
        setStudLms(50);
        setStudHours(12);
        setStudStatus('Active');
        setShowStudentDrawer(false);
        fetchStudents();
      } else {
        triggerAlert(data.message, 'danger');
      }
    } catch (err) {
      console.error(err);
      triggerAlert('Network error occurred onboarding student.', 'danger');
    } finally {
      setSubmittingStudent(false);
    }
  };

  const handleCreateTeacher = async (e) => {
    e.preventDefault();
    if (!teachName || !teachEmail || !teachId || !teachPass || !teachSubject || !teachClasses) {
      triggerAlert('Please complete all teacher information fields.', 'warning');
      return;
    }

    const nameRegex = /^[a-zA-Z\s.-]+$/;
    if (!nameRegex.test(teachName)) {
      triggerAlert('Teacher Full Name should only contain letters.', 'danger');
      return;
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(teachEmail)) {
      triggerAlert('Please enter a valid email address.', 'danger');
      return;
    }

    if (teachPass.length < 12) {
      triggerAlert('Password must be at least 12 characters long.', 'danger');
      return;
    }

    setSubmittingTeacher(true);
    try {
      const res = await fetch(`${API_BASE}/users/teachers`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${authToken}`
        },
        body: JSON.stringify({
          email: teachEmail,
          password: teachPass,
          name: teachName,
          department: teachDept,
          employee_id: teachId,
          subject: teachSubject,
          classes: teachClasses
        })
      });
      const data = await res.json();
      if (data.status === 'success') {
        triggerAlert('Teacher registered successfully.', 'success');
        setTeachName('');
        setTeachEmail('');
        setTeachId('');
        setTeachPass('');
        setTeachSubject('');
        setTeachClasses('');
        setShowTeacherDrawer(false);
        fetchTeachers();
      } else {
        triggerAlert(data.message, 'danger');
      }
    } catch (err) {
      console.error(err);
      triggerAlert('Network error creating teacher.', 'danger');
    } finally {
      setSubmittingTeacher(false);
    }
  };

  const handleCreateAnalyst = async (e) => {
    e.preventDefault();
    if (!analystName || !analystEmail || !analystId || !analystPass) {
      triggerAlert('Please complete all analyst information fields.', 'warning');
      return;
    }

    const nameRegex = /^[a-zA-Z\s.-]+$/;
    if (!nameRegex.test(analystName)) {
      triggerAlert('Full Name should only contain letters.', 'danger');
      return;
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(analystEmail)) {
      triggerAlert('Please enter a valid email address.', 'danger');
      return;
    }

    if (analystPass.length < 12) {
      triggerAlert('Password must be at least 12 characters long.', 'danger');
      return;
    }

    setSubmittingAnalyst(true);
    try {
      const res = await fetch(`${API_BASE}/users/analysts`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${authToken}`
        },
        body: JSON.stringify({
          email: analystEmail,
          password: analystPass,
          name: analystName,
          analyst_id: analystId,
          department: analystDept,
          status: analystStatus
        })
      });
      const data = await res.json();
      if (data.status === 'success') {
        triggerAlert(`Analyst ${analystName} onboarded successfully.`, 'success');
        setAnalystName('');
        setAnalystEmail('');
        setAnalystId('');
        setAnalystPass('');
        setAnalystStatus('Active');
        setShowAnalystDrawer(false);
        fetchAnalysts();
      } else {
        triggerAlert(data.message, 'danger');
      }
    } catch (err) {
      console.error(err);
      triggerAlert('Network error creating analyst.', 'danger');
    } finally {
      setSubmittingAnalyst(false);
    }
  };

  const handleToggleAnalyst = async (id, currentStatus) => {
    const nextStatus = currentStatus === 'Active' ? 'Inactive' : 'Active';
    const target = analysts.find(a => a.id === id);
    if (!target) return;
    try {
      const res = await fetch(`${API_BASE}/users/${target.user_id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${authToken}`
        },
        body: JSON.stringify({
          name: target.name,
          email: target.email,
          department: target.department,
          analyst_id: target.analyst_id,
          status: nextStatus
        })
      });
      const data = await res.json();
      if (data.status === 'success') {
        triggerAlert(`Analyst ${target.name} status updated to ${nextStatus}.`, 'success');
        fetchAnalysts();
      } else {
        triggerAlert(data.message, 'danger');
      }
    } catch (err) {
      console.error(err);
      triggerAlert('Failed to update analyst status.', 'danger');
    }
  };

  const handleUpdateStudent = async (e) => {
    e.preventDefault();
    if (!editStudName || !editStudEmail || !editStudId || !editStudGender || !editStudAge || !editStudDept || !editStudSem || editStudAttendance === '' || editStudGpa === '' || editStudLms === '' || editStudHours === '') {
      triggerAlert('Please complete all student information fields.', 'warning');
      return;
    }

    const nameRegex = /^[a-zA-Z\s.-]+$/;
    if (!nameRegex.test(editStudName)) {
      triggerAlert('Full Name should only contain letters.', 'danger');
      return;
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(editStudEmail)) {
      triggerAlert('Please enter a valid email address.', 'danger');
      return;
    }

    const ageVal = parseInt(editStudAge, 10);
    if (isNaN(ageVal) || ageVal < 15 || ageVal > 60) {
      triggerAlert('Age must be between 15 and 60.', 'danger');
      return;
    }

    const attVal = parseInt(editStudAttendance, 10);
    if (isNaN(attVal) || attVal < 0 || attVal > 100) {
      triggerAlert('Attendance must be between 0 and 100.', 'danger');
      return;
    }

    const gpaVal = parseFloat(editStudGpa);
    if (isNaN(gpaVal) || gpaVal < 0.0 || gpaVal > 4.0) {
      triggerAlert('GPA must be between 0.0 and 4.0.', 'danger');
      return;
    }

    const hoursVal = parseInt(editStudHours, 10);
    if (isNaN(hoursVal) || hoursVal < 0 || hoursVal > 168) {
      triggerAlert('Weekly study hours must be between 0 and 168.', 'danger');
      return;
    }

    const lmsVal = parseInt(editStudLms, 10);
    if (isNaN(lmsVal) || lmsVal < 0) {
      triggerAlert('LMS Logins must be a non-negative integer.', 'danger');
      return;
    }

    try {
      const res = await fetch(`${API_BASE}/users/${editingStudent.user_id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${authToken}`
        },
        body: JSON.stringify({
          name: editStudName,
          email: editStudEmail,
          department: editStudDept,
          student_id: editStudId,
          gender: editStudGender,
          age: ageVal,
          semester: editStudSem,
          attendance: attVal,
          gpa: gpaVal,
          lms_logins: lmsVal,
          study_hours: hoursVal,
          status: editStudStatus
        })
      });
      const data = await res.json();
      if (data.status === 'success') {
        triggerAlert(`Student ${editStudName} profile updated successfully.`, 'success');
        setEditingStudent(null);
        fetchStudents();
      } else {
        triggerAlert(data.message, 'danger');
      }
    } catch (err) {
      console.error(err);
      triggerAlert('Failed to update student profile.', 'danger');
    }
  };

  const handleUpdateTeacher = async (e) => {
    e.preventDefault();
    if (!editTeachName || !editTeachEmail || !editTeachId || !editTeachSubject || !editTeachClasses) {
      triggerAlert('Please complete all teacher information fields.', 'warning');
      return;
    }

    const nameRegex = /^[a-zA-Z\s.-]+$/;
    if (!nameRegex.test(editTeachName)) {
      triggerAlert('Teacher Full Name should only contain letters.', 'danger');
      return;
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(editTeachEmail)) {
      triggerAlert('Please enter a valid email address.', 'danger');
      return;
    }

    try {
      const res = await fetch(`${API_BASE}/users/${editingTeacher.user_id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${authToken}`
        },
        body: JSON.stringify({
          name: editTeachName,
          email: editTeachEmail,
          department: editTeachDept,
          employee_id: editTeachId,
          subject: editTeachSubject,
          classes: editTeachClasses
        })
      });
      const data = await res.json();
      if (data.status === 'success') {
        triggerAlert(`Teacher ${editTeachName} profile updated successfully.`, 'success');
        setEditingTeacher(null);
        fetchTeachers();
      } else {
        triggerAlert(data.message, 'danger');
      }
    } catch (err) {
      console.error(err);
      triggerAlert('Failed to update teacher profile.', 'danger');
    }
  };

  const handleUpdateAnalyst = async (e) => {
    e.preventDefault();
    if (!editAnalystName || !editAnalystEmail || !editAnalystId) {
      triggerAlert('Please complete all analyst information fields.', 'warning');
      return;
    }

    const nameRegex = /^[a-zA-Z\s.-]+$/;
    if (!nameRegex.test(editAnalystName)) {
      triggerAlert('Analyst Full Name should only contain letters.', 'danger');
      return;
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(editAnalystEmail)) {
      triggerAlert('Please enter a valid email address.', 'danger');
      return;
    }

    try {
      const res = await fetch(`${API_BASE}/users/${editingAnalyst.user_id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${authToken}`
        },
        body: JSON.stringify({
          name: editAnalystName,
          email: editAnalystEmail,
          department: editAnalystDept,
          analyst_id: editAnalystId,
          status: editAnalystStatus
        })
      });
      const data = await res.json();
      if (data.status === 'success') {
        triggerAlert(`Analyst ${editAnalystName} profile updated successfully.`, 'success');
        setEditingAnalyst(null);
        fetchAnalysts();
      } else {
        triggerAlert(data.message, 'danger');
      }
    } catch (err) {
      console.error(err);
      triggerAlert('Failed to update analyst profile.', 'danger');
    }
  };

  const handleExportStudents = () => {
    const headers = ['Student ID', 'Name', 'Gender', 'Age', 'Department', 'Semester', 'GPA', 'Attendance %', 'Status'];
    const rows = filteredStudents.map(s => {
      const p = getStudentMockProfile(s.student_id);
      return [s.student_id, s.name, p.gender, p.age, s.department, s.semester, p.gpa, p.attendance, p.status];
    });

    const csvContent = "data:text/csv;charset=utf-8," 
      + [headers.join(','), ...rows.map(e => e.join(','))].join('\n');
    
    const link = document.createElement("a");
    link.setAttribute("href", encodeURI(csvContent));
    link.setAttribute("download", `student_roster_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleBulkCSVImport = (e) => {
    const file = e.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async (event) => {
      const text = event.target.result;
      const lines = text.split('\n');
      const newStudents = [];
      
      // Parse CSV: ID, Name, Gender, Age, Department, Semester, Attendance, GPA, Email
      for (let i = 1; i < lines.length; i++) {
        const line = lines[i].trim();
        if (line === '') continue;
        const cols = line.split(',');
        if (cols.length >= 6) {
          newStudents.push({
            student_id: cols[0].replace(/"/g, ''),
            name: cols[1].replace(/"/g, ''),
            gender: cols[2]?.replace(/"/g, '') || 'Female',
            age: parseInt(cols[3]) || 21,
            department: cols[4].replace(/"/g, ''),
            semester: cols[5].replace(/"/g, ''),
            attendance: parseInt(cols[6]) || 85,
            gpa: parseFloat(cols[7]) || 3.2,
            email: cols[8]?.replace(/"/g, '') || `${cols[0]}@edupredict.com`,
            password: cols[9]?.replace(/"/g, '') || ''
          });
        }
      }

      if (newStudents.length > 0) {
        let successCount = 0;
        let failCount = 0;
        for (const s of newStudents) {
          try {
            const res = await fetch(`${API_BASE}/users/students`, {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${authToken}`
              },
              body: JSON.stringify(s)
            });
            const data = await res.json();
            if (data.status === 'success') {
              successCount++;
            } else {
              failCount++;
            }
          } catch (err) {
            failCount++;
          }
        }
        triggerAlert(`Bulk import completed: ${successCount} profiles saved, ${failCount} failed.`, successCount > 0 ? 'success' : 'danger');
        fetchStudents();
      } else {
        triggerAlert('Failed to parse CSV. Ensure correct comma-separated column mapping.', 'danger');
      }
    };
    reader.readAsText(file);
  };

  return (
    <div className="fade-in">
      {/* Tab Navigation header */}
      <header style={{ marginBottom: '32px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '16px' }}>
        <div>
          <h2 style={{ fontSize: '1.8rem', fontWeight: '800', color: 'var(--text-main)', letterSpacing: '-0.03em' }}>User Directories Management</h2>
          <p style={{ color: 'var(--text-muted)', marginTop: '4px', fontWeight: '500', fontSize: '0.92rem' }}>Provision credentials, monitor roster status and manage students, faculty, or analytical agents.</p>
        </div>
        <div style={{ display: 'flex', gap: '12px' }}>
          {subTab === 'students' && (
            <>
              <label className="custom-button secondary" style={{ cursor: 'pointer', margin: 0, display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
                📥 Bulk Import (CSV)
                <input type="file" accept=".csv" onChange={handleBulkCSVImport} style={{ display: 'none' }} />
              </label>
              <button className="custom-button secondary" onClick={handleExportStudents}>📤 Export CSV</button>
              <button className="custom-button" onClick={() => setShowStudentDrawer(true)}>➕ Onboard Student</button>
            </>
          )}
          {subTab === 'teachers' && (
            <button className="custom-button" onClick={() => setShowTeacherDrawer(true)}>➕ Onboard Teacher</button>
          )}
          {subTab === 'analysts' && (
            <button className="custom-button" onClick={() => setShowAnalystDrawer(true)}>➕ Onboard Analyst</button>
          )}
          {subTab === 'exams' && (
            <button className="custom-button" onClick={() => setShowScheduleModal(true)}>➕ Schedule Exam Slot</button>
          )}
        </div>
      </header>

      {/* Sub tabs switches */}
      <div style={{ display: 'flex', gap: '10px', marginBottom: '24px', borderBottom: '1px solid var(--border-color)', paddingBottom: '12px' }}>
        {['students', 'teachers', 'analysts', 'permissions', 'exams'].map(tab => (
          <button
            key={tab}
            onClick={() => setSubTab(tab)}
            style={{
              padding: '10px 20px',
              fontSize: '0.86rem',
              fontWeight: '700',
              borderRadius: '20px',
              border: '1px solid',
              borderColor: subTab === tab ? 'var(--primary)' : 'transparent',
              backgroundColor: subTab === tab ? 'var(--primary-glow)' : 'transparent',
              color: subTab === tab ? 'var(--primary)' : 'var(--text-dark)',
              cursor: 'pointer',
              textTransform: 'capitalize',
              transition: 'var(--transition-smooth)'
            }}
          >
            Manage {tab}
          </button>
        ))}
      </div>

      {selectedIds.length > 0 && (
        <div style={{
          display: 'flex', justifyContent: 'space-between', alignItems: 'center',
          backgroundColor: 'var(--danger-glow)', border: '1px solid var(--danger)',
          borderRadius: '12px', padding: '12px 20px', marginBottom: '20px',
          animation: 'slideDown var(--transition-smooth)'
        }}>
          <span style={{ fontSize: '0.86rem', fontWeight: '750', color: 'var(--danger)' }}>
            ⚠️ Bulk Action Mode: {selectedIds.length} users selected.
          </span>
          <div style={{ display: 'flex', gap: '10px' }}>
            <button
              onClick={() => setSelectedIds([])}
              className="custom-button secondary"
              style={{ padding: '6px 14px', fontSize: '0.78rem', borderColor: 'var(--border-color)', color: 'var(--text-dark)', cursor: 'pointer' }}
            >
              Deselect All
            </button>
            <button
              onClick={handleBulkDelete}
              className="custom-button"
              style={{ padding: '6px 14px', fontSize: '0.78rem', backgroundColor: 'var(--danger)', borderColor: 'var(--danger)', cursor: 'pointer' }}
            >
              🚨 Delete Selected
            </button>
          </div>
        </div>
      )}

      {/* Roster View Panels */}
      {subTab === 'students' && (
        <div className="dashboard-card" style={{ padding: '24px' }}>
          {loadingStudents ? (
            <p style={{ textAlign: 'center', padding: '40px', color: 'var(--text-dark)', fontWeight: '600' }}>Querying HDFS block directories...</p>
          ) : filteredStudents.length === 0 ? (
            <p style={{ textAlign: 'center', padding: '40px', color: 'var(--text-dark)', fontWeight: '600' }}>No matching student profiles found.</p>
          ) : (
            <div className="table-container">
              <table className="custom-table">
                <thead>
                  <tr>
                    <th style={{ width: '40px' }}>
                      <input
                        type="checkbox"
                        checked={filteredStudents.length > 0 && filteredStudents.every(s => selectedIds.includes(s.id))}
                        onChange={() => handleSelectAll(filteredStudents)}
                        style={{ transform: 'scale(1.15)', cursor: 'pointer', accentColor: 'var(--primary)' }}
                      />
                    </th>
                    <th>Student ID</th>
                    <th>Full Name</th>
                    <th>Gender</th>
                    <th>Age</th>
                    <th>Department</th>
                    <th>Semester</th>
                    <th>Attendance %</th>
                    <th>GPA</th>
                    <th>Status</th>
                    <th style={{ textAlign: 'right' }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredStudents.map((s, idx) => {
                    return (
                      <tr key={idx}>
                        <td>
                          <input
                            type="checkbox"
                            checked={selectedIds.includes(s.id)}
                            onChange={() => toggleSelectUser(s.id)}
                            style={{ transform: 'scale(1.15)', cursor: 'pointer', accentColor: 'var(--primary)' }}
                          />
                        </td>
                        <td style={{ color: 'var(--primary)', fontWeight: '500' }}>{s.student_id}</td>
                        <td>{s.name}</td>
                        <td>{s.gender}</td>
                        <td>{s.age}</td>
                        <td>{s.department}</td>
                        <td>
                          <span className="badge warning" style={{ fontSize: '0.74rem' }}>{s.semester}</span>
                        </td>
                        <td style={{ color: s.attendance < 75 ? 'var(--danger)' : 'var(--primary)', fontWeight: '500' }}>
                          {s.attendance}%
                        </td>
                        <td style={{ fontWeight: '500' }}>{s.gpa}</td>
                        <td>
                          <span className={`badge ${s.status === 'Active' ? 'success' : 'secondary'}`}>
                            {s.status}
                          </span>
                        </td>
                        <td style={{ textAlign: 'right' }}>
                          <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end' }}>
                            <button
                              onClick={() => setEditingStudent(s)}
                              style={{
                                background: 'transparent',
                                border: '1px solid var(--border-color)',
                                color: 'var(--primary)',
                                padding: '5px 12px',
                                fontSize: '0.74rem',
                                fontWeight: '750',
                                borderRadius: '12px',
                                cursor: 'pointer',
                                transition: 'var(--transition-smooth)'
                              }}
                            >
                              ✏️ Edit
                            </button>
                            <button
                              onClick={() => {
                                setShowUserLogModal(s);
                                fetchUserLogs(s.email);
                              }}
                              style={{
                                background: 'transparent',
                                border: '1px solid var(--border-color)',
                                color: 'var(--text-dark)',
                                padding: '5px 12px',
                                fontSize: '0.74rem',
                                fontWeight: '750',
                                borderRadius: '12px',
                                cursor: 'pointer',
                                transition: 'var(--transition-smooth)'
                              }}
                            >
                              📋 Logs
                            </button>
                            <button
                              onClick={() => handleImpersonateUser(s, 'student')}
                              style={{
                                background: 'transparent',
                                border: '1px solid var(--border-color)',
                                color: 'var(--primary)',
                                padding: '5px 12px',
                                fontSize: '0.74rem',
                                fontWeight: '750',
                                borderRadius: '12px',
                                cursor: 'pointer',
                                transition: 'var(--transition-smooth)'
                              }}
                            >
                              🕵️ View As
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {subTab === 'teachers' && (
        <div className="dashboard-card" style={{ padding: '24px' }}>
          <h3 style={{ fontSize: '1.05rem', fontWeight: '800', marginBottom: '16px', color: 'var(--text-main)' }}>Active Faculty Registry</h3>
          {loadingTeachers ? (
            <p style={{ textAlign: 'center', padding: '40px', color: 'var(--text-dark)', fontWeight: '600' }}>Reading database directories...</p>
          ) : filteredTeachers.length === 0 ? (
            <p style={{ textAlign: 'center', padding: '40px', color: 'var(--text-dark)', fontWeight: '600' }}>No teacher accounts registered.</p>
          ) : (
            <div className="table-container">
              <table className="custom-table" style={{ fontSize: '0.82rem' }}>
                <thead>
                  <tr>
                    <th>Teacher ID</th>
                    <th>Full Name</th>
                    <th>Email</th>
                    <th>Subject Spec</th>
                    <th>Assigned Rooms</th>
                    <th>Status</th>
                    <th style={{ textAlign: 'right' }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredTeachers.map((t, idx) => {
                    return (
                      <tr key={idx}>
                        <td style={{ fontWeight: '800', color: 'var(--primary)' }}>{t.employee_id}</td>
                        <td style={{ fontWeight: '800' }}>{t.name}</td>
                        <td style={{ color: 'var(--text-muted)' }}>{t.email}</td>
                        <td style={{ fontWeight: '700', color: 'var(--primary)' }}>{t.subject}</td>
                        <td style={{ fontWeight: '600' }}>{t.classes}</td>
                        <td><span className="badge success">Active</span></td>
                        <td style={{ textAlign: 'right' }}>
                          <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end' }}>
                            <button
                              onClick={() => setEditingTeacher(t)}
                              style={{
                                background: 'transparent',
                                border: '1px solid var(--border-color)',
                                color: 'var(--primary)',
                                padding: '5px 12px',
                                fontSize: '0.74rem',
                                fontWeight: '750',
                                borderRadius: '12px',
                                cursor: 'pointer',
                                transition: 'var(--transition-smooth)'
                              }}
                            >
                              ✏️ Edit
                            </button>
                            <button
                              onClick={() => handleImpersonateUser(t, 'faculty_teacher')}
                              style={{
                                background: 'transparent',
                                border: '1px solid var(--border-color)',
                                color: 'var(--primary)',
                                padding: '5px 12px',
                                fontSize: '0.74rem',
                                fontWeight: '750',
                                borderRadius: '12px',
                                cursor: 'pointer',
                                transition: 'var(--transition-smooth)'
                              }}
                            >
                              🕵️ View As
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {subTab === 'analysts' && (
        <div className="dashboard-card" style={{ padding: '24px' }}>
          <h3 style={{ fontSize: '1.05rem', fontWeight: '800', marginBottom: '16px', color: 'var(--text-main)' }}>Analyst Team Roster</h3>
          <p style={{ fontSize: '0.82rem', color: 'var(--text-muted)', marginBottom: '20px', fontWeight: '500' }}>Analysts have read-only diagnostic permissions and report generation limits.</p>
          <div className="table-container">
            <table className="custom-table">
              <thead>
                <tr>
                  <th>Analyst ID</th>
                  <th>Full Name</th>
                  <th>Department Scope</th>
                  <th>Access Permission</th>
                  <th>Status</th>
                  <th style={{ textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredAnalysts.map((a, idx) => (
                  <tr key={idx}>
                    <td style={{ fontWeight: '800', color: 'var(--primary)' }}>{a.analyst_id}</td>
                    <td style={{ fontWeight: '750' }}>{a.name}</td>
                    <td style={{ fontWeight: '700' }}>{a.department}</td>
                    <td><span className="badge primary" style={{ fontSize: '0.74rem' }}>Read-Only Reports</span></td>
                    <td>
                      <span className={`badge ${a.status === 'Active' ? 'success' : 'secondary'}`}>
                        {a.status}
                      </span>
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end' }}>
                        <button
                          onClick={() => setEditingAnalyst(a)}
                          style={{
                            background: 'transparent',
                            border: '1px solid var(--border-color)',
                            color: 'var(--primary)',
                            padding: '5px 12px',
                            fontSize: '0.74rem',
                            fontWeight: '750',
                            borderRadius: '12px',
                            cursor: 'pointer',
                            transition: 'var(--transition-smooth)'
                          }}
                        >
                          ✏️ Edit
                        </button>
                        <button
                          onClick={() => handleToggleAnalyst(a.id, a.status)}
                          style={{
                            background: 'transparent',
                            border: '1px solid var(--border-color)',
                            color: 'var(--text-muted)',
                            padding: '5px 12px',
                            fontSize: '0.74rem',
                            fontWeight: '750',
                            borderRadius: '12px',
                            cursor: 'pointer',
                            transition: 'var(--transition-smooth)'
                          }}
                        >
                          {a.status === 'Active' ? 'Deactivate' : 'Activate'}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Role & Access Permission Matrix Tab Panel */}
      {subTab === 'permissions' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '24px', margin: '24px 0' }}>
          <div className="dashboard-card" style={{ padding: '24px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px', flexWrap: 'wrap', gap: '12px' }}>
              <div>
                <h3 style={{ fontSize: '1.05rem', fontWeight: '800', color: 'var(--text-main)' }}>Role & Access Permission Matrix</h3>
                <p style={{ fontSize: '0.82rem', color: 'var(--text-muted)', marginTop: '2px', fontWeight: '500' }}>
                  Manage read and write permissions dynamically across active user roles.
                </p>
              </div>
              <div style={{ display: 'flex', gap: '12px' }}>
                <button className="custom-button secondary" onClick={() => { fetchPermissionAudit(); setMatrixState(prev => ({ ...prev, showAudit: !prev.showAudit })); }}>
                  {matrixState.showAudit ? '👁️ Hide Audit Trail Logs' : '📜 View Security Audit Trail'}
                </button>
                <button className="custom-button" onClick={() => setShowRoleModal(true)}>
                  ➕ Create Custom Role Profile
                </button>
              </div>
            </div>
            
            {matrixState.loading ? (
              <div style={{ textAlign: 'center', padding: '40px', color: 'var(--text-muted)' }}>Querying access permission blocks...</div>
            ) : (
              <div className="table-container">
                <table className="custom-table">
                  <thead>
                    <tr>
                      <th style={{ width: '220px' }}>Role Profile</th>
                      <th style={{ textAlign: 'center' }}>Read Academic Records</th>
                      <th style={{ textAlign: 'center' }}>Read System Logs</th>
                      <th style={{ textAlign: 'center', color: '#ea580c' }}> must_warning Write Dataset Staging</th>
                      <th style={{ textAlign: 'center', color: '#dc2626' }}>🛡️ Train ML Models</th>
                      <th style={{ textAlign: 'center', color: '#dc2626' }}>🛡️ Manage Users</th>
                    </tr>
                  </thead>
                  <tbody>
                    {matrixState.matrix.map((row) => (
                      <tr key={row.id}>
                        <td>
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                              <span style={{ display: 'inline-block', width: '10px', height: '10px', borderRadius: '50%', backgroundColor: row.color_hex || '#888780' }}></span>
                              <strong style={{ color: 'var(--text-main)', fontSize: '0.86rem' }}>{row.display_name}</strong>
                              {row.is_system_role === 1 && (
                                <span className="badge secondary" style={{ fontSize: '0.62rem', padding: '2px 6px' }}>System</span>
                              )}
                            </div>
                            {row.is_system_role === 0 && (
                              <button
                                type="button"
                                onClick={() => handleDeleteRoleProfile(row.id)}
                                className="custom-button secondary"
                                style={{ padding: '2px 6px', fontSize: '0.68rem', borderColor: 'var(--danger-glow)', color: 'var(--danger)' }}
                              >
                                🗑️ Delete
                              </button>
                            )}
                          </div>
                          {row.description && (
                            <span style={{ fontSize: '0.74rem', color: 'var(--text-muted)', display: 'block', marginTop: '4px', fontWeight: '500' }}>
                              {row.description}
                            </span>
                          )}
                        </td>
                        {(() => {
                          const getPermIdByKey = (key) => {
                            const perm = matrixState.permissions.find(p => p.permission_key === key);
                            return perm ? perm.id : null;
                          };
                          const renderPermCheckbox = (permKey) => {
                            const permId = getPermIdByKey(permKey);
                            if (!permId) return <td style={{ textAlign: 'center' }}>-</td>;
                            const isGranted = row.permissions[permKey]?.granted || false;
                            const status = matrixState.saving[`${row.id}-${permId}`];
                            
                            return (
                              <td style={{ textAlign: 'center', verticalAlign: 'middle' }}>
                                <div style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: '24px', height: '24px' }}>
                                  {status === 'pending' ? (
                                    <span className="spin" style={{ fontSize: '0.8rem', color: 'var(--primary)' }}>🔄</span>
                                  ) : status === 'saved' ? (
                                    <span style={{ fontSize: '0.9rem', color: 'var(--success)', fontWeight: 'bold' }}>✓</span>
                                  ) : status === 'error' ? (
                                    <span style={{ fontSize: '0.9rem', color: 'var(--danger)', fontWeight: 'bold' }}>✕</span>
                                  ) : (
                                    <input
                                      type="checkbox"
                                      checked={isGranted}
                                      onChange={() => togglePermission(row.id, permId, permKey, isGranted)}
                                      disabled={row.role_key === 'super_admin'}
                                      style={{ transform: 'scale(1.15)', accentColor: 'var(--primary)', cursor: 'pointer' }}
                                    />
                                  )}
                                </div>
                              </td>
                            );
                          };
                          return (
                            <>
                              {renderPermCheckbox('read_academic_records')}
                              {renderPermCheckbox('read_system_logs')}
                              {renderPermCheckbox('write_dataset_staging')}
                              {renderPermCheckbox('train_ml_models')}
                              {renderPermCheckbox('manage_users')}
                            </>
                          );
                        })()}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Optional Audit Trail Table */}
          {matrixState.showAudit && (
            <div className="dashboard-card" style={{ padding: '24px' }}>
              <h3 style={{ fontSize: '1.05rem', fontWeight: '800', marginBottom: '16px', color: 'var(--text-main)', borderBottom: '1px solid var(--border-color)', paddingBottom: '10px' }}>
                📜 Security Authorization Audit Trail
              </h3>
              <div className="table-container">
                <table className="custom-table" style={{ fontSize: '0.82rem' }}>
                  <thead>
                    <tr>
                      <th>Timestamp</th>
                      <th>Actor (Admin)</th>
                      <th>Role Profile</th>
                      <th>Permission</th>
                      <th>Action Type</th>
                      <th>Reason / Logs Details</th>
                      <th>Origin IP</th>
                    </tr>
                  </thead>
                  <tbody>
                    {matrixState.auditLog.length === 0 ? (
                      <tr>
                        <td colSpan="7" style={{ textAlign: 'center', color: 'var(--text-muted)' }}>No audit events logged yet.</td>
                      </tr>
                    ) : (
                      matrixState.auditLog.map((log) => (
                        <tr key={log.id}>
                          <td>{new Date(log.changed_at).toLocaleString()}</td>
                          <td><strong>{log.changed_by}</strong></td>
                          <td>{log.role_name || 'N/A'}</td>
                          <td style={{ color: 'var(--primary)', fontWeight: '600' }}>{log.permission_name || 'All'}</td>
                          <td>
                            <span className={`badge ${log.action === 'granted' ? 'success' : log.action === 'revoked' ? 'danger' : 'warning'}`}>
                              {log.action}
                            </span>
                          </td>
                          <td>{log.change_reason || 'N/A'}</td>
                          <td><code>{log.ip_address}</code></td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Exams Management Workspace */}
      {subTab === 'exams' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '24px', margin: '24px 0' }}>
          
          {/* Active Schedules list */}
          <div className="dashboard-card" style={{ padding: '24px' }}>
            <h3 style={{ fontSize: '1.05rem', fontWeight: '800', marginBottom: '16px', color: 'var(--text-main)', borderBottom: '1px solid var(--border-color)', paddingBottom: '10px' }}>Exam Registry Schedules</h3>
            
            {loadingExams ? (
              <div style={{ textAlign: 'center', padding: '40px', color: 'var(--text-muted)' }}>Querying exam registries...</div>
            ) : examsList.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '40px', color: 'var(--text-muted)' }}>No exams scheduled. Click "Schedule Exam Slot" to assign slots.</div>
            ) : (
              <div className="table-container">
                <table className="custom-table">
                  <thead>
                    <tr>
                      <th>Course</th>
                      <th>Date</th>
                      <th>Time Slot</th>
                      <th>Room</th>
                      <th>Invigilator</th>
                      <th style={{ textAlign: 'center' }}>Seated</th>
                      <th style={{ textAlign: 'right' }}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {examsList.map((ex, i) => (
                      <tr key={i}>
                        <td style={{ fontWeight: '800', color: 'var(--primary)' }}>
                          {ex.course_code}
                          <br/>
                          <span style={{ fontSize: '0.74rem', color: 'var(--text-muted)', fontWeight: '500' }}>{ex.course_name}</span>
                        </td>
                        <td style={{ fontWeight: '600' }}>{ex.exam_date}</td>
                        <td style={{ fontWeight: '500' }}>{ex.start_time} - {ex.end_time}</td>
                        <td style={{ fontWeight: '750' }}>{ex.room_allocated}</td>
                        <td style={{ fontWeight: '600' }}>{ex.invigilator_name || 'Unassigned'}</td>
                        <td style={{ textAlign: 'center' }}>
                          <span className="badge success" style={{ fontSize: '0.74rem', padding: '4px 10px' }}>
                            {ex.seating_count} Seated
                          </span>
                        </td>
                        <td style={{ textAlign: 'right' }}>
                          <button
                            type="button"
                            onClick={() => {
                              setViewSeatingExam(ex);
                              fetchExamSeatingPlan(ex.id);
                            }}
                            className="custom-button secondary"
                            style={{ padding: '6px 12px', fontSize: '0.74rem' }}
                          >
                            📋 Seating Chart
                          </button>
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

      {/* Exam Scheduling Modal Form */}
      {showScheduleModal && (
        <div style={{
          position: 'fixed', top: 0, left: 0, width: '100vw', height: '100vh',
          backgroundColor: 'rgba(15, 23, 42, 0.4)', backdropFilter: 'blur(4px)',
          display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 2000
        }}>
          <div className="dashboard-card animate-scale-up" style={{ width: '460px', maxHeight: '90vh', display: 'flex', flexDirection: 'column', padding: '24px', backgroundColor: 'var(--surface-color)', boxShadow: 'var(--shadow-large)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid var(--border-color)', paddingBottom: '12px', marginBottom: '16px' }}>
              <h3 style={{ fontSize: '1.1rem', fontWeight: '800', color: 'var(--text-main)', margin: 0 }}>
                ⚡ Exam Scheduling Engine
              </h3>
              <button type="button" onClick={() => setShowScheduleModal(false)} style={{ background: 'none', border: 'none', fontSize: '1.3rem', color: 'var(--text-muted)', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>✕</button>
            </div>

            <form onSubmit={async (e) => {
              e.preventDefault();
              setSubmittingExam(true);
              try {
                const success = await handleCreateExamSchedule(e);
                if (success !== false) {
                  setShowScheduleModal(false);
                }
              } catch (err) {
                console.error(err);
              } finally {
                setSubmittingExam(false);
              }
            }} style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '16px', paddingRight: '4px' }}>
              
              <div className="input-group" style={{ marginBottom: 0 }}>
                <label className="input-label" style={{ fontSize: '0.74rem' }}>Target Course</label>
                <select value={examCourse} onChange={e => setExamCourse(e.target.value)} className="custom-input" style={{ fontSize: '0.82rem', padding: '8px' }}>
                  {activeCourses.map(c => (
                    <option key={c.course_code} value={c.course_code}>{c.course_code}: {c.course_name}</option>
                  ))}
                </select>
              </div>

              <div className="input-group" style={{ marginBottom: 0 }}>
                <label className="input-label" style={{ fontSize: '0.74rem' }}>Semester Session</label>
                <select value={examSemester} onChange={e => setExamSemester(e.target.value)} className="custom-input" style={{ fontSize: '0.82rem', padding: '8px' }}>
                  {activeSemesters.map(s => (
                    <option key={s.semester_id} value={s.semester_id}>{s.label}</option>
                  ))}
                </select>
              </div>

              <div className="input-group" style={{ marginBottom: 0 }}>
                <label className="input-label" style={{ fontSize: '0.74rem' }}>Exam Date</label>
                <input type="date" value={examDate} onChange={e => setExamDate(e.target.value)} className="custom-input" style={{ fontSize: '0.82rem', padding: '8px' }} required />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                <div className="input-group" style={{ marginBottom: 0 }}>
                  <label className="input-label" style={{ fontSize: '0.74rem' }}>Start Time</label>
                  <input type="text" placeholder="09:00" value={examStartTime} onChange={e => setExamStartTime(e.target.value)} className="custom-input" style={{ fontSize: '0.82rem', padding: '8px' }} required />
                </div>
                <div className="input-group" style={{ marginBottom: 0 }}>
                  <label className="input-label" style={{ fontSize: '0.74rem' }}>End Time</label>
                  <input type="text" placeholder="12:00" value={examEndTime} onChange={e => setExamEndTime(e.target.value)} className="custom-input" style={{ fontSize: '0.82rem', padding: '8px' }} required />
                </div>
              </div>

              <div className="input-group" style={{ marginBottom: 0 }}>
                <label className="input-label" style={{ fontSize: '0.74rem' }}>Allocated Room/Hall</label>
                <input type="text" placeholder="e.g. Exam Hall A" value={examRoom} onChange={e => setExamRoom(e.target.value)} className="custom-input" style={{ fontSize: '0.82rem', padding: '8px' }} required />
              </div>

              <div className="input-group" style={{ marginBottom: 0 }}>
                <label className="input-label" style={{ fontSize: '0.74rem' }}>Invigilator Instructor</label>
                <select value={examInvigilator} onChange={e => setExamInvigilator(e.target.value)} className="custom-input" style={{ fontSize: '0.82rem', padding: '8px' }}>
                  {teachers.map(t => (
                    <option key={t.id} value={t.id}>{t.name} ({t.department})</option>
                  ))}
                </select>
              </div>

              <div className="input-group" style={{ marginBottom: 0 }}>
                <label className="input-label" style={{ fontSize: '0.74rem' }}>Seating Sorting Mode</label>
                <select value={examShuffle} onChange={e => setExamShuffle(e.target.value)} className="custom-input" style={{ fontSize: '0.82rem', padding: '8px' }}>
                  <option value="sequence">FIFO Roll Sequence</option>
                  <option value="shuffle">Randomized Shuffle</option>
                </select>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px', marginTop: '12px', borderTop: '1px solid var(--border-color)', paddingTop: '16px' }}>
                <button type="button" className="custom-button secondary" onClick={() => setShowScheduleModal(false)}>
                  Cancel
                </button>
                <button type="submit" className="custom-button" disabled={submittingExam}>
                  {submittingExam ? 'Scheduling...' : '⚡ Generate Seating & Schedule'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Seating Plan Dialog */}
      {viewSeatingExam && (
        <div style={{
          position: 'fixed', top: 0, left: 0, width: '100vw', height: '100vh',
          backgroundColor: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(4px)',
          display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 2000
        }}>
          <div className="dashboard-card" style={{ width: '600px', maxHeight: '85vh', display: 'flex', flexDirection: 'column', padding: '24px', backgroundColor: 'var(--surface-color)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid var(--border-color)', paddingBottom: '12px', marginBottom: '16px' }}>
              <div>
                <h3 style={{ fontSize: '1.1rem', fontWeight: '800', color: 'var(--text-main)', margin: 0 }}>
                  Seating Chart: {viewSeatingExam.course_code}
                </h3>
                <p style={{ fontSize: '0.78rem', color: 'var(--text-muted)', margin: '4px 0 0 0' }}>
                  {viewSeatingExam.exam_date} | {viewSeatingExam.start_time} - {viewSeatingExam.end_time} | {viewSeatingExam.room_allocated}
                </p>
              </div>
              <button type="button" onClick={() => setViewSeatingExam(null)} style={{ background: 'none', border: 'none', fontSize: '1.2rem', color: 'var(--text-muted)', cursor: 'pointer' }}>✕</button>
            </div>

            <div style={{ flex: 1, overflowY: 'auto', marginBottom: '16px' }}>
              {loadingSeating ? (
                <div style={{ textAlign: 'center', padding: '30px', color: 'var(--text-muted)' }}>Generating chart...</div>
              ) : examSeatingPlan.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '30px', color: 'var(--text-muted)' }}>No student seats allocated for this exam slot.</div>
              ) : (
                <table className="custom-table" style={{ fontSize: '0.8rem' }}>
                  <thead>
                    <tr>
                      <th>Seat Code</th>
                      <th>Student ID</th>
                      <th>Student Full Name</th>
                      <th>Program Major</th>
                    </tr>
                  </thead>
                  <tbody>
                    {examSeatingPlan.map((s, idx) => (
                      <tr key={idx}>
                        <td style={{ fontWeight: '800', color: 'var(--primary)' }}>{s.seat_number}</td>
                        <td style={{ fontWeight: '700' }}>{s.student_id}</td>
                        <td>{s.student_name}</td>
                        <td>{s.department}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
              <button type="button" className="custom-button secondary" onClick={() => setViewSeatingExam(null)}>Close</button>
              <button type="button" className="custom-button" onClick={() => window.print()}>🖨️ Print Seating Chart</button>
            </div>
          </div>
        </div>
      )}

      {/* Slide-out Student Onboarding Drawer */}
      {showStudentDrawer && (
        <div style={{
          position: 'fixed', top: 0, right: 0, width: '430px', height: '100vh',
          backgroundColor: 'var(--surface-color)', borderLeft: '1px solid var(--border-color)',
          boxShadow: 'var(--shadow-medium)', zIndex: 1500,
          display: 'flex', flexDirection: 'column', animation: 'slideLeft 0.25s cubic-bezier(0.4, 0, 0.2, 1)'
        }}>
          <div style={{ padding: '24px', borderBottom: '1px solid var(--border-color)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <h3 style={{ fontSize: '1.1rem', fontWeight: '800', color: 'var(--text-main)' }}>Onboard Student Roster</h3>
            <button onClick={() => setShowStudentDrawer(false)} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', fontSize: '1.2rem', cursor: 'pointer' }}>✕</button>
          </div>

          <form onSubmit={handleCreateStudent} style={{ padding: '24px', overflowY: 'auto', flex: 1, display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <div className="input-group" style={{ marginBottom: 0 }}>
              <label className="input-label">Full Name</label>
              <input type="text" value={studName} onChange={e => setStudName(e.target.value)} placeholder="e.g. Hammad Ali" className="custom-input" required />
            </div>
            <div className="input-group" style={{ marginBottom: 0 }}>
              <label className="input-label">Institutional Email</label>
              <input type="email" value={studEmail} onChange={e => setStudEmail(e.target.value)} placeholder="e.g. hammad@edupredict.com" className="custom-input" required />
            </div>
            <div className="input-group" style={{ marginBottom: 0 }}>
              <label className="input-label">Student ID</label>
              <input type="text" value={studId} onChange={e => setStudId(e.target.value)} placeholder="e.g. ST1085" className="custom-input" required />
            </div>
            
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px' }}>
              <div className="input-group" style={{ marginBottom: 0 }}>
                <label className="input-label">Gender</label>
                <select value={studGender} onChange={e => setStudGender(e.target.value)} className="custom-input">
                  <option value="Male">Male</option>
                  <option value="Female">Female</option>
                  <option value="Other">Other</option>
                </select>
              </div>
              <div className="input-group" style={{ marginBottom: 0 }}>
                <label className="input-label">Age</label>
                <input type="number" min="15" max="60" value={studAge} onChange={e => setStudAge(Number(e.target.value))} className="custom-input" required />
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px' }}>
              <div className="input-group" style={{ marginBottom: 0 }}>
                <label className="input-label">Program Major</label>
                <select value={studDept} onChange={e => setStudDept(e.target.value)} className="custom-input">
                  <option value="Computer Science">Computer Science</option>
                  <option value="Software Engineering">Software Engineering</option>
                  <option value="Information Technology">Information Technology</option>
                  <option value="Data Science">Data Science</option>
                </select>
              </div>
              <div className="input-group" style={{ marginBottom: 0 }}>
                <label className="input-label">Current Semester</label>
                <select value={studSem} onChange={e => setStudSem(e.target.value)} className="custom-input">
                  <option value="Semester 1">Semester 1</option>
                  <option value="Semester 2">Semester 2</option>
                  <option value="Semester 3">Semester 3</option>
                  <option value="Semester 4">Semester 4</option>
                  <option value="Semester 5">Semester 5</option>
                  <option value="Semester 6">Semester 6</option>
                  <option value="Semester 7">Semester 7</option>
                  <option value="Semester 8">Semester 8</option>
                </select>
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px' }}>
              <div className="input-group" style={{ marginBottom: 0 }}>
                <label className="input-label">Attendance %</label>
                <input type="number" min="0" max="100" value={studAttendance} onChange={e => setStudAttendance(Number(e.target.value))} className="custom-input" required />
              </div>
              <div className="input-group" style={{ marginBottom: 0 }}>
                <label className="input-label">GPA (0.0 - 4.0)</label>
                <input type="number" step="0.01" min="0.0" max="4.0" value={studGpa} onChange={e => setStudGpa(Number(e.target.value))} className="custom-input" required />
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px' }}>
              <div className="input-group" style={{ marginBottom: 0 }}>
                <label className="input-label">LMS Logins</label>
                <input type="number" min="0" value={studLms} onChange={e => setStudLms(Number(e.target.value))} className="custom-input" required />
              </div>
              <div className="input-group" style={{ marginBottom: 0 }}>
                <label className="input-label">Study Hours/Week</label>
                <input type="number" min="0" max="168" value={studHours} onChange={e => setStudHours(Number(e.target.value))} className="custom-input" required />
              </div>
            </div>

            <div className="input-group" style={{ marginBottom: 0 }}>
              <label className="input-label">Account Status</label>
              <select value={studStatus} onChange={e => setStudStatus(e.target.value)} className="custom-input">
                <option value="Active">Active</option>
                <option value="Inactive">Inactive</option>
              </select>
            </div>

            <div className="input-group" style={{ marginBottom: 0 }}>
              <label className="input-label">Portal Password</label>
              <input type="password" value={studPass} onChange={e => setStudPass(e.target.value)} placeholder="12+ characters with upper/lower/number/symbol" className="custom-input" required />
            </div>
            
            <button type="submit" className="custom-button" style={{ marginTop: '12px', width: '100%', padding: '14px' }} disabled={submittingStudent}>
              {submittingStudent ? 'Writing DB logs...' : 'Onboard Student Profile'}
            </button>
          </form>
        </div>
      )}

      {/* Slide-out Teacher Onboarding Drawer */}
      {showTeacherDrawer && (
        <div style={{
          position: 'fixed', top: 0, right: 0, width: '430px', height: '100vh',
          backgroundColor: 'var(--surface-color)', borderLeft: '1px solid var(--border-color)',
          boxShadow: 'var(--shadow-medium)', zIndex: 1500,
          display: 'flex', flexDirection: 'column', animation: 'slideLeft 0.25s cubic-bezier(0.4, 0, 0.2, 1)'
        }}>
          <div style={{ padding: '24px', borderBottom: '1px solid var(--border-color)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <h3 style={{ fontSize: '1.1rem', fontWeight: '800', color: 'var(--text-main)' }}>Onboard Faculty Member</h3>
            <button onClick={() => setShowTeacherDrawer(false)} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', fontSize: '1.2rem', cursor: 'pointer' }}>✕</button>
          </div>

          <form onSubmit={handleCreateTeacher} style={{ padding: '24px', overflowY: 'auto', flex: 1, display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <div className="input-group" style={{ marginBottom: 0 }}>
              <label className="input-label">Full Name</label>
              <input type="text" value={teachName} onChange={e => setTeachName(e.target.value)} placeholder="e.g. Dr. Salman Khan" className="custom-input" required />
            </div>
            <div className="input-group" style={{ marginBottom: 0 }}>
              <label className="input-label">Professional Email</label>
              <input type="email" value={teachEmail} onChange={e => setTeachEmail(e.target.value)} placeholder="e.g. salman@edupredict.com" className="custom-input" required />
            </div>
            <div className="input-group" style={{ marginBottom: 0 }}>
              <label className="input-label">Teacher Employee ID</label>
              <input type="text" value={teachId} onChange={e => setTeachId(e.target.value)} placeholder="e.g. TCH-2026-904" className="custom-input" required />
            </div>
            <div className="input-group" style={{ marginBottom: 0 }}>
              <label className="input-label">Academic Department</label>
              <select value={teachDept} onChange={e => setTeachDept(e.target.value)} className="custom-input">
                <option value="Computer Science">Computer Science</option>
                <option value="Software Engineering">Software Engineering</option>
                <option value="Information Technology">Information Technology</option>
                <option value="Data Science">Data Science</option>
              </select>
            </div>
            <div className="input-group" style={{ marginBottom: 0 }}>
              <label className="input-label">Subject Specialization</label>
              <input type="text" value={teachSubject} onChange={e => setTeachSubject(e.target.value)} placeholder="e.g. Machine Learning" className="custom-input" required />
            </div>
            <div className="input-group" style={{ marginBottom: 0 }}>
              <label className="input-label">Assigned Classes</label>
              <input type="text" value={teachClasses} onChange={e => setTeachClasses(e.target.value)} placeholder="e.g. CS-A, CS-B" className="custom-input" required />
            </div>
            <div className="input-group" style={{ marginBottom: 0 }}>
              <label className="input-label">Default Password</label>
              <input type="password" value={teachPass} onChange={e => setTeachPass(e.target.value)} placeholder="12+ characters with upper/lower/number/symbol" className="custom-input" required />
            </div>
            <button type="submit" className="custom-button" style={{ marginTop: '12px', width: '100%', padding: '14px' }} disabled={submittingTeacher}>
              {submittingTeacher ? 'Writing DB logs...' : 'Onboard Teacher'}
            </button>
          </form>
        </div>
      )}

      {/* Slide-out Student Edit Drawer */}
      {editingStudent && (
        <div style={{
          position: 'fixed', top: 0, right: 0, width: activeDrawerTab === 'academic' ? '800px' : '430px', height: '100vh',
          backgroundColor: 'var(--surface-color)', borderLeft: '1px solid var(--border-color)',
          boxShadow: 'var(--shadow-medium)', zIndex: 1500,
          display: 'flex', flexDirection: 'column', transition: 'width 0.28s cubic-bezier(0.4, 0, 0.2, 1)',
          animation: 'slideLeft 0.25s cubic-bezier(0.4, 0, 0.2, 1)'
        }}>
          <div style={{ padding: '16px 24px 0 24px', borderBottom: '1px solid var(--border-color)', display: 'flex', flexDirection: 'column' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
              <h3 style={{ fontSize: '1.1rem', fontWeight: '800', color: 'var(--text-main)', margin: 0 }}>Edit Student Profile</h3>
              <button onClick={() => setEditingStudent(null)} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', fontSize: '1.2rem', cursor: 'pointer' }}>✕</button>
            </div>
            
            {/* Drawer Tab switcher */}
            <div style={{ display: 'flex', gap: '16px' }}>
              <button
                type="button"
                onClick={() => setActiveDrawerTab('basic')}
                style={{
                  padding: '10px 0',
                  fontSize: '0.86rem',
                  fontWeight: '700',
                  color: activeDrawerTab === 'basic' ? 'var(--primary)' : 'var(--text-muted)',
                  border: 'none',
                  borderBottom: activeDrawerTab === 'basic' ? '2.5px solid var(--primary)' : '2.5px solid transparent',
                  backgroundColor: 'transparent',
                  cursor: 'pointer'
                }}
              >
                👤 Basic Information
              </button>
              <button
                type="button"
                onClick={() => setActiveDrawerTab('academic')}
                style={{
                  padding: '10px 0',
                  fontSize: '0.86rem',
                  fontWeight: '700',
                  color: activeDrawerTab === 'academic' ? 'var(--primary)' : 'var(--text-muted)',
                  border: 'none',
                  borderBottom: activeDrawerTab === 'academic' ? '2.5px solid var(--primary)' : '2.5px solid transparent',
                  backgroundColor: 'transparent',
                  cursor: 'pointer'
                }}
              >
                🎓 Academic Record & Ledger
              </button>
            </div>
          </div>

          {activeDrawerTab === 'basic' ? (
            <form onSubmit={handleUpdateStudent} style={{ padding: '24px', overflowY: 'auto', flex: 1, display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px', borderBottom: '1px solid var(--border-color)', paddingBottom: '14px' }}>
                {editingStudent.photo_url ? (
                  <img
                    src={`${API_BASE.replace('/api', '')}${editingStudent.photo_url}`}
                    alt="Student Profile"
                    style={{ width: '48px', height: '48px', borderRadius: '50%', objectFit: 'cover' }}
                  />
                ) : (
                  <div style={{ width: '48px', height: '48px', borderRadius: '50%', backgroundColor: 'var(--primary-glow)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--primary)', fontWeight: 'bold' }}>
                    {editStudName.charAt(0) || 'S'}
                  </div>
                )}
                <div style={{ flex: 1 }}>
                  <label className="input-label" style={{ marginBottom: '4px' }}>Set Profile Image File</label>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => handleUploadUserPhoto(editingStudent.user_id, e.target.files[0])}
                    style={{ fontSize: '0.74rem' }}
                  />
                </div>
              </div>

              <div className="input-group" style={{ marginBottom: 0 }}>
                <label className="input-label">Full Name</label>
                <input type="text" value={editStudName} onChange={e => setEditStudName(e.target.value)} className="custom-input" required />
              </div>
              <div className="input-group" style={{ marginBottom: 0 }}>
                <label className="input-label">Institutional Email</label>
                <input type="email" value={editStudEmail} onChange={e => setEditStudEmail(e.target.value)} className="custom-input" required />
              </div>
              <div className="input-group" style={{ marginBottom: 0 }}>
                <label className="input-label">Student ID</label>
                <input type="text" value={editStudId} onChange={e => setEditStudId(e.target.value)} className="custom-input" required />
              </div>
              
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px' }}>
                <div className="input-group" style={{ marginBottom: 0 }}>
                  <label className="input-label">Gender</label>
                  <select value={editStudGender} onChange={e => setEditStudGender(e.target.value)} className="custom-input">
                    <option value="Male">Male</option>
                    <option value="Female">Female</option>
                    <option value="Other">Other</option>
                  </select>
                </div>
                <div className="input-group" style={{ marginBottom: 0 }}>
                  <label className="input-label">Age</label>
                  <input type="number" min="15" max="60" value={editStudAge} onChange={e => setEditStudAge(Number(e.target.value))} className="custom-input" required />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px' }}>
                <div className="input-group" style={{ marginBottom: 0 }}>
                  <label className="input-label">Program Major</label>
                  <select value={editStudDept} onChange={e => setEditStudDept(e.target.value)} className="custom-input">
                    <option value="Computer Science">Computer Science</option>
                    <option value="Software Engineering">Software Engineering</option>
                    <option value="Information Technology">Information Technology</option>
                    <option value="Data Science">Data Science</option>
                  </select>
                </div>
                <div className="input-group" style={{ marginBottom: 0 }}>
                  <label className="input-label">Current Semester</label>
                  <select value={editStudSem} onChange={e => setEditStudSem(e.target.value)} className="custom-input">
                    <option value="Semester 1">Semester 1</option>
                    <option value="Semester 2">Semester 2</option>
                    <option value="Semester 3">Semester 3</option>
                    <option value="Semester 4">Semester 4</option>
                    <option value="Semester 5">Semester 5</option>
                    <option value="Semester 6">Semester 6</option>
                    <option value="Semester 7">Semester 7</option>
                    <option value="Semester 8">Semester 8</option>
                  </select>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px' }}>
                <div className="input-group" style={{ marginBottom: 0 }}>
                  <label className="input-label">Attendance %</label>
                  <input type="number" min="0" max="100" value={editStudAttendance} onChange={e => setEditStudAttendance(Number(e.target.value))} className="custom-input" required />
                </div>
                <div className="input-group" style={{ marginBottom: 0 }}>
                  <label className="input-label">GPA (0.0 - 4.0)</label>
                  <input type="number" step="0.01" min="0.0" max="4.0" value={editStudGpa} onChange={e => setEditStudGpa(Number(e.target.value))} className="custom-input" required />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px' }}>
                <div className="input-group" style={{ marginBottom: 0 }}>
                  <label className="input-label">LMS Logins</label>
                  <input type="number" min="0" value={editStudLms} onChange={e => setEditStudLms(Number(e.target.value))} className="custom-input" required />
                </div>
                <div className="input-group" style={{ marginBottom: 0 }}>
                  <label className="input-label">Study Hours/Week</label>
                  <input type="number" min="0" max="168" value={editStudHours} onChange={e => setEditStudHours(Number(e.target.value))} className="custom-input" required />
                </div>
              </div>

              <div className="input-group" style={{ marginBottom: 0 }}>
                <label className="input-label">Account Status</label>
                <select value={editStudStatus} onChange={e => setEditStudStatus(e.target.value)} className="custom-input">
                  <option value="Active">Active</option>
                  <option value="Inactive">Inactive</option>
                </select>
              </div>

              <button type="submit" className="custom-button" style={{ marginTop: '12px', width: '100%', padding: '14px' }}>
                Save Changes
              </button>
            </form>
          ) : (
            <div style={{ padding: '24px', overflowY: 'auto', flex: 1, display: 'flex', flexDirection: 'column', gap: '20px' }}>
              {/* Summary metadata stats */}
              {academicTranscript && (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '12px', padding: '14px', backgroundColor: 'var(--search-bg)', border: '1px solid var(--border-color)', borderRadius: 'var(--radius-sm)' }}>
                  <div style={{ textAlign: 'center' }}>
                    <span style={{ fontSize: '0.68rem', color: 'var(--text-muted)', display: 'block' }}>Cumulative CGPA</span>
                    <strong style={{ fontSize: '1.2rem', color: 'var(--primary)', fontWeight: '800' }}>{academicTranscript.summary.cgpa}</strong>
                  </div>
                  <div style={{ textAlign: 'center', borderLeft: '1px solid var(--border-color)' }}>
                    <span style={{ fontSize: '0.68rem', color: 'var(--text-muted)', display: 'block' }}>Credits Attempted</span>
                    <strong style={{ fontSize: '1.2rem', color: 'var(--text-dark)', fontWeight: '800' }}>{academicTranscript.summary.total_credits_attempted}</strong>
                  </div>
                  <div style={{ textAlign: 'center', borderLeft: '1px solid var(--border-color)' }}>
                    <span style={{ fontSize: '0.68rem', color: 'var(--text-muted)', display: 'block' }}>Credits Earned</span>
                    <strong style={{ fontSize: '1.2rem', color: 'var(--success)', fontWeight: '800' }}>{academicTranscript.summary.total_credits_earned}</strong>
                  </div>
                  <div style={{ textAlign: 'center', borderLeft: '1px solid var(--border-color)' }}>
                    <span style={{ fontSize: '0.68rem', color: 'var(--text-muted)', display: 'block' }}>Academic Standing</span>
                    <strong style={{ fontSize: '0.78rem', color: academicTranscript.summary.academic_standing.includes('Good') ? 'var(--success)' : 'var(--danger)', fontWeight: '800', display: 'block', marginTop: '4px' }}>
                      {academicTranscript.summary.academic_standing}
                    </strong>
                  </div>
                </div>
              )}

              {/* Course enrollments form */}
              <div style={{ border: '1px solid var(--border-color)', padding: '16px', borderRadius: 'var(--radius-sm)' }}>
                <h4 style={{ fontSize: '0.84rem', fontWeight: '800', margin: '0 0 12px 0' }}>➕ Add Course Enrollment</h4>
                <form onSubmit={handleEnrollStudentCourse} style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '12px' }}>
                  <div className="input-group" style={{ marginBottom: 0 }}>
                    <label className="input-label" style={{ fontSize: '0.72rem' }}>Semester</label>
                    <select value={enrollSemesterId} onChange={e => setEnrollSemesterId(e.target.value)} className="custom-input" style={{ fontSize: '0.78rem', padding: '8px' }}>
                      {activeSemesters.map(s => (
                        <option key={s.semester_id} value={s.semester_id}>{s.label}</option>
                      ))}
                    </select>
                  </div>

                  <div className="input-group" style={{ marginBottom: 0 }}>
                    <label className="input-label" style={{ fontSize: '0.72rem' }}>Course Code</label>
                    <select value={enrollCourseCode} onChange={e => setEnrollCourseCode(e.target.value)} className="custom-input" style={{ fontSize: '0.78rem', padding: '8px' }}>
                      {activeCourses.map(c => (
                        <option key={c.course_code} value={c.course_code}>{c.course_code}: {c.course_name}</option>
                      ))}
                    </select>
                  </div>

                  <div className="input-group" style={{ marginBottom: 0 }}>
                    <label className="input-label" style={{ fontSize: '0.72rem' }}>Marks Obtained (Optional)</label>
                    <input type="number" min="0" max="100" value={enrollMarks} onChange={e => setEnrollMarks(e.target.value)} className="custom-input" style={{ fontSize: '0.78rem', padding: '8px' }} placeholder="e.g. 85" />
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                    <div className="input-group" style={{ marginBottom: 0 }}>
                      <label className="input-label" style={{ fontSize: '0.72rem' }}>Grade</label>
                      <select value={enrollGrade} onChange={e => setEnrollGrade(e.target.value)} className="custom-input" style={{ fontSize: '0.78rem', padding: '8px' }}>
                        <option value="">-</option>
                        {['A', 'A-', 'B+', 'B', 'B-', 'C+', 'C', 'F', 'W', 'I'].map(g => (
                          <option key={g} value={g}>{g}</option>
                        ))}
                      </select>
                    </div>

                    <div className="input-group" style={{ marginBottom: 0 }}>
                      <label className="input-label" style={{ fontSize: '0.72rem' }}>Status</label>
                      <select value={enrollStatus} onChange={e => setEnrollStatus(e.target.value)} className="custom-input" style={{ fontSize: '0.78rem', padding: '8px' }}>
                        <option value="In Progress">In Progress</option>
                        <option value="Cleared">Cleared</option>
                        <option value="Failed">Failed</option>
                        <option value="Withdrawn">Withdrawn</option>
                      </select>
                    </div>
                  </div>

                  {/* Real-time eligibility diagnostics */}
                  <div style={{ gridColumn: 'span 2' }}>
                    {checkingEligibility ? (
                      <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>Running registrar pre-checks...</span>
                    ) : eligibilityCheck ? (
                      <div style={{
                        padding: '10px 12px',
                        borderRadius: '6px',
                        backgroundColor: eligibilityCheck.eligible ? 'var(--success-glow)' : 'var(--danger-glow)',
                        borderLeft: `3px solid ${eligibilityCheck.eligible ? 'var(--success)' : 'var(--danger)'}`,
                        fontSize: '0.74rem'
                      }}>
                        <strong style={{ display: 'block', color: eligibilityCheck.eligible ? 'var(--success)' : 'var(--danger)' }}>
                          {eligibilityCheck.eligible ? '✓ Eligible for Enrollment' : '❌ Enrollment Blocked'}
                        </strong>
                        {!eligibilityCheck.prerequisites_check.eligible && eligibilityCheck.prerequisites_check.errors.map((err, i) => (
                          <span key={i} style={{ display: 'block', color: 'var(--danger)', marginTop: '2px' }}>
                            ⚠️ {err.message}
                          </span>
                        ))}
                        {!eligibilityCheck.credit_load_check.eligible && (
                          <span style={{ display: 'block', color: 'var(--danger)', marginTop: '2px' }}>
                            ⚠️ {eligibilityCheck.credit_load_check.error}
                          </span>
                        )}
                        {eligibilityCheck.eligible && (
                          <span style={{ color: 'var(--success)', display: 'block', marginTop: '2px' }}>
                            Credit check passed. Total load: {eligibilityCheck.credit_load_check.projected_load} of {eligibilityCheck.credit_load_check.max_allowed} credits.
                          </span>
                        )}
                      </div>
                    ) : null}
                  </div>

                  <div style={{ gridColumn: 'span 2', display: 'flex', justifyContent: 'flex-end', marginTop: '4px' }}>
                    <button type="submit" className="custom-button" style={{ padding: '8px 16px', fontSize: '0.78rem' }} disabled={eligibilityCheck && !eligibilityCheck.eligible}>
                      💾 Submit Enrollment
                    </button>
                  </div>
                </form>
              </div>

              {/* Historic Academic Records */}
              <div>
                <h4 style={{ fontSize: '0.84rem', fontWeight: '800', margin: '0 0 10px 0' }}>📄 Student Academic History Transcript</h4>
                
                {loadingTranscript ? (
                  <div style={{ textAlign: 'center', padding: '20px', color: 'var(--text-muted)', fontSize: '0.78rem' }}>Querying enrollments ledger...</div>
                ) : !academicTranscript || academicTranscript.transcript.length === 0 ? (
                  <div style={{ textAlign: 'center', padding: '20px', color: 'var(--text-muted)', fontSize: '0.78rem' }}>No student academic transcripts found.</div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                    {academicTranscript.transcript.map(sem => (
                      <div key={sem.semester_id} style={{ border: '1px solid var(--border-color)', borderRadius: 'var(--radius-sm)', overflow: 'hidden' }}>
                        <div style={{ backgroundColor: 'var(--search-bg)', padding: '8px 12px', borderBottom: '1px solid var(--border-color)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                          <strong style={{ fontSize: '0.8rem' }}>{sem.label}</strong>
                          <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>GPA: {sem.gpa} • Attempted: {sem.credits_attempted} • Cleared: {sem.credits_earned}</span>
                        </div>
                        
                        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.74rem' }}>
                          <thead>
                            <tr style={{ textAlign: 'left', borderBottom: '1px solid var(--border-color)', backgroundColor: 'var(--surface-color)' }}>
                              <th style={{ padding: '8px 12px' }}>Code</th>
                              <th style={{ padding: '8px 12px' }}>Course Title</th>
                              <th style={{ padding: '8px 12px' }}>Grade</th>
                              <th style={{ padding: '8px 12px' }}>Marks</th>
                              <th style={{ padding: '8px 12px' }}>Status</th>
                              <th style={{ padding: '8px 12px', textAlign: 'right' }}>Audit</th>
                            </tr>
                          </thead>
                          <tbody>
                            {sem.courses.map(c => (
                              <tr key={c.course_code} style={{ borderBottom: '1px solid var(--border-color)' }}>
                                <td style={{ padding: '8px 12px', fontWeight: '800', color: 'var(--primary)' }}>{c.course_code}</td>
                                <td style={{ padding: '8px 12px' }}>
                                  {c.course_name}
                                  {c.is_repeat && <span className="badge danger" style={{ fontSize: '0.55rem', padding: '2px 4px', marginLeft: '6px' }}>Repeat {c.repeat_count}</span>}
                                </td>
                                <td style={{ padding: '8px 12px', fontWeight: '750' }}>{c.grade}</td>
                                <td style={{ padding: '8px 12px' }}>{c.marks_obtained !== null ? c.marks_obtained : '-'}</td>
                                <td style={{ padding: '8px 12px' }}>
                                  <span className={`badge ${c.status === 'Cleared' ? 'success' : c.status === 'Failed' ? 'danger' : c.status === 'In Progress' ? 'warning' : 'secondary'}`} style={{ fontSize: '0.62rem' }}>
                                    {c.status}
                                  </span>
                                </td>
                                <td style={{ padding: '8px 12px', textAlign: 'right' }}>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const grade = prompt("Enter replacement grade letter (A, B, C, F, etc.):", c.grade === '-' ? '' : c.grade);
                                      const marks = prompt("Enter marks obtained (0-100):", c.marks_obtained !== null ? c.marks_obtained : '');
                                      const status = prompt("Enter status (Cleared, Failed, In Progress, Withdrawn):", c.status);
                                      const reason = prompt("Enter grade change audit reason:", gradeChangeReason);
                                      if (reason) setGradeChangeReason(reason);
                                      if (grade !== null && status) {
                                        handleUpdateEnrollmentGrade(c.enrollment_id, grade, status, marks);
                                      }
                                    }}
                                    style={{
                                      background: 'none', border: '1px solid var(--border-color)', borderRadius: '4px',
                                      color: 'var(--primary)', fontSize: '0.64rem', padding: '2px 6px', cursor: 'pointer'
                                    }}
                                  >
                                    ✏️ Edit
                                  </button>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Slide-out Edit Teacher Drawer */}
      {editingTeacher && (
        <div style={{
          position: 'fixed', top: 0, right: 0, width: '430px', height: '100vh',
          backgroundColor: 'var(--surface-color)', borderLeft: '1px solid var(--border-color)',
          boxShadow: 'var(--shadow-medium)', zIndex: 1500,
          display: 'flex', flexDirection: 'column', animation: 'slideLeft 0.25s cubic-bezier(0.4, 0, 0.2, 1)'
        }}>
          <div style={{ padding: '24px', borderBottom: '1px solid var(--border-color)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <h3 style={{ fontSize: '1.1rem', fontWeight: '800', color: 'var(--text-main)' }}>Edit Teacher Profile</h3>
            <button onClick={() => setEditingTeacher(null)} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', fontSize: '1.2rem', cursor: 'pointer' }}>✕</button>
          </div>

          <form onSubmit={handleUpdateTeacher} style={{ padding: '24px', overflowY: 'auto', flex: 1, display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', borderBottom: '1px solid var(--border-color)', paddingBottom: '14px' }}>
              {editingTeacher.photo_url ? (
                <img
                  src={`${API_BASE.replace('/api', '')}${editingTeacher.photo_url}`}
                  alt="Teacher Profile"
                  style={{ width: '48px', height: '48px', borderRadius: '50%', objectFit: 'cover' }}
                />
              ) : (
                <div style={{ width: '48px', height: '48px', borderRadius: '50%', backgroundColor: 'var(--primary-glow)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--primary)', fontWeight: 'bold' }}>
                  {editTeachName.charAt(0) || 'T'}
                </div>
              )}
              <div style={{ flex: 1 }}>
                <label className="input-label" style={{ marginBottom: '4px' }}>Set Profile Image File</label>
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => handleUploadUserPhoto(editingTeacher.user_id, e.target.files[0])}
                  style={{ fontSize: '0.74rem' }}
                />
              </div>
            </div>

            <div className="input-group" style={{ marginBottom: 0 }}>
              <label className="input-label">Full Name</label>
              <input type="text" value={editTeachName} onChange={e => setEditTeachName(e.target.value)} className="custom-input" required />
            </div>
            <div className="input-group" style={{ marginBottom: 0 }}>
              <label className="input-label">Professional Email</label>
              <input type="email" value={editTeachEmail} onChange={e => setEditTeachEmail(e.target.value)} className="custom-input" required />
            </div>
            <div className="input-group" style={{ marginBottom: 0 }}>
              <label className="input-label">Teacher Employee ID</label>
              <input type="text" value={editTeachId} onChange={e => setEditTeachId(e.target.value)} className="custom-input" required />
            </div>
            <div className="input-group" style={{ marginBottom: 0 }}>
              <label className="input-label">Academic Department</label>
              <select value={editTeachDept} onChange={e => setEditTeachDept(e.target.value)} className="custom-input">
                <option value="Computer Science">Computer Science</option>
                <option value="Software Engineering">Software Engineering</option>
                <option value="Information Technology">Information Technology</option>
                <option value="Data Science">Data Science</option>
              </select>
            </div>
            <div className="input-group" style={{ marginBottom: 0 }}>
              <label className="input-label">Subject Specialization</label>
              <input type="text" value={editTeachSubject} onChange={e => setEditTeachSubject(e.target.value)} className="custom-input" required />
            </div>
            <div className="input-group" style={{ marginBottom: 0 }}>
              <label className="input-label">Assigned Classes</label>
              <input type="text" value={editTeachClasses} onChange={e => setEditTeachClasses(e.target.value)} className="custom-input" required />
            </div>
            <button type="submit" className="custom-button" style={{ marginTop: '12px', width: '100%', padding: '14px' }}>
              Save Changes
            </button>
          </form>
        </div>
      )}

      {/* Slide-out Analyst Onboarding Drawer */}
      {showAnalystDrawer && (
        <div style={{
          position: 'fixed', top: 0, right: 0, width: '430px', height: '100vh',
          backgroundColor: 'var(--surface-color)', borderLeft: '1px solid var(--border-color)',
          boxShadow: 'var(--shadow-medium)', zIndex: 1500,
          display: 'flex', flexDirection: 'column', animation: 'slideLeft 0.25s cubic-bezier(0.4, 0, 0.2, 1)'
        }}>
          <div style={{ padding: '24px', borderBottom: '1px solid var(--border-color)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <h3 style={{ fontSize: '1.1rem', fontWeight: '800', color: 'var(--text-main)' }}>Onboard Analyst Agent</h3>
            <button onClick={() => setShowAnalystDrawer(false)} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', fontSize: '1.2rem', cursor: 'pointer' }}>✕</button>
          </div>

          <form onSubmit={handleCreateAnalyst} style={{ padding: '24px', overflowY: 'auto', flex: 1, display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <div className="input-group" style={{ marginBottom: 0 }}>
              <label className="input-label">Full Name</label>
              <input type="text" value={analystName} onChange={e => setAnalystName(e.target.value)} placeholder="e.g. Ayesha Siddiqa" className="custom-input" required />
            </div>
            <div className="input-group" style={{ marginBottom: 0 }}>
              <label className="input-label">Professional Email</label>
              <input type="email" value={analystEmail} onChange={e => setAnalystEmail(e.target.value)} placeholder="e.g. ayesha@edupredict.com" className="custom-input" required />
            </div>
            <div className="input-group" style={{ marginBottom: 0 }}>
              <label className="input-label">Analyst ID</label>
              <input type="text" value={analystId} onChange={e => setAnalystId(e.target.value)} placeholder="e.g. AN-2026-03" className="custom-input" required />
            </div>
            <div className="input-group" style={{ marginBottom: 0 }}>
              <label className="input-label">Department Scope</label>
              <input type="text" value={analystDept} onChange={e => setAnalystDept(e.target.value)} placeholder="e.g. Data Evaluation" className="custom-input" required />
            </div>
            <div className="input-group" style={{ marginBottom: 0 }}>
              <label className="input-label">Account Status</label>
              <select value={analystStatus} onChange={e => setAnalystStatus(e.target.value)} className="custom-input">
                <option value="Active">Active</option>
                <option value="Inactive">Inactive</option>
              </select>
            </div>
            <div className="input-group" style={{ marginBottom: 0 }}>
              <label className="input-label">Default Password</label>
              <input type="password" value={analystPass} onChange={e => setAnalystPass(e.target.value)} placeholder="12+ characters with upper/lower/number/symbol" className="custom-input" required />
            </div>
            <button type="submit" className="custom-button" style={{ marginTop: '12px', width: '100%', padding: '14px' }} disabled={submittingAnalyst}>
              {submittingAnalyst ? 'Writing DB logs...' : 'Onboard Analyst'}
            </button>
          </form>
        </div>
      )}

      {/* Slide-out Analyst Edit Drawer */}
      {editingAnalyst && (
        <div style={{
          position: 'fixed', top: 0, right: 0, width: '430px', height: '100vh',
          backgroundColor: 'var(--surface-color)', borderLeft: '1px solid var(--border-color)',
          boxShadow: 'var(--shadow-medium)', zIndex: 1500,
          display: 'flex', flexDirection: 'column', animation: 'slideLeft 0.25s cubic-bezier(0.4, 0, 0.2, 1)'
        }}>
          <div style={{ padding: '24px', borderBottom: '1px solid var(--border-color)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <h3 style={{ fontSize: '1.1rem', fontWeight: '800', color: 'var(--text-main)' }}>Edit Analyst Profile</h3>
            <button onClick={() => setEditingAnalyst(null)} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', fontSize: '1.2rem', cursor: 'pointer' }}>✕</button>
          </div>

          <form onSubmit={handleUpdateAnalyst} style={{ padding: '24px', overflowY: 'auto', flex: 1, display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', borderBottom: '1px solid var(--border-color)', paddingBottom: '14px' }}>
              {editingAnalyst.photo_url ? (
                <img
                  src={`${API_BASE.replace('/api', '')}${editingAnalyst.photo_url}`}
                  alt="Analyst Profile"
                  style={{ width: '48px', height: '48px', borderRadius: '50%', objectFit: 'cover' }}
                />
              ) : (
                <div style={{ width: '48px', height: '48px', borderRadius: '50%', backgroundColor: 'var(--primary-glow)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--primary)', fontWeight: 'bold' }}>
                  {editAnalystName.charAt(0) || 'A'}
                </div>
              )}
              <div style={{ flex: 1 }}>
                <label className="input-label" style={{ marginBottom: '4px' }}>Set Profile Image File</label>
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => handleUploadUserPhoto(editingAnalyst.user_id, e.target.files[0])}
                  style={{ fontSize: '0.74rem' }}
                />
              </div>
            </div>

            <div className="input-group" style={{ marginBottom: 0 }}>
              <label className="input-label">Full Name</label>
              <input type="text" value={editAnalystName} onChange={e => setEditAnalystName(e.target.value)} className="custom-input" required />
            </div>
            <div className="input-group" style={{ marginBottom: 0 }}>
              <label className="input-label">Professional Email</label>
              <input type="email" value={editAnalystEmail} onChange={e => setEditAnalystEmail(e.target.value)} className="custom-input" required />
            </div>
            <div className="input-group" style={{ marginBottom: 0 }}>
              <label className="input-label">Analyst ID</label>
              <input type="text" value={editAnalystId} onChange={e => setEditAnalystId(e.target.value)} className="custom-input" required />
            </div>
            <div className="input-group" style={{ marginBottom: 0 }}>
              <label className="input-label">Department Scope</label>
              <input type="text" value={editAnalystDept} onChange={e => setEditAnalystDept(e.target.value)} className="custom-input" required />
            </div>
            <div className="input-group" style={{ marginBottom: 0 }}>
              <label className="input-label">Account Status</label>
              <select value={editAnalystStatus} onChange={e => setEditAnalystStatus(e.target.value)} className="custom-input">
                <option value="Active">Active</option>
                <option value="Inactive">Inactive</option>
              </select>
            </div>
            <button type="submit" className="custom-button" style={{ marginTop: '12px', width: '100%', padding: '14px' }}>
              Save Changes
            </button>
          </form>
        </div>
      )}

      {/* Custom Role Builder Modal Overlay */}
      {showRoleModal && (
        <div style={{
          position: 'fixed', top: 0, left: 0, width: '100%', height: '100vh',
          backgroundColor: 'rgba(15, 23, 42, 0.4)', backdropFilter: 'blur(4px)',
          display: 'flex', justifyContent: 'center', alignItems: 'center', zIndex: 2000
        }}>
          <form onSubmit={handleCreateRoleProfile} className="glass-panel fade-in" style={{ width: '100%', maxWidth: '580px', maxHeight: '90vh', padding: '30px', display: 'flex', flexDirection: 'column', gap: '16px', overflowY: 'auto' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid var(--border-color)', paddingBottom: '14px' }}>
              <h3 style={{ fontSize: '1.1rem', fontWeight: '800', color: 'var(--text-main)' }}>Create Custom Role Profile</h3>
              <button type="button" onClick={() => setShowRoleModal(false)} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', fontSize: '1.2rem', cursor: 'pointer' }}>✕</button>
            </div>
            
            <div className="input-group" style={{ marginBottom: 0 }}>
              <label className="input-label">Role Display Name</label>
              <input
                type="text"
                value={newRoleName}
                onChange={e => setNewRoleName(e.target.value)}
                placeholder="e.g. Senior Invigilator"
                className="custom-input"
                required
              />
            </div>

            <div className="input-group" style={{ marginBottom: 0 }}>
              <label className="input-label">Role Description</label>
              <input
                type="text"
                value={newRoleDescription}
                onChange={e => setNewRoleDescription(e.target.value)}
                placeholder="Describe role responsibility"
                className="custom-input"
              />
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 120px', gap: '16px' }}>
              <div className="input-group" style={{ marginBottom: 0 }}>
                <label className="input-label">Clone from Existing Role</label>
                <select
                  value={cloneFromRole}
                  onChange={e => {
                    const cloneId = e.target.value;
                    setCloneFromRole(cloneId);
                    if (cloneId) {
                      const srcRole = matrixState.matrix.find(r => r.id === parseInt(cloneId));
                      if (srcRole) {
                        const preselectedKeys = Object.entries(srcRole.permissions)
                          .filter(([_, val]) => val.granted)
                          .map(([key]) => key);
                        setNewRolePerms(preselectedKeys);
                      }
                    } else {
                      setNewRolePerms([]);
                    }
                  }}
                  className="custom-input"
                >
                  <option value="">-- Clean State (No Clone) --</option>
                  {matrixState.matrix.map(r => (
                    <option key={r.id} value={r.id}>{r.display_name}</option>
                  ))}
                </select>
              </div>

              <div className="input-group" style={{ marginBottom: 0 }}>
                <label className="input-label">Badge Color</label>
                <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                  <input
                    type="color"
                    value={newRoleColor}
                    onChange={e => setNewRoleColor(e.target.value)}
                    style={{ width: '40px', height: '40px', padding: 0, border: 'none', background: 'none', cursor: 'pointer' }}
                  />
                  <code style={{ fontSize: '0.8rem' }}>{newRoleColor}</code>
                </div>
              </div>
            </div>

            <div style={{ borderTop: '1px solid var(--border-color)', paddingTop: '14px' }}>
              <label className="input-label" style={{ marginBottom: '8px' }}>Assign Permission Checklist ({newRolePerms.length} selected)</label>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', maxHeight: '200px', overflowY: 'auto', padding: '8px', border: '1px solid var(--border-color)', borderRadius: '8px', backgroundColor: 'var(--search-bg)' }}>
                {matrixState.permissions.map(p => (
                  <label key={p.id} style={{ display: 'flex', alignItems: 'flex-start', gap: '8px', fontSize: '0.8rem', cursor: 'pointer', padding: '4px', borderBottom: '1px solid rgba(0,0,0,0.03)' }}>
                    <input
                      type="checkbox"
                      checked={newRolePerms.includes(p.permission_key)}
                      onChange={e => {
                        if (e.target.checked) {
                          setNewRolePerms(prev => [...prev, p.permission_key]);
                        } else {
                          setNewRolePerms(prev => prev.filter(k => k !== p.permission_key));
                        }
                      }}
                      style={{ marginTop: '3px' }}
                    />
                    <div style={{ flex: 1 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <strong>{p.display_name}</strong>
                        <span className={`badge ${p.risk_level === 'critical' ? 'danger' : p.risk_level === 'high' ? 'warning' : 'secondary'}`} style={{ fontSize: '0.62rem', padding: '1px 5px' }}>
                          {p.risk_level}
                        </span>
                      </div>
                      <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>{p.description}</span>
                    </div>
                  </label>
                ))}
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px', marginTop: '10px' }}>
              <button type="button" className="custom-button secondary" onClick={() => setShowRoleModal(false)}>Cancel</button>
              <button type="submit" className="custom-button" disabled={submittingCustomRole}>
                {submittingCustomRole ? 'Creating Role...' : 'Initialize Role'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Impact Preview Modal Overlay */}
      {matrixState.showImpactModal && (
        <div style={{
          position: 'fixed', top: 0, left: 0, width: '100vw', height: '100vh',
          backgroundColor: 'rgba(15, 23, 42, 0.4)', backdropFilter: 'blur(4px)',
          display: 'flex', justifyContent: 'center', alignItems: 'center', zIndex: 2100
        }}>
          <div className="dashboard-card animate-scale-up" style={{ width: '480px', padding: '24px', backgroundColor: 'var(--surface-color)', boxShadow: 'var(--shadow-large)' }}>
            <div style={{ borderBottom: '1px solid var(--border-color)', paddingBottom: '12px', marginBottom: '16px' }}>
              <h3 style={{ fontSize: '1.1rem', fontWeight: '800', color: '#dc2626', margin: 0 }}>
                🛡️ Confirm Critical Permission Toggle
              </h3>
              <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: '4px', margin: 0 }}>
                High-security authorization change requested. Please review affected users.
              </p>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', marginBottom: '20px' }}>
              <p style={{ fontSize: '0.86rem', color: 'var(--text-main)', margin: 0 }}>
                You are about to <strong>{!matrixState.showImpactModal.currentValue ? 'GRANT' : 'REVOKE'}</strong> the permission:
              </p>
              <div style={{ padding: '12px', backgroundColor: 'var(--search-bg)', borderRadius: '6px', border: '1px solid var(--border-color)' }}>
                <span style={{ fontWeight: '800', color: 'var(--primary)', display: 'block', fontSize: '0.88rem' }}>
                  {matrixState.showImpactModal.permName}
                </span>
                <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)', display: 'block', marginTop: '2px' }}>
                  {matrixState.showImpactModal.permKey}
                </span>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.82rem', color: 'var(--text-dark)', fontWeight: '600', marginTop: '8px' }}>
                👥 Affected Role Profile: <strong>{matrixState.showImpactModal.roleName}</strong>
              </div>

              <div style={{ fontSize: '0.82rem', marginTop: '4px' }}>
                This change will instantly affect <strong style={{ color: 'var(--primary)' }}>{matrixState.showImpactModal.affectedUsers.length}</strong> active user account(s).
                {matrixState.showImpactModal.affectedUsers.length > 0 && (
                  <div style={{ maxHeight: '100px', overflowY: 'auto', marginTop: '8px', border: '1px solid var(--border-color)', borderRadius: '6px', padding: '6px' }}>
                    {matrixState.showImpactModal.affectedUsers.map((u, i) => (
                      <div key={i} style={{ fontSize: '0.74rem', padding: '2px 0', borderBottom: '1px solid rgba(0,0,0,0.02)' }}>
                        👤 {u.name} (<code>{u.email}</code>)
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px' }}>
              <button
                type="button"
                className="custom-button secondary"
                onClick={() => setMatrixState(prev => ({ ...prev, showImpactModal: null }))}
              >
                Cancel
              </button>
              <button
                type="button"
                className="custom-button"
                style={{ backgroundColor: '#dc2626', borderColor: '#dc2626', color: 'white' }}
                onClick={() => {
                  const { roleId, permId, permKey, currentValue } = matrixState.showImpactModal;
                  togglePermission(roleId, permId, permKey, currentValue, true);
                  setMatrixState(prev => ({ ...prev, showImpactModal: null }));
                }}
              >
                Confirm Security Update
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Per-User Activity Logs Reader Modal Overlay */}
      {showUserLogModal && (
        <div style={{
          position: 'fixed', top: 0, left: 0, width: '100%', height: '100vh',
          backgroundColor: 'rgba(15, 23, 42, 0.4)', backdropFilter: 'blur(4px)',
          display: 'flex', justifyContent: 'center', alignItems: 'center', zIndex: 2000
        }}>
          <div className="glass-panel fade-in" style={{ width: '100%', maxWidth: '640px', padding: '30px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid var(--border-color)', paddingBottom: '14px', marginBottom: '20px' }}>
              <h3 style={{ fontSize: '1.1rem', fontWeight: '800', color: 'var(--text-main)' }}>User Activity Trail Ledger</h3>
              <button onClick={() => setShowUserLogModal(null)} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', fontSize: '1.2rem', cursor: 'pointer' }}>✕</button>
            </div>
            <p style={{ fontSize: '0.86rem', color: 'var(--text-muted)', marginBottom: '14px' }}>
              <strong>User Account:</strong> {showUserLogModal.name} ({showUserLogModal.email})<br />
              <strong>System Role:</strong> <span style={{ textTransform: 'capitalize' }}>{showUserLogModal.role}</span>
            </p>

            <div style={{ maxHeight: '280px', overflowY: 'auto', border: '1px solid var(--border-color)', borderRadius: 'var(--radius-sm)' }}>
              {loadingUserLogs ? (
                <p style={{ textAlign: 'center', padding: '30px', color: 'var(--text-muted)' }}>Retrieving user activity segments...</p>
              ) : userLogs.length === 0 ? (
                <p style={{ textAlign: 'center', padding: '30px', color: 'var(--text-muted)' }}>No database log entries registered for this user.</p>
              ) : (
                <table className="custom-table" style={{ fontSize: '0.8rem' }}>
                  <thead>
                    <tr>
                      <th>Action</th>
                      <th>Details</th>
                      <th>Timestamp</th>
                    </tr>
                  </thead>
                  <tbody>
                    {userLogs.map((log, idx) => (
                      <tr key={idx}>
                        <td style={{ fontWeight: '850', color: 'var(--primary)' }}>{log.action_type}</td>
                        <td style={{ color: 'var(--text-dark)' }}>{log.description || log.details}</td>
                        <td style={{ color: 'var(--text-muted)', fontSize: '0.74rem' }}>{new Date(log.timestamp).toLocaleString()}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '20px' }}>
              <button className="custom-button secondary" onClick={() => setShowUserLogModal(null)}>Dismiss</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default UserManagement;
