import database

def calculate_semester_gpa(student_id: str, semester_id: str) -> dict:
    try:
        conn = database.get_db_connection()
        cursor = conn.cursor()
        
        # Load enrollments with credit weights and grade points
        cursor.execute("""
            SELECT c.credits, gs.grade_points, gs.is_passing, se.status
            FROM student_enrollments se
            JOIN courses c ON se.course_code = c.course_code
            JOIN grading_schema gs ON se.grade = gs.grade_letter
            WHERE se.student_id = ? AND se.semester_id = ?
            AND se.status != 'Withdrawn'
        """, (student_id, semester_id))
        enrollments = [dict(row) for row in cursor.fetchall()]
        conn.close()
        
        if not enrollments:
            return {"gpa": 0.0, "credits_attempted": 0, "credits_earned": 0}

        total_quality_points = sum(
            row["credits"] * row["grade_points"] for row in enrollments
        )
        credits_attempted = sum(row["credits"] for row in enrollments)
        credits_earned = sum(
            row["credits"] for row in enrollments if row["is_passing"]
        )

        gpa = round(total_quality_points / credits_attempted, 2) if credits_attempted > 0 else 0.0

        return {
            "gpa": gpa,
            "credits_attempted": credits_attempted,
            "credits_earned": credits_earned,
            "quality_points": round(total_quality_points, 2)
        }
    except Exception as e:
        print(f"Error calculating semester GPA: {e}")
        return {"gpa": 0.0, "credits_attempted": 0, "credits_earned": 0}

def calculate_cgpa(student_id: str) -> dict:
    try:
        conn = database.get_db_connection()
        cursor = conn.cursor()
        cursor.execute("""
            SELECT DISTINCT semester_id FROM student_enrollments
            WHERE student_id = ? AND status != 'In Progress'
            ORDER BY semester_id
        """, (student_id,))
        semesters = [row['semester_id'] for row in cursor.fetchall()]
        conn.close()

        total_quality_points = 0.0
        total_credits_attempted = 0
        total_credits_earned = 0

        for sem_id in semesters:
            result = calculate_semester_gpa(student_id, sem_id)
            sem_gpa = result["gpa"]
            sem_credits = result["credits_attempted"]
            total_quality_points += sem_gpa * sem_credits
            total_credits_attempted += sem_credits
            total_credits_earned += result["credits_earned"]

        cgpa = round(total_quality_points / total_credits_attempted, 2) if total_credits_attempted > 0 else 0.0

        return {
            "cgpa": cgpa,
            "total_credits_attempted": total_credits_attempted,
            "total_credits_earned": total_credits_earned
        }
    except Exception as e:
        print(f"Error calculating CGPA: {e}")
        return {"cgpa": 0.0, "total_credits_attempted": 0, "total_credits_earned": 0}

def validate_prerequisites(student_id: str, course_code: str) -> dict:
    try:
        conn = database.get_db_connection()
        cursor = conn.cursor()
        cursor.execute("""
            SELECT cp.prerequisite_code, cp.min_grade,
                   cp.is_corequisite, gs.grade_points AS min_points
            FROM course_prerequisites cp
            JOIN grading_schema gs ON cp.min_grade = gs.grade_letter
            WHERE cp.course_code = ?
        """, (course_code,))
        prerequisites = [dict(row) for row in cursor.fetchall()]

        errors = []
        for prereq in prerequisites:
            if prereq["is_corequisite"]:
                continue

            cursor.execute("""
                SELECT se.grade, gs.grade_points, se.status
                FROM student_enrollments se
                JOIN grading_schema gs ON se.grade = gs.grade_letter
                WHERE se.student_id = ? AND se.course_code = ?
                AND se.status = 'Cleared'
            """, (student_id, prereq["prerequisite_code"]))
            earned = cursor.fetchone()

            if not earned:
                errors.append({
                    "type": "prerequisite_not_met",
                    "required_course": prereq["prerequisite_code"],
                    "min_grade": prereq["min_grade"],
                    "message": f"Must clear {prereq['prerequisite_code']} with minimum {prereq['min_grade']} grade first"
                })
            elif earned["grade_points"] < prereq["min_points"]:
                errors.append({
                    "type": "grade_requirement_not_met",
                    "required_course": prereq["prerequisite_code"],
                    "earned_grade": earned["grade"],
                    "min_grade": prereq["min_grade"],
                    "message": f"Earned {earned['grade']} in {prereq['prerequisite_code']}, need minimum {prereq['min_grade']}"
                })

        conn.close()
        return {"eligible": len(errors) == 0, "errors": errors}
    except Exception as e:
        print(f"Error validating prerequisites: {e}")
        return {"eligible": False, "errors": [{"type": "system_error", "message": str(e)}]}

