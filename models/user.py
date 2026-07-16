from pydantic import BaseModel, Field, EmailStr
from typing import List

class StudentSchema(BaseModel):
    full_name: str = Field(..., min_length=2, max_length=100)
    student_id: str = Field(..., pattern=r"^[A-Za-z0-9-]+$") 
    email: EmailStr
    password: str = Field(..., min_length=8)
    photos: List[str] = Field(..., min_items=3, max_items=3)
    department: str = Field(..., min_length=2)
    section: str = Field(..., min_length=1)
    registration_year: int = Field(..., ge=2000, le=2100)

class TeacherSchema(BaseModel):
    full_name: str = Field(..., min_length=2, max_length=100)
    teacher_id: str = Field(..., pattern=r"^[A-Za-z0-9-]+$") 
    email: EmailStr
    password: str = Field(..., min_length=8)
    photos: List[str] = Field(..., min_items=1, max_items=3)
    department: str = Field(..., min_length=2)

class AdminSchema(BaseModel):
    full_name: str = Field(..., min_length=2, max_length=100)
    admin_id: str = Field(..., pattern=r"^[A-Za-z0-9-]+$") 
    email: EmailStr
    password: str = Field(..., min_length=8)

class UserLoginSchema(BaseModel):
    username: str = Field(...)
    password: str = Field(...)

class TimetableSchema(BaseModel):
    subject: str = Field(..., min_length=2, max_length=100)
    teacher_id: str = Field(...)
    teacher_name: str = Field(...)
    day: str = Field(..., pattern=r"^(Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday)$")
    start_time: str = Field(..., pattern=r"^\d{2}:\d{2}$")
    end_time: str = Field(..., pattern=r"^\d{2}:\d{2}$")
    department: str = Field(default="Engineering")
    section: str = Field(..., min_length=1)

class AttendanceSchema(BaseModel):
    student_id: str = Field(...)
    student_name: str = Field(...)
    status: str = Field(..., pattern=r"^(Present|Absent)$")
    date: str = Field(...)
    time: str = Field(...)
    subject: str = Field(...)
    teacher_id: str = Field(...)
    unregistered_count: int = Field(default=0)