import { useState } from "react"
import { useNavigate } from "react-router-dom"
import Login from "../components/login"

const Home  = () => { 
    
    const navigate = useNavigate()
    const [loginOpen, setLoginOpen] = useState(false)
    
    return (
        <>
            <div id="home-view" className="view active bg-black min-h-screen w-full relative overflow-hidden font-sans">
                {/* Original Background */}
                <div className="absolute flex items-center justify-center w-full h-full pointer-events-none">
                    <img src="assets/background.png" alt="Background" className="w-5/6 object-cover opacity-60"/>
                </div>

                <div className="absolute top-0 left-0 w-full">
                    {/* Header with Sidebar Toggle */}
                    <header className="relative z-20 p-6 flex items-center justify-between">
                        <img src="/assets/generated-image.png" alt="Logo" className="h-32 w-40 rounded-full border-2 border-cyan-500 shadow-xl object-cover"/>
                        
                        <div className="flex gap-4">
                            {/* Menu Toggle Button */}
                            <button 
                                onClick={() => setLoginOpen(!loginOpen)} 
                                id="menu-toggle-btn" 
                                className="group flex flex-col items-center justify-center w-20 h-16 rounded-2xl bg-gray-900/80 hover:bg-gray-800 transition-all duration-300 border border-white/5 shadow-2xl backdrop-blur-xl"
                            >
                                <div className="flex flex-col gap-1.5">
                                    <span className={`w-8 h-[3px] bg-cyan-400 rounded-full transition-all duration-300 shadow-[0_0_8px_rgba(34,211,238,0.6)] ${loginOpen ? 'rotate-45 translate-y-[9px]' : ''}`}></span>
                                    <span className={`w-8 h-[3px] bg-cyan-400 rounded-full transition-all duration-300 shadow-[0_0_8px_rgba(34,211,238,0.6)] ${loginOpen ? 'opacity-0' : ''}`}></span>
                                    <span className={`w-8 h-[3px] bg-cyan-400 rounded-full transition-all duration-300 shadow-[0_0_8px_rgba(34,211,238,0.6)] ${loginOpen ? '-rotate-45 -translate-y-[9px]' : ''}`}></span>
                                </div>
                            </button>
                        </div>
                    </header>

                    {/* Original Main Content */}
                    <main className="relative z-10 p-6 text-center text-white mt-20">
                        <h2 className="text-5xl font-extrabold mb-3 tracking-tight">The Future of Attendance</h2>
                        <p className="text-xl max-w-2xl mx-auto text-gray-100 leading-relaxed">
                            Seamless, secure, and smart face recognition technology to streamline your workflow.
                        </p>
                    </main>
                </div>
            </div>

            {/* Sidebar Login Component */}
            <Login show={loginOpen} onClose={() => setLoginOpen(false)} />

            {/* Backdrop for Sidebar */}
            {loginOpen && (
                <div 
                    className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[90] transition-opacity duration-300"
                    onClick={() => setLoginOpen(false)}
                ></div>
            )}
        </>
    )
}

export default Home