from flask import request, jsonify
from models.user import StudentSchema, TeacherSchema, AdminSchema, UserLoginSchema
from pydantic import ValidationError
from db import db
from bson import ObjectId

user_collection = db["user"]
teacher_collection = db["teacher"]
admin_collection = db["admin"]
timetable_collection = db["timetable"]
attendance_collection = db["attendance"]

from models.user import TimetableSchema, AttendanceSchema
from datetime import datetime

def format_errors(e):
    # Formats Pydantic ValidationError into a readable string
    return "; ".join([f"{err['loc'][-1]}: {err['msg']}" for err in e.errors()])

def register_student():
    try:
        data = request.get_json()
        student = StudentSchema(**data)
        
        student_dict = student.model_dump()
        
        if user_collection.find_one({"student_id": student.student_id}):
            return jsonify({"error": "Student ID already registered"}), 400

        result = user_collection.insert_one(student_dict)
        
        return jsonify({"message": "Student registered", "success": True, "id": str(result.inserted_id)}), 201

    except ValidationError as e:
        return jsonify({"error": format_errors(e)}), 400
    except Exception as e:
        return jsonify({"error": str(e)}), 500

def login_student():
    try:
        data = request.get_json()
        login_data = UserLoginSchema(**data)
        
        user = user_collection.find_one({"student_id": login_data.username})
        
        if not user:
            return jsonify({"error": "User not found"}), 404
            
        if user["password"] != login_data.password:
            return jsonify({"error": "Invalid password"}), 401
            
        return jsonify({
            "success": True,
            "user": {
                "full_name": user["full_name"],
                "student_id": user["student_id"],
                "email": user["email"],
                "photos": user["photos"],
                "department": user.get("department", "N/A"),
                "section": user.get("section", "N/A"),
                "registration_year": user.get("registration_year", "N/A")
            }
        }), 200

    except ValidationError as e:
        return jsonify({"error": format_errors(e)}), 400
    except Exception as e:
        return jsonify({"error": str(e)}), 500

def register_teacher():
    try:
        data = request.get_json()
        teacher = TeacherSchema(**data)
        
        teacher_dict = teacher.model_dump()
        
        if teacher_collection.find_one({"teacher_id": teacher.teacher_id}):
            return jsonify({"error": "Teacher ID already registered"}), 400

        result = teacher_collection.insert_one(teacher_dict)
        
        return jsonify({"message": "Teacher registered", "success": True, "id": str(result.inserted_id)}), 201

    except ValidationError as e:
        return jsonify({"error": format_errors(e)}), 400
    except Exception as e:
        return jsonify({"error": str(e)}), 500

def login_teacher():
    try:
        data = request.get_json()
        login_data = UserLoginSchema(**data)
        
        teacher = teacher_collection.find_one({"teacher_id": login_data.username})
        
        if not teacher:
            return jsonify({"error": "Teacher not found"}), 404
            
        if teacher["password"] != login_data.password:
            return jsonify({"error": "Invalid password"}), 401
            
        return jsonify({
            "message": "Login successful", 
            "success": True,
            "user": {
                "id": str(teacher["_id"]),
                "full_name": teacher["full_name"], 
                "teacher_id": teacher["teacher_id"],
                "department": teacher.get("department", "N/A"),
                "photos": teacher.get("photos", [])
            }
        }), 200

    except ValidationError as e:
        return jsonify({"error": format_errors(e)}), 400
    except Exception as e:
        return jsonify({"error": str(e)}), 500

def register_admin():
    try:
        # Check if an admin already exists
        if admin_collection.count_documents({}) > 0:
            return jsonify({"error": "Administrator account already exists. Only one admin is allowed."}), 400

        data = request.get_json()
        admin = AdminSchema(**data)
        
        admin_dict = admin.model_dump()
        
        if admin_collection.find_one({"admin_id": admin.admin_id}):
            return jsonify({"error": "Admin ID already registered"}), 400

        result = admin_collection.insert_one(admin_dict)
        
        return jsonify({"message": "Admin registered successfully", "success": True, "id": str(result.inserted_id)}), 201

    except ValidationError as e:
        return jsonify({"error": format_errors(e)}), 400
    except Exception as e:
        return jsonify({"error": str(e)}), 500

