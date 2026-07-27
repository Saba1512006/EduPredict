import sqlite3
from werkzeug.security import generate_password_hash, check_password_hash
from config import Config
from repositories import UserRepository
from security import normalize_email, validate_email, validate_password, validate_role


def _validate_account_credentials(email, password, role):
    email = normalize_email(email)
    if not validate_email(email):
        return False, "A valid email address is required", email
    role_valid, role_message = validate_role(role)
    if not role_valid:
        return False, role_message, email
    password_valid, password_message = validate_password(password)
    if not password_valid:
        return False, password_message, email
    return True, "Credentials are valid", email


def _add_legacy_column_if_missing(cursor, table_name, column_name, definition):
    columns = {
        row[1] for row in cursor.execute(f"PRAGMA table_info({table_name})").fetchall()
    }
    if column_name not in columns:
        cursor.execute(
            f"ALTER TABLE {table_name} ADD COLUMN {column_name} {definition}"
        )

def get_db_connection(enforce_foreign_keys=True):
    db_path = Config.get_sqlite_path()
    conn = sqlite3.connect(db_path)
    conn.row_factory = sqlite3.Row
    conn.execute(f"PRAGMA foreign_keys = {'ON' if enforce_foreign_keys else 'OFF'}")
    conn.execute("PRAGMA busy_timeout = 30000")
    return conn

