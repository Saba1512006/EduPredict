import { z } from 'zod'

export const loginSchema = z.object({
  email: z.string().email({ message: 'A valid university email is required' }),
  password: z.string().min(1, { message: 'Password is required' })
})

export const studentFormSchema = z.object({
  name: z.string().min(2, { message: 'Name must be at least 2 characters' }),
  email: z.string().email({ message: 'Invalid email address' }),
  studentId: z.string().min(4, { message: 'Student ID must be at least 4 characters' }),
  gender: z.enum(['Male', 'Female', 'Other']),
  age: z.coerce.number().min(16).max(90, { message: 'Age must be between 16 and 90' }),
  department: z.string().min(1, { message: 'Department selection is required' }),
  semester: z.string().min(1, { message: 'Active semester is required' }),
  attendance: z.coerce.number().min(0).max(100, { message: 'Attendance percentage must be between 0 and 100' }),
  gpa: z.coerce.number().min(0).max(4.0, { message: 'GPA must be between 0.0 and 4.0' }),
  lmsClicks: z.coerce.number().min(0, { message: 'LMS clicks cannot be negative' }),
  studyHours: z.coerce.number().min(0, { message: 'Study hours cannot be negative' }),
  status: z.enum(['Active', 'On Leave', 'Graduated', 'Withdrawn']),
  password: z.string().optional()
})

export const teacherFormSchema = z.object({
  name: z.string().min(2, { message: 'Name is required' }),
  email: z.string().email({ message: 'Invalid email' }),
  teacherId: z.string().min(4, { message: 'Teacher ID must be 4 characters minimum' }),
  department: z.string().min(1, { message: 'Department is required' }),
  subject: z.string().min(1, { message: 'Subject is required' }),
  classes: z.string().min(1, { message: 'Classes list is required' }),
  password: z.string().optional()
})

export const analystFormSchema = z.object({
  name: z.string().min(2, { message: 'Name is required' }),
  email: z.string().email({ message: 'Invalid email' }),
  analystId: z.string().min(4, { message: 'Analyst ID is required' }),
  department: z.string().min(1, { message: 'Department is required' }),
  status: z.enum(['Active', 'Inactive']),
  password: z.string().optional()
})
