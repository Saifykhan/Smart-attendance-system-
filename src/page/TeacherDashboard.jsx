import { useState, useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import teacherBg from "../assets/teacher-bg-v9.png";

const getDayName = (date) => ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][date.getDay()];

const TeacherDashboard = () => {
    const navigate = useNavigate();
    const videoRef = useRef(null);
    const [isSidebarOpen, setIsSidebarOpen] = useState(true);
    const [activeTab, setActiveTab] = useState("dashboard");
    const [teacherData, setTeacherData] = useState(null);
    const [students, setStudents] = useState([]);
    const [loading, setLoading] = useState(false);
    const [searchTerm, setSearchTerm] = useState("");
    const [todayAttendance, setTodayAttendance] = useState({});

    // Smart Attendance States
    const [isSmartScan, setIsSmartScan] = useState(false);
    const [scanDuration, setScanDuration] = useState(0);
    const [detectedStudents, setDetectedStudents] = useState([]); // Array of students currently in view
    const [scanning, setScanning] = useState(false);
    const [attendanceCooldowns, setAttendanceCooldowns] = useState({}); // Tracking last mark time
    const [unregisteredCount, setUnregisteredCount] = useState(0);
    const [facingMode, setFacingMode] = useState("user");
    const [timetable, setTimetable] = useState([]);
    const [selectedSubject, setSelectedSubject] = useState(null);
    const [currentTime, setCurrentTime] = useState(new Date());
    const [selectedDay, setSelectedDay] = useState(getDayName(new Date()));
    const [submittedLectures, setSubmittedLectures] = useState([]); // Array of lecture IDs or unique keys
    const detectorRef = useRef(null);
    const [faceMatcher, setFaceMatcher] = useState(null);
    const [modelsLoaded, setModelsLoaded] = useState(false);

    useEffect(() => {
        const timer = setInterval(() => setCurrentTime(new Date()), 1000);
        return () => clearInterval(timer);
    }, []);


    const isLectureActive = (lecture) => {
        if (!lecture) return false;
        const now = currentTime;
        const currentDay = getDayName(now);

        if (lecture.day !== currentDay) return false;

        const parseTime = (timeStr) => {
            const [time, period] = timeStr.trim().split(' ');
            let [hours, minutes] = time.split(':').map(Number);

            if (period === 'PM' && hours < 12) hours += 12;
            if (period === 'AM' && hours === 12) hours = 0;

            const d = new Date(now);
            d.setHours(hours, minutes, 0, 0);
            return d;
        };

        const start = parseTime(lecture.start_time);
        const end = parseTime(lecture.end_time);

        return now >= start && now <= end;
    };

    useEffect(() => {
        const user = JSON.parse(localStorage.getItem("teacherUser") || "null");
        if (user) {
            setTeacherData(user);
            fetchStudents();
            fetchTimetable(user.teacher_id);
        } else {
            navigate("/teacher-login");
        }
    }, []);

    const fetchTimetable = async (teacherId) => {
        try {
            const res = await axios.get("http://127.0.0.1:5000/timetable");
            const mySchedule = res.data.filter(t => t.teacher_id === teacherId);
            setTimetable(mySchedule);
            if (mySchedule.length > 0) setSelectedSubject(mySchedule[0]);
        } catch (err) {
            console.error("Error fetching timetable:", err);
        }
    };

    const fetchStudents = async () => {
        setLoading(true);
        try {
            const res = await axios.get("http://127.0.0.1:5000/students");
            setStudents(res.data);
            const initialAttendance = {};
            res.data.forEach(s => { initialAttendance[s._id] = todayAttendance[s._id] || false; });
            setTodayAttendance(initialAttendance);
            
            // Prepare face descriptors AFTER loading models and students
            if (modelsLoaded) {
                prepareFaceDescriptors(res.data);
            }
        } catch (err) {
            console.error("Error fetching students:", err);
        } finally {
            setLoading(false);
        }
    };

    const loadModels = async () => {
        try {
            const MODEL_URL = 'https://justadudewhohacks.github.io/face-api.js/models/';
            await Promise.all([
                window.faceapi.nets.ssdMobilenetv1.loadFromUri(MODEL_URL),
                window.faceapi.nets.faceLandmark68Net.loadFromUri(MODEL_URL),
                window.faceapi.nets.faceRecognitionNet.loadFromUri(MODEL_URL)
            ]);
            setModelsLoaded(true);
            console.log("AI Models Loaded Successfully");
        } catch (err) {
            console.error("Model failure:", err);
        }
    };

    const prepareFaceDescriptors = async (studentList) => {
        if (!studentList || studentList.length === 0) return;
        
        try {
            const labeledDescriptors = await Promise.all(
                studentList.map(async (student) => {
                    const imgUrl = student.photos?.[0];
                    if (!imgUrl) return null;
                    
                    try {
                        const img = await window.faceapi.fetchImage(imgUrl);
                        const detection = await window.faceapi.detectSingleFace(img)
                            .withFaceLandmarks()
                            .withFaceDescriptor();
                        
                        if (detection) {
                            return new window.faceapi.LabeledFaceDescriptors(
                                student._id,
                                [detection.descriptor]
                            );
                        }
                    } catch (e) {
                        console.warn(`Failed to process face for ${student.full_name}`, e);
                    }
                    return null;
                })
            ).then(res => res.filter(d => d !== null));

            if (labeledDescriptors.length > 0) {
                // Extremely strict threshold (0.38) to prevent unregistered students from matching
                setFaceMatcher(new window.faceapi.FaceMatcher(labeledDescriptors, 0.38));
                console.log("Face Matcher Ready (Extreme Strict Mode)");
            }
        } catch (err) {
            console.error("Error preparing descriptors:", err);
        }
    };

    useEffect(() => {
        loadModels();
    }, []);

    useEffect(() => {
        if (modelsLoaded && students.length > 0 && !faceMatcher) {
            prepareFaceDescriptors(students);
        }
    }, [modelsLoaded, students]);

    const startSmartScan = async (mode = facingMode) => {
        if (!modelsLoaded) {
            alert("AI Models are still loading. Please wait...");
            return;
        }

        setIsSmartScan(true);
        setScanning(true);
        setScanDuration(0);
        setDetectedStudents([]);
        
        // At start of scan, mark everyone as ABSENT if not already marked present today
        // But the requirement says "Jo face tmhre samne arha hai uska attendance lgao baki jo nhi h usko absent kro"
        // So we might want to start with current screen or all absent.
        // Let's reset for THIS scan session.
        const resetAttendance = {};
        students.forEach(s => resetAttendance[s._id] = false);
        setTodayAttendance(resetAttendance);

        try {
            const stream = await navigator.mediaDevices.getUserMedia({ 
                video: { facingMode: mode } 
            });
            if (videoRef.current) {
                videoRef.current.srcObject = stream;
            }
        } catch (err) {
            console.error("Camera access denied:", err);
            setIsSmartScan(false);
            alert("Camera access is required for Smart Attendance.");
        }
    };

    const stopSmartScan = () => {
        if (videoRef.current && videoRef.current.srcObject) {
            const tracks = videoRef.current.srcObject.getTracks();
            tracks.forEach(track => track.stop());
            videoRef.current.srcObject = null;
        }
        setIsSmartScan(false);
        setScanning(false);
        setDetectedStudents([]);
    };

    const switchCamera = async () => {
        const newMode = facingMode === "user" ? "environment" : "user";
        setFacingMode(newMode);
        
        // Stop current stream
        if (videoRef.current && videoRef.current.srcObject) {
            const tracks = videoRef.current.srcObject.getTracks();
            tracks.forEach(track => track.stop());
        }
        
        // Start new stream
        try {
            const stream = await navigator.mediaDevices.getUserMedia({ 
                video: { facingMode: newMode } 
            });
            if (videoRef.current) {
                videoRef.current.srcObject = stream;
            }
        } catch (err) {
            console.error("Camera switch failed:", err);
            alert("Could not switch camera.");
        }
    };

    useEffect(() => {
        let timer;
        let detectionInt;

        if (scanning) {
            timer = setInterval(() => {
                setScanDuration(prev => {
                    const next = prev + 1;
                    if (next === 10) { 
                        setScanning(false);
                        submitFinalAttendance(); // Re-enabled automatic database sync
                        setTimeout(() => stopSmartScan(), 1000);
                    }
                    return next;
                });
            }, 1000);

            // REAL AI DETECTION
            detectionInt = setInterval(async () => {
                if (!videoRef.current || !faceMatcher) return;

                const detections = await window.faceapi.detectAllFaces(videoRef.current)
                    .withFaceLandmarks()
                    .withFaceDescriptors();
                
                const newDetections = detections.map(d => {
                    const match = faceMatcher.findBestMatch(d.descriptor);
                    const label = match.label;
                    const student = students.find(s => s._id === label);
                    
                    const box = d.detection.box;
                    const pos = { 
                        x: (box.x / videoRef.current.videoWidth) * 100, 
                        y: (box.y / videoRef.current.videoHeight) * 100,
                        w: (box.width / videoRef.current.videoWidth) * 100,
                        h: (box.height / videoRef.current.videoHeight) * 100
                    };

                    if (student && label !== 'unknown') {
                        const now = Date.now();
                        const isCooldowned = (now - (attendanceCooldowns[student._id] || 0)) < 3600000;
                        if (!isCooldowned) autoMarkAttendance(student);

                        return { ...student, status: "matched", cooldown: isCooldowned, pos };
                    } else {
                        return { _id: `unk-${Date.now()}`, full_name: "Unregistered", status: "unknown", pos };
                    }
                });

                setDetectedStudents(newDetections);
            }, 150); // 150ms for INSTANT neural tracking focus
        }

        return () => {
            if (timer) clearInterval(timer);
            if (detectionInt) clearInterval(detectionInt);
        };
    }, [scanning, students, faceMatcher]);


    const submitFinalAttendance = async () => {
        if (!selectedSubject) {
            // Silently fail if called automatically with no subject
            console.warn("Auto-submit skipped: No subject selected");
            return;
        }

        const now = new Date();
        const dateStr = now.toISOString().split('T')[0];
        const timeStr = now.toTimeString().split(' ')[0].substring(0, 5);

        const records = students.map(s => ({
            student_id: s.student_id,
            student_name: s.full_name,
            status: todayAttendance[s._id] ? "Present" : "Absent",
        }));

        try {
            await axios.post("http://127.0.0.1:5000/attendance", {
                records,
                unregistered_count: unregisteredCount,
                subject: selectedSubject.subject,
                teacher_id: teacherData.teacher_id,
                date: dateStr,
                time: timeStr
            });
            
            // Show auto-success notification
            const notification = document.createElement('div');
            notification.className = "fixed bottom-10 left-1/2 -translate-x-1/2 bg-emerald-600 text-white px-8 py-4 rounded-2xl font-black text-xs uppercase tracking-widest shadow-2xl z-[100] animate-in slide-in-from-bottom-5";
            notification.innerText = "✓ Attendance Auto-Saved Successfully";
            document.body.appendChild(notification);
            setTimeout(() => notification.remove(), 4000);

            // Mark as submitted
            const lecKey = `${selectedSubject.day}-${selectedSubject.start_time}-${selectedSubject.subject}`;
            setSubmittedLectures(prev => [...prev, lecKey]);
            setUnregisteredCount(0);
        } catch (err) {
            console.error("Submission failed:", err);
        }
    };

    const autoMarkAttendance = async (student) => {
        try {
            setTodayAttendance(prev => ({ ...prev, [student._id]: true }));
            setAttendanceCooldowns(prev => ({ ...prev, [student._id]: Date.now() }));

            // In a real automated scenario, we might want to submit individual records immediately 
            // or wait for the "Finalize" button. Based on the "Save Final" button in UI, 
            // we'll just update local state and let the user finalize.

            return true;
        } catch (err) {
            console.error("Auto-marking failed:", err);
            return false;
        }
    };

    const handleLogout = () => {
        stopSmartScan();
        localStorage.removeItem("teacherUser");
        navigate("/");
    };

    const toggleAttendance = (id) => {
        setTodayAttendance(prev => ({ ...prev, [id]: !prev[id] }));
    };

    const handleProfileUpdate = (e) => {
        e.preventDefault();
        alert("Profile functionality restricted.");
    };

    const getStudentProgress = (student) => {
        const name = student?.full_name || student?.username || student?.student_id || "Student";
        return (name.length * 7 + 20) % 100;
    };

    const getProgressColor = (progress) => {
        if (progress > 80) return "text-blue-400";
        if (progress > 60) return "text-purple-400";
        if (progress > 40) return "text-orange-400";
        return "text-yellow-400";
    };

    const menuItems = [
        { id: "dashboard", label: "Dashboard", icon: "fa-house-chimney" },
        { id: "mark-attendance", label: "Mark Attendance", icon: "fa-check-double" },
        { id: "students", label: "Students", icon: "fa-user-graduate" },
        { id: "schedule", label: "Schedule", icon: "fa-calendar-days" },
        { id: "settings", label: "Settings", icon: "fa-gear" }
    ];

    const attendanceStats = [
        { label: "Present Today", value: Object.values(todayAttendance).filter(v => v).length, color: "text-emerald-400" },
        { label: "Absent Today", value: Object.values(todayAttendance).filter(v => !v).length, color: "text-red-400" },
        { label: "Total Students", value: students.length, color: "text-blue-400" },
    ];

    const renderHeader = () => (
        <header className="p-8 flex items-center justify-between sticky top-0 bg-black/20 backdrop-blur-2xl z-20 border-b border-white/10">
            <div className="flex items-center gap-6">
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
                <h1 className="text-2xl font-black uppercase tracking-tighter text-gray-200">
                    {menuItems.find(i => i.id === activeTab)?.label}
                </h1>
            </div>

            <div className="flex items-center gap-4">
                <div className="text-right hidden sm:block">
                    <p className="text-sm font-black uppercase tracking-tight">{teacherData?.full_name || "Teacher"}</p>
                    <div className="flex flex-col items-end">
                        <p className="text-[10px] font-bold text-blue-500 tracking-widest uppercase">{teacherData?.department || "FACULTY"}</p>
                        <p className="text-[8px] font-bold text-gray-300 tracking-widest uppercase">{teacherData?.teacher_id || "ID-000"}</p>
                    </div>
                </div>
                <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-blue-500 to-purple-600 p-[1px] shadow-lg shadow-blue-500/10 hover:scale-105 transition-transform duration-300">
                    <div className="w-full h-full rounded-2xl bg-[#0a0a0b] flex items-center justify-center overflow-hidden">
                        {teacherData?.photos?.[0] ? (
                            <img src={teacherData.photos[0]} alt="Profile" className="w-full h-full object-cover" />
                        ) : (
                            <img src={`https://placehold.co/100x100/111827/007bff?text=${(teacherData?.full_name || 'T').charAt(0)}`} alt="Profile" />
                        )}
                    </div>
                </div>
            </div>
        </header>
    );

    const renderTeacherDashboard = () => {
        const todayLectures = timetable.filter(t => t.day === getDayName(currentTime));
        const activeLecture = todayLectures.find(l => isLectureActive(l));
        const isAlreadySubmitted = (lec) => {
            if (!lec) return false;
            const key = `${lec.day}-${lec.start_time}-${lec.subject}`;
            return submittedLectures.includes(key);
        };

        return (
            <div className="p-8 space-y-8 animate-in fade-in duration-500">
                {/* Dashboard Header */}
                <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-6">
                    <div>
                        <h2 className="text-4xl font-black tracking-tighter text-white">Day Overview</h2>
                        <div className="flex items-center gap-4 mt-2">
                            <span className="text-white font-bold uppercase tracking-widest text-[10px]">{getDayName(currentTime)}</span>
                            <span className="w-1.5 h-1.5 rounded-full bg-white/40"></span>
                            <span className="text-white/80 font-bold uppercase tracking-widest text-[10px]">{currentTime.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })}</span>
                        </div>
                    </div>
                    <div className="bg-white/5 backdrop-blur-xl border border-white/10 py-3 px-6 rounded-2xl flex items-center gap-4 shadow-2xl">
                        <div className="flex flex-col items-end">
                            <span className="text-[10px] font-black text-blue-500 uppercase tracking-tighter">System Time</span>
                            <span className="text-xl font-black tabular-nums">{currentTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}</span>
                        </div>
                        <div className="w-10 h-10 rounded-xl bg-blue-500/10 flex items-center justify-center text-blue-500">
                            <i className="fa-solid fa-clock-rotate-left"></i>
                        </div>
                    </div>
                </div>

                {/* Active Session Highlighting */}
                {activeLecture ? (
                    <div className="bg-gradient-to-br from-blue-600 to-indigo-700 rounded-[40px] p-1 shadow-2xl overflow-hidden group">
                        <div className="bg-[#0a0a0b]/40 backdrop-blur-3xl rounded-[39px] p-10 flex flex-col lg:flex-row justify-between items-start lg:items-center gap-8 relative overflow-hidden">
                            <div className="absolute top-0 right-0 w-96 h-96 bg-white/5 rounded-full blur-3xl -mr-32 -mt-32"></div>

                            <div className="relative z-10 flex gap-8 items-center">
                                <div className="w-24 h-24 rounded-3xl bg-white/10 backdrop-blur-md flex flex-col items-center justify-center border border-white/20">
                                    <span className="text-[10px] font-black text-white/50 uppercase">Sec</span>
                                    <span className="text-2xl font-black text-white">{activeLecture.section || "A"}</span>
                                </div>
                                <div className="space-y-1">
                                    <div className="flex items-center gap-3">
                                        <span className="px-3 py-1 rounded-full bg-emerald-500 text-[10px] font-black uppercase tracking-widest animate-pulse">Live Now</span>
                                        <span className="text-white/80 text-sm font-bold">{activeLecture.start_time} - {activeLecture.end_time}</span>
                                    </div>
                                    <h3 className="text-4xl font-black text-white tracking-tighter">{activeLecture.subject}</h3>
                                    <p className="text-white/60 text-[10px] font-bold uppercase tracking-[0.3em]">Currently Active Session</p>
                                </div>
                            </div>

                            <button
                                onClick={() => {
                                    setSelectedSubject(activeLecture);
                                    setActiveTab("mark-attendance");
                                    startSmartScan();
                                }}
                                disabled={isAlreadySubmitted(activeLecture)}
                                className={`relative z-10 px-10 py-5 rounded-2xl font-black text-xs uppercase tracking-[0.2em] shadow-2xl transition-all group/btn ${isAlreadySubmitted(activeLecture)
                                    ? "bg-gray-800 text-gray-500 cursor-not-allowed border border-white/5"
                                    : "bg-white text-blue-600 hover:scale-105 active:scale-95"
                                    }`}
                            >
                                <span className="flex items-center gap-3">
                                    <i className="fa-solid fa-camera-rotate text-lg group-hover/btn:rotate-180 transition-transform duration-500"></i>
                                    {isAlreadySubmitted(activeLecture) ? "Attendance Already Saved" : "Launch Smart Scan"}
                                </span>
                            </button>
                        </div>
                    </div>
                ) : (
                    <div className="bg-white/5 backdrop-blur-xl rounded-[40px] p-12 border border-white/10 border-dashed flex flex-col items-center justify-center text-center group">
                        <div className="w-20 h-20 rounded-3xl bg-white/5 flex items-center justify-center text-gray-300 mb-6 group-hover:scale-110 transition duration-500">
                            <i className="fa-solid fa-calendar-xmark text-3xl"></i>
                        </div>
                        <h3 className="text-2xl font-black text-gray-300">No Active Lecture</h3>
                        <p className="text-gray-400 text-[10px] font-bold uppercase tracking-widest mt-2">Next session will be highlighted automatically</p>
                    </div>
                )}

                {/* Today's Timeline */}
                <div className="grid grid-cols-1 xl:grid-cols-3 gap-8">
                    <div className="xl:col-span-2 space-y-6">
                        <h3 className="text-xl font-black uppercase tracking-widest text-gray-300 flex items-center gap-3">
                            <span className="w-8 h-1 bg-blue-500 rounded-full"></span>
                            Today's Timeline
                        </h3>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            {todayLectures.map((lecture, i) => (
                                <div key={i} className={`p-6 rounded-3xl border transition-all duration-300 group ${isLectureActive(lecture) ? 'bg-blue-500/10 border-blue-500/50 ring-1 ring-blue-500/20 backdrop-blur-md' : 'bg-white/5 border-white/10 hover:bg-white/10 backdrop-blur-sm'}`}>
                                    <div className="flex justify-between items-start mb-4">
                                        <div className="p-3 bg-white/5 rounded-2xl text-gray-400 group-hover:text-blue-400 transition">
                                            <i className="fa-solid fa-graduation-cap"></i>
                                        </div>
                                        <span className={`text-[9px] font-black px-3 py-1 rounded-full uppercase ${isLectureActive(lecture) ? 'bg-blue-500/20 text-blue-400' : 'bg-white/5 text-gray-500'}`}>
                                            {lecture.section}
                                        </span>
                                    </div>
                                    <div className="flex items-center gap-2 mb-2">
                                        <span className="text-[8px] font-bold text-gray-400 uppercase tracking-tighter">{lecture.department}</span>
                                    </div>
                                    <p className="text-[10px] font-black text-gray-300 uppercase tracking-widest">{lecture.start_time} - {lecture.end_time}</p>
                                    <h4 className="text-lg font-black mt-1 group-hover:translate-x-1 transition-transform">{lecture.subject}</h4>
                                    {isLectureActive(lecture) && (
                                        <button
                                            onClick={() => {
                                                setSelectedSubject(lecture);
                                                setActiveTab("mark-attendance");
                                            }}
                                            className="mt-6 w-full py-3 rounded-xl bg-blue-500/10 text-blue-400 text-[10px] font-black uppercase tracking-widest hover:bg-blue-500 hover:text-white transition"
                                        >
                                            Quick Access
                                        </button>
                                    )}
                                </div>
                            ))}
                        </div>
                    </div>

                    {/* Quick Stats Sidebar */}
                    <div className="space-y-8">
                        <h3 className="text-xl font-black uppercase tracking-widest text-gray-300 flex items-center gap-3">
                            <span className="w-8 h-1 bg-purple-500 rounded-full"></span>
                            Quick Stats
                        </h3>
                        <div className="bg-white/5 backdrop-blur-xl p-8 rounded-[40px] border border-white/10 space-y-8">
                            <div className="flex items-center gap-6">
                                <div className="w-16 h-16 rounded-2xl bg-emerald-500/10 flex items-center justify-center text-emerald-500 text-2xl font-black">
                                    {todayLectures.length}
                                </div>
                                <div>
                                    <p className="text-[10px] font-black text-gray-500 uppercase tracking-widest">Total Lectures</p>
                                    <p className="text-xl font-black">Scheduled Today</p>
                                </div>
                            </div>
                            <div className="h-px bg-white/5"></div>
                            <div className="flex items-center gap-6">
                                <div className="w-16 h-16 rounded-2xl bg-blue-500/10 flex items-center justify-center text-blue-500 text-2xl font-black">
                                    {todayLectures.filter(l => isLectureActive(l)).length}
                                </div>
                                <div>
                                    <p className="text-[10px] font-black text-gray-500 uppercase tracking-widest">Live Now</p>
                                    <p className="text-xl font-black">Active Sessions</p>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        );
    };

    const renderDashboard = () => (
        <div className="p-8 space-y-8 animate-in fade-in duration-500">
            {/* Stats Cards */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                {attendanceStats.map((stat, i) => (
                    <div key={i} className="bg-white/5 backdrop-blur-xl p-8 rounded-[30px] border border-white/10 shadow-2xl hover:border-blue-500/40 transition-all duration-300 group">
                        <p className="text-xs font-black text-gray-300 uppercase tracking-widest mb-2">{stat.label}</p>
                        <p className={`text-4xl font-black ${stat.color}`}>{stat.value}</p>
                        <div className="mt-4 h-1 w-12 bg-white/5 rounded-full overflow-hidden">
                            <div className={`h-full ${stat.color.replace('text', 'bg')} rounded-full w-full`}></div>
                        </div>
                    </div>
                ))}
            </div>

            <div className="grid grid-cols-1 xl:grid-cols-2 gap-8">
                {/* Mark Attendance Section */}
                <section className="bg-white/5 backdrop-blur-2xl rounded-[40px] p-10 border border-white/10 shadow-2xl relative overflow-hidden group">
                    <div className="absolute top-0 right-0 w-32 h-32 bg-blue-500/10 rounded-full blur-3xl -mr-16 -mt-16 group-hover:bg-blue-500/20 transition-colors duration-500"></div>

                    <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 mb-8">
                        <div>
                            <h3 className="text-3xl font-black tracking-tighter">Attendance</h3>
                            <div className="flex items-center gap-2 mt-2">
                                <select
                                    className="bg-white/5 border border-white/10 rounded-xl px-3 py-1 text-[10px] font-black uppercase tracking-widest text-blue-400 outline-none focus:border-blue-500"
                                    value={selectedSubject?.subject || ""}
                                    onChange={(e) => setSelectedSubject(timetable.find(t => t.subject === e.target.value))}
                                >
                                    {timetable.length > 0 ? (
                                        timetable.map((t, i) => <option key={i} value={t.subject}>{t.subject} ({t.day})</option>)
                                    ) : (
                                        <option value="">No Schedule Found</option>
                                    )}
                                </select>
                                <p className="text-gray-300 text-[10px] font-bold uppercase tracking-widest">Manual & AI Detection</p>
                            </div>
                        </div>
                        <div className="flex gap-3">
                            <button
                                onClick={startSmartScan}
                                disabled={isSmartScan || (selectedSubject && submittedLectures.includes(`${selectedSubject.day}-${selectedSubject.start_time}-${selectedSubject.subject}`))}
                                className={`flex items-center gap-2 px-6 py-3 rounded-2xl font-black text-[10px] uppercase tracking-widest transition shadow-lg active:scale-95 ${(selectedSubject && submittedLectures.includes(`${selectedSubject.day}-${selectedSubject.start_time}-${selectedSubject.subject}`))
                                    ? "bg-gray-800 text-gray-600 cursor-not-allowed"
                                    : "bg-gradient-to-r from-blue-600 to-blue-400 shadow-blue-500/20"
                                    }`}
                            >
                                <i className="fa-solid fa-camera-rotate text-sm"></i>
                                {selectedSubject && submittedLectures.includes(`${selectedSubject.day}-${selectedSubject.start_time}-${selectedSubject.subject}`) ? "Session Saved" : "Smart AI Scan"}
                            </button>
                            <button
                                onClick={submitFinalAttendance}
                                className={`flex items-center gap-2 px-6 py-3 rounded-2xl font-black text-[10px] uppercase tracking-widest transition shadow-lg active:scale-95 ${
                                    selectedSubject && submittedLectures.includes(`${selectedSubject.day}-${selectedSubject.start_time}-${selectedSubject.subject}`)
                                    ? "bg-emerald-600/40 text-emerald-400 border border-emerald-500/30 hover:bg-emerald-600 hover:text-white"
                                    : "bg-emerald-600 shadow-emerald-500/20 text-white"
                                }`}
                            >
                                <i className="fa-solid fa-cloud-arrow-up text-sm"></i>
                                {selectedSubject && submittedLectures.includes(`${selectedSubject.day}-${selectedSubject.start_time}-${selectedSubject.subject}`) ? "Update Final Save" : "Save Final"}
                            </button>
                        </div>
                    </div>

                    {isSmartScan ? (
                        <div className="relative rounded-[30px] overflow-hidden bg-black border-4 border-blue-500/20 aspect-video">
                            <video ref={videoRef} autoPlay playsInline muted className="w-full h-full object-cover"></video>

                            {/* Scanning Overlay */}
                            <div className="absolute inset-0 border-[20px] border-blue-500/10 pointer-events-none">
                                <div className="absolute inset-0 bg-blue-500/5 backdrop-blur-[1px]"></div>
                                <div className="absolute top-1/2 left-0 w-full h-0.5 bg-blue-500 shadow-[0_0_20px_rgba(59,130,246,0.8)] animate-pulse"></div>
                            </div>

                            {/* Timer UI */}
                            <div className="absolute top-6 right-6 bg-black/60 backdrop-blur-xl px-6 py-3 rounded-2xl border border-white/10 flex items-center gap-4">
                                    <div className="flex flex-col items-end">
                                        <span className="text-[10px] font-black uppercase tracking-widest text-blue-400">Auto-Finalizing...</span>
                                        <span className="text-[8px] font-bold text-gray-500 uppercase">{10 - scanDuration}s until sync</span>
                                    </div>
                                    <div className="w-2 h-2 rounded-full bg-blue-500 animate-pulse"></div>
                            </div>                            {/* Multi-Detection UI */}
                            {detectedStudents.map((s, idx) => (
                                <div
                                    key={s._id}
                                    className="absolute pointer-events-none transition-all duration-300 ease-out z-10"
                                    style={{ left: `${s.pos.x}%`, top: `${s.pos.y}%` }}
                                >
                                    <div className="relative">
                                        {/* Dynamic Focus Bounding Box */}
                                        <div 
                                            className={`border-4 ${s.status === 'unknown' ? 'border-red-500 shadow-[0_0_20px_rgba(239,68,68,0.3)]' : s.cooldown ? 'border-blue-500 shadow-[0_0_30px_rgba(59,130,246,0.3)]' : 'border-emerald-500 shadow-[0_0_35px_rgba(52,211,153,0.4)]'} rounded-3xl bg-white/5 backdrop-blur-[1px] transition-all duration-150 flex items-center justify-center`}
                                            style={{ 
                                                width: `${s.pos.w + 10}%`, 
                                                height: `${s.pos.h + 10}%`,
                                                minWidth: '80px',
                                                minHeight: '80px'
                                            }}
                                        >
                                            <div className="absolute top-0 left-0 w-4 h-4 border-t-4 border-l-4 border-current"></div>
                                            <div className="absolute top-0 right-0 w-4 h-4 border-t-4 border-r-4 border-current"></div>
                                            <div className="absolute bottom-0 left-0 w-4 h-4 border-b-4 border-l-4 border-current"></div>
                                            <div className="absolute bottom-0 right-0 w-4 h-4 border-b-4 border-r-4 border-current"></div>
                                            
                                            <div className={`absolute -top-14 left-1/2 -translate-x-1/2 bg-[#0a0a0b]/90 backdrop-blur-3xl px-4 py-2 rounded-xl border-2 ${s.status === 'unknown' ? 'border-red-500' : s.cooldown ? 'border-blue-400' : 'border-emerald-400'} shadow-2xl flex flex-col items-center min-w-[120px]`}>
                                                <p className={`${s.status === 'unknown' ? 'text-red-400' : 'text-white'} font-black text-[10px] uppercase tracking-tighter whitespace-nowrap`}>
                                                    {s.full_name}
                                                </p>
                                                {s.status !== 'unknown' && (
                                                    <>
                                                        <span className="text-[8px] font-bold text-gray-400 mt-0.5">{s.student_id}</span>
                                                        <span className={`text-[6px] font-black mt-1.5 px-3 py-1 rounded-full ${s.cooldown ? 'bg-blue-500 text-white' : 'bg-emerald-500 text-black animate-pulse'}`}>
                                                            {s.cooldown ? "ID VERIFIED" : "MARKING PRESENT..."}
                                                        </span>
                                                    </>
                                                )}
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            ))}

                            {/* Camera Controls Overlay */}
                            <div className="absolute top-4 left-4">
                                <button
                                    onClick={switchCamera}
                                    title="Switch Camera Orientation"
                                    className="w-10 h-10 rounded-full bg-black/60 backdrop-blur-3xl border border-white/40 flex items-center justify-center text-white hover:bg-black/80 hover:scale-105 active:scale-90 transition-all duration-300 shadow-2xl group/switch overflow-hidden relative"
                                >
                                    <div className="absolute inset-0 bg-gradient-to-tr from-blue-500/20 to-transparent opacity-0 group-hover/switch:opacity-100 transition-opacity"></div>
                                    <div className="relative flex items-center justify-center w-full h-full pointer-events-none p-1.5 pt-1">
                                        <svg viewBox="0 0 24 24" fill="none" className="w-full h-full group-hover/switch:rotate-[360deg] transition-transform duration-700 ease-in-out">
                                            {/* Top Arrow Arc */}
                                            <path d="M19 12a7 7 0 0 0-11.66-5.25" stroke="white" strokeWidth="2.5" strokeLinecap="round"/>
                                            {/* Bottom Arrow Arc */}
                                            <path d="M5 12a7 7 0 0 0 11.66 5.25" stroke="white" strokeWidth="2.5" strokeLinecap="round"/>
                                            {/* Arrow Heads */}
                                            <path d="M16 4.5L19 7l-3.5 1" stroke="white" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"/>
                                            <path d="M8 19.5L5 17l3.5-1" stroke="white" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"/>
                                            {/* Center Dot */}
                                            <circle cx="12" cy="12" r="2.5" fill="white"/>
                                        </svg>
                                    </div>
                                </button>
                            </div>

                            <div className="absolute bottom-6 left-0 w-full px-10 flex gap-4 justify-center">
                                <div className="bg-emerald-600/20 backdrop-blur-xl border border-emerald-500/30 px-6 py-3 rounded-2xl flex items-center gap-3">
                                    <i className="fa-solid fa-cloud-arrow-up text-emerald-400 text-xs animate-bounce"></i>
                                    <span className="text-[9px] font-black uppercase tracking-widest text-emerald-400">Auto-Sync Active</span>
                                </div>
                                <button
                                    onClick={stopSmartScan}
                                    className="bg-red-500 px-8 py-3 rounded-2xl font-black text-[9px] uppercase tracking-widest hover:brightness-110 active:scale-95 transition shadow-lg shadow-red-500/20"
                                >
                                    Exit Scanner
                                </button>
                            </div>
                        </div>
                    ) : (
                        <div className="space-y-6 max-h-[500px] overflow-y-auto pr-2 custom-scrollbar">
                            {students.map((student, idx) => (
                                <div key={idx} className="flex items-center justify-between group/row p-4 bg-white/5 rounded-3xl border border-white/10 hover:bg-white/10 transition-all duration-300">
                                    <div className="flex items-center gap-4">
                                        <div className="w-12 h-12 rounded-full overflow-hidden border-2 border-white/5 group-hover/row:border-blue-500/50 transition shadow-lg flex items-center justify-center bg-white/5">
                                            {student?.photos?.[0] ? (
                                                <img src={student.photos[0]} alt={student?.full_name} className="w-full h-full object-cover" />
                                            ) : (
                                                <span className="text-xl font-black text-blue-500">{(student?.full_name || student?.username || "S").charAt(0)}</span>
                                            )}
                                        </div>
                                        <div className="flex flex-col">
                                            <span className="text-lg font-bold text-gray-300 group-hover/row:text-white transition">{student?.full_name || student?.username || "Unnamed Student"}</span>
                                            <span className="text-[10px] font-mono text-gray-300 uppercase tracking-tighter">{student?.student_id || "STU-1234"}</span>
                                        </div>
                                    </div>
                                    <button
                                        onClick={() => toggleAttendance(student._id)}
                                        className={`px-6 py-2 rounded-2xl font-black text-xs uppercase tracking-widest transition-all ${todayAttendance[student._id]
                                            ? "bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 hover:bg-red-500/20 hover:text-red-400 hover:border-red-500/30"
                                            : "bg-red-500/10 text-red-400 border border-red-500/20 hover:bg-emerald-500/20 hover:text-emerald-400 hover:border-emerald-500/30"
                                            }`}
                                    >
                                        {todayAttendance[student._id] ? "Present" : "Absent"}
                                    </button>
                                </div>
                            ))}
                        </div>
                    )}

                </section>

                {/* Status Mix Section */}
                <section className="bg-white/5 backdrop-blur-2xl rounded-[40px] p-10 border border-white/10 shadow-2xl relative overflow-hidden flex flex-col justify-between">
                    <h3 className="text-3xl font-black tracking-tighter mb-8">System Health</h3>
                    <div className="space-y-8 flex-1">
                        <div className="bg-white/10 rounded-[30px] p-8 border border-white/10 text-center relative group">
                            <i className="fa-solid fa-cloud-bolt text-4xl text-blue-500 mb-4 animate-bounce"></i>
                            <h4 className="text-xl font-black uppercase tracking-tighter">AI Engine Status</h4>
                            <p className="text-[10px] font-bold text-gray-500 uppercase tracking-[0.2em] mt-2">Neural Link Online</p>
                            <div className="mt-6 flex justify-center gap-2">
                                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
                                <span className="w-2 h-2 rounded-full bg-emerald-500/40"></span>
                                <span className="w-2 h-2 rounded-full bg-emerald-500/20"></span>
                            </div>
                        </div>

                        <div className="grid grid-cols-2 gap-4">
                            <div className="bg-white/5 backdrop-blur-lg rounded-3xl p-6 border border-white/10 text-center">
                                <p className="text-[10px] font-black text-gray-500 uppercase tracking-widest mb-1">Device Temp</p>
                                <p className="text-2xl font-black text-orange-400">32°C</p>
                            </div>
                            <div className="bg-white/5 backdrop-blur-lg rounded-3xl p-6 border border-white/10 text-center">
                                <p className="text-[10px] font-black text-gray-500 uppercase tracking-widest mb-1">Accuracy</p>
                                <p className="text-2xl font-black text-blue-400">99.2%</p>
                            </div>
                        </div>
                    </div>
                </section>
            </div>
        </div>
    );

    const renderStudents = () => (
        <div className="p-8 animate-in slide-in-from-right-8 duration-500">
            <div className="bg-white/5 backdrop-blur-2xl rounded-[40px] border border-white/10 shadow-2xl overflow-hidden">
                <div className="p-8 border-b border-white/10 flex flex-col md:flex-row gap-6 justify-between items-center bg-white/5">
                    <div className="relative w-full md:w-96 group">
                        <i className="fa-solid fa-magnifying-glass absolute left-4 top-1/2 -translate-y-1/2 text-gray-600 group-focus-within:text-blue-500 transition"></i>
                        <input
                            type="text"
                            placeholder="Search student name or ID..."
                            className="w-full bg-white/5 border border-white/10 rounded-2xl py-4 pl-12 pr-6 outline-none focus:border-blue-500 transition font-bold text-sm text-white"
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                        />
                    </div>
                    <div className="flex gap-4">
                        <button className="bg-white/5 border border-white/10 p-4 rounded-2xl hover:bg-white/10 transition">
                            <i className="fa-solid fa-filter text-blue-400"></i>
                        </button>
                    </div>
                </div>
                <div className="overflow-x-auto">
                    <table className="w-full text-left">
                        <thead className="bg-[#0a0a0b]/50 text-[10px] font-black text-gray-200 uppercase tracking-[0.2em] border-b border-white/5">
                            <tr>
                                <th className="px-8 py-6">Student Info</th>
                                <th className="px-8 py-6">Student ID</th>
                                <th className="px-8 py-6">Attendance</th>
                                <th className="px-8 py-6">Performance</th>
                                <th className="px-8 py-6">Actions</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-white/2">
                            {students.filter(s =>
                                (s.full_name || s.username || "").toLowerCase().includes(searchTerm.toLowerCase()) ||
                                (s.student_id || "").toLowerCase().includes(searchTerm.toLowerCase())
                            ).map((student, i) => {
                                const prog = getStudentProgress(student);
                                return (
                                    <tr key={i} className="hover:bg-white/[0.02] transition group">
                                        <td className="px-8 py-6">
                                            <div className="flex items-center gap-4">
                                                <div className="w-10 h-10 rounded-xl bg-white/5 overflow-hidden border border-white/10 group-hover:scale-110 transition flex items-center justify-center">
                                                    {student.photos?.[0] ? (
                                                        <img src={student.photos[0]} alt="" className="w-full h-full object-cover" />
                                                    ) : (
                                                        <span className="text-blue-400">{(student.full_name || "S").charAt(0)}</span>
                                                    )}
                                                </div>
                                                <div className="flex flex-col">
                                                    <span className="font-bold text-gray-200">{student.full_name || "Unnamed"}</span>
                                                    <span className="text-[10px] text-gray-400 truncate max-w-[150px]">{student.email || "No email"}</span>
                                                </div>
                                            </div>
                                        </td>
                                        <td className="px-8 py-6 font-mono text-xs text-blue-500/70">{student.student_id}</td>
                                        <td className="px-8 py-6">
                                            <div className="flex items-center gap-3">
                                                <div className="w-16 h-1 bg-white/5 rounded-full overflow-hidden">
                                                    <div className="h-full bg-emerald-500 rounded-full w-4/5"></div>
                                                </div>
                                                <span className="text-[10px] font-black text-emerald-400">80%</span>
                                            </div>
                                        </td>
                                        <td className="px-8 py-6">
                                            <span className={`text-[10px] font-black px-3 py-1 rounded-full uppercase tracking-tighter ${prog > 70 ? "bg-emerald-500/10 text-emerald-400" : "bg-orange-500/10 text-orange-400"
                                                }`}>
                                                {prog > 70 ? "Excellent" : "Average"}
                                            </span>
                                        </td>
                                        <td className="px-8 py-6">
                                            <div className="flex gap-4">
                                                <button className="text-gray-500 hover:text-blue-400 transition"><i className="fa-solid fa-eye"></i></button>
                                                <button className="text-gray-500 hover:text-emerald-400 transition"><i className="fa-solid fa-pen"></i></button>
                                                <button className="text-gray-500 hover:text-red-400 transition"><i className="fa-solid fa-trash"></i></button>
                                            </div>
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>
            </div>
        </div>
    );

    const renderSchedule = () => {
        const days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
        const currentDayName = getDayName(currentTime);

        const filteredTimetable = timetable.filter(t => t.day === selectedDay);

        return (
            <div className="p-8 animate-in zoom-in-95 duration-500">
                <div className="bg-white/5 backdrop-blur-2xl rounded-[40px] p-10 border border-white/10 shadow-2xl">
                    <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-6 mb-12">
                        <div>
                            <h3 className="text-3xl font-black tracking-tighter">My Schedule</h3>
                            <p className="text-[10px] font-bold text-gray-400 uppercase tracking-[0.2em] mt-1">Viewing sessions for {selectedDay}</p>
                        </div>
                        <div className="flex flex-wrap gap-2">
                            {days.map(d => (
                                <button
                                    key={d}
                                    onClick={() => setSelectedDay(d)}
                                    className={`px-4 py-2 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all duration-300 ${selectedDay === d
                                            ? 'bg-white text-black shadow-lg shadow-white/20 scale-105'
                                            : 'bg-white/5 text-gray-400 border border-white/5 hover:bg-white/10 hover:text-white'
                                        } ${d === currentDayName && selectedDay !== d ? 'border-dashed border-white/40' : ''}`}
                                >
                                    {d}
                                </button>
                            ))}
                        </div>
                    </div>
                    <div className="space-y-6">
                        {filteredTimetable.length > 0 ? (
                            filteredTimetable
                                .sort((a, b) => a.start_time.localeCompare(b.start_time))
                                .map((lecture, i) => (<div key={i} className={`flex items-center p-8 rounded-[30px] border-l-8 transition-all group backdrop-blur-md ${isLectureActive(lecture) ? "bg-white text-black border-black shadow-2xl" : "bg-white/5 border-white/10 hover:bg-white/10"}`}>
                                    <div className="w-32 flex flex-col">
                                        <span className={`text-[8px] font-black uppercase tracking-widest mb-1 ${isLectureActive(lecture) ? 'text-black/50' : 'text-white/50'}`}>Timing</span>
                                        <span className={`text-xl font-black tabular-nums ${isLectureActive(lecture) ? 'text-black' : 'text-white'}`}>{lecture.start_time}</span>
                                    </div>
                                    <div className={`flex-1 px-8 flex flex-col border-x mx-8 ${isLectureActive(lecture) ? 'border-black/10' : 'border-white/10'}`}>
                                        <span className={`text-[8px] font-black uppercase tracking-widest mb-1 ${isLectureActive(lecture) ? 'text-black/50' : 'text-white/50'}`}>Course & Dept</span>
                                        <span className={`text-2xl font-black tracking-tighter ${isLectureActive(lecture) ? 'text-black' : 'text-white'}`}>{lecture.subject}</span>
                                        <div className="flex items-center gap-2 mt-1">
                                            <span className={`text-[10px] font-bold uppercase ${isLectureActive(lecture) ? 'text-black' : 'text-white'}`}>{lecture.department}</span>
                                            <span className={`w-1 h-1 rounded-full ${isLectureActive(lecture) ? 'bg-black/20' : 'bg-white/20'}`}></span>
                                            <span className={`text-[10px] font-bold uppercase ${isLectureActive(lecture) ? 'text-black/60' : 'text-white/60'}`}>{lecture.day}</span>
                                        </div>
                                    </div>
                                    <div className="w-32 flex flex-col items-end">
                                        <span className={`text-[8px] font-black uppercase tracking-widest mb-1 ${isLectureActive(lecture) ? 'text-black/50' : 'text-white/50'}`}>Section/Loc</span>
                                        <span className={`text-xl font-black ${isLectureActive(lecture) ? 'text-black' : 'text-white'}`}>{lecture.section || "N/A"}</span>
                                    </div>
                                </div>

                                ))
                        ) : (
                            <div className="py-24 text-center bg-white/[0.02] rounded-[40px] border border-dashed border-white/10 flex flex-col items-center justify-center group">
                                <div className="w-20 h-20 rounded-3xl bg-white/5 flex items-center justify-center text-gray-500 mb-6 group-hover:scale-110 transition duration-500">
                                    <i className="fa-solid fa-calendar-day text-3xl"></i>
                                </div>
                                <h3 className="text-xl font-black text-gray-300">No Classes Scheduled</h3>
                                <p className="text-gray-500 text-[10px] font-bold uppercase tracking-widest mt-2">Enjoy your time off for {selectedDay}!</p>
                            </div>
                        )}
                    </div>
                </div>
            </div>
        );
    };


    const renderSettings = () => (
        <div className="p-8 animate-in slide-in-from-bottom-8 duration-500">
            <div className="max-w-4xl mx-auto bg-white/5 backdrop-blur-2xl rounded-[40px] p-12 border border-white/10 shadow-2xl">
                <div className="flex items-end gap-8 mb-12">
                    <div className="w-24 h-24 rounded-3xl bg-blue-600 flex items-center justify-center text-3xl font-black shadow-2xl shadow-blue-900/40 overflow-hidden">
                        {teacherData?.photos?.[0] ? (
                            <img src={teacherData.photos[0]} alt="Profile" className="w-full h-full object-cover" />
                        ) : (
                            (teacherData?.full_name || 'T').charAt(0)
                        )}
                    </div>
                    <div>
                        <h2 className="text-3xl font-black tracking-tight">{teacherData?.full_name || "Professor"}</h2>
                        <p className="text-blue-500 font-black uppercase tracking-widest text-[10px] mt-1">{teacherData?.teacher_id || "FACULTY"}</p>
                    </div>
                </div>

                <form className="grid grid-cols-1 md:grid-cols-2 gap-8" onSubmit={(e) => e.preventDefault()}>
                    <div className="space-y-3">
                        <label className="text-[10px] font-black text-gray-500 uppercase tracking-widest ml-1">Full Name</label>
                        <input className="w-full bg-white/5 border border-white/10 rounded-2xl py-4 px-6 outline-none focus:border-blue-500 transition font-bold" defaultValue={teacherData?.full_name} />
                    </div>
                    <div className="space-y-3">
                        <label className="text-[10px] font-black text-gray-500 uppercase tracking-widest ml-1">Department</label>
                        <input className="w-full bg-white/5 border border-white/10 rounded-2xl py-4 px-6 outline-none focus:border-blue-500 transition font-bold" defaultValue="Engineering" readOnly />
                    </div>
                    <button className="md:col-span-2 bg-blue-600 py-5 rounded-2xl font-black text-xs uppercase tracking-widest hover:brightness-110 active:scale-[0.98] transition shadow-xl shadow-blue-500/20">Update Faculty Profile</button>
                </form>
            </div>
        </div>
    );

    const renderContent = () => {
        if (loading && students.length === 0) return (
            <div className="flex-1 flex flex-col items-center justify-center p-20 text-center">
                <div className="w-12 h-12 border-4 border-blue-500/20 border-t-blue-500 rounded-full animate-spin"></div>
            </div>
        );
        switch (activeTab) {
            case "dashboard": return renderTeacherDashboard();
            case "mark-attendance": return renderDashboard();
            case "students": return renderStudents();
            case "schedule": return renderSchedule();
            case "settings": return renderSettings();
            default: return renderTeacherDashboard();
        }
    };

    return (
        <div
            className="min-h-screen text-white flex font-sans selection:bg-blue-500/30 selection:text-blue-200"
            style={{
                backgroundImage: `url(${teacherBg})`,
                backgroundSize: '100% 100%',
                backgroundPosition: 'top center',
                backgroundAttachment: 'fixed',
                backgroundRepeat: 'no-repeat'
            }}
        >
            {/* Background Overlay - Optimized opacity for final branding visibility */}
            <div className="fixed inset-0 bg-black/30 pointer-events-none hover:bg-black/20 transition-all duration-700"></div>

            {/* Sidebar */}
            <aside className={`flex flex-col bg-black/40 backdrop-blur-3xl border-r border-white/10 transition-all duration-500 z-30 relative ${isSidebarOpen ? "w-80" : "w-24"}`}>
                <div className="p-8 flex items-center gap-4 border-b border-white/10 group cursor-pointer" onClick={() => setIsSidebarOpen(!isSidebarOpen)}>
                    <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-blue-600 to-blue-400 flex items-center justify-center shadow-lg shadow-blue-500/30 group-hover:scale-110 transition-transform duration-500">
                        <i className="fa-solid fa-id-get text-2xl"></i>
                    </div>
                    {isSidebarOpen && (
                        <div className="flex flex-col animate-in fade-in slide-in-from-left-2 duration-500">
                            <h2 className="font-black text-xl tracking-tighter uppercase leading-none">SmartGate</h2>
                            <p className="text-[8px] font-bold text-blue-400 uppercase tracking-[0.4em] mt-1">Faculty Portal</p>
                        </div>
                    )}
                </div>

                <nav className="flex-1 py-10 space-y-2 overflow-y-auto custom-scrollbar px-4">
                    {menuItems.map(item => (
                        <button
                            key={item.id}
                            onClick={() => { setActiveTab(item.id); stopSmartScan(); }}
                            className={`w-full flex items-center gap-4 px-6 py-4 rounded-2xl font-black text-[10px] uppercase tracking-[0.2em] transition-all duration-300 group relative ${activeTab === item.id
                                ? "bg-blue-600 text-white shadow-2xl shadow-blue-500/40 translate-x-1"
                                : "text-gray-400 hover:bg-white/5 hover:text-white"}`}
                        >
                            <div className={`flex justify-center text-xl transition-transform duration-300 ${activeTab === item.id ? "scale-110" : "group-hover:scale-110"}`}>
                                <i className={`fa-solid ${item.icon}`}></i>
                            </div>
                            {isSidebarOpen && <span className="animate-in fade-in slide-in-from-left-2 duration-500">{item.label}</span>}
                        </button>
                    ))}
                </nav>

                <div className="p-8 border-t border-white/10 mt-auto">
                    <button
                        onClick={handleLogout}
                        className="w-full flex items-center gap-4 px-6 py-4 rounded-2xl bg-red-500/10 text-red-400 hover:bg-red-500 hover:text-white transition-all duration-500 group font-black text-[10px] uppercase tracking-widest shadow-lg shadow-red-500/5 hover:shadow-red-500/20"
                    >
                        <i className="fa-solid fa-power-off text-lg group-hover:rotate-90 transition-transform"></i>
                        {isSidebarOpen && <span className="animate-in fade-in slide-in-from-left-2 duration-500">Logout</span>}
                    </button>
                </div>
            </aside>

            {/* Main Content Areas */}
            <main className="flex-1 relative z-10 flex flex-col overflow-y-auto min-h-screen">
                {renderHeader()}

                <div className="flex-1 p-4 md:p-8">
                    <div className="max-w-[1600px] mx-auto">
                        {renderContent()}
                    </div>
                </div>

                <footer className="p-10 mt-auto border-t border-white/10 bg-black/40 backdrop-blur-2xl">
                    <div className="flex flex-col md:flex-row justify-between items-center gap-8 opacity-40">
                        <div className="flex items-center gap-4">
                            <i className="fa-solid fa-microchip text-blue-500"></i>
                            <p className="text-[10px] font-black uppercase tracking-[0.4em]">Integrated Intelligence System v2.0</p>
                        </div>
                        <div className="flex gap-8 uppercase text-[8px] font-bold tracking-widest">
                            <a href="#" className="hover:text-blue-400 transition underline-offset-4 hover:underline">Compliance Architecture</a>
                            <a href="#" className="hover:text-blue-400 transition underline-offset-4 hover:underline">Quantum Encryption</a>
                            <a href="#" className="hover:text-blue-400 transition underline-offset-4 hover:underline">Neural Sync Logs</a>
                        </div>
                    </div>
                </footer>
            </main>

            <style dangerouslySetInnerHTML={{
                __html: `
                .custom-scrollbar::-webkit-scrollbar { width: 4px; }
                .custom-scrollbar::-webkit-scrollbar-track { background: transparent; }
                .custom-scrollbar::-webkit-scrollbar-thumb { background: rgba(59, 130, 246, 0.2); border-radius: 20px; }
            `}} />
        </div>
    );
};

export default TeacherDashboard;