def init_db(seed_demo=None):
    # The inspected legacy bootstrap inserts a few historical demo rows before
    # their parent profiles exist. Keep constraints disabled only for this
    # compatibility bootstrap; all runtime connections and ORM sessions enforce
    # foreign keys.
    conn = get_db_connection(enforce_foreign_keys=False)
    cursor = conn.cursor()
    
    # 1. Master Authentication & Roles table
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            email TEXT UNIQUE NOT NULL,
            password_hash TEXT NOT NULL,
            name TEXT NOT NULL,
            role TEXT NOT NULL,
            department TEXT,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    ''')
    
    # 2. Students profile detail table
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS students (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER UNIQUE,
            student_id TEXT UNIQUE NOT NULL,
            name TEXT NOT NULL,
            email TEXT UNIQUE NOT NULL,
            gender TEXT,
            age INTEGER,
            department TEXT,
            semester TEXT,
            attendance INTEGER,
            gpa REAL,
            lms_logins INTEGER,
            study_hours INTEGER,
            status TEXT DEFAULT 'Active',
            photo_url TEXT,
            FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
        )
    ''')
    _add_legacy_column_if_missing(cursor, "students", "photo_url", "TEXT")
    
    # 3. Teachers profile detail table
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS teachers (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER UNIQUE,
            employee_id TEXT UNIQUE NOT NULL,
            name TEXT NOT NULL,
            email TEXT UNIQUE NOT NULL,
            department TEXT,
            subject TEXT,
            classes TEXT,
            photo_url TEXT,
            FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
        )
    ''')
    _add_legacy_column_if_missing(cursor, "teachers", "photo_url", "TEXT")
    
    # 4. Analysts profile detail table
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS analysts (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER UNIQUE,
            analyst_id TEXT UNIQUE NOT NULL,
            name TEXT NOT NULL,
            email TEXT UNIQUE NOT NULL,
            department TEXT,
            status TEXT DEFAULT 'Active',
            photo_url TEXT,
            FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
        )
    ''')
    _add_legacy_column_if_missing(cursor, "analysts", "photo_url", "TEXT")
    
    # 5. Audit Trail / Activity Logs table
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS audit_trail (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            user_email TEXT NOT NULL,
            action_type TEXT NOT NULL,
            description TEXT NOT NULL,
            ip_address TEXT
        )
    ''')

    # 6. Hadoop Job Queue Logs table
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS hadoop_jobs (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            job_id TEXT UNIQUE NOT NULL,
            name TEXT NOT NULL,
            status TEXT NOT NULL,
            started_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            duration TEXT,
            error_log TEXT
        )
    ''')

    # 7. ML Model Versioning table
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS model_versions (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            version_id TEXT UNIQUE NOT NULL,
            accuracy REAL NOT NULL,
            precision REAL NOT NULL,
            recall REAL NOT NULL,
            f1_score REAL NOT NULL,
            trained_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            is_active INTEGER DEFAULT 0
        )
    ''')

    # 8. Integrations & System Settings table
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS system_settings (
            key TEXT PRIMARY KEY,
            value TEXT NOT NULL
        )
    ''')

    # 9. Student Homework Assignments Submissions table
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS student_assignments (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            student_id TEXT NOT NULL,
            course_code TEXT NOT NULL,
            assignment_name TEXT NOT NULL,
            file_name TEXT NOT NULL,
            file_path TEXT NOT NULL,
            submitted_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            status TEXT DEFAULT 'Submitted',
            grade TEXT
        )
    ''')

    # 10. Teacher-configured Course Assignments table
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS course_assignments (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            course_code TEXT NOT NULL,
            assignment_name TEXT NOT NULL,
            due_date TEXT NOT NULL,
            required_format TEXT NOT NULL,
            priority TEXT DEFAULT 'Medium',
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    ''')

    # Seed default course assignments if empty
    cursor.execute("SELECT COUNT(*) FROM course_assignments")
    if cursor.fetchone()[0] == 0:
        cursor.execute('''
            INSERT INTO course_assignments (course_code, assignment_name, due_date, required_format, priority)
            VALUES 
            ('CS-302', 'Lab 4: Hadoop HDFS Block Storage Map', '2026-07-02 23:59', 'pdf', 'High'),
            ('CS-310', 'Quiz 2: Distributed consensus algorithms', '2026-07-04 12:00', 'zip', 'Medium'),
            ('SE-308', 'Assignment 1: UML Statechart Designs', '2026-06-28 23:59', 'docx', 'Low')
        ''')

    # --- PRODUCTION-GRADE MULTI-SEMESTER SYLLABUS SCHEMAS ---
    
    # Table 1: departments
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS departments (
            dept_code     TEXT PRIMARY KEY,
            dept_name     TEXT NOT NULL UNIQUE,
            faculty       TEXT NOT NULL,
            head_name     TEXT,
            created_at    DATETIME DEFAULT CURRENT_TIMESTAMP
        )
    ''')

    # Table 2: grading_schema
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS grading_schema (
            grade_letter   TEXT PRIMARY KEY,
            grade_points   REAL NOT NULL,
            min_percentage INTEGER NOT NULL,
            max_percentage INTEGER NOT NULL,
            is_passing     INTEGER NOT NULL DEFAULT 1,
            label          TEXT
        )
    ''')

    # Table 3: semester_config
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS semester_config (
            semester_id      TEXT PRIMARY KEY,
            label            TEXT NOT NULL,
            academic_year    TEXT NOT NULL,
            term             TEXT NOT NULL CHECK(term IN ('Fall','Spring','Summer')),
            start_date       DATE NOT NULL,
            end_date         DATE NOT NULL,
            enrollment_open  DATE NOT NULL,
            enrollment_close DATE NOT NULL,
            is_active        INTEGER DEFAULT 0,
            max_credit_load  INTEGER DEFAULT 21,
            min_credit_load  INTEGER DEFAULT 9
        )
    ''')

    # Table 4: courses
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS courses (
            course_code      TEXT PRIMARY KEY,
            course_name      TEXT NOT NULL,
            credits          INTEGER NOT NULL CHECK(credits BETWEEN 1 AND 6),
            dept_code        TEXT NOT NULL,
            level            INTEGER NOT NULL CHECK(level IN (100,200,300,400,500)),
            course_type      TEXT NOT NULL CHECK(course_type IN ('Core','Elective','Lab','Thesis')),
            max_seats        INTEGER DEFAULT 40,
            description      TEXT,
            is_active        INTEGER DEFAULT 1,
            created_at       DATETIME DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (dept_code) REFERENCES departments(dept_code)
        )
    ''')

    # Table 5: course_prerequisites
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS course_prerequisites (
            id                INTEGER PRIMARY KEY AUTOINCREMENT,
            course_code       TEXT NOT NULL,
            prerequisite_code TEXT NOT NULL,
            min_grade         TEXT DEFAULT 'C',
            is_corequisite    INTEGER DEFAULT 0,
            FOREIGN KEY (course_code)       REFERENCES courses(course_code),
            FOREIGN KEY (prerequisite_code) REFERENCES courses(course_code),
            UNIQUE(course_code, prerequisite_code)
        )
    ''')

    # Table 6: student_enrollments
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS student_enrollments (
            id              INTEGER PRIMARY KEY AUTOINCREMENT,
            student_id      TEXT NOT NULL,
            semester_id     TEXT NOT NULL,
            course_code     TEXT NOT NULL,
            section         TEXT DEFAULT 'A',
            enrollment_date DATETIME DEFAULT CURRENT_TIMESTAMP,
            grade           TEXT DEFAULT NULL,
            grade_points    REAL DEFAULT NULL,
            marks_obtained  REAL DEFAULT NULL,
            status          TEXT DEFAULT 'In Progress'
                            CHECK(status IN ('In Progress','Cleared','Failed','Withdrawn','Repeat')),
            is_repeat       INTEGER DEFAULT 0,
            repeat_count    INTEGER DEFAULT 0,
            enrolled_by     TEXT NOT NULL,
            last_updated_by TEXT,
            last_updated_at DATETIME,
            FOREIGN KEY (student_id)  REFERENCES students(student_id),
            FOREIGN KEY (semester_id) REFERENCES semester_config(semester_id),
            FOREIGN KEY (course_code) REFERENCES courses(course_code),
            FOREIGN KEY (grade)       REFERENCES grading_schema(grade_letter),
            UNIQUE(student_id, semester_id, course_code)
        )
    ''')

    # Table 7: grade_history
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS grade_history (
            id              INTEGER PRIMARY KEY AUTOINCREMENT,
            enrollment_id   INTEGER NOT NULL,
            old_grade       TEXT,
            new_grade       TEXT,
            old_status      TEXT,
            new_status      TEXT,
            changed_by      TEXT NOT NULL,
            change_reason   TEXT,
            changed_at      DATETIME DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (enrollment_id) REFERENCES student_enrollments(id)
        )
    ''')

    # Table 8: academic_standing
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS academic_standing (
            id               INTEGER PRIMARY KEY AUTOINCREMENT,
            student_id       TEXT NOT NULL,
            semester_id      TEXT NOT NULL,
            semester_gpa     REAL NOT NULL,
            cumulative_cgpa  REAL NOT NULL,
            total_credits_attempted  INTEGER NOT NULL,
            total_credits_earned     INTEGER NOT NULL,
            backlogs_count   INTEGER DEFAULT 0,
            standing         TEXT NOT NULL
                             CHECK(standing IN ('Good Standing','Academic Warning','Academic Probation','Academic Dismissal')),
            calculated_at    DATETIME DEFAULT CURRENT_TIMESTAMP,
            UNIQUE(student_id, semester_id)
        )
    ''')

    # Table 9: exam_schedule
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS exam_schedule (
            id              INTEGER PRIMARY KEY AUTOINCREMENT,
            course_code     TEXT NOT NULL,
            semester_id     TEXT NOT NULL,
            exam_date       TEXT NOT NULL,
            start_time      TEXT NOT NULL,
            end_time        TEXT NOT NULL,
            room_allocated  TEXT NOT NULL,
            invigilator_id  INTEGER NOT NULL,
            FOREIGN KEY (course_code) REFERENCES courses(course_code),
            FOREIGN KEY (semester_id) REFERENCES semester_config(semester_id),
            FOREIGN KEY (invigilator_id) REFERENCES teachers(id)
        )
    ''')

    # Table 10: exam_seating
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS exam_seating (
            id               INTEGER PRIMARY KEY AUTOINCREMENT,
            exam_schedule_id INTEGER NOT NULL,
            student_id       TEXT NOT NULL,
            seat_number      TEXT NOT NULL,
            FOREIGN KEY (exam_schedule_id) REFERENCES exam_schedule(id),
            FOREIGN KEY (student_id) REFERENCES students(student_id),
            UNIQUE(exam_schedule_id, student_id)
        )
    ''')

    # Table 11: wellness_checkins
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS wellness_checkins (
            id            INTEGER PRIMARY KEY AUTOINCREMENT,
            student_id    TEXT NOT NULL,
            feeling_score INTEGER NOT NULL,
            stress_level  INTEGER NOT NULL,
            needs_support INTEGER NOT NULL,
            created_at    TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (student_id) REFERENCES students(student_id)
        )
    ''')

    # RBAC Tables
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS permissions (
            id            INTEGER PRIMARY KEY AUTOINCREMENT,
            permission_key TEXT NOT NULL UNIQUE,
            display_name   TEXT NOT NULL,
            description    TEXT NOT NULL,
            category       TEXT NOT NULL,
            risk_level     TEXT DEFAULT 'low'
                           CHECK(risk_level IN ('low','medium','high','critical')),
            is_active      INTEGER DEFAULT 1,
            created_at     DATETIME DEFAULT CURRENT_TIMESTAMP
        )
    ''')

    cursor.execute('''
        CREATE TABLE IF NOT EXISTS roles (
            id             INTEGER PRIMARY KEY AUTOINCREMENT,
            role_key       TEXT NOT NULL UNIQUE,
            display_name   TEXT NOT NULL,
            description    TEXT,
            is_system_role INTEGER DEFAULT 0,
            is_active      INTEGER DEFAULT 1,
            color_hex      TEXT DEFAULT '#888780',
            created_by     TEXT,
            created_at     DATETIME DEFAULT CURRENT_TIMESTAMP,
            updated_at     DATETIME DEFAULT CURRENT_TIMESTAMP
        )
    ''')

    cursor.execute('''
        CREATE TABLE IF NOT EXISTS role_permissions (
            id            INTEGER PRIMARY KEY AUTOINCREMENT,
            role_id       INTEGER NOT NULL,
            permission_id INTEGER NOT NULL,
            granted       INTEGER DEFAULT 0,
            granted_by    TEXT NOT NULL,
            granted_at    DATETIME DEFAULT CURRENT_TIMESTAMP,
            expires_at    DATETIME DEFAULT NULL,
            FOREIGN KEY (role_id)       REFERENCES roles(id) ON DELETE CASCADE,
            FOREIGN KEY (permission_id) REFERENCES permissions(id),
            UNIQUE(role_id, permission_id)
        )
    ''')

    cursor.execute('''
        CREATE TABLE IF NOT EXISTS permission_audit_log (
            id              INTEGER PRIMARY KEY AUTOINCREMENT,
            role_id         INTEGER,
            permission_id   INTEGER,
            action          TEXT NOT NULL,
            old_value       INTEGER,
            new_value       INTEGER,
            changed_by      TEXT NOT NULL,
            change_reason   TEXT,
            ip_address      TEXT,
            user_agent      TEXT,
            changed_at      DATETIME DEFAULT CURRENT_TIMESTAMP
        )
    ''')

    # Performance Indexes for RBAC
    cursor.execute("CREATE INDEX IF NOT EXISTS idx_rp_role_id ON role_permissions(role_id)")
    cursor.execute("CREATE INDEX IF NOT EXISTS idx_rp_perm_id ON role_permissions(permission_id)")
    cursor.execute("CREATE INDEX IF NOT EXISTS idx_rp_granted ON role_permissions(granted)")
    cursor.execute("CREATE INDEX IF NOT EXISTS idx_audit_role ON permission_audit_log(role_id)")
    cursor.execute("CREATE INDEX IF NOT EXISTS idx_audit_changed ON permission_audit_log(changed_at)")

    # Performance Indexes
    cursor.execute("CREATE INDEX IF NOT EXISTS idx_enrollments_student ON student_enrollments(student_id)")
    cursor.execute("CREATE INDEX IF NOT EXISTS idx_enrollments_semester ON student_enrollments(semester_id)")
    cursor.execute("CREATE INDEX IF NOT EXISTS idx_enrollments_course ON student_enrollments(course_code)")
    cursor.execute("CREATE INDEX IF NOT EXISTS idx_enrollments_status ON student_enrollments(status)")
    cursor.execute("CREATE INDEX IF NOT EXISTS idx_standing_student ON academic_standing(student_id)")
    cursor.execute("CREATE INDEX IF NOT EXISTS idx_grade_history_enroll ON grade_history(enrollment_id)")
    cursor.execute("CREATE INDEX IF NOT EXISTS idx_exams_course ON exam_schedule(course_code)")
    cursor.execute("CREATE INDEX IF NOT EXISTS idx_exams_semester ON exam_schedule(semester_id)")
    cursor.execute("CREATE INDEX IF NOT EXISTS idx_seating_student ON exam_seating(student_id)")
    cursor.execute("CREATE INDEX IF NOT EXISTS idx_wellness_student ON wellness_checkins(student_id)")

    # --- SEED PRODUCTION DATA ---
    
    # 1. Seed departments
    cursor.execute("SELECT COUNT(*) FROM departments")
    if cursor.fetchone()[0] == 0:
        cursor.execute("INSERT INTO departments (dept_code, dept_name, faculty, head_name) VALUES ('CS', 'Computer Science', 'Faculty of Engineering', 'Dr. Adnan Zaidi')")
        cursor.execute("INSERT INTO departments (dept_code, dept_name, faculty, head_name) VALUES ('SE', 'Software Engineering', 'Faculty of Computing', 'Prof. Saima Khan')")

    # 2. Seed grading schema
    cursor.execute("SELECT COUNT(*) FROM grading_schema")
    if cursor.fetchone()[0] == 0:
        cursor.execute("INSERT INTO grading_schema VALUES ('A',  4.0, 90, 100, 1, 'Excellent')")
        cursor.execute("INSERT INTO grading_schema VALUES ('A-', 3.7, 85, 89,  1, 'Very Good')")
        cursor.execute("INSERT INTO grading_schema VALUES ('B+', 3.3, 80, 84,  1, 'Good')")
        cursor.execute("INSERT INTO grading_schema VALUES ('B',  3.0, 75, 79,  1, 'Satisfactory')")
        cursor.execute("INSERT INTO grading_schema VALUES ('B-', 2.7, 70, 74,  1, 'Average')")
        cursor.execute("INSERT INTO grading_schema VALUES ('C+', 2.3, 65, 69,  1, 'Below Average')")
        cursor.execute("INSERT INTO grading_schema VALUES ('C',  2.0, 60, 64,  1, 'Passing')")
        cursor.execute("INSERT INTO grading_schema VALUES ('F',  0.0,  0, 59,  0, 'Fail')")
        cursor.execute("INSERT INTO grading_schema VALUES ('W',  0.0,  0,  0,  0, 'Withdrawn')")
        cursor.execute("INSERT INTO grading_schema VALUES ('I',  0.0,  0,  0,  0, 'Incomplete')")

    # 3. Seed semester config
    cursor.execute("SELECT COUNT(*) FROM semester_config")
    if cursor.fetchone()[0] == 0:
        cursor.execute("INSERT INTO semester_config (semester_id, label, academic_year, term, start_date, end_date, enrollment_open, enrollment_close, is_active, max_credit_load, min_credit_load) VALUES ('2024-FALL', 'Fall Semester 2024', '2024', 'Fall', '2024-09-01', '2025-01-15', '2024-08-15', '2024-08-30', 0, 21, 9)")
        cursor.execute("INSERT INTO semester_config (semester_id, label, academic_year, term, start_date, end_date, enrollment_open, enrollment_close, is_active, max_credit_load, min_credit_load) VALUES ('2025-SPRING', 'Spring Semester 2025', '2025', 'Spring', '2025-02-01', '2025-06-15', '2025-01-15', '2025-01-30', 1, 21, 9)")

    # 4. Seed courses
    cursor.execute("SELECT COUNT(*) FROM courses")
    if cursor.fetchone()[0] == 0:
        cursor.execute("INSERT INTO courses (course_code, course_name, credits, dept_code, level, course_type, max_seats, description, is_active) VALUES ('CS-302', 'Software Architecture', 3, 'CS', 300, 'Core', 40, 'Design patterns and components', 1)")
        cursor.execute("INSERT INTO courses (course_code, course_name, credits, dept_code, level, course_type, max_seats, description, is_active) VALUES ('CS-310', 'Distributed Database Systems', 4, 'CS', 300, 'Core', 40, 'Big data clustering and consensus', 1)")
        cursor.execute("INSERT INTO courses (course_code, course_name, credits, dept_code, level, course_type, max_seats, description, is_active) VALUES ('SE-308', 'Data Warehousing & Mining', 3, 'SE', 300, 'Core', 40, 'Extraction, transform, and mining', 1)")
        cursor.execute("INSERT INTO courses (course_code, course_name, credits, dept_code, level, course_type, max_seats, description, is_active) VALUES ('EE-101', 'Intro to Electrical Engineering', 3, 'CS', 100, 'Elective', 40, 'Basic circuit designs', 1)")

    # Seed course prerequisites
    cursor.execute("SELECT COUNT(*) FROM course_prerequisites")
    if cursor.fetchone()[0] == 0:
        cursor.execute("INSERT INTO course_prerequisites (course_code, prerequisite_code, min_grade, is_corequisite) VALUES ('SE-308', 'CS-302', 'C', 0)")
        cursor.execute("INSERT INTO course_prerequisites (course_code, prerequisite_code, min_grade, is_corequisite) VALUES ('CS-310', 'CS-302', 'C', 0)")

    # 5. Seed default student enrollments for existing student ST1002
    cursor.execute("SELECT COUNT(*) FROM student_enrollments")
    if cursor.fetchone()[0] == 0:
        # Fall 2024 cleared courses
        cursor.execute("INSERT INTO student_enrollments (student_id, semester_id, course_code, section, grade, grade_points, marks_obtained, status, enrolled_by) VALUES ('ST1002', '2024-FALL', 'EE-101', 'A', 'A', 4.0, 95.0, 'Cleared', 'admin')")
        cursor.execute("INSERT INTO student_enrollments (student_id, semester_id, course_code, section, grade, grade_points, marks_obtained, status, enrolled_by) VALUES ('ST1002', '2024-FALL', 'CS-302', 'A', 'B+', 3.3, 83.0, 'Cleared', 'admin')")
        # Spring 2025 in progress courses
        cursor.execute("INSERT INTO student_enrollments (student_id, semester_id, course_code, section, grade, grade_points, marks_obtained, status, enrolled_by) VALUES ('ST1002', '2025-SPRING', 'CS-310', 'A', NULL, NULL, NULL, 'In Progress', 'admin')")
        cursor.execute("INSERT INTO student_enrollments (student_id, semester_id, course_code, section, grade, grade_points, marks_obtained, status, enrolled_by) VALUES ('ST1002', '2025-SPRING', 'SE-308', 'A', NULL, NULL, NULL, 'In Progress', 'admin')")

    # 6. Seed academic standing for ST1002
    cursor.execute("SELECT COUNT(*) FROM academic_standing")
    if cursor.fetchone()[0] == 0:
        cursor.execute("INSERT INTO academic_standing (student_id, semester_id, semester_gpa, cumulative_cgpa, total_credits_attempted, total_credits_earned, backlogs_count, standing) VALUES ('ST1002', '2024-FALL', 3.65, 3.65, 6, 6, 0, 'Good Standing')")
    
    # Model versions are created only by genuine reproducible training. Older
    # development rows are preserved and labelled legacy_unverified by
    # migration 007; new databases receive no fabricated model metrics.

    # Phase 7 never seeds completed Hadoop jobs. Existing legacy rows are
    # preserved by migration 006 and exposed as legacy/unverified evidence.

    # Seed permissions
    cursor.execute("SELECT COUNT(*) FROM permissions")
    if cursor.fetchone()[0] == 0:
        perms_seed = [
            ('read_academic_records',  'Read academic records',  'View student grades, GPA, transcript',            'academic', 'low'),
            ('write_academic_records', 'Write academic records', 'Edit grades, update enrollment status',           'academic', 'high'),
            ('read_system_logs',       'Read system logs',       'View audit trails and error logs',                'system',   'medium'),
            ('write_dataset_staging',  'Write dataset staging',  'Upload and modify datasets in HDFS staging',      'data',     'high'),
            ('train_ml_models',        'Train ML models',        'Trigger reproducible model training jobs',        'ml',       'critical'),
            ('manage_users',           'Manage users',           'Create, edit, deactivate user accounts',          'admin',    'critical'),
            ('view_analytics',         'View analytics',         'Access reports and prediction dashboards',        'analytics','low'),
            ('export_data',            'Export data',            'Download reports as PDF/Excel',                   'data',     'medium'),
            ('manage_alerts',          'Manage alerts',          'Configure alert thresholds and rules',            'system',   'medium'),
            ('manage_roles',           'Manage roles',           'Create and modify role permission profiles',      'admin',    'critical'),
            ('view_hadoop_cluster',    'View Hadoop cluster',    'Monitor HDFS jobs and cluster health',            'infra',    'medium'),
            ('manage_hadoop_jobs',     'Manage Hadoop jobs',     'Start, stop, restart Hadoop processing jobs',     'infra',    'critical'),
            ('read_student_pii',       'Read student PII',       'Access personally identifiable student data',     'privacy',  'high'),
            ('manage_exam_schedule',   'Manage exam schedule',   'Create and modify exam timetables',               'academic', 'medium'),
            ('view_fee_records',       'View fee records',       'Access student financial status',                 'finance',  'high')
        ]
        cursor.executemany("INSERT INTO permissions (permission_key, display_name, description, category, risk_level) VALUES (?, ?, ?, ?, ?)", perms_seed)

    # Seed roles
    cursor.execute("SELECT COUNT(*) FROM roles")
    if cursor.fetchone()[0] == 0:
        roles_seed = [
            ('super_admin',      'Super Admin',      'Full system access, no restrictions',          1, '#1D9E75'),
            ('faculty_teacher',  'Teacher / Faculty','Academic data access, own classes only',       1, '#378ADD'),
            ('analyst_agent',    'Analyst Agent',    'Read-only analytics and system log access',    1, '#BA7517'),
            ('student',          'Student',          'Self-data access only',                        1, '#7F77DD')
        ]
        cursor.executemany("INSERT INTO roles (role_key, display_name, description, is_system_role, color_hex) VALUES (?, ?, ?, ?, ?)", roles_seed)

    # Seed role_permissions (Super Admin gets all)
    cursor.execute("SELECT COUNT(*) FROM role_permissions")
    if cursor.fetchone()[0] == 0:
        cursor.execute("""
            INSERT INTO role_permissions (role_id, permission_id, granted, granted_by)
            SELECT r.id, p.id, 1, 'system'
            FROM roles r, permissions p
            WHERE r.role_key = 'super_admin'
        """)
        # Seed Teacher gets read_academic_records, manage_exam_schedule, view_analytics
        cursor.execute("""
            INSERT INTO role_permissions (role_id, permission_id, granted, granted_by)
            SELECT r.id, p.id, 1, 'system'
            FROM roles r, permissions p
            WHERE r.role_key = 'faculty_teacher'
            AND p.permission_key IN ('read_academic_records', 'manage_exam_schedule', 'view_analytics')
        """)
        # Seed Analyst gets read_academic_records, read_system_logs, view_analytics, view_hadoop_cluster
        cursor.execute("""
            INSERT INTO role_permissions (role_id, permission_id, granted, granted_by)
            SELECT r.id, p.id, 1, 'system'
            FROM roles r, permissions p
            WHERE r.role_key = 'analyst_agent'
            AND p.permission_key IN ('read_academic_records', 'read_system_logs', 'view_analytics', 'view_hadoop_cluster')
        """)
        # Seed Student gets read_academic_records
        cursor.execute("""
            INSERT INTO role_permissions (role_id, permission_id, granted, granted_by)
            SELECT r.id, p.id, 1, 'system'
            FROM roles r, permissions p
            WHERE r.role_key = 'student'
            AND p.permission_key IN ('read_academic_records')
        """)

    # Teacher portal tables
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS teacher_class_assignments (
            id           INTEGER PRIMARY KEY AUTOINCREMENT,
            teacher_id   INTEGER NOT NULL,
            course_code  TEXT NOT NULL,
            semester_id  TEXT NOT NULL,
            section      TEXT DEFAULT 'A',
            room         TEXT,
            assigned_by  TEXT NOT NULL,
            assigned_at  DATETIME DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (teacher_id)  REFERENCES users(id),
            FOREIGN KEY (course_code) REFERENCES courses(course_code),
            FOREIGN KEY (semester_id) REFERENCES semester_config(semester_id),
            UNIQUE(teacher_id, course_code, semester_id, section)
        )
    ''')

    cursor.execute('''
        CREATE TABLE IF NOT EXISTS attendance_sessions (
            id           INTEGER PRIMARY KEY AUTOINCREMENT,
            course_code  TEXT NOT NULL,
            semester_id  TEXT NOT NULL,
            teacher_id   INTEGER NOT NULL,
            session_date DATE NOT NULL,
            session_type TEXT DEFAULT 'lecture'
                         CHECK(session_type IN ('lecture','lab','tutorial','makeup')),
            topic_covered TEXT,
            marked_at    DATETIME,
            is_locked    INTEGER DEFAULT 0,
            UNIQUE(course_code, semester_id, session_date, session_type)
        )
    ''')

    cursor.execute('''
        CREATE TABLE IF NOT EXISTS attendance_records (
            id            INTEGER PRIMARY KEY AUTOINCREMENT,
            session_id    INTEGER NOT NULL,
            student_id    TEXT NOT NULL,
            status        TEXT NOT NULL
                          CHECK(status IN ('Present','Absent','Late','Leave')),
            leave_request_id INTEGER DEFAULT NULL,
            marked_by     TEXT NOT NULL,
            marked_at     DATETIME DEFAULT CURRENT_TIMESTAMP,
            edit_reason   TEXT,
            FOREIGN KEY (session_id) REFERENCES attendance_sessions(id),
            FOREIGN KEY (student_id) REFERENCES students(student_id),
            UNIQUE(session_id, student_id)
        )
    ''')

    cursor.execute('''
        CREATE TABLE IF NOT EXISTS attendance_edits (
            id           INTEGER PRIMARY KEY AUTOINCREMENT,
            record_id    INTEGER NOT NULL,
            old_status   TEXT,
            new_status   TEXT,
            edited_by    TEXT NOT NULL,
            edit_reason  TEXT NOT NULL,
            edited_at    DATETIME DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (record_id) REFERENCES attendance_records(id)
        )
    ''')

    cursor.execute('''
        CREATE TABLE IF NOT EXISTS grade_components (
            id             INTEGER PRIMARY KEY AUTOINCREMENT,
            course_code    TEXT NOT NULL,
            semester_id    TEXT NOT NULL,
            component_name TEXT NOT NULL,
            max_marks      REAL NOT NULL,
            weight_percent REAL NOT NULL,
            component_type TEXT CHECK(component_type IN
                           ('assignment','quiz','midterm','final','lab','project')),
            created_by     TEXT NOT NULL,
            UNIQUE(course_code, semester_id, component_name)
        )
    ''')

    cursor.execute('''
        CREATE TABLE IF NOT EXISTS student_marks (
            id              INTEGER PRIMARY KEY AUTOINCREMENT,
            student_id      TEXT NOT NULL,
            component_id    INTEGER NOT NULL,
            marks_obtained  REAL,
            is_absent       INTEGER DEFAULT 0,
            is_exempted     INTEGER DEFAULT 0,
            feedback        TEXT,
            entered_by      TEXT NOT NULL,
            entered_at      DATETIME DEFAULT CURRENT_TIMESTAMP,
            updated_by      TEXT,
            updated_at      DATETIME,
            FOREIGN KEY (student_id)   REFERENCES students(student_id),
            FOREIGN KEY (component_id) REFERENCES grade_components(id),
            UNIQUE(student_id, component_id)
        )
    ''')

    cursor.execute('''
        CREATE TABLE IF NOT EXISTS assignments (
            id               INTEGER PRIMARY KEY AUTOINCREMENT,
            course_code      TEXT NOT NULL,
            semester_id      TEXT NOT NULL,
            teacher_id       INTEGER NOT NULL,
            title            TEXT NOT NULL,
            description      TEXT,
            total_marks      REAL NOT NULL,
            due_datetime     DATETIME NOT NULL,
            submission_type  TEXT DEFAULT 'file',
            late_policy      TEXT DEFAULT 'not_accepted'
                             CHECK(late_policy IN
                             ('not_accepted','accepted','penalty_10','penalty_20')),
            status           TEXT DEFAULT 'draft'
                             CHECK(status IN ('draft','published','closed')),
            component_id     INTEGER,
            created_at       DATETIME DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (component_id) REFERENCES grade_components(id)
        )
    ''')

    cursor.execute('''
        CREATE TABLE IF NOT EXISTS assignment_submissions (
            id              INTEGER PRIMARY KEY AUTOINCREMENT,
            assignment_id   INTEGER NOT NULL,
            student_id      TEXT NOT NULL,
            submitted_at    DATETIME DEFAULT CURRENT_TIMESTAMP,
            file_path       TEXT,
            submission_text TEXT,
            is_late         INTEGER DEFAULT 0,
            marks_awarded   REAL,
            feedback        TEXT,
            graded_by       TEXT,
            graded_at       DATETIME,
            status          TEXT DEFAULT 'submitted'
                            CHECK(status IN
                            ('submitted','graded','returned','exempted')),
            FOREIGN KEY (assignment_id) REFERENCES assignments(id),
            FOREIGN KEY (student_id)    REFERENCES students(student_id),
            UNIQUE(assignment_id, student_id)
        )
    ''')

    cursor.execute('''
        CREATE TABLE IF NOT EXISTS teacher_interventions (
            id           INTEGER PRIMARY KEY AUTOINCREMENT,
            teacher_id   INTEGER NOT NULL,
            student_id   TEXT NOT NULL,
            course_code  TEXT NOT NULL,
            action_type  TEXT NOT NULL,
            notes        TEXT NOT NULL,
            outcome      TEXT,
            logged_at    DATETIME DEFAULT CURRENT_TIMESTAMP,
            followup_date DATE
        )
    ''')

    cursor.execute('''
        CREATE TABLE IF NOT EXISTS course_materials (
            id            INTEGER PRIMARY KEY AUTOINCREMENT,
            course_code   TEXT NOT NULL,
            semester_id   TEXT NOT NULL,
            teacher_id    INTEGER NOT NULL,
            title         TEXT NOT NULL,
            material_type TEXT CHECK(material_type IN
                          ('slides','notes','lab','reference','assignment_brief','other')),
            file_path     TEXT NOT NULL,
            week_number   INTEGER,
            topic_tag     TEXT,
            release_date  DATE,
            is_visible    INTEGER DEFAULT 1,
            version       INTEGER DEFAULT 1,
            uploaded_at   DATETIME DEFAULT CURRENT_TIMESTAMP
        )
    ''')

    cursor.execute('''
        CREATE TABLE IF NOT EXISTS leave_requests (
            id           INTEGER PRIMARY KEY AUTOINCREMENT,
            student_id   TEXT NOT NULL,
            course_code  TEXT NOT NULL,
            semester_id  TEXT NOT NULL,
            leave_date   DATE NOT NULL,
            reason       TEXT NOT NULL,
            supporting_doc TEXT,
            status       TEXT DEFAULT 'Pending' CHECK(status IN ('Pending','Approved','Rejected')),
            rejection_reason TEXT,
            reviewed_by  TEXT,
            reviewed_at  DATETIME,
            created_at   DATETIME DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (student_id) REFERENCES students(student_id),
            FOREIGN KEY (course_code) REFERENCES courses(course_code)
        )
    ''')

    # Analyst Portal Tables
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS analyst_queries (
            id              INTEGER PRIMARY KEY AUTOINCREMENT,
            analyst_id      TEXT NOT NULL,
            query_name      TEXT,
            query_type      TEXT CHECK(query_type IN ('visual_builder','saved','scheduled')),
            query_definition JSON NOT NULL,
            execution_time_ms INTEGER,
            rows_returned   INTEGER,
            data_scanned_mb REAL,
            executed_at     DATETIME DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (analyst_id) REFERENCES users(email)
        )
    ''')

    cursor.execute('''
        CREATE TABLE IF NOT EXISTS saved_queries (
            id              INTEGER PRIMARY KEY AUTOINCREMENT,
            analyst_id      TEXT NOT NULL,
            title           TEXT NOT NULL,
            description     TEXT,
            query_definition JSON NOT NULL,
            is_shared       INTEGER DEFAULT 0,
            shared_with     JSON,
            created_at      DATETIME DEFAULT CURRENT_TIMESTAMP,
            updated_at      DATETIME DEFAULT CURRENT_TIMESTAMP
        )
    ''')

    cursor.execute('''
        CREATE TABLE IF NOT EXISTS anomalies (
            id              INTEGER PRIMARY KEY AUTOINCREMENT,
            anomaly_type    TEXT NOT NULL CHECK(anomaly_type IN ('data','model','pipeline','statistical')),
            title           TEXT NOT NULL,
            description     TEXT NOT NULL,
            severity        TEXT NOT NULL CHECK(severity IN ('low','medium','high','critical')),
            affected_segment TEXT,
            detection_method TEXT,
            detected_value  REAL,
            expected_range  JSON,
            status          TEXT DEFAULT 'new' CHECK(status IN ('new','investigating','resolved','escalated','false_positive')),
            assigned_to     TEXT,
            resolved_by     TEXT,
            resolution_notes TEXT,
            detected_at     DATETIME DEFAULT CURRENT_TIMESTAMP,
            resolved_at     DATETIME,
            FOREIGN KEY (assigned_to) REFERENCES users(email)
        )
    ''')

    cursor.execute('''
        CREATE TABLE IF NOT EXISTS anomaly_notes (
            id              INTEGER PRIMARY KEY AUTOINCREMENT,
            anomaly_id      INTEGER NOT NULL,
            analyst_id      TEXT NOT NULL,
            note_text       TEXT NOT NULL,
            created_at      DATETIME DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (anomaly_id) REFERENCES anomalies(id)
        )
    ''')

    cursor.execute('''
        CREATE TABLE IF NOT EXISTS custom_reports (
            id              INTEGER PRIMARY KEY AUTOINCREMENT,
            analyst_id      TEXT NOT NULL,
            title           TEXT NOT NULL,
            description     TEXT,
            report_config   JSON NOT NULL,
            schedule        TEXT CHECK(schedule IN ('daily','weekly','monthly','semester')),
            recipients      JSON,
            last_generated  DATETIME,
            is_active       INTEGER DEFAULT 1,
            created_at      DATETIME DEFAULT CURRENT_TIMESTAMP
        )
    ''')

    cursor.execute('''
        CREATE TABLE IF NOT EXISTS data_exports (
            id              INTEGER PRIMARY KEY AUTOINCREMENT,
            analyst_id      TEXT NOT NULL,
            export_type     TEXT NOT NULL,
            data_description TEXT NOT NULL,
            row_count       INTEGER,
            format          TEXT CHECK(format IN ('pdf','csv','json','png')),
            purpose         TEXT NOT NULL,
            acknowledged_policy INTEGER DEFAULT 0,
            file_hash       TEXT,
            exported_at     DATETIME DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (analyst_id) REFERENCES users(email)
        )
    ''')

    cursor.execute('''
        CREATE TABLE IF NOT EXISTS analyst_insights (
            id              INTEGER PRIMARY KEY AUTOINCREMENT,
            analyst_id      TEXT NOT NULL,
            title           TEXT NOT NULL,
            hypothesis      TEXT,
            methodology     TEXT,
            findings        TEXT NOT NULL,
            recommendations TEXT,
            confidence_level TEXT CHECK(confidence_level IN ('low','medium','high')),
            supporting_queries JSON,
            is_published    INTEGER DEFAULT 0,
            created_at      DATETIME DEFAULT CURRENT_TIMESTAMP,
            updated_at      DATETIME DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (analyst_id) REFERENCES users(email)
        )
    ''')

    cursor.execute('''
        CREATE TABLE IF NOT EXISTS model_performance_snapshots (
            id              INTEGER PRIMARY KEY AUTOINCREMENT,
            model_name      TEXT NOT NULL,
            model_version   TEXT NOT NULL,
            evaluation_date DATE NOT NULL,
            accuracy        REAL,
            precision_score REAL,
            recall_score    REAL,
            f1_score        REAL,
            roc_auc         REAL,
            dataset_size    INTEGER,
            drift_score     REAL,
            drift_detected  INTEGER DEFAULT 0,
            notes           TEXT,
            evaluated_by    TEXT,
            created_at      DATETIME DEFAULT CURRENT_TIMESTAMP
        )
    ''')

    cursor.execute('''
        CREATE TABLE IF NOT EXISTS analysis_results (
            id              INTEGER PRIMARY KEY AUTOINCREMENT,
            analyst_id      TEXT NOT NULL,
            analysis_type   TEXT NOT NULL,
            title           TEXT NOT NULL,
            parameters      JSON NOT NULL,
            results         JSON NOT NULL,
            interpretation  TEXT,
            saved           INTEGER DEFAULT 0,
            created_at      DATETIME DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (analyst_id) REFERENCES users(email)
        )
    ''')

    # Analyst Indexes
    cursor.execute("CREATE INDEX IF NOT EXISTS idx_queries_analyst    ON analyst_queries(analyst_id, executed_at)")
    cursor.execute("CREATE INDEX IF NOT EXISTS idx_anomalies_status   ON anomalies(status, severity)")
    cursor.execute("CREATE INDEX IF NOT EXISTS idx_anomalies_type     ON anomalies(anomaly_type, detected_at)")
    cursor.execute("CREATE INDEX IF NOT EXISTS idx_exports_analyst    ON data_exports(analyst_id, exported_at)")
    cursor.execute("CREATE INDEX IF NOT EXISTS idx_model_perf_name    ON model_performance_snapshots(model_name, evaluation_date)")
    cursor.execute("CREATE INDEX IF NOT EXISTS idx_insights_analyst   ON analyst_insights(analyst_id, is_published)")

    cursor.execute("CREATE INDEX IF NOT EXISTS idx_sessions_course_sem ON attendance_sessions(course_code, semester_id)")
    cursor.execute("CREATE INDEX IF NOT EXISTS idx_records_session     ON attendance_records(session_id)")
    cursor.execute("CREATE INDEX IF NOT EXISTS idx_records_student     ON attendance_records(student_id)")
    cursor.execute("CREATE INDEX IF NOT EXISTS idx_marks_student       ON student_marks(student_id)")
    cursor.execute("CREATE INDEX IF NOT EXISTS idx_marks_component     ON student_marks(component_id)")
    cursor.execute("CREATE INDEX IF NOT EXISTS idx_submissions_assign  ON assignment_submissions(assignment_id)")
    cursor.execute("CREATE INDEX IF NOT EXISTS idx_tca_teacher         ON teacher_class_assignments(teacher_id, semester_id)")

    conn.commit()
    conn.close()

    # Versioned migrations are additive and run only after the legacy schema
    # exists, so existing classroom/project data is never reset.
    from migration_runner import upgrade_database
    upgrade_database()

    should_seed = Config.AUTO_SEED_DEMO_DATA if seed_demo is None else seed_demo
    if should_seed:
        seed_users()