def determine_academic_standing(cgpa: float, backlogs: int) -> str:
    if cgpa >= 2.0 and backlogs == 0:
        return "Good Standing"
    elif cgpa >= 1.7 and backlogs <= 2:
        return "Academic Warning"
    elif cgpa >= 1.0 and backlogs <= 4:
        return "Academic Probation"
    else:
        return "Academic Dismissal"

def validate_credit_load(student_id: str, semester_id: str, new_course_credits: int) -> dict:
    try:
        conn = database.get_db_connection()
        cursor = conn.cursor()
        
        cursor.execute("""
            SELECT max_credit_load, min_credit_load
            FROM semester_config WHERE semester_id = ?
        """, (semester_id,))
        config = cursor.fetchone()
        
        cursor.execute("""
            SELECT COALESCE(SUM(c.credits), 0) AS total
            FROM student_enrollments se
            JOIN courses c ON se.course_code = c.course_code
            WHERE se.student_id = ? AND se.semester_id = ?
            AND se.status != 'Withdrawn'
        """, (student_id, semester_id))
        current_credits = cursor.fetchone()["total"]
        conn.close()

        max_load = config["max_credit_load"] if config else 21
        projected = current_credits + new_course_credits

        return {
            "current_load": current_credits,
            "projected_load": projected,
            "max_allowed": max_load,
            "eligible": projected <= max_load,
            "error": f"Adding this course ({new_course_credits} credits) would exceed maximum credit load ({max_load}). Currently enrolled: {current_credits} credits." if projected > max_load else None
        }
    except Exception as e:
        print(f"Error validating credit load: {e}")
        return {"eligible": False, "error": str(e)}

def recalculate_standing(student_id: str):
    try:
        conn = database.get_db_connection()
        cursor = conn.cursor()
        
        # Get all semesters where this student has enrollments
        cursor.execute("""
            SELECT DISTINCT semester_id FROM student_enrollments
            WHERE student_id = ?
        """, (student_id,))
        semesters = [r['semester_id'] for r in cursor.fetchall()]
        
        for sem_id in semesters:
            gpa_data = calculate_semester_gpa(student_id, sem_id)
            cgpa_data = calculate_cgpa(student_id)
            
            # Count active failed courses (backlogs)
            cursor.execute("""
                SELECT COUNT(*) AS cnt FROM student_enrollments
                WHERE student_id = ? AND status = 'Failed'
            """, (student_id,))
            backlogs = cursor.fetchone()["cnt"]
            
            standing = determine_academic_standing(cgpa_data["cgpa"], backlogs)
            
            cursor.execute("""
                INSERT OR REPLACE INTO academic_standing 
                (student_id, semester_id, semester_gpa, cumulative_cgpa, 
                 total_credits_attempted, total_credits_earned, backlogs_count, standing)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            """, (student_id, sem_id, gpa_data["gpa"], cgpa_data["cgpa"],
                  cgpa_data["total_credits_attempted"], cgpa_data["total_credits_earned"],
                  backlogs, standing))
            
        conn.commit()
        conn.close()
    except Exception as e:
        print(f"Error recalculating academic standing: {e}")

def check_time_overlap(start1, end1, start2, end2):
    return not (end1 <= start2 or start1 >= end2)

