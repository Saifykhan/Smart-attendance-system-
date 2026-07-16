import { useState, useEffect } from "react";
import axios from "axios";
import { useNavigate } from "react-router-dom";
// Background asset removed as per UI refinement request

const StudentDashboard = () => {
    const navigate = useNavigate();
    const [studentData, setStudentData] = useState(null);
    const [stats, setStats] = useState({ weekly: 0, monthly: 0, annual: 0, total_present: 0, total_sessions: 0 });
    const [timetable, setTimetable] = useState([]);
    const [attendanceRecords, setAttendanceRecords] = useState([]);
    const [loading, setLoading] = useState(true);
    const [showReport, setShowReport] = useState(false);

    const currentTime = new Date();

    const getDayName = (date) => {
        return date.toLocaleDateString("en-US", { weekday: "long" });
    };

    useEffect(() => {
        const user = JSON.parse(localStorage.getItem("studentUser") || "null");
        if (user) {
            setStudentData(user);
            fetchData(user.student_id);
        } else {
            navigate("/student-login");
        }
    }, []);

    const downloadReport = () => {
        if (!attendanceRecords || !stats) {
            alert("Attendance data is still loading. Please try again in a moment.");
            return;
        }

        const { jsPDF } = window.jspdf;
        const doc = new jsPDF();
        
        // Header Branding
        doc.setFillColor(10, 17, 40); // Dark Blue Theme
        doc.rect(0, 0, 210, 40, 'F');
        
        doc.setTextColor(255, 255, 255);
        doc.setFontSize(24);
        doc.setFont("helvetica", "bold");
        doc.text("ATTENDANCE REPORT", 105, 25, { align: "center" });

        // Student Info Section
        doc.setTextColor(0, 0, 0);
        doc.setFontSize(10);
        doc.text(`Student Name: ${studentData?.full_name}`, 15, 50);
        doc.text(`Student ID: ${studentData?.student_id}`, 15, 56);
        doc.text(`Department: ${studentData?.department}`, 15, 62);
        doc.text(`Section: ${studentData?.section}`, 15, 68);
        doc.text(`Date of Report: ${new Date().toLocaleDateString()}`, 140, 50);

        // Performance Statistics Grid
        doc.setDrawColor(200, 200, 200);
        doc.line(15, 75, 195, 75);

        doc.setFontSize(12);
        doc.setFont("helvetica", "bold");
        doc.text("Performance Summary", 15, 85);
        
        const totalPresent = attendanceRecords.filter(r => r.status === 'Present').length;
        const totalAbsent = attendanceRecords.filter(r => r.status === 'Absent').length;

        const summaryData = [
            ["Weekly Pulse", `${Math.round(stats.weekly)}%`],
            ["Monthly Average", `${Math.round(stats.monthly)}%`],
            ["Annual Retention", `${Math.round(stats.annual)}%`],
            ["Total Sessions", attendanceRecords.length],
            ["Total Present", totalPresent],
            ["Total Absent", totalAbsent]
        ];

        doc.autoTable({
            startY: 90,
            head: [['Metric', 'Value']],
            body: summaryData,
            theme: 'striped',
            headStyles: { fillStyle: [59, 130, 246] },
            styles: { fontSize: 10 }
        });

        // Detailed History Table
        const currentY = doc.lastAutoTable.finalY + 15;
        doc.setFontSize(12);
        doc.setFont("helvetica", "bold");
        doc.text("Detailed Attendance History", 15, currentY);

        const tableData = [...attendanceRecords]
            .sort((a, b) => new Date(b.date) - new Date(a.date))
            .map(r => [r.date, r.subject, r.start_time, r.status]);

        doc.autoTable({
            startY: currentY + 5,
            head: [['Date', 'Subject', 'Time', 'Status']],
            body: tableData,
            theme: 'grid',
            headStyles: { fillColor: [30, 41, 59] },
            didDrawCell: (data) => {
                if (data.section === 'body' && data.column.index === 3) {
                    const status = data.cell.raw;
                    if (status === 'Present') {
                        doc.setTextColor(16, 185, 129); // emerald-500
                    } else if (status === 'Absent') {
                        doc.setTextColor(239, 68, 68); // red-500
                    }
                }
            },
            styles: { fontSize: 9 }
        });

        doc.save(`Attendance_Report_${studentData?.student_id}.pdf`);
    };

    const fetchData = async (studentId) => {
        setLoading(true);
        try {
            const [statsRes, timetableRes, historyRes] = await Promise.all([
                axios.get(`http://localhost:5000/attendance/stats/${studentId}`),
                axios.get(`http://localhost:5000/timetable`),
                axios.get(`http://localhost:5000/attendance/history/${studentId}`)
            ]);
            setStats(statsRes.data);
            setTimetable(timetableRes.data);
            setAttendanceRecords(historyRes.data);
        } catch (err) {
            console.error("Error fetching student data:", err);
        } finally {
            setLoading(false);
        }
    };

    const studentTimetable = timetable.filter(t => t.section === studentData?.section);
    const todayLectures = studentTimetable.filter(t => t.day === getDayName(currentTime));
    
    const getStatusForLecture = (lec) => {
        const dateStr = currentTime.toISOString().split('T')[0];
        const record = attendanceRecords.find(r => r.date === dateStr && r.subject === lec.subject && r.start_time === lec.start_time);
        if (record) return record.status;
        
        // If no record but time has passed, it might be 'Absent' or just not marked yet.
        // For visual heatmap, let's check if it's upcoming or passed.
        const [hour, minute] = lec.start_time.split(':').map(Number);
        const lTime = new Date();
        lTime.setHours(hour, minute, 0);
        
        if (currentTime > lTime) return "Pending";
        return "Upcoming";
    };

    const renderReportModal = () => {
        if (!showReport) return null;

        const totalPresent = attendanceRecords.filter(r => r.status === 'Present').length;
        const totalAbsent = attendanceRecords.filter(r => r.status === 'Absent').length;

        return (
            <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 lg:p-12 animate-in fade-in zoom-in duration-300">
                <div className="absolute inset-0 bg-black/80 backdrop-blur-2xl" onClick={() => setShowReport(false)}></div>
                
                <div className="relative bg-white w-full max-w-5xl h-full max-h-[90vh] rounded-[40px] shadow-2xl flex flex-col overflow-hidden text-black">
                    {/* Modal Header */}
                    <div className="p-8 border-b border-gray-100 flex justify-between items-center bg-gray-50/50 backdrop-blur-md sticky top-0 z-20">
                        <div className="flex items-center gap-4">
                            <div className="w-10 h-10 rounded-xl bg-blue-600 flex items-center justify-center text-white shadow-lg shadow-blue-500/20">
                                <i className="fa-solid fa-file-invoice text-lg"></i>
                            </div>
                            <div>
                                <h3 className="text-xl font-black tracking-tight text-gray-800">Report Preview</h3>
                                <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">Document Registry #ORD-{studentData?.student_id}</p>
                            </div>
                        </div>
                        <div className="flex gap-3">
                            <button 
                                onClick={downloadReport}
                                className="px-6 py-3 bg-emerald-500 text-white rounded-2xl font-black text-[10px] uppercase tracking-widest shadow-lg shadow-emerald-500/20 hover:scale-105 active:scale-95 transition"
                            >
                                <i className="fa-solid fa-file-pdf mr-2"></i>
                                Save PDF
                            </button>
                            <button 
                                onClick={() => setShowReport(false)}
                                className="w-12 h-12 flex items-center justify-center rounded-2xl bg-gray-100 text-gray-400 hover:bg-gray-200 hover:text-gray-600 transition"
                            >
                                <i className="fa-solid fa-xmark text-xl"></i>
                            </button>
                        </div>
                    </div>

                    {/* Report Content (Scrollable) */}
                    <div className="flex-1 overflow-y-auto p-12 lg:p-16 space-y-12 custom-scrollbar-paper">
                        {/* Branded Paper Header */}
                        <div className="flex flex-col md:flex-row justify-between items-start gap-8">
                            <div className="space-y-4">
                                <div className="flex items-center gap-4 mb-2">
                                    <h1 className="text-4xl font-black tracking-tighter text-blue-600 overflow-visible">SAIF</h1>
                                    <div className="h-6 w-px bg-gray-200"></div>
                                    <p className="text-[10px] font-black uppercase tracking-[0.3em] text-gray-400">INSTITUTIONAL RECORD</p>
                                </div>
                                <div className="space-y-1">
                                    <h2 className="text-2xl font-black text-gray-900">{studentData?.full_name}</h2>
                                    <div className="flex items-center gap-3">
                                        <span className="text-xs font-bold text-gray-500 uppercase tracking-widest bg-gray-100 px-3 py-1 rounded-full">{studentData?.student_id}</span>
                                        <span className="text-xs font-bold text-gray-500 uppercase tracking-widest bg-gray-100 px-3 py-1 rounded-full">Section {studentData?.section}</span>
                                    </div>
                                    <p className="text-sm font-bold text-gray-400 italic pt-1">{studentData?.department} Department</p>
                                </div>
                            </div>
                            <div className="md:text-right space-y-2">
                                <p className="text-[8px] font-black uppercase tracking-widest text-gray-400">Date of Generation</p>
                                <p className="text-sm font-black text-gray-800">{new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'long', year: 'numeric' })}</p>
                            </div>
                        </div>

                        {/* Performance Metrics Block */}
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 pt-4">
                            <div className="p-8 rounded-[30px] bg-blue-50 border border-blue-100">
                                <p className="text-[10px] font-black uppercase text-blue-400 tracking-widest mb-1">Weekly Pulse</p>
                                <p className="text-3xl font-black text-blue-600">{Math.round(stats.weekly)}%</p>
                            </div>
                            <div className="p-8 rounded-[30px] bg-emerald-50 border border-emerald-100">
                                <p className="text-[10px] font-black uppercase text-emerald-400 tracking-widest mb-1">Total Present</p>
                                <p className="text-3xl font-black text-emerald-600">{totalPresent}</p>
                            </div>
                            <div className="p-8 rounded-[30px] bg-red-50 border border-red-100">
                                <p className="text-[10px] font-black uppercase text-red-400 tracking-widest mb-1">Total Absent</p>
                                <p className="text-3xl font-black text-red-600">{totalAbsent}</p>
                            </div>
                        </div>

                        {/* History Table */}
                        <div className="space-y-6 pt-4 pb-12">
                            <h4 className="text-lg font-black text-gray-800 flex items-center gap-3">
                                <span className="w-6 h-1 bg-gray-200 rounded-full"></span>
                                Attendance Transcript
                            </h4>
                            <div className="border border-gray-100 rounded-[30px] overflow-hidden">
                                <table className="w-full text-left">
                                    <thead>
                                        <tr className="bg-gray-50/50 border-b border-gray-100 text-[10px] font-black uppercase tracking-widest text-gray-400">
                                            <th className="px-8 py-6">Date</th>
                                            <th className="px-8 py-6">Subject</th>
                                            <th className="px-8 py-6">Session Time</th>
                                            <th className="px-8 py-6">Status</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-gray-50">
                                        {[...attendanceRecords].sort((a,b) => new Date(b.date) - new Date(a.date)).map((r, i) => (
                                            <tr key={i} className="hover:bg-gray-50/30 transition">
                                                <td className="px-8 py-5 font-bold text-gray-600 text-sm">{r.date}</td>
                                                <td className="px-8 py-5 font-black text-gray-800 text-sm">{r.subject}</td>
                                                <td className="px-8 py-5 font-bold text-gray-400 text-xs">{r.start_time}</td>
                                                <td className="px-8 py-5">
                                                    <span className={`px-4 py-1.5 rounded-full text-[9px] font-black uppercase tracking-widest ${
                                                        r.status === 'Present' ? 'bg-emerald-100 text-emerald-600' : 'bg-red-100 text-red-600'
                                                    }`}>
                                                        {r.status}
                                                    </span>
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        );
    };

    return (
        <div 
            className="min-h-screen text-white flex flex-col font-sans selection:bg-blue-500/30 selection:text-blue-200 relative overflow-x-hidden bg-[#0A1128]"
            style={{
                backgroundImage: `url('https://images.unsplash.com/photo-1550751827-4bd374c3f58b?q=80&w=2000&auto=format&fit=crop')`, // High-end Blue Cyber Visual
                backgroundSize: 'cover',
                backgroundPosition: 'center',
                backgroundAttachment: 'fixed',
                backgroundRepeat: 'no-repeat'
            }}
        >
            {/* Deep Blue Themed Overlay Layers */}
            {renderReportModal()}
            <div className="fixed inset-0 bg-blue-950/70 pointer-events-none z-0"></div>
            <div className="fixed inset-0 bg-gradient-to-tr from-blue-700/20 via-transparent to-cyan-500/10 pointer-events-none z-0"></div>
            
            {/* Vibrant Blue Focal Glows */}
            <div className="fixed top-[-10%] left-[-10%] w-[60%] h-[60%] bg-blue-600/20 blur-[150px] rounded-full animate-pulse pointer-events-none z-0"></div>
            <div className="fixed bottom-[-10%] right-[-10%] w-[50%] h-[50%] bg-cyan-500/20 blur-[130px] rounded-full animate-pulse pointer-events-none z-0" style={{ animationDelay: '3s' }}></div>
            
            {/* Replicating 'Attendance' Branding with Blue Palette */}
            <div className="fixed inset-0 pointer-events-none z-0 overflow-hidden opacity-30">
                <div className="absolute inset-0 flex items-center justify-center">
                    {/* Left: Calendar Icon (Blue Tint) */}
                    <div className="absolute left-[20%] top-1/2 -translate-y-1/2 w-32 h-32 rounded-3xl bg-blue-500/5 border border-blue-400/20 backdrop-blur-3xl p-6 flex items-center justify-center animate-pulse">
                        <svg className="w-full h-full text-blue-100/80" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 16l2 2 4-4" />
                        </svg>
                    </div>

                    {/* Center: ATTENDANCE Text & Blue Frame */}
                    <div className="relative group scale-110">
                        <div className="absolute inset-0 border-2 border-dashed border-blue-400/20 rounded-full animate-[spin_20s_linear_infinite] w-[400px] h-[400px] -translate-x-1/2 -translate-y-1/2 left-1/2 top-1/2"></div>
                        <h2 className="text-5xl font-black tracking-[0.2em] text-blue-50/90 drop-shadow-[0_0_20px_rgba(59,130,246,0.5)]">ATTENDANCE</h2>
                    </div>

                    {/* Right: Avatar Icon (Blue Tint) */}
                    <div className="absolute right-[20%] top-1/2 -translate-y-1/2 w-32 h-32 rounded-full bg-blue-500/5 border border-blue-400/20 backdrop-blur-3xl p-6 flex items-center justify-center animate-pulse" style={{ animationDelay: '1s' }}>
                        <svg className="w-full h-full text-blue-100/80" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                            <div className="absolute inset-0 border border-blue-400/10 rounded-full scale-125"></div>
                        </svg>
                    </div>
                </div>
            </div>

            {/* Header */}
            <header className="p-6 border-b border-white/10 bg-black/40 backdrop-blur-3xl flex justify-between items-center sticky top-0 z-50">
                <div className="flex items-center gap-4">
                    <div className="w-14 h-14 rounded-2xl overflow-hidden shadow-2xl shadow-blue-500/30 border border-white/20">
                        <img src="/assets/generated-image.png" alt="Logo" className="w-full h-full object-cover" />
                    </div>
                    <div className="relative">
                        <h1 className="text-3xl font-black tracking-[0.25em] uppercase italic bg-gradient-to-r from-white via-cyan-300 to-blue-500 bg-clip-text text-transparent drop-shadow-2xl">
                            View Attendance
                        </h1>
                        <div className="absolute -bottom-2 left-0 w-full h-[2px] bg-gradient-to-r from-cyan-500 to-transparent"></div>
                    </div>
                </div>
                
                <button 
                    onClick={() => { localStorage.removeItem("studentUser"); navigate("/"); }}
                    className="flex items-center gap-3 px-5 py-2.5 rounded-2xl bg-red-500/10 text-red-400 hover:bg-red-500 hover:text-white transition-all duration-500 group font-black text-[10px] uppercase tracking-widest border border-red-500/20 shadow-lg shadow-red-500/10"
                >
                    <i className="fa-solid fa-power-off text-lg group-hover:rotate-90 transition-transform"></i>
                    <span className="hidden sm:inline">Logout</span>
                </button>
            </header>
 
            <main className="flex-1 p-6 lg:p-12 max-w-6xl mx-auto w-full space-y-12 relative z-10">
                
                {/* Profile Section */}
                <section className="bg-black/40 backdrop-blur-3xl rounded-[40px] p-8 lg:p-12 border border-white/10 shadow-2xl relative overflow-hidden group hover:border-cyan-500/30 transition-all duration-700">
                    <div className="absolute top-0 right-0 w-[500px] h-[500px] bg-cyan-500/5 rounded-full blur-[120px] -mr-64 -mt-64 group-hover:bg-cyan-500/10 transition-all duration-700"></div>
                    
                    <div className="relative z-10 flex flex-col md:flex-row items-center gap-10">
                        <div className="relative">
                            <div className="w-44 h-44 rounded-[35px] overflow-hidden border-2 border-white/10 shadow-2xl relative group">
                                {studentData?.photos?.[0] ? (
                                    <img src={studentData.photos[0]} alt="Avatar" className="w-full h-full object-cover scale-110 group-hover:scale-100 transition duration-700" />
                                ) : (
                                    <div className="w-full h-full bg-white/5 flex items-center justify-center text-gray-700">
                                        <i className="fa-solid fa-user text-5xl"></i>
                                    </div>
                                )}
                                <div className="absolute inset-0 bg-gradient-to-t from-black/60 to-transparent"></div>
                            </div>
                            <div className="absolute -bottom-2 -right-2 w-12 h-12 bg-gradient-to-br from-cyan-500 to-blue-500 rounded-2xl flex items-center justify-center shadow-xl border-4 border-[#050505]">
                                <i className="fa-solid fa-fingerprint text-sm text-white"></i>
                            </div>
                        </div>

                        <div className="flex-1 text-center md:text-left space-y-6">
                            <div>
                                <h2 className="text-5xl lg:text-6xl font-black tracking-tighter mb-2 bg-gradient-to-b from-white to-gray-400 bg-clip-text text-transparent">{studentData?.full_name}</h2>
                                <div className="flex items-center justify-center md:justify-start gap-3">
                                    <div className="w-2 h-2 rounded-full bg-cyan-500 animate-pulse"></div>
                                    <p className="text-cyan-400 font-mono text-xl tracking-[0.3em] uppercase">{studentData?.student_id}</p>
                                </div>
                            </div>
                            
                            <div className="flex flex-wrap justify-center md:justify-start gap-4">
                                <div className="flex items-center gap-2 px-6 py-3 rounded-2xl bg-white/[0.03] border border-white/5 text-[10px] font-black uppercase tracking-[0.2em] text-gray-200 hover:bg-white/[0.05] transition-colors">
                                    <i className="fa-solid fa-building-columns text-cyan-500"></i>
                                    {studentData?.department || "N/A"}
                                </div>
                                <div className="flex items-center gap-2 px-6 py-3 rounded-2xl bg-white/[0.03] border border-white/5 text-[10px] font-black uppercase tracking-[0.2em] text-gray-200 hover:bg-white/[0.05] transition-colors">
                                    <i className="fa-solid fa-layer-group text-purple-500"></i>
                                    Section {studentData?.section || "N/A"}
                                </div>
                                <div className="flex items-center gap-2 px-6 py-3 rounded-2xl bg-cyan-500/10 border border-cyan-500/20 text-[10px] font-black uppercase tracking-[0.2em] text-cyan-400 shadow-lg shadow-cyan-500/5">
                                    <i className="fa-solid fa-graduation-cap"></i>
                                    Batch of {studentData?.registration_year}
                                </div>
                            </div>
                        </div>
                    </div>
                </section>

                {/* Heat Map Section */}
                <section>
                    <h3 className="text-xl font-black uppercase tracking-[0.3em] text-gray-300 mb-8 flex items-center gap-4">
                        <span className="w-12 h-1 bg-cyan-500 rounded-full"></span>
                        Today's Sessions
                    </h3>
                    <div className="grid grid-cols-2 lg:grid-cols-4 xl:grid-cols-6 gap-4">
                        {todayLectures.length > 0 ? todayLectures.map((lec, i) => {
                            const status = getStatusForLecture(lec);
                            return (
                                <div key={i} className="bg-white/[0.02] backdrop-blur-2xl p-6 rounded-3xl border border-white/5 hover:border-cyan-500/30 transition-all duration-500 group relative overflow-hidden shadow-xl hover:shadow-cyan-500/5">
                                    <div className="absolute inset-0 bg-gradient-to-br from-cyan-500/5 to-transparent opacity-0 group-hover:opacity-100 transition-opacity"></div>
                                    <div className={`absolute top-0 right-0 px-3 py-1 rounded-bl-xl text-[8px] font-black uppercase tracking-widest ${
                                        status === 'Present' ? 'bg-emerald-500/20 text-emerald-400 border-l border-b border-emerald-500/20' : 
                                        status === 'Absent' ? 'bg-red-500/20 text-red-400 border-l border-b border-red-500/20' : 'bg-white/5 text-gray-400 border-l border-b border-white/10'
                                    }`}>
                                        {status}
                                    </div>
                                    <p className="text-[10px] font-bold text-gray-400 uppercase mb-2 tracking-widest">{lec.start_time}</p>
                                    <h4 className="text-sm font-black tracking-tight text-white group-hover:text-cyan-300 transition-colors">{lec.subject}</h4>
                                    <p className="text-[10px] font-bold text-gray-400/60 uppercase tracking-widest mt-0.5">{lec.teacher_name || "Assigned Teacher"}</p>
                                    <div className={`w-full h-1 mt-5 rounded-full relative overflow-hidden bg-white/5`}>
                                        <div className={`absolute inset-0 transition-all duration-1000 ${
                                            status === 'Present' ? 'w-full bg-emerald-500 shadow-[0_0_10px_rgba(16,185,129,0.5)]' : 
                                            status === 'Absent' ? 'w-full bg-red-500 shadow-[0_0_10px_rgba(239,68,68,0.5)]' : 'w-0'
                                        }`}></div>
                                    </div>
                                </div>
                            );
                        }) : (
                            <div className="col-span-full py-12 text-center bg-white/5 rounded-3xl border border-dashed border-white/10">
                                <p className="text-gray-400 font-black uppercase tracking-widest text-xs">No lectures scheduled for today</p>
                            </div>
                        )}
                    </div>
                </section>

                {/* Bottom Stats Section */}
                <section>
                    <h3 className="text-xl font-black uppercase tracking-[0.3em] text-gray-500 mb-8 flex items-center gap-4">
                        <span className="w-12 h-1 bg-purple-500 rounded-full"></span>
                        Attendance Performance
                    </h3>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
                        {/* Weekly Avg */}
                        <div className="bg-white/[0.02] backdrop-blur-3xl p-10 rounded-[40px] border border-white/5 relative group overflow-hidden hover:border-cyan-500/20 transition-all duration-500 shadow-2xl">
                            <div className="absolute -bottom-8 -right-8 w-40 h-40 bg-cyan-500/10 rounded-full blur-3xl group-hover:bg-cyan-500/20 transition-all duration-500"></div>
                            <div className="flex justify-between items-start mb-8">
                                <span className="text-[10px] font-black uppercase tracking-[0.3em] text-cyan-500">Weekly Pulse</span>
                                <div className="w-12 h-12 rounded-2xl bg-cyan-500/10 flex items-center justify-center text-cyan-500">
                                    <i className="fa-solid fa-chart-line text-xl"></i>
                                </div>
                            </div>
                            <div className="flex items-end gap-3">
                                <span className="text-6xl font-black tracking-tighter">{Math.round(stats.weekly)}%</span>
                                <div className={`flex flex-col mb-2 ${stats.weekly > 75 ? 'text-emerald-400' : 'text-red-400'}`}>
                                    <i className={`fa-solid ${stats.weekly > 75 ? 'fa-caret-up' : 'fa-caret-down'}`}></i>
                                    <span className="text-[8px] font-black uppercase tracking-widest">{stats.weekly > 75 ? 'Optimal' : 'Needs Work'}</span>
                                </div>
                            </div>
                        </div>

                        {/* Monthly Avg */}
                        <div className="bg-black/40 backdrop-blur-xl p-10 rounded-[40px] border border-white/10 relative group overflow-hidden hover:border-purple-500/30 transition-all duration-500">
                            <div className="absolute -bottom-8 -right-8 w-32 h-32 bg-purple-500/5 rounded-full blur-3xl group-hover:bg-purple-500/10 transition"></div>
                            <div className="flex justify-between items-start mb-6">
                                <span className="text-[10px] font-black uppercase tracking-widest text-purple-500">Monthly Average</span>
                                <i className="fa-solid fa-calendar-days text-gray-800 text-2xl"></i>
                            </div>
                            <div className="flex items-end gap-3">
                                <span className="text-5xl font-black">{Math.round(stats.monthly)}%</span>
                                <span className={`text-xs font-bold mb-2 ${stats.monthly > 80 ? 'text-emerald-400' : 'text-orange-400'}`}>
                                    {stats.monthly > 80 ? 'Excellent' : 'Average'}
                                </span>
                            </div>
                        </div>

                        {/* Annual Avg */}
                        <div className="bg-black/40 backdrop-blur-xl p-10 rounded-[40px] border border-white/10 relative group overflow-hidden hover:border-amber-500/30 transition-all duration-500">
                            <div className="absolute -bottom-8 -right-8 w-32 h-32 bg-amber-500/5 rounded-full blur-3xl group-hover:bg-amber-500/10 transition"></div>
                            <div className="flex justify-between items-start mb-6">
                                <span className="text-[10px] font-black uppercase tracking-widest text-amber-500">Annual Retention</span>
                                <i className="fa-solid fa-graduation-cap text-gray-800 text-2xl"></i>
                            </div>
                            <div className="flex items-end gap-3">
                                <span className="text-5xl font-black">{Math.round(stats.annual)}%</span>
                                <span className="text-xs font-bold text-gray-300 mb-2 uppercase tracking-tighter">Consistency</span>
                            </div>
                        </div>
                    </div>
                </section>
                
                {/* Summary Card */}
                <section className="bg-gradient-to-r from-cyan-600 to-blue-600 p-12 rounded-[50px] text-white shadow-2xl shadow-cyan-500/20 relative overflow-hidden group">
                    <div className="absolute top-0 right-0 w-64 h-64 bg-white/10 rounded-full blur-3xl -mr-32 -mt-32 group-hover:scale-125 transition-transform duration-700"></div>
                    <div className="flex flex-col md:flex-row justify-between items-center gap-8 relative z-10">
                        <div className="space-y-3 text-center md:text-left">
                            <div className="flex items-center justify-center md:justify-start gap-3">
                                <div className="w-8 h-1 bg-white/30 rounded-full"></div>
                                <h4 className="text-[10px] font-black uppercase tracking-[.4em]">Academic Status: Active</h4>
                            </div>
                            <h4 className="text-4xl lg:text-5xl font-black tracking-tighter italic">Total Sessions: {stats.total_present}</h4>
                            <p className="font-bold text-white/90 uppercase text-[10px] tracking-[0.3em]">Consistency is the key to student success</p>
                        </div>
                        <div className="flex flex-col sm:flex-row gap-4">
                            <button 
                                onClick={() => setShowReport(true)}
                                className="px-8 py-5 bg-white/10 text-white rounded-2xl font-black text-xs uppercase tracking-[0.2em] shadow-2xl hover:bg-white/20 active:scale-95 transition-all duration-300 flex items-center gap-3 backdrop-blur-xl border border-white/10"
                            >
                                <i className="fa-solid fa-eye"></i>
                                View Report
                            </button>
                            <button 
                                onClick={downloadReport}
                                className="px-8 py-5 bg-black text-white rounded-2xl font-black text-xs uppercase tracking-[0.2em] shadow-2xl hover:scale-105 active:scale-95 transition-all duration-300 flex items-center gap-3"
                            >
                                <i className="fa-solid fa-file-pdf"></i>
                                Download PDF
                            </button>
                        </div>
                    </div>
                </section>

            </main>
            <style dangerouslySetInnerHTML={{
                __html: `
                @keyframes aurora-flow {
                    0% { transform: translate(-10%, -10%) rotate(0deg); }
                    50% { transform: translate(10%, 10%) rotate(180deg); }
                    100% { transform: translate(-10%, -10%) rotate(360deg); }
                }
                .custom-scrollbar::-webkit-scrollbar { width: 4px; }
                .custom-scrollbar::-webkit-scrollbar-track { background: transparent; }
                .custom-scrollbar::-webkit-scrollbar-thumb { background: rgba(6, 182, 212, 0.3); border-radius: 20px; }
                
                /* Premium Aurora Glassmorphism */
                .backdrop-blur-3xl {
                    backdrop-filter: blur(60px) saturate(210%);
                    background-color: rgba(10, 10, 20, 0.4) !important;
                    border: 1px solid rgba(255, 255, 255, 0.05) !important;
                    box-shadow: 0 8px 32px 0 rgba(0, 0, 0, 0.8);
                }
                
                section {
                    transition: all 0.5s cubic-bezier(0.4, 0, 0.2, 1);
                }
                section:hover {
                    background-color: rgba(255, 255, 255, 0.02) !important;
                    transform: translateY(-2px);
                }
                .custom-scrollbar-paper::-webkit-scrollbar { width: 8px; }
                .custom-scrollbar-paper::-webkit-scrollbar-track { background: transparent; }
                .custom-scrollbar-paper::-webkit-scrollbar-thumb { background: #e5e7eb; border-radius: 20px; border: 4px solid white; }
                .custom-scrollbar-paper::-webkit-scrollbar-thumb:hover { background: #d1d5db; }
            `}} />
        </div>
    );
};

export default StudentDashboard;