def seed_users():
    # Compatibility seed data contains historical rows whose parents are added
    # later in this same deterministic routine. Runtime connections still
    # enforce foreign keys after the seed transaction closes.
    conn = get_db_connection(enforce_foreign_keys=False)
    cursor = conn.cursor()
    
    # Development-only accounts. Passwords are environment-overridable and
    # existing accounts are never overwritten by the seed routine.
    default_users = [
        (Config.DEMO_ADMIN_EMAIL, Config.DEMO_ADMIN_PASSWORD, "Super Admin", "super_admin", "Administration"),
        (Config.DEMO_TEACHER_EMAIL, Config.DEMO_TEACHER_PASSWORD, "Faculty Teacher", "faculty_teacher", "Computer Science"),
        (Config.DEMO_STUDENT_EMAIL, Config.DEMO_STUDENT_PASSWORD, "Student Self-Service", "student", "Software Engineering")
    ]
    
    for email, password, name, role, department in default_users:
        cursor.execute("SELECT id FROM users WHERE email = ?", (email,))
        row = cursor.fetchone()
        if not row:
            hashed = generate_password_hash(password)
            cursor.execute(
                "INSERT INTO users (email, password_hash, name, role, department) VALUES (?, ?, ?, ?, ?)",
                (email, hashed, name, role, department)
            )
            user_id = cursor.lastrowid
        else:
            user_id = row['id']
            
        # Seed matching student table entry
        if role == 'student':
            cursor.execute("SELECT id FROM students WHERE email = ?", (email,))
            if not cursor.fetchone():
                cursor.execute('''
                    INSERT INTO students (user_id, student_id, name, email, gender, age, department, semester, attendance, gpa, lms_logins, study_hours, status)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                ''', (user_id, 'ST1001', name, email, 'Male', 20, department, 'Semester 3', 85, 3.24, 75, 12, 'Active'))
                
        # Seed matching teacher table entry
        elif role == 'faculty_teacher':
            cursor.execute("SELECT id FROM teachers WHERE email = ?", (email,))
            if not cursor.fetchone():
                cursor.execute('''
                    INSERT INTO teachers (user_id, employee_id, name, email, department, subject, classes)
                    VALUES (?, ?, ?, ?, ?, ?, ?)
                ''', (user_id, 'TCH2026-01', name, email, department, 'Advanced Analytics', 'CS-A, CS-B'))
                
    # Seed default exam schedules and auto-seating mappings
    cursor.execute("SELECT COUNT(*) FROM exam_schedule")
    if cursor.fetchone()[0] == 0:
        cursor.execute("SELECT id FROM teachers LIMIT 1")
        tch = cursor.fetchone()
        tch_id = tch['id'] if tch else 1
        
        cursor.execute("""
            INSERT INTO exam_schedule (course_code, semester_id, exam_date, start_time, end_time, room_allocated, invigilator_id)
            VALUES (?, ?, ?, ?, ?, ?, ?)
        """, ('CS-302', '2025-SPRING', '2026-07-15', '09:00', '12:00', 'Exam Hall A', tch_id))
        exam_id1 = cursor.lastrowid
        
        cursor.execute("""
            INSERT INTO exam_schedule (course_code, semester_id, exam_date, start_time, end_time, room_allocated, invigilator_id)
            VALUES (?, ?, ?, ?, ?, ?, ?)
        """, ('CS-310', '2025-SPRING', '2026-07-18', '09:00', '12:00', 'Exam Hall B', tch_id))
        exam_id2 = cursor.lastrowid
        
        cursor.execute("INSERT OR IGNORE INTO exam_seating (exam_schedule_id, student_id, seat_number) VALUES (?, ?, ?)", (exam_id1, 'ST1001', 'A-12'))
        cursor.execute("INSERT OR IGNORE INTO exam_seating (exam_schedule_id, student_id, seat_number) VALUES (?, ?, ?)", (exam_id2, 'ST1001', 'B-04'))
        cursor.execute("INSERT OR IGNORE INTO exam_seating (exam_schedule_id, student_id, seat_number) VALUES (?, ?, ?)", (exam_id1, 'ST1002', 'A-13'))
        cursor.execute("INSERT OR IGNORE INTO exam_seating (exam_schedule_id, student_id, seat_number) VALUES (?, ?, ?)", (exam_id2, 'ST1002', 'B-05'))

    # Seed teacher portal specific datasets
    cursor.execute("SELECT COUNT(*) FROM teacher_class_assignments")
    if cursor.fetchone()[0] == 0:
        cursor.execute("SELECT id FROM users WHERE email='teacher@edupredict.com'")
        teacher_row = cursor.fetchone()
        teacher_user_id = teacher_row['id'] if teacher_row else 2

        # Seed additional mockup students matching the names in instructions
        mock_students = [
            ("sara@edupredict.com", Config.DEMO_STUDENT_PASSWORD, "Sara Khan", "student", "Computer Science", "ST1003", "Female", 21, "Semester 5", 88, 3.62, 85, 15),
            ("ahmed@edupredict.com", Config.DEMO_STUDENT_PASSWORD, "Ahmed Raza", "student", "Computer Science", "ST1004", "Male", 22, "Semester 5", 65, 2.15, 42, 6),
            ("ali@edupredict.com", Config.DEMO_STUDENT_PASSWORD, "Ali Shah", "student", "Software Engineering", "ST1005", "Male", 20, "Semester 3", 58, 1.95, 30, 4)
        ]
        for semail, spass, sname, srole, sdept, sid, sgen, sage, ssem, satt, sgpa, slog, shours in mock_students:
            cursor.execute("SELECT id FROM users WHERE email=?", (semail,))
            u_row = cursor.fetchone()
            if not u_row:
                hashed = generate_password_hash(spass)
                cursor.execute("INSERT INTO users (email, password_hash, name, role, department) VALUES (?, ?, ?, ?, ?)", (semail, hashed, sname, srole, sdept))
                u_id = cursor.lastrowid
                cursor.execute('''
                    INSERT INTO students (user_id, student_id, name, email, gender, age, department, semester, attendance, gpa, lms_logins, study_hours, status)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Active')
                ''', (u_id, sid, sname, semail, sgen, sage, sdept, ssem, satt, sgpa, slog, shours))

        # Assign classes to default teacher
        cursor.execute("""
            INSERT INTO teacher_class_assignments (teacher_id, course_code, semester_id, section, room, assigned_by)
            VALUES 
            (?, 'CS-302', '2025-SPRING', 'A', 'Classroom 301', 'admin'),
            (?, 'CS-310', '2025-SPRING', 'A', 'Classroom 302', 'admin'),
            (?, 'SE-308', '2025-SPRING', 'A', 'Lab 3', 'admin')
        """, (teacher_user_id, teacher_user_id, teacher_user_id))

        # Enroll all students in these Spring 2025 courses
        for sid in ['ST1001', 'ST1002', 'ST1003', 'ST1004', 'ST1005']:
            for ccode in ['CS-302', 'CS-310', 'SE-308']:
                cursor.execute("SELECT id FROM student_enrollments WHERE student_id=? AND semester_id='2025-SPRING' AND course_code=?", (sid, ccode))
                if not cursor.fetchone():
                    cursor.execute("""
                        INSERT INTO student_enrollments (student_id, semester_id, course_code, section, status, enrolled_by)
                        VALUES (?, '2025-SPRING', ?, 'A', 'In Progress', 'admin')
                    """, (sid, ccode))

        # Seed grade components for Spring 2025 courses
        for ccode in ['CS-302', 'CS-310', 'SE-308']:
            cursor.execute("""
                INSERT INTO grade_components (course_code, semester_id, component_name, max_marks, weight_percent, component_type, created_by)
                VALUES 
                (?, '2025-SPRING', 'Assignments', 100.0, 20.0, 'assignment', 'teacher@edupredict.com'),
                (?, '2025-SPRING', 'Quizzes', 100.0, 10.0, 'quiz', 'teacher@edupredict.com'),
                (?, '2025-SPRING', 'Midterm Exam', 100.0, 30.0, 'midterm', 'teacher@edupredict.com'),
                (?, '2025-SPRING', 'Final Exam', 100.0, 40.0, 'final', 'teacher@edupredict.com')
            """, (ccode, ccode, ccode, ccode))

        # Seed some student marks
        cursor.execute("SELECT id, course_code, component_name FROM grade_components WHERE semester_id='2025-SPRING'")
        comp_rows = cursor.fetchall()
        for comp in comp_rows:
            comp_id = comp['id']
            ccode = comp['course_code']
            cname = comp['component_name']
            
            # Seed marks for each student enrolled in Spring 2025
            for sid, base_score in [('ST1001', 82), ('ST1002', 76), ('ST1003', 90), ('ST1004', 62), ('ST1005', 55)]:
                if cname == 'Assignments':
                    marks = base_score + 5
                elif cname == 'Quizzes':
                    marks = base_score - 8
                elif cname == 'Midterm Exam':
                    marks = base_score - 3
                else:
                    continue
                cursor.execute("""
                    INSERT INTO student_marks (student_id, component_id, marks_obtained, entered_by)
                    VALUES (?, ?, ?, 'teacher@edupredict.com')
                """, (sid, comp_id, float(marks)))

        # Seed attendance sessions & records
        past_dates = ['2025-02-15', '2025-02-22', '2025-03-01', '2025-03-08', '2025-03-15']
        for ccode in ['CS-302', 'CS-310', 'SE-308']:
            for sdate in past_dates:
                cursor.execute("""
                    INSERT INTO attendance_sessions (course_code, semester_id, teacher_id, session_date, session_type, topic_covered, marked_at)
                    VALUES (?, '2025-SPRING', ?, ?, 'lecture', 'Topics coverage', datetime('now'))
                """, (ccode, teacher_user_id, sdate))
                session_id = cursor.lastrowid
                
                # Add records for each student
                for sid, p_rate in [('ST1001', 0.9), ('ST1002', 0.8), ('ST1003', 0.95), ('ST1004', 0.65), ('ST1005', 0.5)]:
                    status = 'Present'
                    rand = (sum(ord(c) for c in sid) + int(sdate[-2:])) % 10
                    if rand < (10 * (1 - p_rate)):
                        status = 'Absent' if rand % 2 == 0 else 'Late'
                    
                    cursor.execute("""
                        INSERT INTO attendance_records (session_id, student_id, status, marked_by)
                        VALUES (?, ?, ?, 'teacher@edupredict.com')
                    """, (session_id, sid, status))

        # Seed assignments
        for ccode in ['CS-302', 'CS-310', 'SE-308']:
            cursor.execute("""
                INSERT INTO assignments (course_code, semester_id, teacher_id, title, description, total_marks, due_datetime, submission_type, late_policy, status)
                VALUES (?, '2025-SPRING', ?, 'Programming Assignment 1', 'Solve problem sets using structured coding.', 100.0, '2025-04-10 23:59:00', 'file', 'penalty_10', 'published')
            """, (ccode, teacher_user_id))
            asg_id = cursor.lastrowid
            
            # Seed submissions for some students
            for sid, status, marks, feedback in [
                ('ST1001', 'graded', 88.0, 'Good logic, clean code.'),
                ('ST1002', 'graded', 75.0, 'Some formatting bugs but works.'),
                ('ST1003', 'graded', 95.0, 'Outstanding implementation!'),
                ('ST1004', 'submitted', None, None),
                ('ST1005', 'returned', None, 'Plagiarism check failed or empty file. Please resubmit.')
            ]:
                cursor.execute("""
                    INSERT INTO assignment_submissions (assignment_id, student_id, file_path, submission_text, marks_awarded, feedback, graded_by, status)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                """, (asg_id, sid, f'/uploads/asg_{asg_id}_{sid}.pdf', 'Submission body text', marks, feedback, 'teacher@edupredict.com' if marks else None, status))

        # Seed course materials
        for ccode in ['CS-302', 'CS-310', 'SE-308']:
            cursor.execute("""
                INSERT INTO course_materials (course_code, semester_id, teacher_id, title, material_type, file_path, week_number, topic_tag, is_visible)
                VALUES 
                (?, '2025-SPRING', ?, 'Lecture 1: Introduction Overview', 'slides', '/uploads/lecture1.pdf', 1, 'Intro', 1),
                (?, '2025-SPRING', ?, 'Lab manual 1: Environment Setup', 'lab', '/uploads/lab1.pdf', 1, 'Lab Setup', 1),
                (?, '2025-SPRING', ?, 'Lecture 2: Advanced architectural components', 'slides', '/uploads/lecture2.pdf', 2, 'Architecture', 1)
            """, (ccode, teacher_user_id, ccode, teacher_user_id, ccode, teacher_user_id))

        # Seed teacher interventions
        cursor.execute("""
            INSERT INTO teacher_interventions (teacher_id, student_id, course_code, action_type, notes, outcome)
            VALUES 
            (?, 'ST1004', 'CS-302', 'Attendance Warning Letter', 'Spoke to student Ahmed Raza about low attendance (65%). Issued warning.', 'Student promised to attend from next week.'),
            (?, 'ST1005', 'SE-308', 'Parent Counseling Meeting', 'Conducted meeting with parent of student Ali Shah regarding low performance (1.95 GPA).', 'Parent agreed to monitor study hours at home.')
        """, (teacher_user_id, teacher_user_id))

        # Seed leave requests
        cursor.execute("""
            INSERT INTO leave_requests (student_id, course_code, semester_id, leave_date, reason, status)
            VALUES 
            ('ST1004', 'CS-302', '2025-SPRING', '2025-04-12', 'Severe medical fever and doctor advised rest.', 'Pending'),
            ('ST1005', 'SE-308', '2025-SPRING', '2025-04-15', 'Family emergency event out of station.', 'Pending')
        """)

    # Seed student ST1002 if missing (to ensure n>=5 for correlation tests)
    cursor.execute("SELECT id FROM users WHERE email = 'usman@edupredict.com'")
    usman_row = cursor.fetchone()
    if not usman_row:
        hashed = generate_password_hash(Config.DEMO_STUDENT_PASSWORD)
        cursor.execute(
            "INSERT INTO users (email, password_hash, name, role, department) VALUES ('usman@edupredict.com', ?, 'Usman Ali', 'student', 'Computer Science')",
            (hashed,)
        )
        usman_user_id = cursor.lastrowid
        cursor.execute('''
            INSERT INTO students (user_id, student_id, name, email, gender, age, department, semester, attendance, gpa, lms_logins, study_hours, status)
            VALUES (?, 'ST1002', 'Usman Ali', 'usman@edupredict.com', 'Male', 22, 'Computer Science', 'Semester 5', 78, 3.12, 60, 10, 'Active')
        ''', (usman_user_id,))

    # Seed analyst user and analyst profile
    cursor.execute("SELECT id FROM users WHERE email = ?", (Config.DEMO_ANALYST_EMAIL,))
    analyst_row = cursor.fetchone()
    if not analyst_row:
        hashed = generate_password_hash(Config.DEMO_ANALYST_PASSWORD)
        cursor.execute(
            "INSERT INTO users (email, password_hash, name, role, department) VALUES (?, ?, 'Analyst Agent', 'analyst_agent', 'Computer Science')",
            (Config.DEMO_ANALYST_EMAIL, hashed)
        )
        analyst_user_id = cursor.lastrowid
        cursor.execute('''
            INSERT INTO analysts (user_id, analyst_id, name, email, department, status)
            VALUES (?, 'AN9012', 'Analyst Agent', ?, 'Computer Science', 'Active')
        ''', (analyst_user_id, Config.DEMO_ANALYST_EMAIL))
    else:
        analyst_user_id = analyst_row['id']

    # Historical model_performance_snapshots are preserved for compatibility,
    # but no fabricated evaluation snapshots are seeded. Phase 8 evidence is
    # written only by the reproducible ml_training service.

    # Seed anomalies if empty
    cursor.execute("SELECT COUNT(*) FROM anomalies")
    if cursor.fetchone()[0] == 0:
        anoms = [
            ("data", "Impossible Class Attendance Value Flushed", "Attendance record shows 147% class attendance in Software Architecture (CS-302) on 2026-06-25.", "high", "CS-302", "In-Staging Verification Spark Job", 1.47, '{"min":0, "max":1}', 'new', None, None, None),
            ("statistical", "GPA Performance Outlier in Quiz 2", "Distributed database quiz 2 average score is 23/100, which is 3.5 standard deviations below department historical average.", "medium", "CS-310", "Z-Score Distribution Outlier Detector", 23.0, '{"historical_min":55, "historical_max":85}', 'new', None, None, None),
            ("model", "Prediction Confidence Drop Alert", "XGBoost Dropout Predictor v2.0.0 prediction confidence score dropped to 61% on the recent batch of student profiles.", "critical", "All Departments", "Prediction Confidence Drift Analyzer", 0.61, '{"confidence_threshold":0.80}', 'new', None, None, None),
            ("pipeline", "Spark Ingestion Job Inactivity / Failure", "The daily HDFS Spark data ingestion job failed to execute at 02:00 AM on 2026-07-04.", "critical", "Kafka-Ingest-Cluster", "Spark Heartbeat Monitor", 0.0, '{"heartbeat_active":1}', 'new', None, None, None)
        ]
        cursor.executemany("""
            INSERT INTO anomalies 
            (anomaly_type, title, description, severity, affected_segment, detection_method, detected_value, expected_range, status, assigned_to, resolved_by, resolution_notes)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """, anoms)

    # Seed saved queries if empty
    cursor.execute("SELECT COUNT(*) FROM saved_queries")
    if cursor.fetchone()[0] == 0:
        queries = [
            ("analyst@edupredict.com", "High Risk CS Students Search", "Filters CS students with attendance under 75% and GPA less than 2.5", '{"filters":{"department":"CS","attendance_range":[0,75],"gpa_range":[0.0,2.5]},"groupBy":"course","metrics":["COUNT"]}', 1, '[]'),
            ("analyst@edupredict.com", "Global GPA Distribution", "Aggregates student GPAs by semester and department", '{"filters":{},"groupBy":"department","metrics":["AVG","MEDIAN"]}', 0, '[]')
        ]
        cursor.executemany("""
            INSERT INTO saved_queries 
            (analyst_id, title, description, query_definition, is_shared, shared_with)
            VALUES (?, ?, ?, ?, ?, ?)
        """, queries)

    # Seed analyst insights if empty
    cursor.execute("SELECT COUNT(*) FROM analyst_insights")
    if cursor.fetchone()[0] == 0:
        insights = [
            ("analyst@edupredict.com", "LMS Inactivity vs GPA Degradation Pattern Analysis", 
             "Hypothesis: Students who show no LMS activity for 10+ consecutive days have a 4x probability of failing subsequent assessments.",
             "Conducted correlation and Kaplan-Meier retention analysis on Fall 2024 academic dataset across CS/SE tracks.",
             "Discovered a strong Spearman correlation (-0.78) between LMS inactivity length and midterm marks. Survival rate drops by 32% for inactive cohorts.",
             "Implement early automated LMS alerts for students reaching 7 days of zero logins to proactively prevent academic warnings.",
             "high", '{"query_id": 1}', 1)
        ]
        cursor.executemany("""
            INSERT INTO analyst_insights
            (analyst_id, title, hypothesis, methodology, findings, recommendations, confidence_level, supporting_queries, is_published)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        """, insights)

    conn.commit()
    conn.close()