def login_admin():
    try:
        data = request.get_json()
        login_data = UserLoginSchema(**data)
        
        admin = admin_collection.find_one({"admin_id": login_data.username})
        
        if not admin:
            return jsonify({"error": "Admin not found"}), 404
            
        if admin["password"] != login_data.password:
            return jsonify({"error": "Invalid password"}), 401
            
        return jsonify({
            "message": "Login successful", 
            "success": True,
            "user": {
                "full_name": admin["full_name"], 
                "admin_id": admin["admin_id"]
            }
        }), 200

    except ValidationError as e:
        return jsonify({"error": format_errors(e)}), 400
    except Exception as e:
        return jsonify({"error": str(e)}), 500

def unified_login():
    try:
        data = request.get_json()
        login_data = UserLoginSchema(**data)
        username = login_data.username
        password = login_data.password

        # Check Admin
        admin = admin_collection.find_one({"admin_id": username})
        if admin:
            if admin["password"] == password:
                return jsonify({
                    "success": True,
                    "role": "admin",
                    "user": {
                        "full_name": admin["full_name"],
                        "admin_id": admin["admin_id"]
                    }
                }), 200
            else:
                return jsonify({"error": "Invalid password"}), 401

        # Check Teacher
        teacher = teacher_collection.find_one({"teacher_id": username})
        if teacher:
            if teacher["password"] == password:
                return jsonify({
                    "success": True,
                    "role": "teacher",
                    "user": {
                        "id": str(teacher["_id"]),
                        "full_name": teacher["full_name"],
                        "teacher_id": teacher["teacher_id"],
                        "department": teacher.get("department", "N/A"),
                        "photos": teacher.get("photos", [])
                    }
                }), 200
            else:
                return jsonify({"error": "Invalid password"}), 401

        # Check Student
        student = user_collection.find_one({"student_id": username})
        if student:
            if student["password"] == password:
                return jsonify({
                    "success": True,
                    "role": "student",
                    "user": {
                        "full_name": student["full_name"],
                        "student_id": student["student_id"],
                        "email": student["email"],
                        "photos": student["photos"],
                        "department": student.get("department", "N/A"),
                        "section": student.get("section", "N/A"),
                        "registration_year": student.get("registration_year", "N/A")
                    }
                }), 200
            else:
                return jsonify({"error": "Invalid password"}), 401

        return jsonify({"error": "User not found"}), 404

    except ValidationError as e:
        return jsonify({"error": format_errors(e)}), 400
    except Exception as e:
        return jsonify({"error": str(e)}), 500

def get_all_teachers():
    try:
        teachers = list(teacher_collection.find())
        for t in teachers:
            t["_id"] = str(t["_id"])
        return jsonify(teachers), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500

def get_all_students():
    try:
        students = list(user_collection.find())
        for s in students:
            s["_id"] = str(s["_id"])
        return jsonify(students), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500

def update_teacher(id_or_sid):
    try:
        data = request.get_json()
        
        # Try finding by MongoDB _id first, then by teacher_id string
        query = {}
        try:
            query = {"_id": ObjectId(id_or_sid)}
        except:
            query = {"teacher_id": id_or_sid}
            
        result = teacher_collection.update_one(query, {"$set": data})
        if result.matched_count == 0:
            return jsonify({"error": "Teacher not found"}), 404
        return jsonify({"message": "Teacher updated successfully", "success": True}), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500

def update_student(student_id):
    try:
        data = request.get_json()
        result = user_collection.update_one({"_id": ObjectId(student_id)}, {"$set": data})
        if result.matched_count == 0:
            return jsonify({"error": "Student not found"}), 404
        return jsonify({"message": "Student updated successfully"}), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500

def delete_teacher(teacher_id):
    try:
        result = teacher_collection.delete_one({"_id": ObjectId(teacher_id)})
        if result.deleted_count == 0:
            return jsonify({"error": "Teacher not found"}), 404
        return jsonify({"message": "Teacher deleted successfully"}), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500

def delete_student(student_id):
    try:
        result = user_collection.delete_one({"_id": ObjectId(student_id)})
        if result.deleted_count == 0:
            return jsonify({"error": "Student not found"}), 404
        return jsonify({"message": "Student deleted successfully"}), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500

