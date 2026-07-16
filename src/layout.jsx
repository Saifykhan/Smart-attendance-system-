const Layout = ({ children }) => {
    return (
        <div id="home-view" class="view active">
            <header class="relative z-20 p-6 flex items-center justify-between">
                <img src="generated-image.png" alt="Logo" class="h-32 w-40 rounded-full border-2 border-cyan-500 shadow-xl object-cover" onerror="this.src='https://placehold.co/100x100/111827/00FFFF?text=Logo'"/>
                <button id="menu-bar-btn" class="flex items-center bg-gray-800/60 hover:bg-cyan-500/40 text-white px-5 py-3 rounded-xl backdrop-blur-md transition-all">
                    <i class="fa-solid fa-user-lock text-cyan-400 text-xl mr-2"></i> Login
                </button>
            </header>

            <main class="relative z-10 p-6 text-center text-white mt-20">
                <h2 class="text-6xl font-extrabold mb-6 tracking-tight">Smart Attendance System</h2>
                <p class="text-xl max-w-3xl mx-auto text-gray-300 leading-relaxed">
                    Next-generation face recognition technology for automated tracking. Secure, fast, and efficient.
                </p>
            </main>
        </div>
    )
}