def create_student(email, password, name, student_id, gender, age, department, semester, attendance, gpa, lms_logins, study_hours, status='Active', metadata=None):
    try:
        metadata = metadata or {}
        valid, message, email = _validate_account_credentials(email, password, 'student')
        if not valid:
            return False, message, None
        conn = get_db_connection()
        cursor = conn.cursor()

        cursor.execute("SELECT id FROM users WHERE email = ?", (email,))
        if cursor.fetchone():
            conn.close()
            return False, "User with this email already exists", None

        cursor.execute("SELECT id FROM students WHERE student_id = ?", (student_id,))
        if cursor.fetchone():
            conn.close()
            return False, "Student ID already exists", None
            
        hashed = generate_password_hash(password)
        cursor.execute('''
            INSERT INTO users
                (email, password_hash, name, role, department, contact_number,
                 start_date, notification_preferences_json, profile_notes,
                 created_by_user_id, updated_by_user_id)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ''', (email, hashed, name, 'student', department,
              metadata.get('contact_number'), metadata.get('start_date'),
              metadata.get('notification_preferences_json'), metadata.get('profile_notes'),
              metadata.get('actor_user_id'), metadata.get('actor_user_id')))
        user_id = cursor.lastrowid
        
        cursor.execute('''
            INSERT INTO students
                (user_id, student_id, name, email, gender, age, department, semester,
                 attendance, gpa, lms_logins, study_hours, status, enrollment_date,
                 batch, guardian_contact, performance_notes, extracurriculars, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
        ''', (user_id, student_id, name, email, gender, age, department, semester,
              attendance, gpa, lms_logins, study_hours, status,
              metadata.get('enrollment_date'), metadata.get('batch'),
              metadata.get('guardian_contact'), metadata.get('performance_notes'),
              metadata.get('extracurriculars')))
        
        conn.commit()
        conn.close()
        return True, "Student created successfully", user_id
    except Exception as e:
        return False, str(e), None

