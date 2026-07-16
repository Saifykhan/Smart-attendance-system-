import { useState, useEffect, useRef } from "react";
import axios from "axios";
import { useNavigate } from "react-router-dom";
import adminBg from "../assets/admin-bg.png";

const AdminDashboard = () => {
    const navigate = useNavigate();
    const [isSidebarOpen, setIsSidebarOpen] = useState(true);
    const [activeTab, setActiveTab] = useState("dashboard"); // dashboard, add-teacher, teachers, students, timetable, reports
    const [teachers, setTeachers] = useState([]);
    const [students, setStudents] = useState([]);
    const [timetable, setTimetable] = useState([]);
    const [selectedStudentReport, setSelectedStudentReport] = useState(null);
    const [selectedStudentId, setSelectedStudentId] = useState(null);
    const [studentStats, setStudentStats] = useState(null);
    const [loading, setLoading] = useState(false);
    const [editMode, setEditMode] = useState(null); // {type: 'teacher'|'student', data: {}}
    const [formData, setFormData] = useState({});
    const [newTimetable, setNewTimetable] = useState({ subject: "", teacher_id: "", teacher_name: "", day: "Monday", start_time: "09:00", end_time: "10:00", department: "Engineering", section: "" });

    // Biometrics for Add Teacher
    const videoRef = useRef(null);
    const canvasRef = useRef(null);
    const streamRef = useRef(null);
    const [capturedPhotos, setCapturedPhotos] = useState([]);
    const [instruction, setInstruction] = useState("Align face for enrollment");
    const [isStreaming, setIsStreaming] = useState(false);
    const photoLabels = ["Center Face", "Look Left", "Look Right"];

    useEffect(() => {
        if (activeTab === "teachers") fetchTeachers();
        if (activeTab === "students" || activeTab === "reports") fetchStudents();
        if (activeTab === "timetable") {
            fetchTimetable();
            fetchTeachers();
        }
        if (activeTab !== "add-teacher") stopCamera();
    }, [activeTab]);

    const startCamera = async () => {
        setLoading(true);
        try {
            const stream = await navigator.mediaDevices.getUserMedia({ 
                video: { width: 1280, height: 720 },
                audio: false 
            });
            
            if (videoRef.current) {
                videoRef.current.srcObject = stream;
            }
            
            streamRef.current = stream;
            setIsStreaming(true);
            setInstruction(photoLabels[0]);
        } catch (err) {
            console.error("Camera Error:", err);
            alert("Camera access failed. Please ensure you have given permission. Error: " + err.message);
        } finally {
            setLoading(false);
        }
    };

    const stopCamera = () => {
        if (streamRef.current) {
            streamRef.current.getTracks().forEach(track => track.stop());
            streamRef.current = null;
        }
        setIsStreaming(false);
        setInstruction("Align face for enrollment");
    };

    const capturePhoto = () => {
        try {
            if (!videoRef.current || !canvasRef.current) {
                alert("Camera components not ready");
                return;
            }
            const canvas = canvasRef.current;
            const video = videoRef.current;
            canvas.width = video.videoWidth;
            canvas.height = video.videoHeight;
            const ctx = canvas.getContext("2d");
            ctx.drawImage(video, 0, 0);
            
            const photo = canvas.toDataURL("image/jpeg");
            const newPhotos = [...capturedPhotos, photo];
            setCapturedPhotos(newPhotos);
            
            if (newPhotos.length < 3) {
                setInstruction(photoLabels[newPhotos.length]);
            } else {
                setInstruction("Biometrics Ready!");
                stopCamera();
            }
        } catch (err) {
            alert("Capture failed: " + err.message);
        }
    };

    const fetchTeachers = async () => {
        setLoading(true);
        try {
            const res = await axios.get("http://localhost:5000/teachers");
            setTeachers(res.data);
        } catch (err) {
            console.error(err);
        } finally {
            setLoading(false);
        }
    };

    const fetchStudents = async () => {
        setLoading(true);
        try {
            const res = await axios.get("http://localhost:5000/students");
            setStudents(res.data);
        } catch (err) {
            console.error(err);
        } finally {
            setLoading(false);
        }
    };

    const fetchTimetable = async () => {
        setLoading(true);
        try {
            const res = await axios.get("http://localhost:5000/timetable");
            setTimetable(res.data);
        } catch (err) {
            console.error(err);
        } finally {
            setLoading(false);
        }
    };

    const fetchStudentReport = async (studentId) => {
        if (selectedStudentId === studentId) {
            setSelectedStudentReport(null);
            setStudentStats(null);
            setSelectedStudentId(null);
            return;
        }

        setLoading(true);
        try {
            const [historyRes, statsRes] = await Promise.all([
                axios.get(`http://localhost:5000/attendance/history/${studentId}`),
                axios.get(`http://localhost:5000/attendance/stats/${studentId}`)
            ]);
            setSelectedStudentReport(historyRes.data);
            setStudentStats(statsRes.data);
            setSelectedStudentId(studentId);
        } catch (err) {
            console.error(err);
            alert("Failed to fetch reports");
        } finally {
            setLoading(false);
        }
    };

    const addTimetableEntry = async () => {
        try {
            const teacher = teachers.find(t => t.teacher_id === newTimetable.teacher_id);
            const payload = { ...newTimetable, teacher_name: teacher?.full_name || "Unknown" };
            await axios.post("http://localhost:5000/timetable", payload);
            alert("Timetable entry added");
            fetchTimetable();
            setNewTimetable({ subject: "", teacher_id: "", teacher_name: "", day: "Monday", start_time: "09:00", end_time: "10:00", department: "Engineering", section: "" });
        } catch (err) {
            const errorMsg = err.response?.data?.error || "Failed to add entry";
            alert(errorMsg);
        }
    };

    const deleteTimetableEntry = async (id) => {
        if (!window.confirm("Delete this entry?")) return;
        try {
            await axios.delete(`http://localhost:5000/timetable/${id}`);
            fetchTimetable();
        } catch (err) {
            alert("Delete failed");
        }
    };

    const handleEdit = (type, item) => {
        setEditMode({ type, data: item });
        setFormData(item);
    };

    const handleUpdate = async () => {
        try {
            // Exclude MongoDB internal ID from update payload
            const { _id, ...updateData } = formData;
            let url = "";
            if (editMode.type === "teacher") url = `http://localhost:5000/teachers/${editMode.data._id}`;
            else if (editMode.type === "student") url = `http://localhost:5000/students/${editMode.data._id}`;
            else if (editMode.type === "timetable") url = `http://localhost:5000/timetable/${editMode.data._id}`;
            
            await axios.put(url, updateData);
            alert("Updated successfully");
            setEditMode(null);
            if (activeTab === "teachers") fetchTeachers();
            else if (activeTab === "students") fetchStudents();
            else if (activeTab === "timetable") fetchTimetable();
        } catch (err) {
            console.error(err);
            alert("Update failed: " + (err.response?.data?.error || "Server error"));
        }
    };

    const handleDelete = async (type, id) => {
        if (!window.confirm("Are you sure you want to delete this record?")) return;
        try {
            const url = type === "teacher" 
                ? `http://localhost:5000/teachers/${id}`
                : `http://localhost:5000/students/${id}`;
            await axios.delete(url);
            alert("Deleted successfully");
            type === "teacher" ? fetchTeachers() : fetchStudents();
        } catch (err) {
            alert("Delete failed");
        }
    };

    const menuItems = [
        { id: "dashboard", label: "Dashboard", icon: "fa-gauge-high" },
        { id: "add-teacher", label: "Add Teacher", icon: "fa-user-plus" },
        { id: "teachers", label: "Teacher Data", icon: "fa-chalkboard-user" },
        { id: "students", label: "Student Data", icon: "fa-user-graduate" },
        { id: "timetable", label: "Timetable Manage", icon: "fa-clock" },
        { id: "reports", label: "Attendance Reports", icon: "fa-chart-line" },
    ];

    return (
        <div className="min-h-screen bg-[#050505] text-white flex font-sans overflow-hidden relative">
            {/* Background Layer */}
            <div 
                className="fixed inset-0 z-0 bg-cover bg-top bg-no-repeat transition-all duration-1000"
                style={{ backgroundImage: `url(${adminBg})` }}
            >
                <div className="absolute inset-0 bg-black/40"></div>
            </div>

            {/* Animated Sidebar */}
            <div 
                className={`relative z-20 flex flex-col bg-black/40 backdrop-blur-3xl border-r border-white/10 transition-all duration-500 ease-in-out ${
                    isSidebarOpen ? "w-80" : "w-24"
                }`}
            >
                <div className="p-8 flex items-center justify-between border-b border-white/10">
                    {isSidebarOpen && <span className="font-black text-2xl bg-gradient-to-r from-blue-400 to-cyan-500 bg-clip-text text-transparent italic tracking-tighter">ADMIN PORTAL</span>}
                    <button 
                        onClick={() => setIsSidebarOpen(!isSidebarOpen)}
                        className="group flex flex-col items-center justify-center w-12 h-10 rounded-xl bg-black/40 hover:bg-gray-800 transition-all duration-300 border border-white/5 shadow-xl backdrop-blur-md"
                    >
                        <div className="flex flex-col gap-1">
                            <span className={`w-6 h-[2.5px] bg-cyan-400 rounded-full transition-all duration-300 shadow-[0_0_8px_rgba(34,211,238,0.6)] ${isSidebarOpen ? 'rotate-45 translate-y-[7px]' : ''}`}></span>
                            <span className={`w-6 h-[2.5px] bg-cyan-400 rounded-full transition-all duration-300 shadow-[0_0_8px_rgba(34,211,238,0.6)] ${isSidebarOpen ? 'opacity-0' : ''}`}></span>
                            <span className={`w-6 h-[2.5px] bg-cyan-400 rounded-full transition-all duration-300 shadow-[0_0_8px_rgba(34,211,238,0.6)] ${isSidebarOpen ? '-rotate-45 -translate-y-[7px]' : ''}`}></span>
                        </div>
                    </button>
                </div>
                
                <nav className="flex-1 py-6">
                    {menuItems.map(item => (
                        <button
                            key={item.id}
                            onClick={() => setActiveTab(item.id)}
                            className={`w-full flex items-center px-8 py-5 transition-all duration-300 group relative ${
                                activeTab === item.id 
                                ? "text-blue-400 bg-blue-500/10 border-r-4 border-blue-500 shadow-[inset_0_0_20px_rgba(59,130,246,0.1)]" 
                                : "text-gray-300 hover:text-white hover:bg-white/5"
                            }`}
                        >
                            <div className="w-8 flex justify-center">
                                <i className={`fa-solid ${item.icon} text-lg`}></i>
                            </div>
                            {isSidebarOpen && <span className="ml-4 font-bold tracking-tight">{item.label}</span>}
                        </button>
                    ))}
                </nav>

                <div className="p-6 border-t border-white/5">
                    <button 
                        onClick={() => navigate("/")}
                        className="w-full flex items-center text-red-400 hover:text-red-300 transition"
                    >
                        <i className="fa-solid fa-right-from-bracket w-8"></i>
                        {isSidebarOpen && <span className="ml-4 font-bold">Logout</span>}
                    </button>
                </div>
            </div>

            {/* Main Content Area */}
            <div className="flex-1 flex flex-col overflow-auto relative z-10">
                <header className="p-10 border-b border-white/10 bg-black/20 backdrop-blur-2xl sticky top-0 z-30 flex justify-between items-center">
                    <div>
                        <p className="text-[10px] font-black text-blue-500 uppercase tracking-[0.3em] mb-1">Central Intelligence</p>
                        <h1 className="text-4xl font-black uppercase tracking-tighter">
                            {menuItems.find(i => i.id === activeTab)?.label}
                        </h1>
                    </div>
                </header>

                <main className="p-8">
                    {activeTab === "dashboard" && (
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-8 animate-in fade-in slide-in-from-bottom-6 duration-700">
                            <div className="bg-white/5 backdrop-blur-2xl p-10 rounded-[40px] border border-white/10 hover:border-blue-500/40 transition-all duration-500 group relative overflow-hidden shadow-2xl">
                                <div className="absolute top-0 right-0 w-32 h-32 bg-blue-500/10 rounded-full blur-3xl -mr-16 -mt-16 group-hover:bg-blue-500/20 transition"></div>
                                <i className="fa-solid fa-users-gear text-5xl text-blue-500 mb-6 group-hover:scale-110 transition duration-500"></i>
                                <h3 className="text-gray-300 font-bold mb-2 uppercase text-xs tracking-widest">System Engine</h3>
                                <p className="text-3xl font-black tracking-tighter">NEURAL CORE</p>
                                <p className="mt-6 text-emerald-400 text-[10px] font-black flex items-center tracking-widest uppercase">
                                    <span className="w-2.5 h-2.5 bg-emerald-500 rounded-full mr-3 animate-pulse shadow-[0_0_10px_rgba(16,185,129,0.5)]"></span>
                                    Synchronized
                                </p>
                            </div>
                            {/* More status cards */}
                        </div>
                    )}

                    {activeTab === "teachers" && (
                        <div className="bg-white/5 backdrop-blur-2xl rounded-[40px] border border-white/10 overflow-hidden shadow-2xl animate-in fade-in duration-700">
                            <table className="w-full text-left">
                                <thead className="bg-white/5 text-gray-200 uppercase text-xs font-black tracking-widest">
                                    <tr>
                                        <th className="px-6 py-4">Name</th>
                                        <th className="px-6 py-4">Teacher ID</th>
                                        <th className="px-6 py-4">Email</th>
                                        <th className="px-6 py-4">Department</th>
                                        <th className="px-6 py-4">Actions</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-white/5">
                                    {teachers.map(teacher => (
                                        <tr key={teacher._id} className="hover:bg-white/2 transition">
                                            <td className="px-6 py-4 font-bold">
                                                {editMode?.data._id === teacher._id ? (
                                                    <input 
                                                        className="bg-black/50 border border-white/10 rounded px-2 py-1 outline-none focus:border-blue-500 text-white"
                                                        value={formData.full_name}
                                                        onChange={e => setFormData({...formData, full_name: e.target.value})}
                                                    />
                                                ) : teacher.full_name}
                                            </td>
                                            <td className="px-6 py-4 font-mono text-blue-400">{teacher.teacher_id}</td>
                                            <td className="px-6 py-4 text-gray-300">
                                                {editMode?.data._id === teacher._id ? (
                                                    <input 
                                                        className="bg-black/50 border border-white/10 rounded px-2 py-1 outline-none focus:border-blue-500 text-white"
                                                        value={formData.email}
                                                        onChange={e => setFormData({...formData, email: e.target.value})}
                                                    />
                                                ) : teacher.email}
                                            </td>
                                            <td className="px-6 py-4 text-gray-300">
                                                {editMode?.data._id === teacher._id ? (
                                                    <input 
                                                        className="bg-black/50 border border-white/10 rounded px-2 py-1 outline-none focus:border-blue-500 text-white"
                                                        value={formData.department}
                                                        onChange={e => setFormData({...formData, department: e.target.value})}
                                                    />
                                                ) : teacher.department}
                                            </td>
                                            <td className="px-6 py-4 space-x-2">
                                                {editMode?.data._id === teacher._id ? (
                                                    <div className="flex items-center gap-3">
                                                        <button onClick={handleUpdate} className="text-emerald-400 font-black text-[10px] uppercase tracking-widest bg-emerald-500/10 px-4 py-2 rounded-xl hover:bg-emerald-500 hover:text-white transition-all flex items-center shadow-lg shadow-emerald-500/10">
                                                            <i className="fa-solid fa-check-double mr-2"></i> DONE
                                                        </button>
                                                        <button onClick={() => setEditMode(null)} className="text-gray-400 hover:text-white text-[10px] font-black uppercase tracking-widest">Cancel</button>
                                                    </div>
                                                ) : (
                                                    <div className="flex gap-4">
                                                        <button onClick={() => handleEdit('teacher', teacher)} className="text-blue-500 hover:underline flex items-center group">
                                                            <i className="fa-solid fa-pen-to-square mr-1 group-hover:scale-110 transition"></i> Edit
                                                        </button>
                                                        <button onClick={() => handleDelete('teacher', teacher._id)} className="text-red-500 hover:underline flex items-center group">
                                                            <i className="fa-solid fa-trash mr-1 group-hover:scale-110 transition"></i> Delete
                                                        </button>
                                                    </div>
                                                )}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                            {loading && <div className="p-8 text-center text-gray-400">Loading records...</div>}
                        </div>
                    )}

                    {activeTab === "students" && (
                        <div className="bg-white/5 backdrop-blur-2xl rounded-[40px] border border-white/10 overflow-hidden shadow-2xl animate-in fade-in duration-700">
                            <table className="w-full text-left">
                                <thead className="bg-white/5 text-gray-200 uppercase text-xs font-black tracking-widest">
                                    <tr>
                                        <th className="px-6 py-4">Name</th>
                                        <th className="px-6 py-4">Student ID</th>
                                        <th className="px-6 py-4">Email</th>
                                        <th className="px-6 py-4">Department</th>
                                        <th className="px-6 py-4">Section</th>
                                        <th className="px-6 py-4">Actions</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-white/5">
                                    {students.map(student => (
                                        <tr key={student._id} className="hover:bg-white/2 transition">
                                            <td className="px-6 py-4 font-bold">
                                                {editMode?.data._id === student._id ? (
                                                    <input 
                                                        className="bg-black/50 border border-white/10 rounded px-2 py-1 outline-none focus:border-blue-500 text-white"
                                                        value={formData.full_name}
                                                        onChange={e => setFormData({...formData, full_name: e.target.value})}
                                                    />
                                                ) : student.full_name}
                                            </td>
                                            <td className="px-6 py-4 font-mono text-cyan-400">{student.student_id}</td>
                                            <td className="px-6 py-4 text-gray-300">
                                                {editMode?.data._id === student._id ? (
                                                    <input 
                                                        className="bg-black/50 border border-white/10 rounded px-2 py-1 outline-none focus:border-blue-500 text-white"
                                                        value={formData.email}
                                                        onChange={e => setFormData({...formData, email: e.target.value})}
                                                    />
                                                ) : student.email}
                                            </td>
                                            <td className="px-6 py-4 text-gray-300">
                                                {editMode?.data._id === student._id ? (
                                                    <input 
                                                        className="bg-black/50 border border-white/10 rounded px-2 py-1 outline-none focus:border-blue-500 w-32 text-white"
                                                        value={formData.department}
                                                        onChange={e => setFormData({...formData, department: e.target.value})}
                                                    />
                                                ) : student.department}
                                            </td>
                                            <td className="px-6 py-4 text-gray-300">
                                                {editMode?.data._id === student._id ? (
                                                    <input 
                                                        className="bg-black/50 border border-white/10 rounded px-2 py-1 outline-none focus:border-blue-500 w-16 text-white"
                                                        value={formData.section}
                                                        onChange={e => setFormData({...formData, section: e.target.value})}
                                                    />
                                                ) : student.section}
                                            </td>
                                            <td className="px-6 py-4 space-x-2">
                                                {editMode?.data._id === student._id ? (
                                                    <div className="flex items-center gap-3">
                                                        <button onClick={handleUpdate} className="text-emerald-400 font-black text-[10px] uppercase tracking-widest bg-emerald-500/10 px-4 py-2 rounded-xl hover:bg-emerald-500 hover:text-white transition-all flex items-center shadow-lg shadow-emerald-500/10">
                                                            <i className="fa-solid fa-check-double mr-2"></i> DONE
                                                        </button>
                                                        <button onClick={() => setEditMode(null)} className="text-gray-400 hover:text-white text-[10px] font-black uppercase tracking-widest">Cancel</button>
                                                    </div>
                                                ) : (
                                                    <>
                                                        <button onClick={() => handleEdit('student', student)} className="text-blue-500 hover:underline">
                                                            <i className="fa-solid fa-pen-to-square mr-1"></i> Edit
                                                        </button>
                                                        <button onClick={() => handleDelete('student', student._id)} className="text-red-500 hover:underline">
                                                            <i className="fa-solid fa-trash mr-1"></i> Delete
                                                        </button>
                                                    </>
                                                )}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                            {loading && <div className="p-8 text-center text-gray-400">Loading records...</div>}
                        </div>
                    )}

                    {activeTab === "add-teacher" && (
                        <div className="max-w-6xl mx-auto grid lg:grid-cols-2 gap-10 bg-white/5 backdrop-blur-3xl p-12 rounded-[50px] border border-white/10 shadow-2xl animate-in slide-in-from-bottom-10 duration-700">
                            <div>
                                <h2 className="text-2xl font-bold mb-8 text-white">Register New Teacher</h2>
                                <form className="space-y-6" onSubmit={async (e) => {
                                    e.preventDefault();
                                    if (capturedPhotos.length < 3) {
                                        alert("Please complete biometric enrollment");
                                        return;
                                    }
                                    try {
                                        const fd = new FormData(e.target);
                                        const data = Object.fromEntries(fd.entries());
                                        
                                        const res = await axios.post("http://localhost:5000/register-teacher", {
                                            ...data,
                                            photos: capturedPhotos
                                        });
                                        if (res.data.success) {
                                            alert("Teacher Provisioned Successfully");
                                            e.target.reset();
                                            setActiveTab("teachers");
                                        }
                                    } catch (err) {
                                        alert(err.response?.data?.error || "Provisioning failed");
                                    }
                                }}>
                                    <div className="space-y-2">
                                        <label className="text-xs font-black text-white/80 uppercase tracking-widest">Full Name</label>
                                        <input name="full_name" required className="w-full bg-white/5 border border-white/10 rounded-2xl p-4 outline-none focus:border-blue-500 transition text-white"/>
                                    </div>
                                    <div className="space-y-2">
                                        <label className="text-xs font-black text-white/80 uppercase tracking-widest">Teacher ID</label>
                                        <input name="teacher_id" required className="w-full bg-white/5 border border-white/10 rounded-2xl p-4 outline-none focus:border-blue-500 transition font-mono text-white"/>
                                    </div>
                                    <div className="space-y-2">
                                        <label className="text-xs font-black text-white/80 uppercase tracking-widest">Institutional Email</label>
                                        <input type="email" name="email" required className="w-full bg-white/5 border border-white/10 rounded-2xl p-4 outline-none focus:border-blue-500 transition text-white"/>
                                    </div>
                                    <div className="space-y-2">
                                        <label className="text-xs font-black text-white/80 uppercase tracking-widest">Department</label>
                                        <input name="department" required placeholder="e.g. Computer Science" className="w-full bg-white/5 border border-white/10 rounded-2xl p-4 outline-none focus:border-blue-500 transition text-white"/>
                                    </div>
                                    <div className="space-y-2">
                                        <label className="text-xs font-black text-white/80 uppercase tracking-widest">Initial Password</label>
                                        <input type="password" name="password" required className="w-full bg-white/5 border border-white/10 rounded-2xl p-4 outline-none focus:border-blue-500 transition text-white"/>
                                    </div>
                                    <button className="w-full bg-blue-600 hover:bg-blue-500 py-4 rounded-2xl font-black text-lg shadow-xl shadow-blue-500/20 active:scale-95 transition">
                                        PROVISION ACCOUNT
                                    </button>
                                </form>
                            </div>

                            <div className="bg-black/40 p-6 rounded-3xl border border-white/5 flex flex-col items-center justify-center">
                                <p className="text-xs font-black text-blue-500 mb-6 uppercase tracking-widest flex items-center">
                                    <i className="fa-solid fa-face-viewfinder mr-2"></i> Teacher Biometrics
                                </p>
                                
                                <div className="relative w-full aspect-video bg-black rounded-2xl overflow-hidden border border-white/10 mb-6 group">
                                    <video ref={videoRef} autoPlay muted playsInline className="w-full h-full object-cover"></video>
                                    <canvas ref={canvasRef} className="hidden"></canvas>
                                    {!isStreaming && (
                                        <div className="absolute inset-0 flex items-center justify-center bg-[#111114]/90">
                                            <button 
                                                type="button"
                                                onClick={startCamera}
                                                className="px-8 py-3 bg-blue-600 rounded-full font-black text-sm hover:bg-blue-500 transition"
                                            >
                                                START CAMERA
                                            </button>
                                        </div>
                                    )}
                                </div>

                                <div className="w-full text-center space-y-4">
                                    <p className={`text-sm font-bold ${capturedPhotos.length === 3 ? 'text-emerald-400' : 'text-gray-300'}`}>
                                        {instruction}
                                    </p>
                                    
                                    <div className="flex justify-center gap-3">
                                        {[0, 1, 2].map(i => (
                                            <div key={i} className={`w-3 h-3 rounded-full transition-all duration-300 ${capturedPhotos.length > i ? 'bg-emerald-500 scale-110 shadow-lg shadow-emerald-500/50' : 'bg-white/10'}`}></div>
                                        ))}
                                    </div>

                                    {isStreaming && capturedPhotos.length < 3 && (
                                        <button 
                                            type="button"
                                            onClick={capturePhoto}
                                            className="w-full bg-emerald-500 text-white py-4 rounded-2xl font-black text-sm hover:bg-emerald-400 transition active:scale-95 shadow-lg shadow-emerald-500/20"
                                        >
                                            <i className="fa-solid fa-camera mr-2"></i> CAPTURE {photoLabels[capturedPhotos.length].toUpperCase()}
                                        </button>
                                    )}

                                    {capturedPhotos.length > 0 && (
                                        <button 
                                            type="button"
                                            onClick={() => { setCapturedPhotos([]); setIsStreaming(false); stopCamera(); }}
                                            className="text-xs font-black text-gray-500 hover:text-white uppercase tracking-widest transition"
                                        >
                                            Reset Photos
                                        </button>
                                    )}

                                    {capturedPhotos.length === 3 && !isStreaming && (
                                        <div className="p-3 bg-emerald-500/10 text-emerald-400 rounded-xl text-xs font-bold border border-emerald-500/20">
                                            <i className="fa-solid fa-circle-check mr-2"></i> BIOMETRICS VERIFIED
                                        </div>
                                    )}
                                </div>
                            </div>
                        </div>
                    )}

                    {activeTab === "timetable" && (
                        <div className="space-y-8">
                            <div className="bg-[#111114] p-8 rounded-3xl border border-white/5">
                                <h2 className="text-xl font-bold mb-6">Add New Lecture Entry</h2>
                                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 items-end">
                                    <div className="space-y-2">
                                        <label className="text-[10px] font-black text-gray-500 uppercase tracking-widest">Subject</label>
                                        <input 
                                            value={newTimetable.subject}
                                            onChange={e => setNewTimetable({...newTimetable, subject: e.target.value})}
                                            className="w-full bg-[#1a1a1e] border border-white/20 rounded-xl p-3 outline-none focus:border-blue-500 transition text-sm text-white placeholder-gray-500 shadow-inner"
                                            placeholder="e.g. Physics"
                                        />
                                    </div>
                                    <div className="space-y-2">
                                        <label className="text-[10px] font-black text-gray-500 uppercase tracking-widest">Teacher</label>
                                        <select 
                                            value={newTimetable.teacher_id}
                                            onChange={e => setNewTimetable({...newTimetable, teacher_id: e.target.value})}
                                            className="w-full bg-[#1a1a1e] border border-white/20 rounded-xl p-3 outline-none focus:border-blue-500 transition text-sm text-white shadow-inner appearance-none"
                                            style={{ backgroundColor: '#1a1a1e', color: 'white' }}
                                        >
                                            <option value="" className="bg-[#1a1a1e] text-white">Select Teacher</option>
                                            {teachers.map(t => (
                                                <option key={t._id} value={t.teacher_id} className="bg-[#1a1a1e] text-white">
                                                    {t.full_name} ({t.teacher_id})
                                                </option>
                                            ))}
                                        </select>
                                    </div>
                                    <div className="space-y-2">
                                        <label className="text-[10px] font-black text-gray-500 uppercase tracking-widest">Day</label>
                                        <select 
                                            value={newTimetable.day}
                                            onChange={e => setNewTimetable({...newTimetable, day: e.target.value})}
                                            className="w-full bg-[#1a1a1e] border border-white/20 rounded-xl p-3 outline-none focus:border-blue-500 transition text-sm text-white shadow-inner"
                                            style={{ backgroundColor: '#1a1a1e', color: 'white' }}
                                        >
                                            {["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"].map(d => (
                                                <option key={d} value={d} className="bg-[#1a1a1e] text-white">{d}</option>
                                            ))}
                                        </select>
                                    </div>
                                    <div className="space-y-2">
                                        <label className="text-[10px] font-black text-gray-500 uppercase tracking-widest">Start Time</label>
                                        <input 
                                            type="time"
                                            value={newTimetable.start_time}
                                            onChange={e => setNewTimetable({...newTimetable, start_time: e.target.value})}
                                            className="w-full bg-[#1a1a1e] border border-white/20 rounded-xl p-3 outline-none focus:border-blue-500 transition text-sm text-white shadow-inner [color-scheme:dark]"
                                        />
                                    </div>
                                    <div className="space-y-2">
                                        <label className="text-[10px] font-black text-gray-500 uppercase tracking-widest">End Time</label>
                                        <input 
                                            type="time"
                                            value={newTimetable.end_time}
                                            onChange={e => setNewTimetable({...newTimetable, end_time: e.target.value})}
                                            className="w-full bg-[#1a1a1e] border border-white/20 rounded-xl p-3 outline-none focus:border-blue-500 transition text-sm text-white shadow-inner [color-scheme:dark]"
                                        />
                                    </div>
                                    <div className="space-y-2">
                                        <label className="text-[10px] font-black text-gray-500 uppercase tracking-widest">Department</label>
                                        <input 
                                            value={newTimetable.department}
                                            onChange={e => setNewTimetable({...newTimetable, department: e.target.value})}
                                            className="w-full bg-[#1a1a1e] border border-white/20 rounded-xl p-3 outline-none focus:border-blue-500 transition text-sm text-white placeholder-gray-500 shadow-inner"
                                            placeholder="Department"
                                        />
                                    </div>
                                    <div className="space-y-2">
                                        <label className="text-[10px] font-black text-gray-500 uppercase tracking-widest">Section (Location)</label>
                                        <input 
                                            value={newTimetable.section}
                                            onChange={e => setNewTimetable({...newTimetable, section: e.target.value})}
                                            className="w-full bg-[#1a1a1e] border border-white/20 rounded-xl p-3 outline-none focus:border-blue-500 transition text-sm text-white placeholder-gray-500 shadow-inner"
                                            placeholder="e.g. LAB-101"
                                        />
                                    </div>
                                    <button 
                                        onClick={addTimetableEntry}
                                        className="bg-blue-600 hover:bg-blue-500 h-11 rounded-xl font-bold text-sm transition px-6"
                                    >
                                        ADD ENTRY
                                    </button>
                                </div>
                            </div>

                            <div className="bg-[#111114] rounded-3xl border border-white/5 overflow-hidden">
                                <table className="w-full text-left">
                                    <thead className="bg-white/5 text-gray-200 uppercase text-[10px] font-black tracking-widest">
                                        <tr>
                                            <th className="px-6 py-4">Day</th>
                                            <th className="px-6 py-4">Time</th>
                                            <th className="px-6 py-4">Subject</th>
                                            <th className="px-6 py-4">Dept.</th>
                                            <th className="px-6 py-4">Section/Loc</th>
                                            <th className="px-6 py-4">Teacher</th>
                                            <th className="px-6 py-4">Actions</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-white/5">
                                        {timetable.map(entry => (
                                            <tr key={entry._id} className="hover:bg-white/2 transition">
                                                <td className="px-6 py-4 font-bold text-blue-500">
                                                    {editMode?.type === 'timetable' && editMode?.data._id === entry._id ? (
                                                        <select 
                                                            value={formData.day}
                                                            onChange={e => setFormData({...formData, day: e.target.value})}
                                                            className="bg-black/50 border border-white/20 rounded px-2 py-1 outline-none text-white text-xs"
                                                        >
                                                            {["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"].map(d => (
                                                                <option key={d} value={d} className="bg-gray-900">{d}</option>
                                                            ))}
                                                        </select>
                                                    ) : entry.day}
                                                </td>
                                                <td className="px-6 py-4 font-mono text-xs">
                                                    {editMode?.type === 'timetable' && editMode?.data._id === entry._id ? (
                                                        <div className="flex gap-1">
                                                            <input type="time" value={formData.start_time} onChange={e => setFormData({...formData, start_time: e.target.value})} className="bg-black/50 border border-white/20 rounded px-1 [color-scheme:dark] w-20" />
                                                            <input type="time" value={formData.end_time} onChange={e => setFormData({...formData, end_time: e.target.value})} className="bg-black/50 border border-white/20 rounded px-1 [color-scheme:dark] w-20" />
                                                        </div>
                                                    ) : `${entry.start_time} - ${entry.end_time}`}
                                                </td>
                                                <td className="px-6 py-4">
                                                    {editMode?.type === 'timetable' && editMode?.data._id === entry._id ? (
                                                        <input value={formData.subject} onChange={e => setFormData({...formData, subject: e.target.value})} className="bg-black/50 border border-white/20 rounded px-2 py-1 outline-none text-white text-xs w-full" />
                                                    ) : entry.subject}
                                                </td>
                                                <td className="px-6 py-4 text-xs font-bold text-gray-500">
                                                    {editMode?.type === 'timetable' && editMode?.data._id === entry._id ? (
                                                        <input value={formData.department} onChange={e => setFormData({...formData, department: e.target.value})} className="bg-black/50 border border-white/20 rounded px-2 py-1 outline-none text-white text-xs w-full" />
                                                    ) : entry.department}
                                                </td>
                                                <td className="px-6 py-4 text-xs font-black text-blue-400">
                                                    {editMode?.type === 'timetable' && editMode?.data._id === entry._id ? (
                                                        <input value={formData.section} onChange={e => setFormData({...formData, section: e.target.value})} className="bg-black/50 border border-white/20 rounded px-2 py-1 outline-none text-white text-xs w-full" />
                                                    ) : entry.section}
                                                </td>
                                                <td className="px-6 py-4 text-gray-300">
                                                    {editMode?.type === 'timetable' && editMode?.data._id === entry._id ? (
                                                        <select 
                                                            value={formData.teacher_id}
                                                            onChange={e => {
                                                                const tId = e.target.value;
                                                                const teacher = teachers.find(t => t.teacher_id === tId);
                                                                setFormData({...formData, teacher_id: tId, teacher_name: teacher?.full_name || "Unknown"});
                                                            }}
                                                            className="bg-black/50 border border-white/20 rounded px-2 py-1 outline-none text-white text-xs w-full"
                                                        >
                                                            {teachers.map(t => (
                                                                <option key={t._id} value={t.teacher_id} className="bg-gray-900">{t.full_name}</option>
                                                            ))}
                                                        </select>
                                                    ) : entry.teacher_name}
                                                </td>
                                                <td className="px-6 py-4">
                                                    {editMode?.type === 'timetable' && editMode?.data._id === entry._id ? (
                                                        <div className="flex items-center gap-3">
                                                            <button onClick={handleUpdate} className="text-emerald-400 font-black text-[10px] uppercase tracking-widest bg-emerald-500/10 px-3 py-1.5 rounded-xl hover:bg-emerald-500 hover:text-white transition-all shadow-lg shadow-emerald-500/10">
                                                                DONE
                                                            </button>
                                                            <button onClick={() => setEditMode(null)} className="text-gray-500 hover:text-white text-[10px] font-black uppercase">Cancel</button>
                                                        </div>
                                                    ) : (
                                                        <div className="flex gap-4">
                                                            <button onClick={() => handleEdit('timetable', entry)} className="text-blue-500 hover:text-blue-400 transition">
                                                                <i className="fa-solid fa-pen-to-square"></i>
                                                            </button>
                                                            <button onClick={() => deleteTimetableEntry(entry._id)} className="text-red-500 hover:text-red-400 transition">
                                                                <i className="fa-solid fa-trash"></i>
                                                            </button>
                                                        </div>
                                                    )}
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    )}

                    {activeTab === "reports" && (
                        <div className="space-y-8">
                            <div className="grid grid-cols-1 lg:grid-cols-4 gap-8">
                                <div className="lg:col-span-1 bg-[#111114] rounded-3xl border border-white/5 p-6 h-fit sticky top-32">
                                    <h2 className="text-lg font-bold mb-4 flex items-center">
                                        <i className="fa-solid fa-users-viewfinder mr-2 text-blue-500"></i> Students
                                    </h2>
                                    <div className="space-y-2">
                                        {students.map(s => (
                                            <button 
                                                key={s._id}
                                                onClick={() => fetchStudentReport(s.student_id)}
                                                className={`w-full text-left p-4 rounded-2xl transition border ${
                                                    selectedStudentId === s.student_id 
                                                    ? 'bg-blue-500/10 border-blue-500 text-blue-500' 
                                                    : 'bg-white/2 border-white/5 text-gray-400 hover:text-white hover:bg-white/5'
                                                }`}
                                            >
                                                <p className="font-bold text-sm">{s.full_name}</p>
                                                <p className="font-mono text-[10px] uppercase opacity-50">{s.student_id}</p>
                                            </button>
                                        ))}
                                    </div>
                                </div>

                                <div className="lg:col-span-3 space-y-6">
                                    {studentStats && (
                                        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                                            {[
                                                { label: "Weekly Average", value: studentStats.weekly, color: "text-blue-500" },
                                                { label: "Monthly Average", value: studentStats.monthly, color: "text-cyan-500" },
                                                { label: "Annual Average", value: studentStats.annual, color: "text-emerald-500" }
                                            ].map((stat, idx) => (
                                                <div key={idx} className="bg-[#111114] p-6 rounded-3xl border border-white/5 shadow-xl">
                                                    <p className="text-[10px] font-black text-gray-500 uppercase tracking-widest mb-2">{stat.label}</p>
                                                    <p className={`text-4xl font-black ${stat.color}`}>{stat.value.toFixed(1)}%</p>
                                                </div>
                                            ))}
                                        </div>
                                    )}

                                    {selectedStudentReport ? (
                                        <div className="bg-[#111114] rounded-3xl border border-white/5 overflow-hidden">
                                            <div className="p-6 border-b border-white/5 bg-white/2">
                                                <h3 className="font-bold">Attendance History</h3>
                                            </div>
                                            <table className="w-full text-left text-sm">
                                                    <thead className="bg-white/5 text-gray-200 uppercase text-[10px] font-black tracking-widest">
                                                        <tr>
                                                            <th className="px-6 py-4">Date & Time</th>
                                                            <th className="px-6 py-4">Subject</th>
                                                            <th className="px-6 py-4">Teacher</th>
                                                            <th className="px-6 py-4 text-center">Status</th>
                                                        </tr>
                                                    </thead>
                                                    <tbody className="divide-y divide-white/5">
                                                        {selectedStudentReport.map((record, i) => (
                                                            <tr key={i} className="hover:bg-white/2 transition">
                                                                <td className="px-6 py-4 font-mono text-xs">
                                                                    <div className="flex flex-col">
                                                                        <span>{record.date}</span>
                                                                        <span className="opacity-40">{record.time}</span>
                                                                    </div>
                                                                </td>
                                                                <td className="px-6 py-4 font-bold">{record.subject}</td>
                                                                <td className="px-6 py-4 text-gray-400">{record.teacher_id}</td>
                                                                <td className="px-6 py-4">
                                                                    <div className="flex justify-center">
                                                                        <span className={`px-3 py-1 rounded-full text-[10px] font-black ${
                                                                            record.status === 'Present' ? 'bg-emerald-500/10 text-emerald-400' : 'bg-red-500/10 text-red-400'
                                                                        }`}>
                                                                            {record.status.toUpperCase()}
                                                                        </span>
                                                                    </div>
                                                                </td>
                                                            </tr>
                                                        ))}
                                                    </tbody>
                                            </table>
                                        </div>
                                    ) : (
                                        <div className="bg-[#111114] rounded-3xl border border-white/5 p-20 text-center">
                                            <i className="fa-solid fa-chart-simple text-6xl text-white/5 mb-6"></i>
                                            <h3 className="text-xl font-bold text-gray-500">Select a student to view analytics</h3>
                                            <p className="text-gray-600 text-sm mt-2">Comprehensive attendance metrics and history will be displayed here</p>
                                        </div>
                                    )}
                                </div>
                            </div>
                        </div>
                    )}
                </main>
            </div>
        </div>
    );
};

export default AdminDashboard;
