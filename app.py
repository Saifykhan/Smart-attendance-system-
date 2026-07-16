from flask import Flask
from flask_cors import CORS
from controllers.userController import (
    register_student, login_student, register_teacher, login_teacher, register_admin, login_admin,
    unified_login,
    get_all_teachers, get_all_students, update_teacher, update_student, delete_teacher, delete_student,
    add_timetable_entry, get_all_timetable_entries, delete_timetable_entry, update_timetable_entry,
    record_attendance, get_student_attendance_history, get_attendance_stats, get_unregistered_attendance_stats
)


app = Flask(__name__)
CORS(app)
@app.route('/')
def index():
    return str("server is running")

@app.route('/register-student', methods=['POST'])
def handle_registration():
    return register_student()

@app.route('/login-student', methods=['POST'])
def handle_login():
    return login_student()

@app.route('/register-teacher', methods=['POST'])
def handle_teacher_registration():
    return register_teacher()

@app.route('/login-teacher', methods=['POST'])
def handle_teacher_login():
    return login_teacher()

@app.route('/register-admin', methods=['POST'])
def handle_admin_registration():
    return register_admin()

@app.route('/login-admin', methods=['POST'])
def handle_admin_login():
    return login_admin()

@app.route('/login', methods=['POST'])
def handle_unified_login():
    return unified_login()

# Management Routes
@app.route('/teachers', methods=['GET'])
def list_teachers():
    return get_all_teachers()

@app.route('/students', methods=['GET'])
def list_students():
    return get_all_students()

@app.route('/teachers/<id>', methods=['PUT'])
def edit_teacher(id):
    return update_teacher(id)

@app.route('/students/<id>', methods=['PUT'])
def edit_student(id):
    return update_student(id)

@app.route('/teachers/<id>', methods=['DELETE'])
def remove_teacher(id):
    return delete_teacher(id)

@app.route('/students/<id>', methods=['DELETE'])
def remove_student(id):
    return delete_student(id)

# Timetable Routes
@app.route('/timetable', methods=['POST'])
def handle_add_timetable():
    return add_timetable_entry()

@app.route('/timetable', methods=['GET'])
def handle_get_timetable():
    return get_all_timetable_entries()

@app.route('/timetable/<id>', methods=['DELETE'])
def handle_delete_timetable(id):
    return delete_timetable_entry(id)

@app.route('/timetable/<id>', methods=['PUT'])
def handle_update_timetable(id):
    return update_timetable_entry(id)

# Attendance Routes
@app.route('/attendance', methods=['POST'])
def handle_record_attendance():
    return record_attendance()

@app.route('/attendance/history/<student_id>', methods=['GET'])
def handle_get_attendance_history(student_id):
    return get_student_attendance_history(student_id)

@app.route('/attendance/stats/<student_id>', methods=['GET'])
def handle_get_attendance_stats(student_id):
    return get_attendance_stats(student_id)

@app.route('/attendance/unregistered/stats', methods=['GET'])
def handle_get_unregistered_stats():
    return get_unregistered_attendance_stats()

if __name__ == '__main__':
    app.run(debug=True)