def update_student(user_id, email, name, student_id, gender, age, department, semester, attendance, gpa, lms_logins, study_hours, status, metadata=None):
    try:
        metadata = metadata or {}
        email = normalize_email(email)
        conn = get_db_connection()
        cursor = conn.cursor()
        
        cursor.execute("SELECT id FROM users WHERE email = ? AND id != ?", (email, user_id))
        if cursor.fetchone():
            conn.close()
            return False, "Email already exists on another account"
            
        cursor.execute("SELECT id FROM students WHERE student_id = ? AND user_id != ?", (student_id, user_id))
        if cursor.fetchone():
            conn.close()
            return False, "Student ID already exists on another account"
            
        cursor.execute('''
            UPDATE users SET email=?, name=?, department=?, contact_number=?, start_date=?,
                notification_preferences_json=?, profile_notes=?, updated_by_user_id=?,
                updated_at=CURRENT_TIMESTAMP WHERE id=?
        ''', (email, name, department, metadata.get('contact_number'),
              metadata.get('start_date'), metadata.get('notification_preferences_json'),
              metadata.get('profile_notes'), metadata.get('actor_user_id'), user_id))
        
        cursor.execute("SELECT id FROM students WHERE user_id = ?", (user_id,))
        if cursor.fetchone():
            cursor.execute('''
                UPDATE students SET student_id=?, name=?, email=?, gender=?, age=?, department=?,
                    semester=?, attendance=?, gpa=?, lms_logins=?, study_hours=?, status=?,
                    enrollment_date=?, batch=?, guardian_contact=?, performance_notes=?,
                    extracurriculars=?, updated_at=CURRENT_TIMESTAMP
                WHERE user_id = ?
            ''', (student_id, name, email, gender, age, department, semester, attendance,
                  gpa, lms_logins, study_hours, status, metadata.get('enrollment_date'),
                  metadata.get('batch'), metadata.get('guardian_contact'),
                  metadata.get('performance_notes'), metadata.get('extracurriculars'), user_id))
        else:
            cursor.execute('''
                INSERT INTO students
                    (user_id, student_id, name, email, gender, age, department, semester,
                     attendance, gpa, lms_logins, study_hours, status, enrollment_date,
                     batch, guardian_contact, performance_notes, extracurriculars, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
            ''', (user_id, student_id, name, email, gender, age, department, semester,
                  attendance, gpa, lms_logins, study_hours, status,
                  metadata.get('enrollment_date'), metadata.get('batch'),
                  metadata.get('guardian_contact'), metadata.get('performance_notes'),
                  metadata.get('extracurriculars')))
            
        conn.commit()
        conn.close()
        return True, "Student updated successfully"
    except Exception as e:
        return False, str(e)

