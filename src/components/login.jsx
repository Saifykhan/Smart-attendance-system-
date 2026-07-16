import { useRef, useState, useEffect } from "react";
import axios from "axios";
import { useNavigate } from "react-router-dom";

const Login = ({ show, onClose }) => {
    const navigate = useNavigate();
    const [isLogin, setIsLogin] = useState(true);
    const [loading, setLoading] = useState(false);
    
    // Refs for face recognition
    const videoRef = useRef(null);
    const canvasRef = useRef(null);
    const streamRef = useRef(null);
    
    const [capturedPhotos, setCapturedPhotos] = useState([]);
    const [instruction, setInstruction] = useState("Align your face for registration");
    const photoLabels = ["Center Face", "Look Left", "Look Right"];
    
    const [formData, setFormData] = useState({
        full_name: "",
        student_id: "",
        email: "",
        password: "",
        department: "Computer Science",
        section: "A",
        registration_year: new Date().getFullYear(),
    });

    const [loginData, setLoginData] = useState({
        username: "",
        password: ""
    });

    const stopCamera = () => {
        if (streamRef.current) {
            streamRef.current.getTracks().forEach(track => track.stop());
            streamRef.current = null;
        }
    };

    useEffect(() => {
        if (!show) {
            const timer = setTimeout(() => {
                setIsLogin(true);
                setCapturedPhotos([]);
                setInstruction("Align your face for registration");
                setLoginData({ username: "", password: "" });
                setFormData({
                    full_name: "",
                    student_id: "",
                    email: "",
                    password: "",
                    department: "Computer Science",
                    section: "A",
                    registration_year: new Date().getFullYear(),
                });
                stopCamera();
            }, 300); // Reset after slide-out animation
            return () => clearTimeout(timer);
        }
    }, [show]);

    useEffect(() => {
        return () => stopCamera();
    }, []);

    const startCamera = async () => {
        try {
            setLoading(true);
            const stream = await navigator.mediaDevices.getUserMedia({ video: true });
            if (videoRef.current) {
                videoRef.current.srcObject = stream;
                streamRef.current = stream;
            }
            setLoading(false);
        } catch (err) {
            console.error("Camera error:", err);
            alert("Could not access camera");
            setLoading(false);
        }
    };

    const capturePhoto = () => {
        if (!videoRef.current || !canvasRef.current) return;
        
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
    };

    const handleRegister = async (e) => {
        e.preventDefault();
        if (capturedPhotos.length < 3) {
            alert("Please complete biometric enrollment");
            return;
        }

        try {
            setLoading(true);
            const response = await axios.post("http://127.0.0.1:5000/register-student", {
                ...formData,
                photos: capturedPhotos
            });
            if (response.data.success) {
                alert("Registration successful! Please login.");
                setIsLogin(true);
            }
        } catch (err) {
            const errorData = err.response?.data?.error;
            const message = typeof errorData === 'object' ? JSON.stringify(errorData) : (errorData || "Registration failed");
            alert(message);
        } finally {
            setLoading(false);
        }
    };

    const handleLogin = async (e) => {
        e.preventDefault();
        try {
            setLoading(true);
            const response = await axios.post("http://127.0.0.1:5000/login", loginData);
            if (response.data.success) {
                const { role, user } = response.data;
                alert(`Welcome back, ${user.full_name}!`);
                
                if (role === "admin") {
                    localStorage.setItem("adminUser", JSON.stringify(user));
                    navigate("/admin-dashboard");
                } else if (role === "teacher") {
                    localStorage.setItem("teacherUser", JSON.stringify(user));
                    navigate("/teacher-dashboard");
                } else {
                    localStorage.setItem("studentUser", JSON.stringify(user));
                    navigate("/student-dashboard");
                }
                onClose(); // Close sidebar on successful login
            }
        } catch (err) {
            alert(err.response?.data?.error || "Login failed");
        } finally {
            setLoading(false);
        }
    };

    return (
        <aside 
            className={`fixed top-0 right-0 h-full w-full sm:w-[450px] bg-gray-900/95 backdrop-blur-xl border-l border-white/10 z-[100] transform transition-transform duration-500 ease-in-out shadow-[-20px_0_50px_rgba(0,0,0,0.5)] ${show ? "translate-x-0" : "translate-x-full"}`}
        >
            <div className="flex flex-col h-full">
                {/* Sidebar Header */}
                <div className="flex justify-between items-center p-6 border-b border-white/5">
                    <h2 className="text-xl font-bold bg-gradient-to-r from-cyan-400 to-purple-400 bg-clip-text text-transparent italic">
                        SYSTEM ACCESS
                    </h2>
                    <button 
                        onClick={onClose}
                        className="w-10 h-10 flex items-center justify-center rounded-full hover:bg-white/5 text-gray-400 hover:text-white transition"
                    >
                        <i className="fa-solid fa-xmark text-xl"></i>
                    </button>
                </div>

                {/* Sidebar Content */}
                <div className="flex-1 overflow-y-auto p-8 custom-scrollbar">
                    <div className="mb-8">


                        {isLogin ? (
                            <form onSubmit={handleLogin} className="space-y-6">
                                <div className="space-y-2">
                                    <label className="text-xs font-bold text-gray-400/90 uppercase tracking-widest">User ID / Student ID</label>
                                    <input 
                                        type="text" 
                                        required
                                        className="w-full bg-white/5 border border-white/10 rounded-2xl p-4 outline-none focus:border-cyan-500/50 transition text-white"
                                        placeholder="Enter your unique ID"
                                        value={loginData.username}
                                        onChange={e => setLoginData({...loginData, username: e.target.value})}
                                    />
                                </div>
                                <div className="space-y-2">
                                    <label className="text-xs font-bold text-gray-400/90 uppercase tracking-widest">Password</label>
                                    <input 
                                        type="password" 
                                        required
                                        className="w-full bg-white/5 border border-white/10 rounded-2xl p-4 outline-none focus:border-cyan-500/50 transition text-white"
                                        placeholder="••••••••"
                                        value={loginData.password}
                                        onChange={e => setLoginData({...loginData, password: e.target.value})}
                                    />
                                </div>
                                <button 
                                    type="submit"
                                    disabled={loading}
                                    className="w-full bg-cyan-600 hover:bg-cyan-500 py-4 rounded-2xl font-bold text-lg mt-4 shadow-lg shadow-cyan-500/20 transition active:scale-[0.98] disabled:opacity-50"
                                >
                                    {loading ? "Authenticating..." : "Login to System"}
                                </button>
                                
                                <div className="mt-8 pt-8 border-t border-white/5 text-center">
                                    <p className="text-gray-400 text-xs font-bold uppercase tracking-widest mb-4">Register</p>
                                    <button 
                                        type="button"
                                        onClick={() => { 
                                            setIsLogin(false); 
                                            setCapturedPhotos([]); 
                                            setInstruction("Align your face for registration");
                                            setFormData({
                                                full_name: "",
                                                student_id: "",
                                                email: "",
                                                password: "",
                                                department: "Computer Science",
                                                section: "A",
                                                registration_year: new Date().getFullYear(),
                                            });
                                        }}
                                        className="w-full bg-white/5 hover:bg-white/10 border border-white/10 py-3 rounded-xl font-bold text-sm text-blue-300 transition"
                                    >
                                        Create New Account
                                    </button>
                                </div>
                            </form>
                        ) : (
                            <form onSubmit={handleRegister} className="space-y-4">
                                <div className="space-y-2">
                                    <label className="text-xs font-bold text-gray-400/90 uppercase tracking-widest">Full Name</label>
                                    <input 
                                        type="text" 
                                        required
                                        className="w-full bg-white/5 border border-white/10 rounded-xl p-3 outline-none focus:border-cyan-500/50 transition text-sm text-white"
                                        value={formData.full_name}
                                        onChange={e => setFormData({...formData, full_name: e.target.value})}
                                    />
                                </div>
                                <div className="space-y-2">
                                    <label className="text-xs font-bold text-gray-400/90 uppercase tracking-widest">Student ID</label>
                                    <input 
                                        type="text" 
                                        required
                                        className="w-full bg-white/5 border border-white/10 rounded-xl p-3 outline-none focus:border-cyan-500/50 transition text-sm text-white"
                                        value={formData.student_id}
                                        onChange={e => setFormData({...formData, student_id: e.target.value})}
                                    />
                                </div>
                                <div className="space-y-2">
                                    <label className="text-xs font-bold text-gray-400/90 uppercase tracking-widest">Email</label>
                                    <input 
                                        type="email" 
                                        required
                                        className="w-full bg-white/5 border border-white/10 rounded-xl p-3 outline-none focus:border-cyan-500/50 transition text-sm text-white"
                                        value={formData.email}
                                        onChange={e => setFormData({...formData, email: e.target.value})}
                                    />
                                </div>
                                <div className="space-y-2">
                                    <label className="text-xs font-bold text-gray-400/90 uppercase tracking-widest">Password</label>
                                    <input 
                                        type="password" 
                                        required
                                        className="w-full bg-white/5 border border-white/10 rounded-xl p-3 outline-none focus:border-cyan-500/50 transition text-sm text-white"
                                        value={formData.password}
                                        onChange={e => setFormData({...formData, password: e.target.value})}
                                    />
                                </div>

                                <div className="grid grid-cols-2 gap-4">
                                    <div className="space-y-2">
                                        <label className="text-xs font-bold text-gray-400/90 uppercase tracking-widest">Department</label>
                                        <input 
                                            type="text" 
                                            required
                                            placeholder="e.g. Computer Science"
                                            className="w-full bg-white/5 border border-white/10 rounded-xl p-3 outline-none focus:border-cyan-500/50 transition text-sm text-white"
                                            value={formData.department}
                                            onChange={e => setFormData({...formData, department: e.target.value})}
                                        />
                                    </div>
                                    <div className="space-y-2">
                                        <label className="text-xs font-bold text-gray-400/90 uppercase tracking-widest">Section</label>
                                        <input 
                                            type="text" 
                                            required
                                            placeholder="e.g. A, B, C"
                                            className="w-full bg-white/5 border border-white/10 rounded-xl p-3 outline-none focus:border-cyan-500/50 transition text-sm text-white"
                                            value={formData.section}
                                            onChange={e => setFormData({...formData, section: e.target.value})}
                                        />
                                    </div>
                                </div>
                                
                                <div className="mt-6 p-4 bg-black/40 rounded-2xl border border-white/5">
                                    <p className="text-xs font-bold text-cyan-400 mb-3 uppercase tracking-tighter flex items-center">
                                        <i className="fa-solid fa-camera mr-2"></i> Face Enrollment
                                    </p>
                                    
                                    <div className="relative aspect-video bg-black rounded-xl overflow-hidden border border-white/10 mb-4">
                                        <video ref={videoRef} autoPlay muted playsInline className="w-full h-full object-cover"></video>
                                        <canvas ref={canvasRef} className="hidden"></canvas>
                                        {!streamRef.current && (
                                            <div className="absolute inset-0 flex items-center justify-center bg-gray-900/80">
                                                <button 
                                                    type="button"
                                                    onClick={startCamera}
                                                    className="px-6 py-2 bg-cyan-600 rounded-full font-bold text-sm"
                                                >
                                                    Start Camera
                                                </button>
                                            </div>
                                        )}
                                    </div>
                                    
                                    <div className="text-center mb-4">
                                        <p className="text-[10px] font-medium text-gray-300 uppercase tracking-widest mb-2">{instruction}</p>
                                        <div className="flex justify-center gap-2">
                                            {[0, 1, 2].map(i => (
                                                <div key={i} className={`w-1.5 h-1.5 rounded-full ${capturedPhotos.length > i ? 'bg-green-500 shadow-[0_0_8px_rgba(34,197,94,0.5)]' : 'bg-white/10'}`}></div>
                                            ))}
                                        </div>
                                    </div>

                                    {streamRef.current && capturedPhotos.length < 3 && (
                                        <button 
                                            type="button"
                                            onClick={capturePhoto}
                                            className="w-full bg-white text-black py-2 rounded-xl font-bold text-xs hover:bg-gray-200 transition"
                                        >
                                            Capture {photoLabels[capturedPhotos.length]}
                                        </button>
                                    )}
                                </div>

                                <button 
                                    type="submit"
                                    disabled={loading || capturedPhotos.length < 3}
                                    className="w-full bg-blue-900 hover:bg-blue-800 py-4 rounded-xl font-bold text-lg mt-4 text-white border border-white/10 shadow-2xl transition active:scale-[0.98]"
                                >
                                    {loading ? "Registering..." : "Complete Registration"}
                                </button>

                                <div className="mt-8 pt-6 border-t border-white/5 text-center">
                                    <p className="text-gray-400 text-xs font-bold uppercase tracking-widest mb-4">Already registered?</p>
                                    <button 
                                        type="button"
                                        onClick={() => { 
                                            setIsLogin(true); 
                                            stopCamera(); 
                                            setLoginData({ username: "", password: "" });
                                        }}
                                        className="w-full bg-white/5 hover:bg-white/10 border border-white/10 py-3 rounded-xl font-bold text-sm text-cyan-400 transition"
                                    >
                                        Return to Login
                                    </button>
                                </div>
                            </form>
                        )}
                    </div>
                </div>
            </div>
        </aside>
    );
};

export default Login;