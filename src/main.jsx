import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import { createBrowserRouter, RouterProvider } from 'react-router-dom'
import Home from './page/Home.jsx'
import AdminDashboard from './page/AdminDashboard.jsx'
import StudentDashboard from './page/StudentDashboard.jsx'
import TeacherDashboard from './page/TeacherDashboard.jsx'

const router = createBrowserRouter([
  { path: '/', element: <Home /> },
  { path: '/admin-dashboard', element: <AdminDashboard /> },
  { path: '/student-dashboard', element: <StudentDashboard /> },
  { path: '/teacher-dashboard', element: <TeacherDashboard /> },
])

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <RouterProvider router={router}>
      <App />
    </RouterProvider>
  </StrictMode>,
)