def create_user(email, password, name, role, department):
    try:
        valid, message, email = _validate_account_credentials(email, password, role)
        if not valid:
            return False, message
        conn = get_db_connection()
        cursor = conn.cursor()
        
        cursor.execute("SELECT id FROM users WHERE email = ?", (email,))
        if cursor.fetchone():
            conn.close()
            return False, "User with this email already exists"
            
        hashed = generate_password_hash(password)
        cursor.execute(
            "INSERT INTO users (email, password_hash, name, role, department) VALUES (?, ?, ?, ?, ?)",
            (email, hashed, name, role, department)
        )
        conn.commit()
        conn.close()
        return True, "User created successfully"
    except Exception as e:
        return False, str(e)

def create_teacher(email, password, name, employee_id, department, subject, classes, metadata=None):
    try:
        metadata = metadata or {}
        valid, message, email = _validate_account_credentials(email, password, 'faculty_teacher')
        if not valid:
            return False, message, None
        conn = get_db_connection()
        cursor = conn.cursor()

        cursor.execute("SELECT id FROM users WHERE email = ?", (email,))
        if cursor.fetchone():
            conn.close()
            return False, "User with this email already exists", None

        cursor.execute("SELECT id FROM teachers WHERE employee_id = ?", (employee_id,))
        if cursor.fetchone():
            conn.close()
            return False, "Employee ID already exists", None
            
        hashed = generate_password_hash(password)
        cursor.execute('''
            INSERT INTO users
                (email, password_hash, name, role, department, contact_number,
                 start_date, notification_preferences_json, profile_notes,
                 created_by_user_id, updated_by_user_id)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ''', (email, hashed, name, 'faculty_teacher', department,
              metadata.get('contact_number'), metadata.get('start_date'),
              metadata.get('notification_preferences_json'), metadata.get('profile_notes'),
              metadata.get('actor_user_id'), metadata.get('actor_user_id')))
        user_id = cursor.lastrowid
        
        cursor.execute('''
            INSERT INTO teachers (user_id, employee_id, name, email, department, subject, classes, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
        ''', (user_id, employee_id, name, email, department, subject, classes))
        if metadata.get('class_assignments') is not None:
            _replace_teacher_class_assignments(
                cursor, user_id, metadata.get('class_assignments'),
                metadata.get('actor_email') or email,
            )
        
        conn.commit()
        conn.close()
        return True, "Teacher created successfully", user_id
    except Exception as e:
        return False, str(e), None

def update_teacher(user_id, email, name, employee_id, department, subject, classes, metadata=None):
    try:
        metadata = metadata or {}
        email = normalize_email(email)
        conn = get_db_connection()
        cursor = conn.cursor()
        
        cursor.execute("SELECT id FROM users WHERE email = ? AND id != ?", (email, user_id))
        if cursor.fetchone():
            conn.close()
            return False, "Email already exists on another account"
            
        cursor.execute("SELECT id FROM teachers WHERE employee_id = ? AND user_id != ?", (employee_id, user_id))
        if cursor.fetchone():
            conn.close()
            return False, "Employee ID already exists on another account"
            
        cursor.execute('''
            UPDATE users SET email=?, name=?, department=?, contact_number=?, start_date=?,
                notification_preferences_json=?, profile_notes=?, updated_by_user_id=?,
                updated_at=CURRENT_TIMESTAMP WHERE id=?
        ''', (email, name, department, metadata.get('contact_number'),
              metadata.get('start_date'), metadata.get('notification_preferences_json'),
              metadata.get('profile_notes'), metadata.get('actor_user_id'), user_id))
        
        cursor.execute("SELECT id FROM teachers WHERE user_id = ?", (user_id,))
        if cursor.fetchone():
            cursor.execute('''
                UPDATE teachers SET employee_id=?, name=?, email=?, department=?, subject=?,
                    classes=?, updated_at=CURRENT_TIMESTAMP
                WHERE user_id = ?
            ''', (employee_id, name, email, department, subject, classes, user_id))
        else:
            cursor.execute('''
                INSERT INTO teachers (user_id, employee_id, name, email, department, subject, classes, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
            ''', (user_id, employee_id, name, email, department, subject, classes))
        if metadata.get('class_assignments') is not None:
            _replace_teacher_class_assignments(
                cursor, user_id, metadata.get('class_assignments'),
                metadata.get('actor_email') or email,
            )
            
        conn.commit()
        conn.close()
        return True, "Teacher updated successfully"
    except Exception as e:
        return False, str(e)

def create_analyst(email, password, name, analyst_id, department, status='Active', metadata=None):
    try:
        metadata = metadata or {}
        valid, message, email = _validate_account_credentials(email, password, 'analyst')
        if not valid:
            return False, message, None
        conn = get_db_connection()
        cursor = conn.cursor()

        cursor.execute("SELECT id FROM users WHERE email = ?", (email,))
        if cursor.fetchone():
            conn.close()
            return False, "User with this email already exists", None

        cursor.execute("SELECT id FROM analysts WHERE analyst_id = ?", (analyst_id,))
        if cursor.fetchone():
            conn.close()
            return False, "Analyst ID already exists", None
            
        hashed = generate_password_hash(password)
        cursor.execute('''
            INSERT INTO users
                (email, password_hash, name, role, department, contact_number,
                 start_date, notification_preferences_json, profile_notes,
                 created_by_user_id, updated_by_user_id)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ''', (email, hashed, name, 'analyst_agent', department,
              metadata.get('contact_number'), metadata.get('start_date'),
              metadata.get('notification_preferences_json'), metadata.get('profile_notes'),
              metadata.get('actor_user_id'), metadata.get('actor_user_id')))
        user_id = cursor.lastrowid
        
        cursor.execute('''
            INSERT INTO analysts
                (user_id, analyst_id, name, email, department, status, access_scope,
                 assigned_tasks, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
        ''', (user_id, analyst_id, name, email, department, status,
              metadata.get('access_scope', 'department'), metadata.get('assigned_tasks')))
        
        conn.commit()
        conn.close()
        return True, "Analyst created successfully", user_id
    except Exception as e:
        return False, str(e), None

def update_analyst(user_id, email, name, analyst_id, department, status, metadata=None):
    try:
        metadata = metadata or {}
        email = normalize_email(email)
        conn = get_db_connection()
        cursor = conn.cursor()
        
        cursor.execute("SELECT id FROM users WHERE email = ? AND id != ?", (email, user_id))
        if cursor.fetchone():
            conn.close()
            return False, "Email already exists on another account"
            
        cursor.execute("SELECT id FROM analysts WHERE analyst_id = ? AND user_id != ?", (analyst_id, user_id))
        if cursor.fetchone():
            conn.close()
            return False, "Analyst ID already exists on another account"
            
        cursor.execute('''
            UPDATE users SET email=?, name=?, department=?, contact_number=?, start_date=?,
                notification_preferences_json=?, profile_notes=?, updated_by_user_id=?,
                updated_at=CURRENT_TIMESTAMP WHERE id=?
        ''', (email, name, department, metadata.get('contact_number'),
              metadata.get('start_date'), metadata.get('notification_preferences_json'),
              metadata.get('profile_notes'), metadata.get('actor_user_id'), user_id))
        
        cursor.execute("SELECT id FROM analysts WHERE user_id = ?", (user_id,))
        if cursor.fetchone():
            cursor.execute('''
                UPDATE analysts SET analyst_id=?, name=?, email=?, department=?, status=?,
                    access_scope=?, assigned_tasks=?, updated_at=CURRENT_TIMESTAMP
                WHERE user_id = ?
            ''', (analyst_id, name, email, department, status,
                  metadata.get('access_scope', 'department'), metadata.get('assigned_tasks'), user_id))
        else:
            cursor.execute('''
                INSERT INTO analysts
                    (user_id, analyst_id, name, email, department, status, access_scope,
                     assigned_tasks, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
            ''', (user_id, analyst_id, name, email, department, status,
                  metadata.get('access_scope', 'department'), metadata.get('assigned_tasks')))
            
        conn.commit()
        conn.close()
        return True, "Analyst updated successfully"
    except Exception as e:
        return False, str(e)

def get_students_records():
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute('''
        SELECT s.id, s.user_id, s.student_id, s.name, s.email, s.gender, s.age,
               s.department, s.semester, s.attendance, s.gpa, s.lms_logins,
               s.study_hours, s.status, s.photo_url, s.enrollment_date, s.batch,
               s.guardian_contact, s.performance_notes, s.extracurriculars,
               s.updated_at AS profile_updated_at, u.is_active AS account_active,
               u.created_at, u.updated_at, u.last_login_at, u.login_count,
               u.contact_number, u.start_date, u.notification_preferences_json,
               u.profile_notes, u.status_reason, u.created_by_user_id,
               u.updated_by_user_id, creator.email AS created_by_email,
               updater.email AS updated_by_email,
               (SELECT GROUP_CONCAT(DISTINCT se.course_code)
                  FROM student_enrollments se
                 WHERE se.student_id=s.student_id
                   AND se.status IN ('In Progress','Repeat')) AS enrolled_courses,
               p.risk_level, p.risk_score, mv.version_id AS model_version,
               p.created_at AS prediction_created_at
        FROM students s
        LEFT JOIN users u ON s.user_id = u.id
        LEFT JOIN users creator ON u.created_by_user_id = creator.id
        LEFT JOIN users updater ON u.updated_by_user_id = updater.id
        LEFT JOIN predictions p ON p.id = (
            SELECT p2.id FROM predictions p2
             WHERE p2.student_id=s.student_id
             ORDER BY p2.created_at DESC, p2.id DESC LIMIT 1
        )
        LEFT JOIN model_versions mv ON p.model_version_id = mv.id
        ORDER BY s.name, s.student_id
    ''')
    rows = [dict(row) for row in cursor.fetchall()]
    conn.close()
    return rows

def get_teachers_records():
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute('''
        SELECT t.id, t.user_id, t.employee_id, t.name, t.email, t.department,
               t.subject, t.classes, t.photo_url, t.updated_at AS profile_updated_at,
               u.is_active AS account_active, u.created_at, u.updated_at,
               u.last_login_at, u.login_count, u.contact_number, u.start_date,
               u.notification_preferences_json, u.profile_notes, u.status_reason,
               u.created_by_user_id, u.updated_by_user_id,
               creator.email AS created_by_email, updater.email AS updated_by_email,
               (SELECT GROUP_CONCAT(
                    tca.course_code || '|' || tca.semester_id || '|' || tca.section
                ) FROM teacher_class_assignments tca
                WHERE tca.teacher_id=u.id) AS class_assignment_keys,
               (SELECT GROUP_CONCAT(
                    tca.course_code || ' · Section ' || tca.section || ' · ' || sc.label
                ) FROM teacher_class_assignments tca
                JOIN semester_config sc ON sc.semester_id=tca.semester_id
                WHERE tca.teacher_id=u.id) AS assigned_class_labels
        FROM teachers t
        LEFT JOIN users u ON t.user_id = u.id
        LEFT JOIN users creator ON u.created_by_user_id = creator.id
        LEFT JOIN users updater ON u.updated_by_user_id = updater.id
        ORDER BY t.name, t.employee_id
    ''')
    rows = [dict(row) for row in cursor.fetchall()]
    conn.close()
    return rows