# Timetable Controllers
def add_timetable_entry():
    try:
        data = request.get_json()
        timetable = TimetableSchema(**data)
        timetable_dict = timetable.model_dump()

        # Conflict Check: Same day, same start time
        # 1. Section Conflict (Location)
        section_conflict = timetable_collection.find_one({
            "day": timetable.day,
            "start_time": timetable.start_time,
            "section": timetable.section
        })
        if section_conflict:
            return jsonify({"error": f"Section {timetable.section} is already occupied at this time by {section_conflict['subject']}"}), 400

        # 2. Teacher Conflict
        teacher_conflict = timetable_collection.find_one({
            "day": timetable.day,
            "start_time": timetable.start_time,
            "teacher_id": timetable.teacher_id
        })
        if teacher_conflict:
            return jsonify({"error": f"Teacher is already assigned to {teacher_conflict['subject']} at this time"}), 400

        result = timetable_collection.insert_one(timetable_dict)
        return jsonify({"message": "Timetable entry added", "success": True, "id": str(result.inserted_id)}), 201
    except ValidationError as e:
        return jsonify({"error": format_errors(e)}), 400
    except Exception as e:
        return jsonify({"error": str(e)}), 500

def get_all_timetable_entries():
    try:
        entries = list(timetable_collection.find())
        for e in entries:
            e["_id"] = str(e["_id"])
        return jsonify(entries), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500

def delete_timetable_entry(entry_id):
    try:
        result = timetable_collection.delete_one({"_id": ObjectId(entry_id)})
        if result.deleted_count == 0:
            return jsonify({"error": "Entry not found"}), 404
        return jsonify({"message": "Timetable entry deleted"}), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500

def update_timetable_entry(entry_id):
    try:
        data = request.get_json()
        # Remove internal ID if present to avoid MongoDB modification errors
        if "_id" in data:
            del data["_id"]
            
        result = timetable_collection.update_one({"_id": ObjectId(entry_id)}, {"$set": data})
        if result.matched_count == 0:
            return jsonify({"error": "Entry not found"}), 404
        return jsonify({"message": "Timetable entry updated", "success": True}), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500

# Attendance Controllers
def record_attendance():
    try:
        data = request.get_json()
        # Data is a list of attendance records
        records = data.get("records", [])
        unregistered_count = data.get("unregistered_count", 0)
        subject = data.get("subject")
        teacher_id = data.get("teacher_id")
        date = data.get("date")
        time = data.get("time")

        if not records and unregistered_count == 0:
             return jsonify({"error": "No attendance data provided"}), 400

        for rec in records:
            rec["subject"] = subject
            rec["teacher_id"] = teacher_id
            rec["date"] = date
            rec["time"] = time
            rec["unregistered_count"] = 0 # Individual student records don't track this
            attendance = AttendanceSchema(**rec)
            attendance_collection.insert_one(attendance.model_dump())

        # Log unregistered count as a separate "summary" entry if needed, 
        # or associate it with the session. For simplicity, we can store it in each record or a summary record.
        # Let's add a summary record for the session if there are unregistered students.
        if unregistered_count > 0:
            summary_record = {
                "student_id": "unregistered",
                "student_name": "Unregistered Students",
                "status": "N/A",
                "date": date,
                "time": time,
                "subject": subject,
                "teacher_id": teacher_id,
                "unregistered_count": unregistered_count
            }
            attendance_collection.insert_one(summary_record)

        return jsonify({"message": "Attendance recorded successfully", "success": True}), 201
    except ValidationError as e:
        return jsonify({"error": format_errors(e)}), 400
    except Exception as e:
        return jsonify({"error": str(e)}), 500

def get_student_attendance_history(student_id):
    try:
        history = list(attendance_collection.find({"student_id": student_id}))
        for h in history:
            h["_id"] = str(h["_id"])
        return jsonify(history), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500

def get_attendance_stats(student_id):
    try:
        # Calculate averages: week, month, annual
        # In a real app, use aggregation. For now, we simulate logic.
        from datetime import datetime, timedelta
        total_present = attendance_collection.count_documents({"student_id": student_id, "status": "Present"})
        total_sessions = attendance_collection.count_documents({"student_id": student_id})

        # Placeholder averages (Replace with actual logic)
        stats = {
            "weekly": 0,
            "monthly": 0,
            "annual": 0,
            "total_present": total_present,
            "total_sessions": total_sessions
        }
        
        if total_sessions > 0:
            avg = (total_present / total_sessions) * 100
            stats["weekly"] = avg
            stats["monthly"] = avg
            stats["annual"] = avg

        return jsonify(stats), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500

def get_unregistered_attendance_stats():
    try:
        # Get count of unregistered students seen
        records = list(attendance_collection.find({"student_id": "unregistered"}))
        total_unregistered = sum(r.get("unregistered_count", 0) for r in records)
        return jsonify({"total_unregistered": total_unregistered, "history": records}), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500