def validate_exam_schedule_conflicts(course_code, semester_id, exam_date, start_time, end_time, room_allocated, invigilator_id):
    import database
    conn = database.get_db_connection()
    cursor = conn.cursor()
    
    conflicts = []
    
    # 1. Check Room Bookings Overlaps
    cursor.execute("""
        SELECT course_code, start_time, end_time, room_allocated FROM exam_schedule
        WHERE exam_date = ? AND room_allocated = ?
    """, (exam_date, room_allocated))
    room_bookings = cursor.fetchall()
    for row in room_bookings:
        if check_time_overlap(start_time, end_time, row["start_time"], row["end_time"]):
            conflicts.append(f"Room '{room_allocated}' is already booked for course {row['course_code']} from {row['start_time']} to {row['end_time']}.")

    # 2. Check Invigilator Overlaps
    cursor.execute("""
        SELECT course_code, start_time, end_time, t.name FROM exam_schedule es
        JOIN teachers t ON es.invigilator_id = t.id
        WHERE es.exam_date = ? AND es.invigilator_id = ?
    """, (exam_date, invigilator_id))
    invig_bookings = cursor.fetchall()
    for row in invig_bookings:
        if check_time_overlap(start_time, end_time, row["start_time"], row["end_time"]):
            conflicts.append(f"Invigilator {row['name']} is already assigned to course {row['course_code']} from {row['start_time']} to {row['end_time']}.")

    # 3. Check Student Enrolled Overlaps
    cursor.execute("""
        SELECT student_id FROM student_enrollments
        WHERE course_code = ? AND semester_id = ?
    """, (course_code, semester_id))
    enrolled_students = [r["student_id"] for r in cursor.fetchall()]
    
    if enrolled_students:
        placeholders = ",".join(["?"] * len(enrolled_students))
        cursor.execute(f"""
            SELECT es.course_code, es.start_time, es.end_time, ese.student_id, s.name FROM exam_schedule es
            JOIN exam_seating ese ON es.id = ese.exam_schedule_id
            JOIN students s ON ese.student_id = s.student_id
            WHERE es.exam_date = ? AND ese.student_id IN ({placeholders})
        """, [exam_date] + enrolled_students)
        student_exam_slots = cursor.fetchall()
        
        for row in student_exam_slots:
            if check_time_overlap(start_time, end_time, row["start_time"], row["end_time"]):
                conflicts.append(f"Student {row['name']} ({row['student_id']}) has a scheduling conflict: also taking exam for {row['course_code']} from {row['start_time']} to {row['end_time']}.")
                
    conn.close()
    return conflicts

def generate_seating_plan(exam_schedule_id, shuffle_mode='sequence'):
    import database
    import random
    conn = database.get_db_connection()
    cursor = conn.cursor()
    
    cursor.execute("SELECT course_code, semester_id, room_allocated FROM exam_schedule WHERE id = ?", (exam_schedule_id,))
    exam = cursor.fetchone()
    if not exam:
        conn.close()
        return False, "Exam schedule record not found"
        
    course_code = exam["course_code"]
    semester_id = exam["semester_id"]
    room = exam["room_allocated"]
    
    cursor.execute("""
        SELECT student_id FROM student_enrollments
        WHERE course_code = ? AND semester_id = ?
    """, (course_code, semester_id))
    student_ids = [r["student_id"] for r in cursor.fetchall()]
    
    if not student_ids:
        conn.close()
        return False, "No students enrolled in this course for the selected semester"
        
    if shuffle_mode == 'shuffle':
        random.shuffle(student_ids)
    else:
        student_ids.sort()
        
    cursor.execute("DELETE FROM exam_seating WHERE exam_schedule_id = ?", (exam_schedule_id,))
    
    for index, student_id in enumerate(student_ids):
        row_letter = chr(65 + (index // 10))
        seat_num = (index % 10) + 1
        seat_code = f"{room}-{row_letter}{seat_num:02d}"
        
        cursor.execute("""
            INSERT OR REPLACE INTO exam_seating (exam_schedule_id, student_id, seat_number)
            VALUES (?, ?, ?)
        """, (exam_schedule_id, student_id, seat_code))
        
    conn.commit()
    conn.close()
    return True, f"Generated seats for {len(student_ids)} students successfully"