def get_account_form_options():
    conn = get_db_connection()
    try:
        department_rows = conn.execute('''
            SELECT dept_code, dept_name FROM departments
             WHERE is_active=1
             ORDER BY dept_name
        ''').fetchall()
        subject_rows = conn.execute('''
            SELECT course_code, course_name, dept_code FROM courses
             WHERE is_active=1 AND TRIM(course_name) != ''
             ORDER BY course_name
        ''').fetchall()
        semester_rows = conn.execute('''
            SELECT code, label, sort_order
              FROM student_semester_levels
             WHERE is_active=1
             ORDER BY sort_order, label
        ''').fetchall()
        student_status_rows = conn.execute('''
            SELECT code, label, description, counts_as_current, sort_order
              FROM student_profile_statuses
             WHERE is_active=1
             ORDER BY sort_order, label
        ''').fetchall()
        class_rows = conn.execute('''
            SELECT cs.course_code, c.course_name, cs.semester_id, sc.label AS semester_label,
                   cs.section, d.dept_name, c.dept_code
              FROM class_sections cs
              JOIN courses c ON c.course_code=cs.course_code
              JOIN semester_config sc ON sc.semester_id=cs.semester_id
              LEFT JOIN departments d ON d.dept_code=c.dept_code
             WHERE cs.is_active=1 AND c.is_active=1
             ORDER BY sc.start_date DESC, c.course_code, cs.section
        ''').fetchall()
        # Master departments and legacy profiles can contain the same name.
        # Deduplicate case-insensitively and prefer the master record's code.
        departments_by_name = {}
        for row in department_rows:
            name = str(row['dept_name'] or '').strip()
            if not name:
                continue
            key = name.casefold()
            candidate = {'code': row['dept_code'], 'name': name}
            current = departments_by_name.get(key)
            if current is None or (not current.get('code') and candidate.get('code')):
                departments_by_name[key] = candidate

        return {
            'departments': sorted(
                departments_by_name.values(), key=lambda item: item['name'].casefold()
            ),
            'subjects': [
                {
                    'code': row['course_code'],
                    'name': row['course_name'],
                    'dept_code': row['dept_code'],
                }
                for row in subject_rows
            ],
            'semesters': [
                {
                    'code': row['code'],
                    'label': row['label'],
                    'sort_order': row['sort_order'],
                }
                for row in semester_rows
            ],
            'student_statuses': [
                {
                    'code': row['code'],
                    'label': row['label'],
                    'description': row['description'],
                    'counts_as_current': bool(row['counts_as_current']),
                    'sort_order': row['sort_order'],
                }
                for row in student_status_rows
            ],
            'classes': [
                {
                    'value': f"{row['course_code']}|{row['semester_id']}|{row['section']}",
                    'course_code': row['course_code'],
                    'course_name': row['course_name'],
                    'semester_id': row['semester_id'],
                    'semester_label': row['semester_label'],
                    'section': row['section'],
                    'department': row['dept_name'],
                    'dept_code': row['dept_code'],
                    'label': (
                        f"{row['course_code']} · Section {row['section']} · "
                        f"{row['semester_label']}"
                    ),
                }
                for row in class_rows
            ],
        }
    finally:
        conn.close()


def get_departments_catalog(include_inactive=True):
    """Return persisted department masters with live profile usage counts."""
    conn = get_db_connection()
    try:
        where = "" if include_inactive else "WHERE d.is_active=1"
        rows = conn.execute(f'''
            SELECT d.dept_code, d.dept_name, d.faculty, d.head_name,
                   d.description, d.is_active, d.created_at, d.updated_at,
                   d.created_by_user_id, d.updated_by_user_id,
                   (SELECT COUNT(*) FROM users u WHERE lower(trim(u.department))=lower(trim(d.dept_name))) AS user_count,
                   (SELECT COUNT(*) FROM students s WHERE lower(trim(s.department))=lower(trim(d.dept_name))) AS student_count,
                   (SELECT COUNT(*) FROM teachers t WHERE lower(trim(t.department))=lower(trim(d.dept_name))) AS teacher_count,
                   (SELECT COUNT(*) FROM analysts a WHERE lower(trim(a.department))=lower(trim(d.dept_name))) AS analyst_count
              FROM departments d
              {where}
             ORDER BY d.is_active DESC, d.dept_name COLLATE NOCASE
        ''').fetchall()
        return [dict(row) for row in rows]
    finally:
        conn.close()


def create_department_record(code, name, faculty, head_name, description, actor_user_id):
    conn = get_db_connection()
    try:
        cursor = conn.cursor()
        cursor.execute('''
            INSERT INTO departments
                (dept_code, dept_name, faculty, head_name, description, is_active,
                 created_by_user_id, updated_by_user_id, updated_at)
            VALUES (?, ?, ?, ?, ?, 1, ?, ?, CURRENT_TIMESTAMP)
        ''', (code, name, faculty, head_name or None, description or None,
              actor_user_id, actor_user_id))
        conn.commit()
        return next(item for item in get_departments_catalog() if item['dept_code'] == code)
    finally:
        conn.close()


def update_department_record(code, name, faculty, head_name, description, actor_user_id):
    conn = get_db_connection()
    try:
        cursor = conn.cursor()
        existing = cursor.execute(
            "SELECT * FROM departments WHERE dept_code=?", (code,)
        ).fetchone()
        if not existing:
            return None, None
        old_name = existing['dept_name']
        cursor.execute('''
            UPDATE departments
               SET dept_name=?, faculty=?, head_name=?, description=?,
                   updated_by_user_id=?, updated_at=CURRENT_TIMESTAMP
             WHERE dept_code=?
        ''', (name, faculty, head_name or None, description or None,
              actor_user_id, code))
        if old_name.casefold() != name.casefold():
            for table in ('users', 'students', 'teachers', 'analysts'):
                cursor.execute(
                    f"UPDATE {table} SET department=? WHERE lower(trim(department))=lower(trim(?))",
                    (name, old_name),
                )
        conn.commit()
        updated = next(item for item in get_departments_catalog() if item['dept_code'] == code)
        return dict(existing), updated
    finally:
        conn.close()


def set_department_active(code, active, actor_user_id):
    conn = get_db_connection()
    try:
        cursor = conn.cursor()
        existing = cursor.execute(
            "SELECT * FROM departments WHERE dept_code=?", (code,)
        ).fetchone()
        if not existing:
            return None, None
        cursor.execute('''
            UPDATE departments
               SET is_active=?, updated_by_user_id=?, updated_at=CURRENT_TIMESTAMP
             WHERE dept_code=?
        ''', (1 if active else 0, actor_user_id, code))
        conn.commit()
        updated = next(item for item in get_departments_catalog() if item['dept_code'] == code)
        return dict(existing), updated
    finally:
        conn.close()

def get_courses_catalog(include_inactive=True):
    """Return persisted course (subject) masters with department names and usage counts."""
    conn = get_db_connection()
    try:
        where = "" if include_inactive else "WHERE c.is_active=1"
        rows = conn.execute(f'''
            SELECT c.course_code, c.course_name, c.dept_code, d.dept_name,
                   c.credits, c.level, c.course_type, c.max_seats, c.description,
                   c.is_active, c.created_at, c.updated_at,
                   c.created_by_user_id, c.updated_by_user_id,
                   (SELECT COUNT(*) FROM class_sections cs WHERE cs.course_code=c.course_code) AS section_count,
                   (SELECT COUNT(*) FROM teachers t WHERE lower(trim(t.subject))=lower(trim(c.course_name))) AS teacher_count
              FROM courses c
              LEFT JOIN departments d ON d.dept_code=c.dept_code
              {where}
             ORDER BY c.is_active DESC, d.dept_name COLLATE NOCASE, c.course_name COLLATE NOCASE
        ''').fetchall()
        return [dict(row) for row in rows]
    finally:
        conn.close()


def create_course_record(code, name, dept_code, credits_value, level, course_type, max_seats, description, actor_user_id):
    conn = get_db_connection()
    try:
        cursor = conn.cursor()
        cursor.execute('''
            INSERT INTO courses
                (course_code, course_name, dept_code, credits, level, course_type,
                 max_seats, description, is_active, created_at,
                 created_by_user_id, updated_by_user_id, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, CURRENT_TIMESTAMP, ?, ?, CURRENT_TIMESTAMP)
        ''', (code, name, dept_code, credits_value, level or None, course_type or None,
              max_seats, description or None, actor_user_id, actor_user_id))
        conn.commit()
        return next(item for item in get_courses_catalog() if item['course_code'] == code)
    finally:
        conn.close()


def update_course_record(code, name, dept_code, credits_value, level, course_type, max_seats, description, actor_user_id):
    conn = get_db_connection()
    try:
        cursor = conn.cursor()
        existing = cursor.execute("SELECT * FROM courses WHERE course_code=?", (code,)).fetchone()
        if not existing:
            return None, None
        cursor.execute('''
            UPDATE courses
               SET course_name=?, dept_code=?, credits=?, level=?, course_type=?,
                   max_seats=?, description=?, updated_by_user_id=?, updated_at=CURRENT_TIMESTAMP
             WHERE course_code=?
        ''', (name, dept_code, credits_value, level or None, course_type or None,
              max_seats, description or None, actor_user_id, code))
        conn.commit()
        updated = next(item for item in get_courses_catalog() if item['course_code'] == code)
        return dict(existing), updated
    finally:
        conn.close()


def set_course_active(code, active, actor_user_id):
    conn = get_db_connection()
    try:
        cursor = conn.cursor()
        existing = cursor.execute("SELECT * FROM courses WHERE course_code=?", (code,)).fetchone()
        if not existing:
            return None, None
        cursor.execute('''
            UPDATE courses SET is_active=?, updated_by_user_id=?, updated_at=CURRENT_TIMESTAMP
             WHERE course_code=?
        ''', (1 if active else 0, actor_user_id, code))
        conn.commit()
        updated = next(item for item in get_courses_catalog() if item['course_code'] == code)
        return dict(existing), updated
    finally:
        conn.close()


def get_class_sections_catalog(include_inactive=True):
    """Return persisted class-section masters with course/department/semester context."""
    conn = get_db_connection()
    try:
        where = "" if include_inactive else "WHERE cs.is_active=1"
        rows = conn.execute(f'''
            SELECT cs.id, cs.course_code, c.course_name, c.dept_code, d.dept_name,
                   cs.semester_id, sc.label AS semester_label,
                   cs.section, cs.room, cs.max_seats, cs.is_active,
                   cs.created_at, cs.updated_at, cs.created_by_user_id, cs.updated_by_user_id,
                   (SELECT COUNT(*) FROM student_enrollments se
                     WHERE se.course_code=cs.course_code AND se.semester_id=cs.semester_id
                       AND se.section=cs.section) AS enrolled_count,
                   (SELECT COUNT(*) FROM teacher_class_assignments ta
                     WHERE ta.course_code=cs.course_code AND ta.semester_id=cs.semester_id
                       AND ta.section=cs.section) AS assigned_teacher_count
              FROM class_sections cs
              JOIN courses c ON c.course_code=cs.course_code
              LEFT JOIN departments d ON d.dept_code=c.dept_code
              LEFT JOIN semester_config sc ON sc.semester_id=cs.semester_id
              {where}
             ORDER BY cs.is_active DESC, sc.start_date DESC, c.course_code, cs.section
        ''').fetchall()
        return [dict(row) for row in rows]
    finally:
        conn.close()


def create_class_section_record(course_code, semester_id, section, room, max_seats, actor_user_id):
    conn = get_db_connection()
    try:
        cursor = conn.cursor()
        cursor.execute('''
            INSERT INTO class_sections
                (course_code, semester_id, section, room, max_seats, is_active,
                 created_at, created_by_user_id, updated_by_user_id, updated_at)
            VALUES (?, ?, ?, ?, ?, 1, CURRENT_TIMESTAMP, ?, ?, CURRENT_TIMESTAMP)
        ''', (course_code, semester_id, section, room or None, max_seats, actor_user_id, actor_user_id))
        new_id = cursor.lastrowid
        conn.commit()
        return next(item for item in get_class_sections_catalog() if item['id'] == new_id)
    finally:
        conn.close()


def update_class_section_record(section_id, course_code, semester_id, section, room, max_seats, actor_user_id):
    conn = get_db_connection()
    try:
        cursor = conn.cursor()
        existing = cursor.execute("SELECT * FROM class_sections WHERE id=?", (section_id,)).fetchone()
        if not existing:
            return None, None
        cursor.execute('''
            UPDATE class_sections
               SET course_code=?, semester_id=?, section=?, room=?, max_seats=?,
                   updated_by_user_id=?, updated_at=CURRENT_TIMESTAMP
             WHERE id=?
        ''', (course_code, semester_id, section, room or None, max_seats, actor_user_id, section_id))
        conn.commit()
        updated = next(item for item in get_class_sections_catalog() if item['id'] == section_id)
        return dict(existing), updated
    finally:
        conn.close()


def set_class_section_active(section_id, active, actor_user_id):
    conn = get_db_connection()
    try:
        cursor = conn.cursor()
        existing = cursor.execute("SELECT * FROM class_sections WHERE id=?", (section_id,)).fetchone()
        if not existing:
            return None, None
        cursor.execute('''
            UPDATE class_sections SET is_active=?, updated_by_user_id=?, updated_at=CURRENT_TIMESTAMP
             WHERE id=?
        ''', (1 if active else 0, actor_user_id, section_id))
        conn.commit()
        updated = next(item for item in get_class_sections_catalog() if item['id'] == section_id)
        return dict(existing), updated
    finally:
        conn.close()


def _replace_teacher_class_assignments(cursor, user_id, assignments, assigned_by):
    cursor.execute('DELETE FROM teacher_class_assignments WHERE teacher_id=?', (user_id,))
    for assignment in assignments or []:
        cursor.execute('''
            INSERT INTO teacher_class_assignments
                (teacher_id, course_code, semester_id, section, room, assigned_by)
            VALUES (?, ?, ?, ?, ?, ?)
        ''', (
            user_id, assignment['course_code'], assignment['semester_id'],
            assignment['section'], assignment.get('room'), assigned_by,
        ))

def get_analysts_records():
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute('''
        SELECT a.id, a.user_id, a.analyst_id, a.name, a.email, a.department,
               a.status, a.photo_url, a.access_scope, a.assigned_tasks,
               a.updated_at AS profile_updated_at, u.is_active AS account_active,
               u.created_at, u.updated_at, u.last_login_at, u.login_count,
               u.contact_number, u.start_date, u.notification_preferences_json,
               u.profile_notes, u.status_reason, u.created_by_user_id,
               u.updated_by_user_id, creator.email AS created_by_email,
               updater.email AS updated_by_email
        FROM analysts a
        LEFT JOIN users u ON a.user_id = u.id
        LEFT JOIN users creator ON u.created_by_user_id = creator.id
        LEFT JOIN users updater ON u.updated_by_user_id = updater.id
        ORDER BY a.name, a.analyst_id
    ''')
    rows = [dict(row) for row in cursor.fetchall()]
    conn.close()
    return rows

def verify_user(email, password):
    user = UserRepository.get_by_email(email, include_password=True)
    if not user or not check_password_hash(user['password_hash'], password):
        return None
    if user.get('is_active', True):
        UserRepository.record_successful_login(user['email'])
    return user

def change_user_password(email, old_password, new_password):
    user = UserRepository.get_by_email(email, include_password=True)
    if not user or not check_password_hash(user['password_hash'], old_password):
        return False, "Invalid old password"

    if old_password == new_password:
        return False, "New password must differ from the current password"
    valid, message = validate_password(new_password)
    if not valid:
        return False, message

    hashed = generate_password_hash(new_password)
    if not UserRepository.update_password(email, hashed):
        return False, "User account no longer exists"
    return True, "Password updated successfully"


def revoke_user_tokens(email):
    return UserRepository.increment_token_version(email)

def get_users_by_role(role):
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT id, email, name, role, department, created_at FROM users WHERE role = ?", (role,))
    users = [dict(row) for row in cursor.fetchall()]
    conn.close()
    return users

def get_user_by_email(email):
    return UserRepository.get_by_email(email)

def log_activity(user_email, action_type, description, ip_address='127.0.0.1', **evidence):
    try:
        from audit_service import record_event
        record_event(
            user_email=user_email,
            action=action_type,
            description=description,
            ip_address=ip_address,
            **evidence,
        )
        return True
    except Exception as error:
        print(f"Error logging activity: {error}")
        return False

def get_audit_logs():
    try:
        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute("SELECT * FROM audit_trail ORDER BY timestamp DESC")
        rows = [dict(row) for row in cursor.fetchall()]
        conn.close()
        return rows
    except Exception as e:
        print(f"Error getting audit logs: {e}")
        return []


def _audit_filter_sql(filters=None, scope_role='super_admin', scope_email=None):
    filters = filters or {}
    conditions = []
    parameters = []

    search = str(filters.get('search') or '').strip().lower()
    if search:
        pattern = f"%{search}%"
        searchable = (
            "LOWER(a.user_email)", "LOWER(COALESCE(a.actor_role, ''))",
            "LOWER(a.action_type)", "LOWER(a.description)",
            "LOWER(COALESCE(a.entity_name, ''))", "LOWER(COALESCE(a.entity_id, ''))",
            "LOWER(COALESCE(a.job_id, ''))", "LOWER(COALESCE(a.metadata_json, ''))",
        )
        conditions.append("(" + " OR ".join(f"{column} LIKE ?" for column in searchable) + ")")
        parameters.extend([pattern] * len(searchable))

    for key, column in (
        ('category', 'a.category'),
        ('severity', 'a.severity'),
        ('event_status', 'a.event_status'),
        ('entity_type', 'a.entity_type'),
    ):
        value = str(filters.get(key) or '').strip().lower()
        if value:
            conditions.append(f"LOWER(COALESCE({column}, '')) = ?")
            parameters.append(value)

    for key, columns in (
        ('actor', ("a.user_email", "COALESCE(u.name, '')", "COALESCE(a.actor_role, u.role, '')")),
        ('action', ("a.action_type",)),
        ('job_id', ("COALESCE(a.job_id, '')",)),
    ):
        value = str(filters.get(key) or '').strip().lower()
        if value:
            pattern = f"%{value}%"
            conditions.append("(" + " OR ".join(f"LOWER({column}) LIKE ?" for column in columns) + ")")
            parameters.extend([pattern] * len(columns))

    dataset_id = str(filters.get('dataset_id') or '').strip()
    if dataset_id:
        pattern = f'%"dataset_id": {dataset_id}%'
        conditions.append(
            "((LOWER(COALESCE(a.entity_type, '')) = 'dataset' AND a.entity_id = ?) "
            "OR COALESCE(a.metadata_json, '') LIKE ?)"
        )
        parameters.extend((dataset_id, pattern))

    if filters.get('since'):
        conditions.append('a.timestamp >= ?')
        parameters.append(filters['since'])
    if filters.get('until'):
        conditions.append('a.timestamp <= ?')
        parameters.append(filters['until'])

    normalized_role = str(scope_role or '').lower()
    if normalized_role in {'analyst', 'analyst_agent'}:
        conditions.append("a.category = 'data_pipeline'")
    elif normalized_role in {'teacher', 'faculty_teacher'}:
        conditions.append('LOWER(a.user_email) = ?')
        parameters.append(str(scope_email or '').strip().lower())
    elif normalized_role != 'super_admin':
        conditions.append('1 = 0')

    return conditions, parameters


def _audit_select_sql(where_clause):
    return f"""
        SELECT a.id, a.timestamp, a.user_email, a.action_type, a.description,
               a.ip_address, a.actor_user_id,
               COALESCE(a.actor_role, u.role) AS actor_role,
               COALESCE(u.name, 'Recorded account') AS actor_name,
               a.category, a.event_status, a.severity,
               a.entity_type, a.entity_id, a.entity_name, a.job_id,
               a.metadata_json, a.changed_fields_json, a.user_agent
          FROM audit_trail a
          LEFT JOIN users u ON u.id = a.actor_user_id
                            OR (a.actor_user_id IS NULL AND LOWER(u.email) = LOWER(a.user_email))
          {where_clause}
    """


def get_audit_log_page(filters=None, page=1, per_page=50, scope_role='super_admin', scope_email=None):
    """Return one server-filtered page and aggregate counts from persisted audit rows."""
    conditions, parameters = _audit_filter_sql(filters, scope_role, scope_email)
    where_clause = f"WHERE {' AND '.join(conditions)}" if conditions else ''
    safe_page = max(int(page or 1), 1)
    safe_per_page = min(max(int(per_page or 50), 1), 100)
    offset = (safe_page - 1) * safe_per_page
    connection = get_db_connection()
    try:
        summary_row = connection.execute(
            f"""
            SELECT COUNT(*) AS total,
                   SUM(CASE WHEN a.severity='high' THEN 1 ELSE 0 END) AS high_count,
                   SUM(CASE WHEN a.severity='medium' THEN 1 ELSE 0 END) AS medium_count,
                   SUM(CASE WHEN a.category='data_pipeline' THEN 1 ELSE 0 END) AS pipeline_count,
                   MAX(a.timestamp) AS latest_timestamp
              FROM audit_trail a
              LEFT JOIN users u ON u.id = a.actor_user_id
                                OR (a.actor_user_id IS NULL AND LOWER(u.email)=LOWER(a.user_email))
              {where_clause}
            """,
            parameters,
        ).fetchone()
        total = int(summary_row['total'] or 0)
        rows = connection.execute(
            _audit_select_sql(where_clause)
            + " ORDER BY a.timestamp DESC, a.id DESC LIMIT ? OFFSET ?",
            (*parameters, safe_per_page, offset),
        ).fetchall()
        summary = {
            'total': total,
            'high_count': int(summary_row['high_count'] or 0),
            'medium_count': int(summary_row['medium_count'] or 0),
            'pipeline_count': int(summary_row['pipeline_count'] or 0),
            'latest_timestamp': summary_row['latest_timestamp'],
        }
        return [dict(row) for row in rows], summary, safe_page, safe_per_page
    finally:
        connection.close()


def get_audit_log_export(filters=None, limit=5000, scope_role='super_admin', scope_email=None):
    conditions, parameters = _audit_filter_sql(filters, scope_role, scope_email)
    where_clause = f"WHERE {' AND '.join(conditions)}" if conditions else ''
    safe_limit = min(max(int(limit or 5000), 1), 10000)
    connection = get_db_connection()
    try:
        rows = connection.execute(
            _audit_select_sql(where_clause)
            + " ORDER BY a.timestamp DESC, a.id DESC LIMIT ?",
            (*parameters, safe_limit),
        ).fetchall()
        return [dict(row) for row in rows]
    finally:
        connection.close()


def get_hadoop_jobs():
    try:
        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute("SELECT * FROM hadoop_jobs ORDER BY started_at DESC")
        rows = [dict(row) for row in cursor.fetchall()]
        conn.close()
        return rows
    except Exception as e:
        print(f"Error getting hadoop jobs: {e}")
        return []

def create_hadoop_job(job_id, name, status, duration, error_log):
    try:
        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute('''
            INSERT INTO hadoop_jobs (job_id, name, status, duration, error_log)
            VALUES (?, ?, ?, ?, ?)
        ''', (job_id, name, status, duration, error_log))
        conn.commit()
        conn.close()
        return True
    except Exception as e:
        print(f"Error creating hadoop job: {e}")
        return False

def get_model_versions():
    try:
        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute("SELECT * FROM model_versions ORDER BY trained_at DESC")
        rows = [dict(row) for row in cursor.fetchall()]
        conn.close()
        return rows
    except Exception as e:
        print(f"Error getting model versions: {e}")
        return []

def add_model_version(version_id, accuracy, precision, recall, f1_score, is_active=0):
    try:
        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute('''
            INSERT INTO model_versions (version_id, accuracy, precision, recall, f1_score, is_active)
            VALUES (?, ?, ?, ?, ?, ?)
        ''', (version_id, accuracy, precision, recall, f1_score, is_active))
        conn.commit()
        conn.close()
        return True
    except Exception as e:
        print(f"Error adding model version: {e}")
        return False

def activate_model_version(version_id):
    try:
        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute("UPDATE model_versions SET is_active = 0")
        cursor.execute("UPDATE model_versions SET is_active = 1 WHERE version_id = ?", (version_id,))
        conn.commit()
        conn.close()
        return True
    except Exception as e:
        print(f"Error activating model version: {e}")
        return False

def save_setting(key, value):
    try:
        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute("INSERT OR REPLACE INTO system_settings (key, value) VALUES (?, ?)", (key, value))
        conn.commit()
        conn.close()
        return True
    except Exception as e:
        print(f"Error saving setting: {e}")
        return False

def get_setting(key, default=None):
    try:
        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute("SELECT value FROM system_settings WHERE key = ?", (key,))
        row = cursor.fetchone()
        conn.close()
        return row['value'] if row else default
    except Exception as e:
        print(f"Error getting setting: {e}")
        return default

def save_assignment_submission(student_id, course_code, assignment_name, file_name, file_path):
    try:
        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute('''
            INSERT INTO student_assignments (student_id, course_code, assignment_name, file_name, file_path)
            VALUES (?, ?, ?, ?, ?)
        ''', (student_id, course_code, assignment_name, file_name, file_path))
        conn.commit()
        conn.close()
        return True, "Assignment submitted successfully"
    except Exception as e:
        print(f"Error saving assignment: {e}")
        return False, str(e)

def get_student_assignments(student_id):
    try:
        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute("SELECT * FROM student_assignments WHERE student_id = ? ORDER BY submitted_at DESC", (student_id,))
        rows = [dict(row) for row in cursor.fetchall()]
        conn.close()
        return rows
    except Exception as e:
        print(f"Error getting assignments: {e}")
        return []

def update_student_photo(student_id, photo_url):
    try:
        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute("UPDATE students SET photo_url = ? WHERE student_id = ?", (photo_url, student_id))
        conn.commit()
        conn.close()
        return True
    except Exception as e:
        print(f"Error updating photo: {e}")
        return False

def update_teacher_photo(employee_id, photo_url):
    try:
        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute("UPDATE teachers SET photo_url = ? WHERE employee_id = ?", (photo_url, employee_id))
        conn.commit()
        conn.close()
        return True
    except Exception as e:
        print(f"Error updating teacher photo: {e}")
        return False

def update_analyst_photo(analyst_id, photo_url):
    try:
        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute("UPDATE analysts SET photo_url = ? WHERE analyst_id = ?", (photo_url, analyst_id))
        conn.commit()
        conn.close()
        return True
    except Exception as e:
        print(f"Error updating analyst photo: {e}")
        return False

def get_course_assignments():
    try:
        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute("SELECT * FROM course_assignments ORDER BY created_at DESC")
        rows = [dict(row) for row in cursor.fetchall()]
        conn.close()
        return rows
    except Exception as e:
        print(f"Error getting course assignments: {e}")
        return []

def add_course_assignment(course_code, assignment_name, due_date, required_format, priority='Medium'):
    try:
        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute('''
            INSERT INTO course_assignments (course_code, assignment_name, due_date, required_format, priority)
            VALUES (?, ?, ?, ?, ?)
        ''', (course_code, assignment_name, due_date, required_format, priority))
        conn.commit()
        conn.close()
        return True
    except Exception as e:
        print(f"Error adding course assignment: {e}")
        return False

def check_assignment_submitted(student_id, course_code, assignment_name):
    try:
        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute('''
            SELECT id FROM student_assignments 
            WHERE student_id = ? AND course_code = ? AND assignment_name = ?
        ''', (student_id, course_code, assignment_name))
        row = cursor.fetchone()
        conn.close()
        return row is not None
    except Exception as e:
        print(f"Error checking submission: {e}")
        return False
